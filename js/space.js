/* Menu latéral des pages de l'espace personnel. */
(async function () {
  const { html, put, $, icon, t } = Rio;
  const nav = $('#side-nav');
  const here = location.pathname.split('/').pop();
  const user = await Rio.requireUser();
  const account = await Rio.getAccount().catch(() => null);
  put(nav, html`${[['profile.html', 'grid', 'Mes annonces'], ['messages.html', 'chat', 'Messages'], ['favoris.html', 'heart', 'Favoris'], ...(account?.business ? [['abonnement.html', 'card', 'Abonnement']] : []), ['edit-profile.html', 'edit', 'Modifier mon profil'], [Rio.sellerUrl(user.id), 'store', 'Ma page publique']]
    .map(([href, i, text]) => html`<a href="${href}" ${here === href ? html`aria-current="page"` : ''}>${icon(i)}${t(text)}${i === 'chat' ? html`<b class="count" data-unread hidden></b>` : ''}</a>`)}
    <button type="button" data-logout>${icon('logout')}Se déconnecter</button>`);
  Rio.refreshUnread();
})();
