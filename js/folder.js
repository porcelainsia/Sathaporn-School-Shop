// Reads files straight from the OneDrive folder synced on this computer (Chrome/Edge on a computer).
// The person picks the folder once in Settings; the browser keeps the choice (IndexedDB) and
// may ask to allow it again after a restart. Read-only: nothing is ever written, moved or deleted.
// The app sees window.__shopFolder; js/readers.js uses list() to offer files instead of the file picker.

const DBN = 'shop-folder', ST = 'h', KEY = 'roots';
const supported = typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function';
// Several folders can be linked (Chrome refuses a folder holding system files, so the parent of
// 2569 and Sathaporn Doc Library can't be picked; each is added on its own).
let roots = [];   // [{h, perm}]

function idb(){
  return new Promise((ok, bad) => {
    const r = indexedDB.open(DBN, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(ST);
    r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error);
  });
}
async function load(){
  const d = await idb();
  const get = k => new Promise((ok, bad) => { const t = d.transaction(ST).objectStore(ST).get(k); t.onsuccess = () => ok(t.result || null); t.onerror = () => bad(t.error); });
  const list = await get(KEY);
  if (list) return list;
  const old = await get('root');   // the first version kept one folder
  return old ? [old] : [];
}
async function save(){
  const d = await idb();
  return new Promise((ok, bad) => {
    const t = d.transaction(ST, 'readwrite').objectStore(ST).put(roots.map(r => r.h), KEY);
    t.onsuccess = () => ok(); t.onerror = () => bad(t.error);
  });
}
const names = () => roots.map(r => r.h.name);
const state = () => ({ supported, on: roots.length > 0, names: names(), name: names().join(' · '), need: roots.some(r => r.perm !== 'granted') });
function changed(){ try { window.dispatchEvent(new Event('shopfolder')); } catch (e){} }

const ready = (async () => {
  if (!supported) return;
  try {
    const hs = await load();
    roots = [];
    for (const h of hs){ let perm = 'prompt'; try { perm = await h.queryPermission({ mode: 'read' }); } catch (e){} roots.push({ h, perm }); }
  } catch (e){ roots = []; }
  changed();
})();

// Must run straight from a click: the browser only shows its permission question then.
async function allow(){
  for (const r of roots) if (r.perm !== 'granted'){ try { r.perm = await r.h.requestPermission({ mode: 'read' }); } catch (e){ r.perm = 'denied'; } }
  changed(); return state();
}
async function connect(){
  const h = await window.showDirectoryPicker({ id: 'shop-onedrive', mode: 'read', startIn: 'documents' });
  for (const r of roots){ try { if (await r.h.isSameEntry(h)){ r.perm = 'granted'; changed(); return state(); } } catch (e){} }
  roots.push({ h, perm: 'granted' });
  try { await save(); } catch (e){}
  changed(); return state();
}
// name: remove that folder; no name: remove all
async function disconnect(name){
  roots = name ? roots.filter(r => r.h.name !== name) : [];
  try { await save(); } catch (e){}
  changed(); return state();
}

/* ---------- which files belong to which import ---------- */
const DOC_EXT = /\.(docx|pdf|xlsx|xls|jpe?g|png|webp)$/i;
const SKIP_DIR = /^[._~]|archive|backup|claude outputs|template/i;
const JUNK = /^~\$|\b(log|register|protocol|template)\b|อ่านก่อน/i;
function typeFor(kind, name, path){
  if (JUNK.test(name)) return '';
  const p = path.toLowerCase();
  if (kind === 'roster') return /\.(xlsx|xls)$/i.test(name) && /student\s*name\s*list|รายชื่อนักเรียน|name\s*list/i.test(name) ? 'roster' : '';
  if (!DOC_EXT.test(name)) return '';
  const po = /purchase order/.test(p) || /สถพ\s*สซ|\bpo\b/i.test(name);
  const memo = /memo|บันทึก/.test(p) || /สถพ\s*[ซบ]\s/.test(name);
  if (kind === 'receipt') return /\.(pdf|jpe?g|png|webp)$/i.test(name) && (/receipt|ใบเสร็จ|ใบกำกับ|makro|แม็คโคร|lotus|big\s*c/i.test(p + ' ' + name)) ? 'receipt' : '';
  if (kind === 'po') return po ? 'po' : '';
  if (kind === 'memo') return memo && !/สถพ\s*สซ/.test(name) ? 'memo' : '';
  return po ? 'po' : (memo ? 'memo' : '');
}
async function walk(dir, path, depth, kind, out, limit){
  for await (const [name, h] of dir.entries()){
    if (out.length >= limit) return;
    if (h.kind === 'directory'){
      if (depth < 5 && !SKIP_DIR.test(name)) await walk(h, path ? path + '/' + name : name, depth + 1, kind, out, limit);
    } else if (typeFor(kind, name, path)) out.push({ h, name, path });
  }
}
// Newest first. Only the matching files are opened, so cloud-only OneDrive files are not downloaded just to list them.
async function list(kind){
  await ready;
  const ok = roots.filter(r => r.perm === 'granted');
  if (!ok.length) return null;
  const found = [];
  for (const r of ok) await walk(r.h, r.h.name, 1, kind, found, 400);
  const rows = [];
  for (const f of found){
    let mod = 0;
    try { const fi = await f.h.getFile(); mod = fi.lastModified; } catch (e){ continue; }
    rows.push({ name: f.name, path: f.path, mod, file: () => f.h.getFile() });
  }
  rows.sort((a, b) => b.mod - a.mod);
  return rows.slice(0, 40);
}

window.__shopFolder = { peek: state, ready: () => ready.then(state), connect, allow, disconnect, list };
