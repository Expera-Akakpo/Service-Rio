/* Fonctions communes à toutes les pages : accès aux données, session, affichage. */
window.Rio = (function () {
  const cfg = window.RIO_CONFIG;
  const db = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey);

  /* ---------- HTML sûr ----------
     html`...${valeur}...` échappe toujours les valeurs insérées, sauf si elles
     viennent elles-mêmes de html`...`. Aucun texte saisi par un utilisateur ne
     peut donc être exécuté comme du code. */
  class Safe { constructor(s) { this.s = s; } toString() { return this.s; } }
  const escape = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const render = (v) => {
    if (v === null || v === undefined || v === false || v === true) return '';
    if (v instanceof Safe) return v.s;
    if (Array.isArray(v)) return v.map(render).join('');
    return escape(v);
  };
  const html = (parts, ...values) => new Safe(parts.reduce((out, p, i) => out + p + (i < values.length ? render(values[i]) : ''), ''));
  const put = (el, content) => { el.innerHTML = render(content); return el; };

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const icon = (name, cls = '') => new Safe(`<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${window.RIO_ICONS[name] || ''}</svg>`);

  /* ---------- Formats ---------- */
  const label = (value) => cfg.labels[value] || value || '';
  const formatPrice = (product) => {
    const n = Number(product.price);
    if (!n) return product.sub_type === 'Objets gratuits' ? 'Gratuit' : 'Prix à discuter';
    return `${cfg.currency} ${n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
  };
  const formatDate = (d) => new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  const timeAgo = (d) => {
    const days = Math.floor((Date.now() - new Date(d)) / 864e5);
    if (days < 1) return "Aujourd'hui";
    if (days === 1) return 'Hier';
    if (days < 30) return `Il y a ${days} jours`;
    if (days < 365) return `Il y a ${Math.floor(days / 30)} mois`;
    return formatDate(d);
  };
  const plural = (n, one, many) => `${n.toLocaleString('fr-FR')} ${n > 1 ? many : one}`;
  /* Numéro au format international, ou '' si l'indicatif manque : mieux vaut masquer
     le bouton que d'ouvrir une conversation avec un inconnu. */
  const whatsappNumber = (raw) => {
    const text = String(raw || '').trim();
    const digits = text.replace(/\D/g, '').replace(/^00/, '');
    if (/^(809|829|849)\d{7}$/.test(digits) && !text.startsWith('+')) return `1${digits}`;
    const hasDialCode = text.startsWith('+') || text.startsWith('00') || digits.length >= 11;
    return hasDialCode && digits.length >= 8 && digits.length <= 15 ? digits : '';
  };
  const productUrl = (id) => `product-detail.html?id=${encodeURIComponent(id)}`;
  const sellerUrl = (id) => `avisprofile.html?id=${encodeURIComponent(id)}`;
  const catalogUrl = (params) => {
    const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v));
    return `products.html${q.toString() ? `?${q}` : ''}`;
  };

  /* ---------- Session ---------- */
  let sessionPromise;
  const getUser = () => {
    sessionPromise = sessionPromise || db.auth.getSession().then(({ data }) => data.session?.user || null);
    return sessionPromise;
  };
  const loginUrl = () => {
    const here = location.pathname.split('/').pop() + location.search;
    return `login.html?next=${encodeURIComponent(here || 'index.html')}`;
  };
  // Seules les pages du site sont acceptées après connexion (pas d'adresse externe).
  const nextPage = () => {
    const next = new URLSearchParams(location.search).get('next') || '';
    return /^[a-z0-9-]+\.html(\?[^#]*)?$/i.test(next) ? next : 'profile.html';
  };
  const requireUser = async () => {
    const user = await getUser();
    if (!user) { location.replace(loginUrl()); return new Promise(() => {}); }
    return user;
  };
  const logout = async () => { await db.auth.signOut(); location.href = 'index.html'; };

  /* ---------- Profils ---------- */
  const asBusiness = (b) => ({ id: b.id, name: b.company_name || 'Entreprise', photo: b.logo_url, business: true });
  const asPerson = (p) => ({ id: p.id, name: `${p.first_name || ''} ${p.last_name || ''}`.trim() || 'Utilisateur', photo: p.photo, business: false });
  const sellerCache = new Map();
  const getSellers = async (ids) => {
    const missing = [...new Set(ids)].filter((id) => id && !sellerCache.has(id));
    if (missing.length) {
      const [people, companies] = await Promise.all([
        db.from('profiles').select('id, first_name, last_name, photo').in('id', missing),
        db.from('businesses').select('id, company_name, logo_url').in('id', missing)
      ]);
      (people.data || []).forEach((p) => sellerCache.set(p.id, asPerson(p)));
      (companies.data || []).forEach((b) => sellerCache.set(b.id, asBusiness(b)));
    }
    return Object.fromEntries(ids.map((id) => [id, sellerCache.get(id) || { id, name: 'Utilisateur', photo: null, business: false }]));
  };

  /* Compte connecté, avec sa fiche complète. Si l'inscription a été confirmée par
     e-mail, la fiche n'existe pas encore : elle est créée ici, à la première connexion. */
  let accountPromise;
  const getAccount = (refresh) => {
    if (refresh) accountPromise = null;
    accountPromise = accountPromise || loadAccount();
    return accountPromise;
  };
  const loadAccount = async () => {
    const user = await getUser();
    if (!user) return null;
    const [b, p] = await Promise.all([
      db.from('businesses').select('*').eq('id', user.id).maybeSingle(),
      db.from('profiles').select('*').eq('id', user.id).maybeSingle()
    ]);
    if (b.error || p.error) throw (b.error || p.error);
    if (b.data) return { user, row: b.data, ...asBusiness(b.data), phone: b.data.phone_number, email: b.data.professional_email };
    if (p.data) return { user, row: p.data, ...asPerson(p.data), phone: p.data.phone, email: p.data.email };
    await createProfile(user);
    return loadAccount();
  };
  const createProfile = async (user, photoUrl = null) => {
    const m = user.user_metadata || {};
    const result = m.is_business
      ? await db.from('businesses').insert({
        id: user.id, company_name: m.company_name || m.full_name || 'Entreprise', registration_number: m.registration_number || '',
        full_address: m.full_address || '', activity_sector: m.activity_sector || '', company_description: m.company_description || '',
        representative_name: m.representative_name || m.full_name || '', representative_role: m.representative_role || '',
        professional_email: user.email, phone_number: m.phone || '', logo_url: photoUrl
      })
      : await db.from('profiles').insert({
        id: user.id, first_name: m.first_name || user.email.split('@')[0], last_name: m.last_name || '',
        phone: m.phone || '', email: user.email, photo: photoUrl
      });
    if (result.error && result.error.code !== '23505') throw result.error;
  };
  const getSubscriptionEnd = async (userId) => {
    const { data, error } = await db.from('subscriptions').select('end_date').eq('user_id', userId)
      .gt('end_date', new Date().toISOString()).order('end_date', { ascending: false }).limit(1);
    if (error) throw error;
    return data[0] ? new Date(data[0].end_date) : null;
  };

  /* ---------- Fichiers ---------- */
  const uploadFile = async (userId, file) => {
    const ext = (file.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '');
    const path = `public/${userId}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error } = await db.storage.from('user-files').upload(path, file, { contentType: file.type });
    if (error) throw error;
    return db.storage.from('user-files').getPublicUrl(path).data.publicUrl;
  };
  // Les photos de téléphone dépassent souvent la limite : on les réduit avant l'envoi.
  const shrinkImage = async (file, maxSide = 1600) => {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const ratio = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * ratio);
    canvas.height = Math.round(bitmap.height * ratio);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.84, 0.7, 0.55]) {
      const blob = await new Promise((done) => canvas.toBlob(done, 'image/jpeg', quality));
      if (blob && blob.size <= 1000 * 1024) return new File([blob], 'photo.jpg', { type: 'image/jpeg' });
    }
    throw new Error('Cette image est trop lourde, même après réduction.');
  };

  /* ---------- Petits composants ---------- */
  const avatar = (person, cls = '') => person?.photo
    ? html`<img class="avatar ${cls}" src="${person.photo}" alt="" loading="lazy">`
    : html`<span class="avatar avatar-initials ${cls}" aria-hidden="true">${(person?.name || '?').split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase()}</span>`;
  const businessBadge = (person) => person?.business ? html`<span class="badge badge-business">${icon('building')}Entreprise</span>` : '';
  const empty = ({ iconName = 'info', title, text = '', action = '' }) => html`
    <div class="empty">${icon(iconName)}<h3>${title}</h3>${text && html`<p>${text}</p>`}${action}</div>`;
  const errorBox = (text) => empty({ iconName: 'alert', title: 'Le chargement a échoué', text: text || 'Vérifiez votre connexion, puis réessayez.', action: html`<button class="btn btn-outline" onclick="location.reload()">Réessayer</button>` });

  const toast = (message, kind = 'ok') => {
    let zone = $('#toasts');
    if (!zone) { zone = document.createElement('div'); zone.id = 'toasts'; zone.setAttribute('role', 'status'); document.body.append(zone); }
    const el = document.createElement('div');
    el.className = `toast toast-${kind}`;
    put(el, html`${icon(kind === 'ok' ? 'check' : 'alert')}<span>${message}</span>`);
    zone.append(el);
    setTimeout(() => el.remove(), 4500);
  };

  const openDialog = (content, cls = '') => {
    const dlg = document.createElement('dialog');
    dlg.className = `dialog ${cls}`;
    put(dlg, html`<button class="dialog-close icon-btn" aria-label="Fermer">${icon('x')}</button>${content}`);
    document.body.append(dlg);
    $('.dialog-close', dlg).onclick = () => dlg.close();
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
    dlg.addEventListener('close', () => dlg.remove());
    dlg.showModal();
    return dlg;
  };
  const confirmDialog = (title, text, action) => new Promise((done) => {
    const dlg = openDialog(html`<h2>${title}</h2><p class="muted">${text}</p>
      <div class="row-end"><button class="btn btn-ghost" data-no>Annuler</button><button class="btn btn-danger" data-yes>${action}</button></div>`, 'dialog-small');
    let ok = false;
    $('[data-no]', dlg).onclick = () => dlg.close();
    $('[data-yes]', dlg).onclick = () => { ok = true; dlg.close(); };
    dlg.addEventListener('close', () => done(ok));
  });

  // Désactive le bouton pendant une action et affiche les erreurs au même endroit.
  const busy = async (button, text, task) => {
    const before = button.innerHTML;
    button.disabled = true;
    put(button, html`<span class="spinner"></span>${text}`);
    try { return await task(); } finally { button.disabled = false; button.innerHTML = before; }
  };
  const authError = (error) => {
    const m = error?.message || '';
    if (/invalid login credentials/i.test(m)) return 'E-mail ou mot de passe incorrect.';
    if (/email not confirmed/i.test(m)) return "Confirmez d'abord votre adresse avec le lien reçu par e-mail.";
    if (/already registered/i.test(m)) return 'Un compte existe déjà avec cet e-mail. Connectez-vous.';
    if (/password should be|weak password/i.test(m)) return 'Choisissez un mot de passe plus long (6 caractères au minimum).';
    if (/same.*password|different from the old/i.test(m)) return "Le nouveau mot de passe doit être différent de l'ancien.";
    if (/rate limit|security purposes/i.test(m)) return 'Trop de tentatives. Patientez une minute, puis réessayez.';
    if (/failed to fetch|network/i.test(m)) return 'Connexion impossible. Vérifiez votre accès à Internet.';
    return m || 'Une erreur est survenue. Réessayez.';
  };
  const setNotice = (el, message, kind = 'error') => {
    el.hidden = !message;
    el.className = `notice notice-${kind}`;
    put(el, message ? html`${icon(kind === 'ok' ? 'check' : kind === 'info' ? 'info' : 'alert')}<span>${message}</span>` : '');
    if (message) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };
  // Affiche l'erreur sous chaque champ vide ou invalide ; renvoie true si tout est bon.
  const validate = (form) => {
    let first;
    $$('input, select, textarea', form).forEach((input) => {
      const field = input.closest('.field');
      if (!field || input.disabled || input.closest('[hidden]')) return;
      const hint = $('.field-error', field) || field.appendChild(Object.assign(document.createElement('p'), { className: 'field-error' }));
      let msg = '';
      const v = input.validity;
      if (v.valueMissing || (input.required && input.type !== 'file' && !input.value.trim())) msg = 'Ce champ est obligatoire.';
      else if (v.typeMismatch && input.type === 'email') msg = 'Saisissez une adresse du type nom@exemple.com.';
      else if (v.tooShort) msg = `${input.minLength} caractères au minimum.`;
      else if (!v.valid) msg = 'Valeur invalide.';
      hint.textContent = msg;
      field.classList.toggle('has-error', !!msg);
      input.setAttribute('aria-invalid', msg ? 'true' : 'false');
      if (msg && !first) first = input;
    });
    if (first) first.focus();
    return !first;
  };
  const bindPasswordToggles = () => $$('[data-toggle-password]').forEach((btn) => {
    const input = btn.parentElement.querySelector('input');
    put(btn, icon('eye'));
    btn.onclick = () => {
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      put(btn, icon(show ? 'eyeoff' : 'eye'));
      btn.setAttribute('aria-label', show ? 'Masquer le mot de passe' : 'Afficher le mot de passe');
    };
  });

  /* ---------- Ville choisie ---------- */
  const getCity = () => { try { return localStorage.getItem('rio-city') || ''; } catch (e) { return ''; } };
  const setCity = (c) => { try { c ? localStorage.setItem('rio-city', c) : localStorage.removeItem('rio-city'); } catch (e) { /* stockage indisponible */ } };

  return {
    cfg, db, html, put, $, $$, icon, label, formatPrice, formatDate, timeAgo, plural, whatsappNumber,
    productUrl, sellerUrl, catalogUrl, getUser, loginUrl, nextPage, requireUser, logout, getSellers, getAccount,
    createProfile, getSubscriptionEnd, uploadFile, shrinkImage, avatar, businessBadge, empty, errorBox, toast,
    openDialog, confirmDialog, busy, authError, setNotice, validate, bindPasswordToggles, getCity, setCity
  };
})();
