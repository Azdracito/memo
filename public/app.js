import { readImport } from './import.js';
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ic = (n) => `<svg class="i"><use href="#${n}"/></svg>`;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const COLORS = [['', 'Par défaut'], ['light-dark(#faafa8,#77172e)', 'Corail'], ['light-dark(#f39f76,#692b17)', 'Pêche'], ['light-dark(#fff8b8,#7c4a03)', 'Sable'], ['light-dark(#e2f6d3,#264d3b)', 'Menthe'], ['light-dark(#b4ddd3,#0c625d)', 'Sauge'], ['light-dark(#d4e4ed,#256377)', 'Brume'], ['light-dark(#aeccdc,#284255)', 'Orage'], ['light-dark(#d3bfdb,#472e5b)', 'Lavande'], ['light-dark(#f6e2dd,#6c394f)', 'Pétale'], ['light-dark(#e9e3d4,#4b443a)', 'Argile'], ['light-dark(#efeff1,#232427)', 'Craie']];

/* ---------- état ---------- */
const PREFS = 'memo.prefs';
const S = { notes: {}, view: 'notes', list: false, mini: false, sort: 'upd', theme: 'system', user: null };
try { Object.assign(S, JSON.parse(localStorage.getItem(PREFS) || '{}')); } catch {}
const savePrefs = () => { try { localStorage.setItem(PREFS, JSON.stringify({ list: S.list, mini: S.mini, sort: S.sort, theme: S.theme })); } catch {} };

function blank() { return { id: uid(), title: '', body: '', list: false, items: [], color: '', pinned: false, archived: false, trashed: false, created: Date.now(), updated: Date.now() }; }
function norm(v) {
  const n = Object.assign(blank(), v);
  n.items = Array.isArray(n.items) ? n.items.map((x) => ({ t: String(x?.t || ''), d: !!x?.d })) : [];
  n.title = String(n.title || ''); n.body = String(n.body || '');
  n.color = COLORS.some((c) => c[0] === n.color) ? n.color : '';
  return n;
}

/* ---------- serveur ---------- */
async function api(method, path, body) {
  const r = await fetch(path, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body && JSON.stringify(body) });
  if (r.status === 401) { location.href = '/auth/login'; throw new Error('401'); }
  if (!r.ok) throw new Error(String(r.status));
  return r.status === 204 ? null : r.json();
}
function setState(ok) { const s = $('#state'); s.className = 'state ' + (ok ? 'ok' : 'err'); s.title = ok ? 'Enregistré' : 'Non enregistré — nouvelle tentative…'; }

/* Écritures en attente : envoyées dans l'ordre, réessayées si le réseau coupe. */
const pending = new Map();
let flushing = false, retry;
async function flush() {
  if (flushing) return; flushing = true; clearTimeout(retry); retry = null;
  try {
    for (const [id, op] of pending) {
      if (op.del) await api('DELETE', `/api/notes/${id}`);
      else await api('PUT', `/api/notes/${id}`, { data: op.note, updated: op.note.updated });
      if (pending.get(id) === op) pending.delete(id);
    }
    setState(true);
  } catch { setState(false); retry = setTimeout(flush, 5000); }
  finally { flushing = false; if (pending.size && !retry) flush(); }
}
function put(n) { S.notes[n.id] = n; pending.set(n.id, { note: JSON.parse(JSON.stringify(n)) }); }
function save(n) { n.updated = Date.now(); put(n); flush(); }
function drop(id) { delete S.notes[id]; pending.set(id, { del: true }); flush(); }
addEventListener('beforeunload', (e) => { if (pending.size) e.preventDefault(); });

async function load() {
  try {
    const list = await api('GET', '/api/notes');
    const notes = {};
    for (const { id, data } of list) notes[id] = norm({ ...data, id });
    for (const [id, op] of pending) op.del ? delete notes[id] : (notes[id] = op.note);
    if (ed) notes[ed.id] = S.notes[ed.id] || notes[ed.id];
    S.notes = notes; setState(true);
    if (!stack.length) render();
  } catch { setState(false); }
}

/* ---------- écrans superposés : chacun est une entrée d'historique, le bouton Retour le ferme ---------- */
const stack = [];
function openLayer(name, close, replace) {
  if (replace && stack.length) { stack.pop().close(); stack.push({ name, close }); location.replace('#' + name); }
  else { stack.push({ name, close }); location.hash = name; }
}
function back(n = 1) { if (stack.length) history.go(-Math.min(n, stack.length)); }
function backTo(name) { const i = stack.map((l) => l.name).lastIndexOf(name); if (i >= 0) back(stack.length - i); }
addEventListener('hashchange', () => { const h = location.hash.slice(1); while (stack.length && stack.at(-1).name !== h) stack.pop().close(); });
if (location.hash) history.replaceState(null, '', location.pathname);

