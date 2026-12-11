// Reads real files in the browser: the student roster (Excel) and delivery documents
// (memo or PO as Word, PDF, Excel, or a photo/scan read with OCR).
// Libraries load from a CDN only when a file of that kind is first opened.
// The app calls window.__shopRead(kind, ctx): it opens the file picker, reads the file,
// and resolves with parsed data (or null if the person cancels).

const CDN = {
  xlsx: 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js',
  jszip: 'https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js',
  pdf: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs',
  pdfWorker: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs',
  tess: 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js',
  tessLang: 'https://cdn.jsdelivr.net/npm/@tesseract.js-data/tha/4.0.0_best_int'
};

/* ---------- loading ---------- */
const loaded = {};
function script(url, globalName){
  if (window[globalName]) return Promise.resolve(window[globalName]);
  if (!loaded[url]) loaded[url] = new Promise((ok, bad) => {
    const s = document.createElement('script'); s.src = url; s.async = true; s.charset = 'utf-8';
    s.onload = () => ok(window[globalName]); s.onerror = () => bad(new Error('โหลดตัวอ่านไฟล์ไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วลองใหม่'));
    document.head.appendChild(s);
  });
  return loaded[url];
}
let pdfLib = null;
async function getPdf(){
  if (!pdfLib){
    pdfLib = await import(CDN.pdf);
    pdfLib.GlobalWorkerOptions.workerSrc = CDN.pdfWorker;
  }
  return pdfLib;
}

/* ---------- busy overlay ---------- */
let busyEl = null;
function busy(text){
  if (!text){ if (busyEl){ busyEl.remove(); busyEl = null; } return; }
  if (!busyEl){
    busyEl = document.createElement('div'); busyEl.className = 'rdbusy';
    busyEl.innerHTML = '<div class="rdbox"><span class="rdspin"></span><b></b><small></small></div>';
    document.body.appendChild(busyEl);
  }
  const [t, sub] = String(text).split('\n');
  busyEl.querySelector('b').textContent = t; busyEl.querySelector('small').textContent = sub || '';
}

