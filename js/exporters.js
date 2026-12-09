// Turns the app's previews into real files: PDF or JPG from a ".paper" preview, and Excel from rows.
// Libraries load from a CDN the first time a file is made.
// The app calls window.__shopExport.paper(el, name, fmt) and window.__shopExport.xlsx(sheets, name).

const CDN = {
  h2i: 'https://cdn.jsdelivr.net/npm/html-to-image@1.11.11/dist/html-to-image.js',
  jspdf: 'https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js',
  xlsx: 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js'
};
const loaded = {};
function script(url, test){
  if (test()) return Promise.resolve();
  if (!loaded[url]) loaded[url] = new Promise((ok, bad) => {
    const s = document.createElement('script'); s.src = url; s.async = true; s.charset = 'utf-8';
    s.onload = () => ok(); s.onerror = () => bad(new Error('โหลดตัวสร้างไฟล์ไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วลองใหม่'));
    document.head.appendChild(s);
  });
  return loaded[url];
}
function save(blob, name){
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
function clean(name){ return String(name).replace(/[\\/:*?"<>|]+/g, '-').trim(); }

// A4 at 96 dpi is 794 × 1123 px. The preview is copied off-screen at that width, with its
// inner scroll area opened up, so the whole list is captured and not just what fits the window.
async function capture(el){
  // html-to-image draws through the browser itself, so modern CSS (color-mix and the like) comes out as on screen
  await script(CDN.h2i, () => window.htmlToImage);
  if (document.fonts && document.fonts.ready) await document.fonts.ready;
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:0;top:0;width:794px;background:#fff;z-index:-1;pointer-events:none;opacity:0';
  const copy = el.cloneNode(true);
  copy.style.cssText += ';width:794px;max-width:none;max-height:none;height:auto;margin:0;box-shadow:none;border-radius:0;transform:none';
  host.appendChild(copy); document.body.appendChild(host);
  copy.querySelectorAll('*').forEach(n => {
    const cs = getComputedStyle(n);
    if (cs.overflowY !== 'visible' || cs.maxHeight !== 'none'){ n.style.overflow = 'visible'; n.style.maxHeight = 'none'; n.style.height = 'auto'; }
  });
  try {
    return await window.htmlToImage.toCanvas(copy, { pixelRatio: 2, backgroundColor: '#ffffff', width: 794, height: copy.scrollHeight,
      style: { opacity: '1' }, skipFonts: false, cacheBust: false });
  } finally { host.remove(); }
}

async function paper(el, name, fmt){
  if (!el) throw new Error('ไม่พบหน้าตัวอย่าง');
  const canvas = await capture(el);
  if (fmt === 'jpg'){
    const blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', 0.92));
    save(blob, clean(name) + '.jpg');
    return;
  }
  await script(CDN.jspdf, () => window.jspdf);
  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  const W = 210, H = 297, M = 10, w = W - 2 * M, pageH = H - 2 * M;
  const pxPerMm = canvas.width / w, slice = Math.floor(pageH * pxPerMm);
  for (let y = 0, i = 0; y < canvas.height; y += slice, i++){
    const h = Math.min(slice, canvas.height - y);
    const part = document.createElement('canvas'); part.width = canvas.width; part.height = h;
    part.getContext('2d').drawImage(canvas, 0, y, canvas.width, h, 0, 0, canvas.width, h);
    if (i) pdf.addPage();
    pdf.addImage(part.toDataURL('image/jpeg', 0.92), 'JPEG', M, M, w, h / pxPerMm);
  }
  save(pdf.output('blob'), clean(name) + '.pdf');
}

// sheets: [{name, rows:[{col: value, …}], widths?:[…]}]
async function xlsx(sheets, name){
  await script(CDN.xlsx, () => window.XLSX);
  const X = window.XLSX, wb = X.utils.book_new();
  sheets.forEach(sh => {
    const ws = X.utils.json_to_sheet(sh.rows.length ? sh.rows : [{ 'ไม่มีรายการ': '' }]);
    if (sh.widths) ws['!cols'] = sh.widths.map(wch => ({ wch }));
    X.utils.book_append_sheet(wb, ws, clean(sh.name).slice(0, 31));
  });
  const out = X.write(wb, { bookType: 'xlsx', type: 'array' });
  save(new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), clean(name) + '.xlsx');
}

window.__shopExport = { paper, xlsx };
