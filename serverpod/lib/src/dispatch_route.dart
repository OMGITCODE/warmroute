import 'dart:async';
import 'dart:convert';

import 'package:serverpod/serverpod.dart';

import 'dispatch.dart';

class DispatchRoute extends Route {
  DispatchRoute() : super(methods: {Method.post});

  // A Starter project runs one podlet. Only wakeups are in memory. The
  // authoritative snapshot always comes from Postgres, including after expiry.
  final _listeners = <String,Set<Completer<void>>>{};
  int _pending = 0;
  void _notify(String room) {
    final pending = _listeners.remove(room);
    if (pending == null) return;
    for (final listener in pending) {
      listener.complete();
    }
  }

  Response reply(int code, Json data) => Response(code,
    body: Body.fromString(jsonEncode(data), mimeType: MimeType.json));

  @override
  Future<Result> handleCall(Session session, Request request) async {
    try {
      final bytes = <int>[];
      await for (final chunk in request.read()) {
        if (bytes.length + chunk.length > 2048) return reply(413, {'error':'too_large'});
        bytes.addAll(chunk);
      }
      final cmd = jsonDecode(utf8.decode(bytes));
      if (cmd is! Json || cmd['room'] is! String || !validToken(cmd['room'] as String)) {
        throw const Rejected('invalid_room', 400);
      }
      final room = cmd['room'] as String;
      final op = cmd['op'];
      if (!const ['open','read','watch','route','weather','headcount','donate','claim','pickup','deliver','release'].contains(op)) {
        throw const Rejected('invalid_operation',400);
      }
      final code = QueryParameters.named({'code': room});
      if (op == 'watch') {
        final version = cmd['version'];
        if (version is! int || version < 0) throw const Rejected('invalid_version', 400);
        if (_pending >= 256 || (_listeners[room]?.length ?? 0) >= 24) {
          return reply(429, {'error':'watch_limit'});
        }
        // Subscribe before reading so a commit during the read cannot be lost.
        final wake = Completer<void>();
        final listeners = _listeners.putIfAbsent(room, () => {});
        listeners.add(wake);
        _pending++;
        try {
          final rows = await session.db.unsafeQuery(
            'SELECT payload FROM wr_dispatch_room WHERE code = @code AND expires > CURRENT_TIMESTAMP',
            parameters: code);
          if (rows.isEmpty) return reply(410, {'error':'room_expired'});
          final snapshot = jsonDecode(rows.first[0] as String) as Json;
          if (snapshot['version'] == version) {
            final now = DateTime.now().millisecondsSinceEpoch;
            var delay = 15000;
            for (final b in bundles(snapshot)) {
              if (b['stage'] == 'claimed') {
                final left = (b['until'] as int) - now;
                if (left < delay) delay = left;
              }
            }
            // No transaction or row lock is held while the client waits.
            if (delay > 0) {
              await wake.future.timeout(Duration(milliseconds:delay), onTimeout: () {});
            }
          }
        } finally {
          _pending--;
          listeners.remove(wake);
          if (listeners.isEmpty && identical(_listeners[room], listeners)) _listeners.remove(room);
        }
      }
      var changed = false;
      final response = await session.db.transaction((tx) async {
        if (op == 'open') {
          // Expiry is enforced on reads too. Cleanup is bounded per new visit.
          await session.db.unsafeExecute(
            'DELETE FROM wr_dispatch_room WHERE id IN (SELECT id FROM wr_dispatch_room '
            'WHERE expires <= CURRENT_TIMESTAMP ORDER BY expires LIMIT 32 FOR UPDATE SKIP LOCKED)',
            transaction: tx);
          await session.db.unsafeExecute(
            "INSERT INTO wr_dispatch_room (code, payload, expires) VALUES "
            "(@code, @payload, CURRENT_TIMESTAMP + INTERVAL '24 hours') ON CONFLICT (code) DO NOTHING",
            parameters: QueryParameters.named({'code':room,'payload':jsonEncode(newNight())}),
            transaction: tx);
        }
        final rows = await session.db.unsafeQuery(
          'SELECT payload FROM wr_dispatch_room WHERE code = @code AND expires > CURRENT_TIMESTAMP FOR UPDATE',
          parameters: code, transaction: tx);
        if (rows.isEmpty) return reply(410, {'error':'room_expired'});
        final state = jsonDecode(rows.first[0] as String) as Json;
        final now = DateTime.now().toUtc().millisecondsSinceEpoch;
        final before = state['version'];
        expireClaims(state, now);
        Rejected? issue;
        if (op != 'open' && op != 'read' && op != 'watch') {
          try {
            applyCommand(state, cmd, now);
          } on Rejected catch (e) {
            issue = e;
          }
        }
        final data = view(state, now);
        changed = state['version'] != before;
        if (changed) {
          await session.db.unsafeExecute(
            'UPDATE wr_dispatch_room SET payload = @payload WHERE code = @code',
            parameters: QueryParameters.named({'code':room,'payload':jsonEncode(state)}),
            transaction:tx);
        }
        if (issue != null) return reply(issue.status, {'error':issue.code,'state':data});
        return reply(200, {'state':data});
      });
      if (changed) _notify(room);
      return response;
    } on FormatException {
      return reply(400, {'error':'invalid_json'});
    } on Rejected catch (e) {
      return reply(e.status, {'error':e.code});
    }
  }
}
