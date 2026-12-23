(async function () {
  const { db, html, put, $, icon, t } = Rio;
  const user = await Rio.requireUser();
  const list = $('#my-ads'), stats = $('#stats');
  try {
    const account = await Rio.getAccount();
    const [products, unread, subEnd] = await Promise.all([
      Rio.load(Rio.query().eq('user_id', user.id).order('created_at', { ascending: false })),
      db.from('messages').select('id', { count: 'exact', head: true }).eq('receiver_id', user.id).eq('is_read', false),
      account.business ? Rio.getSubscriptionEnd() : null
    ]);
    $('#hello').textContent = t('Bonjour {name}', { name: account.name });
    const drawStats = () => put(stats, html`<div><b>${products.length}</b><span>${t(products.length === 1 ? 'annonce en ligne' : 'annonces en ligne')}</span></div>
      <div><b>${products.reduce((n, p) => n + p.likes, 0)}</b><span>mises en favori</span></div>
      <a href="messages.html"><b>${unread.count || 0}</b><span>${t(unread.count === 1 ? 'message non lu' : 'messages non lus')}</span></a>
      ${account.business ? html`<a href="abonnement.html"><b>${subEnd ? `${Math.ceil((subEnd - Date.now()) / 864e5)} ${t('j')}` : t('Inactif')}</b><span>${t(subEnd ? "d'abonnement restants" : 'abonnement')}</span></a>` : html`<div><b>Gratuit</b><span>compte particulier</span></div>`}`);
    drawStats();
    if (account.business && !subEnd) {
      Rio.setNotice($('#sub-notice'), html`Un abonnement est nécessaire pour publier avec un compte entreprise. <a class="link" href="abonnement.html">Choisir une formule</a>`, 'info');
    }
    const none = () => put(list, Rio.empty({ iconName: 'tag', title: 'Vous n\'avez pas encore d\'annonce', text: 'Ajoutez des photos, un prix et une ville : votre annonce est en ligne aussitôt.', action: html`<a class="btn btn-primary" href="form.html">${icon('plus')}Publier une annonce</a>` }));
    if (!products.length) { none(); return; }
    put(list, html`<div class="panel manage">${products.map((p) => html`<div class="manage-row" data-row="${p.id}">
      <a class="thumb" href="${Rio.productUrl(p.id)}" tabindex="-1" aria-hidden="true">${Rio.media(p)}</a>
      <div><a class="name" href="${Rio.productUrl(p.id)}">${p.name}</a><p><span class="price" style="font-size:1rem">${Rio.formatPrice(p)}</span></p><p class="muted" style="font-size:.9rem">${t(p.sub_type)}, ${Rio.cityText(p)}</p></div>
      <div class="state muted" style="font-size:.9rem">${Rio.timeAgo(p.created_at)}<br>${Rio.plural(p.likes, 'favori', 'favoris')}</div>
      <div class="manage-actions"><a class="btn btn-outline btn-sm" href="form.html?id=${p.id}">${icon('edit')}Modifier</a><button type="button" class="icon-btn" data-delete="${p.id}" aria-label="${t('Supprimer {name}', { name: p.name })}">${icon('trash')}</button></div></div>`)}</div>`);

    list.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-delete]');
      if (!btn) return;
      const i = products.findIndex((p) => String(p.id) === btn.dataset.delete);
      if (!await Rio.confirmDialog('Supprimer cette annonce ?', t('« {name} » ne sera plus visible sur le site.', { name: products[i].name }), 'Supprimer')) return;
      const { error } = await db.from('products').update({ is_deleted: true }).eq('id', products[i].id);
      if (error) { console.error(error); Rio.toast("L'annonce n'a pas pu être supprimée.", 'error'); return; }
      products.splice(i, 1);
      btn.closest('.manage-row').remove();
      drawStats();
      if (!products.length) none();
      Rio.toast('Annonce supprimée');
    });
  } catch (error) { console.error(error); put(list, Rio.errorBox()); }
})();