/* ---------- menu latéral ---------- */
function navHtml() {
  const L = (k, i, t) => `<button data-k="${k}" class="${S.view === k ? 'on' : ''}" title="${t}">${ic(i)}<span>${t}</span></button>`;
  $('#nav').innerHTML = `<div class="hd">Memo</div>${L('notes', 'bulb', 'Notes')}${L('archive', 'archive', 'Archives')}${L('trash', 'trash', 'Corbeille')}<div class="sep"></div>${L('import', 'upload', 'Importer')}`;
}
const wide = () => innerWidth >= 1000;
$('#mbtn').onclick = () => {
  if (wide()) { S.mini = !S.mini; savePrefs(); document.body.classList.toggle('mini', S.mini); }
  else { document.body.classList.add('open'); openLayer('menu', () => document.body.classList.remove('open')); }
};
$('#scrim').onclick = () => back();
$('#nav').onclick = (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.k === 'import') { $('#imp').click(); if (document.body.classList.contains('open')) back(); return; }
  const go = () => { S.view = b.dataset.k; $('#q').value = ''; render(); scrollTo(0, 0); };
  if (document.body.classList.contains('open')) { back(); setTimeout(go, 60); } else go();
};

/* ---------- import (Google Keep, .txt, .md) ---------- */
const hash = (s) => { let a = 0x811c9dc5, b = 0x1505; for (const c of s) { const k = c.codePointAt(0); a = Math.imul(a ^ k, 0x01000193) >>> 0; b = (Math.imul(b, 33) + k) >>> 0; } return a.toString(36) + b.toString(36); };
$('#imp').onchange = async (e) => {
  const files = [...e.target.files]; e.target.value = '';
  if (!files.length) return;
  toast('Import en cours…');
  let res;
  try { res = await readImport(files, COLORS); } catch (err) { return toast(err.message || 'Import impossible'); }
  const ids = [];
  let dup = 0;
  for (const x of res.notes) {
    const id = 'imp-' + hash(x.key);
    if (S.notes[id]) { dup++; continue; } // déjà importée : on ne l'écrase pas
    const { key, ...data } = x;
    put(norm({ ...data, id })); ids.push(id);
  }
  flush(); render();
  const extra = [dup && `${dup} déjà présente${dup > 1 ? 's' : ''}`, res.skipped && `${res.skipped} illisible${res.skipped > 1 ? 's' : ''}`].filter(Boolean).join(', ');
  toast(ids.length ? `${plural(ids.length, 'note')} importée${ids.length > 1 ? 's' : ''}${extra ? ` (${extra})` : ''}` : `Aucune note importée${extra ? ` (${extra})` : ''}`,
    ids.length ? () => { ids.forEach(drop); render(); } : undefined);
};
$('#vbtn').onclick = () => { S.list = !S.list; savePrefs(); render(); };
$('#sbtn').onclick = () => { S.sort = S.sort === 'upd' ? 'cre' : 'upd'; savePrefs(); render(); toast(S.sort === 'upd' ? 'Tri : dernière modification' : 'Tri : date de création'); };
$('#q').oninput = () => render();
$('#qx').onclick = () => { $('#q').value = ''; render(); $('#q').focus(); };

