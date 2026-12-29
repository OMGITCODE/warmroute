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

  test('an incomplete receipt reopens need and survives replay and reload', () {
    for (final quantity in [0, 3, 5]) {
      final s = newNight();
      applyCommand(s, command('claim', 0), 0);
      applyCommand(s, command('pickup',1,key:1), 1);
      for (final bad in [-1, 6, 3.2, '3', null]) {
        expect(() => applyCommand(s, {...command('deliver',2,key:2),'value':bad}, 2), rejects('invalid_receipt'));
      }
      expect(s['version'],2);
      final cmd = {...command('deliver',2,key:2),'value':quantity};
      applyCommand(s,cmd,123);
      final loaded = jsonDecode(jsonEncode(s)) as Json;
      applyCommand(loaded,cmd,250);
      expect(() => applyCommand(loaded,{...cmd,'value':quantity+1},250), rejects('key_reused'));
      final snapshot = view(loaded,250);
      expect(snapshot['actual'],[0,0,quantity]);
      expect(snapshot['short'],37-quantity);
      expect(snapshot['version'],3);
      expect(snapshot['bundles'][0]['receivedAt'],123);
      expect(snapshot['bundles'][0]['gapBefore'],32);
      expect(snapshot['bundles'][0]['gapAfter'],37-quantity);
      expect(snapshot['history'][0]['value'],quantity);
      expect((snapshot['planned'] as List).cast<int>().reduce((x,y)=>x+y),40+quantity);
    }
  });

  test('headcount reports resize targets without changing another room or a reserved trip', () {
    final s = newNight()..remove('headcounts');
    applyCommand(s,command('claim',0),0);
    final update = {...command('headcount',1,key:1),'site':1,'value':45};
    for (final bad in [0, -3, 251, 8.5, false]) {
      expect(() => applyCommand(s,{...update,'value':bad},1),rejects('invalid_headcount'));
    }
    applyCommand(s,update,2);
    applyCommand(s,update,3);
    expect(view(s,3)['need'],[40,45,12]);
    expect(view(s,3)['short'],52);
    expect(view(newNight(),3)['people'],[40,25,12]);
    expect(() => applyCommand(s,{...update,'key':'3'.padLeft(32,'0')},4),rejects('refresh'));
    applyCommand(s,{...command('weather',2,key:2),'value':3},4);
    expect(view(s,4)['need'],[80,90,24]);
    expect(bundles(s).first['site'],2);
    expect(bundles(s).first['owner'],'Riya');
  });

  test('legacy full deliveries and surplus donations never produce negative need', () {
    final s = newNight();
    bundles(s).first.addAll({'stage':'delivered','site':2,'owner':'Riya'});
    expect(view(s,1)['actual'], [0,0,5]);
    s['other'] = [60,60,60];
    expect(view(s,2)['short'],0);
    expect(bundles(s).skip(1).every((b)=>b['site']==-1), isTrue);
  });
}
