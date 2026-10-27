(function () {
    var dark = false;
    try {
      var stored = localStorage.getItem('ljh-theme');
      var attr = document.documentElement.getAttribute('data-theme');
      if (stored) dark = stored === 'dark';
      else if (attr) dark = attr === 'dark';
      else dark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    } catch (e) {
      dark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    if (dark) document.documentElement.classList.add('dark');
  })();