/* ---------- Thai text helpers ---------- */
const TH_DIGITS = '๐๑๒๓๔๕๖๗๘๙';
export function norm(s){
  return String(s == null ? '' : s)
    .replace(/[๐-๙]/g, d => String(TH_DIGITS.indexOf(d)))
    .replace(/[​ \t]/g, ' ').replace(/\s+/g, ' ').replace(/\(\s+/g, '(').replace(/\s+\)/g, ')').trim();
}
// Letters only: drops vowel/tone marks, spaces and punctuation, ำ→า. PDF text often moves
// Thai marks around ("เส้ือ" for "เสื้อ"), so names are compared on this skeleton.
export function skel(s){
  return norm(s).replace(/ำ/g, 'า').replace(/[ัิ-ฺ็-๎]/g, '')
    .replace(/[^0-9a-zA-Zก-๛]/g, '').toLowerCase();
}
const MONTHS = ['มกราคม','กุมภาพันธ์','มีนาคม','เมษายน','พฤษภาคม','มิถุนายน','กรกฎาคม','สิงหาคม','กันยายน','ตุลาคม','พฤศจิกายน','ธันวาคม'];
const MSHORT = ['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];
const MSK = MONTHS.map(skel), MSSK = MSHORT.map(skel);
function findDate(text){
  const t = norm(text);
  const re = /(\d{1,2})\s*([฀-๿.\s]{2,16}?)\s*(25\d{2}|\d{2})(?!\d)/g; let m;
  while ((m = re.exec(t))){
    const ms = skel(m[2]); let mi = MSK.indexOf(ms); if (mi < 0) mi = MSSK.indexOf(ms);
    if (mi < 0){ re.lastIndex = m.index + 1; continue; }
    let y = Number(m[3]); if (y < 100) y += 2500;
    const d = Number(m[1]); if (d < 1 || d > 31) continue;
    return (y - 543) + '-' + String(mi + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0');
  }
  return '';
}
// the seller: the first shop or company named that isn't the school's own shop
function findVendor(lines){
  for (const raw of lines){
    const t = norm(raw).replace(/\|/g, ' ');
    const m = t.match(/((?:ร้าน|บริษัท|หจก\.?|ห้างหุ้นส่วน)\s*[^\s,|()]{2,40}(?:\s+(?:จำกัด|จํากัด))?)/);
    if (m && !/สหกรณ์|โรงเรียน/.test(m[1])) return m[1].trim();
  }
  return '';
}
function findDocNo(text){
  const t = norm(text);
  const m = t.match(/ส\s*ถ\s*พ\s*(ส\s*ซ|ซ|บ|ท)\s*(\d{2})\s*\/\s*(\d{3,4})(\s*-\s*\d{1,2})?/);
  if (!m) return '';
  return 'สถพ ' + m[1].replace(/\s/g, '') + ' ' + m[2] + '/' + m[3] + (m[4] ? '-' + m[4].replace(/[\s-]/g, '') : '');
}

/* ---------- file → text lines ---------- */
async function xlsxRows(buf){
  const XLSX = await script(CDN.xlsx, 'XLSX');
  const wb = XLSX.read(buf, { type: 'array' });
  return wb.SheetNames.map(n => ({ name: n, rows: XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: false, defval: '' }) }));
}
async function docxLines(buf){
  const JSZip = await script(CDN.jszip, 'JSZip');
  const zip = await JSZip.loadAsync(buf);
  const xml = await zip.file('word/document.xml').async('string');
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const lines = [];
  const textOf = el => Array.from(el.getElementsByTagNameNS(W, 't')).map(t => t.textContent).join('');
  const body = doc.getElementsByTagNameNS(W, 'body')[0];
  const walk = el => {
    for (const ch of Array.from(el.children)){
      if (ch.localName === 'tbl'){
        for (const tr of Array.from(ch.children).filter(x => x.localName === 'tr')){
          const cells = Array.from(tr.children).filter(x => x.localName === 'tc').map(tc => norm(textOf(tc)));
          if (cells.some(Boolean)) lines.push(cells.join(' | '));
        }
      } else if (ch.localName === 'p'){ const t = norm(textOf(ch)); if (t) lines.push(t); }
      else if (ch.children && ch.children.length) walk(ch);
    }
  };
  walk(body);
  return lines;
}
async function pdfDoc(buf){ const lib = await getPdf(); return lib.getDocument({ data: buf, isEvalSupported: false }).promise; }
async function pdfLines(pdf){
  const lines = [];
  for (let i = 1; i <= pdf.numPages; i++){
    const page = await pdf.getPage(i);
    const tc = await page.getTextContent();
    const rows = [];
    tc.items.forEach(it => {
      if (!it.str || !it.str.trim()) return;
      const y = it.transform[5], x = it.transform[4];
      let r = rows.find(r => Math.abs(r.y - y) < 3);
      if (!r){ r = { y, parts: [] }; rows.push(r); }
      r.parts.push({ x, s: it.str });
    });
    rows.sort((a, b) => b.y - a.y);
    rows.forEach(r => { r.parts.sort((a, b) => a.x - b.x); lines.push(norm(r.parts.map(p => p.s).join(' '))); });
  }
  return lines;
}
let tessWorker = null, tessWorker2 = null;
async function ocrCanvasList(canvases, label, both){
  const T = await script(CDN.tess, 'Tesseract');
  if (both && !tessWorker2){
    busy(label + '\nกำลังเตรียมตัวอ่านภาษาไทยและอังกฤษ (ครั้งแรกอาจใช้เวลาสักครู่)');
    tessWorker2 = await T.createWorker(['tha', 'eng'], 1);   // each language from its own @tesseract.js-data package
  }
  if (!both && !tessWorker){
    busy(label + '\nกำลังเตรียมตัวอ่านภาษาไทย (ครั้งแรกอาจใช้เวลาสักครู่)');
    tessWorker = await T.createWorker('tha', 1, { langPath: CDN.tessLang });
  }
  const w = both ? tessWorker2 : tessWorker;
  const lines = [];
  for (let i = 0; i < canvases.length; i++){
    busy(label + '\nอ่านหน้า ' + (i + 1) + ' จาก ' + canvases.length);
    const r = await w.recognize(canvases[i]);
    String(r.data.text || '').split('\n').forEach(l => { l = norm(l); if (l) lines.push(l); });
  }
  return lines;
}
async function pdfToCanvases(pdf){
  const out = [];
  for (let i = 1; i <= pdf.numPages; i++){
    const page = await pdf.getPage(i);
    const vp = page.getViewport({ scale: 2.2 });
    const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
    await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
    out.push(c);
  }
  return out;
}
async function imageCanvas(file){
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error('เปิดรูปไม่ได้')); i.src = url; });
    const k = Math.min(1, 2600 / Math.max(img.width, img.height));
    const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c;
  } finally { URL.revokeObjectURL(url); }
}
function kindOf(file){
  const n = (file.name || '').toLowerCase(), t = file.type || '';
  if (/\.(xlsx|xlsm|xls|csv)$/.test(n)) return 'excel';
  if (/\.docx$/.test(n)) return 'word';
  if (/\.doc$/.test(n)) return 'oldword';
  if (/\.pdf$/.test(n) || t === 'application/pdf') return 'pdf';
  if (/^image\//.test(t) || /\.(jpe?g|png|heic|webp)$/.test(n)) return 'image';
  return '';
}
// Any document → { lines, how }
async function documentLines(file, both){
  const k = kindOf(file), label = 'กำลังอ่าน ' + file.name;
  busy(label);
  const buf = new Uint8Array(await file.arrayBuffer());
  if (k === 'excel'){ const sh = await xlsxRows(buf); return { lines: sh.flatMap(s => s.rows.map(r => r.map(norm).filter(Boolean).join(' | ')).filter(Boolean)), how: 'excel' }; }
  if (k === 'word') return { lines: await docxLines(buf), how: 'word' };
  if (k === 'oldword') throw new Error('ไฟล์ .doc แบบเก่าอ่านไม่ได้ กรุณาบันทึกเป็น .docx หรือ PDF ก่อน');
  if (k === 'pdf'){
    const pdf = await pdfDoc(buf);
    const lines = await pdfLines(pdf);
    if (lines.join('').replace(/\s/g, '').length > 80) return { lines, how: 'pdf' };
    return { lines: await ocrCanvasList(await pdfToCanvases(pdf), label, both), how: 'scan' };
  }
  if (k === 'image') return { lines: await ocrCanvasList([await imageCanvas(file)], label, both), how: 'photo' };
  throw new Error('ไฟล์ชนิดนี้อ่านไม่ได้ ใช้ Word, Excel, PDF หรือรูปถ่าย');
}

/* ---------- roster ---------- */
function classFromSheet(name){
  const m = norm(name).match(/^(อ|ป|ม)\s*\.?\s*(\d)(?:\s*[-/]\s*(\d))?$/);
  return m ? m[1] + '.' + m[2] + (m[3] ? '/' + m[3] : '') : '';
}
function classFromLabel(label){
  const t = norm(label);
  let m = t.match(/อนุบาล\s*(\d)/); if (m) return 'อ.' + m[1];
  m = t.match(/(?:ประถม(?:ศึกษา)?(?:ปีที่)?|ป\.)\s*(\d)(?:\s*\/\s*(\d))?/); if (m) return 'ป.' + m[1] + (m[2] ? '/' + m[2] : '');
  m = t.match(/(?:มัธยม(?:ศึกษา)?(?:ปีที่)?|ม\.)\s*(\d)(?:\s*\/\s*(\d))?/); if (m) return 'ม.' + m[1] + (m[2] ? '/' + m[2] : '');
  return '';
}
const PREFIX = { 'เด็กชาย': 'ด.ช.', 'เด็กหญิง': 'ด.ญ.', 'นาย': 'นาย', 'นางสาว': 'น.ส.', 'ด.ช.': 'ด.ช.', 'ด.ญ.': 'ด.ญ.' };
export function parseRoster(sheets, fileName){
  const classes = {}, names = {}, perClass = [], skipped = [];
  const useSheets = sheets.filter(s => classFromSheet(s.name));
  const list = useSheets.length ? useSheets : sheets;
  list.forEach(sh => {
    const rows = sh.rows;
    const hi = rows.findIndex(r => r.some(c => skel(c) === skel('เลขประจำตัว')));
    if (hi < 0) return;
    const head = rows[hi].map(skel);
    const col = w => head.findIndex(h => h === skel(w));
    const cCode = col('เลขประจำตัว'), cSex = col('เพศ'), cFirst = col('ชื่อ'), cLast = col('สกุล') >= 0 ? col('สกุล') : col('นามสกุล');
    let cls = classFromSheet(sh.name);
    if (!cls){ for (const r of rows.slice(0, hi)) for (const c of r){ const k = classFromLabel(c); if (k){ cls = k; break; } } if (!cls) return; }
    let n = 0;
    rows.slice(hi + 1).forEach(r => {
      const code = norm(r[cCode]).replace(/\D/g, '');
      const first = norm(r[cFirst]), last = cLast >= 0 ? norm(r[cLast]) : '';
      if (!code){ if (first) skipped.push({ cls, name: (first + ' ' + last).trim(), why: norm(r[cCode]) || 'ไม่มีเลขประจำตัว' }); return; }
      if (classes[code]) return;
      const pre = cSex >= 0 ? (PREFIX[norm(r[cSex])] || '') : '';
      classes[code] = cls; names[code] = [pre, first, last].filter(Boolean).join(' ');
      n++;
    });
    if (n) perClass.push({ cls, n });
  });
  if (!Object.keys(classes).length) throw new Error('ไม่พบรายชื่อในไฟล์นี้ ต้องมีหัวตาราง "เลขประจำตัว" ในแต่ละชีต');
  return { fileName, classes, names, perClass, skipped, count: Object.keys(classes).length };
}

/* ---------- delivery lines ---------- */
function catalog(products){
  const by = new Map();
  (products || []).forEach(p => {
    if (!p || p.hidden || p.mergedInto) return;
    const key = p.shop + '|' + p.name;
    let e = by.get(key);
    if (!e){
      const parts = norm(p.name).split(/[\s()]+/).map(skel).filter(x => x.length > 1);
      e = { name: p.name, shop: p.shop, full: skel(p.name), parts, sizes: {}, any: p.id, sized: false };
      by.set(key, e);
    }
    if (p.size){ e.sized = true; e.sizes[skel(p.size)] = p.id; } else e.pid = p.id;
  });
  return Array.from(by.values());
}
// smallest number of edits to find `p` somewhere inside `t` (for OCR mistakes like วอกเคื้ล)
function editsIn(p, t){
  if (!p) return 0;
  let prev = new Array(t.length + 1).fill(0), cur;
  for (let i = 1; i <= p.length; i++){
    cur = [i];
    for (let j = 1; j <= t.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (p[i - 1] === t[j - 1] ? 0 : 1));
    prev = cur;
  }
  return Math.min.apply(null, prev);
}
const near = (p, t) => p.length >= 4 && editsIn(p, t) <= Math.floor(p.length / 5);
function bestName(cat, lineSk){
  let best = null;
  cat.forEach(e => {
    let score = 0, exact = false;
    if (e.full && lineSk.indexOf(e.full) >= 0){ score = e.full.length * 2; exact = true; }
    else if (e.parts.length > 1 && lineSk.indexOf(e.parts[0]) >= 0){
      score = e.parts.filter(p => lineSk.indexOf(p) >= 0).reduce((a, p) => a + p.length, 0);
    }
    else if (e.full && near(e.full, lineSk)) score = e.full.length * 1.5;
    else if (e.parts.length > 1 && near(e.parts[0], lineSk)){
      score = e.parts.filter(p => lineSk.indexOf(p) >= 0 || near(p, lineSk)).reduce((a, p) => a + p.length, 0) * 0.9;
    }
    if (!score) return;
    if (!best || score > best.score) best = { e, score, exact, tie: false };
    else if (score === best.score && e !== best.e) best.tie = true;
  });
  return best;
}
const SIZE = '(?:[0-9]{1,2}|[2-4]?X{0,3}L|X{0,2}S|M)';
const NUM = /\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?/g;
const toN = s => Number(String(s).replace(/,/g, ''));
function packOf(t){
  const m = t.match(/\(\s*(?:[\u0e00-\u0e7f]*ล[\u0e30-\u0e4e]?\s*)?(\d+)\s*([\u0e01-\u0e4e]{2,6})\s*\)/);
  if (m && /^(?:เมตร|เมตต|ซม|นิ้ว|กรัม|มล|ลิตร|บาท)/.test(m[2])) return 1;
  return m ? Number(m[1]) : 1;
}
// qty & unit price from the numbers in a row, using qty × price (− discount) = amount
function qtyPrice(nums){
  for (let i = nums.length - 3; i >= 0; i--){
    const q = nums[i], p = nums[i + 1], amt = nums[nums.length - 1];
    if (i + 2 === nums.length - 1 && Math.abs(q * p - amt) < 1) return { q, p };
    if (i + 3 === nums.length - 1 && Math.abs(q * p - nums[i + 2] - amt) < 1) return { q, p };
  }
  for (let i = nums.length - 3; i >= 0; i--){ // the amount is anywhere after
    for (let j = i + 2; j < nums.length; j++) if (nums[i] > 0 && Math.abs(nums[i] * nums[i + 1] - nums[j]) < 1) return { q: nums[i], p: nums[i + 1] };
  }
  return null;
}
// PDF table cells wrap: "…, S (6), M" … "(6), L (6)" → move the dangling size onto the line that holds its count
function unwrap(lines){
  const L = lines.map(norm), tail = new RegExp('(^|[\\s,])(' + SIZE + ')\\s*$', 'i');
  for (let i = 0; i < L.length; i++){
    const m = L[i].match(tail);
    if (!m || !/\(\s*\d+\s*\)/.test(L[i])) continue;
    for (let j = i + 1; j <= i + 2 && j < L.length; j++){
      if (/^\(\s*\d+\s*\)/.test(L[j])){ L[j] = m[2] + ' ' + L[j]; L[i] = L[i].slice(0, m.index + m[1].length).replace(/[\s,]+$/, ''); break; }
    }
  }
  return L;
}
export function parseDelivery(lines, products, debug){
  const cat = catalog(products);
  lines = unwrap(lines);
  const out = []; let cur = null, pending = [], k = 0;
  const push = (e, size, qty, cost, doc, check) => {
    if (!(qty > 0)) return;
    const line = { k: 'r' + (k++), doc, qty: Math.round(qty), cost: cost > 0 ? Math.round(cost * 100) / 100 : null };
    if (!e){ line.pid = null; line.check = true; }
    else if (e.sized){
      const pid = e.sizes[skel(size)];
      if (pid) line.pid = pid;
      else { line.pid = 'new_' + e.any + '_' + String(size).replace(/\W/g, ''); line.base = e.any; line.size = String(size).toUpperCase(); }
    } else line.pid = e.pid || e.any;
    if (e && check) line.check = true;
    out.push(line);
  };
  const flush = e => { pending.forEach(g => g.forEach(x => push(e && e.e, x.size, x.qty, x.cost, (e ? e.e.name : x.text) + ' ' + x.size, e && e.tie))); pending = []; };
  for (const raw of lines){
    const t = norm(raw), sk = skel(t);
    if (!t) continue;
    if (/^(?:ยอด)?รวม|ยอดยกไป|ภาษมลคา|ภาษีมูลค่า|จำนวนเงินทั้งสิ้น/.test(sk) || /^รวม/.test(sk)){ flush(cur); cur = null; continue; }
    const found = bestName(cat, sk);
    if (found) cur = found;
    // grouped sizes, e.g. "40 (8), 42 (6) | 14 | 180 | 2,520"
    const gre = new RegExp('(^|[\\s,|])(' + SIZE + ')\\s*\\(\\s*(\\d+)\\s*\\)', 'gi');
    const groups = []; let g, rest = t;
    while ((g = gre.exec(t))){ groups.push({ size: g[2].toUpperCase(), qty: Number(g[3]) }); }
    if (groups.length){
      rest = t.replace(gre, ' ');
      const nums = (rest.match(NUM) || []).map(toN), sum = groups.reduce((a, x) => a + x.qty, 0);
      let price = null;
      for (let i = 0; i < nums.length - 1 && price == null; i++) for (let j = i + 1; j < nums.length; j++) if (Math.abs(sum * nums[i] - nums[j]) < 1 && nums[i] > 0){ price = nums[i]; break; }
      const grp = groups.map(x => ({ size: x.size, qty: x.qty, cost: price, text: t }));
      if (found || (cur && !pending.length)){ if (pending.length) flush(found || cur); grp.forEach(x => push(cur.e, x.size, x.qty, x.cost, cur.e.name + ' ' + x.size, cur.tie)); }
      else pending.push(grp);
      continue;
    }
    if (pending.length && found) flush(found);
    // one item per row, e.g. "1 เสื้อนักเรียนชาย ขนาด 32 10 160.00 1,600.00"
    const sm = t.match(new RegExp('(?:ขนาด|ขนาค|เบอร์|เบอ|ไซส์|ไซซ์|size)\\s*(' + SIZE + ')(?![0-9a-z])', 'i'));
    const pack = packOf(t);
    let after = sm ? t.slice(sm.index + sm[0].length) : t.replace(/^\s*\d+\s+/, ' ');
    after = after.replace(/\([^)]*\)/g, ' ');
    const nums = (after.match(NUM) || []).map(toN);
    const qp = qtyPrice(nums);
    if (!qp){ if (debug && found) debug.push('noqp: ' + t); continue; }
    const e = found ? found.e : null;
    if (e && e.sized && !sm) continue;            // summary row without a size
    const cells = t.split('|').map(c => c.trim()).filter(c => /[\u0e01-\u0e2e]/.test(c));
    const docText = (cells.length > 1 ? cells.sort((a, b) => b.length - a.length)[0] : t).replace(/^\s*\d+\s+/, '').replace(/^[^\u0e01-\u0e2e\u0e40-\u0e44a-zA-Z0-9]+/, '').replace(/\|/g, ' ').replace(/(\s\d[\d,.]*)+\s*$/, '').replace(/\s+/g, ' ').trim().slice(0, 80);
    const unsure = !e || (found && (found.tie || !found.exact));
    push(e, sm ? sm[1] : '', qp.q * pack, qp.p / pack, unsure ? docText : (e.name + (sm ? ' ' + sm[1].toUpperCase() : '')), unsure);
  }
  flush(cur);
  // same item listed twice (memo and attachment, or two price rows) → keep the larger detail
  const seen = new Map(), res = [];
  out.forEach(l => { const key = l.pid ? l.pid : 'x' + l.k; if (seen.has(key)){ const o = seen.get(key); o.qty += l.qty; } else { seen.set(key, l); res.push(l); } });
  return res;
}
export function parseDeliveryDoc(lines, products, fileName){
  const text = lines.join('\n');
  return { no: findDocNo(text), date: findDate(text), vendor: findVendor(lines), file: fileName, lines: parseDelivery(lines, products) };
}