/* ---------- liste des notes ---------- */
const plural = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`;
function card(n) {
  const open = n.items.filter((x) => !x.d), done = n.items.filter((x) => x.d);
  const body = n.list
    ? (n.items.length ? `<div class="b">${open.slice(0, 8).map((x) => `<div class="li">${ic('box')}<span>${esc(x.t)}</span></div>`).join('')}${open.length > 8 ? `<div class="more">+ ${open.length - 8}</div>` : ''}${done.length ? `<div class="more">+ ${plural(done.length, 'élément')} ${done.length > 1 ? 'cochés' : 'coché'}</div>` : ''}</div>` : '')
    : (n.body ? `<div class="b">${esc(n.body)}</div>` : '');
  const A = (a, i, t) => `<button class="${a === 'pin' ? 'qp' : ''}" data-qa="${a}" title="${t}" aria-label="${t}">${ic(i)}</button>`;
  const qa = n.trashed
    ? A('restore', 'restore', 'Restaurer') + A('kill', 'trash', 'Supprimer définitivement')
    : A('col', 'palette', 'Couleur') + A('arch', n.archived ? 'unarch' : 'archive', n.archived ? 'Désarchiver' : 'Archiver') + A('copy', 'copy', 'Créer une copie') + A('del', 'trash', 'Supprimer') + A('pin', n.pinned ? 'pinf' : 'pin', n.pinned ? 'Désépingler' : 'Épingler');
  return `<div class="nw ${n.color ? 'cl' : ''}" data-id="${esc(n.id)}" ${n.color ? `style="--c:${n.color}"` : ''}><button class="note">${n.title ? `<div class="t">${esc(n.title)}</div>` : ''}${body}${!n.title && !n.body && !n.items.length ? '<div class="b" style="color:var(--mute)">Note vide</div>' : ''}</button><div class="qa">${qa}</div></div>`;
}
/* Actions rapides au survol d'une carte (desktop). */
function quick(n, a) {
  const prev = JSON.parse(JSON.stringify(n));
  const undo = () => { save(norm(prev)); render(); };
  switch (a) {
    case 'pin': n.pinned = !n.pinned; if (n.pinned) n.archived = false; save(n); break;
    case 'col': return colorSheet(n, () => { save(n); render(); });
    case 'arch': n.archived = !n.archived; if (n.archived) n.pinned = false; save(n); toast(n.archived ? 'Note archivée' : 'Note désarchivée', undo); break;
    case 'copy': save(Object.assign(norm(prev), { id: uid(), pinned: false, created: Date.now() })); toast('Copie créée'); break;
    case 'del': n.trashed = true; n.pinned = false; save(n); toast('Note placée dans la corbeille', undo); break;
    case 'restore': n.trashed = false; save(n); toast('Note restaurée', undo); break;
    case 'kill': return confirmSheet('Supprimer définitivement cette note ?', 'Supprimer', () => { drop(n.id); toast('Note supprimée définitivement'); render(); });
  }
  render();
}
function render() {
  navHtml();
  document.body.classList.toggle('lv', S.list); document.body.classList.toggle('mini', S.mini);
  $('#vbtn').innerHTML = ic(S.list ? 'grid' : 'rows');
  const q = $('#q').value.trim().toLowerCase(); $('#qx').hidden = !q;
  const v = S.view, key = S.sort === 'cre' ? 'created' : 'updated';
  let ns = Object.values(S.notes).sort((a, b) => b[key] - a[key]);
  if (q) ns = ns.filter((n) => !n.trashed && [n.title, n.body, ...n.items.map((x) => x.t)].join(' ').toLowerCase().includes(q));
  else if (v === 'trash') ns = ns.filter((n) => n.trashed);
  else if (v === 'archive') ns = ns.filter((n) => n.archived && !n.trashed);
  else ns = ns.filter((n) => !n.archived && !n.trashed);
  $('#fab').hidden = v !== 'notes' && !q;
  let h = '';
  if (v === 'trash' && !q) h += `<div class="tbar"><span>Les notes restent dans la corbeille jusqu'à ce que vous la vidiez.</span>${ns.length ? '<button id="empt">Vider</button>' : ''}</div>`;
  if (!ns.length) {
    const [i, t] = q ? ['bulb', 'Aucune note correspondante.'] : v === 'trash' ? ['trash', 'Aucune note dans la corbeille.'] : v === 'archive' ? ['archive', 'Les notes archivées s\'affichent ici.'] : ['bulb', 'Les notes ajoutées s\'affichent ici.'];
    h += `<div class="empty">${ic(i)}${t}</div>`;
  } else if (v === 'notes' || q) {
    const p = ns.filter((n) => n.pinned && !n.archived), o = ns.filter((n) => !(n.pinned && !n.archived));
    if (p.length) h += `<div class="sec">Épinglées</div><div class="grid">${p.map(card).join('')}</div>` + (o.length ? '<div class="sec">Autres</div>' : '');
    h += `<div class="grid">${o.map(card).join('')}</div>`;
  } else h += `<div class="grid">${ns.map(card).join('')}</div>`;
  $('#out').innerHTML = h;
  const e = $('#empt');
  if (e) e.onclick = () => confirmSheet('Vider la corbeille ? Ces notes seront supprimées définitivement.', 'Vider', () => { Object.values(S.notes).filter((n) => n.trashed).forEach((n) => drop(n.id)); render(); });
}
$('#out').onclick = (e) => {
  const c = e.target.closest('.nw'); const n = c && S.notes[c.dataset.id]; if (!n) return;
  const q = e.target.closest('[data-qa]'); if (q) return quick(n, q.dataset.qa);
  if (!e.target.closest('.note')) return;
  if (!n.trashed) return openEd(n.id);
  sheet(`<h3>${esc(n.title || 'Note dans la corbeille')}</h3><button class="opt" data-o="r">${ic('restore')}Restaurer</button><button class="opt" data-o="k">${ic('trash')}Supprimer définitivement</button>`, (o) => {
    back();
    if (o === 'r') { n.trashed = false; save(n); toast('Note restaurée'); } else { drop(n.id); toast('Note supprimée définitivement'); }
    render();
  });
};

