/* Traduction. Le français écrit dans les pages et les scripts sert de clé ;
   js/translations.js donne l'anglais et l'espagnol. Une phrase absente reste en français. */
window.RioI18n = (function () {
  const lang = window.RioLang.current;
  const column = { en: 0, es: 1 }[lang];
  const locale = { fr: 'fr-FR', en: 'en-US', es: 'es-DO' }[lang];
  const table = window.RIO_TRANSLATIONS;
  const HOLE = '\u0001'; // marque l'emplacement d'une valeur dans un gabarit

  // t('Bonjour {name}', { name: 'Ana' })
  const t = (text, values) => {
    let out = String(text ?? '');
    if (column !== undefined) out = table[out.replace(/[\s\u00a0]+/g, ' ').trim()]?.[column] ?? out;
    return values ? out.replace(/\{(\w+)\}/g, (_, k) => values[k]) : out;
  };
  // Traduit en gardant les espaces qui entourent le texte.
  const segment = (s) => s.trim() ? s.match(/^\s*/)[0] + t(s.trim()) + s.match(/\s*$/)[0] : s;

  /* Textes fixes d'un gabarit html`...`. Les valeurs insérées (nom d'une annonce,
     message d'une personne) ne passent jamais par ici : elles ne sont pas traduites. */
  const cache = new WeakMap();
  const template = (parts) => {
    if (column === undefined) return parts;
    if (!cache.has(parts)) {
      cache.set(parts, parts.join(HOLE).replace(/<[^>]*>|[^<]+/g, (m) => m[0] === '<'
        ? m.replace(/\b(aria-label|placeholder|title|alt)="([^"\u0001]+)"/g, (_, name, value) => `${name}="${t(value)}"`)
        : m.split(HOLE).map(segment).join(HOLE)).split(HOLE));
    }
    return cache.get(parts);
  };

  /* Page HTML : une seule fois, avant l'affichage de toute donnée. */
  if (column !== undefined) {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) walker.currentNode.data = segment(walker.currentNode.data);
    document.querySelectorAll('[aria-label], [placeholder], [title], [alt]').forEach((el) => {
      ['aria-label', 'placeholder', 'title', 'alt'].forEach((a) => { if (el.getAttribute(a)) el.setAttribute(a, t(el.getAttribute(a))); });
    });
    document.title = t(document.title);
    const description = document.querySelector('meta[name=description]');
    if (description) description.content = t(description.content);
  }
  document.documentElement.classList.remove('translating');
  return { lang, locale, t, template };
})();