/* ---------- file picker ---------- */
function pickFile(accept){
  return new Promise(resolve => {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = accept;
    inp.style.position = 'fixed'; inp.style.left = '-9999px';
    let done = false;
    const finish = f => { if (done) return; done = true; inp.remove(); resolve(f); };
    inp.addEventListener('change', () => finish(inp.files && inp.files[0] || null));
    // some browsers report cancel too early; a file chosen right after still counts
    inp.addEventListener('cancel', () => setTimeout(() => finish(inp.files && inp.files[0] || null), 1500));
    document.body.appendChild(inp); inp.click();
  });
}
const ACCEPT = {
  roster: '.xlsx,.xls,.csv',
  doc: '.docx,.pdf,.xlsx,.xls,image/*',
  receipt: '.pdf,image/*'
};

// Files the school keeps that are the wrong ones to read, told apart by their names:
//   "... signed 12-11-2569.pdf"  the signed scan: often only the signature page, so the item table is missing
//   สถพ สซ 69/…  a PO          สถพ ซ 69/…  a purchase memo          สถพ บ  payment memos (allowed)   สถพ ท  reports
export function checkName(kind, name){
  const n = norm(name).toLowerCase();
  if (kind === 'roster') return '';
  if (/\bsigned\b|ลงนาม|ลายเซ็น|scan/.test(n))
    return 'ไฟล์นี้เป็นฉบับสแกนที่ลงนามแล้ว ซึ่งมักมีแค่หน้าลายเซ็น ไม่มีตารางรายการ ใช้ไฟล์ต้นฉบับ (Word หรือ PDF ที่ไม่มีคำว่า signed) แทน';
  const isPo = /สถพ\s*สซ/.test(n), isMemo = /สถพ\s*ซ(?!\S*ซ)\s/.test(n) && !isPo, isOther = /สถพ\s*ท\s/.test(n);   // บ memos (payments) are allowed for now
  if (kind === 'memo' && isPo) return 'ไฟล์นี้เป็นใบสั่งซื้อ (สถพ สซ) ใส่ในช่อง "ใบสั่งซื้อ" แทน';
  if (kind === 'po' && isMemo) return 'ไฟล์นี้เป็นบันทึกข้อความ (สถพ ซ) ใส่ในช่อง "บันทึกข้อความ" แทน';
  if (isOther) return 'ไฟล์นี้เป็นบันทึกรายงาน (สถพ ท) ไม่ใช่บันทึกขอซื้อ ใช้บันทึก สถพ ซ/บ หรือใบสั่งซื้อ สถพ สซ';
  return '';
}