/* ---------- message temporaire ---------- */
let undoFn = null, tt;
function toast(m, u) { $('#tmsg').textContent = m; undoFn = u; $('#tundo').hidden = !u; $('#toast').classList.add('on'); clearTimeout(tt); tt = setTimeout(() => $('#toast').classList.remove('on'), 4500); }
$('#tundo').onclick = () => { undoFn?.(); $('#toast').classList.remove('on'); };

/* ---------- panneaux du bas ---------- */
function sheet(html, onOpt) {
  const s = $('#sheet'); s.innerHTML = '<div class="grab"></div>' + html;
  s.onclick = (e) => { const b = e.target.closest('[data-o]'); if (b) onOpt(b.dataset.o); };
  $('#shw').classList.add('on'); openLayer('sheet', () => $('#shw').classList.remove('on'));
}
$('#shw').onclick = (e) => { if (e.target.id === 'shw') back(); };
function confirmSheet(msg, ok, fn) { sheet(`<h3 style="font-weight:400;line-height:1.4">${esc(msg)}</h3><div class="acts"><button data-o="no">Annuler</button><button data-o="ok">${esc(ok)}</button></div>`, (o) => { back(); if (o === 'ok') fn(); }); }
function colorSheet(n, changed = () => { commit(); drawEd(); }) {
  sheet(`<h3>Couleur</h3><div class="sw">${COLORS.map(([c, t], i) => `<button data-o="${i}" aria-label="${t}" class="${c ? '' : 'none'} ${n.color === c ? 'on' : ''}" style="--c:${c || 'transparent'}">${c ? '' : ic('close')}</button>`).join('')}</div>`, (o) => {
    n.color = COLORS[o][0];
    $('#sheet').querySelectorAll('.sw button').forEach((b, i) => b.classList.toggle('on', i == o));
    changed();
  });
}

/* ---------- compte ---------- */
$('#avatar').onclick = () => {
  const u = S.user || {};
  const T = [['system', 'auto', 'Système'], ['light', 'sun', 'Clair'], ['dark', 'moon', 'Sombre']];
  const seg = () => T.map(([k, i, t]) => `<button data-o="t:${k}" class="${S.theme === k ? 'on' : ''}" aria-pressed="${S.theme === k}">${ic(i)}${t}</button>`).join('');
  sheet(`<div class="who"><b>${esc(u.name || '…')}</b>${esc(u.email || '')}</div><h3>Thème</h3><div class="seg" role="group" aria-label="Thème">${seg()}</div><button class="opt" data-o="out">${ic('logout')}Se déconnecter</button>`, async (o) => {
    if (o.startsWith('t:')) { S.theme = o.slice(2); savePrefs(); window.memoTheme?.(S.theme); $('#sheet .seg').innerHTML = seg(); return; }
    back(); await flush();
    const r = await fetch('/auth/logout', { method: 'POST' }).then((r) => r.json()).catch(() => ({}));
    location.href = r.redirect || '/';
  });
};

