// Data layer: Firebase sign-in, loading everything the app shows, and saving changes.
//
// The app's logic (js/app-logic.js) works on plain objects in its state (sales, stock,
// prices, receipts, ...). This file turns the Firestore documents into those objects
// when the app starts, keeps them up to date when another phone or the old apps change
// something, and writes back whatever the logic changes (see persist()).
//
// The uniform and stationery collections keep the same field names the old apps use,
// so both old and new apps can run side by side during the change-over week.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.18.0/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, signOut as fbSignOut, onAuthStateChanged }
  from 'https://www.gstatic.com/firebasejs/12.18.0/firebase-auth.js';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, collection, doc, getDocs, onSnapshot,
  setDoc, updateDoc, deleteDoc, increment, serverTimestamp, writeBatch }
  from 'https://www.gstatic.com/firebasejs/12.18.0/firebase-firestore.js';
import { UCAT, UORDER, SMETA, SORDER } from './catalog.js';

const firebaseConfig = {
  apiKey: 'AIzaSyBsOmyOALjussJ81waMLjgJBQvVFnQ3xIc',
  authDomain: 'sathaporn-school-shop.firebaseapp.com',
  projectId: 'sathaporn-school-shop',
  storageBucket: 'sathaporn-school-shop.firebasestorage.app',
  messagingSenderId: '868289495495',
  appId: '1:868289495495:web:589e4d5d919241976919e2'
};
export const OWNER_EMAIL = 'a.satrabhaya@gmail.com';

// ?test=1 in the address uses separate "test_" collections, so a trial run never touches real data.
const TEST = new URLSearchParams(location.search).has('test');
const P = TEST ? 'test_' : '';
const C = {
  uProducts: P + 'uniform_products', uSales: P + 'uniform_transactions', uRestocks: P + 'uniform_restocks',
  sProducts: P + 'stationary_products', sSales: P + 'sales', sRestocks: P + 'stationary_restocks',
  batches: P + 'shop_batches', demand: P + 'shop_demand', closes: P + 'shop_closes', drawer: P + 'shop_drawer',
  merges: P + 'shop_merges', meta: P + 'shop_meta', adjusts: P + 'shop_adjust', costs: P + 'shop_costs', pulls: P + 'shop_pulls'
};
export const COLLECTIONS = C;
export const IS_TEST = TEST;

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });

// ---------- dates ----------
export function bangkokDate(d){
  const t = new Date((d ? d.getTime() : Date.now()) + 7 * 3600 * 1000);
  return t.toISOString().slice(0, 10);
}
function bangkokHM(d){
  const t = new Date(d.getTime() + 7 * 3600 * 1000);
  return t.toISOString().slice(11, 16);
}
function hm(s){ // old apps store th-TH times like "09:12" or "9:12"
  const m = String(s || '').match(/(\d{1,2})[:.](\d{2})/);
  return m ? (m[1].length === 1 ? '0' + m[1] : m[1]) + ':' + m[2] : '';
}
const THM = ['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];
function thaiLabel(iso){ const p = iso.split('-').map(Number); return p[2] + ' ' + THM[p[1] - 1] + ' ' + (p[0] + 543); }
function clean(o){ return JSON.parse(JSON.stringify(o === undefined ? null : o)); }

// ---------- what the app reads ----------
export const DATA = {
  today: bangkokDate(), test: TEST,
  auth: 'login', role: 'none', me: '', myName: '', user: null,
  products: [], sales: [], receipts: [], batches: {}, demand: [], names: {}, rosters: [],
  closes: [], dMoves: [], merges: [], adjusts: [], costs: [], pulls: [], shelf: {}, offSale: {}, subs: [], sorder: [], dStart: { date: bangkokDate(), amt: 0 }, staff: [],
  lastBackup: '', lastBackupAt: '', devices: [], deviceId: '',
  signIn, signOut
};

// ---------- devices: every browser that signs in is remembered in shop_devices (shared by trial and real mode) ----------
const DEV_COL = 'shop_devices';
function deviceIdHere(){
  let id = '';
  try { id = localStorage.getItem('shop_device_id') || ''; } catch (e){}
  if (!id){
    id = 'd' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
    try { localStorage.setItem('shop_device_id', id); } catch (e){}
  }
  return id;
}
function deviceLabel(){
  const ua = navigator.userAgent || '';
  const os = /iPad|Macintosh.*Mobile|Macintosh.*Touch/.test(ua) && navigator.maxTouchPoints > 1 ? 'iPad'
    : /iPad/.test(ua) ? 'iPad' : /iPhone/.test(ua) ? 'iPhone' : /Android/.test(ua) ? 'Android'
    : /CrOS/.test(ua) ? 'Chromebook' : /Windows/.test(ua) ? 'Windows' : /Mac OS X|Macintosh/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'อุปกรณ์อื่น';
  const br = /Edg\//.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Line\//.test(ua) ? 'LINE'
    : /FBAN|FBAV/.test(ua) ? 'Facebook' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /OPR\//.test(ua) ? 'Opera'
    : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : 'เบราว์เซอร์';
  const kind = /iPhone|Android.*Mobile|Mobile.*Android/.test(ua) ? 'phone' : (os === 'iPad' || /Android/.test(ua) ? 'tablet' : 'pc');
  return { label: os + ' · ' + br, kind: kind === 'tablet' ? 'phone' : kind };
}
function myDeviceDocId(){ return DATA.deviceId + '_' + ((DATA.user && DATA.user.uid) || '').slice(0, 10); }
function readDevices(snapDocs){ const list = []; snapDocs.forEach(d => list.push(Object.assign({ id: d.id }, d.data()))); return list; }
async function registerDevice(){
  DATA.deviceId = deviceIdHere();
  const snap = await getDocs(collection(db, DEV_COL));
  DATA.devices = readDevices(snap);
  const mine = DATA.devices.find(d => d.id === myDeviceDocId());
  if (mine && mine.revoke) return false;   // signed out from another device
  const lb = deviceLabel(), now = Date.now();
  const doc0 = { deviceId: DATA.deviceId, uid: DATA.user.uid, email: DATA.me, name: DATA.myName, label: lb.label, kind: lb.kind, last: now };
  if (!mine) doc0.first = now;
  await setDoc(doc(db, DEV_COL, myDeviceDocId()), doc0, { merge: true });
  const i = DATA.devices.findIndex(d => d.id === myDeviceDocId());
  const full = Object.assign({ id: myDeviceDocId(), nick: '', revoke: false }, mine || {}, doc0);
  if (i >= 0) DATA.devices[i] = full; else DATA.devices.push(full);
  // keep "last used" fresh while the page is open
  const beat = () => { if (document.visibilityState === 'visible') updateDoc(doc(db, DEV_COL, myDeviceDocId()), { last: Date.now() }).catch(() => {}); };
  setInterval(beat, 5 * 60 * 1000);
  document.addEventListener('visibilitychange', beat);
  return true;
}
async function forgetThisDevice(){
  try { if (DATA.user && DATA.deviceId) await deleteDoc(doc(db, DEV_COL, myDeviceDocId())); } catch (e){}
}
window.__shopSignOut = () => signOut();

// raw documents by collection, kept so saves can compare against what is stored
const RAW = {};

// ---------- mapping: Firestore -> app objects ----------
function sizeRank(cat, size){
  const list = (UCAT[cat] && UCAT[cat].sizes) || [];
  const i = list.indexOf(String(size));
  if (i >= 0) return i;
  const n = parseFloat(size);
  return 100 + (isNaN(n) ? 500 : n);
}
function uProduct(id, d){
  const m = UCAT[d.category] || {};
  return {
    id, shop: 'u', groups: d.groups || m.groups || ['student'], gender: d.gender || m.gender || '',
    part: d.part || m.part || 'top', tone: d.tone || m.tone || (m.gender || 'boy'), icon: d.icon || m.icon || 'shirt',
    name: d.displayName || d.categoryLabel || m.name || id, size: d.size == null ? '' : String(d.size), price: Number(d.price) || 0,
    stock: Number(d.remaining) || 0, received: Number(d.received) || 0, cat: d.category || '',
    _order: (UORDER.indexOf(d.category) < 0 ? 99 : UORDER.indexOf(d.category)) * 1000 + sizeRank(d.category, d.size)
  };
}
function guessIcon(name){
  if (/สมุด/.test(name)) return 'book'; if (/ปากกา/.test(name)) return 'pen'; if (/ดินสอ|กบ/.test(name)) return 'pencil';
  if (/ยางลบ|ลบคำผิด/.test(name)) return 'eraser'; if (/ไม้บรรทัด/.test(name)) return 'ruler';
  if (/บัตร/.test(name)) return 'glue'; if (/วอกเกิ้ล|ผ้าพันคอ|เชือก/.test(name)) return 'scissors'; return 'color';
}
function guessCat(d){
  const g = guessGrp(d);
  return ['วอกเกิ้ล', 'ผ้าพันคอ', 'หมวก', 'เข็ม', 'เชือก'].indexOf(g) >= 0 ? 'tools' : (g === 'สมุด' || g === 'บัตร' ? 'paper' : 'write');
}
function guessGrp(d){
  const n = d.name || '', c = d.cat || '';
  for (const g of ['วอกเกิ้ล', 'ผ้าพันคอ', 'หมวก', 'เข็ม', 'เชือก']) if (n.indexOf(g) >= 0) return g;
  if (/บัตร/.test(n + c)) return 'บัตร';
  if (/สมุด/.test(n + c)) return 'สมุด';
  return 'เครื่องเขียน';
}
function sProduct(id, d){
  const m = SMETA[d.name] || {};
  const oi = SORDER.indexOf(d.name);
  return {
    id, shop: 's', cat: d.appCat || m.cat || guessCat(d), icon: d.icon || m.icon || guessIcon(d.name || ''),
    name: d.displayName || d.name || id, size: '', price: Number(d.price) || 0, stock: Number(d.remaining) || 0, received: Number(d.received) || 0,
    grp: d.grp != null ? d.grp : (m.grp || guessGrp(d)), short: d.short != null ? d.short : (m.short || ''), sub: d.sub != null ? d.sub : (m.sub || ''),
    sg: d.sg != null ? d.sg : (m.sg || ''), lv: d.lv != null ? d.lv : (m.lv || ''), hidden: !!d.hidden,
    _order: 50000 + (oi < 0 ? 500 + (Number(d.order) || 0) : oi)
  };
}
function uSale(id, d){
  const a = d.app || {};
  const transfer = d.transferAmount != null ? Number(d.transferAmount) : (d.payment === 'transfer' ? Number(d.total) || 0 : 0);
  return Object.assign({}, a, {
    id, shop: 'u', date: d.date || (d.createdAt && d.createdAt.toDate ? bangkokDate(d.createdAt.toDate()) : DATA.today),
    time: a.time || hm(d.time), code: d.studentCode != null ? String(d.studentCode) : (a.code || ''),
    items: (d.items || []).map(i => ({ pid: i.productId, qty: Number(i.qty) || 0, price: Number(i.price) || 0 })),
    transfer, seller: d.seller || a.seller || '', voided: a.voided || (d.voided ? true : false)
  });
}
function sSale(id, d){
  const a = d.app || {};
  const ts = d.ts ? new Date(d.ts) : null;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(d.dateKey || '') ? d.dateKey : (ts ? bangkokDate(ts) : DATA.today);
  return Object.assign({}, a, {
    id, shop: 's', date, time: a.time || (ts ? bangkokHM(ts) : ''), code: a.code || '',
    items: (d.items || []).map(i => ({ pid: i.id, qty: Number(i.qty) || 0, price: Number(i.price) || 0 })),
    transfer: Number(a.transfer) || 0, seller: d.seller || a.seller || '', voided: a.voided || (d.voided ? true : false)
  });
}
function receiptOf(id, d, shop){
  const a = d.app || {};
  const p = PMAP()[d.productId];
  return Object.assign({ rid: id }, a, {
    date: d.date || DATA.today, pid: d.productId, qty: Number(d.qty) || 0,
    label: a.label || (p ? (p.size ? p.name + ' #' + p.size : p.name) : (d.name || d.productId)),
    memo: a.memo || '', cost: a.cost != null ? a.cost : null, batch: a.batch || null, shop
  });
}
let _pmap = {};
function PMAP(){ return _pmap; }

function buildProducts(){
  const list = [];
  Object.entries(RAW[C.uProducts] || {}).forEach(([id, d]) => list.push(uProduct(id, d)));
  Object.entries(RAW[C.sProducts] || {}).forEach(([id, d]) => list.push(sProduct(id, d)));
  list.sort((a, b) => a._order - b._order);
  _pmap = {}; list.forEach(p => { _pmap[p.id] = p; });
  (DATA.merges || []).forEach(m => { if (_pmap[m.from]) _pmap[m.from].mergedInto = m.to; });
  return list;
}
function buildAll(){
  // keep the same product objects the logic already holds, so its PMAP stays valid
  const fresh = buildProducts();
  const byId = {}; DATA.products.forEach(p => { byId[p.id] = p; });
  const merged = fresh.map(p => byId[p.id] ? Object.assign(byId[p.id], p) : p);
  DATA.products.length = 0; merged.forEach(p => DATA.products.push(p));
  _pmap = {}; DATA.products.forEach(p => { _pmap[p.id] = p; });

  const sales = [];
  Object.entries(RAW[C.uSales] || {}).forEach(([id, d]) => sales.push(uSale(id, d)));
  Object.entries(RAW[C.sSales] || {}).forEach(([id, d]) => sales.push(sSale(id, d)));
  sales.sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
  DATA.sales = sales.filter(x => x.items.every(i => _pmap[i.pid]));
  const rec = [];
  Object.entries(RAW[C.uRestocks] || {}).forEach(([id, d]) => rec.push(receiptOf(id, d, 'u')));
  Object.entries(RAW[C.sRestocks] || {}).forEach(([id, d]) => rec.push(receiptOf(id, d, 's')));
  rec.sort((a, b) => b.date.localeCompare(a.date));
  DATA.receipts = rec.filter(r => _pmap[r.pid]);
  DATA.batches = {}; Object.entries(RAW[C.batches] || {}).forEach(([id, d]) => { DATA.batches[id] = Object.assign({ id }, d); });
  DATA.demand = Object.entries(RAW[C.demand] || {}).map(([id, d]) => Object.assign({ id }, d)).filter(d => _pmap[d.pid]);
  DATA.closes = Object.values(RAW[C.closes] || {}).sort((a, b) => (b.date + b.at).localeCompare(a.date + a.at));
  DATA.dMoves = Object.entries(RAW[C.drawer] || {}).map(([id, d]) => Object.assign({ id }, d)).sort((a, b) => (b.date + b.at).localeCompare(a.date + a.at));
  const st = (RAW[C.meta] || {}).students || {};
  DATA.names = st.names || {}; DATA.rosters = st.rosters || [];
  const set = (RAW[C.meta] || {}).settings || {};
  DATA.dStart = set.dStart || { date: DATA.today, amt: 0 };
  DATA.staff = set.staff || [];
  DATA.sorder = set.sorder || [];
  // what each item cost per piece, read from store receipts (Makro and others), newest first
  DATA.costs = Object.entries(RAW[C.costs] || {}).map(([id, d]) => Object.assign({ id }, d)).sort((a, b) => (b.date + (b.at || '')).localeCompare(a.date + (a.at || '')));
  // packs moved from the storeroom to the shelf, and the brand each item is sold as now
  DATA.pulls = Object.entries(RAW[C.pulls] || {}).map(([id, d]) => Object.assign({ id }, d)).sort((a, b) => b.date.localeCompare(a.date));
  DATA.shelf = set.shelf || {};
  DATA.subs = set.subs || []; // subsidy leftovers (ห้องเงินอุดหนุน), outside the shop's stock
  DATA.offSale = set.offSale || {}; // stationery the shop is not selling for now (พักขาย)
  DATA.adjusts = Object.entries(RAW[C.adjusts] || {}).map(([id, d]) => Object.assign({ id }, d)).sort((a, b) => (b.date + b.at).localeCompare(a.date + a.at));
  DATA.lastBackup = set.lastBackup || ''; DATA.lastBackupAt = set.lastBackupAt || '';
}

// ---------- sign-in ----------
export function signIn(){
  const pr = new GoogleAuthProvider(); pr.setCustomParameters({ prompt: 'select_account' });
  signInWithPopup(auth, pr).then(() => location.reload()).catch(e => {
    if (e && (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment')) signInWithRedirect(auth, pr);
    else console.error('sign-in failed', e);
  });
}
export function signOut(){ forgetThisDevice().then(() => fbSignOut(auth)).then(() => location.reload()); }

function waitForUser(){
  return new Promise(res => { const off = onAuthStateChanged(auth, u => { off(); res(u); }); });
}

// ---------- start ----------
const LISTEN = ['uProducts', 'sProducts', 'uSales', 'sSales', 'uRestocks', 'sRestocks', 'batches', 'demand', 'closes', 'drawer', 'merges', 'meta', 'adjusts', 'costs', 'pulls'];

export async function start(){
  const u = await waitForUser();
  if (!u || u.isAnonymous){ DATA.auth = 'login'; return false; }
  DATA.user = u; DATA.me = (u.email || '').toLowerCase();
  DATA.myName = DATA.me === OWNER_EMAIL ? 'Porcelain' : (u.displayName || DATA.me.split('@')[0] || '').split(' ')[0];
  if (TEST && DATA.me === OWNER_EMAIL) await seedTestCopy();
  await Promise.all(LISTEN.map(async k => {
    const snap = await getDocs(collection(db, C[k]));
    const m = {}; snap.forEach(d => { m[d.id] = d.data(); }); RAW[C[k]] = m;
  }));
  DATA.merges = Object.values(RAW[C.merges] || {});
  const set = (RAW[C.meta] || {}).settings || {};
  const staff = (set.staff || []).map(x => (x.email || '').toLowerCase());
  if (DATA.me === OWNER_EMAIL) DATA.role = 'owner';
  else if (staff.indexOf(DATA.me) >= 0) DATA.role = 'helper';
  else { DATA.auth = 'denied'; return false; }
  try {
    if (!(await registerDevice())){ await forgetThisDevice(); await fbSignOut(auth); DATA.auth = 'login'; DATA.user = null; return false; }
  } catch (e){ console.error('device register failed', e); }
  DATA.auth = 'in';
  buildAll();
  return true;
}

// Trial mode (?test=1): the first time, copy the real products, roster and settings into the test_ collections,
// so the owner can try selling, undo and closing the day without touching real records. Sales are not copied.
async function seedTestCopy(){
  const have = await getDocs(collection(db, C.uProducts));
  if (!have.empty) return;
  const pairs = [['uniform_products', C.uProducts], ['stationary_products', C.sProducts], ['shop_meta', C.meta], ['shop_costs', C.costs], ['shop_pulls', C.pulls]];
  for (const [from, to] of pairs){
    const snap = await getDocs(collection(db, from));
    let b = writeBatch(db), n = 0;
    for (const d of snap.docs){
      b.set(doc(db, to, d.id), d.data()); n++;
      if (n === 400){ await b.commit(); b = writeBatch(db); n = 0; }
    }
    if (n) await b.commit();
  }
  // start the trial drawer at a round number so the closing maths is easy to check
  await setDoc(doc(db, C.meta, 'settings'), { dStart: { date: bangkokDate(new Date(Date.now() - 86400000)), amt: 1000 } }, { merge: true });
}

// live updates from other devices and the old apps
let APP = null, applying = false;
export function listen(appLogic){
  APP = appLogic;
  LISTEN.forEach(k => {
    let first = true;
    onSnapshot(collection(db, C[k]), { includeMetadataChanges: false }, snap => {
      if (first){ first = false; return; }
      // Always keep the raw copy current, including our own saves: a later update from another
      // collection rebuilds everything from RAW, and must not drop what we just saved.
      const m = {}; snap.forEach(d => { m[d.id] = d.data(); }); RAW[C[k]] = m;
      if (k === 'merges') DATA.merges = Object.values(m);
      if (snap.metadata.hasPendingWrites) return; // our own save; the screen already shows it
      buildAll();
      const s = APP.state, stock = {}, prices = {};
      DATA.products.forEach(p => { stock[p.id] = p.stock; prices[p.id] = p.price; });
      applying = true;
      try {
        APP.setState({ sales: DATA.sales, stock, prices, receipts: DATA.receipts, batches: DATA.batches, demand: DATA.demand,
          closes: DATA.closes, dMoves: DATA.dMoves, merges: DATA.merges, names: Object.assign({}, s.names, DATA.names),
          rosters: DATA.rosters, staff: DATA.staff, dStart: DATA.dStart, adjusts: DATA.adjusts, costs: DATA.costs, pulls: DATA.pulls, shelf: DATA.shelf, offSale: DATA.offSale, subs: DATA.subs, sorder: DATA.sorder });
      } finally { applying = false; }
    }, err => console.error('listen failed', k, err));
  });
  onSnapshot(collection(db, DEV_COL), { includeMetadataChanges: false }, snap => {
    const list = readDevices(snap);
    const mine = list.find(d => d.id === myDeviceDocId());
    if (mine && mine.revoke){ signOut(); return; }
    DATA.devices = list;
    if (snap.metadata.hasPendingWrites) return;
    applying = true;
    try { APP.setState({ devices: list }); } finally { applying = false; }
  }, err => console.error('listen failed', 'devices', err));
}

// ---------- saving: compare the state before and after each change ----------
const queue = [];
let flushing = false;
function q(fn){ queue.push(fn); if (!flushing) flush(); }
async function flush(){
  flushing = true;
  while (queue.length){
    const fn = queue.shift();
    try { await fn(); } catch (e){ console.error('save failed', e); if (APP && APP.flash) APP.flash('บันทึกไม่สำเร็จ ลองอีกครั้ง'); }
  }
  flushing = false;
}

function uSaleDoc(x){
  const items = x.items.map(i => { const p = _pmap[i.pid] || {}; return { productId: i.pid, category: p.cat || '', categoryLabel: p.name || '', size: p.size || '', price: i.price, qty: i.qty, subtotal: i.price * i.qty }; });
  const total = items.reduce((a, i) => a + i.subtotal, 0);
  const transfer = Math.min(Number(x.transfer) || 0, total);
  const app = Object.assign({}, x); delete app.items; delete app.id; delete app.shop;
  return { date: x.date, time: x.time, seller: x.seller || '', cashAmount: total - transfer, transferAmount: transfer,
    studentCode: x.code || '', items, total, voided: !!x.voided, app: clean(app) };
}
function sSaleDoc(x){
  const items = x.items.map(i => { const p = _pmap[i.pid] || {}; return { id: i.pid, name: p.name || '', price: i.price, qty: i.qty }; });
  const total = items.reduce((a, i) => a + i.price * i.qty, 0);
  const app = Object.assign({}, x); delete app.items; delete app.id; delete app.shop;
  return { id: x.id, dateKey: x.date, dateLabel: thaiLabel(x.date), items, total,
    ts: new Date(x.date + 'T' + (x.time || '00:00') + ':00+07:00').toISOString(), seller: x.seller || '', voided: !!x.voided, app: clean(app) };
}
function byKey(list, key){ const m = new Map(); (list || []).forEach(x => m.set(key(x), x)); return m; }

export function persist(prev, next){
  if (applying || DATA.auth !== 'in') return;
  // a delivery added a uniform size the shop didn't have yet: create the product first
  // (or the owner added an item by hand: a uniform size, or a stationery product)
  DATA.products.forEach(p => {
    if (_pmap[p.id] || !/^s?new_/.test(p.id)) return;
    _pmap[p.id] = p;
    if (p.shop === 'u') q(() => setDoc(doc(db, C.uProducts, p.id), { category: p.cat || '', categoryLabel: p.name, size: p.size, price: Number(p.price) || 0,
      remaining: 0, received: 0, createdAt: serverTimestamp() }));
    else q(() => setDoc(doc(db, C.sProducts, p.id), { name: p.name, cat: p.grp || '', grp: p.grp || '', appCat: p.cat || 'write', icon: p.icon || '',
      price: Number(p.price) || 0, remaining: 0, received: 0, order: 999, createdAt: serverTimestamp() }));
  });
  // sales
  if (prev.sales !== next.sales){
    const pm = byKey(prev.sales, x => x.id);
    (next.sales || []).forEach(x => {
      if (pm.get(x.id) === x) return;
      const isNew = !pm.has(x.id);
      if (x.shop === 'u'){
        const d = uSaleDoc(x); if (isNew) d.createdAt = serverTimestamp();
        q(() => setDoc(doc(db, C.uSales, x.id), d, { merge: true }));
      } else {
        const d = sSaleDoc(x);
        q(() => setDoc(doc(db, C.sSales, x.id), d, { merge: true }));
      }
    });
    const nm = byKey(next.sales, x => x.id);
    (prev.sales || []).forEach(x => { if (!nm.has(x.id)) q(() => deleteDoc(doc(db, x.shop === 'u' ? C.uSales : C.sSales, x.id))); });
  }
  // stock: always change by the difference, so two phones selling at once both count
  if (prev.stock !== next.stock){
    Object.keys(next.stock || {}).forEach(id => {
      const d = (Number(next.stock[id]) || 0) - (Number((prev.stock || {})[id]) || 0);
      if (!d || !_pmap[id]) return;
      q(() => updateDoc(doc(db, _pmap[id].shop === 'u' ? C.uProducts : C.sProducts, id), { remaining: increment(d) }));
    });
  }
  // renamed in the item window: stored as displayName, so the original name (and the old apps) keep working
  if (prev.devices !== next.devices && next.devices){
    const before = {}; (prev.devices || []).forEach(d => { before[d.id] = d; });
    const after = {}; next.devices.forEach(d => { after[d.id] = d; });
    Object.keys(after).forEach(id => {
      const a = after[id], b = before[id];
      if (b && ((a.nick || '') !== (b.nick || '') || !!a.revoke !== !!b.revoke))
        q(() => updateDoc(doc(db, DEV_COL, id), { nick: a.nick || '', revoke: !!a.revoke }));
    });
    Object.keys(before).forEach(id => { if (!after[id] && id !== myDeviceDocId()) q(() => deleteDoc(doc(db, DEV_COL, id))); });
  }
  // stationery card text edited in the item window
  if (prev.plabels !== next.plabels){
    Object.keys(next.plabels || {}).forEach(id => {
      const a = next.plabels[id], b = (prev.plabels || {})[id];
      if ((b && b.short === a.short && b.sub === a.sub) || !_pmap[id] || _pmap[id].shop !== 's') return;
      q(() => updateDoc(doc(db, C.sProducts, id), { short: a.short, sub: a.sub }));
    });
  }
  if (prev.pnames !== next.pnames){
    Object.keys(next.pnames || {}).forEach(id => {
      if ((prev.pnames || {})[id] === next.pnames[id] || !_pmap[id]) return;
      q(() => updateDoc(doc(db, _pmap[id].shop === 'u' ? C.uProducts : C.sProducts, id), { displayName: next.pnames[id] }));
    });
  }
  if (prev.prices !== next.prices){
    Object.keys(next.prices || {}).forEach(id => {
      if ((prev.prices || {})[id] === next.prices[id] || !_pmap[id]) return;
      q(() => updateDoc(doc(db, _pmap[id].shop === 'u' ? C.uProducts : C.sProducts, id), { price: Number(next.prices[id]) || 0 }));
    });
  }
  // deliveries received: one restock row per item, plus the product's received total
  if (prev.receipts !== next.receipts){
    const old = new Set(prev.receipts || []);
    (next.receipts || []).forEach(r => {
      if (old.has(r)) return;
      const p = _pmap[r.pid]; if (!p) return;
      const rid = r.rid || ('r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
      r.rid = rid;
      const app = clean({ label: r.label, memo: r.memo, cost: r.cost, batch: r.batch });
      const base = p.shop === 'u'
        ? { productId: r.pid, category: p.cat, categoryLabel: p.name, size: p.size, name: p.name }
        : { productId: r.pid, name: p.name, cat: p.cat };
      q(async () => {
        await setDoc(doc(db, p.shop === 'u' ? C.uRestocks : C.sRestocks, rid), Object.assign(base, {
          date: r.date, time: '', qty: r.qty, createdAt: serverTimestamp(), app }));
        await updateDoc(doc(db, p.shop === 'u' ? C.uProducts : C.sProducts, r.pid), { received: increment(r.qty), receivedAt: serverTimestamp(), lastRestockQty: r.qty });
      });
    });
  }
  syncMap(prev.batches, next.batches, C.batches);
  syncList(prev.demand, next.demand, C.demand, x => x.id);
  syncList(prev.closes, next.closes, C.closes, x => x.date + '_' + x.shop);
  syncList(prev.dMoves, next.dMoves, C.drawer, x => x.id);
  syncList(prev.merges, next.merges, C.merges, x => x.from);
  syncList(prev.adjusts, next.adjusts, C.adjusts, x => x.id);
  syncList(prev.costs, next.costs, C.costs, x => x.id);
  syncList(prev.pulls, next.pulls, C.pulls, x => x.id);
  if (prev.names !== next.names || prev.rosters !== next.rosters){
    q(() => setDoc(doc(db, C.meta, 'students'), { names: clean(next.names || {}), rosters: clean(next.rosters || []) }));
  }
  const S = ['dStart', 'staff', 'lastBackup', 'lastBackupAt', 'sorder', 'shelf', 'offSale', 'subs'];
  if (S.some(k => prev[k] !== next[k])){
    const o = {}; S.forEach(k => { if (next[k] !== undefined) o[k] = clean(next[k]); });
    q(() => setDoc(doc(db, C.meta, 'settings'), o, { merge: true }));
    // a merge keeps old keys inside a map, so write the shelf map whole (a removed item must go)
    if (prev.shelf !== next.shelf) q(() => updateDoc(doc(db, C.meta, 'settings'), { shelf: clean(next.shelf || {}) }));
    if (prev.offSale !== next.offSale) q(() => updateDoc(doc(db, C.meta, 'settings'), { offSale: clean(next.offSale || {}) }));
  }
}
function syncMap(a, b, col){
  if (a === b) return;
  Object.keys(b || {}).forEach(id => { if ((a || {})[id] !== b[id]) q(() => setDoc(doc(db, col, id), clean(b[id]))); });
  Object.keys(a || {}).forEach(id => { if (!(b || {})[id]) q(() => deleteDoc(doc(db, col, id))); });
}
function syncList(a, b, col, key){
  if (a === b) return;
  const am = byKey(a, key), bm = byKey(b, key);
  bm.forEach((x, k) => { if (am.get(k) !== x) q(() => setDoc(doc(db, col, String(k)), clean(x))); });
  am.forEach((x, k) => { if (!bm.has(k)) q(() => deleteDoc(doc(db, col, String(k)))); });
}

// used by the data-move script and the test-mode copy
export const _internals = { db, collection, doc, getDocs, setDoc, writeBatch, C };