export async function readFile(kind, ctx, file){
  ctx = ctx || {};
  if (!file) file = await fromFolder(kind, ctx);
  if (file === 'other' || file === undefined) file = await pickFile(ACCEPT[kind] || ACCEPT.doc);
  if (!file) return null;
  const bad = kind === 'receipt' ? '' : checkName(kind, file.name);
  if (bad) throw new Error(bad);
  try {
    if (kind === 'roster'){
      busy('กำลังอ่าน ' + file.name);
      if (kindOf(file) !== 'excel') throw new Error('รายชื่อนักเรียนต้องเป็นไฟล์ Excel (.xlsx)');
      const sheets = await xlsxRows(new Uint8Array(await file.arrayBuffer()));
      return parseRoster(sheets, file.name);
    }
    if (kind === 'receipt'){
      const { lines, how } = await documentLines(file, true);
      const doc = parseReceipt(lines, file.name);
      doc.how = how;
      if (ctx.debug) doc.raw = lines;
      if (!doc.lines.length && !ctx.allowEmpty) throw new Error(how === 'photo' || how === 'scan'
        ? 'อ่านรายการจากใบเสร็จไม่ออก ลองถ่ายให้ตรง เต็มใบ และมีแสงพอ หรือกดกรอกเอง'
        : 'ไม่พบรายการสินค้าในใบเสร็จนี้');
      return doc;
    }
    const { lines, how } = await documentLines(file);
    const doc = parseDeliveryDoc(lines, ctx.products || [], file.name);
    doc.how = how;
    if (!doc.lines.length) throw new Error(how === 'photo' || how === 'scan'
      ? 'อ่านรายการจากรูปไม่ออก ลองถ่ายให้ตรงและชัดขึ้น หรือใช้ไฟล์ PDF/Word ต้นฉบับ'
      : 'ไม่พบรายการสินค้าในไฟล์นี้');
    return doc;
  } finally { busy(''); }
}

