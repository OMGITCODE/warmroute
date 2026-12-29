import 'dart:convert';
import 'dart:math';

import 'shorter_trips.dart' show shortest, distance;

typedef Json = Map<String, dynamic>;
const shelters = ['Station Road', 'Kokar', 'Lalpur'];
const people = [40, 25, 12];
const volunteers = ['Riya', 'Aman', 'Sana', 'Kabir'];
const bundleSize = 5;
const claimMinutes = 15;
const stock = 9;

class Rejected implements Exception {
  final String code;
  final int status;
  const Rejected(this.code, [this.status = 409]);
}

Json newNight() => {
  'version': 0,
  'temperature': 8,
  'shorter': false,
  'other': [0, 0, 0],
  'headcounts': [...people],
  'bundles': List.generate(stock, (i) => <String,dynamic>{
    'id': 'B${i + 1}', 'stage': 'open', 'site': -1,
    'point': i < 4 ? 0 : i < 7 ? 1 : 2,
    'source': i < 4 ? 'BIT Mesra' : i < 7 ? 'Firayalal' : 'Doranda',
  }),
  'history': <dynamic>[],
  'receipts': <String,dynamic>{},
};

List<Json> bundles(Json s) => (s['bundles'] as List).cast<Json>();

// Lowest covered fraction goes first. The outdoor camp wins ties, then
// Kokar (more vulnerable residents per capita), then Station Road.
Json plan(Json s) {
  final multiplier = s['temperature'] < 5 ? 2 : 1;
  final headcounts = List<int>.from((s['headcounts'] ?? people) as List);
  final need = [for (final p in headcounts) p * multiplier];
  final actual = List<int>.from(s['other'] as List);
  final planned = [...actual];
  final naive = [...actual];
  for (final b in bundles(s)) {
    if (b['stage'] == 'open') continue;
    final site = b['site'] as int;
    // Older shifts have no receipt quantity. Their deliveries were full bundles.
    final quantity = b['received'] as int? ?? bundleSize;
    if (b['stage'] == 'delivered') actual[site] += quantity;
    planned[site] += quantity;
    naive[site] += quantity;
  }
  for (final b in bundles(s)) {
    if (b['stage'] != 'open') continue;
    var best = -1;
    for (var i = 2; i >= 0; i--) {
      if (planned[i] >= need[i]) continue;
      if (best == -1 || planned[i] * need[best] < planned[best] * need[i]) best = i;
    }
    b['site'] = best;
    if (best >= 0) planned[best] += bundleSize;
    for (var i = 0; i < 3; i++) {
      if (naive[i] < need[i]) {
        naive[i] += bundleSize;
        break;
      }
    }
  }
  final free = bundles(s).where((b) => b['stage']=='open').toList();
  final origins = [for (final b in free) b['point'] as int];
  final split = [for (final b in free) b['site'] as int];
  final improved = shortest(origins, split);
  var originalKm = 0.0;
  for (var i=0; i<free.length; i++) {
    originalKm += distance(origins[i], split[i]);
    if (s['shorter']==true) free[i]['site'] = improved.stops[i];
  }
  int lowest(List<int> counts) => List.generate(3,
      (i) => min(100, (counts[i] * 100 / need[i]).floor())).reduce(min);
  return {
    'shorter': s['shorter'] == true, 'originalKm': originalKm, 'bestKm': improved.km,
    'people': headcounts, 'need': need, 'actual': actual, 'planned': planned, 'baseline': naive,
    'floor': lowest(planned), 'baselineFloor': lowest(naive),
    'short': [for (var i = 0; i < 3; i++) max(0, need[i] - planned[i])].reduce((a,b) => a+b),
  };
}

void record(Json s, String action, int now, [Json? details]) {
  s['version'] = (s['version'] as int) + 1;
  final log = s['history'] as List;
  log.insert(0, {'action': action, 'at': now, 'version': s['version'], ...?details});
  if (log.length > 16) log.removeLast();
}

void release(Json b) {
  b['stage'] = 'open';
  b.remove('owner');
  b.remove('until');
}

bool expireClaims(Json s, int now) {
  var changed = false;
  for (final b in bundles(s)) {
    if (b['stage'] == 'claimed' && (b['until'] as int) <= now) {
      record(s, 'expired', now, {'bundle': b['id'], 'owner': b['owner']});
      release(b);
      changed = true;
    }
  }
  return changed;
}

