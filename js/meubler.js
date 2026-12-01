/* Immo360 NC — « Voir meublé (IA) » : ameublement virtuel d'une pièce vide, au dépôt de l'annonce
 * Sur chaque photo du dépôt : bouton « Meubler ». Fenêtre : style (Moderne, Scandinave, Tropical chic, Bord de mer,
 * Familial, Prestige), type de pièce, comparaison avant / après à glisser, ajout aux photos de l'annonce.
 * La photo meublée porte toujours la mention « Aperçu meublé par IA — non contractuel » (incrustée dans l'image).
 * Service : /api/meubler (compte connecté requis, chaque image a un coût).
 */
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const E = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const photos = () => (typeof depotPhotos !== 'undefined' && Array.isArray(depotPhotos)) ? depotPhotos : [];
  const STYLES = [['moderne', 'Moderne', '#0A7A84'], ['scandinave', 'Scandinave', '#B8A58A'], ['tropical', 'Tropical chic', '#2E9D5F'], ['bord_de_mer', 'Bord de mer', '#2F6FDB'], ['familial', 'Familial', '#E8704F'], ['prestige', 'Prestige', '#7A4CC2']];
  const PIECES = [['sejour', 'Séjour'], ['chambre', 'Chambre'], ['cuisine', 'Cuisine'], ['salle_a_manger', 'Salle à manger'], ['bureau', 'Bureau'], ['terrasse', 'Terrasse'], ['salle_de_bain', 'Salle de bain']];
  const DEPUIS_IA = { 'séjour': 'sejour', chambre: 'chambre', cuisine: 'cuisine', bureau: 'bureau', terrasse: 'terrasse', 'salle de bain': 'salle_de_bain' };
  const MENTION = 'Aperçu meublé par IA — non contractuel';
  let cur = null; // { photo, style, piece, resultat }

  function charger(src) { return new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = src; }); }
  async function reduire(src, max) {
    const img = await charger(src), k = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.82);
  }
  // mention incrustée en bas de l'image (visible partout : cartes, fiche, réseaux)
  async function marquer(src) {
    const img = await charger(src), c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const x = c.getContext('2d'); x.drawImage(img, 0, 0);
    const fs = Math.max(14, Math.round(img.width * 0.022)), pad = fs * 0.6;
    x.font = `600 ${fs}px "Source Sans 3", Arial, sans-serif`; const w = x.measureText(MENTION).width;
    x.fillStyle = 'rgba(11,57,84,.82)'; x.fillRect(pad, img.height - fs * 2.2 - pad, w + pad * 2, fs * 1.8);
    x.fillStyle = '#fff'; x.fillText(MENTION, pad * 2, img.height - fs * 0.95 - pad);
    return new Promise(ok => c.toBlob(b => ok(b), 'image/jpeg', 0.88));
  }
  async function jeton() {
    try { const c = window.IMMO_SYNC && IMMO_SYNC.client; if (!c) return null; const r = await c.auth.getSession(); return r && r.data && r.data.session ? r.data.session.access_token : null; } catch (_) { return null; }
  }

  /* ---------- Fenêtre ---------- */
  function fermer() { const d = $('mb-mod'); if (d) d.remove(); cur = null; }
  function ouvrir(i) {
    const p = photos()[i]; if (!p) return;
    fermer();
    const piece = (p.ia && DEPUIS_IA[p.ia.piece]) || 'sejour';
    cur = { photo: p, style: 'moderne', piece, resultat: null };
    const d = document.createElement('div'); d.id = 'mb-mod'; d.className = 'ctc-mod'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-label', 'Voir la pièce meublée');
    d.innerHTML = `<div class="ctc-in mb-in">
      <div class="ctc-h"><div class="ctc-b"><span class="v3d-ic" aria-hidden="true">IA</span><div><b>Voir la pièce meublée</b><small>Montrez aux acheteurs le potentiel d'un logement vide</small></div></div><button type="button" class="ctc-x" aria-label="Fermer">×</button></div>
      <div class="ctc-c">
        <div class="mb-cmp" id="mb-cmp"><img src="${E(p.url)}" alt="Photo d'origine"><div class="mb-apres" id="mb-apres" hidden><img id="mb-img" alt="Pièce meublée"></div>
          <input type="range" id="mb-curseur" min="0" max="100" value="50" aria-label="Comparer avant et après" hidden><span class="mb-lb g" hidden>Avant</span><span class="mb-lb d" hidden>Après</span>
          <div class="mb-att" id="mb-att" hidden><span class="iap-scan"></span><b>L'IA meuble la pièce…</b><small>20 à 40 secondes</small></div></div>
        <div class="mb-f"><b>Style</b><div class="mb-st">${STYLES.map(([k, t, c]) => `<button type="button" data-mb-style="${k}" style="--c:${c}" class="${k === 'moderne' ? 'on' : ''}"><i></i>${E(t)}</button>`).join('')}</div></div>
        <div class="mb-f"><b>Pièce</b><select id="mb-piece">${PIECES.map(([k, t]) => `<option value="${k}"${k === piece ? ' selected' : ''}>${E(t)}</option>`).join('')}</select></div>
        <p class="ctc-n">La pièce reste identique (murs, fenêtres, sol, lumière) : seuls des meubles et de la décoration sont ajoutés. La photo portera la mention « ${MENTION} ».</p>
        <p class="ctc-err" role="alert"></p>
        <div class="ctc-acts"><button type="button" class="btn btn-gold" id="mb-go">Meubler cette pièce</button><button type="button" class="btn btn-outline" id="mb-add" hidden>Ajouter à mes photos</button><button type="button" class="btn btn-outline" data-mb="fermer">Fermer</button></div>
      </div></div>`;
    document.body.appendChild(d);
    d.addEventListener('click', e => {
      if (e.target === d || e.target.closest('.ctc-x') || e.target.closest('[data-mb="fermer"]')) return fermer();
      const s = e.target.closest('[data-mb-style]'); if (s) { cur.style = s.dataset.mbStyle; d.querySelectorAll('[data-mb-style]').forEach(x => x.classList.toggle('on', x === s)); }
    });
    $('mb-piece').onchange = e => { cur.piece = e.target.value; };
    $('mb-curseur').oninput = e => { $('mb-apres').style.clipPath = `inset(0 0 0 ${e.target.value}%)`; };
    $('mb-go').onclick = meubler;
    $('mb-add').onclick = ajouter;
  }
  async function meubler() {
    const d = $('mb-mod'), err = d.querySelector('.ctc-err'), btn = $('mb-go'); err.textContent = '';
    if (!(window.IMMO_SYNC && IMMO_SYNC.uid)) { err.innerHTML = 'L\'ameublement par IA est réservé aux comptes connectés. <button type="button" class="lp-link" id="mb-login">Se connecter ou créer un compte</button>'; $('mb-login').onclick = () => { fermer(); if (typeof showLoginModal === 'function') showLoginModal('sell'); }; return; }
    btn.disabled = true; $('mb-att').hidden = false;
    try {
      const image = (await reduire(cur.photo.url, 1024)).split(',')[1];
      const r = await fetch('/api/meubler', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (await jeton() || '') }, body: JSON.stringify({ image, style: cur.style, piece: cur.piece }) });
      const j = await r.json().catch(() => ({ error: 'réponse illisible du serveur' }));
      if (!r.ok || j.error) throw new Error(j.error || 'service indisponible');
      const blob = await marquer(j.image);
      if (cur.resultat) URL.revokeObjectURL(cur.resultat.url);
      cur.resultat = { blob, url: URL.createObjectURL(blob) };
      $('mb-img').src = cur.resultat.url; $('mb-apres').hidden = false; $('mb-apres').style.clipPath = 'inset(0 0 0 50%)';
      d.querySelectorAll('#mb-curseur,.mb-lb').forEach(x => { x.hidden = false; }); $('mb-curseur').value = 50;
      $('mb-add').hidden = false; btn.textContent = 'Essayer un autre style';
    } catch (e) { err.textContent = 'L\'ameublement n\'a pas abouti : ' + e.message; }
    btn.disabled = false; $('mb-att').hidden = true;
  }
  function ajouter() {
    if (!cur || !cur.resultat) return;
    const nom = 'apercu-meuble-' + cur.piece + '.jpg', l = photos();
    if (l.length >= 15) { $('mb-mod').querySelector('.ctc-err').textContent = 'Vous avez déjà 15 photos : retirez-en une pour ajouter celle-ci.'; return; }
    const i = l.indexOf(cur.photo);
    l.splice(i < 0 ? l.length : i + 1, 0, { url: cur.resultat.url, name: nom, file: new File([cur.resultat.blob], nom, { type: 'image/jpeg' }), meubleIA: true });
    cur.resultat = null; fermer();
    if (typeof renderDepotPhotos === 'function') renderDepotPhotos();
    if (typeof showToast === 'function') showToast('Photo meublée ajoutée juste après la photo d\'origine.');
  }

  /* ---------- Boutons sur les vignettes du dépôt ---------- */
  const r0 = window.renderDepotPhotos;
  if (typeof r0 === 'function') {
    window.renderDepotPhotos = function () {
      const out = r0.apply(this, arguments);
      try {
        const grid = $('d-photos-grid'); if (!grid) return out;
        [...grid.children].forEach((cell, i) => {
          const p = photos()[i]; if (!p) return;
          if (p.meubleIA) { const t = document.createElement('span'); t.className = 'mb-tag'; t.textContent = 'Meublé par IA'; cell.appendChild(t); return; }
          const b = document.createElement('button'); b.type = 'button'; b.className = 'mb-btn'; b.textContent = 'Meubler (IA)'; b.dataset.mbOpen = String(i);
          b.onclick = e => { e.stopPropagation(); ouvrir(i); }; cell.appendChild(b);
        });
        let aide = $('mb-aide');
        if (!aide) { aide = document.createElement('p'); aide.id = 'mb-aide'; aide.className = 'mb-aide'; grid.after(aide); }
        aide.hidden = !photos().length;
        aide.innerHTML = '<b>Logement vide ?</b> Appuyez sur « Meubler (IA) » sur une photo pour montrer la pièce aménagée : les acheteurs se projettent mieux.';
      } catch (_) { /* vignettes sans bouton */ }
      return out;
    };
  }
  window.IMMO_MEUBLER = { ouvrir, fermer, marquer, MENTION };
})();
