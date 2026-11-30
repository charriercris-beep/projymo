/* Immo360 NC — Visite 3D (Gaussian splatting)
 * Vendeur (Mes annonces › « Visite 3D ») : importer le fichier exporté par une application de capture 3D
 * (.ply, .splat, .ksplat, 50 Mo maximum, stocké dans Supabase Storage) ou coller le lien d'intégration d'un
 * service connu (Polycam, Luma, Scaniverse, Kiri, Matterport, Sketchfab, SuperSplat).
 * Acheteur : sur la fiche, « Lancer la visite 3D » (visionneuse visite3d.html ou intégration du service),
 * plein écran, promenade automatique ; badge « Visite 3D » sur les cartes.
 * Rien n'est chargé tant que la personne ne lance pas la visite (fichiers volumineux).
 */
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const E = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const online = () => !!(window.IMMO_SYNC && IMMO_SYNC.uid && IMMO_SYNC.client);
  const dire = t => { if (typeof showToast === 'function') showToast(t); };
  const MAX = 50 * 1024 * 1024, BUCKET = 'visites3d';
  const HOTES = ['poly.cam', 'lumalabs.ai', 'scaniverse.com', 'kiriengine.app', 'my.matterport.com', 'sketchfab.com', 'superspl.at'];
  const FORMATS = ['ply', 'splat', 'ksplat'];
  const apercus = {}; // aperçus locaux (fichier non enregistré) : annonce → adresse blob

  /* ---------- Validation (aussi utilisée par js/annonces.js) ---------- */
  function lienOk(u) {
    try { const x = new URL(u); return x.protocol === 'https:' && HOTES.some(h => x.hostname === h || x.hostname.endsWith('.' + h)); } catch (_) { return false; }
  }
  function fichierOk(u) {
    try { const x = new URL(u); return x.protocol === 'https:' && /(^|\.)supabase\.co$/.test(x.hostname) && x.pathname.includes('/storage/v1/object/public/' + BUCKET + '/'); } catch (_) { return false; }
  }
  function nettoyer(v) {
    if (!v || typeof v !== 'object') return null;
    if (v.type === 'fichier' && v.apercu && String(v.url).startsWith('blob:' + location.origin)) return { type: 'fichier', url: String(v.url), fmt: FORMATS.includes(v.fmt) ? v.fmt : 'ply', apercu: true };
    if (v.type === 'fichier' && fichierOk(v.url)) return { type: 'fichier', url: String(v.url).slice(0, 500), fmt: FORMATS.includes(v.fmt) ? v.fmt : 'ply', up: v.up === -1 ? -1 : 1 };
    if (v.type === 'lien' && lienOk(v.url)) return { type: 'lien', url: String(v.url).slice(0, 500) };
    return null;
  }
  // Lien collé : adresse simple ou code d'intégration <iframe src="…">
  function extraire(t) { const m = String(t || '').match(/src=["']([^"']+)["']/i); return (m ? m[1] : String(t || '')).trim(); }

  /* ---------- Fiche du bien ---------- */
  function cadre(v, b, id) {
    if (v.type === 'lien') return `<iframe src="${E(v.url)}" title="Visite 3D" allow="fullscreen; xr-spatial-tracking; gyroscope; accelerometer" allowfullscreen sandbox="allow-scripts allow-same-origin allow-popups allow-forms"></iframe>`;
    const src = apercus[id] || v.url;
    return `<iframe src="visite3d.html?src=${encodeURIComponent(src)}&fmt=${E(v.fmt)}&up=${v.up === -1 ? -1 : 1}&titre=${encodeURIComponent(b.titre || 'Visite 3D')}" title="Visite 3D" allow="fullscreen" allowfullscreen></iframe>`;
  }
  function blocFiche(id) {
    const b = (typeof BIENS_DATA !== 'undefined' ? BIENS_DATA : []).find(x => x.id === id);
    const ov = document.querySelector('.fiche-ov'); if (!b || !b.visite3d || !ov) return;
    const main = ov.querySelector('.fi-main'); if (!main || main.querySelector('.v3d-box')) return;
    const v = b.visite3d;
    const d = document.createElement('div'); d.className = 'v3d-box';
    d.innerHTML = `<button type="button" class="v3d-go"><span class="v3d-ic" aria-hidden="true">3D</span><span><b>Visite 3D</b><small>Déplacez-vous dans le logement comme si vous y étiez</small></span><span class="v3d-btn">Lancer la visite</span></button>`;
    main.prepend(d);
    d.querySelector('.v3d-go').onclick = () => {
      d.innerHTML = `<div class="v3d-fr">${cadre(v, b, id)}</div><div class="v3d-acts"><button type="button" class="btn btn-sm btn-outline" data-v3d-full>Plein écran</button>${v.type === 'lien' ? `<a class="btn btn-sm btn-outline" href="${E(v.url)}" target="_blank" rel="noopener">Ouvrir dans un nouvel onglet</a>` : ''}</div>`;
      d.querySelector('[data-v3d-full]').onclick = () => { const f = d.querySelector('iframe'); (f.requestFullscreen ? f.requestFullscreen() : Promise.reject()).catch(() => {}); };
    };
  }
  const o0 = window.openLandingBien;
  if (typeof o0 === 'function') window.openLandingBien = function (id) { const r = o0.apply(this, arguments); setTimeout(() => blocFiche(Number(id)), 50); return r; };
  // Badge sur les cartes
  const badge = h => h.replace(/(<div class="pc-ph[^"]*">)/, '$1<span class="pc-3d">Visite 3D</span>');
  if (window.IMMO_CARDS && IMMO_CARDS.html) {
    const h0 = IMMO_CARDS.html, g0 = IMMO_CARDS.grid;
    IMMO_CARDS.html = function (b) { const h = h0.apply(this, arguments); return b && b.visite3d ? badge(h) : h; };
    // la grille assemble ses cartes elle-même : badge ajouté carte par carte (repérée par son numéro)
    IMMO_CARDS.grid = function (list) {
      const h = g0.apply(this, arguments), avec = new Set((list || []).filter(b => b && b.visite3d).map(b => String(b.id)));
      if (!avec.size) return h;
      return h.split('<article').map((c, i) => { if (!i) return c; const m = c.match(/data-id="(\d+)"/); return m && avec.has(m[1]) ? badge(c) : c; }).join('<article');
    };
  }

  /* ---------- Vendeur : ajouter, remplacer, retirer ---------- */
  function fermer() { const d = $('v3d-mod'); if (d) d.remove(); }
  function ouvrir(id) {
    const a = window.IMMO_ANN ? IMMO_ANN.mine().find(x => x.id === id) : null; if (!a) return;
    fermer();
    const v = a.visite3d;
    const d = document.createElement('div'); d.id = 'v3d-mod'; d.className = 'ctc-mod'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-label', 'Visite 3D');
    d.innerHTML = `<div class="ctc-in v3d-in">
      <div class="ctc-h"><div class="ctc-b"><span class="v3d-ic">3D</span><div><b>Visite 3D</b><small>${E(a.titre)}</small></div></div><button type="button" class="ctc-x" aria-label="Fermer">×</button></div>
      <div class="ctc-c">
        ${v ? `<div class="v3d-cur"><b>Visite 3D en ligne</b> (${v.type === 'lien' ? 'lien d\'intégration' : 'fichier ' + E(v.fmt)})<div class="v3d-fr">${cadre(v, a, id)}</div><button type="button" class="btn btn-sm btn-outline" data-v3d="retirer">Retirer la visite 3D</button></div>` : ''}
        <ol class="v3d-how"><li><b>Installez une application gratuite de capture 3D</b> : Polycam, Scaniverse ou Luma AI.</li>
          <li><b>Filmez en marchant lentement</b> dans chaque pièce, de jour, portes ouvertes (2 à 5 minutes).</li>
          <li><b>Exportez en « Gaussian splat »</b> (.ply ou .splat) et importez-le ici, ou collez le lien d'intégration.</li></ol>
        <div class="soc-tabs" role="tablist"><button type="button" class="on" data-tab3="fichier">Importer un fichier</button><button type="button" data-tab3="lien">Coller un lien</button></div>
        <div data-p3="fichier"><label class="ctc-l">Fichier .ply, .splat ou .ksplat (50 Mo maximum)<input type="file" id="v3d-file" accept=".ply,.splat,.ksplat"></label></div>
        <div data-p3="lien" hidden><label class="ctc-l">Lien ou code d'intégration (Polycam, Luma, Scaniverse, Kiri, Matterport, Sketchfab, SuperSplat)<textarea id="v3d-lien" rows="3" placeholder="https://…  ou  <iframe src=&quot;https://…&quot;>"></textarea></label></div>
        ${online() ? '' : '<p class="ctc-warn">Mode démonstration : la visite 3D s\'affiche en aperçu mais n\'est pas enregistrée en ligne.</p>'}
        <p class="ctc-err" role="alert"></p>
        <div class="ctc-acts"><button type="button" class="btn btn-gold" data-v3d="ok">Enregistrer la visite 3D</button><button type="button" class="btn btn-outline" data-v3d="fermer">Fermer</button></div>
      </div></div>`;
    document.body.appendChild(d);
    d.addEventListener('click', async e => {
      if (e.target === d || e.target.closest('.ctc-x') || e.target.closest('[data-v3d="fermer"]')) return fermer();
      const t = e.target.closest('[data-tab3]');
      if (t) { d.querySelectorAll('[data-tab3]').forEach(x => x.classList.toggle('on', x === t)); d.querySelectorAll('[data-p3]').forEach(p => { p.hidden = p.dataset.p3 !== t.dataset.tab3; }); }
      const act = e.target.closest('[data-v3d]'); if (!act) return;
      if (act.dataset.v3d === 'retirer') { await enregistrer(id, null); fermer(); dire('Visite 3D retirée.'); }
      if (act.dataset.v3d === 'ok') valider(id, d, act);
    });
  }
  async function valider(id, d, btn) {
    const err = d.querySelector('.ctc-err'); err.textContent = '';
    const onglet = d.querySelector('[data-tab3].on').dataset.tab3;
    if (onglet === 'lien') {
      const u = extraire($('v3d-lien').value);
      if (!lienOk(u)) { err.textContent = 'Lien non reconnu : collez le lien ou le code d\'intégration fourni par Polycam, Luma, Scaniverse, Kiri, Matterport, Sketchfab ou SuperSplat (adresse en https).'; return; }
      await enregistrer(id, { type: 'lien', url: u }); fermer(); dire('Visite 3D ajoutée à l\'annonce.'); return;
    }
    const f = $('v3d-file').files[0];
    if (!f) { err.textContent = 'Choisissez un fichier.'; return; }
    const ext = (f.name.split('.').pop() || '').toLowerCase();
    if (!FORMATS.includes(ext)) { err.textContent = 'Format non pris en charge : utilisez .ply, .splat ou .ksplat.'; return; }
    if (f.size > MAX) { err.textContent = `Fichier trop lourd (${Math.round(f.size / 1048576)} Mo). Maximum 50 Mo : exportez en qualité « moyenne » ou au format .ksplat (compressé).`; return; }
    if (!online()) {
      apercus[id] = URL.createObjectURL(f);
      await enregistrer(id, { type: 'fichier', url: apercus[id], fmt: ext, apercu: true }); fermer(); dire('Aperçu prêt (mode démonstration, non enregistré en ligne).'); return;
    }
    btn.disabled = true; btn.textContent = 'Envoi du fichier…';
    try {
      const st = IMMO_SYNC.client.storage.from(BUCKET), chemin = `${IMMO_SYNC.uid}/${id}-${Date.now()}.${ext}`;
      const r = await st.upload(chemin, f, { contentType: 'application/octet-stream', upsert: false });
      if (r.error) throw r.error;
      const url = st.getPublicUrl(chemin).data.publicUrl;
      await enregistrer(id, { type: 'fichier', url, fmt: ext }); fermer(); dire('Visite 3D en ligne sur votre annonce.');
    } catch (e2) { btn.disabled = false; btn.textContent = 'Réessayer'; err.textContent = 'L\'envoi n\'a pas abouti : ' + (e2.message || 'erreur inconnue') + '.'; }
  }
  async function enregistrer(id, v) { if (window.IMMO_ANN && IMMO_ANN.majVisite3d) await IMMO_ANN.majVisite3d(id, v); }

  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-v3d-open]'); if (b) ouvrir(+b.dataset.v3dOpen); });
  window.IMMO_V3D = { ouvrir, fermer, nettoyer, lienOk, fichierOk, extraire, apercus };
})();
