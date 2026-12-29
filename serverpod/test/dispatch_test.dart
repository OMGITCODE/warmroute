import 'dart:convert';
import 'package:test/test.dart';
import 'package:warmroute_server/src/dispatch.dart';

void main() {
  Json command(String op, int version, {String owner = 'Riya', int key = 0}) => {
    'op':op, 'version':version, 'key':'$key'.padLeft(32,'0'),
    'bundle':'B1', 'owner': owner,
  };
  Matcher rejects(String code) => throwsA(isA<Rejected>().having((e) => e.code, 'code', code));
  test('coverage is limited by supply and protects the least served', () {
    final s = newNight();
    final v = view(s, 0);
    expect(v['planned'], [20,15,10]);
    expect(v['floor'], greaterThan(v['baselineFloor'] as int));
    expect(v['actual'], [0,0,0]);
    expect(v['short'], 32);
    expect(v.containsKey('receipts'),isFalse);
    applyCommand(s, {...command('weather',0),'value':3}, 1);
    expect(view(s,1)['short'], 109);
  });
  test('delivery is ordered, owned and retry safe across a database round trip', () {
    final s = newNight();
    final claim = command('claim',0);
    applyCommand(s, claim, 0);
    applyCommand(s, claim, 1);
    expect(s['version'],1);
    expect(() => applyCommand(s, {...claim, 'owner':'Aman'}, 1),rejects('key_reused'));
    expect(() => applyCommand(s,command('deliver',1,key:1),2), rejects('invalid_transition'));
    expect(() => applyCommand(s,command('pickup',1,key:2,owner:'Aman'),2), rejects('wrong_owner'));
    applyCommand(s,command('pickup',1,key:3),3);
    final state = jsonDecode(jsonEncode(s)) as Json;
    final delivery = command('deliver',2,key:4);
    applyCommand(state,delivery,4);
    applyCommand(state,delivery,5);
    expect(view(state,5)['actual'],[0,0,5]);
    expect(() => applyCommand(state,command('release',3,key:5),6), rejects('invalid_transition'));
  });
  test('a stale screen cannot reserve a reassigned bundle', () {
    final s = newNight();
    applyCommand(s, {...command('donate',0),'site':2,'value':20},1);
    expect(() => applyCommand(s,command('claim',0,key:1),2),rejects('refresh'));
    expect(bundles(s).any((b)=>b['site']==2),isFalse);
    expect(() => applyCommand(s,{...command('donate',1,key:2),'site':2,'value':-1},3),rejects('invalid_donation'));
  });
  test('a confirmed destination is pinned until claim expiry', () {
    final s = newNight();
    applyCommand(s,command('claim',0),0);
    applyCommand(s,{...command('donate',1,key:2),'site':2,'value':20},1);
    expect(bundles(s).first['site'],2);
    expect(expireClaims(s,899999),isFalse);
    expect(expireClaims(s,900000),isTrue);
    plan(s);
    expect(bundles(s).first['stage'],'open');
    expect(bundles(s).first['site'],isNot(2));
  });

  test('distance optimisation preserves each quota, claims and spare bundles', () {
    for (final amount in [0,5,10,20,40,50]) {
      final s = newNight();
      applyCommand(s,command('claim',0),0);
      s['other'][0] = amount;
      final before = view(s,1);
      final counts = [for (final site in [-1,0,1,2]) bundles(s).where((b)=>b['site']==site).length];
      applyCommand(s, {...command('route',1,key:1),'value':true}, 2);
      final after = view(s,2);
      expect(after['planned'],before['planned']);
      expect(after['bestKm'],lessThanOrEqualTo((after['originalKm'] as double)+1e-8));
      expect(bundles(s).first['site'],2);
      expect(counts, [for (final site in [-1,0,1,2]) bundles(s).where((b)=>b['site']==site).length]);
    }
    final first = view(newNight(),0);
    expect(first['originalKm'],closeTo(64.5488,0.001));
    expect(first['bestKm'],closeTo(50.5038,0.001));
  });
}
