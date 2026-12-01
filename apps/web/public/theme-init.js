// Applies the saved (or system) theme before first paint, so there is no flash.
// Kept as a file, not inline in index.html, so the Content-Security-Policy can forbid inline scripts.
(function () {
  var t;
  try { t = localStorage.getItem('chess-ai-lab.theme'); } catch (e) {}
  if (t !== 'light' && t !== 'dark') t = matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  var r = document.documentElement;
  r.className = t; r.dataset.theme = t;
  if (t === 'light') document.querySelector('meta[name="theme-color"]').setAttribute('content', '#fbf8f3');
})();
