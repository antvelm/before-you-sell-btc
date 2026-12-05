// Loaded synchronously in <head> so the page never flashes the wrong theme.
(function () {
  try {
    var saved = localStorage.getItem('bysb:theme');
    var dark = saved ? saved === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  } catch (e) { /* storage blocked: fall back to light */ }
})();
