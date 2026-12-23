(async function () {
  const { cfg, html, put, $, icon, t, catalogUrl } = Rio;
  const cats = cfg.categories;

  put($('#home-cats'), cats.map((c) => html`<a href="${catalogUrl({ type: c.value })}">${icon(c.icon)}${t(c.value)}${icon('right')}</a>
    ${c.children.filter((s) => s !== 'Autre').slice(0, 2).map((s) => html`<a class="sub" href="${catalogUrl({ type: c.value, sub: s })}">${t(s)}</a>`)}`));

  Rio.getAccount().catch(() => null).then((account) => {
    if (!account) return;
    put($('#home-welcome'), html`<div class="seller-line">${Rio.avatar(account)}<div><strong>${account.name}</strong><span class="muted">Bon retour parmi nous</span></div></div>
      <a class="btn btn-primary btn-block" href="form.html">${icon('plus')}Publier une annonce</a>
      <a class="btn btn-outline btn-block" href="profile.html">Gérer mes annonces</a>`);
  });

  const recent = $('#recent'), city = Rio.getCity();
  put(recent, Rio.skeletons(6));
  const inCity = (q) => city ? q.contains('cities', [city]) : q;
  if (city) $('#recent-title').textContent = t('Dernières annonces à {city}', { city });

  try {
    const [latest, loved, ...byCat] = await Promise.all([
      Rio.load(inCity(Rio.query()).order('created_at', { ascending: false }).limit(12)),
      Rio.load(inCity(Rio.query()).gt('likes_count', 0).order('likes_count', { ascending: false }).limit(6)),
      ...cats.map((c) => Rio.load(inCity(Rio.query()).eq('type', c.value).order('created_at', { ascending: false }).limit(6)))
    ]);
    put(recent, latest.length ? Rio.cards(latest) : Rio.empty({ iconName: 'tag', title: city ? t('Aucune annonce à {city} pour le moment', { city }) : 'Aucune annonce pour le moment', text: 'La première annonce publiée apparaîtra ici.', action: html`<a class="btn btn-primary" href="form.html">Publier une annonce</a>` }));
    if (loved.length >= 4) { put($('#popular'), Rio.cards(loved)); $('#popular-section').hidden = false; }
    // Une rubrique n'a sa propre rangée que si elle est assez fournie.
    put($('#by-category'), cats.map((c, i) => byCat[i].length < 4 ? '' : html`<section class="section wrap"><div class="section-head"><h2>${t(c.value)}</h2><a href="${catalogUrl({ type: c.value })}">Tout voir</a></div><div class="grid grid-row">${Rio.cards(byCat[i])}</div></section>`));
  } catch (error) {
    console.error(error);
    put(recent, Rio.errorBox());
  }
})();
