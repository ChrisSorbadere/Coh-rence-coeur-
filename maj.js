/* Cohérence — version, mises à jour et sauvegarde
   - APK : mise à jour « en direct » du paquet web (plugin LiveUpdate), sans réinstaller l'APK.
     Un nouvel APK n'est proposé que si version.json l'exige (champ « natif » = build APK minimal).
   - Web : version.json + rechargement par le service worker.
   - Sauvegarde : réglages + historique, en fichier ou en texte à copier. */
'use strict';
(() => {
  const VERSION = window.APP_VERSION;
  const DEPOT = 'ChrisSorbadere/Coh-rence-coeur-';
  const VERSION_DEPOT = `https://raw.githubusercontent.com/${DEPOT}/main/version.json`;
  const CLES = ['cc_settings_v2', 'cc_history_v1'];

  const cap = window.Capacitor;
  const natif = () => !!(cap && cap.isNativePlatform && cap.isNativePlatform());
  const plugin = n => cap.registerPlugin(n);
  const dispo = n => natif() && cap.isPluginAvailable && cap.isPluginAvailable(n);
  const LU = () => plugin('LiveUpdate');
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // l'appli démarre bien : pas de retour à la version précédente
  if (dispo('LiveUpdate')) { try { LU().ready().catch(() => {}); } catch (e) {} }

  /* ---------- petite interface : toast + fenêtre ---------- */
  const st = document.createElement('style');
  st.textContent = `
  .mj-toast{position:fixed;left:50%;bottom:calc(22px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:60;
    background:#1A2452;color:var(--ink);border:1px solid var(--line);border-radius:14px;padding:11px 16px;font-size:14px;
    box-shadow:var(--shadow);max-width:88vw;text-align:center;opacity:0;transition:opacity .2s ease-out;pointer-events:none}
  .mj-toast.on{opacity:1}
  .mj-fond{position:fixed;inset:0;z-index:50;background:rgba(3,6,18,.66);display:flex;align-items:flex-end;justify-content:center;padding:16px}
  .mj-boite{width:100%;max-width:520px;background:#101736;border:1px solid var(--line);border-radius:22px;padding:22px 20px calc(18px + env(safe-area-inset-bottom));box-shadow:var(--shadow)}
  .mj-boite h3{font-size:18px;font-weight:650;margin-bottom:10px;text-wrap:balance}
  .mj-boite p{color:var(--muted);font-size:14px;line-height:1.45;margin-top:8px;text-wrap:pretty}
  .mj-boite p b{color:var(--ink)}
  .mj-boite textarea{width:100%;min-height:110px;margin-top:12px;background:rgba(255,255,255,.05);color:var(--ink);border:1px solid var(--line);
    border-radius:12px;padding:10px;font:12px/1.4 ui-monospace,monospace}
  .mj-pied{display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap;margin-top:18px}
  .mj-b{min-height:44px;padding:0 18px;border-radius:14px;font-size:14.5px;font-weight:600;cursor:pointer;border:1px solid var(--line);
    background:var(--card);color:var(--ink);transition:transform .15s ease-out}
  .mj-b.plein{border:0;color:#06203A;background:linear-gradient(100deg,var(--teal),var(--sky))}
  .mj-b:active{transform:scale(.96)} .mj-b:focus-visible{outline:2px solid var(--teal);outline-offset:2px}
  .mj-b[disabled]{opacity:.6}
  .mj-bandeau{display:flex;align-items:center;gap:10px;width:100%;margin-bottom:14px;padding:12px 14px;border-radius:14px;cursor:pointer;
    border:1px solid rgba(252,211,77,.35);background:rgba(252,211,77,.10);color:var(--ink);font-size:14px;text-align:left}
  .mj-bandeau span{flex:1} .mj-bandeau b{color:var(--gold)}
  .mj-app{margin-top:26px;padding-bottom:8px}
  .mj-app .mj-ligne{display:flex;gap:10px;flex-wrap:wrap}
  .mj-app .mj-b{flex:1 1 140px}
  .mj-ver{margin-top:12px;font-size:12px;color:var(--muted);text-align:center;font-variant-numeric:tabular-nums}`;
  document.head.appendChild(st);

  let tt = 0;
  function toast(t) {
    let e = document.querySelector('.mj-toast');
    if (!e) { e = document.createElement('div'); e.className = 'mj-toast'; e.setAttribute('role', 'status'); document.body.appendChild(e); }
    e.textContent = t; e.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('on'), 3200);
  }
  function fermer() { const f = document.querySelector('.mj-fond'); if (f) f.remove(); }
  function ouvrir(titre, corps, boutons) {
    fermer();
    const f = document.createElement('div'); f.className = 'mj-fond';
    f.innerHTML = `<div class="mj-boite" role="dialog" aria-modal="true"><h3>${esc(titre)}</h3>${corps}<div class="mj-pied"></div></div>`;
    const pied = f.querySelector('.mj-pied');
    boutons.forEach(([txt, action, plein]) => {
      const b = document.createElement('button'); b.className = 'mj-b' + (plein ? ' plein' : ''); b.textContent = txt;
      b.onclick = action || fermer; pied.appendChild(b);
    });
    f.addEventListener('click', e => { if (e.target === f) fermer(); });
    document.body.appendChild(f);
    return f;
  }

  /* ---------- mises à jour ---------- */
  const plusRecente = (a, b) => {
    const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
    for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); }
    return false;
  };
  async function buildInstalle() {
    try { const i = await plugin('App').getInfo(); return +i.build || 0; } catch (e) { return 0; }
  }
  async function versionPubliee() {
    const r = await fetch(natif() ? VERSION_DEPOT + '?t=' + Date.now() : './version.json?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) throw new Error('site injoignable (' + r.status + ')');
    const j = await r.json();
    return { version: String(j.version), natif: +j.natif || 0 };
  }
  async function dernierApk() {
    const r = await fetch(`https://api.github.com/repos/${DEPOT}/releases/latest`, { headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store' });
    if (!r.ok) throw new Error('GitHub ne répond pas (' + r.status + ')');
    const j = await r.json();
    const m = /^v([\d.]+)-b(\d+)$/.exec(j.tag_name || ''), apk = (j.assets || []).find(a => /\.apk$/i.test(a.name));
    if (!m || !apk) throw new Error('version publiée illisible');
    return { version: m[1], build: +m[2], url: apk.browser_download_url, taille: apk.size };
  }
  async function chercher() {
    const pub = await versionPubliee();
    if (!natif()) return plusRecente(pub.version, VERSION) ? { type: 'web', version: pub.version } : { type: 'aucune' };
    const build = await buildInstalle();
    if (build < pub.natif) { const a = await dernierApk(); return { type: 'apk', ...a }; }
    if (plusRecente(pub.version, VERSION) && dispo('LiveUpdate'))
      return { type: 'paquet', version: pub.version, url: `https://github.com/${DEPOT}/releases/download/web-v${pub.version}/coherence-web-${pub.version}.zip` };
    return { type: 'aucune' };
  }

  const prets = new Set();
  async function preparerPaquet(r) {
    if (prets.has(r.version)) return;
    try { await LU().downloadBundle({ url: r.url, bundleId: r.version }); }
    catch (e) { if (!/exist/i.test(String(e && e.message))) throw e; }
    await LU().setNextBundle({ bundleId: r.version });
    prets.add(r.version);
  }
  async function installerPaquet(r) {
    fermer(); toast('Téléchargement de la version ' + r.version + '…');
    try { await preparerPaquet(r); toast('Redémarrage…'); setTimeout(() => LU().reload(), 400); }
    catch (e) { toast('Mise à jour impossible : ' + (e.message || e)); }
  }
  async function rechargerWeb() {
    fermer(); toast('Mise à jour en cours…');
    const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration();
    if (!reg) return location.reload();
    let fait = false;
    const go = () => { if (!fait) { fait = true; location.reload(); } };
    navigator.serviceWorker.addEventListener('controllerchange', go);
    try { await reg.update(); } catch (e) {}
    setTimeout(go, 4000);
  }
  function ouvrirExterne(url) {
    if (dispo('App')) { try { window.open(url, '_system'); return; } catch (e) {} }
    location.href = url;
  }

  function proposer(r) {
    if (r.type === 'paquet') {
      ouvrir('Mise à jour disponible',
        `<p>Version <b>${esc(r.version)}</b> (actuelle : ${esc(VERSION)}). La mise à jour se fait dans l’appli, en quelques secondes, sans rien réinstaller. Tes réglages et ton historique sont conservés.</p>`,
        [['Plus tard'], ['Mettre à jour', () => installerPaquet(r), true]]);
    } else if (r.type === 'apk') {
      const mo = r.taille ? ` · ${(r.taille / 1048576).toFixed(1).replace('.', ',')} Mo` : '';
      ouvrir('Nouvelle version à installer',
        `<p>Version <b>${esc(r.version)}</b> (build ${r.build})${mo}. Elle change la partie Android : il faut installer le fichier une fois, depuis la notification de téléchargement, puis « Mettre à jour ».</p>
         <p><b>Exporte d’abord une sauvegarde</b> et ne désinstalle pas l’appli avant : la désinstallation efface ton historique.</p>`,
        [['Plus tard'], ['Télécharger', () => { fermer(); ouvrirExterne(r.url); }, true]]);
    } else {
      ouvrir('Mise à jour disponible',
        `<p>Version <b>${esc(r.version)}</b>. L’appli va se recharger avec la nouvelle version. Tes réglages et ton historique sont conservés.</p>`,
        [['Plus tard'], ['Mettre à jour', rechargerWeb, true]]);
    }
  }

  async function verifier(bouton) {
    if (!navigator.onLine) return toast('Pas de connexion : réessaie quand tu seras en ligne');
    const txt = bouton.textContent; bouton.disabled = true; bouton.textContent = 'Recherche…';
    try {
      const r = await chercher();
      if (r.type === 'aucune') { toast(`Tu as la dernière version (${VERSION})`); masquerBandeau(); }
      else proposer(r);
    } catch (e) { toast('Recherche impossible : ' + e.message); }
    finally { bouton.disabled = false; bouton.textContent = txt; }
  }

  function bandeau(txt, action, clic) {
    let b = document.getElementById('mj-bandeau');
    if (!b) {
      b = document.createElement('button'); b.id = 'mj-bandeau'; b.className = 'mj-bandeau';
      const home = document.getElementById('home'); home.insertBefore(b, home.firstChild);
    }
    b.innerHTML = `<span>${esc(txt)}</span><b>${esc(action)}</b>`;
    b.onclick = clic;
  }
  function masquerBandeau() { const b = document.getElementById('mj-bandeau'); if (b) b.remove(); }

  setTimeout(async () => {
    if (!navigator.onLine) return;
    try {
      const r = await chercher();
      if (r.type === 'aucune') return;
      if (r.type === 'paquet') {
        await preparerPaquet(r); // appliquée au prochain démarrage, ou tout de suite via le bandeau
        bandeau(`Version ${r.version} prête`, 'Redémarrer', () => LU().reload());
      } else bandeau(`Version ${r.version} disponible`, 'Installer', () => proposer(r));
    } catch (e) {}
  }, 3000);

  /* ---------- sauvegarde ---------- */
  function contenuSauvegarde() {
    const d = { appli: 'coherence', format: 1, date: new Date().toISOString(), version: VERSION, donnees: {} };
    CLES.forEach(k => { const v = localStorage.getItem(k); if (v != null) d.donnees[k] = v; });
    return JSON.stringify(d);
  }
  async function exporter() {
    const txt = contenuSauvegarde();
    const nom = `coherence-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`;
    if (natif()) {
      if (dispo('Share')) {
        try { await plugin('Share').share({ title: 'Sauvegarde Cohérence', text: txt, dialogTitle: 'Enregistrer la sauvegarde' }); return; }
        catch (e) { if (/cancel/i.test(String(e && e.message))) return; }
      }
      // repli : texte à copier
      const f = ouvrir('Sauvegarde', `<p>Copie ce texte et garde-le (mail, notes…). Il suffira de le coller dans « Importer ».</p><textarea readonly>${esc(txt)}</textarea>`,
        [['Fermer'], ['Copier', async () => { try { await navigator.clipboard.writeText(txt); toast('Copié'); } catch (e) { f.querySelector('textarea').select(); toast('Sélectionné : copie-le'); } }, true]]);
      return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([txt], { type: 'application/json' }));
    a.download = nom; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast('Sauvegarde téléchargée');
  }
  function appliquer(txt) {
    let d;
    try { d = JSON.parse(txt); } catch (e) { return toast('Sauvegarde illisible'); }
    if (!d || d.appli !== 'coherence' || typeof d.donnees !== 'object') return toast('Ce n’est pas une sauvegarde de Cohérence');
    for (const k of CLES) {
      const v = d.donnees[k];
      if (v == null) continue;
      try { JSON.parse(v); } catch (e) { return toast('Sauvegarde abîmée'); }
    }
    CLES.forEach(k => { if (d.donnees[k] != null) localStorage.setItem(k, d.donnees[k]); });
    fermer(); toast('Sauvegarde restaurée'); setTimeout(() => location.reload(), 900);
  }
  function importer() {
    const f = ouvrir('Importer une sauvegarde',
      `<p>Choisis le fichier de sauvegarde, ou colle son texte ci-dessous. Tes réglages et ton historique actuels seront remplacés.</p>
       <textarea placeholder="Colle ici le texte de la sauvegarde"></textarea>
       <input type="file" accept=".json,application/json,text/plain" hidden>`,
      [['Annuler'], ['Choisir un fichier', () => f.querySelector('input').click()], ['Restaurer', () => appliquer(f.querySelector('textarea').value.trim()), true]]);
    f.querySelector('input').onchange = async e => { const fi = e.target.files[0]; if (fi) appliquer(await fi.text()); };
  }

  /* ---------- bloc « Appli » en bas de l'accueil ---------- */
  const bloc = document.createElement('div');
  bloc.className = 'sect mj-app';
  bloc.innerHTML = `<div class="sect-h"><span class="t">Appli</span></div>
    <div class="mj-ligne"><button class="mj-b" id="mj-exp">Exporter une sauvegarde</button><button class="mj-b" id="mj-imp">Importer</button></div>
    <div class="mj-ligne" style="margin-top:10px"><button class="mj-b" id="mj-chk">Rechercher une mise à jour</button></div>
    <div class="mj-ver">Version ${esc(VERSION)}</div>`;
  document.getElementById('home').appendChild(bloc);
  document.getElementById('mj-exp').onclick = exporter;
  document.getElementById('mj-imp').onclick = importer;
  document.getElementById('mj-chk').onclick = e => verifier(e.currentTarget);

  /* ---------- APK : bouton retour Android ---------- */
  if (dispo('App')) {
    try {
      plugin('App').addListener('backButton', () => {
        if (document.querySelector('.mj-fond')) return fermer();
        const actif = document.querySelector('.screen.active');
        if (actif && actif.id !== 'home') { const q = document.getElementById(actif.id === 'play' ? 'quitBtn' : 'backBtn'); if (q) return q.click(); }
        plugin('App').minimizeApp();
      });
    } catch (e) {}
  }
})();