/* ---------- éditeur ---------- */
let ed = null, isNew = false, edSkip = false, lt;
const hasContent = (n) => n.title.trim() || n.body.trim() || n.items.some((x) => x.t.trim());
function openEd(id, opts, replace) {
  isNew = !id; edSkip = false;
  ed = id ? norm(JSON.parse(JSON.stringify(S.notes[id]))) : Object.assign(blank(), opts);
  drawEd(); $('#edw').classList.add('on'); openLayer('note', closeEd, replace);
  if (isNew) setTimeout(() => ed && (ed.list ? $('#ed [data-it]') : $('#eb'))?.focus(), 60);
}
function commit() { if (!ed || (isNew && !hasContent(ed))) return; save(ed); isNew = false; render(); }
function live() { clearTimeout(lt); lt = setTimeout(commit, 500); }
function drawEd() {
  if (!ed) return;
  const n = ed, ix = n.items.map((x, i) => [x, i]), open = ix.filter(([x]) => !x.d), done = ix.filter(([x]) => x.d);
  const row = ([x, i]) => `<div class="eli ${x.d ? 'd' : ''}"><button class="cb" data-tog="${i}" aria-label="Cocher">${ic(x.d ? 'check' : 'box')}</button><input data-it="${i}" value="${esc(x.t)}" enterkeyhint="next"><button class="x" data-rm="${i}" aria-label="Supprimer l'élément">${ic('close')}</button></div>`;
  const d = new Date(n.updated), today = d.toDateString() === new Date().toDateString();
  const meta = isNew ? '' : today ? `Modifiée à ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : `Modifiée le ${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}`;
  const e = $('#ed'); e.style.cssText = n.color ? `--c:${n.color}` : '';
  e.innerHTML = `<div class="top"><button class="ib" id="eback" aria-label="Retour">${ic('back')}</button><span class="sp"></span>
    <button class="sq ${n.pinned ? 'on' : ''}" id="epin" aria-label="Épingler">${ic(n.pinned ? 'pinf' : 'pin')}</button><button class="sq" id="earch" aria-label="${n.archived ? 'Désarchiver' : 'Archiver'}">${ic(n.archived ? 'unarch' : 'archive')}</button></div>
  <div class="body"><input id="et" placeholder="Titre" value="${esc(n.title)}" enterkeyhint="next">
    ${n.list ? `${open.map(row).join('')}<button class="addi" id="eadd">${ic('plus')}Élément de liste</button>${done.length ? `<div class="dsep">${plural(done.length, 'élément')} ${done.length > 1 ? 'cochés' : 'coché'}</div>${done.map(row).join('')}` : ''}` : `<textarea id="eb" placeholder="Note">${esc(n.body)}</textarea>`}</div>
  <div class="bot"><button class="rd" id="emode" aria-label="${n.list ? 'Passer en texte' : 'Cases à cocher'}">${ic(n.list ? 'text' : 'check')}</button><button class="rd" id="ecol" aria-label="Couleur">${ic('palette')}</button><span class="meta">${meta}</span><button class="rd" id="emore" aria-label="Plus d'options">${ic('more')}</button></div>`;
  const ta = $('#eb');
  // Hauteur mesurée sans l'étirement, puis la zone de texte remplit l'écran.
  if (ta) { const fit = () => { ta.style.flexGrow = '0'; ta.style.height = 'auto'; ta.style.height = Math.max(ta.scrollHeight, innerHeight * 0.4) + 'px'; ta.style.flexGrow = ''; }; fit(); ta.oninput = () => { n.body = ta.value; fit(); live(); }; }
  $('#et').oninput = (ev) => { n.title = ev.target.value; live(); };
  $('#et').onkeydown = (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); ($('#eb') || $('#ed [data-it]'))?.focus(); } };
}
function closeEd() {
  clearTimeout(lt);
  if (ed && !edSkip) {
    if (hasContent(ed)) { ed.items = ed.items.filter((x) => x.t.trim()); const o = S.notes[ed.id]; if (!o || JSON.stringify(o) !== JSON.stringify(ed)) save(ed); }
    else if (S.notes[ed.id]) { drop(ed.id); toast('Note vide supprimée'); }
  }
  $('#edw').classList.remove('on'); ed = null; render();
}
/* Action qui ferme la note (archiver, supprimer) avec possibilité d'annuler. */
function leaveWith(change, msg) {
  const n = ed;
  if (isNew && !hasContent(n)) return backTo('note');
  const prev = JSON.parse(JSON.stringify(n));
  change(n); save(n); edSkip = true; backTo('note');
  toast(msg, () => { save(norm(prev)); render(); });
}
function toggleMode(n) {
  if (n.list) { n.body = n.items.map((x) => x.t).filter(Boolean).join('\n'); n.items = []; n.list = false; }
  else { n.items = n.body.split('\n').filter((s) => s.trim()).map((t) => ({ t, d: false })); if (!n.items.length) n.items = [{ t: '', d: false }]; n.body = ''; n.list = true; }
}
/* Clic sur le fond (desktop) : ferme la note, sauf si le geste a commencé dans la note (sélection de texte). */
let edwDown = false;
$('#edw').onpointerdown = (e) => { edwDown = e.target.id === 'edw'; };
$('#edw').onclick = (e) => { if (edwDown && e.target.id === 'edw') back(); edwDown = false; };
$('#ed').onclick = (e) => {
  const n = ed, t = e.target.closest('button'); if (!t || !n) return;
  switch (t.id) {
    case 'eback': return back();
    case 'epin': n.pinned = !n.pinned; if (n.pinned) n.archived = false; drawEd(); return commit();
    case 'earch': return leaveWith((n) => { n.archived = !n.archived; if (n.archived) n.pinned = false; }, n.archived ? 'Note désarchivée' : 'Note archivée');
    case 'emode': toggleMode(n); drawEd(); return commit();
    case 'ecol': return colorSheet(n);
    case 'eadd': { n.items.push({ t: '', d: false }); drawEd(); const ins = $('#ed').querySelectorAll('.eli:not(.d) input'); return ins[ins.length - 1]?.focus(); }
    case 'emore': return sheet(`<button class="opt" data-o="del">${ic('trash')}Supprimer</button><button class="opt" data-o="dup">${ic('copy')}Créer une copie</button><button class="opt" data-o="cp">${ic('text')}Copier le texte</button>`, (o) => {
      if (o === 'cp') {
        const txt = [n.title, n.list ? n.items.map((x) => (x.d ? '☑ ' : '☐ ') + x.t).join('\n') : n.body].filter(Boolean).join('\n\n');
        navigator.clipboard?.writeText(txt).then(() => toast('Texte copié'), () => toast('Copie impossible'));
        return back();
      }
      back();
      setTimeout(() => {
        if (o === 'del') leaveWith((n) => { n.trashed = true; n.pinned = false; }, 'Note placée dans la corbeille');
        else { save(Object.assign(norm(JSON.parse(JSON.stringify(n))), { id: uid(), pinned: false, created: Date.now() })); toast('Copie créée'); render(); }
      }, 60);
    });
  }
  if (t.dataset.tog != null) { const x = n.items[t.dataset.tog]; x.d = !x.d; drawEd(); return commit(); }
  if (t.dataset.rm != null) { n.items.splice(t.dataset.rm, 1); drawEd(); return commit(); }
};
$('#ed').addEventListener('input', (e) => { const i = e.target.dataset.it; if (i != null && ed) { ed.items[i].t = e.target.value; live(); } });
$('#ed').addEventListener('keydown', (e) => {
  const i = e.target.dataset.it; if (i == null || !ed) return;
  if (e.key === 'Enter') { e.preventDefault(); const k = +i + 1; ed.items.splice(k, 0, { t: '', d: false }); drawEd(); $(`#ed [data-it="${k}"]`)?.focus(); }
  else if (e.key === 'Backspace' && !e.target.value && ed.items.length > 1) {
    e.preventDefault(); ed.items.splice(i, 1); drawEd();
    const p = $(`#ed [data-it="${Math.max(0, i - 1)}"]`); if (p) { p.focus(); p.setSelectionRange(p.value.length, p.value.length); }
    live();
  }
});