/* ---------- store receipts (Makro and other shops): photo, scan or PDF ----------
   Each bought line has a product code (6–13 digits), a description, a pack price and a line total.
   Packs = total ÷ pack price. Pieces per pack are guessed from the description
   ("แพ็ค 50", "1*50", "50+50 ด้าม", "x 36"); the review screen lets the person fix them. */
const MONEY = /\d{1,3}(?:,\d{3})*\.\d{2}(?!\d)/g;
const CODE = /(?:^|[^\d.,\/-])(\d{13}|\d{12}|\d{8}|\d{6})(?![\d.,\/-])/;
function money(t){ return Number(String(t).replace(/,/g, '')); }
export function packPieces(desc){
  const t = norm(desc).replace(/[×X]/g, 'x');
  let m;
  if ((m = t.match(/(\d{1,4})\s*(?:ด\.?|ด้าม|ชิ้น|แท่ง|ก้อน|อัน)?\s*(?:\+|ฟรี|แถม)\s*(\d{1,4})/))) return Number(m[1]) + Number(m[2]);
  if ((m = t.match(/(?:^|\D)1\s*%?\s*[*x]\s*(\d{1,4})(?!\d)/))) return Number(m[1]);
  if ((m = t.match(/(?:แพ็ค|แพค|แพ็ก|กล่อง|ห่อ)\s*(?:ละ)?\s*(\d{1,4})/))) return Number(m[1]);
  if (/โหล/.test(t)) return 12;
  if ((m = t.match(/x\s*(\d{1,4})\s*(?:ชิ้น|อัน|ด้าม)?\s*$/))) return Number(m[1]);
  const all = [...t.matchAll(/(\d{1,4})\s*(?:ด้าม|ก้อน|ชิ้น|แท่ง|อัน|เล่ม|ม้วน|ด\.(?!\S))/g)];
  if (all.length) return Number(all[all.length - 1][1]);
  return 1;
}
function receiptStore(text){
  const t = text.toLowerCase();
  if (/makro|แม็?คโคร|แอ[็๊]?กซ์ตร้?า|cp\s*axtra/.test(t)) return 'Makro';
  if (/lotus|โลตัส/.test(t)) return "Lotus's";
  if (/big\s*c|บิ๊?กซี/.test(t)) return 'Big C';
  if (/7-?eleven|เซเว่น|ซีพี\s*ออลล์/.test(t)) return '7-Eleven';
  if (/officemate|ออฟฟิศเมท/.test(t)) return 'OfficeMate';
  if (/\bb2s\b/.test(t)) return 'B2S';
  return '';
}
function receiptDate(text){
  const t = norm(text);
  const m = t.match(/(?<!\d)(\d{1,2})\s*[\/.-]\s*(\d{1,2})\s*[\/.-]\s*(20\d{2}|25\d{2})(?!\d)/);
  if (m){
    let y = Number(m[3]); if (y > 2400) y -= 543;
    const d = Number(m[1]), mo = Number(m[2]);
    if (d >= 1 && d <= 31 && mo >= 1 && mo <= 12) return y + '-' + String(mo).padStart(2, '0') + '-' + String(d).padStart(2, '0');
  }
  return findDate(text);
}
export function parseReceipt(lines, fileName){
  lines = lines.map(norm).filter(Boolean);
  const all = lines.join('\n');
  const doc = { kind: 'receipt', store: receiptStore(all + ' ' + (fileName || '')), date: receiptDate(all), no: '', total: 0, lines: [], fileName: fileName || '' };
  let m;
  if ((m = all.match(/(?:tax\s*invoice\s*n[o0]|receipt\s*n[o0]|เลขที่ใบเสร็จ|เลขที่ใบกำกับ\S*|เลขที่)[^\d\n]{0,20}(\d{6,})/i))) doc.no = m[1];
  const tots = [...all.matchAll(/(?:net\s*amount|grand\s*total|ยอดเงินชำระ|ยอดสุทธิ|จำนวนเงินรวม|รวมทั้งสิ้น|รวมเงิน|total)[^\n\d]{0,30}(\d{1,3}(?:,\d{3})*\.\d{2})/gi)];
  if (tots.length) doc.total = money(tots[tots.length - 1][1]);
  if (!doc.store) doc.store = findVendor(lines) || '';
  // A bought line starts with its product code near the start of a line; photos often wrap the
  // description and the numbers onto the next one or two lines, so group lines up to the next code.
  const STOP = /รวม|total|vat\s*\d|ภาษีมูลค่า|หมายเหตุ|remark|ส่วนลด|discount|ชำระ/i;
  const starts = [];
  lines.forEach((l, i) => {
    const t = l.replace(/[|]/g, ' ');
    const c = t.match(CODE);
    if (!c || c.index > 10) return;
    if (/tax|เลขประจำตัว|ผู้เสียภาษี|โทร|tel|ref|customer|สมาชิก|สาขา|branch|เลขที่|no\.|order|ไปรษณีย์|\d{5}\s*$/i.test(t) && !(t.match(MONEY) || []).length) return;
    starts.push({ i, code: c[1], rest: t.slice(c.index + c[0].length) });
  });
  const seen = {};
  starts.forEach((st, k) => {
    const end = Math.min(k + 1 < starts.length ? starts[k + 1].i : lines.length, st.i + 4);
    let text = st.rest;
    for (let j = st.i + 1; j < end; j++){ if (STOP.test(lines[j])) break; text += ' ' + lines[j].replace(/[|]/g, ' '); }
    const nums = (text.match(MONEY) || []).map(money).filter(n => n > 0);
    if (!nums.length) return;
    const qm = text.match(/(?:^|\s)(\d{1,3})\s*(?:EACH|ea\b|pcs|PC\b|ชิ้น\s|แพ็ค\s|กล่อง\s)/i);
    let qty = qm ? Number(qm[1]) : 0;
    let price = nums[0], total = nums.length > 1 ? nums[nums.length - 1] : 0;
    if (total && price > total){ const x = price; price = total; total = x; }
    if (!qty) qty = total ? Math.max(1, Math.round(total / price)) : 1;
    if (!total || Math.abs(qty * price - total) > 0.05){
      const r = total ? total / price : 0;
      if (r && Math.abs(r - Math.round(r)) < 0.01 && !qm) qty = Math.round(r);
      total = Math.round(qty * price * 100) / 100;
    }
    const desc = text.split(/\d{1,3}(?:,\d{3})*\.\d{2}/)[0]
      .replace(/(?:^|\s)\d{1,3}\s*(?:EACH|ea|pcs)\b.*$/i, '')
      .replace(/^[%*#:\s|-]+/, '').replace(/\s+/g, ' ').trim();
    const key = st.code + '|' + total;
    if (seen[key]) return; seen[key] = 1;
    doc.lines.push({ code: st.code, desc, qty, packPrice: price, total, per: packPieces(desc) });
  });
  return doc;
}

/* ---------- files from the connected OneDrive folder (js/folder.js) ---------- */
const KIND_LABEL = { roster: 'รายชื่อนักเรียน', po: 'ใบสั่งซื้อ', memo: 'บันทึกข้อความ', receipt: 'ใบเสร็จร้านค้า' };
function thShort(ms){
  if (!ms) return '';
  const d = new Date(ms), m = ['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'][d.getMonth()];
  return d.getDate() + ' ' + m + ' ' + String(d.getFullYear() + 543).slice(2);
}
// undefined: no folder, use the file picker   'other': the person wants the picker   null: cancelled   File: chosen
async function fromFolder(kind, ctx){
  const fh = window.__shopFolder;
  if (!fh) return undefined;
  let st = await fh.ready();
  if (!st.on) return undefined;
  if (st.need) st = await fh.allow();
  if (st.need) return undefined;
  busy('กำลังดูไฟล์ในโฟลเดอร์ ' + st.name);
  let rows;
  try { rows = await fh.list(kind); } catch (e){ rows = null; } finally { busy(''); }
  if (!rows) return undefined;
  rows = rows.filter(r => !checkName(kind, r.name));
  if (!rows.length) return undefined;
  const used = (ctx && ctx.used) || [];
  rows.forEach(r => { r.used = used.find(u => u.file && norm(u.file) === norm(r.name)) || null; });
  return chooser(kind, st.name, rows);
}
function chooser(kind, folder, rows){
  return new Promise(resolve => {
    const el = document.createElement('div'); el.className = 'rdbusy';
    el.innerHTML = '<div class="rdbox rdpick" role="dialog" aria-modal="true"><b></b><small></small><div class="rdlist"></div>'
      + '<div class="rdft"><button class="btn ghost" data-x="other">เลือกไฟล์อื่นจากเครื่อง</button><button class="btn ghost" data-x="cancel">ยกเลิก</button></div></div>';
    el.querySelector('b').textContent = 'เลือก' + (KIND_LABEL[kind] || 'ไฟล์') + 'จาก OneDrive';
    el.querySelector('small').textContent = 'โฟลเดอร์ ' + folder + ' · ใหม่สุดอยู่บน';
    const box = el.querySelector('.rdlist');
    const fresh = rows.filter(r => !r.used), old = rows.filter(r => r.used);
    const group = (title, list) => {
      if (!list.length) return;
      if (old.length && fresh.length){ const g = document.createElement('div'); g.className = 'rdgh'; g.textContent = title; box.appendChild(g); }
      list.forEach(r => {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'rdrow' + (r.used ? ' used' : '');
        b.innerHTML = '<span class="n"></span><span class="t"></span><span class="m"></span>';
        b.querySelector('.n').textContent = r.name; b.title = r.path + '/' + r.name;
        b.querySelector('.m').textContent = 'แก้ไข ' + thShort(r.mod) + ' · ' + (r.path ? r.path.split('/').pop() : folder);
        b.querySelector('.t').textContent = r.used ? 'นำเข้าแล้ว' : 'ใหม่';
        b.addEventListener('click', async () => { close(); try { resolve(await r.file()); } catch (e){ resolve(undefined); } });
        box.appendChild(b);
      });
    };
    group('ยังไม่ได้นำเข้า', fresh); group('นำเข้าแล้ว', old);
    let done = false;
    const close = () => { if (done) return; done = true; el.remove(); document.removeEventListener('keydown', esc); };
    const esc = e => { if (e.key === 'Escape'){ close(); resolve(null); } };
    el.querySelector('[data-x=other]').addEventListener('click', () => { close(); resolve('other'); });
    el.querySelector('[data-x=cancel]').addEventListener('click', () => { close(); resolve(null); });
    el.addEventListener('click', e => { if (e.target === el){ close(); resolve(null); } });
    document.addEventListener('keydown', esc);
    document.body.appendChild(el);
    const first = box.querySelector('.rdrow'); if (first) first.focus();
  });
}

// A reason a file can't be used stays on screen until it is read and dismissed
function notice(msg){
  const el = document.createElement('div'); el.className = 'rdbusy';
  el.innerHTML = '<div class="rdbox rdwarn" role="alertdialog" aria-live="assertive"><b>ใช้ไฟล์นี้ไม่ได้</b><p></p><button class="btn sm">ตกลง</button></div>';
  el.querySelector('p').textContent = msg;
  const close = () => el.remove();
  el.querySelector('button').addEventListener('click', close);
  el.addEventListener('click', e => { if (e.target === el) close(); });
  document.body.appendChild(el); el.querySelector('button').focus();
}
window.__shopRead = function(kind, ctx){
  return readFile(kind, ctx).catch(err => { busy(''); notice(err && err.message ? err.message : 'อ่านไฟล์ไม่สำเร็จ'); return null; });
};
