import 'dart:convert';

import 'package:serverpod/serverpod.dart';

import 'dispatch.dart';

class DispatchRoute extends Route {
  DispatchRoute() : super(methods: {Method.post});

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
      if (!const ['open','read','route','weather','donate','claim','pickup','deliver','release'].contains(op)) {
        throw const Rejected('invalid_operation',400);
      }
      final code = QueryParameters.named({'code': room});
      return await session.db.transaction((tx) async {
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
        if (op != 'open' && op != 'read') {
          try {
            applyCommand(state, cmd, now);
          } on Rejected catch (e) {
            issue = e;
          }
        }
        final data = view(state, now);
        if (state['version'] != before) {
          await session.db.unsafeExecute(
            'UPDATE wr_dispatch_room SET payload = @payload WHERE code = @code',
            parameters: QueryParameters.named({'code':room,'payload':jsonEncode(state)}),
            transaction:tx);
        }
        if (issue != null) return reply(issue.status, {'error':issue.code,'state':data});
        return reply(200, {'state':data});
      });
    } on FormatException {
      return reply(400, {'error':'invalid_json'});
    } on Rejected catch (e) {
      return reply(e.status, {'error':e.code});
    }
  }
}
