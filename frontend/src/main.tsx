// Split the live entry from the much larger simulator and map libraries.
const live = import.meta.env.VITE_SERVERPOD === '1'
  && (!location.hash || location.hash.startsWith('#shift='))
  && !new URLSearchParams(location.search).has('demo');
if (live) {
  void import('./dispatch/start');
} else {
  void import('./explore');
}
