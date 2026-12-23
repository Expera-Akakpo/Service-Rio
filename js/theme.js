/* Chargé dans <head> : applique le thème avant l'affichage pour éviter un flash. */
(function () {
  var root = document.documentElement;
  var media = window.matchMedia('(prefers-color-scheme: dark)');

  function stored() {
    try { return localStorage.getItem('theme') || 'auto'; } catch (e) { return 'auto'; }
  }
  function apply() {
    var choice = stored();
    var dark = choice === 'dark' || (choice === 'auto' && media.matches);
    root.setAttribute('data-theme', dark ? 'dark' : 'light');
  }

  media.addEventListener('change', apply);
  apply();

  window.RioTheme = {
    get: stored,
    set: function (value) {
      try { localStorage.setItem('theme', value); } catch (e) { /* stockage indisponible */ }
      apply();
    }
  };
})();
