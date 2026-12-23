/* En-tête, pied de page et navigation mobile, identiques sur toutes les pages. */
(function () {
  const { cfg, db, html, put, $, $$, icon, t, catalogUrl, getUser, getAccount, avatar } = Rio;
  const page = document.body.dataset.page;
  const params = new URLSearchParams(location.search);
  const cats = cfg.categories;
  const current = (p) => p === page;

  const languages = [['fr', 'Français'], ['en', 'English'], ['es', 'Español']];
  const themeChoices = [['light', 'sun', 'Clair'], ['dark', 'moon', 'Sombre'], ['auto', 'auto', 'Automatique']];

  put($('#site-header'), html`
    <a class="skip" href="#main">Aller au contenu</a>
    <div class="topbar"><div class="wrap">
      <span>Vous traitez directement avec le vendeur : WhatsApp, e-mail ou chat.</span>
      <nav aria-label="Liens utiles">
        <a href="aide.html">Aide</a><a href="apropos.html">À propos</a><a href="register-business.html">Compte entreprise</a>
        <label class="lang-pick">${icon('globe')}<span class="sr">Langue</span>
          <select id="lang-pick">${languages.map(([v, name]) => html`<option value="${v}">${name}</option>`)}</select></label>
        <div class="theme-switch" role="group" aria-label="Thème">
          ${themeChoices.map(([v, i, name]) => html`<button type="button" data-theme-choice="${v}" title="${t(name)}" aria-label="${t('Thème')} : ${t(name)}">${icon(i)}</button>`)}
        </div>
      </nav>
    </div></div>
    <div class="masthead"><div class="wrap">
      <a class="logo" href="index.html" aria-label="Service Rio, accueil"><img src="img/logo-rio.png" width="360" height="194" alt=""></a>
      <form class="search" action="products.html" role="search">
        <label class="sr" for="search-cat">Catégorie</label>
        <select id="search-cat" name="type"><option value="">Toutes catégories</option>${cats.map((c) => html`<option value="${c.value}">${t(c.value)}</option>`)}</select>
        <label class="sr" for="search-q">Rechercher</label>
        <input id="search-q" name="q" type="search" placeholder="Que cherchez-vous ?" autocomplete="off">
        <button type="submit" aria-label="Rechercher">${icon('search')}<span>Rechercher</span></button>
      </form>
      <div class="head-actions">
        <a class="head-link" href="messages.html"><span class="head-icon">${icon('chat')}<b class="count" data-unread hidden></b></span><span>Messages</span></a>
        <a class="head-link" href="favoris.html">${icon('heart')}<span>Favoris</span></a>
        <div class="account" id="account"><a class="head-link" href="login.html">${icon('user')}<span>Connexion</span></a></div>
        <a class="btn btn-primary head-publish" href="form.html">${icon('plus')}Publier</a>
      </div>
    </div></div>
    <div class="catbar"><div class="wrap">
      <div class="mega">
        <button type="button" class="mega-btn" aria-expanded="false" aria-controls="mega-panel">${icon('menu')}Catégories</button>
        <div class="mega-panel" id="mega-panel" hidden>
          ${cats.map((c) => html`<section><h3><a href="${catalogUrl({ type: c.value })}">${icon(c.icon)}${t(c.value)}</a></h3>
            <ul>${c.children.map((s) => html`<li><a href="${catalogUrl({ type: c.value, sub: s })}">${t(s)}</a></li>`)}</ul></section>`)}
        </div>
      </div>
      <nav class="catlinks" aria-label="Rubriques">
        <a href="products.html">Toutes les annonces</a>
        ${cats.map((c) => html`<a href="${catalogUrl({ type: c.value })}">${t(c.value)}</a>`)}
        <a href="entreprises.html">Entreprises</a>
      </nav>
      <div class="city-pick">
        <button type="button" class="locate" data-locate title="${t('Utiliser ma position')}" aria-label="Utiliser ma position">${icon('locate')}</button>
        <label class="sr" for="city-pick">Ville</label>
        <select id="city-pick"><option value="">Toutes les villes</option>${cfg.cities.map((c) => html`<option>${c}</option>`)}</select>
      </div>
    </div></div>`);

  const social = Object.entries({ whatsapp: 'WhatsApp', facebook: 'Facebook', x: 'X', youtube: 'YouTube' }).filter(([k]) => cfg.social[k]);
  put($('#site-footer'), html`
    <div class="wrap foot-grid">
      <div class="foot-brand">
        <a class="logo" href="index.html" aria-label="Service Rio, accueil"><img src="img/logo-rio.png" width="360" height="194" alt=""></a>
        <p>Petites annonces, services et entreprises en République dominicaine. Service Rio met en relation : le paiement et la remise se règlent entre vous et le vendeur.</p>
        <form id="newsletter" novalidate>
          <label for="newsletter-email">Recevoir les nouveautés par e-mail</label>
          <div class="inline-form"><input id="newsletter-email" type="email" required placeholder="nom@exemple.com" autocomplete="email"><button class="btn btn-light">S'inscrire</button></div>
          <p class="form-note" role="status"></p>
        </form>
      </div>
      <nav aria-label="Acheter"><h3>Acheter</h3><ul>
        <li><a href="products.html">Toutes les annonces</a></li>${cats.map((c) => html`<li><a href="${catalogUrl({ type: c.value })}">${t(c.value)}</a></li>`)}<li><a href="entreprises.html">Entreprises</a></li></ul></nav>
      <nav aria-label="Vendre"><h3>Vendre</h3><ul>
        <li><a href="form.html">Publier une annonce</a></li><li><a href="register-business.html">Ouvrir un compte entreprise</a></li><li><a href="abonnement.html">Abonnement entreprise</a></li><li><a href="profile.html">Mon espace</a></li></ul></nav>
      <nav aria-label="Service Rio"><h3>Service Rio</h3><ul>
        <li><a href="apropos.html">À propos</a></li><li><a href="aide.html">Aide et sécurité</a></li><li><a href="apropos.html#contact">Nous contacter</a></li><li><a href="mailto:${cfg.contactEmail}">${cfg.contactEmail}</a></li>
        ${social.map(([k, n]) => html`<li><a href="${cfg.social[k]}" target="_blank" rel="noopener">${n}</a></li>`)}</ul></nav>
    </div>
    <div class="wrap foot-end">© ${new Date().getFullYear()} Service Rio. Conçu par Expéra AKAKPO.</div>`);

  document.body.insertAdjacentHTML('beforeend', html`<nav class="tabbar" aria-label="Navigation mobile">
    ${[['index.html', 'home', 'Accueil', 'home'], ['products.html', 'grid', 'Annonces', 'catalog'], ['form.html', 'plus', 'Publier', 'publish'], ['messages.html', 'chat', 'Messages', 'messages'], ['profile.html', 'user', 'Compte', 'account']]
      .map(([href, i, text, p]) => html`<a href="${href}" class="${p === 'publish' ? 'tab-publish' : ''}" ${current(p) ? html`aria-current="page"` : ''}><span class="head-icon">${icon(i)}${p === 'messages' ? html`<b class="count" data-unread hidden></b>` : ''}</span><span>${t(text)}</span></a>`)}
  </nav>`.toString());

  /* Recherche et ville */
  $('#search-q').value = params.get('q') || '';
  $('#search-cat').value = params.get('type') || '';
  const cityPick = $('#city-pick');
  cityPick.value = Rio.getCity();
  cityPick.onchange = () => {
    Rio.setCity(cityPick.value);
    if (page === 'catalog') { params.delete('page'); cityPick.value ? params.set('city', cityPick.value) : params.delete('city'); location.search = params; } else location.href = catalogUrl({ city: cityPick.value });
  };
  $('.search').addEventListener('submit', (e) => {
    e.preventDefault();
    location.href = catalogUrl({ q: $('#search-q').value.trim(), type: $('#search-cat').value, city: Rio.getCity() });
  });

  /* Localisation : elle sert seulement à choisir la ville. La position ne quitte pas l'appareil. */
  const ASKED = 'rio-location-asked', FAR_KM = 120;
  const wasAsked = () => { try { return localStorage.getItem(ASKED) || Rio.getCity(); } catch (e) { return true; } };
  const distance = (a, b) => {
    const rad = Math.PI / 180;
    const x = (b[1] - a[1]) * rad * Math.cos((a[0] + b[0]) / 2 * rad), y = (b[0] - a[0]) * rad;
    return 6371 * Math.hypot(x, y);
  };
  const locate = (btn) => {
    if (!navigator.geolocation) { Rio.toast('Votre navigateur ne donne pas la position. Choisissez votre ville dans la liste.', 'error'); return; }
    btn.disabled = true;
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      btn.disabled = false;
      const here = [coords.latitude, coords.longitude];
      const [city, km] = cfg.cities.map((c) => [c, distance(here, cfg.cityPositions[c])]).sort((a, b) => a[1] - b[1])[0];
      if (km > FAR_KM) { Rio.toast('Vous êtes loin de nos villes : toutes les annonces restent affichées.'); return; }
      Rio.setCity(city);
      cityPick.value = city;
      if (page === 'home') location.reload();
      else if (page === 'catalog') cityPick.onchange();
      else Rio.toast(t('Votre ville : {city}', { city }));
    }, ({ code }) => {
      btn.disabled = false;
      Rio.toast(code === 1 ? 'La localisation est bloquée. Autorisez-la dans votre navigateur ou choisissez votre ville dans la liste.' : 'Position introuvable. Choisissez votre ville dans la liste.', 'error');
    }, { timeout: 15000, maximumAge: 600000 });
  };
  $('.locate').onclick = (e) => locate(e.currentTarget);

  // À la première visite, le site propose d'activer la localisation.
  if (['home', 'catalog'].includes(page) && navigator.geolocation && !wasAsked()) {
    const ask = document.createElement('section');
    ask.className = 'ask-location';
    ask.setAttribute('aria-label', t('Localisation'));
    put(ask, html`${icon('pin')}<div><h2>Voir les annonces près de vous ?</h2>
      <p>Activez la localisation pour afficher votre ville. Votre position reste sur votre appareil.</p>
      <div class="ask-actions"><button type="button" class="btn btn-primary btn-sm" data-yes-location>Activer la localisation</button><button type="button" class="btn btn-outline btn-sm" data-later>Plus tard</button></div></div>`);
    document.body.append(ask);
    const close = () => { try { localStorage.setItem(ASKED, '1'); } catch (e) { /* stockage indisponible */ } ask.remove(); };
    $('[data-later]', ask).onclick = close;
    $('[data-yes-location]', ask).onclick = () => { close(); locate($('.locate')); };
  }

  /* Menu des catégories */
  const megaBtn = $('.mega-btn'), mega = $('#mega-panel');
  const toggleMega = (open) => { mega.hidden = !open; megaBtn.setAttribute('aria-expanded', open); };
  megaBtn.onclick = () => toggleMega(mega.hidden);
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.mega')) toggleMega(false);
    $$('details.menu[open]').forEach((d) => { if (!d.contains(e.target)) d.open = false; });
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !mega.hidden) { toggleMega(false); megaBtn.focus(); } });

  /* Thème */
  const markTheme = () => $$('[data-theme-choice]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.themeChoice === RioTheme.get()));
  $$('[data-theme-choice]').forEach((b) => { b.onclick = () => { RioTheme.set(b.dataset.themeChoice); markTheme(); }; });
  markTheme();

  /* Langue */
  const langPick = $('#lang-pick');
  langPick.value = RioLang.current;
  langPick.onchange = () => RioLang.set(langPick.value);

  /* Compte connecté et messages non lus */
  const refreshUnread = async () => {
    const user = await getUser();
    if (!user) return;
    const { count } = await db.from('messages').select('id', { count: 'exact', head: true }).eq('receiver_id', user.id).eq('is_read', false);
    $$('[data-unread]').forEach((b) => { b.hidden = !count; b.textContent = count > 9 ? '9+' : count || ''; });
  };
  Rio.refreshUnread = refreshUnread;

  (async () => {
    const account = await getAccount().catch(() => null);
    const user = await getUser();
    if (!user) return;
    const name = account?.name || t('Mon compte');
    put($('#account'), html`<details class="menu"><summary class="head-link">${avatar(account || { name }, 'avatar-xs')}<span class="clip">${name.split(' ')[0]}</span></summary>
      <div class="menu-panel"><p class="menu-title">${name}<small>${user.email}</small></p>
        <a href="profile.html">${icon('grid')}Mes annonces</a><a href="messages.html">${icon('chat')}Messages</a><a href="favoris.html">${icon('heart')}Favoris</a>
        ${account?.business ? html`<a href="abonnement.html">${icon('card')}Abonnement</a>` : ''}<a href="${Rio.sellerUrl(user.id)}">${icon('store')}Ma page publique</a><a href="edit-profile.html">${icon('edit')}Modifier mon profil</a>
        <button type="button" data-logout>${icon('logout')}Se déconnecter</button></div></details>`);
    refreshUnread();
  })();
  document.addEventListener('click', (e) => { if (e.target.closest('[data-logout]')) Rio.logout(); });

  /* Infolettre */
  const news = $('#newsletter');
  news.addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = $('#newsletter-email'), note = $('.form-note', news);
    if (!input.value.trim() || !input.checkValidity()) { note.textContent = t('Saisissez une adresse du type nom@exemple.com.'); return; }
    const { error } = await Rio.busy($('button', news), 'Envoi', () => db.from('newsletter_subscriptions').insert({ email: input.value.trim().toLowerCase() }));
    // Une adresse déjà inscrite reçoit la même réponse : on ne révèle pas qui est abonné.
    if (error && error.code !== '23505') { note.textContent = t("L'inscription n'a pas abouti. Réessayez dans un instant."); return; }
    note.textContent = t('Inscription enregistrée. Merci !');
    news.reset();
  });
})();
