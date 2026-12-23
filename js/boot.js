/* Chargé dans <head> : applique le thème et la langue avant l'affichage pour éviter un flash. */
(function () {
  var root = document.documentElement;
  var read = function (key) { try { return localStorage.getItem(key); } catch (e) { return null; } };
  var write = function (key, value) { try { localStorage.setItem(key, value); } catch (e) { /* stockage indisponible */ } };

  /* Thème : clair, sombre ou celui de l'appareil. */
  var media = window.matchMedia('(prefers-color-scheme: dark)');
  var theme = function () { return read('theme') || 'auto'; };
  var apply = function () {
    var dark = theme() === 'dark' || (theme() === 'auto' && media.matches);
    root.setAttribute('data-theme', dark ? 'dark' : 'light');
  };
  media.addEventListener('change', apply);
  apply();
  window.RioTheme = { get: theme, set: function (value) { write('theme', value); apply(); } };

  /* Langue : ?lang=es dans l'adresse, sinon le dernier choix, sinon celle du navigateur. */
  var known = ['fr', 'en', 'es'];
  var asked = new URLSearchParams(location.search).get('lang');
  if (known.indexOf(asked) >= 0) write('rio-lang', asked); else asked = null;
  var browser = (navigator.languages || [navigator.language || '']).map(function (l) { return l.slice(0, 2).toLowerCase(); });
  var lang = [asked, read('rio-lang')].concat(browser, 'en').filter(function (l) { return known.indexOf(l) >= 0; })[0];
  window.RioLang = {
    current: lang,
    set: function (value) {
      write('rio-lang', value);
      var url = new URL(location.href);
      url.searchParams.delete('lang');
      if (url.href === location.href) location.reload(); else location.replace(url);
    }
  };
  root.lang = lang;
  // Les pages sont écrites en français : on les masque le temps de les traduire.
  if (lang !== 'fr') {
    root.classList.add('translating');
    setTimeout(function () { root.classList.remove('translating'); }, 3000);
  }
})();