Json view(Json s, int now) {
  final metrics = plan(s);
  return {
    'version': s['version'], 'temperature': s['temperature'], 'serverTime': now,
    'sites': shelters, 'other': s['other'], 'size': bundleSize,
    'volunteers': volunteers, 'bundles': s['bundles'], 'history': s['history'],
    ...metrics,
  };
}

void applyCommand(Json s, Json cmd, int now) {
  final op = cmd['op'];
  final key = cmd['key'];
  if (key is! String || !validToken(key) || cmd['version'] is! int) {
    throw const Rejected('invalid_request', 400);
  }
  final receipts = s['receipts'] as Json;
  final fingerprint = jsonEncode([op, cmd['version'], cmd['bundle'], cmd['owner'], cmd['site'], cmd['value']]);
  if (receipts.containsKey(key)) {
    if (receipts[key] != fingerprint) throw const Rejected('key_reused');
    return;
  }
  final info = <String,dynamic>{};
  final stale = cmd['version'] != s['version'];
  if (op == 'route') {
    if (stale) throw const Rejected('refresh');
    if (cmd['value'] is! bool) throw const Rejected('invalid_mode', 400);
    s['shorter'] = info['value'] = cmd['value'];
  } else if (op == 'weather') {
    if (stale) throw const Rejected('refresh');
    if (cmd['value'] is! int || ![3, 8].contains(cmd['value'])) {
      throw const Rejected('invalid_forecast', 400);
    }
    s['temperature'] = info['value'] = cmd['value'];
  } else if (op == 'headcount') {
    if (stale) throw const Rejected('refresh');
    final site = cmd['site'];
    final count = cmd['value'];
    if (site is! int || site < 0 || site >= shelters.length ||
        count is! int || count < 1 || count > 250) {
      throw const Rejected('invalid_headcount', 400);
    }
    final values = List<int>.from((s['headcounts'] ?? people) as List);
    info.addAll({'site': site, 'value': count, 'previous': values[site]});
    values[site] = count;
    s['headcounts'] = values;
  } else if (op == 'donate') {
    if (stale) throw const Rejected('refresh');
    final site = cmd['site'];
    final value = cmd['value'];
    if (site is! int || site < 0 || site >= 3 || value is! int || value < 1 || value > 50) {
      throw const Rejected('invalid_donation', 400);
    }
    if (s['other'][site] + value > 100) throw const Rejected('donation_limit',400);
    s['other'][site] += value;
    info.addAll({'site':site,'value':value});
  } else {
    final owner = cmd['owner'];
    if (!volunteers.contains(owner)) throw const Rejected('unknown_volunteer',400);
    final b = bundles(s).firstWhere((x) => x['id'] == cmd['bundle'],
        orElse: () => throw const Rejected('unknown_bundle',400));
    if (op == 'claim' && b['stage'] != 'open') throw const Rejected('already_claimed');
    if (stale) throw const Rejected('refresh');
    final before = plan(s);
    if (op == 'claim') {
      if (b['site'] == -1) throw const Rejected('no_need');
      b['owner'] = owner;
      b['stage'] = 'claimed';
      b['until'] = now + const Duration(minutes: claimMinutes).inMilliseconds;
    } else {
      if (b['owner'] != owner) throw const Rejected('wrong_owner');
      if (op == 'pickup' && b['stage'] == 'claimed') {
        b['stage'] = 'moving';
        b.remove('until');
      } else if (op == 'deliver' && b['stage'] == 'moving') {
        final received = cmd.containsKey('value') ? cmd['value'] : bundleSize;
        if (received is! int || received < 0 || received > bundleSize) {
          throw const Rejected('invalid_receipt', 400);
        }
        b['gapBefore'] = before['short'];
        b['stage'] = 'delivered';
        b['received'] = info['value'] = received;
        b['receivedAt'] = now;
      } else if (op == 'release' && b['stage'] == 'claimed') {
        release(b);
      } else {
        throw const Rejected('invalid_transition');
      }
    }
    info.addAll({'bundle': b['id'], 'owner': owner, 'site': b['site']});
  }
  if (op == 'headcount' || op == 'donate' || op == 'weather' || op == 'deliver') {
    final after = plan(s);
    info['short'] = after['short'];
    if (op == 'deliver') {
      bundles(s).firstWhere((b) => b['id'] == cmd['bundle'])['gapAfter'] = after['short'];
    }
  }
  record(s, op as String, now, info);
  receipts[key] = fingerprint;
  if (receipts.length > 128) receipts.remove(receipts.keys.first);
  plan(s);
}

bool validToken(String value) => RegExp(r'^[a-f0-9]{32}$').hasMatch(value);
