import 'dart:math';

// Sample locations from shared/engine/seed.ts, in Ranchi.
const points = [(23.4123,85.4399), (23.3699,85.3249), (23.3436,85.3197)];
const sites = [(23.3478,85.3352), (23.3772,85.3528), (23.3792,85.3321)];

double distance(int point, int site) {
  if (site < 0) return 0;
  const rad = pi / 180;
  final (lat,lon) = points[point];
  final (toLat,toLon) = sites[site];
  final a = sin((lat-toLat)*rad/2);
  final b = sin((lon-toLon)*rad/2);
  return 12742 * asin(sqrt(a*a + cos(lat*rad)*cos(toLat*rad)*b*b));
}

typedef TripPlan = ({double km, List<int> stops});

// Keep exactly the fair plan's counts, including spare bundles. Try each
// remaining destination for the next pickup and reuse solved suffixes.
TripPlan shortest(List<int> from, List<int> fair) {
  final left = List.generate(4, (i) => fair.where((v)=>v==i-1).length);
  final cache = <String,TripPlan>{};
  TripPlan visit(int i) {
    if (i == from.length) return (km:0.0,stops:<int>[]);
    final key = left.join(',');
    if (cache[key] != null) return cache[key]!;
    TripPlan best = (km:double.infinity,stops:<int>[]);
    for (var j=0; j<4; j++) {
      if (left[j]==0) continue;
      left[j]--;
      final tail = visit(i+1);
      left[j]++;
      final km = distance(from[i],j-1) + tail.km;
      if (km < best.km) best = (km:km, stops:[j-1,...tail.stops]);
    }
    return cache[key] = best;
  }
  return visit(0);
}