/* ---------- bouton + ---------- */
$('#fab').onclick = () => {
  if (document.body.classList.contains('dial-on')) return back();
  document.body.classList.add('dial-on'); openLayer('new', () => document.body.classList.remove('dial-on'));
};
$('#dscrim').onclick = () => back();
$('#dial').onclick = (e) => {
  const b = e.target.closest('[data-new]'); if (!b) return;
  openEd(null, b.dataset.new === 'list' ? { list: true, items: [{ t: '', d: false }] } : {}, true);
};

/* ---------- clavier (PC) ---------- */
document.addEventListener('keydown', (e) => {
  const typing = /INPUT|TEXTAREA/.test(document.activeElement.tagName);
  if (e.key === 'Escape' && stack.length) { e.preventDefault(); back(); }
  else if (!typing && !stack.length && e.key === '/') { e.preventDefault(); $('#q').focus(); }
  else if (!typing && !stack.length && (e.key === 'c' || e.key === 'l') && !e.ctrlKey && !e.metaKey) { e.preventDefault(); openEd(null, e.key === 'l' ? { list: true, items: [{ t: '', d: false }] } : {}); }
});

/* ---------- démarrage ---------- */
render();
api('GET', '/api/me').then((u) => { S.user = u; $('#initial').textContent = (u.name || u.email || '?').trim().charAt(0).toUpperCase(); }).catch(() => {});
load();
// Revenir sur l'onglet recharge les notes (utile si elles ont été modifiées depuis un autre appareil).
document.addEventListener('visibilitychange', () => { if (!document.hidden && !stack.length) load(); });
