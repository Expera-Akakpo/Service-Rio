(async function () {
  const { db, html, put, $, icon, t, locale } = Rio;
  const user = await Rio.requireUser();
  const me = user.id;
  const chat = $('#chat'), listEl = $('#conversations'), pane = $('#pane');
  const messages = new Map(); // identifiant -> message, pour ne jamais afficher deux fois le même
  const titles = {};
  let people = {}, openId = null;

  const other = (m) => (m.sender_id === me ? m.receiver_id : m.sender_id);
  const thread = (id) => [...messages.values()].filter((m) => other(m) === id).sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
  const hour = (d) => new Date(d).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  const shortDate = (d) => new Date(d).toDateString() === new Date().toDateString() ? hour(d) : new Date(d).toLocaleDateString(locale, { day: 'numeric', month: 'short' });

  const learn = async (rows) => {
    rows.forEach((m) => messages.set(m.id, m));
    const ids = [...new Set(rows.map(other))];
    people = { ...people, ...await Rio.getSellers(ids) };
    const unknown = [...new Set(rows.map((m) => m.product_id))].filter((id) => id && !(id in titles));
    if (unknown.length) {
      const { data } = await db.from('products').select('id, name').in('id', unknown);
      unknown.forEach((id) => { titles[id] = data?.find((p) => p.id === id)?.name || null; });
    }
  };

  const drawList = () => {
    const ids = [...new Set([...messages.values()].sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).map(other))].filter((id) => id !== me);
    if (!ids.length) { put(listEl, html`<div class="chat-blank" style="padding-top:60px"><p>Aucune conversation.</p><p>Contactez un vendeur depuis son annonce.</p><a class="btn btn-primary" href="products.html">Voir les annonces</a></div>`); return; }
    put(listEl, ids.map((id) => {
      const all = thread(id), last = all[all.length - 1], unread = all.filter((m) => m.receiver_id === me && !m.is_read).length;
      return html`<button type="button" class="conv" data-open="${id}" ${id === openId ? html`aria-current="true"` : ''}>${Rio.avatar(people[id])}<div>
        <span class="top"><strong class="clip">${people[id].name}</strong><time>${shortDate(last.created_at)}</time></span><p class="preview clip">${last.sender_id === me ? `${t('Vous :')} ` : ''}${last.content}</p></div>${unread ? html`<b class="count">${unread}</b>` : ''}</button>`;
    }));
  };

  const drawLog = () => {
    const log = $('#log');
    let day = '', topic = null;
    put(log, thread(openId).map((m) => {
      const d = new Date(m.created_at).toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' });
      const newDay = d !== day, newTopic = m.product_id !== topic;
      day = d; topic = m.product_id;
      return html`${newDay ? html`<span class="day">${d}</span>` : ''}
        ${newTopic && titles[m.product_id] ? html`<span class="about">À propos de <a href="${Rio.productUrl(m.product_id)}">${titles[m.product_id]}</a></span>` : ''}
        <div class="msg ${m.sender_id === me ? 'mine' : ''}">${m.content}<time>${hour(m.created_at)}</time></div>`;
    }));
    log.scrollTop = log.scrollHeight;
  };

  const markRead = async () => {
    const ids = thread(openId).filter((m) => m.receiver_id === me && !m.is_read).map((m) => m.id);
    if (!ids.length) return;
    ids.forEach((id) => { messages.get(id).is_read = true; });
    await db.from('messages').update({ is_read: true }).in('id', ids);
    Rio.refreshUnread();
  };

  const open = (id) => {
    openId = id;
    chat.classList.add('open');
    put(pane, html`<div class="chat-head"><button type="button" class="icon-btn chat-back" aria-label="Retour aux conversations">${icon('back')}</button>${Rio.avatar(people[id])}
      <div class="grow"><strong class="clip" style="display:block">${people[id].name}</strong><a class="link" style="font-size:.9rem" href="${Rio.sellerUrl(id)}">Voir sa page</a></div></div>
      <div class="chat-log" id="log" role="log" aria-label="Messages"></div>
      <form class="chat-form"><label class="sr" for="reply">Votre message</label><textarea id="reply" class="input" rows="1" maxlength="2000" placeholder="Votre message"></textarea><button class="btn btn-primary" aria-label="Envoyer">${icon('send')}</button></form>`);
    drawLog();
    markRead().then(drawList);
    drawList();
    const form = $('form', pane), input = $('#reply');
    $('.chat-back', pane).onclick = () => { chat.classList.remove('open'); openId = null; put(pane, blank); drawList(); };
    input.oninput = () => { input.style.height = 'auto'; input.style.height = `${input.scrollHeight + 2}px`; };
    input.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); } };
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const content = input.value.trim(), btn = $('button', form);
      if (!content || btn.disabled) return;
      const last = thread(id).filter((m) => m.product_id).pop();
      btn.disabled = true;
      const { data, error } = await db.from('messages').insert({ receiver_id: id, product_id: last?.product_id ?? null, content }).select().single();
      btn.disabled = false;
      // Le texte reste dans le champ si l'envoi échoue.
      if (error) { console.error(error); Rio.toast("Le message n'est pas parti. Réessayez.", 'error'); return; }
      input.value = ''; input.style.height = 'auto';
      messages.set(data.id, data);
      if (openId === id) drawLog();
      drawList();
    });
  };
  const blank = html`<div class="chat-blank">${icon('chat')}<p>Choisissez une conversation.</p></div>`;
  put(pane, blank);
  listEl.addEventListener('click', (e) => { const b = e.target.closest('[data-open]'); if (b) open(b.dataset.open); });

  const { data, error } = await db.from('messages').select('id, content, created_at, is_read, product_id, sender_id, receiver_id')
    .or(`sender_id.eq.${me},receiver_id.eq.${me}`).order('created_at', { ascending: false }).limit(1000);
  if (error) { console.error(error); put(listEl, Rio.errorBox()); return; }
  await learn(data);
  drawList();
  const to = new URLSearchParams(location.search).get('to');
  if (to && people[to]) open(to);

  /* Nouveaux messages : on interroge la base régulièrement, seulement quand la page est visible. */
  const refresh = async () => {
    const newest = [...messages.values()].reduce((max, m) => (m.created_at > max ? m.created_at : max), '1970-01-01');
    const { data: rows } = await db.from('messages').select('id, content, created_at, is_read, product_id, sender_id, receiver_id')
      .eq('receiver_id', me).gt('created_at', newest).order('created_at').limit(200);
    const fresh = (rows || []).filter((m) => !messages.has(m.id));
    if (!fresh.length) return;
    await learn(fresh);
    if (fresh.some((m) => other(m) === openId)) { drawLog(); await markRead(); }
    drawList();
    Rio.refreshUnread();
  };
  const poll = async () => {
    if (!document.hidden) await refresh().catch((e) => console.error(e));
    setTimeout(poll, openId ? 4000 : 12000);
  };
  setTimeout(poll, 4000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh().catch((e) => console.error(e)); });
})();
