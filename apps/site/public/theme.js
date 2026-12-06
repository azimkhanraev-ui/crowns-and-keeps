// Тема: до отрисовки применяем сохранённый выбор, затем включаем кнопку переключения.
(function () {
  var root = document.documentElement;
  var saved = null;
  try {
    saved = localStorage.getItem('ck-theme');
  } catch (e) {
    saved = null;
  }
  if (saved === 'light' || saved === 'dark') root.setAttribute('data-theme', saved);

  function current() {
    var t = root.getAttribute('data-theme');
    if (t) return t;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  document.addEventListener('DOMContentLoaded', function () {
    var btn = document.querySelector('[data-theme-toggle]');
    if (!btn) return;
    btn.hidden = false;
    var sync = function () {
      btn.setAttribute('aria-pressed', current() === 'dark' ? 'true' : 'false');
    };
    sync();
    btn.addEventListener('click', function () {
      var next = current() === 'dark' ? 'light' : 'dark';
      root.setAttribute('data-theme', next);
      try {
        localStorage.setItem('ck-theme', next);
      } catch (e) {
        /* приватный режим — тема просто не запомнится */
      }
      sync();
    });
  });
})();
