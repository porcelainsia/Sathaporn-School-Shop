import { DCLogic } from './runtime.js';
import { DATA } from './data.js';

var TODAY = DATA.today;
var THM = ['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];
function thDate(iso){ if(!iso) return ''; var p = iso.split('-').map(Number); return p[2]+' '+THM[p[1]-1]+' '+(p[0]+543); }
function thShort(iso){ var p = iso.split('-').map(Number); return p[2]+' '+THM[p[1]-1]; }
function baht(n){ return '฿'+Math.round(Number(n)||0).toLocaleString('en-US'); }
function addDays(iso,n){ var d = new Date(iso+'T00:00:00Z'); d.setUTCDate(d.getUTCDate()+n); return d.toISOString().slice(0,10); }

function U(id, groups, gender, part, tone, icon, name, size, price, stock){
  return {id:id, shop:'u', groups:groups, gender:gender, part:part, tone:tone, icon:icon, name:name, size:size, price:price, stock:stock};
}
var PRODUCTS = DATA.products;
function S(id, cat, icon, name, price, stock, grp, short, sub, sg, lv){ return {id:id, shop:'s', cat:cat, icon:icon, name:name, size:'', price:price, stock:stock, grp:grp||'', short:short||'', sub:sub||'', sg:sg||'', lv:lv||''}; }
function sFlags(k, p){ return {iPencil:k==='pencil', iPen:k==='pen', iEraser:k==='eraser', iBook:k==='book', iPaper:k==='paper', iRuler:k==='ruler', iGlue:k==='glue', iScissors:k==='scissors', iColor:k==='color', icoM: icoStyle(p ? icoKey(p) : k)}; }
var PMAP = {}; PRODUCTS.forEach(function(p){ PMAP[p.id] = p; });
var ALLP = PRODUCTS;
// A date box reports a 'valid' date while the year is still being typed (2 → year 0002), so ignore
// anything until the year is a real one.
function okYMD(v){ return /^20\d\d-\d\d-\d\d$/.test(String(v||'')); }
function baht2(n){ n = Math.round((Number(n)||0)*100)/100; return '฿'+(Math.round(n) === n ? n.toLocaleString('en-US') : n.toLocaleString('en-US', {minimumFractionDigits:2, maximumFractionDigits:2})); }
// The newest cost per piece for an item: from deliveries that carried a cost, or from store receipts (s.costs).
function brandKey(c){ return c.code || c.desc || c.id; }
function latestCost(s, pid){
  var sk = s.shelf && s.shelf[pid];
  if (sk){ var sb = null, known = false;
    (s.costs||[]).forEach(function(c){ if (c.pid !== pid || brandKey(c) !== sk) return; known = true; if (c.cost && (!sb || c.date >= sb.date)) sb = c; });
    if (sb) return sb.cost; if (known) return null; }
  var best = null;
  (s.receipts||[]).forEach(function(r){ var b = r.batch && s.batches && s.batches[r.batch]; if (b && b.voided) return; if (r.pid === pid && r.cost && (!best || r.date > best.date)) best = {date:r.date, cost:r.cost}; });
  (s.costs||[]).forEach(function(c){ if (c.pid === pid && c.cost && (!best || c.date >= best.date)) best = {date:c.date, cost:c.cost}; });
  return best ? best.cost : null;
}
// Store receipts already recorded: one row per item line, cost = pack price ÷ pieces per pack.
var SEED_COSTS = DATA.costs;
// What the receipt reader returns for a photo, shown in the prototype (the real app reads the file).
var RX_SAMPLE = {store:'Makro', date:'2026-10-22', no:'004912238871', total:508, fileName:'Makro 22-10.jpg', lines:[
  {code:'897874', desc:'ควอนตั้ม ปากกาสเก็ต 116เวฟ สีน้ำเงิน 50+50', qty:2, packPrice:199, per:100},
  {code:'891153', desc:'เอโร่ ไม้บรรทัด PVC ใส ชนิดแข็ง 12 นิ้ว x 36', qty:1, packPrice:76, per:36},
  {code:'8850000112233', desc:'ดั๊บเบิ้ลเอ ปากกาเจล 0.5 สีน้ำเงิน แพ็ค 12', qty:1, packPrice:34, per:12}]};
// Packs moved from the storeroom to the shelf, and which brand each item is sold as now.
var SEED_PULLS = DATA.pulls;
// leftovers of the stationery bought with the student subsidy (เงินอุดหนุน): their own room, never part of the shop stock
var SEED_SUBS = DATA.subs;
var SEED_SHELF = DATA.shelf;
var RX_STORES = ['Makro',"Lotus's",'Big C','OfficeMate','B2S','7-Eleven'];
/* ===== shelf view drawings (flat): baskets and folded stacks that fill with the stock, as SVG strings ===== */
function shelfArt(it){
 const f=Math.max(0,Math.min(1,it.sh/Math.max(1,it.cap)));
 const k=(m)=>it.sh>0?Math.max(1,Math.round(f*m)):0;
 const SV=(inner)=>`<svg width="104" height="88" viewBox="0 0 104 88">${inner}</svg>`;
 const BK=(inner)=>SV(`${inner}<path d="M10 52h84l-6 36H16z" fill="#C9D3D9"/><rect x="10" y="52" width="84" height="7" fill="#B5C1C8"/><rect x="38" y="66" width="28" height="9" rx="3" fill="#fff" opacity=".75"/>`);
 const sticks=(n,draw)=>{let s='';for(let i=0;i<n;i++){const x=20+i*8.4,h=42+((i*29)%12),r=((i*41)%9)-4;s+=`<g transform="rotate(${r} ${x} 60)">${draw(x,60-h,h)}</g>`}return s};
 const grid=(n,w,h,cols,draw)=>{let s='';for(let i=0;i<n;i++){const r=Math.floor(i/cols),c=i%cols,x=52-(cols*(w+3)-3)/2+c*(w+3)+(r%2?4:0),y=52-(r+1)*(h+1)+2;s+=draw(x,y)}return s};
 if(it.art==='pencil') return BK(sticks(k(9),(x,y,h)=>`<rect x="${x-3}" y="${y+6}" width="6" height="${h-6}" fill="#F2C14E"/><path d="M${x-3} ${y+6}l3-6 3 6z" fill="#EBD3B0"/><rect x="${x-3}" y="${y+h-10}" width="6" height="4" fill="#B8C0C6"/>`));
 if(it.art==='pen') return BK(sticks(k(9),(x,y,h)=>`<rect x="${x-3}" y="${y}" width="6" height="${h}" rx="3" fill="#D3DCE3"/><rect x="${x-3}" y="${y}" width="6" height="13" rx="3" fill="${it.c}"/>`));
 if(it.art==='ruler') return BK(sticks(k(8),(x,y,h)=>`<rect x="${x-3.5}" y="${y-6}" width="7" height="${h+6}" fill="#BFE3EE"/><path d="M${x-3.5} ${y}h3M${x-3.5} ${y+8}h3M${x-3.5} ${y+16}h3" stroke="#7FB8CC" stroke-width="1.4"/>`));
 if(it.art==='eraser') return BK(grid(k(12),16,11,4,(x,y)=>`<rect x="${x}" y="${y}" width="16" height="11" rx="2.5" fill="#DCE3E9"/><rect x="${x}" y="${y}" width="7" height="11" rx="2.5" fill="#7DB3E8"/>`));
 if(it.art==='box') return BK(grid(k(12),16,11,4,(x,y)=>`<rect x="${x}" y="${y}" width="16" height="11" rx="2.5" fill="${it.c}"/><rect x="${x}" y="${y+7}" width="16" height="4" rx="2" fill="#000" opacity=".1"/>`));
 if(it.art==='bottle') return BK(grid(k(8),13,19,4,(x,y)=>`<rect x="${x}" y="${y}" width="13" height="19" rx="3" fill="#D3DCE3"/><rect x="${x+3}" y="${y-5}" width="7" height="7" rx="2" fill="#3F7FD0"/>`));
 if(it.art==='woggle') return BK(grid(k(8),18,13,4,(x,y)=>`<ellipse cx="${x+9}" cy="${y+6.5}" rx="7.5" ry="5" fill="none" stroke="${it.c}" stroke-width="4"/>`));
 if(it.art==='pin') return BK(grid(k(12),12,12,5,(x,y)=>`<circle cx="${x+6}" cy="${y+6}" r="6" fill="${it.c}"/><circle cx="${x+6}" cy="${y+6}" r="2" fill="#fff" opacity=".85"/>`));
 if(it.art==='rope') return BK(grid(k(6),24,16,3,(x,y)=>`<ellipse cx="${x+12}" cy="${y+8}" rx="12" ry="8" fill="#EAD8B0"/><ellipse cx="${x+12}" cy="${y+8}" rx="6" ry="4" fill="#C7A86A"/>`));
 if(it.art==='card') return BK(sticks(k(8),(x,y,h)=>`<rect x="${x-4}" y="${y+14}" width="9" height="${h-14}" rx="1.5" fill="#CFE6F0"/>`));
 if(it.art==='book'){let s='';const n=k(10);for(let i=0;i<n;i++){const x=8+i*9,h=62+((i*17)%8);s+=`<rect x="${x}" y="${88-h}" width="8" height="${h}" rx="1.5" fill="${it.c}" opacity="${i%2?1:.85}"/><rect x="${x}" y="${88-h+10}" width="8" height="5" fill="#fff" opacity=".6"/>`}return SV(s)}
 if(it.art==='lanyard'){let s='<rect x="14" y="6" width="76" height="5" rx="2.5" fill="#B5C1C8"/>';for(let i=0;i<k(6);i++){const x=22+i*11;s+=`<rect x="${x}" y="11" width="4" height="56" fill="${['#23785F','#2F5FB8','#C8333B'][i%3]}"/><rect x="${x-3}" y="66" width="10" height="14" rx="2" fill="#DCE3E9"/>`}return SV(s)}
 if(it.art==='scarf'){let s='';for(let i=0;i<k(7);i++){const y=86-i*8;s+=`<path d="M10 ${y}h84l-42-12z" fill="${i%2?it.c:it.c2}"/>`}return SV(s)}
 if(it.art==='hat'){let s='';for(let i=0;i<k(4);i++){const x=i%2?70:34,y=86-Math.floor(i/2)*24;s+=`<ellipse cx="${x}" cy="${y-3}" rx="24" ry="5" fill="${it.c}"/><path d="M${x-14} ${y-5}q14-24 28 0z" fill="${it.c}"/><rect x="${x-14}" y="${y-10}" width="28" height="4" fill="${it.c2}"/>`}return SV(s)}
 return BK(grid(k(12),16,11,4,(x,y)=>`<rect x="${x}" y="${y}" width="16" height="11" rx="2.5" fill="#C9D3DA"/>`));
}
function stack(kind,n){
 // flat folded stacks drawn from the real uniforms: light blue shirts with plaid collars, plaid skirts and shorts,
 // light blue PE polo with a white collar and navy PE pants, kindergarten sold as a pair (top + plaid bottom)
 const BL='#9CC4EC', BL2='#7FA9D8', PE='#8EC5EE', PE2='#6FA9DA', NV='#2B3866', NV2='#1F2A50';
 const PL='url(#pl)';
 const defs=`<defs><pattern id="pl" width="16" height="16" patternUnits="userSpaceOnUse"><rect width="16" height="16" fill="#5A7CC4"/><rect width="16" height="6" fill="#2E4384" opacity=".85"/><rect width="6" height="16" fill="#2E4384" opacity=".55"/><rect y="10" width="16" height="1.2" fill="#E6EDF8" opacity=".6"/><rect x="10" width="1.2" height="16" fill="#E6EDF8" opacity=".6"/></pattern></defs>`;
 const L=Math.min(7,Math.ceil(n/4)), W=80, x=2, H=11; let s='';
 const pair=(y,top,top2,bot)=>`<rect x="${x}" y="${y}" width="${W}" height="${H-1}" rx="2.5" fill="${bot}"/><rect x="${x}" y="${y}" width="${W}" height="5" rx="2.5" fill="${top}"/><rect x="${x}" y="${y+4}" width="${W}" height="1.5" fill="${top2}"/>`;
 const one=(y,c,c2)=>`<rect x="${x}" y="${y}" width="${W}" height="${H-1}" rx="2.5" fill="${c}"/><rect x="${x}" y="${y+H-3}" width="${W}" height="2" fill="${c2}" opacity=".55"/>`;
 for(let i=0;i<L;i++){ const y=86-(i+1)*H;
  if(kind==='girl'||kind==='boy') s+=one(y,BL,BL2);
  else if(kind==='pe') s+=one(y,PE,PE2);
  else if(kind==='skirt'||kind==='pants') s+=one(y,PL,NV2);
  else if(kind==='pepants') s+=one(y,NV,NV2)+`<rect x="${x+W-12}" y="${y}" width="3" height="${H-1}" fill="#fff" opacity=".85"/>`;
  else if(kind==='kgg'||kind==='kgb') s+=pair(y,BL,BL2,PL);
  else if(kind==='kgpe') s+=pair(y,PE,PE2,NV);
  else s+=one(y,BL,BL2);
 }
 if(L){ const y=86-L*H, cx=x+W/2;
  if(kind==='girl') s+=`<path d="M${cx-22} ${y}h44l-22 12z" fill="${PL}"/><path d="M${cx-4} ${y+9}h8l-4 10z" fill="${PL}"/>`;
  else if(kind==='boy'||kind==='kgb') s+=`<path d="M${cx-20} ${y}h12l8 6 8-6h12l-6 6h-28z" fill="${PL}"/>`;
  else if(kind==='kgg') s+=`<path d="M${cx-18} ${y}q9 9 18 0q9 9 18 0z" fill="#E9F1FB"/>`;
  else if(kind==='pe'||kind==='kgpe') s+=`<path d="M${cx-12} ${y}l12 8 12-8" fill="none" stroke="#fff" stroke-width="3" stroke-linejoin="round"/>`;
  else s+=`<rect x="${x}" y="${y}" width="${W}" height="3" rx="1.5" fill="${kind==='pepants'?NV2:'#22336B'}"/>`;
 }
 return `<svg width="84" height="88" viewBox="0 0 84 88">${defs}${s}</svg>`;
}

function svgUri(svg){ svg = svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '); return "background-image:url('data:image/svg+xml,"+encodeURIComponent(svg).replace(/'/g,'%27').replace(/\(/g,'%28').replace(/\)/g,'%29')+"')"; }
// how a stationery item is drawn on the shelf, from its name and icon
function shelfKind(p){
  var n = [p.name, p.grp, p.short].join(' '), ic = p.icon;
  if (/วอกเกิ้ล/.test(n)) return {art:'woggle', c: /หนัง/.test(n) ? '#8A5A35' : '#8D99A6'};
  if (/เข็ม/.test(n)) return {art:'pin', c: /หมวก/.test(n) ? '#B7C0C8' : '#E2B93B'};
  if (/ผ้าพันคอ/.test(n)) return {art:'scarf', c:'#E5B92E', c2: /สำรอง/.test(n) ? '#3D5FA8' : '#2E7D5B'};
  if (/หมวก/.test(n)) return {art:'hat', c: /เนตร/.test(n) ? '#2E4A8C' : '#2F6B4F', c2:'#E5B92E'};
  if (/เชือก/.test(n)) return {art:'rope'};
  if (/กบ/.test(n)) return {art:'box', c:'#E9785B'};
  if (/น้ำยา/.test(n)) return {art:'bottle'};
  if (/ยางลบ/.test(n)) return /ใหญ่/.test(n) ? {art:'box', c:'#F2F4F6'} : {art:'eraser'};
  if (/ไม้บรรทัด/.test(n) || ic === 'ruler') return {art:'ruler'};
  if (/ปากกา/.test(n) || ic === 'pen') return {art:'pen', c: /แดง/.test(n) ? '#C8333B' : (/ดำ/.test(n) ? '#2A2F36' : '#2F5FB8')};
  if (/ดินสอ/.test(n) || ic === 'pencil') return {art:'pencil'};
  if (/ซอง|บัตร/.test(n) && !/สาย/.test(n)) return {art:'card'};
  if (/สาย/.test(n)) return {art:'lanyard'};
  if (/สมุด/.test(n) || ic === 'book' || ic === 'paper') return {art:'book', c: /หนา/.test(n) ? '#E39B4C' : (/การบ้าน/.test(n) ? '#8C7BD1' : (/วาด/.test(n) ? '#5BB08A' : '#6FB3D9')), t: /หนา/.test(n) ? 9 : (/วาด/.test(n) ? 4 : 6)};
  return {art:'box', c:'#C9D3DA'};
}
// how a uniform item is drawn folded on the shelf, from its id
function foldKind(p){
  var id = p.id;
  if (/^shirt_f/.test(id)) return 'girl'; if (/^shirt_m/.test(id)) return 'boy'; if (/^pe_shirt/.test(id)) return 'pe';
  if (/^skirt/.test(id)) return 'skirt'; if (/^pants_m/.test(id)) return 'pants'; if (/^pe_pants/.test(id)) return 'pepants';
  if (/^kg_girl/.test(id)) return 'kgg'; if (/^kg_boy/.test(id)) return 'kgb'; if (/^kg_pe/.test(id)) return 'kgpe';
  return p.part === 'bottom' ? 'pants' : (p.part === 'set' ? 'kgpe' : 'boy');
}

function bn(v){ v = String(v == null ? '' : v); var u = v.charAt(0) === '฿'; return {n: u ? v.slice(1) : v, u: u}; }
function itemLabel(id){ var p = PMAP[id]; if (!p) return String(id); return p.size ? p.name+' #'+p.size : p.name; }

var BASE_NAMES = DATA.names;
var R1 = DATA.rosters[DATA.rosters.length - 1] || {id:"r0", term:"", eff:DATA.today, classes:{}};
var NEW_FILE = {fileName:'รายชื่อนักเรียน ภาคเรียน 2-2569.xlsx', classes:{'10231':'ป.4/1','10232':'ป.4/1','10318':'ป.5/2','10405':'ป.6/1','20112':'อ.2','30017':'ป.4/2'}, names:{'30017':'ด.ช. วรวิช นาคดี'}};

function gx(n){ n = n || ''; return /หญิง/.test(n) ? ' gf' : (/ชาย/.test(n) ? ' gm' : ''); }

var ICO_D = {stroom:['M21 8l-9-5-9 5v8l9 5 9-5z','M3 8l9 5 9-5','M12 13v8'],rclock:['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z','M12 7v5l3.5 2'],people:['M9 4.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7z','M3 20c0-3.500 2.500-5.500 6-5.500s6 2 6 5.500','M15.500 4.800a3.500 3.500 0 0 1 0 6.400','M17.500 14.800c2.300.7 3.500 2.500 3.500 5.200'],upload:['M12 15V4','M8 8l4-4 4 4','M4 15v3.500A1.500 1.500 0 0 0 5.500 20h13a1.500 1.500 0 0 0 1.500-1.500V15'],vault:['M5 4h14a1.5 1.5 0 0 1 1.5 1.5v12A1.5 1.5 0 0 1 19 19H5a1.5 1.5 0 0 1-1.5-1.5v-12A1.5 1.5 0 0 1 5 4z','M6.5 19v2M17.5 19v2','M12 8a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z','M12 6.5V8M12 15v1.5M7 11.5h1.5M15.5 11.5H17'],"notebook":["M10 11H13.5M10 7H17","M13 2H12.5C8.72877 2 6.84314 2 5.67157 3.17158C4.5 4.34315 4.5 6.22877 4.5 10V14C4.5 17.7712 4.5 19.6569 5.67157 20.8284C6.84315 22 8.72876 22 12.5 22H13C16.7712 22 18.6569 22 19.8284 20.8284C21 19.6569 21 17.7712 21 14V10C21 6.22877 21 4.34315 19.8284 3.17157C18.6569 2 16.7712 2 13 2Z","M6 6H3M6 12H3M6 18H3"],"pencil":["M6 22V13.6944C6 12.1287 6 11.3459 6.21454 10.6077C6.42908 9.86948 6.84589 9.21812 7.6795 7.91542L10.3359 3.76419C11.0885 2.58806 11.4648 2 12 2C12.5352 2 12.9115 2.58806 13.6641 3.76419L16.3205 7.91542C17.1541 9.21812 17.5709 9.86948 17.7855 10.6077C18 11.3459 18 12.1287 18 13.6944V22","M7 11C7.63152 11.3231 8.4887 11.9732 9.28009 11.9991C10.2988 12.0324 10.9868 11.1372 12 11.1372C13.0132 11.1372 13.7012 12.0324 14.7199 11.9991C15.5113 11.9732 16.3685 11.3231 17 11","M12 12L12 22","M10 5H14"],"pen":["M3.49977 18.9853V20.5H5.01449C6.24074 20.5 6.85387 20.5 7.40518 20.2716C7.9565 20.0433 8.39004 19.6097 9.25713 18.7426L19.1211 8.87868C20.0037 7.99612 20.4449 7.55483 20.4937 7.01325C20.5018 6.92372 20.5018 6.83364 20.4937 6.74411C20.4449 6.20253 20.0037 5.76124 19.1211 4.87868C18.2385 3.99612 17.7972 3.55483 17.2557 3.50605C17.1661 3.49798 17.0761 3.49798 16.9865 3.50605C16.4449 3.55483 16.0037 3.99612 15.1211 4.87868L5.25713 14.7426C4.39004 15.6097 3.9565 16.0433 3.72813 16.5946C3.49977 17.1459 3.49977 17.759 3.49977 18.9853Z","M13.5 6.5L17.5 10.5"],"eraser":["M8.73792 7.78021L4.84693 11.7574C3.67722 12.953 3.09236 13.5508 3.01263 14.2802C2.99579 14.4343 2.99579 14.5899 3.01263 14.744C3.09236 15.4733 3.67722 16.0711 4.84693 17.2668L4.99601 17.4191C5.62049 18.0575 5.93274 18.3766 6.30638 18.5911C6.5236 18.7157 6.75482 18.8134 6.99505 18.882C7.40827 19 7.85149 19 8.73792 19C9.62436 19 10.0676 19 10.4808 18.882C10.721 18.8134 10.9522 18.7157 11.1695 18.5911C11.5431 18.3766 11.8554 18.0575 12.4798 17.4191L15.3239 14.5121M8.73792 7.78021L12.3199 4.12313C13.7065 2.70754 14.3997 1.99974 15.2627 2C16.1256 2.00026 16.8185 2.70846 18.2042 4.12487L18.9473 4.8845C20.3159 6.28342 21.0002 6.98288 21 7.85008C20.9997 8.71728 20.315 9.41633 18.9456 10.8144L15.3239 14.5121M8.73792 7.78021L15.3239 14.5121","M10 22L21 22"],"ruler":["M17.5 10.5L19.5 12.5M14 14L16 16M10.5 17.5L12.5 19.5","M10.5355 4.67767C11.9002 3.31296 12.5826 2.6306 13.3438 2.3153C14.3587 1.8949 15.4991 1.8949 16.5141 2.3153C17.2753 2.6306 17.9576 3.31296 19.3223 4.67767C20.687 6.04238 21.3694 6.72474 21.6847 7.48594C22.1051 8.50088 22.1051 9.64126 21.6847 10.6562C21.3694 11.4174 20.687 12.0998 19.3223 13.4645L13.4645 19.3223C12.0998 20.687 11.4174 21.3694 10.6562 21.6847C9.64126 22.1051 8.50088 22.1051 7.48594 21.6847C6.72474 21.3694 6.04238 20.687 4.67767 19.3223C3.31296 17.9576 2.6306 17.2753 2.3153 16.5141C1.8949 15.4991 1.8949 14.3587 2.3153 13.3438C2.6306 12.5826 3.31296 11.9002 4.67767 10.5355L10.5355 4.67767Z"],"shorts":["M10.9876 15.1231L10.2566 20.2254C10.0233 21.8538 9.63333 22.1467 8.0011 21.9433L3.79203 21.4186C2.20615 21.221 1.90147 20.854 2.0244 19.2605L2.76037 9.72027C2.81727 8.98263 2.84572 8.61382 2.91847 8.25272C3.10263 7.33855 3.61242 6.53567 3.82223 5.63542C3.94435 5.11145 3.90106 4.55591 3.90106 4.01893C3.90106 2.34611 4.25316 2 5.92579 2H18.0742C19.7468 2 20.0989 2.34611 20.0989 4.01893C20.0989 4.55591 20.0557 5.11145 20.1778 5.63542C20.3876 6.53567 20.8974 7.33855 21.0815 8.25272C21.7973 11.8057 21.6973 15.6526 21.9756 19.2605C22.0985 20.854 21.7938 21.221 20.208 21.4186L15.9989 21.9433C14.3667 22.1467 13.9767 21.8538 13.7434 20.2254L13.0124 15.1231","M9 13.5C9.76053 14.2605 10.1976 15 11.3284 15H12.6716C13.8024 15 14.2395 14.2605 15 13.5","M4 5H20","M3 11C7 11.0068 7 7.00225 7 5","M17 5C17 7.00225 17 11.0068 21 11"],"pepants":["M18.1604 5V4C18.1604 3.05719 18.1604 2.58579 17.8596 2.29289C17.5589 2 17.0749 2 16.1069 2H7.8931C6.92509 2 6.44109 2 6.14037 2.29289C5.83965 2.58579 5.83965 3.05719 5.83965 4V5M18.1604 5L20.8152 19.6524C21.0124 20.7411 21.1111 21.2855 20.8033 21.6427C20.4956 22 19.928 22 18.793 22H17.6235C16.8926 22 16.5272 22 16.2552 21.8044C15.9833 21.6088 15.8758 21.2686 15.6609 20.5882L13.9626 15.2126C13.1598 12.6711 12.7583 11.4004 12 11.4004C11.2417 11.4004 10.8402 12.6711 10.0374 15.2126L8.33912 20.5882C8.12417 21.2686 8.01669 21.6088 7.74476 21.8044C7.47284 22 7.10738 22 6.37647 22H5.20702C4.07196 22 3.50443 22 3.19668 21.6427C2.88893 21.2855 2.98756 20.7411 3.18482 19.6524L5.83965 5M18.1604 5H5.83965","M10 7.77778L12 5L15 10"],"schoolshirt":["M6 9.5v7.2c0 1.8 0 2.7.59 3.27 1.31 1.26 9.27 1.5 10.82 0 .59-.57.59-1.47.59-3.27V9.5","M5.74 12 3.04 9.39C2.35 8.72 2 8.38 2 7.96s.35-.75 1.04-1.43l2-1.94c.35-.33.52-.5.73-.62.2-.12.44-.2.9-.35L9 2.75","M18.26 12l2.7-2.61c.7-.67 1.04-1.01 1.04-1.43s-.35-.75-1.04-1.43l-2-1.94c-.35-.33-.52-.5-.73-.62-.2-.12-.44-.2-.9-.35L15 2.75","M9 2.75l3 3.75-2.15 1.9c-.33.28-.78.17-.93-.22L8 4.5M15 2.75l-3 3.75 2.15 1.9c.33.28.78.17.93-.22L16 4.5","M9 2.75c1 .33 2 .5 3 .5s2-.17 3-.5","M12 6.5v14.6","M13.4 11h.01M13.4 15h.01M13.4 19h.01"],"polo":["M5.99756 12V17.6841C5.99756 19.4952 5.99756 20.4008 6.58285 20.9635C7.24789 21.6028 9.6154 21.9785 11.9925 21.9991C14.3085 22.0192 16.6337 21.7022 17.4021 20.9635C17.9874 20.4008 17.9874 19.4952 17.9874 17.6841V12","M5.72 14.02c-.86-.31-2.49-.58-3.22-1.32-1.01-1.01-.36-2.38.88-4.96.56-1.16 1.62-2.02 2.87-2.36.17-.04.31-.15.41-.3L7.94 3.09","M18.25 14.03c.87-.31 2.52-.6 3.25-1.34 1.01-1.01.39-2.54-1-5.07-.56-1.16-1.57-1.9-2.82-2.24-.17-.05-.31-.15-.41-.3l-1.32-1.98","M7.94 3.09C9.2 2.45 10.5 2.25 12 2.25s2.8.2 4.06.84","M8.6 2.75 7.85 6c-.1.45.22.78.65.62L12 5.5l3.5 1.12c.43.16.75-.17.65-.62L15.4 2.75","M10.75 5.9v3.6c0 .55.45 1 1 1h.5c.55 0 1-.45 1-1V5.9"],"sketchbook":["M6.75 5h10.5c1.705 0 2.75 .38 2.75 2.75v10.75c0 1.705-.38 2.75-2.75 2.75h-10.5c-1.705 0-2.75-.38-2.75-2.75v-10.75c0-1.705 .38-2.75 2.75-2.75Z","M8 2.75v4M12 2.75v4M16 2.75v4","M7.25 17.5l3.25-3.75 2.25 2.5 1.6-1.6 2.4 2.85","M16.25 10.5a1.25 1.25 0 1 1-2.5 0 1.25 1.25 0 0 1 2.5 0Z"],"cardsleeve":["M5 6.25c0-1.65 0-2.47.51-2.98S6.85 2.75 8.5 2.75h7c1.65 0 2.47 0 2.98.52.52.5.52 1.33.52 2.98v12.5c0 1.65 0 2.47-.52 2.98-.5.52-1.33.52-2.98.52h-7c-1.65 0-2.47 0-2.98-.52C5 21.22 5 20.4 5 18.75V6.25Z","M10.5 5.75h3","M9.25 8.75h5.5c0.9299999999999999 0 1.5 .38 1.5 1.5v7.25c0 0.9299999999999999-.38 1.5-1.5 1.5h-5.5c-0.9299999999999999 0-1.5-.38-1.5-1.5v-7.25c0-0.9299999999999999 .38-1.5 1.5-1.5Z","M13.25 12.25a1.25 1.25 0 1 1-2.5 0 1.25 1.25 0 0 1 2.5 0Z","M9.9 16.5c.4-.9 1.15-1.4 2.1-1.4s1.7.5 2.1 1.4"],"lanyard":["M6 2.75v6.5c0 3.2 2.7 5.75 6 5.75s6-2.55 6-5.75v-6.5","M9 2.75v6c0 1.75 1.35 3.25 3 3.25s3-1.5 3-3.25v-6","M11.25 15h1.5c0.62 0 1 .38 1 1v0.5c0 0.62-.38 1-1 1h-1.5c-0.62 0-1-.38-1-1v-0.5c0-0.62 .38-1 1-1Z","M10.75 17.5h2.5v2.25c0 .9-.55 1.5-1.25 1.5s-1.25-.6-1.25-1.5V17.5Z"],"skirt":["M7.35 2.75h9.3c0.992 0 1.6 .38 1.6 1.6v0.7999999999999998c0 0.992-.38 1.6-1.6 1.6h-9.3c-0.992 0-1.6-.38-1.6-1.6v-0.7999999999999998c0-0.992 .38-1.6 1.6-1.6Z","M6 6.75 3.15 17.9c-.33 1.25.06 2.03 1.3 2.4 2.1.62 4.73.95 7.55.95s5.45-.33 7.55-.95c1.24-.37 1.63-1.15 1.3-2.4L18 6.75","M12 6.75v14.5M9 6.75 7.9 20.7M15 6.75l1.1 13.95"],"cap":["M3 15.5c0-5 3.6-9 8-9s7.5 3.6 8 8.25","M3 15.5h16c1.65 0 2.75.5 2.75 1.25S20.65 18 19 18H5.5C4.12 18 3 16.88 3 15.5Z","M11 6.5c-1.5 2.4-2.25 5.4-2.25 9M11 6.5c1.25 2.6 1.75 5.4 1.75 8.25","M11 6.5V5.25"],"scarf":["M2.9 5.9c-.55-.95.13-2.15 1.2-2.15h15.8c1.07 0 1.75 1.2 1.2 2.15l-7.9 14.3c-.53.95-1.87.95-2.4 0Z","M4.1 7.75h15.8","M12 10l2.25 2.25L12 14.5l-2.25-2.25Z"],"wogleather":["M6 5.5c0-.97 2.69-1.75 6-1.75s6 .78 6 1.75v13c0 .97-2.69 1.75-6 1.75s-6-.78-6-1.75v-13Z","M6 5.5c0 .97 2.69 1.75 6 1.75s6-.78 6-1.75","M14.5 13.25a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z","M15.5 7.1v11.9"],"wogscout":["M21.25 12a9.25 9.25 0 1 1-18.5 0 9.25 9.25 0 0 1 18.5 0Z","M18.75 12a6.75 6.75 0 1 1-13.5 0 6.75 6.75 0 0 1 13.5 0Z","M12 7.25c-.9.95-1.35 1.95-1.35 3 0 .95.35 1.8.9 2.45h.9c.55-.65.9-1.5.9-2.45 0-1.05-.45-2.05-1.35-3Z","M11.1 12.7c-1.45 0-2.7-.75-3-1.95M12.9 12.7c1.45 0 2.7-.75 3-1.95","M10 13.85h4M12 13.85v1.9M10.75 17c.35-.6.75-1 1.25-1s.9.4 1.25 1","M12 2.75v2.5M12 18.75v2.5M2.75 12h2.5M18.75 12h2.5"],"woguide":["M12 2.75c2.35 0 4.25 1.9 4.25 4.25 0 .4-.05.8-.16 1.17 2.2-.2 4.16 1.62 4.16 3.83 0 2.2-1.8 4-4 4-.75 0-1.45-.2-2.05-.57L13.5 18.5l1 2.75h-5l1-2.75-.7-3.07c-.6.37-1.3.57-2.05.57-2.2 0-4-1.8-4-4 0-2.21 1.96-4.03 4.16-3.83A4.25 4.25 0 0 1 12 2.75Z","M12 5c-.85.8-1.3 1.65-1.3 2.5 0 .55.2 1.05.55 1.45M12 5c.85.8 1.3 1.65 1.3 2.5 0 .55-.2 1.05-.55 1.45M12 6.75v2.2","M10.6 9.4h2.8L12 15.5Z","M7.25 12h2M16.75 12h-2"],"rope":["M8.5 3.75c0-.55 1.57-1 3.5-1s3.5.45 3.5 1v9.5c0 .55-1.57 1-3.5 1s-3.5-.45-3.5-1v-9.5Z","M8.5 6.5c0 .55 1.57 1 3.5 1s3.5-.45 3.5-1M8.5 9.5c0 .55 1.57 1 3.5 1s3.5-.45 3.5-1","M9.75 14.1c-1.75 2.05-2.75 3.95-2.75 5.35 0 1.15.75 1.8 1.65 1.8 1.05 0 1.85-1.6 2.35-6.9M14.25 14.1c1.75 2.05 2.75 3.95 2.75 5.35 0 1.15-.75 1.8-1.65 1.8-1.05 0-1.85-1.6-2.35-6.9"],"guidepin":["M12 2.75c1.8 0 3.25 1.45 3.25 3.25 0 .3-.04.6-.12.88 1.75-.2 3.37 1.18 3.37 2.97 0 1.65-1.35 3-3 3-.55 0-1.07-.15-1.52-.42L13.25 14.5h-2.5l-.73-2.07c-.45.27-.97.42-1.52.42-1.65 0-3-1.35-3-3 0-1.8 1.62-3.17 3.37-2.97-.08-.28-.12-.58-.12-.88 0-1.8 1.45-3.25 3.25-3.25Z","M12 5.25v6.75M8.5 9.75h2M15.5 9.75h-2","M7.5 15.75h9c.55 0 1 .45 1 1v2.75c0 .55-.45 1-1 1h-9c-.55 0-1-.45-1-1v-2.75c0-.55.45-1 1-1Z","M6.5 17H3.25l1.5 1.88-1.5 1.87H6.5M17.5 17h3.25l-1.5 1.88 1.5 1.87H17.5"],"angelpin":["M10.5 3.1c.93-.53 2.07-.53 3 0l5 2.88c.93.54 1.5 1.53 1.5 2.6v5.84c0 1.07-.57 2.06-1.5 2.6l-5 2.88c-.93.53-2.07.53-3 0l-5-2.88c-.93-.54-1.5-1.53-1.5-2.6V8.58c0-1.07.57-2.06 1.5-2.6Z","M13.25 7.75a1.25 1.25 0 1 1-2.5 0 1.25 1.25 0 0 1 2.5 0Z","M12 9v4.75M9 11.25c1.05-.5 2.05-.75 3-.75s1.95.25 3 .75M10 16.5l2-2.75 2 2.75"],"sharpener":["M4 6.75c0-1.1.75-1.85 1.75-1.85.9 0 1.55.5 2.4.75 1.15.35 2.45.5 3.85.5s2.7-.15 3.85-.5c.85-.25 1.5-.75 2.4-.75 1 0 1.75.75 1.75 1.85v10.5c0 1.1-.75 1.85-1.75 1.85-.9 0-1.55-.5-2.4-.75-1.15-.35-2.45-.5-3.85-.5s-2.7.15-3.85.5c-.85.25-1.5.75-2.4.75-1 0-1.75-.75-1.75-1.85V6.75Z","M8 8.25h8c0.775 0 1.25 .38 1.25 1.25v5c0 0.775-.38 1.25-1.25 1.25h-8c-0.775 0-1.25-.38-1.25-1.25v-5c0-0.775 .38-1.25 1.25-1.25Z","M6.75 12h10.5","M12.85 10.1a0.85 0.85 0 1 1-1.7 0 0.85 0.85 0 0 1 1.7 0Z"],"correction":["M8 7.75V5.1c0-1.3.95-2.35 2.25-2.35h3.5c1.3 0 2.25 1.05 2.25 2.35v2.65","M12 3.75v1.5M10.75 7.75v-.75c0-.55.45-1 1-1h.5c.55 0 1 .45 1 1v.75","M9.25 7.75h5.5c1.085 0 1.75 .38 1.75 1.75v7.5c0 1.085-.38 1.75-1.75 1.75h-5.5c-1.085 0-1.75-.38-1.75-1.75v-7.5c0-1.085 .38-1.75 1.75-1.75Z","M12 10.25h0c1.395 0 2.25 .38 2.25 2.25v1.5c0 1.395-.38 2.25-2.25 2.25h-0c-1.395 0-2.25-.38-2.25-2.25v-1.5c0-1.395 .38-2.25 2.25-2.25Z","M8.5 18.75v.75c0 .97.78 1.75 1.75 1.75h3.5c.97 0 1.75-.78 1.75-1.75v-.75"],"dress":["M9 2.75v3.1c0 .85-.4 1.6-1.05 2.1L6.6 9.05c-.62.5-.92 1.28-.8 2.06l1.2 8.04c.15 1.1.9 2.1 2.25 2.1h5.5c1.35 0 2.1-1 2.25-2.1l1.2-8.04c.12-.78-.18-1.56-.8-2.06l-1.35-1.1C15.4 7.45 15 6.7 15 5.85v-3.1","M9 4.5c.9.55 1.9.85 3 .85s2.1-.3 3-.85","M6.5 12.25h11","M12 7.5h.01M12 9.75h.01"],"kgset":["M9 2.75 6.4 3.85c-.45.2-.8.55-1 1L4.5 6.9l2 1.5 1-.65V12h9V7.75l1 .65 2-1.5-.9-2.05c-.2-.45-.55-.8-1-1L15 2.75c-.65.8-1.7 1.3-3 1.3s-2.35-.5-3-1.3Z","M7.6 14.25h8.8c.4 0 .7.3.75.68l.6 5.45c.05.47-.3.87-.77.87h-2.6c-.33 0-.62-.2-.73-.52L12 17.5l-1.65 3.23c-.11.32-.4.52-.73.52h-2.6c-.47 0-.82-.4-.77-.87l.6-5.45c.05-.38.35-.68.75-.68Z"]};
Object.assign(ICO_D, {"db":["M3 12C3 7.75736 3 5.63604 4.31802 4.31802C5.63604 3 7.75736 3 12 3C16.2426 3 18.364 3 19.682 4.31802C21 5.63604 21 7.75736 21 12C21 16.2426 21 18.364 19.682 19.682C18.364 21 16.2426 21 12 21C7.75736 21 5.63604 21 4.31802 19.682C3 18.364 3 16.2426 3 12Z","M3 12H21","M11 7.5L17 7.5","M7.125 7.5H7M7.25 7.5C7.25 7.63807 7.13807 7.75 7 7.75C6.86193 7.75 6.75 7.63807 6.75 7.5C6.75 7.36193 6.86193 7.25 7 7.25C7.13807 7.25 7.25 7.36193 7.25 7.5Z","M11 16.5L17 16.5","M7.125 16.5H7M7.25 16.5C7.25 16.6381 7.13807 16.75 7 16.75C6.86193 16.75 6.75 16.6381 6.75 16.5C6.75 16.3619 6.86193 16.25 7 16.25C7.13807 16.25 7.25 16.3619 7.25 16.5Z"],"receipt":["M4 18.6458V8.05426C4 5.20025 4 3.77325 4.87868 2.88663C5.75736 2 7.17157 2 10 2H14C16.8284 2 18.2426 2 19.1213 2.88663C20 3.77325 20 5.20025 20 8.05426V18.6458C20 20.1575 20 20.9133 19.538 21.2108C18.7831 21.6971 17.6161 20.6774 17.0291 20.3073C16.5441 20.0014 16.3017 19.8485 16.0325 19.8397C15.7417 19.8301 15.4949 19.9768 14.9709 20.3073L13.06 21.5124C12.5445 21.8374 12.2868 22 12 22C11.7132 22 11.4555 21.8374 10.94 21.5124L9.02913 20.3073C8.54415 20.0014 8.30166 19.8485 8.03253 19.8397C7.74172 19.8301 7.49493 19.9768 6.97087 20.3073C6.38395 20.6774 5.21687 21.6971 4.46195 21.2108C4 20.9133 4 20.1575 4 18.6458Z","M11 11H8","M14 7L8 7"],"box":["M12 22C11.1818 22 10.4002 21.6698 8.83693 21.0095C4.94564 19.3657 3 18.5438 3 17.1613C3 16.7742 3 10.0645 3 7M12 22C12.8182 22 13.5998 21.6698 15.1631 21.0095C19.0544 19.3657 21 18.5438 21 17.1613V7M12 22L12 11.3548","M8.32592 9.69138L5.40472 8.27785C3.80157 7.5021 3 7.11423 3 6.5C3 5.88577 3.80157 5.4979 5.40472 4.72215L8.32592 3.30862C10.1288 2.43621 11.0303 2 12 2C12.9697 2 13.8712 2.4362 15.6741 3.30862L18.5953 4.72215C20.1984 5.4979 21 5.88577 21 6.5C21 7.11423 20.1984 7.5021 18.5953 8.27785L15.6741 9.69138C13.8712 10.5638 12.9697 11 12 11C11.0303 11 10.1288 10.5638 8.32592 9.69138Z","M6 12L8 13","M17 4L7 9"],"dl":["M16.9504 12.1817C17.1981 12.814 16.5076 13.5726 15.1267 15.0899C13.6702 16.6902 12.9201 17.4904 12 17.5C11.0799 17.4904 10.3298 16.6902 8.87331 15.0899C7.49239 13.5726 6.80193 12.814 7.04964 12.1817C7.05868 12.1586 7.06851 12.1359 7.0791 12.1135C7.34928 11.542 8.24477 11.5029 10 11.5002V4.99998C10 4.53501 10 4.30253 10.0511 4.11179C10.1898 3.59414 10.5941 3.1898 11.1118 3.05111C11.3025 3 11.535 3 12 3C12.4649 3 12.6974 3 12.8882 3.05111C13.4058 3.1898 13.8102 3.59414 13.9489 4.11179C14 4.30253 14 4.53501 14 4.99998V11.5002C15.7552 11.5029 16.6507 11.542 16.9209 12.1135C16.9315 12.1359 16.9413 12.1586 16.9504 12.1817Z","M5.00006 21H19.0001"],"people":["M18.5 7C18.5 9.20914 16.7091 11 14.5 11C12.2909 11 10.5 9.20914 10.5 7C10.5 4.79086 12.2909 3 14.5 3C16.7091 3 18.5 4.79086 18.5 7Z","M8 11C6.34315 11 5 9.65685 5 8C5 6.34315 6.34315 5 8 5","M14.5 14C9.8125 14 7 16.5 7 19C7 20.1046 7.83947 21 8.875 21H20.125C21.1605 21 22 20.1046 22 19C22 16.5 19.1875 14 14.5 14Z","M4 19.9992H3.5C2.67157 19.9992 2 19.2317 2 18.2849C2 16.673 3.27307 15.0612 5.5 14.3613"],"merge":["M7 20C8.10457 20 9 19.1046 9 18C9 16.8954 8.10457 16 7 16C5.89543 16 5 16.8954 5 18C5 19.1046 5.89543 20 7 20Z","M7 8C8.10457 8 9 7.10457 9 6C9 4.89543 8.10457 4 7 4C5.89543 4 5 4.89543 5 6C5 7.10457 5.89543 8 7 8Z","M17 14C18.1046 14 19 13.1046 19 12C19 10.8954 18.1046 10 17 10C15.8954 10 15 10.8954 15 12C15 13.1046 15.8954 14 17 14Z","M7.02116 8.2793V15.4073M14.4113 12.0047L10.0193 12.0048C8.92158 12.0048 6.86182 11.1254 7.01818 8.78001"],"file":["M8 7L16 7","M8 11L12 11","M13 21.5V21C13 18.1716 13 16.7574 13.8787 15.8787C14.7574 15 16.1716 15 19 15H19.5M20 13.3431V10C20 6.22876 20 4.34315 18.8284 3.17157C17.6569 2 15.7712 2 12 2C8.22877 2 6.34315 2 5.17157 3.17157C4 4.34314 4 6.22876 4 10L4 14.5442C4 17.7892 4 19.4117 4.88607 20.5107C5.06508 20.7327 5.26731 20.9349 5.48933 21.1139C6.58831 22 8.21082 22 11.4558 22C12.1614 22 12.5141 22 12.8372 21.886C12.9044 21.8623 12.9702 21.835 13.0345 21.8043C13.3436 21.6564 13.593 21.407 14.0919 20.9081L18.8284 16.1716C19.4065 15.5935 19.6955 15.3045 19.8478 14.9369C20 14.5694 20 14.1606 20 13.3431Z"],"alert":["M13.9248 21H10.0752C5.44476 21 3.12955 21 2.27636 19.4939C1.42317 17.9879 2.60736 15.9914 4.97574 11.9985L6.90057 8.75333C9.17559 4.91778 10.3131 3 12 3C13.6869 3 14.8244 4.91777 17.0994 8.75332L19.0243 11.9985C21.3926 15.9914 22.5768 17.9879 21.7236 19.4939C20.8704 21 18.5552 21 13.9248 21Z","M12 9V13","M12.125 16.75H12M12.25 16.75C12.25 16.8881 12.1381 17 12 17C11.8619 17 11.75 16.8881 11.75 16.75C11.75 16.6119 11.8619 16.5 12 16.5C12.1381 16.5 12.25 16.6119 12.25 16.75Z"]});
Object.assign(ICO_D, {"undo":["M12 21C16.9706 21 21 16.9706 21 12C21 7.02944 16.9706 3 12 3C8.66873 3 5.76018 4.80989 4.20404 7.5","M3 3V4.27816C3 6.47004 3 7.56599 3.70725 8.16512C4.4145 8.76425 5.49553 8.58408 7.6576 8.22373L9 8"],"cash":["M14.4998 12.001C14.4998 13.3817 13.3805 14.501 11.9998 14.501C10.6191 14.501 9.49982 13.3817 9.49982 12.001C9.49982 10.6203 10.6191 9.50098 11.9998 9.50098C13.3805 9.50098 14.4998 10.6203 14.4998 12.001Z","M21.1329 5.6773C20.1903 5.38518 18.4794 5.00098 16 5.00098C11.4209 5.00098 10.1967 6.67844 3.87798 5.42458C2.92079 5.23464 2 5.94628 2 6.92214V16.9392C2 17.6275 2.47265 18.232 3.1448 18.3802C10.1096 19.9161 11.2491 18.1104 16 18.1104C17.5107 18.1104 18.7361 18.253 19.6762 18.4305C20.7719 18.6374 22 17.7984 22 16.6833V6.92803C22 6.35987 21.6756 5.84549 21.1329 5.6773Z","M2.00049 14.4971C4.20963 14.4971 6.00049 16.2879 6.00049 18.4971M22 9.46997C20.2655 9.46997 18.5005 7.54062 18.5005 5.50098M5.92901 5.75514C5.70483 7.40605 3.95133 9.00098 2 9.00098M18.102 18.0993C18.2601 16.3112 20.1009 15.001 22 15.001"],"wait":["M6.5 6a4 4 0 1 0 8 0a4 4 0 1 0 -8 0","M10.5 13C10.1446 13.0097 9.81335 13.0226 9.50082 13.0379C5.8 13.2193 2.78417 16.3058 2.5 20.0002","M18.5 18L17 17.5V15.5M21.5 17.5C21.5 19.9853 19.4853 22 17 22C14.5147 22 12.5 19.9853 12.5 17.5C12.5 15.0147 14.5147 13 17 13C19.4853 13 21.5 15.0147 21.5 17.5Z"],"offline":["M8.5 15.9996C9.36651 15.1331 10.4207 14.642 11.5 14.5264","M5.5 12.5C8.67327 9.32673 12.6221 8.67087 16 10.5324","M2 8.5C8.31579 3.16669 15.6842 3.16668 22 8.49989","M21.0002 13.5L15.0002 19.5M21.0002 19.5L15.0002 13.5"],"help":["M2 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0","M9.5 9.5C9.5 8.11929 10.6193 7 12 7C13.3807 7 14.5 8.11929 14.5 9.5C14.5 10.3569 14.0689 11.1131 13.4117 11.5636C12.7283 12.0319 12 12.6716 12 13.5","M12.125 16.75H12M12.25 16.75C12.25 16.8881 12.1381 17 12 17C11.8619 17 11.75 16.8881 11.75 16.75C11.75 16.6119 11.8619 16.5 12 16.5C12.1381 16.5 12.25 16.6119 12.25 16.75Z"],"search":["M17 17L21 21","M19 11C19 6.58172 15.4183 3 11 3C6.58172 3 3 6.58172 3 11C3 15.4183 6.58172 19 11 19C15.4183 19 19 15.4183 19 11Z"],"transfer":["M19 9H6.65856C5.65277 9 5.14987 9 5.02472 8.69134C4.89957 8.38268 5.25517 8.01942 5.96637 7.29289L8.21091 5","M5 15H17.3414C18.3472 15 18.8501 15 18.9753 15.3087C19.1004 15.6173 18.7448 15.9806 18.0336 16.7071L15.7891 19"],"support":["M17 10.8045C17 10.4588 17 10.286 17.052 10.132C17.2032 9.68444 17.6018 9.51076 18.0011 9.32888C18.45 9.12442 18.6744 9.02219 18.8968 9.0042C19.1493 8.98378 19.4022 9.03818 19.618 9.15929C19.9041 9.31984 20.1036 9.62493 20.3079 9.87302C21.2513 11.0188 21.7229 11.5918 21.8955 12.2236C22.0348 12.7334 22.0348 13.2666 21.8955 13.7764C21.6438 14.6979 20.8485 15.4704 20.2598 16.1854C19.9587 16.5511 19.8081 16.734 19.618 16.8407C19.4022 16.9618 19.1493 17.0162 18.8968 16.9958C18.6744 16.9778 18.45 16.8756 18.0011 16.6711C17.6018 16.4892 17.2032 16.3156 17.052 15.868C17 15.714 17 15.5412 17 15.1955V10.8045Z","M7 10.8046C7 10.3694 6.98778 9.97821 6.63591 9.6722C6.50793 9.5609 6.33825 9.48361 5.99891 9.32905C5.55001 9.12458 5.32556 9.02235 5.10316 9.00436C4.43591 8.9504 4.07692 9.40581 3.69213 9.87318C2.74875 11.019 2.27706 11.5919 2.10446 12.2237C1.96518 12.7336 1.96518 13.2668 2.10446 13.7766C2.3562 14.6981 3.15152 15.4705 3.74021 16.1856C4.11129 16.6363 4.46577 17.0475 5.10316 16.996C5.32556 16.978 5.55001 16.8757 5.99891 16.6713C6.33825 16.5167 6.50793 16.4394 6.63591 16.3281C6.98778 16.0221 7 15.631 7 15.1957V10.8046Z","M5 9C5 5.68629 8.13401 3 12 3C15.866 3 19 5.68629 19 9","M19 17V17.8C19 19.5673 17.2091 21 15 21H13"]});
var ICO_OLD = {shirt:'schoolshirt', tee:'polo', pants:'shorts', skirt:'skirt', dress:'dress', set:'kgset', book:'notebook', paper:'sketchbook', glue:'cardsleeve', scissors:'wogscout', color:'cap', pencil:'pencil', pen:'pen', eraser:'eraser', ruler:'ruler', write:'pencil', tools:'wogscout'};
function icoKey(p){ var n = p.name || '';
  if (p.shop === 'u') return p.icon === 'pants' && p.tone === 'pe' ? 'pepants' : (ICO_OLD[p.icon] || 'schoolshirt');
  if (/วาดรูป/.test(n)) return 'sketchbook'; if (/^สมุด/.test(n)) return 'notebook';
  if (/สายห้อย/.test(n)) return 'lanyard'; if (/บัตร/.test(n)) return 'cardsleeve';
  if (/กบเหลา/.test(n)) return 'sharpener'; if (/ดินสอ/.test(n)) return 'pencil'; if (/ปากกา/.test(n)) return 'pen';
  if (/น้ำยาลบ/.test(n)) return 'correction'; if (/ยางลบ/.test(n)) return 'eraser'; if (/บรรทัด/.test(n)) return 'ruler';
  if (/^หมวก/.test(n)) return 'cap'; if (/เข็มติดหมวก/.test(n)) return 'woguide'; if (/เข็มนางฟ้า สำรอง/.test(n)) return 'angelpin'; if (/เข็มนางฟ้า/.test(n)) return 'guidepin';
  if (/ผ้าพันคอ/.test(n)) return 'scarf'; if (/หนัง/.test(n)) return 'wogleather'; if (/วอกเกิ้ลลูกเสือ/.test(n)) return 'wogscout'; if (/วอกเกิ้ล/.test(n)) return 'woguide';
  if (/เชือก/.test(n)) return 'rope'; return ICO_OLD[p.icon] || 'notebook'; }
var ICO_M = {};
ICO_D.monitor = ["M3 6.5c0-1.65 1.35-3 3-3h12c1.65 0 3 1.35 3 3v7c0 1.65-1.35 3-3 3H6c-1.65 0-3-1.35-3-3v-7Z","M12 16.5v4M8 20.5h8"];
ICO_D.phone = ["M6.5 5c0-1.65 1.35-3 3-3h5c1.65 0 3 1.35 3 3v14c0 1.65-1.35 3-3 3h-5c-1.65 0-3-1.35-3-3V5Z","M11 18.5h2"];
function icoStyle(k){ k = ICO_D[k] ? k : (ICO_OLD[k] || 'notebook'); if (ICO_M[k]) return ICO_M[k];
  var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">'+ICO_D[k].map(function(d){ return '<path d="'+d+'"/>'; }).join('')+'</svg>';
  var u = "url('data:image/svg+xml,"+encodeURIComponent(svg)+"')";
  return ICO_M[k] = '-webkit-mask-image:'+u+';mask-image:'+u; }
function iconFlags(k, p){ return {iShirt:k==='shirt', iTee:k==='tee', iPants:k==='pants', iSkirt:k==='skirt', iDress:k==='dress', iSet:k==='set', icoM: icoStyle(p ? icoKey(p) : k)}; }
function mkSale(id,date,time,shop,code,items,transfer,seller,tempName,transferTime){
  return {id:id, date:date, time:time, shop:shop, code:code||'', items:items.map(function(x){ return {pid:x[0], qty:x[1], price:PMAP[x[0]].price}; }), transfer:transfer||0, transferTime:transferTime||'', seller:seller||'ครู ก.', tempName:tempName||''};
}
var SEED_SALES = DATA.sales;
var SEED_RECEIPTS = DATA.receipts;
var SEED_BATCHES = DATA.batches;
var DEMO_PO_DUP = {no:'สถพ สซ 69/1002-01', date:'2026-10-19', file:'สถพ สซ 69-1002-01 ร้านธนากรพาณิชย์.pdf', lines:[
  {k:'x1', doc:'เสื้อนักเรียนหญิง ประถม เบอร์ 34', pid:'shirt_f_34', qty:4, cost:175},
  {k:'x2', doc:'เสื้อนักเรียนชาย ประถม เบอร์ 38', pid:'shirt_m_38', qty:6, cost:170},
  {k:'x3', doc:'กระโปรงนักเรียน เบอร์ 30', pid:'skirt_30', qty:5, cost:190}]};
var DEMO_MEMO_OLD = {no:'สถพ ซ 69/0921', date:'2026-09-12', file:'สถพ ซ 69-0921 ขออนุมัติจัดซื้อเครื่องแบบนักเรียน.pdf', lines:[
  {k:'y1', doc:'เสื้อนักเรียนชาย ประถม เบอร์ 38', pid:'shirt_m_38', qty:20, cost:null},
  {k:'y2', doc:'กระโปรงนักเรียน เบอร์ 28', pid:'skirt_28', qty:10, cost:null}]};
function thD2(iso){ if (!iso) return ''; var p = iso.split('-').map(Number); return p[2]+' '+THM[p[1]-1]+' '+String(p[0]+543).slice(-2); }
function shortNo(no){ return (no||'').replace(/^สถพ\s*(?:สซ|[ซบท])\s*/,'').replace(/^PO\s*/,''); }
function docTags(b, memoTxt){
  var tg = [];
  if (!b){ if (memoTxt) tg.push({label:memoTxt, cls:'dtag'}); tg.push({label:'ไม่มีไฟล์', cls:'dtag amber'}); return tg; }
  if (b.voided) tg.push({label:'ยกเลิกแล้ว', cls:'dtag red'});
  if (b.src === 'manual'){
    tg.push({label:'รับเข้าเอง', cls:'dtag grey'});
    if (b.memoNo) tg.push({label:'บันทึก '+shortNo(b.memoNo), cls:'dtag'});
    if (!b.voided) tg.push({label:'ไม่มีไฟล์', cls:'dtag amber'});
    return tg;
  }
  if (b.memo) tg.push({label:'บันทึก '+shortNo(b.memo.no), cls:'dtag'});
  if (b.po) tg.push({label:'PO '+shortNo(b.po.no), cls:'dtag'});
  else if (!b.voided) tg.push({label:'ยังไม่มี PO', cls:'dtag amber'});
  if (b.log && b.log.length && !b.voided) tg.push({label:'แก้ไขแล้ว', cls:'dtag grey'});
  return tg;
}
function batchTitle(b){ return b.memo ? b.memo.no : (b.po ? b.po.no : (b.memoNo || 'รับเข้าเอง')); }
function findDup(batches, receipts, doc, excl){
  var best = null, set = function(o){ if (!best || best.rank < o.rank) best = o; };
  Object.keys(batches).forEach(function(id){ var b = batches[id]; if (b.voided || id === excl) return;
    [b.memo, b.po].forEach(function(d){ if (!d) return; if (d.file === doc.file) set({reason:'file', id:id, rank:3}); else if (doc.no && d.no === doc.no) set({reason:'number', id:id, rank:2}); });
    var lines = doc.lines || IMP_LINES, rs = receipts.filter(function(r){ return r.batch === id; }), m = 0;
    lines.forEach(function(l){ if (rs.some(function(r){ return r.pid === l.pid && r.qty === Number(l.qty); })) m++; });
    if (m >= 2 && m >= 0.7*Math.min(lines.length, rs.length)) set({reason:'data', id:id, rank:1, m:m, n:lines.length});
  });
  return best;
}
var SEED_DEMAND = DATA.demand;
var PICKUP = 'ห้องธุรการ';   // จุดรับของ ใช้ในข้อความแจ้งนักเรียน
function bahtText(n){
  var D = ['','หนึ่ง','สอง','สาม','สี่','ห้า','หก','เจ็ด','แปด','เก้า'], U = ['','สิบ','ร้อย','พัน','หมื่น','แสน'];
  var rd = function(x, big){ if (x >= 1000000) return rd(Math.floor(x/1000000))+'ล้าน'+rd(x % 1000000, true); var s = String(x), L = s.length, o = '';
    for (var i = 0; i < L; i++){ var g = +s[i], pos = L-i-1; if (!g) continue;
      if (pos === 1 && g === 1) o += 'สิบ'; else if (pos === 1 && g === 2) o += 'ยี่สิบ'; else if (pos === 0 && g === 1 && (L > 1 || big)) o += 'เอ็ด'; else o += D[g]+U[pos]; }
    return o; };
  n = Math.round((Number(n)||0)*100); var b = Math.floor(n/100), st = n % 100;
  return (b ? rd(b) : 'ศูนย์')+'บาท'+(st ? rd(st)+'สตางค์' : 'ถ้วน');
}
var MEMO_RE = /^สถพ\s*[ซบท]\s*(\d{2})\/(\d{1,4})$/;
function asksOf(d){ return d.asks || [{date:d.date, time:d.time, got:d.got||null}]; }
function dayGap(a, b){ return Math.round((Date.parse(b+'T00:00:00Z') - Date.parse(a+'T00:00:00Z'))/86400000); }
function addDemand(list, e){
  var who = (e.code||'') || (e.name||'');
  if (who){
    var ix = -1; list.forEach(function(d, k){ if (ix < 0 && d.pid === e.pid && ((d.code||'') || (d.name||'')) === who && !d.fulfilled && !d.dropped && !d.notified) ix = k; });
    if (ix >= 0){ var out = list.slice(), o = list[ix], h = asksOf(o).concat([{date:e.date, time:e.time, got:e.got||null}]);
      out[ix] = Object.assign({}, o, {got: e.got || o.got, asks:h, asked:h.length, confirmed:e.date}); return out; }
  }
  return [Object.assign({id:'d'+Date.now()+Math.floor(Math.random()*1000)}, e)].concat(list);
}
function nowHM(){ var d = new Date(); return ('0'+d.getHours()).slice(-2)+':'+('0'+d.getMinutes()).slice(-2); }
var IMP_MEMO = {no:'สถพ ซ 69/1007', date:'2026-10-14', file:'สถพ ซ 69-1007 ขออนุมัติจัดซื้อเครื่องแบบนักเรียน.pdf'};
var IMP_PO = {no:'สถพ สซ 69/1007-01', date:'2026-10-13', file:'สถพ สซ 69-1007-01 ร้านธนากรพาณิชย์.pdf'};
var IMP_LINES = [
  {k:'a', doc:'เสื้อนักเรียนหญิง ประถม เบอร์ 40', pid:'shirt_f_40', qty:5, cost:185},
  {k:'b', doc:'เสื้อพละ ประถม ไซส์ M', pid:'pe_shirt_M', qty:6, cost:170},
  {k:'c', doc:'กางเกงพละ ประถม ไซส์ M', pid:'pe_pants_M', qty:6, cost:150},
  {k:'d', doc:'ชุดนักเรียนอนุบาลชาย เบอร์ 3', pid:'kg_boy_3', qty:1, cost:null},
  {k:'e', doc:'ชุดนักเรียนอนุบาลชาย เบอร์ 4', pid:'kg_boy_4', qty:2, cost:null},
  {k:'f', doc:'เสื้อนักเรียนชาย ประถม เบอร์ 52', pid:'shirt_m_52', qty:3, cost:210},
  {k:'g', doc:'กางเกงนักเรียนชาย เบอร์ 46', pid:'pants_m_46', qty:3, cost:null},
  {k:'h', doc:'เสื้อพละ ประถม ไซส์ XXL', pid:'pe_shirt_XXL', qty:3, cost:180},
  {k:'i', doc:'กางเกงพละ ประถม ไซส์ XXL', pid:'pe_pants_XXL', base:'pe_pants_M', size:'XXL', qty:3, cost:160},
  {k:'j', doc:'ผ้าพันคอลูกเสือ (โหลละ 12 ผืน)', pid:'st_scarf_ss', check:true, qty:24, cost:22.75}
];
// devices signed in to the shop (the real app fills these from Firestore, js/data.js)
var DEVICE_ME = DATA.me;
var SAMPLE_DEVICES = DATA.devices;
var BILLW = [11,6,11,12,24,7,40,10,9,9,12,14], ROWW = [11,6,11,12,24,7,24,6,7,7,10,12,8];
function saleTotal(s){ return s.items.reduce(function(a,i){ return a+i.qty*i.price; },0); }
function itemsText(s){ return s.items.map(function(i){ return (i.vn || itemLabel(i.pid))+' ×'+i.qty; }).join(', '); }
// Vault sales are kept on the Vault items; here they are read as sales (one per save) so the history can list them. They never join the shop totals.
function vaultSales(subs){ var by = {}, out = []; (subs||[]).forEach(function(x){ (x.sales||[]).forEach(function(v){ var k = String(v.id||'').slice(0, 9)+'|'+v.date+'|'+(v.at||'')+'|'+(v.by||'')+'|'+(v.pay||'');
  var o = by[k]; if (!o){ o = by[k] = {id:'vault:'+String(v.id||k).slice(0, 9), shop:'v', date:v.date, time:v.at||'', code:'', items:[], transfer:0, transferTime:'', seller:v.by||'', tempName:''}; out.push(o); }
  o.items.push({pid:x.id, vn:x.name, qty:v.n, price:v.price}); if (v.pay === 'transfer') o.transfer += v.n*v.price; }); }); return out; }

export class Component extends DCLogic {
  takeInstead(wanted, got){
    var st = this.state;
    if (!(st.stock[got] > 0)){ this.flash('สต็อกไม่พอ'); return; }
    var key = PMAP[got].shop === 'u' ? 'cartU' : 'cartS', c = Object.assign({}, st[key]); c[got] = (c[got]||0) + 1;
    var upd = {wantPop:null}; upd[key] = c;
    if (PMAP[got].shop === 'u'){ var cw = Object.assign({}, st.cartWant); cw[got] = wanted; upd.cartWant = cw; }
    else upd.demand = addDemand(st.demand, {date:TODAY, time:nowHM(), pid:wanted, got:got, code:(st.wantCode||'').trim(), name:(st.wantName||'').trim()});
    if (PMAP[got].shop === 'u' && (st.wantCode||'').trim() && !(st.codeInput||'').trim()) upd.codeInput = st.wantCode.trim();
    this.setState(upd);
    this.flash('เพิ่ม '+itemLabel(got)+' แทน '+itemLabel(wanted)+' (จดความต้องการไว้แล้ว)');
  }
  quickAdd(pid){
    var st = this.state, p = PMAP[pid];
    if (!(st.stock[pid] > 0)){ this.flash(itemLabel(pid)+' หมด'); return; }
    if (!st.prices[pid]){ this.flash(itemLabel(pid)+' ยังไม่ตั้งราคา'); return; }
    var c = Object.assign({}, st.cartU), next = (c[pid]||0) + 1;
    if (next > st.stock[pid]){ this.flash('สต็อกไม่พอ'); return; }
    c[pid] = next;
    var kg = p.groups.indexOf('kg') >= 0;
    this.setState({page:'sellU', cartU:c, q:'', searchOpen:false, drawerOpen:false, filterOpen:false, uSel:p.name});
    window.scrollTo(0, 0);
    this.flash('เพิ่ม '+itemLabel(pid)+' ลงตะกร้าแล้ว');
  }
  addSaleItem(pid){
    var ed = this.state.saleEdit, items = ed.items.slice(), ix = -1, price = this.state.prices[pid] || PMAP[pid].price;
    items.forEach(function(i, k){ if (i.pid === pid) ix = k; });
    if (ed.swapIx != null){
      var sw = ed.swapIx, old = items[sw];
      if (old.pid === pid){ this.setState({saleEdit: Object.assign({}, ed, {adding:false, addName:'', swapIx:null})}); return; }
      if ((this.state.stock[pid]||0) < old.qty){ this.flash(itemLabel(pid)+' เหลือแค่ '+(this.state.stock[pid]||0)+' ชิ้น ไม่พอเปลี่ยน '+old.qty+' ชิ้น'); return; }
      if (ix >= 0){ items[ix] = Object.assign({}, items[ix], {qty: items[ix].qty + old.qty}); items.splice(sw, 1); }
      else items[sw] = {pid:pid, qty:old.qty, price:price};
      this.setState({saleEdit: Object.assign({}, ed, {items:items, adding:false, addName:'', swapIx:null})});
      this.flash('เปลี่ยน '+itemLabel(old.pid)+' เป็น '+itemLabel(pid)+' แล้ว');
      return;
    }
    if (ix >= 0) items[ix] = Object.assign({}, items[ix], {qty: items[ix].qty + 1});
    else items.push({pid:pid, qty:1, price:price});
    this.setState({saleEdit: Object.assign({}, ed, {items:items, adding:false, addName:''})});
    this.flash('เพิ่ม '+itemLabel(pid)+' แล้ว');
  }
  // In the real app js/readers.js adds window.__shopRead, which opens the file and reads it.
  // The prototype has no reader, so it uses the sample documents.
  // waiting list <-> item window: jump either way; the waiting list highlights that item like the size jump does
  // sales list -> {bills, rows} for Excel (history export, daily report, backup)
  salesBook(list){ var self = this, st = this.state, rows = [], bills = [];
        (list||[]).forEach(function(x){ var tot = saleTotal(x), cl = x.code ? (self.classFor(x.code, x.date) || '') : '', nm = x.code ? (st.names[x.code] || x.tempName || '') : '';
          var base = {'วันที่': x.date, 'เวลา': x.time || '', 'ร้าน': x.shop === 'u' ? 'เครื่องแบบ' : x.shop === 'v' ? 'Vault' : 'เครื่องเขียน', 'รหัสนักเรียน': x.code || '', 'ชื่อ': nm, 'ชั้น': cl};
          bills.push(Object.assign({}, base, {'รายการ': itemsText(x), 'รวม (บาท)': tot, 'เงินสด': x.voided ? 0 : tot - (x.transfer||0), 'โอน': x.voided ? 0 : (x.transfer||0), 'ผู้ขาย': x.seller || '', 'สถานะ': x.voided ? 'ยกเลิก' : (x.backdated ? 'บันทึกย้อนหลัง' : '')}));
          x.items.forEach(function(it){ var p = PMAP[it.pid] || {};
            rows.push(Object.assign({}, base, {'สินค้า': p.name || it.vn || it.pid, 'ขนาด': p.size || '', 'จำนวน': it.qty, 'ราคา': it.price, 'รวม (บาท)': it.qty*it.price, 'ผู้ขาย': x.seller || '', 'สถานะ': x.voided ? 'ยกเลิก' : ''})); }); });
    return {bills:bills, rows:rows}; }
  openItemFromWait(pid){ this.setState({waitOpen:false, waitHi:null, editId:pid}); }
  openWaitFor(pid){ var self = this; this.setState({editId:null, waitOpen:true, waitHi:pid});
    setTimeout(function(){ var e = document.querySelector('.whi'); if (e) e.scrollIntoView({behavior:'smooth', block:'center'}); }, 120);
    clearTimeout(this._wht); this._wht = setTimeout(function(){ self.setState({waitHi:null}); }, 6000); }
  // Files from previews: the real app adds window.__shopExport (js/exporters.js); the prototype just names the file.
  makeFiles(jobs, done){ var self = this, ex = typeof window !== 'undefined' && window.__shopExport;
    if (!ex){ self.flash('ต้นแบบ: ดาวน์โหลด '+jobs.map(function(j){ return j.name+'.'+j.fmt; }).join(' และ ')); if (done) done(); return; }
    self.flash('กำลังสร้างไฟล์…');
    var i = 0, next = function(){ if (i >= jobs.length){ self.flash('ดาวน์โหลดแล้ว '+jobs.length+' ไฟล์'); if (done) done(); return; } var j = jobs[i++];
      Promise.resolve(j.before ? j.before() : null).then(function(){ return new Promise(function(r){ setTimeout(r, 150); }); })
        .then(function(){ return j.fmt === 'xlsx' ? ex.xlsx(j.sheets, j.name) : ex.paper(document.querySelector(j.sel), j.name, j.fmt); })
        .then(next, function(err){ self.flash(err && err.message ? err.message : 'สร้างไฟล์ไม่สำเร็จ'); if (done) done(); }); };
    next(); }
  readDoc(kind, sample){
    var self = this, rd = typeof window !== 'undefined' && window.__shopRead;
    if (!rd){ this.pickDoc(kind, sample); return; }
    var st0 = this.state, used = [];
    Object.keys(st0.batches||{}).forEach(function(id){ var b = st0.batches[id]; if (b.voided) return; [b.memo, b.po].forEach(function(d){ if (d && d.file) used.push({file:d.file, no:d.no||'', date:b.date||''}); }); });
    rd(kind, {products: ALLP, used: used}).then(function(doc){
      if (!doc) return;
      self.setState({impLines:null});
      self.pickDoc(kind, doc);
      var unsure = doc.lines.filter(function(l){ return l.check || !l.pid; }).length;
      self.flash('อ่านได้ '+doc.lines.length+' รายการ'+(unsure ? ' ตรวจชื่อสินค้า '+unsure+' รายการ' : ''));
    }, function(err){ self.flash(err && err.message ? err.message : 'อ่านไฟล์ไม่สำเร็จ'); });
  }
  pickDoc(kind, doc){
    var st = this.state, p = {impLines:null};
    if (kind === 'memo'){ p.memoLoaded = true; p.impMemoDoc = doc; } else { p.poLoaded = true; p.impPoDoc = doc; }
    var d = findDup(st.batches, st.receipts, doc, st.replaceId);
    p.dupAlert = d ? {kind:kind, doc:doc, id:d.id, reason:d.reason, m:d.m, n:d.n} : null;
    this.setState(p);
  }
  constructor(props){
    super(props);
    var stock = {}, prices = {};
    PRODUCTS.forEach(function(p){ stock[p.id] = p.stock; prices[p.id] = p.price; });
    this.state = {
      page:DATA.role === 'owner' ? 'dash' : 'sellU', role:DATA.role, me:DATA.me, auth:DATA.auth, q:'', searchOpen:false, period:'week',
      cartU:{}, cartS:{}, cartV:{}, uFilter:'all', gFilter:'all', codeInput:'', tempName:'', transferInput:'', payMode:'cash', transferTime:'', dockOpen:false, sideMini:false, lFilter:'all', drawerOpen:false, filterOpen:false, pFilter:'all', editId:null, editPrice:'', editQty:'', editMemo:'', editDate:TODAY, imp2Open:false, imp2Step:0, memoLoaded:false, poLoaded:false, rDate:TODAY, impLines:null, impDone:'',
      sales: SEED_SALES.slice(), stock: stock, prices: prices,
      histFilter:'all', stockShop:'u', stockFilter:'all', restockOpen:null, restockQty:'', restockMemo:'',
      receipts: SEED_RECEIPTS.slice(), demand: SEED_DEMAND.slice(), cartWant:{}, cartPick:null, cartPickPos:null, wantPop:null, wantFor:null, wantCode:'', wantName:'', waitOpen:false, waitTab:'list', expOpen:false, expFmt:'pdf', expShop:null, expPrice:true, expCost:true, expZero:true, expDmd:true, expVer:'school', stuPop:null, waitShop:'all', waitQ:'',  memoOpen:false, memoNo:'', memoDate:TODAY, memoQty:{}, memoOff:{}, memoLast:null, askHist:null, wxOpen:false, wxScope:'all', wxSort:'item', wxFmt:'text', stuWait:false, resvAsk:null, resvOk:{}, batches: Object.assign({}, SEED_BATCHES), rcvId:null, rcvDoc:'memo', rcvPid:null, rcvVoidAsk:false, replaceId:null, impMemoDoc:null, impPoDoc:null, dupAlert:null, studentQ:'', classFilter:'all', studentId:null,
      rosters:DATA.rosters.slice(), names: Object.assign({}, BASE_NAMES), lastBackup:DATA.lastBackup, lastBackupAt:DATA.lastBackupAt, dStart:DATA.dStart, dMoves:DATA.dMoves, closes:DATA.closes, merges:DATA.merges, mv:null,
      importStep:0, fileChosen:false, termInput:'2/2569', effDate:TODAY, doneTerm:'', doneEff:'',
      staff:DATA.staff, newStaff:'',
      devices:DATA.devices, myDevice:DATA.deviceId, dvName:null, dvNameVal:'', dvOut:null,
      adjusts:DATA.adjusts, sorder:DATA.sorder, cntDay:null, shelfTab:{}, shelfCap:{}, shFillAsk:false, shAsk:null, pullAll:false, subs:SEED_SUBS.slice(), subId:null, subN:null, subP:null, subQ:'1', subMode:'sell', subPay:'cash', svAll:false, svDel:null, offSale:DATA.offSale, csOpen:false, csVals:{}, csDate:null, csQ:'', npOpen:false, soGrp:null, costs:SEED_COSTS.slice(), pulls:SEED_PULLS.slice(), shelf:Object.assign({}, SEED_SHELF), pullDate:null, brAdd:false, brCode:'', brLabel:'', brCost:'', rxOpen:false, rxDoc:null, rxLines:null, rxMode:'cost', rxDupAck:false, brDel:null,
      transferEmail:'', transferStep:0, toast:''
    };
  }
  componentDidMount(){
    this.motion();
    var selfL = this; window.addEventListener('resize', function(){ selfL.lockCheck(); var bw = (window.innerWidth >= 1800 ? 3 : window.innerWidth >= 1700 ? 2 : window.innerWidth >= 1400 ? 1 : 0); if (bw !== (selfL.state.bigW||0)) selfL.setState({bigW:bw}); });
    window.addEventListener('shopfolder', function(){ selfL.setState({fldTick:Date.now()}); });
    document.addEventListener('focusin', function(e){ var t = e.target; if (t && t.tagName === 'INPUT' && t.type === 'number'){ setTimeout(function(){ try { t.select(); } catch(x){} }, 0); } });
    try { var dh0 = Number(localStorage.getItem('dockH')); if (dh0 >= 96) this.setState({dockH:dh0}); } catch(e){}
    try { var uc0 = JSON.parse(localStorage.getItem('uClosed') || 'null'); if (uc0) this.setState({uClosed:uc0}); } catch(e){}
    try { var tl0 = JSON.parse(localStorage.getItem('tlPrefs') || 'null'); if (tl0) this.setState({tlFold:tl0.fold||{}, tlHi:tl0.hi||{}}); } catch(e){}
    var self = this;
    this._onScroll = function(){
      var tb = document.querySelector('.top'); if (tb){ var th = tb.getBoundingClientRect().height; if (th > 0) document.documentElement.style.setProperty('--toph', Math.round(th)+'px'); }
      var el = document.getElementById('stuband');
      var compact = false;
      if (el){ var r = el.getBoundingClientRect(); var lim = window.innerWidth <= 760 ? 125 : 133; compact = r.bottom < lim; }
      if (compact !== !!self.state.stuCompact) self.setState({stuCompact: compact});
      var sc = (window.scrollY || document.documentElement.scrollTop || 0) > 4;
      if (sc !== document.documentElement.hasAttribute('data-scrolled')){ if (sc) document.documentElement.setAttribute('data-scrolled', ''); else document.documentElement.removeAttribute('data-scrolled'); }
      var st = false;
      [].forEach.call(document.querySelectorAll('.fbar, .pinbar'), function(fb){ var on = false;
        if (sc){ var tp = parseFloat(window.getComputedStyle(fb).top) || 0, y = fb.getBoundingClientRect().top; on = Math.abs(y - tp) < 1.5; }
        if (on) st = true; if (on !== fb.hasAttribute('data-stuck')){ if (on) fb.setAttribute('data-stuck', ''); else fb.removeAttribute('data-stuck'); } });
      if (st !== document.documentElement.hasAttribute('data-fbstuck')){ if (st) document.documentElement.setAttribute('data-fbstuck', ''); else document.documentElement.removeAttribute('data-fbstuck'); }
    };
    this._onPanelScroll = function(e){ var el = e.target; if (!el || !el.classList) return;
      if (el.classList.contains('mbody') || el.classList.contains('exmain')){ var pn = el.closest('.mpanel'); if (pn) self._panelShade(pn); return; }
      if (!(el.classList.contains('mpanel') || el.classList.contains('fpop'))) return;
      var sc = el.scrollTop > 4; if (sc !== el.hasAttribute('data-scrolled')){ if (sc) el.setAttribute('data-scrolled', ''); else el.removeAttribute('data-scrolled'); } };
    this._panelShade = function(pn){ var bd = pn.querySelector(':scope > .mbody'); if (!bd) return; var sc = bd.querySelector('.exmain'); var cs = window.getComputedStyle && sc && window.getComputedStyle(sc).overflowY === 'auto' ? sc : bd;
      var top = cs.scrollTop > 4, more = cs.scrollTop + cs.clientHeight < cs.scrollHeight - 4;
      if (top !== pn.hasAttribute('data-scrolled')){ if (top) pn.setAttribute('data-scrolled', ''); else pn.removeAttribute('data-scrolled'); }
      if (more !== pn.hasAttribute('data-more')){ if (more) pn.setAttribute('data-more', ''); else pn.removeAttribute('data-more'); } };
    document.addEventListener('scroll', this._onPanelScroll, true);
    this.applyTheme();
    window.addEventListener('scroll', this._onScroll, {passive:true});
    window.addEventListener('resize', this._onScroll);
    // swipe down to dismiss bottom sheets (phone)
    var drag = null;
    var scrimOf = function(el){ if (el.classList.contains('dock')) return el.querySelector('.dockt'); var uw = el.closest('.uwrap'); if (uw) return uw.querySelector('.uscrim'); var mb = el.closest('.mback'); if (mb) return mb.querySelector('.mscrim'); var p = el.parentElement; return p ? p.querySelector('.fscrim') : null; };
    var backOf = function(el){ if (el.classList.contains('dock')) return null; if (el.closest('.uwrap')) return el.closest('.uwrap').querySelector('.uscrim'); return el.closest('.mback') ? el.closest('.mback').querySelector('.mscrim') : scrimOf(el); };
    this._onTS = function(e){ if (window.innerWidth > 760 || e.touches.length !== 1) return;
      var el = e.target.closest && e.target.closest('.mpanel, .fpop, .uwrap.open .upane, .dock:has(.dockbody)'); if (!el || e.target.closest('input[type=range], textarea, .mtip')) { drag = null; return; }
      var scE = el.classList.contains('dock') ? (e.target.closest('.dockrows') || el) : ((el.querySelector && el.querySelector(':scope > .mbody')) || el); drag = {el:el, sc:scE, y0:e.touches[0].clientY, t0:Date.now(), top0:scE.scrollTop, dy:0, on:false}; };
    this._onTM = function(e){ if (!drag) return; var dy = e.touches[0].clientY - drag.y0;
      if (!drag.on){ if (dy > 6 && drag.top0 <= 0 && drag.sc.scrollTop <= 0){ drag.on = true; drag.y0 = e.touches[0].clientY; dy = 0; } else if (Math.abs(dy) > 6){ drag = null; return; } else return; }
      if (e.cancelable) e.preventDefault(); drag.dy = Math.max(0, dy);
      drag.el.style.transition = 'none'; drag.el.style.transform = 'translateY(' + drag.dy + 'px)';
      var sc = backOf(drag.el); if (sc) { sc.style.transition = 'none'; sc.style.opacity = String(Math.max(0.2, 1 - drag.dy / (drag.el.offsetHeight || 600))); } };
    this._onTE = function(){ if (!drag) return; var d = drag; drag = null; if (!d.on) return;
      var v = d.dy / Math.max(1, Date.now() - d.t0), sc = backOf(d.el), close = d.dy > 120 || (d.dy > 40 && v > 0.5);
      d.el.style.transition = 'transform .2s ease-out'; if (sc) sc.style.transition = 'opacity .2s ease-out';
      if (close && d.el.classList.contains('dock')){ d.el.style.transform = ''; setTimeout(function(){ d.el.style.transition = ''; }, 220); var tg = scrimOf(d.el); if (tg) tg.click(); }
      else if (close){ d.el.style.transform = 'translateY(100%)'; if (sc) sc.style.opacity = '0';
        setTimeout(function(){ var s2 = scrimOf(d.el); d.el.style.transform = ''; d.el.style.transition = ''; if (sc){ sc.style.opacity = ''; sc.style.transition = ''; } if (s2) s2.click(); }, 200); }
      else { d.el.style.transform = ''; if (sc) sc.style.opacity = ''; setTimeout(function(){ d.el.style.transition = ''; if (sc) sc.style.transition = ''; }, 220); } };
    document.addEventListener('touchstart', this._onTS, {passive:true});
    document.addEventListener('touchmove', this._onTM, {passive:false});
    document.addEventListener('touchend', this._onTE); document.addEventListener('touchcancel', this._onTE);
    this._onKey = function(e){ if (e.key !== 'Escape') return; if (self.state.mgPick){ self.setState({mgPick:null}); return; } var ss = document.querySelectorAll('.mback .mscrim, .fscrim'); if (ss.length) ss[ss.length - 1].click(); };
    document.addEventListener('keydown', this._onKey);
    // swipe right to open / left to close the side menu (phone)
    var sw = null;
    var hScroll = function(n){ for (; n && n !== document.body; n = n.parentElement){ if (n.scrollWidth > n.clientWidth + 2){ var ox = window.getComputedStyle(n).overflowX; if (ox === 'auto' || ox === 'scroll') return true; } } return false; };
    this._onSwS = function(e){ sw = null; if (window.innerWidth > 760 || e.touches.length !== 1) return;
      if (document.querySelector('.mback, .fpop, .trpop')) return;
      var tg = e.target; if (tg.closest && tg.closest('input, textarea, select, [type=range]')) return; if (hScroll(tg)) return;
      var el = document.querySelector('.side'); if (!el) return;
      sw = {el:el, x0:e.touches[0].clientX, y0:e.touches[0].clientY, t0:Date.now(), open:!!self.state.drawerOpen, axis:null, dx:0}; };
    this._onSwM = function(e){ if (!sw) return; var dx = e.touches[0].clientX - sw.x0, dy = e.touches[0].clientY - sw.y0;
      if (!sw.axis){ if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return; sw.axis = Math.abs(dx) > Math.abs(dy) * 1.2 ? 'x' : 'y';
        if (sw.axis === 'x' && ((sw.open && dx > 0) || (!sw.open && dx < 0))) sw.axis = 'y'; if (sw.axis === 'y'){ sw = null; return; } }
      if (e.cancelable) e.preventDefault(); sw.dx = dx;
      var w = sw.el.offsetWidth, x = sw.open ? Math.min(0, Math.max(-w, dx)) : Math.min(0, Math.max(-w, -w + dx));
      sw.el.style.transition = 'none'; sw.el.style.transform = 'translateX(' + x + 'px)'; sw.el.style.boxShadow = '8px 0 32px rgba(32,55,79,' + (0.25 * (1 + x / w)).toFixed(3) + ')'; };
    this._onSwE = function(){ if (!sw) return; var d = sw; sw = null; if (d.axis !== 'x') return;
      var w = d.el.offsetWidth, v = d.dx / Math.max(1, Date.now() - d.t0);
      var open = d.open ? !(-d.dx > w * 0.35 || (d.dx < -30 && v < -0.4)) : (d.dx > w * 0.35 || (d.dx > 30 && v > 0.4));
      d.el.style.transition = 'transform .22s ease';
      d.el.style.transform = open ? 'translateX(0px)' : 'translateX(-100%)';
      setTimeout(function(){ if (open !== !!self.state.drawerOpen) self.setState({drawerOpen: open});
        setTimeout(function(){ d.el.style.transition = ''; d.el.style.transform = ''; d.el.style.boxShadow = ''; }, 240); }, 0); };
    document.addEventListener('touchstart', this._onSwS, {passive:true});
    document.addEventListener('touchmove', this._onSwM, {passive:false});
    document.addEventListener('touchend', this._onSwE); document.addEventListener('touchcancel', this._onSwE);
  }
  componentWillUnmount(){
    if (this._mo) this._mo.disconnect(); if (this._moCl) document.removeEventListener('click', this._moCl, true); document.removeEventListener('change', this._moCh, true); document.removeEventListener('keydown', this._moCh, true); if (this._moSc) document.removeEventListener('scroll', this._moSc, true);
    document.removeEventListener('touchstart', this._onTS); document.removeEventListener('touchmove', this._onTM); document.removeEventListener('touchend', this._onTE); document.removeEventListener('touchcancel', this._onTE); document.removeEventListener('keydown', this._onKey); document.removeEventListener('touchstart', this._onSwS); document.removeEventListener('touchmove', this._onSwM); document.removeEventListener('touchend', this._onSwE); document.removeEventListener('touchcancel', this._onSwE);
    window.removeEventListener('scroll', this._onScroll);
    document.removeEventListener('scroll', this._onPanelScroll, true);
    window.removeEventListener('resize', this._onScroll);
  }
  applyTheme(){ var s = this.state, th = s.page==='sellU' ? 'u' : (s.page==='sellS' ? 's' : (s.page==='stock' ? (s.stockShop||'u') : 'app'));
    if (s.waitOpen && s.waitShop && s.waitShop !== 'all') th = s.waitShop;
    if (s.expOpen){ var es = s.expShop || s.stockShop || 'u'; th = es === 'both' ? 'app' : es; }
    if (document.documentElement.getAttribute('data-theme') !== th) document.documentElement.setAttribute('data-theme', th); }
  // Motion layer: watches what appears, leaves or changes and plays a short transition. Nothing waits for it, and it is off when the device asks for less motion.
  motion(){
    if (typeof MutationObserver === 'undefined' || typeof document === 'undefined' || !document.body || !document.body.animate || !window.matchMedia) return;
    var self = this, calm = window.matchMedia('(prefers-reduced-motion: reduce)'), OUT = 'cubic-bezier(.22,1,.36,1)', BOUNCE = 'cubic-bezier(.34,1.36,.64,1)';
    var phone = function(){ return window.innerWidth <= 760; };
    var play = function(el, kf, ms, ease, delay){ try { return el.animate(kf, {duration:ms, easing:ease||OUT, delay:delay||0, fill: delay ? 'backwards' : 'none'}); } catch(e){ return null; } };
    var fade = function(el, ms){ play(el, [{opacity:0},{opacity:1}], ms||200, 'ease-out'); };
    var K = 1, R = function(el){ var q = el.getBoundingClientRect(); return K === 1 ? q : {left:q.left/K, top:q.top/K, right:q.right/K, bottom:q.bottom/K, width:q.width/K, height:q.height/K}; };
    var MENU = '.mselmenu,.tljpop,.mnu,.fpop,.npop,.cbpop,.bdpop,.trpop,.zpop,.lpop', ENTER = '.mback,.toast,.okt,.hsale,.hcal,.tdc,.tdl,.hdbody,.crow,'+MENU, REUSE = /(^| )(crow|hsale|hcal|tdc|tdl|hdbody)( |$)/;
    var NUM = '.dock b,.tamt,.money b,.dside b,.dbig,.damt,.hcals b,.qk3 b,.tdk b,.shtg .l2,.shtg b,.crow .qty span,.crow .csub';
    var sc = new WeakMap(); this._moSc = function(e){ var t = e.target; if (t && t.nodeType === 1 && t.closest('.mback')) sc.set(t, t.scrollTop); }; document.addEventListener('scroll', this._moSc, true);
    // Switching views: the old one steps back first, then the new one builds up.
    // The app redraws in place, so a copy of the old view is taken at the click and that copy is what leaves.
    var HEAD = '.phead,.pinbar:not(.stuq),.hcard,.shophead', KEEP = '.money,.dside,.dlat', snap = null, shell = null, moving = [];
    var MENUORD = ['dash','sellU','sellS','history','stock','students','import','student','help','settings'];
    var side = function(to, from){ var ks = [].slice.call(to.parentElement.children); return ks.indexOf(to) > ks.indexOf(from) ? 1 : -1; };
    var region = function(c, kind){ return [].filter.call(c.children, function(k){ return kind === 'page' || (!k.matches(HEAD) && !(kind === 'dash' && k.matches(KEEP))); }); };

    // Everything else that opens, closes or moves: where each piece stood is noted at the click. After the redraw, what is gone
    // fades from where it was, what is new fades in, a box that grew or shrank does so smoothly, and the rest slides to its new place.
    var at0 = null, autos = [], old0 = new Map(), SIDE = '.hside,.stks', side0 = null;
    var see = function(q){ return q.width > 0 && q.height > 0 && q.bottom > 0 && q.top < window.innerHeight/K; };
    var take = function(){ var M = new Map(), A = document.body.getElementsByTagName('*'), i, e; at0 = null;
      for (i = 0; i < A.length; i++){ e = A[i]; if (e.namespaceURI !== 'http://www.w3.org/1999/xhtml') continue; if (e.classList.contains('leaving')){ i += e.getElementsByTagName('*').length; continue; } var q = R(e); if (see(q)) M.set(e, q); }
      var sd = document.querySelector(SIDE), sq = sd && M.get(sd); side0 = sq && window.innerWidth >= 1700 ? {el:sd, q:sq, copy:sd.cloneNode(true), top:sd.scrollTop, sale:!!sd.querySelector('.hsale')} : null; at0 = {t:performance.now(), y:window.scrollY, m:M}; };
    // a fading copy sits in its own layer, inside empty stand-ins of its parents so it keeps its look; the page itself is not touched
    var ghost = function(n, q, parent, kf, ms, ease){ var g = n.cloneNode(true), A = n.querySelectorAll('input,select,textarea'), B = g.querySelectorAll('input,select,textarea'), z = 0, inner = null, top = null, x, i;
      for (i = 0; i < A.length; i++) if (B[i] && A[i].type !== 'file') B[i].value = A[i].value;
      [].forEach.call(g.querySelectorAll('[id]'), function(k){ k.removeAttribute('id'); }); g.removeAttribute('id');
      for (x = parent; x && x !== document.body; x = x.parentElement){ var s = x.cloneNode(false); s.removeAttribute('id'); if (old0.has(x)) s.className = old0.get(x); s.style.setProperty('display', 'contents', 'important'); z = Math.max(z, parseInt(getComputedStyle(x).zIndex, 10)||0); if (top) s.appendChild(top); else inner = s; top = s; }
      if (!top) return null; top.classList.add('leaving'); top.inert = true; top.setAttribute('aria-hidden', 'true'); inner.appendChild(g);
      z = Math.max(z, parseInt(getComputedStyle(n).zIndex, 10)||0); g.style.cssText += ';position:absolute!important;inset:auto;left:0;top:0;margin:0;box-sizing:border-box;max-width:none;max-height:none;pointer-events:none;transform:none;transition:none;z-index:'+z+';width:'+q.width+'px;height:'+q.height+'px';
      document.body.appendChild(top); var r = R(g); g.style.left = (q.left-r.left)+'px'; g.style.top = (q.top-r.top)+'px';
      var end = function(){ if (top.parentNode) top.parentNode.removeChild(top); }, an = g.animate(kf, {duration:ms, easing:ease||'ease-out', fill:'forwards'}); an.onfinish = end; setTimeout(end, ms+120); return g; };
    var clear = function(q, el){ var c = getComputedStyle(el); return !el.textContent.trim() && !el.querySelector('svg,img,input,.ico') && c.backgroundColor === 'rgba(0, 0, 0, 0)' && c.backgroundImage === 'none'; };
    var auto = function(recs, dir, only){ var S = at0; if (!S) return; if (performance.now() - S.t > 500){ at0 = null; return; }
      autos.forEach(function(a){ try { a.cancel(); } catch(e){} }); autos = [];
      var go = function(el, kf, ms, ease, delay){ var a = play(el, kf, ms, ease, delay); if (a) autos.push(a); }, adds = [], rems = [], parents = [], same = window.scrollY === S.y;
      recs.forEach(function(m){ var t = m.target; if (m.type !== 'childList' || t === document.body || t.namespaceURI !== 'http://www.w3.org/1999/xhtml' || t.closest('.leaving') || !t.isConnected || (only && !t.closest(only)) || (side0 && side0.done && side0.el.contains(t))) return; var hit = false;
        [].forEach.call(m.addedNodes, function(n){ if (n.nodeType !== 1 || !n.isConnected || S.m.has(n) || n.classList.contains('leaving') || n.namespaceURI !== t.namespaceURI) return; hit = true; adds.push(n); });
        [].forEach.call(m.removedNodes, function(n){ if (n.nodeType !== 1 || n.isConnected || !S.m.has(n)) return; hit = true; if (!n.matches('.mback,.toast,.okt,i')) rems.push([n, t]); });
        if (hit){ var p = t; while (p && getComputedStyle(p).display === 'contents') p = p.parentElement; if (p && parents.indexOf(p) < 0) parents.push(p); } });
      if (adds.length || rems.length) at0 = null;
      adds = adds.filter(function(n){ return !adds.some(function(o){ return o !== n && o.contains(n); }); }); rems = rems.filter(function(x){ return !rems.some(function(o){ return o[0] !== x[0] && o[0].contains(x[0]); }); });
      // boxes grow and shrink, innermost first
      var dockd = [].filter.call(document.querySelectorAll('.dock'), function(k){ var q = S.m.get(k); return q && !k.closest('.leaving') && Math.abs(R(k).height-q.height) > 2; })[0]; var deep = function(e){ var d = 0; while ((e = e.parentElement)) d++; return d; }, lost = new Map();
      parents.slice().forEach(function(p){ var up = p.parentElement, k = 0; while (up && k++ < 3 && !up.matches('.content,.main,.app,.mback,body')){ if (parents.indexOf(up) < 0) parents.push(up); up = up.parentElement; } });
      parents.sort(function(a, b){ return deep(b)-deep(a); }).forEach(function(p){ var q = S.m.get(p); if (!q || (dockd && p !== dockd && dockd.contains(p)) || p.matches('.content,.main,.app,.mback,.split,.smain,body,html,tr,tbody,table')) return; var c = getComputedStyle(p); if (c.display.indexOf('inline') === 0) return; var n = R(p), d = n.height-q.height; if (Math.abs(d) < 3 || Math.abs(n.width-q.width) > 3) return;
        var pad = c.boxSizing === 'border-box' ? 0 : n.height-parseFloat(c.height); if (p.matches('.dock')) [].forEach.call(p.children, function(k){ go(k, [{translate:'0 '+(-d)+'px'},{translate:'0 0'}], 260); }); lost.set(p, -d); go(p, [{height:(q.height-pad)+'px', minHeight:'0px', overflow:'clip'},{height:(n.height-pad)+'px', minHeight:'0px', overflow:'clip'}], 260); });
      // what stayed slides from where it was
      if (dockd) rems = rems.filter(function(x){ return !dockd.contains(x[1]); });
      if (same){ var acc = new Map(), todo = []; S.m.forEach(function(q, e){ if (!e.isConnected || (dockd && dockd.contains(e))) return; var n = R(e), p = e.parentElement, a = null; while (p && !(a = acc.get(p))) p = p.parentElement; a = a || [0,0]; var dx = q.left-n.left-a[0], dy = q.top-n.top-a[1];
          if ((Math.abs(dx) < 2.5 && Math.abs(dy) < 2.5) || !n.width || todo.length > 90 || (Math.abs(n.width-q.width) > 2 && Math.abs(q.right-n.right) < 2.5 && Math.abs(dy) < 2.5) || getComputedStyle(e).display === 'inline'){ acc.set(e, a); return; }
          acc.set(e, [a[0]+dx, a[1]+dy]); todo.push([e, dx, dy]); });
        if (todo.length) at0 = null; todo.forEach(function(x){ go(x[0], [{translate:x[1]+'px '+x[2]+'px'},{translate:'0 0'}], 260); }); }
      adds.slice(0, 40).forEach(function(n){ if (n.matches(ENTER) || n.matches('.shsl.blank,.dockbar') || (dockd && dockd.contains(n) && !n.matches('.dockbody')) || clear(0, n) || (n.getAnimations && n.getAnimations().some(function(a){ return !a.transitionProperty; }))) return; var q = R(n); if (!see(q) || q.width*q.height < 60) return; var flat = getComputedStyle(n).display === 'inline'; go(n, flat || q.height < 28 ? [{opacity:0},{opacity:1}] : [{opacity:0, translate: dir ? (dir*24)+'px 0' : '0 -8px'},{opacity:1, translate:'0 0'}], 220, OUT, rems.length ? 50 : 20); });
      rems.sort(function(a, b){ var p = S.m.get(a[0]), q = S.m.get(b[0]); return q.width*q.height-p.width*p.height; }).slice(0, 14).forEach(function(x){ var n = x[0], q = S.m.get(n); if (q.width*q.height < 60 || !x[1].isConnected) return; if (/^(fscrim|mnx|mscrim2|tljscrim|trcatch)/.test(n.className) && !phone()) return;
        var qq = same ? q : {left:q.left, top:q.top+(S.y-window.scrollY), width:q.width, height:q.height}, p = x[1]; while (p && !lost.has(p) && !p.matches('.content')) p = p.parentElement; var l = p && lost.get(p);
        if (n.matches(MENU)) ghost(n, qq, x[1], [{opacity:1, translate:'0 0'},{opacity:0, translate: phone() ? '0 32px' : '0 -8px'}], 130);
        else if (l > 24 && q.height >= l*.7) ghost(n, qq, x[1], [{opacity:1, clipPath:'inset(0 0 0 0)'},{opacity:0, clipPath:'inset(0 0 '+l+'px 0)'}], 260, OUT);
        else ghost(n, qq, x[1], [{opacity:1, translate:'0 0'},{opacity:0, translate: dir ? (-dir*24)+'px 0' : '0 0'}], 130); }); };
    // the side column: what was open leaves the way it came, and what it covered comes back
    var sideOut = function(){ var d = side0; if (!d || d.done || !d.el.isConnected) return; var now = !!d.el.querySelector('.hsale'); if (now === d.sale) return; d.done = true; var q = d.q, w = document.createElement('div'); w.className = d.el.className; w.style.cssText = 'overflow:hidden'; while (d.copy.firstChild) w.appendChild(d.copy.firstChild);
      var g = ghost(w, q, d.el.parentElement, [{opacity:1, translate:'0 0'},{opacity:0, translate:(d.sale ? 48 : -48)+'px 0'}], 140); if (g) g.scrollTop = d.top; };
    this._moCh = function(e){ if (e.type === 'keydown' ? e.key !== 'Escape' : !e.target.matches('select,input[type=date],input[type=checkbox],input[type=radio]')) return; if (!calm.matches) take(); };
    document.addEventListener('change', this._moCh, true); document.addEventListener('keydown', this._moCh, true);
    this._moCl = function(e){
      snap = null; at0 = null; old0 = new Map(); if (calm.matches || !e.target.closest || e.target.closest('.leaving')) return; var c0 = document.querySelector('.content'), sc0 = c0 && c0.offsetWidth ? c0.getBoundingClientRect().width/c0.offsetWidth : 1; K = Math.abs(sc0-1) < .01 ? 1 : sc0;
      var cartTap = e.target.closest('.st,.sti,.qty,.shit'); if (!(cartTap && phone())) take(); if (calm.matches) return; var n0 = document.querySelector('.nav.on'); snapOn = n0 ? {el:n0, bg:getComputedStyle(n0).backgroundColor} : null;
      var b = e.target.closest && e.target.closest('.nav,.dshop,.dlr,.arw,.rm,.stab,.segb,.uitem'), c = document.querySelector('.content'); if (!c) return;
      if (!b && (cartTap || !e.target.closest('button,a,[role=button]'))) return;
      if (b && b.matches('.uitem') && phone()) return;
      var kind = !b ? 'any' : b.matches('.uitem') ? 'cat' : b.matches('.nav,.dshop,.dlr,.arw') ? 'page' : b.matches('.rm,.stab') ? 'tab' : (b.closest('.mback,.dock,.fpop') || !b.closest('.content')) ? 'form' : b.closest('.stkview') ? 'tab' : b.closest('.dseg') ? 'dash' : 'part'; if (kind === 'dash') return;
      var t = performance.now();
      if (kind === 'form'){ var pn = b.closest('.mpanel,.dock'); if (pn) snap = {kind:kind, t:t, el:pn, h:pn.offsetHeight}; return; }
      var g = c.cloneNode(true), rc = R(c), old = [], part = null, clip = null;
      if (kind === 'part' || kind === 'cat'){ var row = kind === 'cat' ? b.closest('.uidx') : b.closest('.seg'), sec = kind === 'cat' ? row.parentElement : (row.closest('section,.card') || c); while (row.parentElement && row.parentElement !== sec) row = row.parentElement;
        var path = [], x = sec; while (x !== c){ path.unshift([].indexOf.call(x.parentElement.children, x)); x = x.parentElement; } var gs = path.reduce(function(n, i){ return n.children[i]; }, g), at = [].indexOf.call(sec.children, row);
        old = [].slice.call(gs.children, at+1); part = {sec:sec, at:at}; clip = R(sec); }
      else old = region(g, 'page');
      [].forEach.call(g.querySelectorAll('.leaving'), function(q){ q.parentNode.removeChild(q); });
      var dk = c.querySelector('.dock'), gd = g.querySelector('.dock'); if (dk && gd && getComputedStyle(dk).position === 'fixed' && dk.offsetWidth > c.offsetWidth * .6) gd.parentNode.removeChild(gd);
      snap = {kind:kind, t:t, g:g, old:old, part:part, clip:clip, r:rc, y:window.scrollY, heads:[].filter.call(c.children, function(k){ return k.matches('.stkp,.stkview,.shophead,.dock'); }).map(function(k){ var sb = k.querySelector('.stuband'); return {el:k, h:k.offsetHeight, copy:k.cloneNode(true), band: sb && {copy:sb.cloneNode(true), q:R(sb), l:sb.offsetLeft, t:sb.offsetTop, w:sb.offsetWidth, h:sb.offsetHeight}, tops:[].map.call(k.querySelectorAll('.rhead,.dockrows'), function(x){ return {el:x, t:R(x).top}; })}; })}; };
    document.addEventListener('click', this._moCl, true);
    var settle = function(){ moving.forEach(function(a){ try { a.cancel(); } catch(e){} }); moving = []; if (shell && shell.parentNode){ shell.parentNode.style.overflow = ''; shell.parentNode.removeChild(shell); } shell = null; };
    // Tabs and toggles: the page stays. What is in both views travels to its new place, the rest of the old view fades,
    // and the new pieces arrive one after another from the top left.
    var UNIT = '.uitem,.st,.sti,.uph,.shsl:not(.blank),.shgl,.lc,.lnm,.lh,.tlrow,.shcr,.tdc,.tdl,.dgrp > *,.empty';
    // a page from the side menu builds up from larger pieces
    var PIECE = '.ssplit,.secdiv,.kpis,.phead,.hcard,.shophead,.pinbar,.mnrow,.dbx,.uidx,.uph,.st,.sti,.hday,.hcal,.srail,.card,.led,.tdc,.tdl,.dock,.empty';
    var keyOf = function(k){ return k.getAttribute('data-k') || (k.matches('.tdc') ? 'tdc' : k.matches('.tdl') ? 'tdl' : ''); };
    var morph = function(kind, dir, up, soft){ soft = soft || kind === 'page' || kind === 'shop' || kind === 'cat' || self.state.page === 'stock'; // pages, shops and the stock page only fade, already in place
      settle(); var c = document.querySelector('.content'), box = c && c.parentElement; if (!c) return;
      var sn = snap && performance.now() - snap.t < 400 && snap.g ? snap : null; snap = null; dir = dir || 1;
      var fresh = (sn && sn.part ? [].slice.call(sn.part.sec.children, sn.part.at+1) : kind === 'shop' ? [].slice.call(c.querySelectorAll(':scope > .sell')) : region(c, kind)).filter(function(k){ return k.offsetWidth; });
      var H = window.innerHeight, seen = function(q){ return q.width && q.bottom > 0 && q.top < H; }, units = function(list){ var o = []; list.forEach(function(k){ var Q = kind === 'page' ? PIECE : UNIT, u = k.matches(Q) ? [k] : [].filter.call(k.querySelectorAll(Q), function(x){ var pq = x.parentElement.closest(Q); return !pq || !k.contains(pq); }); if (!u.length) u = [k]; u.forEach(function(x){ var q = R(x); if (seen(q)) o.push({el:x, q:q, k:keyOf(x)}); }); }); return o; };
      var mv = function(el, kf, ms, ease, delay){ var a = play(el, kf, ms, ease, delay); if (a) moving.push(a); return a; }, both = false, was = {}, news = units(fresh);
      if (sn){
        var g = sn.g, rb = R(box); if (getComputedStyle(box).position === 'static') box.style.position = 'relative';
        g.className += ' leaving'; g.inert = true; g.setAttribute('aria-hidden', 'true');
        g.style.cssText = 'position:absolute;margin:0;z-index:0;visibility:hidden;pointer-events:none;width:'+sn.r.width+'px;height:'+sn.r.height+'px;left:'+(sn.r.left-rb.left)+'px;top:'+(sn.r.top-rb.top)+'px';
        box.appendChild(g); shell = g; box.style.overflow = 'clip'; var dk = c.querySelector('.dock'); if (dk && getComputedStyle(dk).position === 'fixed' && dk.offsetWidth > sn.r.width * .6){ var over = R(g).bottom - R(dk).top; if (over > 0) g.style.clipPath = 'inset(0 0 '+over+'px 0)'; }
        if (window.scrollY < sn.y) g.style.top = (parseFloat(g.style.top) - (sn.y - window.scrollY))+'px'; if (!sn.part) sn.old = region(g, kind).filter(function(k){ return kind !== 'shop' || k.matches('.sell'); }); var olds = units(sn.old); olds.forEach(function(o){ if (o.k) was[o.k] = o; });
        var to = {}; news.forEach(function(n){ if (n.k) to[n.k] = n; }); both = olds.some(function(o){ return o.k && !/^td/.test(o.k) && to[o.k]; });
        sn.old.forEach(function(k){ k.style.visibility = 'visible'; moving.push(k.animate([{opacity:1},{opacity:0}], {duration: soft ? 110 : both ? 180 : 150, easing:'ease-out', fill:'forwards'})); });
        if (!soft) olds.forEach(function(o){ var n = o.k && to[o.k]; if (n){ var dx = n.q.left+n.q.width/2-o.q.left-o.q.width/2, dy = n.q.top+n.q.height/2-o.q.top-o.q.height/2; if (Math.abs(dx)+Math.abs(dy) < 2) o.el.style.visibility = 'hidden'; else mv(o.el, [{translate:'0 0'},{translate:dx+'px '+dy+'px'}], 420); } });
      }
      // a frame that is the same in both views does not blink
      if (soft){ fresh.forEach(function(k){ mv(k, [{opacity:0},{opacity:1}], 180, 'ease-out', sn ? 50 : 0); }); news = []; }
      var frame = '.card,.shunit,.stkw,.shv'; if (!soft) fresh.forEach(function(k){ if (sn && !k.matches(frame) && !k.querySelector(frame)) mv(k, [{opacity:0},{opacity:1}], 200, 'ease-out', both ? 0 : 60); });
      news.sort(function(a, b){ return (a.q.top-b.q.top) || (a.q.left-b.q.left); }); var i = 0;
      news.forEach(function(n){ var o = n.k && was[n.k];
        if (o){ var dx = o.q.left+o.q.width/2-n.q.left-n.q.width/2, dy = o.q.top+o.q.height/2-n.q.top-n.q.height/2; if (Math.abs(dx)+Math.abs(dy) >= 2) mv(n.el, [{translate:dx+'px '+dy+'px', opacity:0},{opacity:1, offset:.45},{translate:'0 0', opacity:1}], 420, OUT, Math.min(i++ * 5, 120)); }
        else mv(n.el, [{translate: up ? '0 '+(dir*16)+'px' : (dir*20)+'px 0', opacity:0},{translate:'0 0', opacity:1}], 320, OUT, n.el.matches('.phead,.hcard,.shophead,.pinbar') ? (sn ? 100 : 0) : (both || !sn ? 50 : 70) + Math.min(i++ * (kind === 'page' ? 20 : 9), 180)); });
      if (sn) sn.heads.forEach(function(h){ tuck(h, dir); });
      var mine = shell; if (mine) setTimeout(function(){ if (shell === mine){ settle(); box.style.overflow = ''; } }, 760); };
    // what the new view has no use for folds up into the header; what it needs unfolds from there
    var tuck = function(h, hx){
      var el = h.el; if (!el.isConnected || !el.offsetHeight) return;
      if (el.matches('.shophead,.dock')){ // the student block folds away in the stationery shop and unfolds in the uniform shop
        var nb = el.querySelector('.stuband'), H1 = el.offsetHeight; if (!nb === !h.band) return; var head = el.matches('.shophead');
        if (head && Math.abs(H1-h.h) > 2) play(el, [{height:h.h+'px', overflow:'clip'},{height:H1+'px', overflow:'clip'}], 350);
        h.tops.forEach(function(x){ if (!x.el.isConnected) return; var d = x.t - R(x.el).top; if (Math.abs(d) > 2) play(x.el, [{translate:'0 '+d+'px'},{translate:'0 0'}], 350); });
        if (nb) play(nb, [{opacity:0},{opacity:1}], 200, 'ease-out', 60);
        else { var gb = h.band.copy, par = head ? el : (el.querySelector('.dockbody') || el); gb.className += ' leaving'; gb.inert = true; gb.setAttribute('aria-hidden', 'true'); gb.removeAttribute('id'); gb.style.cssText = 'position:absolute;margin:0;pointer-events:none;box-sizing:border-box;left:'+h.band.l+'px;top:'+h.band.t+'px;width:'+h.band.w+'px;height:'+h.band.h+'px'; if (getComputedStyle(par).position === 'static') par.style.position = 'relative'; par.appendChild(gb); var gq = R(gb); gb.style.left = (h.band.l+h.band.q.left-gq.left)+'px'; gb.style.top = (h.band.t+h.band.q.top-gq.top)+'px';
          gb.animate([{opacity:1},{opacity:0}], {duration:140, easing:'ease-out', fill:'forwards'}); setTimeout(function(){ if (gb.parentNode) gb.parentNode.removeChild(gb); }, 280); }
        return; }
      if (el.matches('.stkview')){ var tools = function(p){ return [].filter.call(p.children, function(k){ return !k.matches('.seg,.leaving'); }); }, A = tools(h.copy), B = tools(el); if ((A.length > 0) === (B.length > 0)) return;
        B.forEach(function(k){ play(k, [{translate:'0 -40px', opacity:0},{translate:'0 0', opacity:1}], 350); });
        if (A.length){ var w = h.copy; w.className += ' leaving'; w.inert = true; w.setAttribute('aria-hidden', 'true'); w.style.cssText = 'position:absolute;inset:0;margin:0 !important;visibility:hidden;background:none;box-shadow:none;border-color:transparent;pointer-events:none;z-index:-1'; A.forEach(function(k){ k.style.visibility = 'visible'; }); el.appendChild(w);
          w.animate([{translate:'0 0', opacity:1},{translate:'0 -40px', opacity:0}], {duration:350, easing:OUT, fill:'forwards'}); setTimeout(function(){ if (w.parentNode) w.parentNode.removeChild(w); }, 370); }
        return; }
      var now = el.offsetHeight, was = h.copy, a = was.querySelector('.rmt'), b = el.querySelector('.rmt'), same = a && b && a.textContent === b.textContent;
      if (same && Math.abs(now-h.h) < 2) return;
      was.className += ' leaving'; was.setAttribute('aria-hidden', 'true'); was.inert = true; was.removeAttribute('id'); was.style.cssText = 'position:absolute;inset:0 0 auto 0;margin:0 !important;height:'+h.h+'px;border-color:transparent;background:none;box-shadow:none;pointer-events:none';
      el.style.overflow = 'clip'; el.appendChild(was); var fold = Math.abs(now-h.h) >= 2, W = el.offsetWidth, ms = fold ? 350 : 400;
      if (fold) play(el, [{height:h.h+'px'},{height:now+'px'}], ms);
      var o = was.animate(fold ? [{translate:'0 0', opacity:1},{translate:'0 '+(now-h.h)+'px', opacity:0}] : [{translate:'0 0', opacity:1},{translate:'0 0', opacity:0, offset:.35},{translate:'0 0', opacity:0}], {duration:ms, easing:OUT, fill:'forwards'});
      if (b) play(b, fold ? [{translate:'0 '+(h.h-now)+'px', opacity:0},{translate:'0 0', opacity:1}] : [{opacity:0},{opacity:0, offset:.12},{opacity:1, offset:.6},{opacity:1}], ms, 'linear');
      setTimeout(function(){ if (was.parentNode) was.parentNode.removeChild(was); el.style.overflow = ''; }, ms+20); };
    var chart = function(){ var g = document.querySelector('svg.area'); if (g) play(g, [{clipPath:'inset(0 100% 0 0)'},{clipPath:'inset(0 0 0 0)'}], 500, OUT); };
    // the highlight glides from the old choice to the new one and keeps its size: white pill, tab underline, side menu, category list
    var slide = function(from, to){
      var a = R(from), b = R(to); if (!a.width || !b.width) return;
      if (to.classList.contains('rm')){ try { to.animate([{transform:'translateX('+(a.left-b.left)+'px) scaleX('+(a.width/b.width)+')', transformOrigin:'0 0'},{transform:'none', transformOrigin:'0 0'}], {duration:300, easing:OUT, pseudoElement:'::after'}); } catch(e){} return; }
      var list = to.matches('.nav,.uitem'), box = to.parentElement; while (box && !box.contains(from)) box = box.parentElement; if (!box || (!list && Math.abs(a.top-b.top) > 4)) return;
      var read = function(el){ el.style.transition = 'none'; var c = getComputedStyle(el); return {bg:c.backgroundColor, sh:c.boxShadow, br:c.borderRadius, col:c.color}; }, was = snapOn && snapOn.el === from ? snapOn : null, off = read(from), cs = read(to);
      setTimeout(function(){ to.style.transition = ''; from.style.transition = ''; }, 320);
      if (getComputedStyle(box).position === 'static') box.style.position = 'relative'; box.style.isolation = 'isolate'; var r = R(box);
      var p = document.createElement('i'); p.setAttribute('aria-hidden', 'true');
      p.style.cssText = 'position:absolute;z-index:-1;pointer-events:none;margin:0;padding:0;width:'+b.width+'px;height:'+b.height+'px;left:'+(b.left-r.left-box.clientLeft+box.scrollLeft)+'px;top:'+(b.top-r.top-box.clientTop+box.scrollTop)+'px;border-radius:'+cs.br+';background:'+cs.bg+';box-shadow:'+cs.sh;
      box.appendChild(p);
      play(to, [{backgroundColor:'transparent', boxShadow:'none', color: list ? off.col : cs.col},{backgroundColor:'transparent', boxShadow:'none', color:cs.col, offset:.5},{backgroundColor:'transparent', boxShadow:'none', color:cs.col}], 300, 'linear');
      var an = play(p, [{transform:'translate('+(a.left-b.left)+'px,'+(a.top-b.top)+'px)', width:a.width+'px', height:a.height+'px', backgroundColor:(was && was.bg) || cs.bg},{transform:'none', width:b.width+'px', height:b.height+'px', backgroundColor:cs.bg}], 300), done = function(){ if (p.parentNode) p.parentNode.removeChild(p); };
      if (an) an.onfinish = an.oncancel = done; else done(); setTimeout(done, 400); };
    var snapOn = null;
    var swap = false;
    var enter = function(el, busy){
      if (el.matches('.mback')){ var sm = el.querySelector('.mscrim'), mp = el.querySelector('.mpanel'); if (sm && !swap) fade(sm, 200);
        if (mp) play(mp, [{opacity:0, translate:'0 32px'},{opacity:1, translate:'0 0'}], 250); return; }
      if (el.matches('.toast,.okt')){ play(el, [{opacity:0, translate:'0 16px'},{opacity:1, translate:'0 0'}], 250);
        var ck = el.querySelector('.ck'), pt = ck && ck.querySelector('path,polyline'); if (ck) play(ck, [{scale:'.5'},{scale:'1'}], 300, BOUNCE);
        if (pt && pt.getTotalLength){ var L = Math.ceil(pt.getTotalLength())+1; play(pt, [{strokeDasharray:L, strokeDashoffset:L},{strokeDasharray:L, strokeDashoffset:0}], 300, OUT, 100); } return; }
      if (el.matches(MENU)){ if (el.matches('.fpop') && phone()) play(el, [{opacity:0, translate:'0 32px'},{opacity:1, translate:'0 0'}], 250); else if (el.matches('.cpick')) fade(el, 150); else play(el, [{opacity:0, translate:'0 -10px'},{opacity:1, translate:'0 0'}], 150); return; }
      if (busy) return;
      if (el.matches('.hsale,.hcal,.tdc,.tdl')){ play(el, [{opacity:0, translate:(el.matches('.hsale') ? 48 : -48)+'px 0'},{opacity:1, translate:'0 0'}], 300, OUT, side0 ? 50 : 0); return; }
      if (el.matches('.hdbody')){ var h = el.offsetHeight; if (h) play(el, [{height:'0px', paddingTop:'0px', paddingBottom:'0px', opacity:0, overflow:'clip'},{height:h+'px', opacity:1, overflow:'clip'}], 250); return; }
      if (el.matches('.crow')) play(el, [{opacity:0, backgroundColor:'color-mix(in srgb, var(--a) 14%, transparent)'},{opacity:1, backgroundColor:'transparent'}], 400, 'ease-out'); };
    // popups and messages leave more quickly than they arrive; what fades is a copy, the real one is already gone
    var leave = function(el){
      var g = el.cloneNode(true), A = el.querySelectorAll('*'), B = g.querySelectorAll('*');
      [].forEach.call(A, function(x, i){ if ('value' in x && B[i]) try { B[i].value = x.value; } catch(e){} });
      [].forEach.call(B, function(x){ x.removeAttribute('id'); }); g.removeAttribute('id'); g.setAttribute('aria-hidden', 'true'); g.inert = true; g.className += ' leaving'; g.style.pointerEvents = 'none';
      document.body.appendChild(g); [].forEach.call(A, function(x, i){ if (sc.get(x) && B[i]) B[i].scrollTop = sc.get(x); });
      var mp = g.matches('.mback') && g.querySelector('.mpanel'), end = function(){ if (g.parentNode) g.parentNode.removeChild(g); self.lockCheck(); };
      if (mp) play(mp, [{translate:'0 0'},{translate:'0 16px'}], 150);
      var an = g.animate([{opacity:1},{opacity:0}], {duration:150, easing:'ease-out', fill:'forwards'}); an.onfinish = end; setTimeout(end, 300); };
    var last = this.state.page, lastShop = this.state.stockShop, lastCal = this.state.hCalM, quiet = 0;
    this._mo = new MutationObserver(function(recs){
      var st = self.state, moved = st.page !== last, shop = st.page === 'stock' && st.stockShop !== lastShop, was = last, calWas = lastCal, cal = st.hCalM !== lastCal; last = st.page; lastShop = st.stockShop; lastCal = st.hCalM;
      if (calm.matches || document.hidden) return;
      var add = [], rem = [], on = [], off = [], nums = [], i, j, dir = 0;
      for (i = 0; i < recs.length; i++){ var m = recs[i], t = m.target;
        if (m.type === 'attributes'){ if (!old0.has(t) && t.className.baseVal === undefined) old0.set(t, m.oldValue||''); var had = /(^| )on( |$)/.test(m.oldValue||''), has = t.classList.contains('on'); if (had !== has && t.matches('.segb,.stab,.rm,.nav,.uitem')) (has ? on : off).push(t); var ru = REUSE.exec(t.className.baseVal === undefined ? t.className : ''), rb = REUSE.exec(m.oldValue||''); if (ru && (!rb || rb[2] !== ru[2])) add.push(t); continue; }
        if (m.type === 'characterData'){ var pe = t.parentElement, q = pe && pe.closest(NUM); if (q && nums.indexOf(q) < 0) nums.push(q); continue; }
        if (t.nodeType === 1 && t.closest('.leaving')) continue;
        for (j = 0; j < m.addedNodes.length; j++){ var n = m.addedNodes[j]; if (n.nodeType === 3){ var q2 = t.closest && t.closest(NUM); if (q2 && nums.indexOf(q2) < 0) nums.push(q2); } if (n.nodeType !== 1 || !n.isConnected || n.classList.contains('leaving')) continue;
          if (n.matches(ENTER)) add.push(n); [].push.apply(add, [].slice.call(n.querySelectorAll(ENTER))); }
        for (j = 0; j < m.removedNodes.length; j++){ var o = m.removedNodes[j]; if (o.nodeType === 1 && !o.isConnected && o.matches('.mback,.toast,.okt') && !o.classList.contains('leaving')) rem.push(o); } }
      var now = Date.now(), tab = on.filter(function(e){ return e.classList.contains('rm'); }).length > 0; if (moved || tab || shop || (snap && snap.g && snap.kind !== 'any' && on.length)) quiet = now + 450;
      var twin = function(e){ return off.filter(function(x){ return x.parentElement === e.parentElement || (e.matches('.nav') && x.matches('.nav')) || (e.matches('.uitem') && x.matches('.uitem')); })[0]; };
      on.forEach(function(e){ var g = twin(e); if (g){ slide(g, e); if (e.matches('.rm,.stab')) dir = side(e, g); } });
      var sg = on.filter(function(e){ return e.matches('.segb'); })[0], so = sg && off.filter(function(x){ return x.parentElement === sg.parentElement; })[0], hs = snap && snap.kind;
      if (sg && so && !dir) dir = side(sg, so);
      var big = moved || tab || shop; if (moved){ var pair = {students:0, import:1, student:2};
        if (st.page in pair && was in pair) (st.page === 'student' || was === 'student' ? morph('page', pair[st.page] > pair[was] ? 1 : -1) : morph('tab', pair[st.page] > pair[was] ? 1 : -1));
        else if (/^sell/.test(st.page) && /^sell/.test(was)) morph('shop', st.page === 'sellS' ? 1 : -1);
        else morph('page', MENUORD.indexOf(st.page) > MENUORD.indexOf(was) ? 1 : -1, true); }
      else if (tab || shop) morph('tab', dir || (st.stockShop === 's' ? 1 : -1), false, shop);
      else if (hs === 'cat' && on.some(function(e){ return e.matches('.uitem'); })){ var ci = on.filter(function(e){ return e.matches('.uitem'); })[0], co = twin(ci); morph('cat', co && (co.compareDocumentPosition(ci) & 2) ? -1 : 1, true); big = true; }
      else if (sg && so && (hs === 'tab' || hs === 'part')){ morph(hs, dir); big = true; }
      else if (sg && so && sg.closest('.dseg')){ chart(); [].forEach.call(document.querySelectorAll('.bitem'), function(k, n){ play(k, [{translate:(dir*20)+'px 0', opacity:0},{translate:'0 0', opacity:1}], 320, OUT, Math.min(n*30, 240)); }); }
      else if (cal && st.page === 'history'){ var cg = document.querySelector('.hcalc'); if (cg) play(cg, [{opacity:0, translate:(String(st.hCalM) > String(calWas || '9999') ? 48 : -48)+'px 0'},{opacity:1, translate:'0 0'}], 300); }
      swap = add.some(function(e){ return e.matches('.mback'); }) && rem.some(function(e){ return e.matches('.mback'); });
      add.filter(function(e, k){ return add.indexOf(e) === k; }).forEach(function(e){ enter(e, now < quiet); });
      rem.forEach(function(e){ if (!(swap && e.matches('.mback'))) leave(e); });
      if (!big && !swap){ sideOut(); auto(recs, dir); } else if (moved && /^sell/.test(st.page) && /^sell/.test(was)) auto(recs, 0, '.dock'); else if (big && at0 && recs.some(function(m){ return m.type === 'childList'; })) at0 = null;
      if (now >= quiet) nums.slice(0, 24).forEach(function(e){ if (!e.isConnected) return; play(e, [{opacity:.2, filter:'blur(2px)'},{opacity:1, filter:'blur(0)'}], 200, 'ease-out');
        var sl = e.closest('.shsl'), ar = sl && sl.querySelector('.shart'); if (ar) play(ar, [{translate:'0 -8px'},{translate:'0 0'}], 350, BOUNCE); });
    });
    this._mo.observe(document.body, {childList:true, subtree:true, characterData:true, attributes:true, attributeFilter:['class'], attributeOldValue:true});
  }
  lockCheck(){ if (typeof document === 'undefined') return; var r = document.documentElement, lock = false; if (window.innerWidth <= 760){ document.querySelectorAll('.mback .mpanel, .fpop, .uwrap.open .upane').forEach(function(e){ if (e.offsetHeight > window.innerHeight * 0.5) lock = true; }); } r.classList.toggle('lockbg', lock); }
  componentDidUpdate(){ var self0 = this; setTimeout(function(){ self0.lockCheck(); var dk = document.querySelector && document.querySelector('.dock'); if (dk) document.documentElement.style.setProperty('--dockh', dk.offsetHeight+'px'); }, 0); this.applyTheme(); if (this._onScroll) this._onScroll(); var self = this; if (this._panelShade && typeof document !== 'undefined' && document.querySelectorAll) setTimeout(function(){ document.querySelectorAll('.mpanel').forEach(function(pn){ self._panelShade(pn); }); }, 0); }
  go(page, extra){ if (this.state.role !== 'owner' && ['dash','students','student','import','settings'].indexOf(page) >= 0) page = 'sellU';
    var u = Object.assign({page:page, q:'', searchOpen:false, drawerOpen:false, saleId:null, saleEdit:null, saleVoidAsk:false, stkMenu:null, editId:null, editFull:false}, extra||{}); var k = page==='student' ? 'students' : page;
    if (this._navSets && this._navSets[k]){ u.seen = Object.assign({}, this.state.seen||{}); u.seen[k] = this._navSets[k].slice(); }
    // a new page starts at the top, not at the scroll position of the page you came from
    var moved = page !== this.state.page; this.setState(u, function(){ if (moved && typeof window !== 'undefined') window.scrollTo(0, 0); }); }
  okFlash(text, amt, actLabel, act, sub, cls, undo){ var self = this; clearTimeout(this._ot); var t = {text:text, amt:amt||'', actLabel:actLabel||'', act:act||null, sub:sub||'', cls:cls||'', undo:undo||null, k:Date.now()}; this.setState({toastOk:null}); setTimeout(function(){ self.setState({toastOk:t}); }, 0); this._ot = setTimeout(function(){ self.setState({toastOk:null}); }, undo ? 10000 : 4200); }
  flash(msg){ var self = this; this.setState({toast:msg}); clearTimeout(this._t); this._t = setTimeout(function(){ self.setState({toast:''}); }, 2600); }
  classFor(code, date, rosters){
    var rs = (rosters || this.state.rosters).slice().sort(function(a,b){ return b.eff.localeCompare(a.eff); });
    for (var k=0; k<rs.length; k++){ var r = rs[k]; if (r.eff <= date && r.classes[code]) return r.classes[code]; }
    return null;
  }
  latestRoster(){ return this.state.rosters.slice().sort(function(a,b){ return b.eff.localeCompare(a.eff); })[0]; }
  isUnmatched(sale){ return sale.shop==='u' && sale.code && !this.classFor(sale.code, sale.date); }

  renderVals(){
    function icoFlags(list, names){ return list.map(function(k, i){ if (names[i]) k['i_'+names[i]] = true; return k; }); }
    var self = this, s0 = this.state, s = Object.assign({}, s0, {sales: s0.sales.filter(function(x){ return !x.voided; })});
    var PRODUCTS = ALLP.filter(function(p){ return !p.mergedInto; });
    if (s.sorder && s.sorder.length){ // the owner's own order for stationery items (จัดเรียง)
      var soIx = {}; s.sorder.forEach(function(id, i){ soIx[id] = i; });
      PRODUCTS = PRODUCTS.map(function(p, i){ return [p, p.shop === 's' ? 100000 + (soIx[p.id] != null ? soIx[p.id] : 50000 + i) : i]; })
        .sort(function(a, b){ return a[1] - b[1]; }).map(function(x){ return x[0]; });
    }
    var isOwner = s.role === 'owner';
    var OWNER = ['dash','students','student','import','settings'];
    var locked = false;
    var show = {
      locked: locked,
      dash: s.page==='dash' && !locked,
      sell: s.page==='sellU' || s.page==='sellS',
      history: s.page==='history',
      stock: s.page==='stock',
      students: s.page==='students' && !locked,
      student: s.page==='student' && !locked,
      import: s.page==='import' && !locked,
      settings: s.page==='settings' && !locked,
      help: s.page==='help'
    };

    var unmatchedSales = s.sales.filter(function(x){ return self.isUnmatched(x); });
    var pace = {}, paceFrom = addDays(TODAY, -27);
    s.sales.forEach(function(x){ if (x.date < paceFrom || x.date > TODAY) return; x.items.forEach(function(i){ pace[i.pid] = (pace[i.pid]||0) + i.qty; }); });
    var daysLeft = function(pid){ var st = s.stock[pid]||0, wk = (pace[pid]||0)/4; return wk > 0 ? Math.max(1, Math.round(st/(wk/7))) : Infinity; };
    // paused items (พักขาย): not sold, not counted as low or out, greyed in place on the stock page
    var offS = s.offSale || {};
    // one rule for ใกล้หมด everywhere. Uniform: 6 or fewer (half a dozen is the smallest order).
    // Stationery: a third of a pack or less, counting the shelf and the storeroom together; never below 3, and 6 when the pack size is unknown.
    var packMemo = {}, packOf = function(pid){
      if (packMemo[pid]) return packMemo[pid];
      var br = {}, keys = [], room = 0, per = 0, most = -1, onKey = (s.shelf||{})[pid];
      (s.costs||[]).forEach(function(c){ if (c.pid !== pid) return; var k = brandKey(c); if (!br[k]){ br[k] = {left:0, per:1}; keys.push(k); } br[k].left += Number(c.qty)||0; if (c.cost || br[k].per === 1) br[k].per = Number(c.per)||br[k].per; });
      (s.pulls||[]).forEach(function(u){ if (u.pid === pid && br[u.key]) br[u.key].left -= Number(u.packs)||0; });
      keys.forEach(function(k){ var b = br[k], l = Math.max(0, b.left); room += l * b.per; if (b.per > 1 && l > most){ most = l; per = b.per; } });
      if (onKey && br[onKey] && br[onKey].per > 1) per = br[onKey].per;
      return (packMemo[pid] = {room:room, per:per, third: per ? Math.max(3, Math.floor(per/3)) : 6}); };
    var isLow = function(pid){ var n = s.stock[pid]||0, p = PMAP[pid]; if (offS[pid] || !(s.prices[pid] > 0) || !p) return false;
      if (p.shop === 'u') return n > 0 && n <= 6; var k = packOf(pid), t = n + k.room; return t > 0 && t <= k.third; };
    var lowCount = PRODUCTS.filter(function(p){ return isLow(p.id); }).length;
    var zeroCount = PRODUCTS.filter(function(p){ return !s.prices[p.id]; }).length;

    // ---------- nav ----------
    // a menu dot means "new since you last opened this page"
    var navSets = {stock: PRODUCTS.filter(function(p){ return isLow(p.id) || !s.prices[p.id]; }).map(function(p){ return p.id; }),
      students: unmatchedSales.map(function(x){ return x.code; }).filter(function(c, i, a){ return a.indexOf(c) === i; })};
    self._navSets = navSets;
    var newIn = function(k){ var cur = s.page==='student' ? 'students' : s.page; if (cur === k) return 0; var seen = (s.seen||{})[k] || [];
      return navSets[k].filter(function(x){ return seen.indexOf(x) < 0; }).length; };
    var NAV = [
      {title:'ภาพรวม', items:[['dash','แดชบอร์ด',true,0,'dash']]},
      {title:'ขายหน้าร้าน', items:[['sellU','ขายเครื่องแบบ',false,0,'shirt'],['sellS','ขายเครื่องเขียน',false,0,'pencil']]},
      {title:'ข้อมูล', items:[['history','ประวัติการขาย',false,0,'receipt'],['stock','สต็อกสินค้า',false,newIn('stock'),'box'],['students','รายชื่อนักเรียน',true,newIn('students'),'people']]},
      {title:'ระบบ', items:[['help','วิธีใช้',false,0,'help'],['settings','ผู้ใช้และการส่งต่อ',true,(isOwner && s.lastBackup && dayGap(s.lastBackup, TODAY) > 30) ? 1 : 0,'users']]}
    ];
    var active = s.page==='student' || s.page==='import' ? 'students' : s.page;
    var stuTabs = [['students','รายชื่อ','people'],['import','นำเข้ารายชื่อ','upload']].map(function(t){ var on = s.page === t[0]; return {label:t[1], cls:'rm'+(on ? ' on' : ''), sel: on ? 'true' : 'false', dot:'rmd', icoM:icoStyle(t[2]), pick:function(){ if (!on) self.go(t[0]); }}; });
    var stkm = {docOn: s.stkMenu === 'doc', innOn: s.stkMenu === 'in', docX: s.stkMenu === 'doc' ? 'true' : 'false', innX: s.stkMenu === 'in' ? 'true' : 'false', close:function(){ self.setState({stkMenu:null}); },
      doc:function(){ self.setState({stkMenu: self.state.stkMenu === 'doc' ? null : 'doc'}); }, inn:function(){ self.setState({stkMenu: self.state.stkMenu === 'in' ? null : 'in'}); }};
    var navGroups = NAV.map(function(g){
      var items = g.items.filter(function(it){ return !it[2] || isOwner; }).map(function(it){
        var k = it[4];
        return {label:it[1], cls:'nav'+(active===it[0]?' on':''), go:function(){ self.go(it[0]); }, badge:it[3], hasBadge: it[3]>0, dotCls:'ndot'+(it[0]==='settings' ? ' red' : ''), dotLabel: it[0]==='settings' ? 'ถึงเวลาสำรองข้อมูล' : 'มีเรื่องต้องดู',
          nDash:k==='dash', nShirt:k==='shirt', nPencil:k==='pencil', nReceipt:k==='receipt', nBox:k==='box', nPeople:k==='people', nUpload:k==='upload', nUsers:k==='users', nHelp:k==='help', helpM: icoStyle('help')};
      });
      return {title:g.title, items:items};
    }).filter(function(g){ return g.items.length; });

    var roleChips = [['owner','เจ้าของ'],['staff','ครูผู้ช่วย']].map(function(r){
      return {label:r[1], cls:'segb'+(s.role===r[0]?' on':''), pick:function(){ var u = {role:r[0]}; if (r[0]!=='owner' && OWNER.indexOf(self.state.page) >= 0) u.page = 'sellU'; self.setState(u); self.flash(r[0]==='owner'?'ดูในฐานะเจ้าของ':'ดูในฐานะครูผู้ช่วย: เห็นหน้าขาย ประวัติ และสต็อก'); }};
    });
    var user = {name:DATA.myName, role: isOwner ? 'เจ้าของระบบ' : 'ครูผู้ช่วย', initial:(DATA.myName || '?').charAt(0).toUpperCase()};

    // ---------- search ----------
    var q = (s.q||'').trim().toLowerCase();
    var sections = [];
    // size lookup: type a size, see it plus the nearest sizes that are in stock
    var SZORD = ['1','2','3','4','5','S','M','L','XL','XXL','XXXL'];
    var szKey = function(z){ var n = parseFloat(z); return isNaN(n) ? 1000+SZORD.indexOf(String(z).toUpperCase()) : (SZORD.indexOf(String(z)) >= 0 && n <= 5 ? n : 100+n); };
    var sizeHits = [];
    var QALIAS = [
      [['g','girl','girls','หญิง','ญ','ผู้หญิง'], function(p){ return p.gender === 'girl' || p.gender === 'both'; }],
      [['b','boy','boys','ชาย','ช','ผู้ชาย'], function(p){ return p.gender === 'boy' || p.gender === 'both'; }],
      [['skirt','skirts','กระโปรง'], function(p){ return p.icon === 'skirt'; }],
      [['shirt','shirts','top','tops','เสื้อ','บน','ท่อนบน'], function(p){ return p.part === 'top'; }],
      [['pants','shorts','short','trousers','กางเกง'], function(p){ return p.icon === 'pants'; }],
      [['bottom','bottoms','ล่าง','ท่อนล่าง'], function(p){ return p.part === 'bottom'; }],
      [['pe','sport','sports','พละ','พล'], function(p){ return p.groups.indexOf('pe') >= 0; }],
      [['student','uniform','นักเรียน','นร'], function(p){ return p.groups.indexOf('student') >= 0 && p.groups.indexOf('kg') < 0; }],
      [['k','kg','kindergarten','อ','อนุบาล'], function(p){ return p.groups.indexOf('kg') >= 0; }],
      [['p','primary','ป','ประถม'], function(p){ return p.groups.indexOf('kg') < 0; }],
      [['set','dress','ชุด','เต็มตัว'], function(p){ return p.part === 'set'; }]
    ];
    var ALLSZ = {}; PRODUCTS.forEach(function(p){ if (p.shop === 'u' && p.size) ALLSZ[String(p.size).toLowerCase()] = 1; });
    var qParts = q.replace(/([^\d\s])(\d)/g, '$1 $2').split(/\s+/).filter(Boolean), qSize = '', qTests = [];
    for (var qi = qParts.length-1; qi >= 0; qi--) if (!qSize && ALLSZ[qParts[qi]]){ qSize = qParts[qi]; qParts.splice(qi,1); }
    qParts.forEach(function(tok){
      var hit = QALIAS.filter(function(a){ return a[0].indexOf(tok) >= 0; })[0];
      qTests.push(hit ? hit[1] : function(p){ return p.name.toLowerCase().indexOf(tok) >= 0; });
    });
    if (qSize){
      var byName = {}, order = [];
      PRODUCTS.forEach(function(p){ if (p.shop !== 'u' || !p.size) return; if (!byName[p.name]){ byName[p.name] = []; order.push(p.name); } byName[p.name].push(p); });
      order.forEach(function(nm){
        if (!qTests.every(function(f){ return f(byName[nm][0]); })) return;
        var list = byName[nm].slice().sort(function(a,b){ return szKey(a.size) - szKey(b.size); });
        var ix = -1; list.forEach(function(p, k){ if (String(p.size).toLowerCase() === qSize) ix = k; });
        if (ix < 0) return;
        var hit = list[ix], below = [], above = [];
        for (var k = ix-1; k >= 0 && below.length < 2; k--) if (s.stock[list[k].id] > 0) below.unshift(list[k]);
        for (var k2 = ix+1; k2 < list.length && above.length < 2; k2++) if (s.stock[list[k2].id] > 0) above.push(list[k2]);
        var tile = function(p, exact){
          var st0 = s.stock[p.id]||0, pr = s.prices[p.id], low = isLow(p.id);
          return {size: p.size, stock: st0 > 0 ? 'เหลือ '+st0 : 'หมด', price: pr ? baht(pr) : 'ไม่มีราคา',
            cls: 'sztile t-'+p.tone+(exact ? ' exact' : ' near')+(st0 > 0 ? '' : ' out')+(low ? ' low' : '')+(pr ? '' : ' noprice'),
            add: function(){ self.quickAdd(p.id); }, rm: rmOne(p.id)};
        };
        var blank = {size:'', stock:'', price:'', cls:'sztile blank', add:function(){}};
        var hst = s.stock[hit.id]||0;
        sizeHits.push(Object.assign({name:nm, giCls:'gico gi-'+hit.tone+gx(nm),
          note: hst > 0 ? 'ไซส์ '+hit.size+' เหลือ '+hst : 'ไซส์ '+hit.size+' หมด'+(below.length || above.length ? ': ดูไซส์ใกล้เคียง' : ''),
          noteCls: 'szn-note '+(hst > 5 ? 'ok' : (hst > 0 ? 'low' : 'out')),
          tiles: [0,1].map(function(k){ var p = below[k - (2 - below.length)]; return p ? tile(p,false) : blank; }).concat([tile(hit,true)]).concat([0,1].map(function(k){ return above[k] ? tile(above[k],false) : blank; }))}, iconFlags(hit.icon, hit), sFlags(hit.icon, hit)));
      });
    }
    if (q){
      var prodRows = PRODUCTS.filter(function(p){ return itemLabel(p.id).toLowerCase().indexOf(q) >= 0; }).slice(0,4).map(function(p){
        return {main:itemLabel(p.id), sub:(p.shop==='u'?'เครื่องแบบ':'เครื่องเขียน')+'\u2003คงเหลือ '+s.stock[p.id]+'\u2003'+(s.prices[p.id]?baht(s.prices[p.id]):'ยังไม่ตั้งราคา'), go:function(){ self.go('stock',{stockShop:p.shop, stockFilter:'all'}); }};
      });
      if (prodRows.length && !sizeHits.length) sections.push({title:'สินค้า', rows:prodRows});
      if (isOwner){
        var stuRows = Object.keys(s.names).filter(function(c){ return c.indexOf(q) >= 0 || s.names[c].toLowerCase().indexOf(q) >= 0; }).slice(0,4).map(function(c){
          var cl = self.classFor(c,'9999-12-31');
          return {main:s.names[c], sub:'รหัส '+c+'\u2003'+(cl||'ไม่อยู่ในรายชื่อ'), go:function(){ self.go('student',{studentId:c}); }};
        });
        if (stuRows.length) sections.push({title:'นักเรียน', rows:stuRows});
      }
      var saleRows = s.sales.filter(function(x){ return x.code && x.code.indexOf(q) >= 0; }).slice(0,3).map(function(x){
        return {main:thDate(x.date)+' '+x.time+'\u2003'+baht(saleTotal(x)), sub:'รหัส '+x.code+': '+itemsText(x), go:function(){ self.go('history',{saleId:x.id, hDays:(function(){ var o = {}; o[x.date] = true; return o; })(), hMonths:(function(){ var o = {}; o[x.date.slice(0,7)] = true; return o; })()}); }};
      });
      if (saleRows.length) sections.push({title:'การขาย', rows:saleRows});
    }

    // ---------- dashboard ----------
    var sinceMap = {today:TODAY, week:addDays(TODAY,-6), month:'2026-10-01', term:'2026-05-16'};
    var since = sinceMap[s.period];
    var ps = s.sales.filter(function(x){ return x.date >= since && x.date <= TODAY; });
    var uS = ps.filter(function(x){ return x.shop==='u'; }), sS = ps.filter(function(x){ return x.shop==='s'; });
    var sum = function(arr){ return arr.reduce(function(a,x){ return a+saleTotal(x); },0); };
    var transferSum = ps.reduce(function(a,x){ return a+x.transfer; },0);
    var prevSince = addDays(since, -((s.period==='today' ? 1 : (s.period==='week' ? 7 : 0))));
    var prevPs = s.period==='today' || s.period==='week' ? s.sales.filter(function(x){ return x.date >= prevSince && x.date < since; }) : [];
    var curT = sum(ps), prevT = sum(prevPs), cashT = curT - transferSum;
    var cashPct = curT ? Math.round(cashT/curT*100) : 0, circ = 2*Math.PI*40;
    var hr = new Date().getHours();
    var dash = {
      total: baht(curT), count: ps.length, items: ps.reduce(function(a,x){ return a+x.items.reduce(function(b,i){ return b+i.qty; },0); },0),
      u: baht(sum(uS)), uCount: uS.length, s: baht(sum(sS)), sCount: sS.length,
      cash: baht(cashT), transfer: baht(transferSum), cashPct: cashPct+'%', dash: (circ*cashPct/100).toFixed(1)+' '+circ.toFixed(1),
      totalLabel: 'ยอดขายรวม'+({today:'วันนี้', week:' 7 วัน', month:'เดือนนี้', term:'ภาคเรียนนี้'})[s.period],
      deltaCls: 'dchip'+(curT < prevT ? ' down' : ''), hasDelta: prevPs.length > 0 && prevT > 0, noDelta: !(prevPs.length > 0 && prevT > 0), delta: (curT >= prevT ? '+' : '−')+Math.abs(Math.round((curT-prevT)/(prevT||1)*100))+'% จาก'+(s.period==='today' ? 'เมื่อวาน' : ' 7 วันก่อน'),
      greet: (hr < 12 ? 'สวัสดีตอนเช้า' : (hr < 17 ? 'สวัสดีตอนบ่าย' : 'สวัสดีตอนเย็น'))+', '+(isOwner ? DATA.myName : 'ครู ก.'),
      rangeLabel: s.period==='today' ? 'วันนี้ '+thDate(TODAY) : thDate(since)+' – '+thDate(TODAY)
    };
    var periods = [['today','วันนี้'],['week','7 วัน'],['month','เดือนนี้'],['term','ภาคเรียนนี้']].map(function(p){
      return {label:p[1], cls:'segb'+(s.period===p[0]?' on':''), pick:function(){ self.setState({period:p[0]}); }};
    });
    var dayList = []; for (var i=6; i>=0; i--) dayList.push(addDays(TODAY,-i));
    var dayVals = dayList.map(function(d){
      var ds = s.sales.filter(function(x){ return x.date===d; });
      return {d:d, u:sum(ds.filter(function(x){ return x.shop==='u'; })), s:sum(ds.filter(function(x){ return x.shop==='s'; }))};
    });
    var maxV = Math.max.apply(null, dayVals.map(function(v){ return Math.max(v.u, v.s); }).concat([1]));
    var AW = 560, AH = 200, pt = function(k){ return dayVals.map(function(v,i){ return [Math.round(i*AW/6), Math.round(AH-10-(v[k]/maxV*(AH-36)))]; }); };
    var curve = function(p){ var d = 'M'+p[0][0]+' '+p[0][1]; for (var i=1; i<p.length; i++){ var x = (p[i-1][0]+p[i][0])/2; d += ' C'+x+' '+p[i-1][1]+' '+x+' '+p[i][1]+' '+p[i][0]+' '+p[i][1]; } return d; };
    var pu = pt('u'), pst = pt('s'), lastV = dayVals[6];
    var area = {uLine:curve(pu), uFill:curve(pu)+' L'+AW+' '+AH+' L0 '+AH+' Z', sLine:curve(pst), sFill:curve(pst)+' L'+AW+' '+AH+' L0 '+AH+' Z',
      uToday:baht(lastV.u), sToday:baht(lastV.s), range: thShort(dayList[0])+' ถึง '+thShort(TODAY),
      days: dayVals.map(function(v,i){ var dn = ['อา.','จ.','อ.','พ.','พฤ.','ศ.','ส.'][new Date(v.d+'T00:00:00').getDay()]; return {label: v.d===TODAY ? 'วันนี้' : dn, x: Math.round(i/6*1000)/10, cls:'ad'+(i===0?' first':(i===6?' last today':''))}; })};
    var days = [];
    var agg = {};
    ps.forEach(function(x){ x.items.forEach(function(i){ var k = PMAP[i.pid].mergedInto || i.pid; agg[k] = agg[k] || {qty:0, rev:0}; agg[k].qty += i.qty; agg[k].rev += i.qty*i.price; }); });
    var pInfoT = function(pid){ var p = PMAP[pid]; return Object.assign({pname:p.name, psize: p.size ? '#'+p.size : '', giCls:'gico gi-'+(p.shop==='u' ? p.tone : p.cat)+gx(p.name)}, iconFlags(p.icon, p), sFlags(p.icon, p)); };
    var topIds = Object.keys(agg).sort(function(a,b){ return agg[b].qty - agg[a].qty || agg[b].rev - agg[a].rev; });
    var topMax = topIds.length ? agg[topIds[0]].qty : 1;
    var top = topIds.slice(0,6).map(function(id,ix){
      return Object.assign(pInfoT(id), {rank:ix+1, qty:agg[id].qty, pct: Math.round(agg[id].qty/topMax*100), barCls: PMAP[id].shop==='u' ? 'u' : 's'});
    });
    var bestOf = function(sh){ var id = topIds.filter(function(k){ return PMAP[k].shop===sh; })[0]; return id ? itemLabel(id) : ''; };
    var shopCards = [['u','เครื่องแบบ',uS,'sellU'],['s','เครื่องเขียน',sS,'sellS']].map(function(c){
      var n = c[2].reduce(function(a,x){ return a+x.items.reduce(function(b,i){ return b+i.qty; },0); },0), bst = bestOf(c[0]);
      return {cls:'dbx dshop '+c[0], isU:c[0]==='u', isS:c[0]==='s', title:c[1], amt:baht(sum(c[2])), amtB:bn(baht(sum(c[2]))), sub:c[2].length+' รายการ\u2003'+n+' ชิ้น', best:bst, hasBest:!!bst, go:function(){ self.go(c[3]); }};
    });
    var todayU = s.sales.filter(function(x){ return x.date===TODAY && x.shop==='u'; }), todayUT = sum(todayU), todayUTr = todayU.reduce(function(a,x){ return a+x.transfer; },0);
    var drawerSince = s.drawerSince || '2026-09-30';
    var drawerT = sum(s.sales.filter(function(x){ return x.shop==='s' && x.date > drawerSince && x.date <= TODAY; }));
    var FLOAT = 0, DCOL = {1000:'#B7C0C9',500:'#9C88C4',100:'#D9776D',50:'#7FA6D9',20:'#86B98A',10:'#D8B957',5:'#C9CDD2',1:'#DADDE1'};
    var closeOf = function(sh){ return (s.closes||[]).filter(function(c){ return c.date===TODAY && c.shop===sh; })[0]; };
    var closeNote = function(c){ return 'ปิดยอดแล้ว '+c.at+' '+(c.diff ? (c.diff<0 ? 'ขาด ' : 'เกิน ')+baht(Math.abs(c.diff)) : 'ตรงพอดี'); };
    var cU = closeOf('u'), cS = closeOf('s');
    // stationery drawer: opening = last evening count, then today's cash sales and money in/out
    var sToday = s.sales.filter(function(x){ return x.shop==='s' && x.date===TODAY && !x.voided; });
    var sCash = sum(sToday) - sToday.reduce(function(a,x){ return a+(x.transfer||0); },0);
    var prevS = (s.closes||[]).filter(function(c){ return c.shop==='s' && c.date < TODAY; }).sort(function(a,b){ return b.date.localeCompare(a.date); })[0];
    var dOpen = prevS ? {amt:prevS.counted, date:prevS.date} : (s.dStart || {amt:0, date:TODAY});
    var mvToday = (s.dMoves||[]).filter(function(m){ return m.date===TODAY; });
    var mvSum = function(l, d){ return l.reduce(function(a,m){ return a + (m.dir===d ? m.amt : 0); },0); };
    var mvPre = mvToday.filter(function(m){ return !m.after; }), mvPost = mvToday.filter(function(m){ return m.after; });
    var outT = mvSum(mvPre,'out'), inT = mvSum(mvPre,'in');
    var dExp = dOpen.amt + sCash - outT + inT;
    var dNow = cS ? cS.counted - mvSum(mvPost,'out') + mvSum(mvPost,'in') : dExp;
    var mvNet = mvSum(mvToday,'in') - mvSum(mvToday,'out');
    var kSum = function(k){ return (s.dMoves||[]).reduce(function(a,m){ return a + (m.kind===k ? m.amt : 0); },0); };
    var oweAdv = Math.max(0, kSum('สำรองจ่าย') - kSum('เบิกคืนสำรองจ่าย')), oweLoan = Math.max(0, kSum('ยืมชั่วคราว') - kSum('คืนเงินที่ยืม')), owe = oweAdv + oweLoan;
    var oweTxt = owe ? 'ค้างคืน '+baht(owe) : '';
    var openMv = function(dir, kind, from){ return function(){ self.setState({mv:{dir:dir, kind:kind||'', amt:'', note:'', from:from||''}}); }; };
    var money = {uCash:baht(todayUT-todayUTr), uTr:baht(todayUTr), uTot:baht(todayUT), sTot:baht(dNow), sCash:baht(sCash),
      owe:!!owe, oweTxt:oweTxt, mvbCls:'mval mvb'+(owe ? ' owe' : ''), sNetTxt: mvNet ? (mvNet<0 ? '−' : '+')+Math.abs(mvNet).toLocaleString() : '0', mvOpen:openMv('out'),
      copy:function(){ self.setState({cpv:{k:'u', date:TODAY}}); },
      hand:openMv('out', 'นำส่งผู้บริหาร')};
    var openClose = function(sh){ return function(){ self.setState({clsShop:sh, clsCnt:{}, clsReason:'', clsNote:'', dStartTyped:undefined}); }; };
    Object.assign(money, {uOpen:!cU, uClosed:!!cU, sOpen:!cS, sClosed:!!cS, uNote: cU ? closeNote(cU) : 'นำส่งผู้บริหารทุกเย็น', sNote: cS ? closeNote(cS) : (prevS ? 'ตั้งต้น '+baht(dOpen.amt)+' จากยอดนับ '+thD2(dOpen.date) : 'ตั้งต้น '+baht(dOpen.amt)+' ใส่ยอดจากสมุดเงินสดตอนปิดยอด'), closeU:openClose('u'), closeS:openClose('s')});

    var hTopic = function(ico, tone, title, steps, tip){ return {icoM: icoStyle(ico), boxCls:'hpi '+tone, title:title, steps: steps.map(function(t, i){ return {n:i+1, text:t}; }), tip:tip||'', hasTip:!!tip}; };
    var helpTopics = [
      hTopic('schoolshirt','u','ขายเครื่องแบบ',['กรอกรหัสนักเรียน ระบบจะขึ้นชื่อให้ตรวจ','แตะชื่อสินค้าทางซ้าย แล้วแตะไซส์เพื่อเพิ่มลงรายการ','ไซส์ที่นักเรียนเคยซื้อจะขึ้นในขนาดแนะนำ แตะ + เพื่อเพิ่มได้เลย','เลือกเงินสดหรือโอน แล้วกดบันทึกการขาย'],'เปลี่ยนไซส์ในรายการได้ที่ป้ายไซส์ เช่น #34'),
      hTopic('pencil','s','ขายเครื่องเขียน',['เลือกหมวดทางซ้าย เช่น สมุด หรือวอกเกิ้ล','แตะสินค้าเพื่อเพิ่มลงรายการ แตะซ้ำเพื่อเพิ่มจำนวน','กดบันทึกการขาย'],'เครื่องเขียนรับเงินสดเท่านั้น'),
      hTopic('undo','n','กดผิด แก้อย่างไร',['หลังบันทึก จะมีแถบบันทึกการขายแล้วขึ้นด้านล่าง','กดเลิกทำภายใน 10 วินาที ของจะกลับเข้ารายการให้แก้ต่อ','ถ้าเลยเวลาแล้ว แจ้งเจ้าของระบบให้แก้ในประวัติการขาย']),
      hTopic('transfer','n','รับเงินโอน',['เลือกโอนที่แถบด้านล่าง','ใส่เวลาตามสลิป หรือกดใช้เวลาตอนนี้','ตรวจยอดในสลิปให้ตรงกับยอดรวมก่อนบันทึก']),
      hTopic('wait','a','ไซส์ที่หมด',['ไซส์ที่หมดเป็นกรอบเส้นประ แตะเพื่อดูไซส์ใกล้เคียงที่มีของ','ถ้านักเรียนอยากรอ ใส่รหัสหรือชื่อไว้','ระบบจะจองให้เมื่อของมาถึง']),
      hTopic('search','n','ค้นหาไซส์เร็ว',['พิมพ์ไซส์ในช่องค้นหาด้านบน เช่น ญ 36 หรือกระโปรง 30','แตะไซส์ที่ขึ้นมาเพื่อเพิ่มลงรายการ'],'ใช้ได้ทั้งภาษาไทยและอังกฤษ เช่น g skirt 36'),
      hTopic('offline','n','เน็ตหลุด',['ขายต่อได้ตามปกติ ระบบเก็บการขายไว้ในเครื่อง','เมื่อกลับมาออนไลน์ ระบบส่งยอดให้เองและบอกว่าส่งกี่รายการ'])
    ];
    if (isOwner) helpTopics.push(hTopic('cash','n','ปิดยอดตอนเย็น',['เครื่องแบบ: นับเงินในถุงเครื่องแบบ แล้วคัดลอกยอดนำส่งผู้บริหาร','เครื่องเขียน: บันทึกเงินเข้า/ออกของวันนี้ให้ครบก่อน เช่น นำส่งผู้บริหาร หรือสำรองจ่าย','นับธนบัตรและเหรียญในลิ้นชัก ยอดที่นับได้จะเป็นเงินตั้งต้นของวันพรุ่งนี้','ถ้ายอดไม่ตรง เลือกสาเหตุก่อนปิดยอด แล้วคัดลอกยอดขายวันนี้ลงสมุดเงินสด'],'เฉพาะเจ้าของระบบ'));
    var help = {topics: helpTopics, lede: isOwner ? 'คู่มือสั้นสำหรับครูผู้ช่วย และขั้นตอนปิดยอดของเจ้าของระบบ' : 'ขายของ รับเงินโอน และแก้ไขเมื่อกดผิด',
      shirtM: icoStyle('schoolshirt'), pencilM: icoStyle('pencil'), supportM: icoStyle('support'), goU:function(){ self.go('sellU'); }, goS:function(){ self.go('sellS'); }, phone: window.innerWidth <= 760};

    var bkDays = s.lastBackup ? dayGap(s.lastBackup, TODAY) : 999, bkDue = isOwner && bkDays > 30;
    var bkLast = s.lastBackup ? (bkDays === 0 ? 'วันนี้'+(s.lastBackupAt ? ' '+s.lastBackupAt : '') : thD2(s.lastBackup)) : 'ยังไม่เคยสำรอง';
    var logN = s0.sales.reduce(function(a, x){ return a + ((x.log||[]).length); }, 0) + Object.keys(s.batches||{}).reduce(function(a, k){ return a + (((s.batches[k]||{}).log||[]).length); }, 0);
    var bk = {due: bkDue, pillCls:'bkpill '+(bkDue ? 'warn' : 'ok'), pillText:'สำรองล่าสุด '+bkLast, bar:true, barCls:'bkwarn'+(bkDue ? '' : ' calm'), dueText: bkDue ? 'ไม่ได้สำรองข้อมูลมา '+bkDays+' วันแล้ว ควรดาวน์โหลดเก็บไว้เดือนละครั้ง' : 'ควรดาวน์โหลดเก็บไว้เดือนละครั้ง',
      dbM: icoStyle('db'), dlM: icoStyle('dl'), alertM: icoStyle('alert'), fileName:'สำรองข้อมูลร้านค้า '+thD2(TODAY)+'.xlsx',
      items: [['receipt','การขาย', s0.sales.length+' รายการ'],['box','สินค้าและสต็อก', ALLP.length+' รายการ'],['dl','การรับเข้า', Object.keys(s.batches||{}).length+' ครั้ง'],['people','นักเรียน', Object.keys(s.names||{}).length+' คน'],['wait','รายการรอของ', (s.demand||[]).length+' รายการ'],['cash','การปิดยอด', (s.closes||[]).length+' ครั้ง'],['merge','การรวมสินค้า', (s.merges||[]).length+' รายการ'],['file','ประวัติการแก้ไข', logN+' ครั้ง']].map(function(r){ return {icoM: icoStyle(r[0]), label:r[1], n:r[2]}; }),
      download:function(){ if (self.state.role !== 'owner'){ self.flash('เฉพาะเจ้าของระบบ'); return; }
        var st = self.state, bk = self.salesBook(st.sales), sheets = [];
        sheets.push({name:'รายการขาย', rows:bk.bills, widths:BILLW}, {name:'แยกสินค้า', rows:bk.rows, widths:ROWW});
        sheets.push({name:'สินค้าและสต็อก', rows: ALLP.map(function(p){ return {'รหัสสินค้า':p.id, 'ร้าน':p.shop === 'u' ? 'เครื่องแบบ' : 'เครื่องเขียน', 'สินค้า':p.name, 'ขนาด':p.size||'', 'คงเหลือ':st.stock[p.id]||0, 'ราคาขาย':st.prices[p.id]||0}; }), widths:[22,11,30,7,9,9]});
        sheets.push({name:'รับเข้า', rows: (st.receipts||[]).map(function(r){ return {'วันที่':r.date, 'สินค้า':r.label||(PMAP[r.pid]||{}).name||r.pid, 'จำนวน':r.qty, 'ต้นทุน/ชิ้น':r.cost == null ? '' : r.cost, 'เลขที่บันทึก':r.memo||''}; }), widths:[11,34,7,10,16]});
        sheets.push({name:'นักเรียน', rows: Object.keys(st.names||{}).sort().map(function(c){ return {'รหัส':c, 'ชื่อ':st.names[c], 'ชั้น (วันนี้)':self.classFor(c, TODAY)||''}; }), widths:[9,30,10]});
        sheets.push({name:'รายชื่อแต่ละภาคเรียน', rows: (st.rosters||[]).map(function(r){ return {'ภาคเรียน':r.term, 'ใช้ตั้งแต่':r.eff, 'จำนวนนักเรียน':Object.keys(r.classes||{}).length, 'ไฟล์':r.file||''}; }), widths:[10,11,12,34]});
        sheets.push({name:'ปิดยอด', rows: (st.closes||[]).map(function(c){ return {'วันที่':c.date, 'เวลา':c.at||'', 'ร้าน':c.shop === 'u' ? 'เครื่องแบบ' : 'เครื่องเขียน', 'ตั้งต้น':c.opening||0, 'ขายเงินสด':c.sales||0, 'ควรมี':c.expected, 'นับได้':c.counted, 'ต่าง':c.diff||0, 'เหตุผล':c.reason||'', 'บันทึก':c.note||''}; }), widths:[11,6,11,9,9,9,9,9,20,30]});
        sheets.push({name:'เงินเข้าออก', rows: (st.dMoves||[]).map(function(m){ return {'วันที่':m.date, 'เวลา':m.at||'', 'ทิศทาง':m.dir === 'out' ? 'ออก' : 'เข้า', 'ประเภท':m.kind||'', 'จำนวน':m.amt, 'บันทึก':m.note||''}; }), widths:[11,6,7,14,9,30]});
        sheets.forEach(function(sh){ if (!sh.rows.length) sh.rows = [{'หมายเหตุ':'ไม่มีข้อมูล'}]; });
        self.makeFiles([{fmt:'xlsx', name:'สำรองข้อมูลร้านค้า '+thD2(TODAY).replace(/\//g,'-'), sheets:sheets}], function(){ self.setState({lastBackup:TODAY, lastBackupAt:nowHM()}); self.okFlash('ดาวน์โหลดไฟล์สำรองแล้ว', '', '', null, 'สำรองข้อมูลร้านค้า '+thD2(TODAY)+'.xlsx '+sheets.length+' ชีต'); }); }};
    // OneDrive folders: the real app adds window.__shopFolder (js/folder.js); the prototype shows the look with sample folders
    var fh = typeof window !== 'undefined' && window.__shopFolder, fdemo = s.fldDemo || [];
    var fs = fh ? fh.peek() : {supported:true, on: fdemo.length > 0, names: fdemo, need:false};
    var fldDone = function(r){ self.setState({fldTick:Date.now()}); return r; }, fldErr = function(err){ if (err && err.name === 'AbortError') return; self.flash(err && err.message ? err.message : 'เชื่อมโฟลเดอร์ไม่สำเร็จ'); };
    var fld = {icoM: icoStyle('file'), alertM: icoStyle('alert'), on: fs.on, need: fs.on && fs.need, canConnect: fs.supported,
      pillCls: 'bkpill '+(fs.on && !fs.need ? 'ok' : (fs.need ? 'warn' : 'off')), pill: !fs.supported ? 'ใช้ไม่ได้ในเบราว์เซอร์นี้' : (fs.on ? (fs.need ? 'ต้องอนุญาตอีกครั้ง' : 'เชื่อมแล้ว '+fs.names.length+' โฟลเดอร์') : 'ยังไม่เชื่อม'),
      note: !fs.supported || fs.need, noteText: !fs.supported ? 'เปิดร้านด้วย Chrome หรือ Edge บนคอมพิวเตอร์ที่ซิงก์ OneDrive ไว้ จึงจะเชื่อมโฟลเดอร์ได้' : 'เบราว์เซอร์ถามสิทธิ์ใหม่หลังปิดเปิด กด "อนุญาตอีกครั้ง" หรือกดเลือกไฟล์ในหน้านำเข้า แล้วเลือก "อนุญาต"',
      foot: fs.on ? 'อ่านอย่างเดียว ไม่แก้ ไม่ย้าย ไม่ลบไฟล์ ใช้ได้กับเครื่องนี้เท่านั้น' : 'เพิ่มโฟลเดอร์ 2569 (รายชื่อนักเรียน) และ Sathaporn Doc Library (ใบสั่งซื้อ บันทึกข้อความ) ทีละโฟลเดอร์',
      btn: fs.on ? 'เพิ่มโฟลเดอร์' : 'เชื่อมโฟลเดอร์ OneDrive',
      folders: fs.names.map(function(n){ return {name:n, rmLabel:'เลิกเชื่อม '+n, rm: function(){
        if (!fh){ self.setState({fldDemo: fdemo.filter(function(x){ return x !== n; })}); return; }
        fh.disconnect(n).then(fldDone).then(function(){ self.flash('เลิกเชื่อม '+n+' แล้ว'); }); }}; }),
      allow: function(){ if (fh) fh.allow().then(fldDone, fldErr); },
      connect: function(){ if (!fh){ var nx = ['2569','Sathaporn Doc Library'].filter(function(x){ return fdemo.indexOf(x) < 0; })[0] || 'Fees'; self.setState({fldDemo: fdemo.concat([nx])}); self.flash('ต้นแบบ: เชื่อมโฟลเดอร์ '+nx+' แล้ว'); return; }
        var before = fs.names.length;
        fh.connect().then(fldDone).then(function(r){ if (r) self.flash(r.names.length > before ? 'เพิ่มโฟลเดอร์ '+r.names[r.names.length-1]+' แล้ว' : 'โฟลเดอร์นี้เชื่อมไว้แล้ว'); }, fldErr); }};
    // devices
    var dvNow = Date.now(), dvAgo = function(ms){ var m = Math.round((dvNow-ms)/60000); if (m < 2) return 'เมื่อสักครู่'; if (m < 60) return m+' นาทีที่แล้ว'; var h = Math.round(m/60); if (h < 24) return h+' ชั่วโมงที่แล้ว'; var d = Math.round(h/24); return d < 31 ? d+' วันที่แล้ว' : thD2(new Date(ms+7*3600000).toISOString().slice(0,10)); };
    var dvList = (s.devices||[]).filter(function(d){ return s.role === 'owner' || (d.email||'').toLowerCase() === (DEVICE_ME||'').toLowerCase(); }).slice().sort(function(a,b){ return (b.deviceId === s.myDevice) - (a.deviceId === s.myDevice) || (b.last||0) - (a.last||0); });
    var dvGroups = [], dvBy = {};
    dvList.forEach(function(d){ var k = (d.email||'').toLowerCase(); if (!dvBy[k]){ dvBy[k] = {name:d.name||k, email:d.email, rows:[]}; dvGroups.push(dvBy[k]); }
      var isMe = d.deviceId === s.myDevice, naming = s.dvName === d.id, asking = s.dvOut === d.id;
      dvBy[k].rows.push({cls:'dvrow'+(isMe ? ' me' : '')+(d.revoke ? ' gone' : ''), icoM: icoStyle(d.kind === 'phone' ? 'phone' : 'monitor'), title: d.nick || String(d.label).replace(' · ', ', '), isMe:isMe, live: !isMe && !d.revoke && dvNow-(d.last||0) < 3*60000, revoked: !!d.revoke,
        sub: (d.nick ? String(d.label).replace(' · ', ', ')+', ' : '')+(isMe ? 'ใช้อยู่ตอนนี้' : 'ใช้ล่าสุด '+dvAgo(d.last||0))+', เข้าสู่ระบบครั้งแรก '+thD2(new Date((d.first||dvNow)+7*3600000).toISOString().slice(0,10)),
        naming:naming, notNaming:!naming, nameVal: s.dvNameVal, canName:!d.revoke, nameLabel: naming ? 'ยกเลิก' : 'ตั้งชื่อ',
        onName: function(e){ self.setState({dvNameVal:e.target.value}); },
        name: function(){ self.setState(naming ? {dvName:null} : {dvName:d.id, dvNameVal:d.nick||'', dvOut:null}); },
        saveName: function(){ var v = (self.state.dvNameVal||'').trim().slice(0,40); self.setState({dvName:null, devices: self.state.devices.map(function(z){ return z.id === d.id ? Object.assign({}, z, {nick:v}) : z; })}); self.flash(v ? 'ตั้งชื่อเป็น '+v+' แล้ว' : 'ใช้ชื่อเครื่องเดิมแล้ว'); },
        canOut: !d.revoke, outCls: 'btn sm '+(asking ? 'danger' : 'ghost'), outLabel: asking ? 'ยืนยันออก' : (isMe ? 'ออกจากระบบ' : 'ให้ออกจากระบบ'),
        out: function(){ if (self.state.dvOut !== d.id){ self.setState({dvOut:d.id, dvName:null}); return; }
          if (isMe){ if (typeof window !== 'undefined' && window.__shopSignOut){ self.setState({dvOut:null, devices: self.state.devices.filter(function(z){ return z.id !== d.id; })}); setTimeout(window.__shopSignOut, 400); } else self.flash('ต้นแบบ: ออกจากระบบเครื่องนี้'); return; }
          self.setState({dvOut:null, devices: self.state.devices.map(function(z){ return z.id === d.id ? Object.assign({}, z, {revoke:true}) : z; })}); self.flash((d.nick || String(d.label).replace(' · ', ', '))+' จะออกจากระบบ'); }}); });
    var dv = {groups:dvGroups, empty:!dvGroups.length, count: dvList.length ? dvList.length+' เครื่อง' : ''};
    // sort popup (stationery, one group at a time)
    var so = {open:false, rows:[]};
    if (s.soGrp){
      var soAll = PRODUCTS.filter(function(p){ return p.shop === 's'; }), soIds = soAll.map(function(p){ return p.id; });
      var soList = soAll.filter(function(p){ return p.grp === s.soGrp; });
      var soMove = function(id, to){ var ids = soList.map(function(p){ return p.id; }), from = ids.indexOf(id); if (from < 0 || to < 0 || to >= ids.length || to === from) return;
        ids.splice(from, 1); ids.splice(to, 0, id);
        var k = 0, out = soIds.map(function(x){ return PMAP[x] && PMAP[x].grp === s.soGrp ? ids[k++] : x; });
        self.setState({sorder: out, soMoved: id}); };
      so = {open:true, name:s.soGrp, icoM: icoStyle(soList[0] ? soList[0].icon : 'pencil'),
        rows: soList.map(function(p, i){ var nm = p.short || p.name;
          return {cls:'sorow'+(s.soMoved === p.id ? ' moved' : ''), n:String(i+1), name:nm, sub: p.short ? p.name : (s.prices[p.id] ? baht(s.prices[p.id]) : ''),
            first: i === 0, last: i === soList.length-1,
            topAria:'ย้าย '+nm+' ขึ้นบนสุด', upAria:'เลื่อน '+nm+' ขึ้น', downAria:'เลื่อน '+nm+' ลง',
            top:function(){ soMove(p.id, 0); }, up:function(){ soMove(p.id, i-1); }, down:function(){ soMove(p.id, i+1); }}; }),
        close:function(){ self.setState({soGrp:null, soMoved:null}); },
        reset:function(){ var keep = (self.state.sorder||[]).filter(function(x){ return !PMAP[x] || PMAP[x].grp !== s.soGrp; }); self.setState({sorder: keep, soMoved:null}); self.flash('เรียง '+s.soGrp+' แบบเดิมแล้ว'); }};
    }
    // add a product or a uniform size by hand
    var np = {open:false, shops:[], bases:[], grps:[], openBtn:function(){ if (self.state.role !== 'owner'){ self.flash('เฉพาะเจ้าของระบบ'); return; }
      self.setState({npOpen:true, npShop:(self.state.stockShop === 's' ? 's' : 'u'), npBase:'', npSize:'', npName:'', npGrp:'เครื่องเขียน', npPrice:'', npQty:''}); }};
    if (s.npOpen){
      var npU = s.npShop !== 's', uNames = [], uBy = {};
      ALLP.forEach(function(p){ if (p.shop === 'u' && !p.mergedInto && !uBy[p.name]){ uBy[p.name] = p; uNames.push(p.name); } });
      var npBaseName = s.npBase && uBy[s.npBase] ? s.npBase : uNames[0], npBaseP = uBy[npBaseName];
      var haveSizes = ALLP.filter(function(p){ return p.shop === 'u' && p.name === npBaseName && !p.mergedInto; }).map(function(p){ return String(p.size); });
      var nSize = (s.npSize||'').trim().toUpperCase(), nName = (s.npName||'').replace(/\s+/g,' ').trim(), nPrice = Number(s.npPrice)||0, nQty = Math.max(0, parseInt(s.npQty,10)||0);
      var dupU = npU && nSize && haveSizes.map(function(z){ return z.toUpperCase(); }).indexOf(nSize) >= 0;
      var dupS = !npU && nName && ALLP.some(function(p){ return p.shop === 's' && !p.mergedInto && p.name.replace(/\s+/g,' ').trim() === nName; });
      var npOk = (npU ? (nSize && !dupU) : (nName && !dupS)) && nPrice > 0;
      var SGRP = ['เครื่องเขียน','สมุด','บัตร','วอกเกิ้ล','ผ้าพันคอ','หมวก','เข็ม','เชือก'], nGrp = SGRP.indexOf(s.npGrp) >= 0 ? s.npGrp : 'เครื่องเขียน';
      var GIC = {'สมุด':'notebook','เครื่องเขียน':'pencil','บัตร':'cardsleeve','วอกเกิ้ล':'wogscout','ผ้าพันคอ':'scarf','หมวก':'cap','เข็ม':'guidepin','เชือก':'rope'};
      np = {open:true, isU:npU, isS:!npU, icoM: icoStyle(npU ? (npBaseP ? icoKey(npBaseP) : 'shirt') : GIC[nGrp]),
        shops: [['u','เครื่องแบบ (ไซส์ใหม่)'],['s','เครื่องเขียน']].map(function(o){ var on = (o[0] === 's') !== npU; return {label:o[1], cls:'segb'+(on ? ' on' : ''), pick:function(){ self.setState({npShop:o[0]}); }}; }),
        bases: uNames.map(function(n){ return {v:n, label:n, sel: n === npBaseName ? 'true' : null}; }), sizes: haveSizes.join(', '), hasSizes: haveSizes.length > 0,
        grps: SGRP.map(function(g){ return {v:g, sel: g === nGrp ? 'true' : null}; }),
        size: s.npSize||'', name: s.npName||'', price: s.npPrice||'', qty: s.npQty||'',
        warn: !!(dupU || dupS || ((npU ? nSize : nName) && !(nPrice > 0))), warnText: dupU ? npBaseName+' มีไซส์ '+nSize+' อยู่แล้ว' : (dupS ? 'มีสินค้าชื่อนี้อยู่แล้ว ใช้รับเข้าเองในหน้าสินค้าแทน' : 'ใส่ราคาขายก่อน'),
        onBase:function(e){ self.setState({npBase:e.target.value}); }, onSize:function(e){ self.setState({npSize:e.target.value}); },
        onName:function(e){ self.setState({npName:e.target.value}); }, onGrp:function(e){ self.setState({npGrp:e.target.value}); },
        onPrice:function(e){ self.setState({npPrice:e.target.value}); }, onQty:function(e){ self.setState({npQty:e.target.value}); },
        qMinus:function(){ var q = parseInt(self.state.npQty,10)||0; self.setState({npQty: q > 1 ? String(q-1) : ''}); }, qPlus:function(){ self.setState({npQty:String((parseInt(self.state.npQty,10)||0)+1)}); },
        goCls:'btn'+(npOk ? '' : ' dis'), close:function(){ self.setState({npOpen:false}); },
        go:function(){ if (!npOk){ self.flash(np.warnText || 'กรอกให้ครบก่อน'); return; }
          var st = self.state, sk = Object.assign({}, st.stock), pr = Object.assign({}, st.prices), id, nw;
          if (npU){ id = 'new_'+npBaseP.id.replace(/_[^_]+$/, '')+'_'+nSize.replace(/\W/g, '');
            if (PMAP[id]) id = id+'_'+Date.now().toString(36);
            nw = Object.assign({}, npBaseP, {id:id, size:nSize, price:nPrice, stock:0});
            var at = 0; ALLP.forEach(function(p, i){ if (p.name === npBaseP.name) at = i; }); ALLP.splice(at+1, 0, nw);
          } else {
            id = 'snew_'+Date.now().toString(36);
            nw = {id:id, shop:'s', cat: ['วอกเกิ้ล','ผ้าพันคอ','หมวก','เข็ม','เชือก'].indexOf(nGrp) >= 0 ? 'tools' : (nGrp === 'สมุด' || nGrp === 'บัตร' ? 'paper' : 'write'),
              icon: GIC[nGrp], name:nName, size:'', price:nPrice, stock:0, grp:nGrp, short:'', sub:'', sg:'', lv:''};
            ALLP.push(nw);
          }
          PMAP[id] = nw; sk[id] = nQty; pr[id] = nPrice;
          var u = {stock:sk, prices:pr, npOpen:false};
          if (nQty > 0) u.receipts = (st.receipts||[]).concat([{date:TODAY, pid:id, label:itemLabel(id), qty:nQty, memo:'', cost:null}]);
          self.setState(u); self.okFlash('เพิ่มสินค้าแล้ว', itemLabel(id), '', null, nQty > 0 ? 'มีอยู่ '+nQty+' ชิ้น ราคา '+baht(nPrice) : 'ราคา '+baht(nPrice)+' ยังไม่มีของ'); }};
    }
    // store receipts (Makro and others): read a photo or PDF, check each line, save the cost (and the stock, if wanted)
    var rxMatch = function(code){ code = String(code||'').trim(); if (!code) return '';
      var hit = (s.costs||[]).filter(function(c){ return c.code === code && PMAP[c.pid] && !PMAP[c.pid].mergedInto; })[0]; if (hit) return hit.pid;
      var hp = ALLP.filter(function(p){ return p.shop === 's' && !p.mergedInto && PMAP[p.id] && [p.name, p.sub, p.displayName, itemLabel(p.id)].join(' ').indexOf(code) >= 0; })[0];
      return hp ? hp.id : ''; };
    var rxLoad = function(doc){ var lines = (doc.lines||[]).map(function(l){ var pid = rxMatch(l.code); return {code:l.code||'', desc:l.desc||'', qty:String(l.qty||1), packPrice:String(l.packPrice||''), per:String(l.per||1), pid:pid, on:true, auto:!!pid}; });
      self.setState({rxOpen:true, rxDupAck:false, rxDoc:{store:doc.store||'', date:doc.date||TODAY, no:doc.no||'', total:doc.total||0, fileName:doc.fileName||'', how:doc.how||''}, rxLines:lines});
      var miss = lines.filter(function(l){ return !l.pid; }).length;
      self.flash('อ่านได้ '+lines.length+' รายการ'+(miss ? ' เลือกสินค้าให้ '+miss+' รายการ' : '')+' ตรวจราคาและจำนวนชิ้นต่อแพ็คก่อนบันทึก'); };
    var rx = {open:false, rows:[], stores:RX_STORES.map(function(x){ return {v:x}; }), modes:[],
      openBtn:function(){ if (self.state.role !== 'owner'){ self.flash('เฉพาะเจ้าของระบบ'); return; } self.setState({rxOpen:true, rxDoc:self.state.rxDoc || {store:'Makro', date:TODAY, no:'', total:0}, rxLines:self.state.rxLines || [], rxDupAck:false}); }};
    if (s.rxOpen){
      var rxd = s.rxDoc || {store:'', date:TODAY, no:'', total:0}, rxl = s.rxLines || [];
      var setRx = function(ix, patch){ var arr = (self.state.rxLines||[]).slice(); arr[ix] = Object.assign({}, arr[ix], patch); self.setState({rxLines:arr, rxDupAck:false}); };
      var setDoc = function(patch){ self.setState({rxDoc:Object.assign({}, self.state.rxDoc||{}, patch), rxDupAck:false}); };
      var sOpts = ALLP.filter(function(p){ return p.shop === 's' && !p.mergedInto && PMAP[p.id]; });
      var rxSum = 0, rxOk = 0, rxBad = 0, rxNoPick = 0;
      var rows = rxl.map(function(l, ix){
        var q = Math.max(0, Number(l.qty)||0), pp = Math.max(0, Number(l.packPrice)||0), per = Math.max(0, parseInt(l.per,10)||0), unit = per ? pp / per : 0;
        var pr = l.pid ? (s.prices[l.pid]||0) : 0, pf = pr - unit, valid = !!(l.pid && q > 0 && pp > 0 && per > 0);
        if (l.on){ rxSum += q*pp; if (valid) rxOk++; else if (!l.pid) rxNoPick++; else rxBad++; }
        var old = l.pid ? latestCost(s, l.pid) : null;
        return {chk: l.on ? 'true' : null, cls:'rxrow'+(l.on ? '' : ' off')+(l.on && !valid ? ' warn' : ''), code:l.code, desc:l.desc, qty:l.qty, pp:l.packPrice, per:l.per,
          idc:'rxc'+ix, idd:'rxd'+ix, idp:'rxp'+ix, idq:'rxq'+ix, idpp:'rxpp'+ix, idper:'rxper'+ix,
          opts:[{v:'', label:'— เลือกสินค้าในร้าน —', sel: l.pid ? null : 'true'}].concat(sOpts.map(function(p){ return {v:p.id, label:itemLabel(p.id), sel: p.id === l.pid ? 'true' : null}; })),
          unit: per && pp ? baht2(unit)+'/ชิ้น' : '—', pieces: q && per ? (q*per)+' ชิ้น' : '',
          profit: !l.pid ? 'ยังไม่ได้เลือกสินค้า' : (!(per && pp) ? 'ใส่ราคาแพ็คและจำนวนชิ้น' : (pr ? (pf >= 0 ? 'กำไร '+baht2(pf)+'/ชิ้น ที่ราคา '+baht(pr) : 'ขาดทุน '+baht2(-pf)+'/ชิ้น ที่ราคา '+baht(pr)) : 'ยังไม่ตั้งราคาขาย')),
          pCls:'rxpf'+(!l.pid || !(per && pp) ? ' mute' : (pf < 0 ? ' bad' : '')),
          was: old && unit && Math.abs(old - unit) >= 0.01 ? 'ทุนเดิม '+baht2(old) : '', hasWas: !!(old && unit && Math.abs(old - unit) >= 0.01),
          autoTag: l.auto && l.pid, toggle:function(){ setRx(ix, {on:!self.state.rxLines[ix].on}); },
          onCode:function(e){ var v = e.target.value; var patch = {code:v}; if (!self.state.rxLines[ix].pid){ var m = rxMatch(v); if (m){ patch.pid = m; patch.auto = true; } } setRx(ix, patch); },
          onDesc:function(e){ setRx(ix, {desc:e.target.value}); }, onPick:function(e){ setRx(ix, {pid:e.target.value, auto:false}); },
          onQty:function(e){ setRx(ix, {qty:e.target.value}); }, onPP:function(e){ setRx(ix, {packPrice:e.target.value}); }, onPer:function(e){ setRx(ix, {per:e.target.value}); },
          remove:function(){ var arr = (self.state.rxLines||[]).slice(); arr.splice(ix, 1); self.setState({rxLines:arr}); }};
      });
      var dupNo = rxd.no && (s.costs||[]).some(function(c){ return c.no && c.no === String(rxd.no).trim(); });
      var totOff = rxd.total && rxl.length && Math.abs(rxd.total - rxSum) > 1;
      var rxGo = rxOk > 0 && rxNoPick === 0 && rxBad === 0 && rxd.store && rxd.date;
      var stockMode = s.rxMode === 'stock';
      rx = Object.assign(rx, {open:true, rows:rows, has: rows.length > 0, none: rows.length === 0, store:rxd.store, date:rxd.date, no:rxd.no,
        src: rxd.fileName ? 'อ่านจาก '+rxd.fileName+(rxd.how === 'photo' || rxd.how === 'scan' ? ' (อ่านจากรูป ตรวจตัวเลขทุกช่อง)' : '') : '', hasSrc: !!rxd.fileName,
        sum: baht2(rxSum), totText: rxd.total ? 'ยอดในใบเสร็จ '+baht2(rxd.total) : '', hasTot: !!rxd.total, totWarn: !!totOff,
        totWarnText: 'รวมรายการที่เลือก '+baht2(rxSum)+' ไม่ตรงกับยอดในใบเสร็จ '+baht2(rxd.total)+' (ใบเสร็จอาจมีหลายหน้า หรืออ่านตัวเลขผิด)',
        dup: !!dupNo, dupText: 'ใบเสร็จเลขที่ '+rxd.no+' บันทึกไปแล้ว ถ้าตั้งใจบันทึกซ้ำ กดบันทึกอีกครั้ง',
        modes: [['cost','บันทึกต้นทุนอย่างเดียว'],['stock','รับเข้าสต็อกด้วย']].map(function(o){ return {label:o[1], cls:'segb'+((s.rxMode||'cost') === o[0] ? ' on' : ''), pick:function(){ self.setState({rxMode:o[0]}); }}; }),
        modeNote: stockMode ? 'เพิ่มสต็อกตามจำนวนชิ้น (แพ็ค × ชิ้นต่อแพ็ค) และบันทึกเป็นการรับเข้าวันที่ในใบเสร็จ' : 'ไม่เปลี่ยนจำนวนสต็อก ใช้กับของที่รับเข้าหรือนับไปแล้ว',
        warn: rxNoPick ? 'เลือกสินค้าในร้านให้ครบ '+rxNoPick+' รายการ (หรือเอาเครื่องหมายถูกออก)' : (rxBad ? 'ใส่จำนวนแพ็ค ราคาแพ็ค และชิ้นต่อแพ็คให้ครบ' : ''), hasWarn: !!(rxNoPick || rxBad),
        goLabel: rxOk ? 'บันทึก '+rxOk+' รายการ' : 'บันทึก', goCls:'btn'+(rxGo ? '' : ' dis'),
        onStore:function(e){ setDoc({store:e.target.value}); }, onDate:function(e){ if (okYMD(e.target.value)) setDoc({date:e.target.value}); }, onNo:function(e){ setDoc({no:e.target.value}); },
        close:function(){ self.setState({rxOpen:false}); },
        clear:function(){ self.setState({rxDoc:{store:'Makro', date:TODAY, no:'', total:0}, rxLines:[], rxDupAck:false}); },
        add:function(){ self.setState({rxLines:(self.state.rxLines||[]).concat([{code:'', desc:'', qty:'1', packPrice:'', per:'1', pid:'', on:true}])}); },
        read:function(){ var rd = typeof window !== 'undefined' && window.__shopRead;
          if (!rd){ rxLoad(RX_SAMPLE); return; }
          rd('receipt', {}).then(function(doc){ if (doc) rxLoad(doc); }, function(err){ self.flash(err && err.message ? err.message : 'อ่านใบเสร็จไม่สำเร็จ'); }); },
        go:function(){ if (!rxGo){ self.flash(rx.warn || (rxd.store ? 'ยังไม่มีรายการให้บันทึก' : 'ใส่ชื่อร้าน')); return; }
          if (dupNo && !self.state.rxDupAck){ self.setState({rxDupAck:true}); self.flash(rx.dupText); return; }
          var st = self.state, sk = Object.assign({}, st.stock), add = [], rc = [], pcs = 0, n = 0, stamp = Date.now().toString(36);
          var memo = (rxd.store + (rxd.no ? ' '+String(rxd.no).trim() : '')).trim();
          (st.rxLines||[]).forEach(function(l, ix){ var q = Number(l.qty)||0, pp = Number(l.packPrice)||0, per = parseInt(l.per,10)||0;
            if (!l.on || !l.pid || !(q > 0 && pp > 0 && per > 0)) return;
            var unit = Math.round(pp / per * 100) / 100; n++;
            add.push({id:'k'+stamp+'_'+ix, pid:l.pid, date:rxd.date, cost:unit, store:rxd.store, code:String(l.code||'').trim(), desc:String(l.desc||'').replace(/\s+/g,' ').trim(), per:per, packPrice:pp, qty:q, no:String(rxd.no||'').trim()});
            if (stockMode){ var k = Math.round(q*per); sk[l.pid] = (sk[l.pid]||0) + k; pcs += k; rc.push({date:rxd.date, pid:l.pid, label:itemLabel(l.pid), qty:k, memo:memo, cost:unit}); } });
          var u = {costs: add.concat(st.costs||[]), rxOpen:false, rxDoc:null, rxLines:null, rxDupAck:false};
          if (stockMode){ u.stock = sk; u.receipts = rc.concat(st.receipts||[]); }
          self.setState(u);
          self.okFlash('บันทึกต้นทุนแล้ว', rxd.store+(rxd.no ? ' เลขที่ '+rxd.no : ''), '', null, n+' รายการ'+(stockMode ? ' รับเข้า '+pcs+' ชิ้น' : ' ไม่เปลี่ยนสต็อก')); }});
    }
    var cls = {open:false, notes:[], coins:[], chips:[], parts:[], moves:[]};
    if (s.clsShop){
      var csh = s.clsShop, isS = csh==='s', ccnt = s.clsCnt||{}, csum = 0, cany = false;
      var cSales = isS ? sToday.filter(function(x){ return (x.transfer||0) < sum([x]); }) : todayU.filter(function(x){ return !x.voided && x.transfer < sum([x]); });
      var cAmt = isS ? sCash : todayUT - todayUTr, cExp = isS ? dExp : cAmt;
      var cRow = function(d, coin){ var v = ccnt[d], has = v !== undefined && v !== '', n = has ? Math.max(0, parseInt(v,10)||0) : 0; if (has) cany = true; csum += n*d;
        return {den:d.toLocaleString(), swCls:'sw'+(coin?' c':''), swStyle:'background:'+DCOL[d], val: has ? v : '', sub: baht(n*d), subCls:'cz-sub'+(has?' on':''), aria:'จำนวน '+(coin ? 'เหรียญ ' : 'ธนบัตร ')+d+' บาท',
          on:function(e){ var c2 = Object.assign({}, self.state.clsCnt||{}); c2[d] = e.target.value; self.setState({clsCnt:c2}); },
          dec:function(){ var c2 = Object.assign({}, self.state.clsCnt||{}); c2[d] = String(Math.max(0, n-1)); self.setState({clsCnt:c2}); },
          inc:function(){ var c2 = Object.assign({}, self.state.clsCnt||{}); c2[d] = String(n+1); self.setState({clsCnt:c2}); }}; };
      var cNotes = [1000,500,100,50,20].map(function(d){ return cRow(d,0); }), cCoins = [10,5,1].map(function(d){ return cRow(d,1); });
      var cdiff = csum - cExp, cbad = cany && cdiff !== 0;
      var salesLbl = 'ขายเงินสดวันนี้ '+cSales.length+' รายการ';
      var parts = isS ? [{k: prevS ? 'ตั้งต้น (นับ '+thD2(dOpen.date)+')' : 'ตั้งต้น (จากสมุดเงินสด)', v:baht(dOpen.amt), cls:''}, {k:salesLbl, v:'+'+baht(cAmt), cls:''}, {k:'เงินออก', v:'−'+baht(outT), cls:outT ? 'out' : ''}, {k:'เงินเข้า', v:'+'+baht(inT), cls:inT ? 'in' : ''}]
                      : [{k:salesLbl, v:baht(cAmt), cls:''}];
      var moves = mvPre.map(function(m){ return {at:m.at, kind:m.kind, note:m.note||'', hasNote:!!m.note, amt:(m.dir==='out' ? '−' : '+')+baht(m.amt), amtCls:'mono cz-ma '+m.dir}; });
      var REAS = isS ? ['ทอนเงินผิด','ลืมบันทึกการขาย','ลืมบันทึกเงินเข้า/ออก','ไม่ทราบสาเหตุ'] : ['ทอนเงินผิด','ลืมบันทึกการขาย','ลูกค้าโอนแต่บันทึกเป็นเงินสด','ไม่ทราบสาเหตุ'];
      var forgot = cbad && s.clsReason === 'ลืมบันทึกเงินเข้า/ออก', needNote = cbad && s.clsReason === 'ไม่ทราบสาเหตุ', noteMiss = needNote && !(s.clsNote||'').trim();
      cls = {open:true, isS:isS, panelCls:'mpanel mmid mfix cz cnr '+csh, eyebrow:(isS ? 'ร้านเครื่องเขียน' : 'ร้านเครื่องแบบ')+' '+thDate(TODAY),
        expLabel: isS ? 'ควรมีในลิ้นชัก' : 'ควรมีในถุงเงินเครื่องแบบ', countLabel: isS ? 'นับเงินในลิ้นชัก' : 'นับเงินในถุงเครื่องแบบ',
        askOpen: isS && !prevS, openVal: s.dStartTyped !== undefined ? s.dStartTyped : (dOpen.amt ? String(dOpen.amt) : ''),
        onOpen: function(e){ var raw = e.target.value.replace(/[^0-9.]/g,''), n = Math.max(0, Math.round(parseFloat(raw)||0)); self.setState({dStartTyped:raw, dStart:{date: (self.state.dStart && self.state.dStart.date) || TODAY, amt:n}}); },
        exp:baht(cExp), parts:parts, moves:moves, noMoves:!moves.length, addMove:openMv('out', '', 'cls'), owe:!!owe, oweTxt:oweTxt, sum:baht(csum),
        notes:cNotes, coins:cCoins, wait:!cany, ok:cany && cdiff===0, bad:cbad, stCls:'cz-st '+(!cany ? 'wait' : (cdiff===0 ? 'ok' : 'bad')),
        stTitle: !cany ? 'ยังไม่ได้นับ' : (cdiff===0 ? 'ตรงพอดี' : (cdiff<0 ? 'ขาด ' : 'เกิน ')+baht(Math.abs(cdiff))),
        stSub: !cany ? 'กรอกจำนวนที่นับได้ในแต่ละช่อง' : (cdiff===0 ? 'นับได้ '+baht(csum)+(isS ? ' ใช้เป็นเงินตั้งต้นพรุ่งนี้' : '') : 'นับได้ '+baht(csum)+' ควรมี '+baht(cExp)),
        whyTitle:(cdiff<0 ? 'เงินขาด ' : 'เงินเกิน ')+baht(Math.abs(cdiff))+' เกิดจากอะไร',
        chips:REAS.map(function(r){ return {label:r, cls:s.clsReason===r ? 'on' : '', pick:function(){ self.setState({clsReason:r}); }}; }),
        forgot:forgot, unknown:needNote, hint: forgot ? 'บันทึกรายการที่ลืม แล้วยอดจะคำนวณใหม่' : (needNote ? 'บันทึกเป็นเงินขาด/เกิน พรุ่งนี้เริ่มจากยอดที่นับได้' : (s.clsReason ? 'ใส่หมายเหตุเพิ่มได้ถ้ามี' : 'เลือกสาเหตุก่อนปิดยอด')),
        notePh: needNote ? 'หมายเหตุ (ต้องใส่) เช่น เงินทอนที่ไม่ได้บันทึกก่อนหน้านี้' : 'บันทึกเพิ่มเติม (ไม่บังคับ)',
        note:s.clsNote||'', onNote:function(e){ self.setState({clsNote:e.target.value}); },
        btnLabel: cbad ? (needNote ? 'ปิดยอดและบันทึกเงิน'+(cdiff<0 ? 'ขาด' : 'เกิน') : 'ปิดยอดพร้อมบันทึกส่วนต่าง') : (!isS && cany ? 'ปิดยอดและคัดลอกยอดนำส่ง' : 'ปิดยอด'),
        btnCls:'btn'+((!cany || (cbad && (!s.clsReason || forgot || noteMiss))) ? ' dis' : ''),
        close:function(){ self.setState({clsShop:null}); },
        go:function(){ var st = self.state; if (!cany){ self.flash('กรอกจำนวนที่นับได้ก่อน'); return; } if (cbad && !st.clsReason){ self.flash('เลือกสาเหตุของส่วนต่างก่อน'); return; }
          if (forgot){ self.flash('บันทึกเงินเข้า/ออกที่ลืมก่อน แล้วยอดจะคำนวณใหม่'); return; } if (noteMiss){ self.flash('ใส่หมายเหตุก่อน'); return; }
          var rec = {date:TODAY, at:nowHM(), shop:csh, opening: isS ? dOpen.amt : 0, sales:cAmt, out: isS ? outT : 0, in: isS ? inT : 0, expected:cExp, counted:csum, diff:cdiff, reason: cdiff ? st.clsReason : '', note: cdiff ? (st.clsNote||'') : '', by: DATA.myName};
          self.setState({closes:[rec].concat(st.closes||[]), clsShop:null, clsCnt:{}, clsReason:'', clsNote:''});
          if (!isS) self.setState({cpv:{k:'u', date:TODAY}});
          else self.okFlash('ปิดยอดแล้ว', baht(csum), 'คัดลอกยอดวันนี้', function(){ self.setState({toastOk:null, cpv:{k:'s', date:TODAY}}); }, (cdiff ? (cdiff<0 ? 'ขาด ' : 'เกิน ')+baht(Math.abs(cdiff))+' ' : '')+'พรุ่งนี้เริ่มที่ '+baht(csum)); }};
    }
    // money in/out of the stationery drawer
    var mvp = {open:false, kinds:[]};
    if (s.mv){
      var mm = s.mv, mIn = mm.dir==='in';
      var KO = ['นำส่งผู้บริหาร','สำรองจ่าย','ยืมชั่วคราว','ส่งทั้งลิ้นชัก (สิ้นภาคเรียน)'], KI = ['เบิกคืนสำรองจ่าย','คืนเงินที่ยืม','อื่นๆ'];
      var HINT = {'นำส่งผู้บริหาร':'ใส่เงินในถุงนำส่ง แล้วให้ผู้บริหาร', 'สำรองจ่าย':'จ่ายไปก่อนบันทึกอนุมัติ เมื่ออนุมัติแล้วให้บันทึก "เบิกคืนสำรองจ่าย"',
        'ยืมชั่วคราว':'เช่น ยืมเงินไปสมทบจ่ายเงินอุดหนุน แล้วนำมาคืนภายหลัง', 'ส่งทั้งลิ้นชัก (สิ้นภาคเรียน)':'ส่งเงินทั้งหมดให้ผู้บริหาร ภาคเรียนถัดไปเริ่มที่ 0 บาท',
        'เบิกคืนสำรองจ่าย': oweAdv ? 'สำรองจ่ายที่ยังค้างคืน '+baht(oweAdv)+' ได้คืนหลังบันทึกอนุมัติ' : 'ไม่มีสำรองจ่ายที่ค้างคืน', 'คืนเงินที่ยืม': oweLoan ? 'เงินที่ยืมไปยังค้างคืน '+baht(oweLoan) : 'ไม่มีเงินยืมที่ค้างคืน', 'อื่นๆ':'ใส่หมายเหตุว่าเงินมาจากไหน'};
      var isAll = mm.kind==='ส่งทั้งลิ้นชัก (สิ้นภาคเรียน)', mAmt = isAll ? dNow : (parseInt(mm.amt,10)||0);
      var mNeed = mm.kind==='อื่นๆ' || mm.kind==='ยืมชั่วคราว', mNoteMiss = mNeed && !(mm.note||'').trim(), over = !mIn && mAmt > dNow;
      var mOk = !!mm.kind && mAmt > 0 && !mNoteMiss && !over;
      var setMv = function(p){ self.setState({mv:Object.assign({}, self.state.mv, p)}); };
      mvp = {open:true, outCls:'segb'+(!mIn ? ' on' : ''), inCls:'segb'+(mIn ? ' on' : ''),
        setOut:function(){ setMv({dir:'out', kind:''}); }, setIn:function(){ setMv({dir:'in', kind:''}); },
        kinds:(mIn ? KI : KO).map(function(k){ return {label:k, cls:mm.kind===k ? 'on' : '', pick:function(){ setMv({kind:k}); }}; }),
        hint: HINT[mm.kind] || 'เลือกรายการด้านบน', hasHint:true, afterLbl: over ? 'หลังบันทึก (เงินไม่พอ)' : 'หลังบันทึก', isAll:isAll, notAll:!isAll, allAmt:baht(dNow),
        amt:mm.amt||'', onAmt:function(e){ setMv({amt:e.target.value}); }, note:mm.note||'', onNote:function(e){ setMv({note:e.target.value}); },
        notePh: mNeed ? 'หมายเหตุ (ต้องใส่)' : 'หมายเหตุ (ไม่บังคับ)',
        now:baht(dNow), after:baht(dNow + (mIn ? mAmt : -mAmt)), afterCls:'mono'+(over ? ' neg' : ''), over:over,
        btnCls:'btn'+(mOk ? '' : ' dis'), btnLabel: mIn ? 'บันทึกเงินเข้า' : 'บันทึกเงินออก',
        close:function(){ self.setState({mv:null}); },
        go:function(){ if (!mm.kind){ self.flash('เลือกรายการก่อน'); return; } if (mAmt <= 0){ self.flash('ใส่จำนวนเงินก่อน'); return; } if (over){ self.flash('เงินในลิ้นชักมีไม่พอ'); return; } if (mNoteMiss){ self.flash('ใส่หมายเหตุก่อน'); return; }
          var st = self.state, rec = {id:'m'+Date.now(), date:TODAY, at:nowHM(), dir:mm.dir, kind:mm.kind, amt:mAmt, note:(mm.note||'').trim(), after:!!cS, by: DATA.myName};
          self.setState({dMoves:[rec].concat(st.dMoves||[]), mv:null});
          self.okFlash(mIn ? 'บันทึกเงินเข้าแล้ว' : 'บันทึกเงินออกแล้ว', baht(mAmt), '', null, rec.kind+(rec.note ? ' '+rec.note : ''), '', function(){ self.setState({dMoves:(self.state.dMoves||[]).filter(function(x){ return x.id !== rec.id; })}); }); }};
    }
    // demand counts since each size was last restocked (cancelled deliveries ignored)
    var LASTRC = {};
    s.receipts.forEach(function(r){ var b = r.batch && s.batches[r.batch]; if (b && b.voided) return;
      var k = r.date+' '+((b && b.at) || '00:00'); if (!LASTRC[r.pid] || k > LASTRC[r.pid]) LASTRC[r.pid] = k; });
    var DMD = {};
    var dmdOpen = function(d){ return !LASTRC[d.pid] || (d.date+' '+(d.time||'00:00')) > LASTRC[d.pid]; };
    (s.demand||[]).forEach(function(d){ if (d.dropped || !dmdOpen(d)) return; var o = DMD[d.pid] = DMD[d.pid] || {n:0, sub:0, lost:0}; o.n++; if (d.got) o.sub++; else o.lost++; });
    var sinceLabel = function(pid){ return LASTRC[pid] ? ' ตั้งแต่รับเข้าครั้งล่าสุด ('+thD2(LASTRC[pid].slice(0,10))+')' : ' (ยังไม่มีประวัติรับเข้า)'; };
    var whoOf = function(d){ var nm = d.code && s.names[d.code], cl = d.code ? self.classFor(d.code, TODAY) : null;
      return {who: isOwner ? (nm || d.name || ('รหัส '+d.code)) : (d.code ? 'รหัส '+d.code : (d.name || 'ไม่ระบุ')), cls: cl || ''}; };
    var withWho = function(d){ return !!(d.code || d.name); };
    var live = function(d){ return !d.dropped && !d.fulfilled && !d.released; };
    var resvUntil = function(d){ return LASTRC[d.pid] ? addDays(LASTRC[d.pid].slice(0,10), 7) : null; };
    var arrived = (s.demand||[]).filter(function(d){ return live(d) && withWho(d) && !dmdOpen(d); })
      .sort(function(x,y){ return (x.date+x.time).localeCompare(y.date+y.time); });
    var RESV = {};
    arrived.forEach(function(d){ var r = RESV[d.pid] = RESV[d.pid] || []; if (r.length < (s.stock[d.pid]||0)) r.push(d); });
    var resvFor = function(pid, code){ return (RESV[pid]||[]).filter(function(d){ return !code || d.code !== code; }).length; };
    var isHeld = function(d){ return (RESV[d.pid]||[]).indexOf(d) >= 0; };
    var readyList = arrived.filter(function(d){ return !d.notified && isHeld(d); });
    var heldList = arrived.filter(function(d){ return d.notified && isHeld(d); });
    var staleCut = addDays(TODAY, -120);
    var waitingList = (s.demand||[]).filter(function(d){ return live(d) && withWho(d) && dmdOpen(d); });
    var setD = function(id, patch, msg){ self.setState({demand: self.state.demand.map(function(x){ return x.id===id ? Object.assign({}, x, patch) : x; })}); if (msg) self.flash(msg); };
    var pInfo = function(pid){ var p = PMAP[pid]; return Object.assign({pname:p.name, psize: p.size ? '#'+p.size : '', giCls:'gico gi-'+(p.shop==='u' ? p.tone : p.cat)+gx(p.name)}, iconFlags(p.icon, p), sFlags(p.icon, p)); };
    var waitRow = function(d){ var w = whoOf(d), stale = dmdOpen(d) && (d.confirmed || d.date) < staleCut;
      return Object.assign(pInfo(d.pid), {who:w.who, cls:w.cls || (d.code ? 'รหัส '+d.code : 'ไม่มีรหัส'), item:itemLabel(d.pid), whoLine: w.who+(w.cls ? '\u2003'+w.cls : (d.code ? ', รหัส '+d.code : '')), asked: 'ขอ '+thShort(d.date), subTxt: d.got ? 'ได้ '+(PMAP[d.got].size ? '#'+PMAP[d.got].size : PMAP[d.got].name)+' ไปก่อน' : '', hasExtra: !!(d.got || isHeld(d) || asksOf(d).length > 1),
        gotTag: d.got ? 'ได้ '+(PMAP[d.got].size ? '#'+PMAP[d.got].size : PMAP[d.got].name)+' ไปก่อน' : 'ยังไม่ได้ซื้อของ',
        gotCls: d.got ? 'dtag' : 'dtag amber', date: 'ขอเมื่อ '+thD2(d.date), askN: asksOf(d).length, multi: asksOf(d).length > 1, askLabel: 'ถาม '+asksOf(d).length+' ครั้ง', askCls: 'dtag askb'+(asksOf(d).length >= 3 ? ' hot' : ''), openAsks: function(){ self.setState({askHist:d.id}); }, openItem: function(){ self.openItemFromWait(d.pid); }, hiCls: s.waitHi === d.pid ? ' whi' : '', canStu: isOwner && !!(d.code && s.names[d.code]), noStu: !(isOwner && d.code && s.names[d.code]), openStu: function(){ if (d.code && s.names[d.code]) self.setState({stuPop:d.code}); },
        resvText: isHeld(d) ? 'จองของไว้แล้ว' : '', hasResv: isHeld(d),
        stale: stale && isOwner, cardCls:'wrow cnr '+PMAP[d.pid].shop+(stale ? ' stale' : '')+(s.waitHi === d.pid ? ' whi' : ''), canAct: isOwner,
        done: function(){ setD(d.id, {notified:TODAY}, 'แจ้ง '+w.who+' แล้ว (จองของไว้จนกว่าจะมารับของ)'); },
        collect: function(){ var p0 = PMAP[d.pid], key = p0.shop === 'u' ? 'cartU' : 'cartS', c = {}; c[d.pid] = 1; var ok = Object.assign({}, self.state.resvOk); ok[d.pid] = true;
          var u = {page: p0.shop === 'u' ? 'sellU' : 'sellS', sSel: p0.grp || null, dockOpen:true, waitOpen:false, stuPop:null, resvOk:ok, codeInput: d.code || '', q:'', searchOpen:false}; u[key] = c; self.setState(u); if (window.scrollTo) window.scrollTo(0,0);
          self.flash('เพิ่ม '+itemLabel(d.pid)+' ลงตะกร้าแล้ว บันทึกการขายเมื่อรับเงิน'); },
        release: function(){ setD(d.id, {released:TODAY}, 'ยกเลิกการจองของ '+w.who+' แล้ว'); },
        keep: function(){ setD(d.id, {confirmed:TODAY}, 'ยืนยันว่ายังต้องการ'); },
        drop: function(){ setD(d.id, {dropped:TODAY}, 'เอาออกจากรายการรอแล้ว'); }}); };
    var byClass = function(list){ var g = [], m = {};
      list.forEach(function(d){ var k = whoOf(d).cls || 'ไม่ทราบชั้น'; if (!m[k]){ m[k] = {cls:k, rows:[]}; g.push(m[k]); } m[k].rows.push(waitRow(d)); });
      return g.sort(function(x,y){ return x.cls.localeCompare(y.cls,'th'); }); };
    var shopOrd = function(d){ return PMAP[d.pid] && PMAP[d.pid].shop === 's' ? 1 : 0; };
    var byShop = function(list){ return list.slice().sort(function(a,b){ return shopOrd(a) - shopOrd(b); }); };
    var wq = (s.waitQ||'').trim().toLowerCase(), wshop = s.waitShop || 'all';
    var wfl = function(d){ if (wshop !== 'all' && PMAP[d.pid].shop !== wshop) return false; if (!wq) return true; var w = whoOf(d);
      return [itemLabel(d.pid), w.who, w.cls, d.code||'', d.name||''].join(' ').toLowerCase().indexOf(wq) >= 0; };
    var fReady = byShop(readyList.filter(wfl)), fHeld = byShop(heldList.filter(wfl)), fWaiting = byShop(waitingList.filter(wfl));
    var segIco = function(list, names){ return list.map(function(k, i){ if (names[i]) k['i_'+names[i]] = true; k.cls += ' segic'; return k; }); };
    var tileOf = function(list){ return list.map(function(k){ k.cls = k.cls.replace('segb', 'ftile').replace(' segic', ''); return k; }); };
    var splitB = function(list, sh){ var n = list.filter(function(d){ return PMAP[d.pid].shop === sh; }).length; return {n:String(n), cls:'wsb '+sh+(n ? '' : ' off')}; };
    // term stats: what was asked for most this term
    var termStart = '2026-05-16', tmap = {}, torder = [];
    (s.demand||[]).forEach(function(d){ if (d.dropped || d.date < termStart) return; var p0 = PMAP[d.pid]; if (!p0) return;
      if (!tmap[p0.name]){ tmap[p0.name] = {name:p0.name, total:0, sz:{}, shop:p0.shop}; torder.push(p0.name); }
      var key = p0.size ? '#'+p0.size : p0.name; var na = asksOf(d).filter(function(a){ return a.date >= termStart; }).length || 1; tmap[p0.name].sz[key] = (tmap[p0.name].sz[key]||0) + na; tmap[p0.name].total += na; });
    var TERMP = {}; (s.demand||[]).forEach(function(d){ if (d.dropped) return; var na = asksOf(d).filter(function(a){ return a.date >= termStart; }).length; if (na) TERMP[d.pid] = (TERMP[d.pid]||0) + na; });
    var termRows = torder.map(function(n){ return tmap[n]; }).sort(function(x,y){ return y.total - x.total; }).map(function(r){
      return {name:r.name, total:r.total+' ครั้ง', sizes: Object.keys(r.sz).sort(function(a,b){ return r.sz[b]-r.sz[a]; }).map(function(k){ return k+' ×'+r.sz[k]; }).join(', '), cls:'trow cnr '+r.shop}; });
    // suggested order quantity: sold since last restock + unmet requests − stock on hand
    var sugg = function(pid){
      var since = LASTRC[pid] || '0000', sold = 0;
      s.sales.forEach(function(x){ if ((x.date+' '+x.time) <= since) return; x.items.forEach(function(i){ if (i.pid === pid) sold += i.qty; }); });
      var unmet = DMD[pid] ? DMD[pid].n : 0, have = s.stock[pid]||0, q = Math.max(0, sold + unmet - have);
      return {q:q, sold:sold, unmet:unmet, have:have, since: LASTRC[pid] ? thD2(LASTRC[pid].slice(0,10)) : '', text: 'ควรสั่ง ~'+q+' ชิ้น', why: 'ขายไป '+sold+' + ถามหา '+unmet+' − มีอยู่ '+have+(LASTRC[pid] ? ' (ตั้งแต่รับเข้า '+thD2(LASTRC[pid].slice(0,10))+')' : '')}; };
    var wantedOut = Object.keys(DMD).filter(function(k){ return PMAP[k] && (s.stock[k]||0) <= 0; });
    var lowRows = PRODUCTS.filter(function(p){ return isLow(p.id); })
      .map(function(p){ var st = s.stock[p.id], wk = (pace[p.id]||0)/4, dleft = daysLeft(p.id);
        var tot = st + (p.shop === 's' ? packOf(p.id).room : 0); return Object.assign(pInfoT(p.id), {pid:p.id, shop:p.shop, left:tot, days:'เหลือ '+tot, dCls:'dleft a', meta: wk > 0 ? 'ขายสัปดาห์ละ ~'+(Math.round(wk*10)/10)+(dleft <= 14 ? ', หมดใน ~'+dleft+' วัน' : '') : 'ขายสัปดาห์ละ ~0'}); })
      .sort(function(x,y){ return (x.shop===y.shop ? 0 : (x.shop==='u' ? -1 : 1)) || x.left - y.left; });
    var alerts = [
      {key:'ready', tone:'g', count:readyList.length, label:'ของมาแล้ว รอแจ้ง', note: readyList.length ? whoOf(readyList[0]).who+': '+itemLabel(readyList[0].pid) : 'ไม่มีรายการ', go:function(){ self.setState({waitOpen:true, waitTab:'ready', bellOpen:false}); }},
      {key:'low', tone:'a', count:lowRows.length, label:'ใกล้หมด', note:'ควรสั่งของเพิ่ม', go:function(){ self.setState({lowOpen:true, bellOpen:false}); }},
      {key:'want', tone:'r', count:wantedOut.length, label:'ถูกถามหาแต่หมด', note: wantedOut.length ? itemLabel(wantedOut[0])+' ×'+DMD[wantedOut[0]].n : 'ไม่มีรายการ', go:function(){ self.go('stock',{stockFilter:'want', bellOpen:false}); }},
      {key:'price', tone:'n', count:zeroCount, label:'ยังไม่ตั้งราคา', note:'ขายไม่ได้จนกว่าจะใส่ราคา', go:function(){ self.go('stock',{stockShop:'u', stockFilter:'zero', bellOpen:false}); }}
    ].map(function(a){ a.cls = 'atile '+a.tone+(a.count ? '' : ' off'); a.ncls = 'nrow'+(a.count ? '' : ' off'); a.rcls = 'arw '+a.tone+(a.count ? '' : ' off'); a.icls = 'nnum '+a.tone; return a; });
    alerts.forEach(function(a){ a.num = String(a.count); });
    var bellAlerts = (bkDue ? [{key:'backup', tone:'r', count:1, num:'!', label:'ถึงเวลาสำรองข้อมูล', note:'สำรองล่าสุด '+bkLast+'\u2003'+bkDays+' วันก่อน', ncls:'nrow urgent', icls:'nnum r', go:function(){ self.go('settings', {bellOpen:false}); setTimeout(function(){ var el = document.getElementById('bkcard'); if (el) el.scrollIntoView({behavior:'smooth', block:'start'}); }, 80); }}] : []).concat(alerts);
    var bellN = bellAlerts.filter(function(a){ return a.count > 0; }).length;
    var bell = {n:String(bellN), has: bellN > 0, label: bellN+' เรื่อง', cls:'bell'+(s.bellOpen ? ' open' : '')+(bkDue ? ' urgent' : ''), open: !!s.bellOpen,
      toggle:function(){ self.setState({bellOpen: !self.state.bellOpen}); }, close:function(){ self.setState({bellOpen:false}); }};
    var lowGroups = [['เครื่องแบบ', function(r){ return r.shop === 'u'; }], ['เครื่องเขียน', function(r){ return r.shop === 's'; }]]
      .map(function(g){ return {title:g[0], rows: lowRows.filter(g[1])}; }).filter(function(g){ return g.rows.length; });
    var lowPop = {open: !!s.lowOpen, groups: lowGroups, empty: !lowRows.length, close:function(){ self.setState({lowOpen:false}); },
      draft:function(){ self.setState({lowOpen:false}); self.go('stock',{memoOpen:true}); }};


    // ---------- wanted-size popup ----------
    var want = {open:false, tiles:[], sizes:[], alts:[]};
    var wp = s.wantPop && PMAP[s.wantPop], wf = s.wantFor && PMAP[s.wantFor];
    var wcode = (s.wantCode||'').trim(), wNameFound = wcode && s.names[wcode], wCls = wcode ? self.classFor(wcode, TODAY) : null;
    if (wp){
      var dm = DMD[wp.id];
      want = {open:true, isOut:true, isFor:false, title:itemLabel(wp.id)+' หมด',
        sub: (dm ? 'ถูกถามหาแล้ว '+dm.n+' ครั้ง'+sinceLabel(wp.id)+' ' : '')+'จดไว้ช่วยตัดสินใจว่าควรสั่งไซส์ไหนเพิ่ม',
        tiles:[], alts:[], hasTiles:false, hasAlts:false,
        code: s.wantCode || '', nameVal: s.wantName || '', found: !!wNameFound, notFound: !!wcode && !wNameFound,
        foundText: wNameFound ? (isOwner ? wNameFound : 'พบในรายชื่อ')+(wCls ? '\u2003'+wCls : '') : '',
        whoHint: wcode || s.wantName ? 'จะบันทึกไว้ แจ้งนักเรียนได้เมื่อของมา' : 'ไม่บังคับ (ใส่ไว้เพื่อแจ้งนักเรียนเมื่อของมา)'};
      if (wp.shop === 'u'){
        var sib = PRODUCTS.filter(function(p){ return p.shop==='u' && p.name===wp.name; }).sort(function(a,b){ return szKey(a.size)-szKey(b.size); });
        var wi = sib.indexOf(wp), lo = [], hi = [];
        for (var a1 = wi-1; a1 >= 0 && lo.length < 2; a1--) if (s.stock[sib[a1].id] > 0 && s.prices[sib[a1].id]) lo.unshift(sib[a1]);
        for (var a2 = wi+1; a2 < sib.length && hi.length < 2; a2++) if (s.stock[sib[a2].id] > 0 && s.prices[sib[a2].id]) hi.push(sib[a2]);
        var wt = function(p, me){ var st0 = s.stock[p.id]||0;
          return {size:p.size, stock: me ? 'ที่ต้องการ' : 'เหลือ '+st0, price: me ? 'หมด' : baht(s.prices[p.id]), cls:'sztile t-'+p.tone+(me ? ' exact out' : ' near')+(!me && isLow(p.id) ? ' low' : ''),
            add: me ? function(){} : function(){ self.takeInstead(wp.id, p.id); }}; };
        var bl = {size:'', stock:'', price:'', cls:'sztile blank', add:function(){}};
        want.tiles = [0,1].map(function(k){ var q0 = lo[k - (2 - lo.length)]; return q0 ? wt(q0,false) : bl; }).concat([wt(wp,true)]).concat([0,1].map(function(k){ return hi[k] ? wt(hi[k],false) : bl; }));
        want.hasTiles = lo.length + hi.length > 0;
      } else {
        want.alts = PRODUCTS.filter(function(p){ return p.shop==='s' && p.cat===wp.cat && p.id!==wp.id && !offS[p.id] && s.stock[p.id] > 0 && s.prices[p.id]; }).slice(0,4)
          .map(function(p){ return {label:p.name, cls:'chip', pick:function(){ self.takeInstead(wp.id, p.id); }}; });
        want.hasAlts = want.alts.length > 0;
      }
      want.noAlt = !want.hasTiles && !want.hasAlts;
    } else if (wf){
      var cur = s.cartWant && s.cartWant[wf.id];
      want = {open:true, isOut:false, isFor:true, title:'ลูกค้าอยากได้ไซส์ไหน?', sub:'ได้ '+itemLabel(wf.id)+' ไปแทน — เลือกไซส์ที่ต้องการจริง บันทึกกับนักเรียนในช่องด้านบนตอนกดบันทึกการขาย',
        sizes: PRODUCTS.filter(function(p){ return p.shop==='u' && p.name===wf.name && p.id!==wf.id; }).sort(function(a,b){ return szKey(a.size)-szKey(b.size); }).map(function(p){
          var st0 = s.stock[p.id]||0;
          return {label:'#'+p.size, sub: st0 > 0 ? 'เหลือ '+st0 : 'หมด', cls:'chip szchip'+(cur===p.id ? ' on' : ''), pick:function(){ var cw = Object.assign({}, self.state.cartWant); cw[wf.id] = p.id; self.setState({cartWant:cw, wantFor:null}); self.flash('จดไว้: ลูกค้าต้องการ '+itemLabel(p.id)); }}; }),
        hasCur: !!cur, clear:function(){ var cw = Object.assign({}, self.state.cartWant); delete cw[wf.id]; self.setState({cartWant:cw, wantFor:null}); }};
    }

    // ---------- sell ----------
    var shop = s.page==='sellS' ? 's' : 'u';
    var cartKey = shop==='u' ? 'cartU' : 'cartS';
    var cart = s[cartKey];
    var cartIds = Object.keys(cart).filter(function(id){ return cart[id] > 0; });
    // vault items (state.subs) can be sold here too: they sit in their own cart and are saved to the vault, never to the shop's sales
    var vCart = shop === 's' ? (s.cartV||{}) : {}, vRows = (s.subs||[]).filter(function(x){ return vCart[x.id] > 0; });
    var vTotal = vRows.reduce(function(a, x){ return a + vCart[x.id]*x.price; }, 0), vQty = vRows.reduce(function(a, x){ return a + vCart[x.id]; }, 0);
    var setV = function(id, d){ var x = (self.state.subs||[]).filter(function(y){ return y.id === id; })[0], c = Object.assign({}, self.state.cartV||{}), n = (c[id]||0) + d;
      if (!x || n > (x.left||0)){ self.flash('สต็อกไม่พอ'); return; } if (n <= 0) delete c[id]; else c[id] = n; self.setState({cartV:c}); };
    var total = cartIds.reduce(function(a,id){ return a+cart[id]*s.prices[id]; },0) + vTotal;
    // right click (or long-press menu) on an item card takes one back out of the cart
    var rmOne = function(pid){ return function(e){ if (window.matchMedia && !window.matchMedia('(hover: hover)').matches) return; if (e && e.preventDefault) e.preventDefault(); if ((self.state[cartKey]||{})[pid] > 0){ setCart(pid, -1); } }; };
    var setCart = function(id, delta){
      var c = Object.assign({}, self.state[cartKey]);
      var next = (c[id]||0) + delta;
      if (next > self.state.stock[id]){ self.flash('สต็อกไม่พอ'); return; }
      if (delta > 0 && !(self.state.resvOk||{})[id] && next > (self.state.stock[id]||0) - resvFor(id, (self.state.codeInput||'').trim())){ self.setState({resvAsk:id}); return; }
      var wasEmpty = Object.keys(c).filter(function(k){ return c[k] > 0; }).length === 0;
      if (next <= 0) delete c[id]; else c[id] = next;
      var nowEmpty = Object.keys(c).filter(function(k){ return c[k] > 0; }).length === 0;
      var upd = {}; upd[cartKey] = c;
      self.setState(upd);
    };
    var code = (s.codeInput||'').trim();
    var curCls = code ? this.classFor(code, TODAY) : null;
    var allCls = {};
    Object.keys(s.names).forEach(function(c){ var k = self.classFor(c,'9999-12-31'); if (k) allCls[k] = 1; });
    var classOptions = Object.keys(allCls).sort().map(function(k){ return {v:k}; });
    var clIn = (s.classInput||'').trim();
    var nameOptions = Object.keys(s.names).filter(function(c){ var k = self.classFor(c,'9999-12-31')||''; return !clIn || k.indexOf(clIn)===0; }).map(function(c){ return {v:s.names[c], c:self.classFor(c,'9999-12-31')||''}; }).sort(function(a,b){ return a.v.localeCompare(b.v,'th'); });
    var pickF = function(list, cur, kind){ var q = (cur||'').trim(), exact = list.some(function(o){ return o.v === q; });
      return list.filter(function(o){ return !q || exact || o.v.indexOf(q) >= 0; }).map(function(o){ return {v:o.v, sub:o.c||'', hasSub:!!o.c, cls:'cbopt'+(o.v===q ? ' on' : ''), pick:function(){ if (kind==='c') self._onClass({target:{value:o.v}}); else self._onName({target:{value:o.v}}); self.setState({pickOpen:null}); }}; }); };
    var pickC = pickF(classOptions, s.classInput, 'c'), pickN = pickF(nameOptions, s.nameInput, 'n');
    var pick = {classOpen: s.pickOpen==='c', nameOpen: s.pickOpen==='n', anyOpen: !!s.pickOpen, classOpts: pickC, nameOpts: pickN, classNone: !pickC.length, nameNone: !pickN.length,
      openC: function(){ self.setState({pickOpen:'c'}); }, openN: function(){ self.setState({pickOpen:'n'}); }, close: function(){ self.setState({pickOpen:null}); }};
    var lookup = {
      empty: !code,
      hint: !code && !(s.nameInput||'').trim(),
      noMatch: !code && !!(s.nameInput||'').trim(),
      found: !!(code && curCls),
      inactive: !!(code && !curCls && s.names[code]),
      notFound: !!(code && !curCls && !s.names[code]),
      name: s.names[code] || '', cls: curCls || ''
    };
    var prevSet = {}, prevList = [];
    if (code){
      s.sales.filter(function(x){ return x.code===code; }).sort(function(a,b){ return (b.date+b.time).localeCompare(a.date+a.time); }).forEach(function(x){
        x.items.forEach(function(i){ if (!prevSet[i.pid]){ prevSet[i.pid] = true; prevList.push(itemLabel(i.pid)); } });
      });
    }
    lookup.prevText = prevList.length ? 'เคยซื้อ: '+prevList.join(', ') : 'ยังไม่เคยซื้อ';
    lookup.full = lookup.name+'\u2003'+lookup.cls+'\u2003'+lookup.prevText;
    if (!code){ lookup.dockText = 'ยังไม่ได้กรอกรหัสนักเรียน (ช่องด้านบน)'; lookup.dockCls = 'lookup warn'; }
    else if (lookup.found){ lookup.dockText = lookup.name+'\u2003'+lookup.cls+'\u2003รหัส '+code; lookup.dockCls = 'lookup ok'; }
    else if (lookup.inactive){ lookup.dockText = lookup.name+', รหัส '+code+' (ไม่อยู่ในรายชื่อ)'; lookup.dockCls = 'lookup off'; }
    else { lookup.dockText = 'รหัส '+code+(s.nameInput ? '\u2003'+s.nameInput : '')+'\u2003ยังไม่มีในรายชื่อ'; lookup.dockCls = 'lookup warn'; }
    lookup.dockLk = (lookup.dockCls||'lookup off').replace('lookup','lk');
    var bdDate = (isOwner && s.sellDate && s.sellDate < TODAY) ? s.sellDate : null, SD = bdDate || TODAY;
    var todayShop = s.sales.filter(function(x){ return x.date===SD && x.shop===shop; });
    var bd = (function(){
      var WD = ['อา.','จ.','อ.','พ.','พฤ.','ศ.','ส.'], wd = function(iso){ return WD[new Date(iso+'T00:00:00').getDay()]; };
      var recent = []; for (var k = 1; recent.length < 6 && k < 20; k++){ var d = addDays(TODAY, -k); if (new Date(d+'T00:00:00').getDay() !== 0) recent.push(d); }
      var cnt = function(d){ return s.sales.filter(function(x){ return x.date === d && x.shop === shop; }); };
      var dayClose = bdDate ? (s.closes||[]).filter(function(c){ return c.date === bdDate && c.shop === shop; })[0] : null;
      var cartNow = s[shop==='u' ? 'cartU' : 'cartS'] || {}, cartT = Object.keys(cartNow).reduce(function(a, id){ return a + (cartNow[id]||0)*(s.prices[id]||0); }, 0);
      var rc = (s.bdRcpt||'').trim(), dup = rc ? s.sales.filter(function(x){ return x.shop === shop && x.rcpt === rc; })[0] : null;
      var sellers = []; s.sales.forEach(function(x){ if (x.seller && sellers.indexOf(x.seller) < 0) sellers.push(x.seller); });
      var ds = bdDate ? cnt(bdDate) : [];
      return {can: isOwner, on: !!bdDate, off: !bdDate, chipCls:'bdchip'+(bdDate ? ' on' : ''), chipLabel: bdDate ? 'ย้อนหลัง '+wd(bdDate)+' '+thD2(bdDate) : 'วันนี้ '+thD2(TODAY),
        pickOpen: !!s.bdPick, open: function(){ self.setState({bdPick: !self.state.bdPick}); }, close: function(){ self.setState({bdPick:false}); },
        days: recent.map(function(d){ var n = cnt(d); return {label: wd(d)+' '+thD2(d), sub: n.length ? n.length+' รายการ' : 'ยังไม่มีรายการ', cls:'bdday'+(d === bdDate ? ' on' : ''), pick: function(){ self.setState({sellDate:d, bdPick:false, bdDupOk:false}); }}; }),
        today: function(){ self.setState({sellDate:null, bdPick:false, bdRcpt:'', bdTime:'', bdDupOk:false}); },
        dateMax: addDays(TODAY, -1), dateVal: bdDate || '', onDate: function(e){ var v = e.target.value; if (okYMD(v) && v < TODAY) self.setState({sellDate:v, bdPick:false, bdDupOk:false}); },
        dayFull: bdDate ? wd(bdDate)+' '+thDate(bdDate) : '', dayWord: bdDate ? thShort(bdDate) : 'วันนี้', tag: bdDate ? 'ย้อนหลัง '+thD2(bdDate) : '',
        dayNote: bdDate ? (ds.length ? 'วันนั้นมี '+ds.length+' รายการ '+baht(sum(ds)) : 'วันนั้นยังไม่มีรายการ')+' '+(dayClose ? 'ปิดยอดแล้ว '+dayClose.at+' น.' : 'ยังไม่ปิดยอด') : '',
        rcpt: s.bdRcpt||'', onRcpt: function(e){ self.setState({bdRcpt:e.target.value, bdDupOk:false}); }, time: s.bdTime||'', onTime: function(e){ self.setState({bdTime:e.target.value}); },
        seller: s.bdSeller||'', onSeller: function(e){ self.setState({bdSeller:e.target.value}); }, sellers: sellers.map(function(n){ return {name:n}; }),
        warn: !!(dup || (dayClose && cartT)), dupTxt: dup ? 'ใบเสร็จเลขที่ '+rc+' บันทึกแล้ว ('+thD2(dup.date)+' '+itemsText(dup)+')' : '', hasDup: !!dup,
        closedTxt: dayClose && cartT ? 'วันนั้นปิดยอดแล้ว ยอดที่ควรมี'+(shop==='u' ? 'ในถุงเครื่องแบบ' : 'ในลิ้นชัก')+'วันนั้นจะเพิ่ม '+baht(cartT) : '', hasClosed: !!(dayClose && cartT)};
    })();
    var todayTr = todayShop.reduce(function(a,x){ return a+x.transfer; },0);
    var tally = {cash: baht(sum(todayShop)-todayTr), transfer: baht(todayTr), total: baht(sum(todayShop)), count: todayShop.length, trVal: shop === 's' ? '฿0' : baht(todayTr), trCls: 'tst tstr'+(shop === 's' ? ' off' : ''), trTitle: shop === 's' ? 'เครื่องเขียนรับเงินสดเท่านั้น' : 'โอน'};

    var uView = (function(){
      if (shop !== 'u') return {groups:[], hints:[], hasHint:false, sel:{tiles:[]}, paneCls:'uwrap'};
      var stuName = code ? (s.names[code]||'') : '', stuCls = code ? (curCls||self.classFor(code,'9999-12-31')||'') : '';
      var sg = /^(ด\.ญ\.|เด็กหญิง|นางสาว|น\.ส\.)/.test(stuName) ? 'girl' : (/^(ด\.ช\.|เด็กชาย|นาย)/.test(stuName) ? 'boy' : '');
      var sl = stuCls ? (/^อ/.test(stuCls) ? 'kg' : 'primary') : '';
      var fits = function(p){ if (!sg && !sl) return true; var lv = p.groups.indexOf('kg') >= 0 ? 'kg' : 'primary'; return (!sl || lv===sl) && (!sg || p.gender===sg || p.gender==='both'); };
      var closed = s.uClosed || {};
      var mkTile = function(p){
        var st = s.stock[p.id], price = s.prices[p.id], out = st <= 0, dis = out || !price, qty = cart[p.id]||0;
        return {size:p.size, price: price?baht(price):'ไม่มีราคา', stockLabel: out?'หมด':'เหลือ '+st,
          stockCls:'tstock'+(out?' out':(isLow(p.id)?' low':'')), cls:'st t-'+p.tone+(dis?' dis':'')+(out?' sold':'')+(prevSet[p.id]?' prev':'')+(qty?' inq':'')+(s.jumpHi===p.id?' jhi':''), jhi: s.jumpHi===p.id, prev: !!prevSet[p.id], disabledStr: dis?'true':'false',
          aria: itemLabel(p.id)+' '+(price?baht(price):'ยังไม่ตั้งราคา')+' '+(out?'หมด':'เหลือ '+st),
          qty:qty, hasQty:qty>0, resv: resvFor(p.id, code), hasResv: resvFor(p.id, code) > 0,
          add:function(){ if (out){ self.setState({wantPop:p.id, wantFor:null, wantCode:self.state.codeInput||'', wantName:''}); return; } if (dis){ self.flash('ยังไม่ตั้งราคา ตั้งได้ที่หน้าสต็อก'); return; } setCart(p.id, 1); }, rm: rmOne(p.id)};
      };
      var byName = {}, order = [];
      PRODUCTS.forEach(function(p){ if (p.shop !== 'u') return; if (!byName[p.name]){ byName[p.name] = {name:p.name, p:p, prods:[]}; order.push(p.name); } byName[p.name].prods.push(p); });
      var mine = order.filter(function(n){ return fits(byName[n].p); }), others = order.filter(function(n){ return !fits(byName[n].p); });
      var selName = s.uSel && byName[s.uSel] ? s.uSel : (mine[0] || order[0]);
      var mkItem = function(n){ var g = byName[n], q = g.prods.reduce(function(a,p){ return a+(cart[p.id]||0); },0), on = n===selName;
        return Object.assign({name:n, giCls:'gico gi-'+g.p.tone+gx(n), qty:q, hasQty:q>0, cls:'uitem'+(on?' on':''), cur: on?'true':'false', pick:function(){ self.setState({uSel:n, uSheet:true}); }}, iconFlags(g.p.icon, g.p)); };
      var setClosed = function(k, v){ var c = Object.assign({}, self.state.uClosed||{}); c[k] = v; try { localStorage.setItem('uClosed', JSON.stringify(c)); } catch(e){} self.setState({uClosed:c}); };
      var mkGroup = function(k, title, names, defClosed){ var isClosed = closed[k] != null ? closed[k] : defClosed;
        return {title:title, count:String(names.length), open:!isClosed, exp: isClosed?'false':'true', wrapCls:'ugrp'+(isClosed?' closed':'')+(k==='other'?' other':''), items:names.map(mkItem), toggle:function(){ setClosed(k, !isClosed); }}; };
      var groups = [['top','เสื้อ'],['bottom','ท่อนล่าง'],['set','ชุดเต็มตัว']].map(function(c){ return mkGroup(c[0], c[1], mine.filter(function(n){ return byName[n].p.part===c[0]; }), false); }).filter(function(g){ return g.items.length; });
      if (others.length) groups.push(mkGroup('other', 'อื่นๆ', others, true));
      var hints = []; if (sg) hints.push({v: sg==='girl' ? 'หญิง' : 'ชาย'}); if (sl) hints.push({v: sl==='kg' ? 'อนุบาล' : 'ประถม'});
      var sg0 = byName[selName];
      var sel = Object.assign({name:selName, giCls:'gico gi-'+sg0.p.tone+gx(selName), tiles: sg0.prods.map(mkTile)}, iconFlags(sg0.p.icon, sg0.p));
      return {groups:groups, hints:hints, hasHint: hints.length > 0, sel:sel, paneCls:'uwrap'+(s.uSheet?' open':''), close:function(){ self.setState({uSheet:false}); }};
    })();
    var sView = (function(){
      if (shop !== 's') return {groups:[], sel:{tiles:[], gOpts:[], lOpts:[]}, paneCls:'uwrap'};
      var GI = {'สมุด':'notebook','เครื่องเขียน':'pencil','บัตร':'cardsleeve','วอกเกิ้ล':'wogscout','ผ้าพันคอ':'scarf','หมวก':'cap','เข็ม':'guidepin','เชือก':'rope'};
      var byG = {}; PRODUCTS.forEach(function(p){ if (p.shop === 's' && p.grp && !offS[p.id]) (byG[p.grp] = byG[p.grp] || []).push(p); });
      var hasV = (s.subs||[]).length > 0, isV = hasV && s.sSel === '__vault';
      var selName = isV ? '__vault' : (s.sSel && byG[s.sSel] ? s.sSel : 'เครื่องเขียน');
      var closed = s.sClosed || {};
      var mkItem = function(n){ var ps = byG[n] || [], q = ps.reduce(function(a,p){ return a+(cart[p.id]||0); },0), on = n===selName;
        return Object.assign({name:n, giCls:'gico gi-'+(ps[0] ? ps[0].cat : 'write'), qty:q, hasQty:q>0, cls:'uitem'+(on?' on':''), cur: on?'true':'false', pick:function(){ self.setState({sSel:n, sSheet:true}); }}, sFlags(GI[n])); };
      var groups = [['gen','ทั่วไป',['สมุด','เครื่องเขียน','บัตร']],['scout','ลูกเสือ-เนตรนารี',['วอกเกิ้ล','ผ้าพันคอ','หมวก','เข็ม','เชือก']]].map(function(g){
        var isClosed = !!closed[g[0]];
        return {title:g[1], count:String(g[2].length), open:!isClosed, exp: isClosed?'false':'true', wrapCls:'ugrp'+(isClosed?' closed':''), items:g[2].map(mkItem),
          toggle:function(){ var c = Object.assign({}, self.state.sClosed||{}); c[g[0]] = !isClosed; self.setState({sClosed:c}); }};
      });
      if (hasV) groups.push({title:'Vault', count:'1', open:!closed.vault, exp: closed.vault ? 'false' : 'true', wrapCls:'ugrp'+(closed.vault ? ' closed' : ''),
        items:[{name:'เงินอุดหนุน', giCls:'gico gi-write', icoM:icoStyle('vault'), qty:vQty, hasQty:vQty > 0, cls:'uitem'+(isV ? ' on' : ''), cur: isV ? 'true' : 'false', pick:function(){ self.setState({sSel:'__vault', sSheet:true}); }}],
        toggle:function(){ var c = Object.assign({}, self.state.sClosed||{}); c.vault = !c.vault; self.setState({sClosed:c}); }});
      if (isV){
        var vIco = function(n){ return /กบเหลา/.test(n) ? 'sharpener' : /ยางลบ/.test(n) ? 'eraser' : /แฟ้ม/.test(n) ? 'file' : /กล่อง/.test(n) ? 'box' : 'pencil'; };
        var vTiles = s.subs.map(function(x){ var out = !(x.left > 0), q = vCart[x.id]||0;
          return {name:x.name, sub:x.brand, hasSub:!!x.brand, price:baht2(x.price), stockLabel: out ? 'หมด' : 'เหลือ '+x.left, stockCls:'tstock'+(out ? ' out' : (x.left <= (x.bought||0)/3 ? ' low' : '')), disabledStr: out ? 'true' : 'false', wrapCls:'sti'+(out ? ' out' : '')+(q ? ' inq' : ''), giCls:'gico gi-write', icoM:icoStyle(vIco(x.name)),
            noQty: q === 0, hasQty: q > 0, qty:q, inc:function(){ setV(x.id, 1); }, dec:function(){ setV(x.id, -1); }, aria: x.name+' '+baht2(x.price)+' '+(out ? 'หมด' : 'เหลือ '+x.left), add:function(){ if (out){ self.flash(x.name+' หมดแล้ว'); return; } setV(x.id, 1); },
            rm:function(e){ if (window.matchMedia && !window.matchMedia('(hover: hover)').matches) return; if (e && e.preventDefault) e.preventDefault(); if ((self.state.cartV||{})[x.id] > 0) setV(x.id, -1); }}; });
        return {groups:groups, sel:{name:'Vault', giCls:'gico gi-write', icoM:icoStyle('vault'), tiles:vTiles, sections:[{hasHead:false, tiles:vTiles}], none:false, hasFil:false, gOpts:[], lOpts:[]}, paneCls:'uwrap'+(s.sSheet ? ' open' : ''), close:function(){ self.setState({sSheet:false}); }, canSort:false, sortOpen:function(){}};
      }
      var prods = byG[selName] || [], fg = s.sFG || '', fl = s.sFL || '';
      var uniq = function(k){ var o = {}; prods.forEach(function(p){ if (p[k]) o[p[k]] = 1; }); return Object.keys(o).length; }, hasG = uniq('sg') > 1, hasL = uniq('lv') > 1;
      var vis = prods.slice();
      var rk = function(p){ return (p.sg==='m'?0:(p.sg==='f'?1:2))*10 + (p.lv==='สามัญ'?0:(p.lv==='สำรอง'?1:2)); };
      vis = vis.map(function(p,i){ return [p,i]; }).sort(function(x,y){ return rk(x[0])-rk(y[0]) || x[1]-y[1]; }).map(function(x){ return x[0]; });
      var tiles = vis.map(function(p){
        var st = s.stock[p.id], price = s.prices[p.id], out = st <= 0, dis = out || !price, qty = cart[p.id]||0, nm = p.short || p.name;
        return Object.assign({_sg:p.sg, name:nm, sub:p.sub, hasSub:!!p.sub, price: price?baht(price):'ไม่มีราคา', stockLabel: out?'หมด':'เหลือ '+st,
          stockCls:'tstock'+(out?' out':(isLow(p.id)?' low':'')), disabledStr: dis?'true':'false', wrapCls:'sti'+(out?' out':(dis?' dis':''))+(qty?' inq':''), giCls:'gico gi-'+p.cat+(p.sg==='m'?' gm':(p.sg==='f'?' gf':'')), noQty: qty===0,
          inc:function(){ setCart(p.id, 1); }, dec:function(){ setCart(p.id, -1); },
          aria: p.name+' '+(price?baht(price):'ยังไม่ตั้งราคา')+' '+(out?'หมด':'เหลือ '+st), qty:qty, hasQty:qty>0,
          add:function(){ if (out){ self.setState({wantPop:p.id, wantFor:null, wantCode:'', wantName:''}); return; } if (dis){ self.flash('ยังไม่ตั้งราคา ตั้งได้ที่หน้าสต็อก'); return; } setCart(p.id, 1); }, rm: rmOne(p.id)}, sFlags(p.icon, p));
      });
      var opt = function(list, cur, key){ return list.map(function(o){ var on = cur===o[0]; return {label:o[1], cls:'sfb'+(on?' on':''), pr: on?'true':'false', mark:o[2]||'', hasMark:!!o[2], markCls:'sfm '+(o[3]||''),
        pick:function(){ var u = {}; u[key] = on ? '' : o[0]; self.setState(u); }}; }); };
      var secs = [];
      if (hasG && tiles.length >= 4){ [['m','ลูกเสือ','♂'],['f','เนตรนารี','♀'],['','ทั้งสองแบบ','']].forEach(function(g){ var ts = tiles.filter(function(t){ return t._sg === g[0]; }); if (ts.length) secs.push({hasHead:true, title:g[1], mark:g[2], markCls:'sfm '+(g[0]||'n'), count:ts.length+' แบบ', tiles:ts}); }); }
      else secs.push({hasHead:false, tiles:tiles});
      var sel = Object.assign({name:selName, giCls:'gico gi-'+(prods[0] ? prods[0].cat : 'write'), tiles:tiles, sections:secs, none: tiles.length===0,
        hasFil: hasG || hasL, hasG:hasG, hasL:hasL, filOn: !!((hasG && fg) || (hasL && fl)),
        gOpts: opt([['m','ลูกเสือ','♂','m'],['f','เนตรนารี','♀','f']], fg, 'sFG'), lOpts: opt([['สามัญ','สามัญ'],['สำรอง','สำรอง']], fl, 'sFL'),
        clearFil: function(){ self.setState({sFG:'', sFL:''}); }}, sFlags(GI[selName]));
      return {groups:groups, sel:sel, paneCls:'uwrap'+(s.sSheet?' open':''), close:function(){ self.setState({sSheet:false}); }, canSort: s.role === 'owner' && prods.length > 1, sortOpen:function(){ self.setState({soGrp:selName}); }};
    })();
    var stuBig = window.innerWidth >= 1700;
    var sell = {
      stuTop: shop==='u' && !stuBig, stuSide: shop==='u' && stuBig,
      isU: shop==='u',
      title: shop==='u' ? 'ขายเครื่องแบบ' : 'ขายเครื่องเขียน',
      note: shop==='u' ? 'กรอกรหัสนักเรียนทุกครั้ง' : 'ขายเงินสด ไม่บันทึกข้อมูลนักเรียน',
      isS: shop==='s',
      chips: [['all','ทั้งหมด'],['student','ชุดนักเรียน'],['pe','ชุดพละ']].map(function(c){
        return {label:c[1], cls:'chip'+(c[0]==='all'?' all':'')+(s.uFilter===c[0]?' on':''), pick:function(){ self.setState({uFilter:c[0]}); }};
      }),
      showParts: true,
      pChips: [['top','ท่อนบน'],['bottom','ท่อนล่าง']].map(function(c){
        var on = s.pFilter===c[0], dis = (s.lFilter||'all')==='kg';
        return {label:c[1], cls:'chip sub'+(on?' on':'')+(dis?' dis':''), pressed: on?'true':'false', pick:function(){
          if (dis){ self.flash('ท่อนบน/ท่อนล่างใช้ได้เฉพาะประถม'); return; }
          self.setState(on ? {pFilter:'all'} : {pFilter:c[0], lFilter:'primary'});
        }};
      }),
      lChips: [['all','ทั้งหมด'],['primary','ประถม'],['kg','อนุบาล']].map(function(c){
        return {label:c[1], cls:'chip'+(c[0]==='all'?' all':'')+((s.lFilter||'all')===c[0]?' on':''), pick:function(){
          var pf = self.state.pFilter || 'all';
          if (c[0] !== 'primary') pf = 'all';
          self.setState({lFilter:c[0], pFilter:pf});
        }};
      }),
      gChips: [['all','ทั้งหมด'],['boy','ชาย'],['girl','หญิง']].map(function(c){
        return {label:c[1], cls:'chip'+(c[0]==='all'?' all':'')+(s.gFilter===c[0]?' on':''), pick:function(){ self.setState({gFilter:c[0]}); }};
      }),
      ucols: (function(){
        var vis = PRODUCTS.filter(function(p){
          if (p.shop !== 'u' || !p.groups) return false;
          var lvl = p.groups.indexOf('kg') >= 0 ? 'kg' : 'primary';
          var lf = s.lFilter || 'all';
          return (s.uFilter==='all' || p.groups.indexOf(s.uFilter) >= 0) && (lf==='all' || lvl===lf) && (s.gFilter==='all' || p.gender===s.gFilter || p.gender==='both');
        });
        var mkTile = function(p){
          var st = s.stock[p.id], price = s.prices[p.id], out = st <= 0, dis = out || !price, qty = cart[p.id]||0;
          return {size:p.size, price: price?baht(price):'ไม่มีราคา', stockLabel: out?'หมด':'เหลือ '+st,
            stockCls:'tstock'+(out?' out':(isLow(p.id)?' low':'')), cls:'st t-'+p.tone+(dis?' dis':'')+(out?' sold':'')+(prevSet[p.id]?' prev':''), prev: !!prevSet[p.id], disabledStr: dis?'true':'false',
            aria: itemLabel(p.id)+' '+(price?baht(price):'ยังไม่ตั้งราคา')+' '+(out?'หมด':'เหลือ '+st),
            qty:qty, hasQty:qty>0, resv: resvFor(p.id, code), hasResv: resvFor(p.id, code) > 0,
            add:function(){ if (out){ self.setState({wantPop:p.id, wantFor:null, wantCode:self.state.codeInput||'', wantName:''}); return; } if (dis){ self.flash(out?'สินค้าหมด':'ยังไม่ตั้งราคา ตั้งได้ที่หน้าสต็อก'); return; } setCart(p.id, 1); }, rm: rmOne(p.id)};
        };
        return [['top','เสื้อ','shirt'],['bottom','ท่อนล่าง','pants'],['set','ชุดเต็มตัว','set']].map(function(c){
          var groups = [], byName = {};
          vis.filter(function(p){ return p.part===c[0]; }).forEach(function(p){
            if (!byName[p.name]){ byName[p.name] = Object.assign({name:p.name, giCls:'gico gi-'+p.tone+gx(p.name), tiles:[]}, iconFlags(p.icon, p)); groups.push(byName[p.name]); }
            byName[p.name].tiles.push(mkTile(p));
          });
          return Object.assign({key:c[0], title:c[1], groups:groups}, iconFlags(c[2]));
        }).filter(function(c){ return c.groups.length && (!s.pFilter || s.pFilter==='all' || s.pFilter===c.key); });
      })(),
      sCols: [['write','เขียนและลบ','pencil'],['paper','สมุดและบัตร','book'],['tools','ลูกเสือและเนตรนารี','scissors']].map(function(c){
        var tiles = PRODUCTS.filter(function(p){ return p.shop==='s' && p.cat===c[0] && !offS[p.id]; }).map(function(p){
          var st = s.stock[p.id], price = s.prices[p.id], out = st <= 0, dis = out || !price, qty = cart[p.id]||0;
          return Object.assign({name:p.name, price: price?baht(price):'ไม่มีราคา', stockLabel: out?'หมด':'เหลือ '+st,
            stockCls:'tstock'+(out?' out':(isLow(p.id)?' low':'')), cls:'st t-'+p.cat+(dis?' dis':'')+(out?' sold':''), disabledStr: dis?'true':'false', wrapCls:'sti'+(out?' out':(dis?' dis':''))+(qty?' inq':''), giCls:'gico gi-'+p.cat, noQty: qty===0, inc:function(){ setCart(p.id, 1); }, dec:function(){ setCart(p.id, -1); },
            aria: p.name+' '+(price?baht(price):'ยังไม่ตั้งราคา')+' '+(out?'หมด':'เหลือ '+st), qty:qty, hasQty:qty>0,
            add:function(){ if (out){ self.setState({wantPop:p.id, wantFor:null, wantCode:self.state.codeInput||'', wantName:''}); return; } if (dis){ self.flash(out?'สินค้าหมด':'ยังไม่ตั้งราคา ตั้งได้ที่หน้าสต็อก'); return; } setCart(p.id, 1); }, rm: rmOne(p.id)}, sFlags(p.icon, p));
        });
        return Object.assign({title:c[1], giCls:'gico gi-'+c[0], tiles:tiles}, sFlags(c[2]));
      }),
      cart: cartIds.map(function(id){
        var wnt = shop==='u' && s.cartWant && s.cartWant[id];
        var P0 = PMAP[id], sized = shop==='u' && !!P0.size, sib = sized ? PRODUCTS.filter(function(q){ return q.shop==='u' && q.name===P0.name && q.size; }).map(function(q){ return q.id; }) : [];
        var swap = function(pid){ if (pid === id){ self.setState({cartPick:null}); return; }
          var c = Object.assign({}, self.state[cartKey]), q = c[id]||0, room = (self.state.stock[pid]||0) - (c[pid]||0), mv = Math.min(q, room);
          if (mv <= 0){ self.flash(itemLabel(pid)+' หมด'); return; }
          if (mv < q){ c[id] = q - mv; self.flash('#'+PMAP[pid].size+' มีแค่ '+room+' ชิ้น ย้ายให้ '+mv+' ชิ้น'); } else delete c[id];
          c[pid] = (c[pid]||0) + mv;
          var upd = {cartPick:null}; upd[cartKey] = c;
          if (mv === q && self.state.cartWant && self.state.cartWant[id]){ var cw = Object.assign({}, self.state.cartWant); if (cw[id] !== pid) cw[pid] = cw[id]; delete cw[id]; upd.cartWant = cw; }
          self.setState(upd); };
        return {name:itemLabel(id), pname:P0.name, size: sized ? '#'+P0.size : '', sized:sized, plain:!sized, unit:baht(s.prices[id])+' / ชิ้น',
          zbCls:'zb btn'+(s.cartPick===id ? ' on' : ''), pickOpen: s.cartPick===id, pickStyle: s.cartPickPos ? 'left: '+s.cartPickPos.l+'px; top: '+s.cartPickPos.t+'px; width: '+s.cartPickPos.w+'px'+(s.cartPickPos.dn ? '; transform: none' : '') : '',
          openPick:function(e){ if (self.state.cartPick===id){ self.setState({cartPick:null}); return; }
            var r = e && e.currentTarget ? e.currentTarget.getBoundingClientRect() : {left:16, top:400}, vw = document.documentElement.clientWidth || window.innerWidth, w = vw <= 760 ? vw - 32 : Math.min(400, sib.length*64 + 22), dn = r.top < 340;
            var l = Math.max(16, Math.min(r.left - 14, vw - (vw > 760 ? 24 : 16) - w));
            self.setState({cartPick:id, cartPickPos:{l:Math.round(l), t:Math.round(dn ? r.bottom + 8 : r.top - 8), w:Math.round(w), dn:dn}}); }, closePick:function(){ self.setState({cartPick:null}); },
          opts: sib.map(function(pid){ var so = s.stock[pid]||0, inCart = (pid===id ? 0 : (cart[pid]||0)), avail = so - inCart > 0 && s.prices[pid] > 0;
            var sold = !(so > 0 && s.prices[pid] > 0), isW = wnt === pid;
            return {size:'#'+PMAP[pid].size, stk: sold ? (isW ? 'ต้องการ' : 'หมด') : 'เหลือ '+so, stCls: avail && isLow(pid) ? 'low' : (isW ? 'want' : ''), tag: pid===id ? 'ในรายการ' : (inCart ? 'มีแล้ว '+inCart : ''), tgCls:'tg'+(pid===id ? ' rec' : ''),
              cls:'zc'+(pid===id ? ' on' : '')+(sold ? (isW ? ' wantz' : ' soldz') : (avail || pid===id ? '' : ' out')),
              pick:function(){ if (sold){ var cw = Object.assign({}, self.state.cartWant); if (cw[id] === pid) delete cw[id]; else cw[id] = pid; self.setState({cartWant:cw, cartPick:null}); return; } swap(pid); }}; }), qty:cart[id], sub:baht(cart[id]*s.prices[id]), inc:function(){ setCart(id,1); }, dec:function(){ setCart(id,-1); },
          hasWant: !!wnt, wantLabel: wnt ? 'ต้องการ #'+PMAP[wnt].size : '',
          wantOpen:function(){ self.setState({wantFor:id, wantPop:null}); }};
      }).concat(vRows.map(function(x){ return {name:x.name, pname:x.name, size:'', sized:false, plain:true, isV:true, unit:baht2(x.price)+' / '+x.unit, pickOpen:false, opts:[], qty:vCart[x.id], sub:baht2(vCart[x.id]*x.price), inc:function(){ setV(x.id, 1); }, dec:function(){ setV(x.id, -1); }, hasWant:false, wantLabel:''}; })),
      hasV: vRows.length > 0, vTag: 'Vault '+baht2(vTotal),
      hasCart: cartIds.length + vRows.length > 0, cartEmpty: cartIds.length + vRows.length === 0,
      total: baht(total),
      clear: function(){ var u = {}; u[cartKey] = {}; if (shop === 's') u.cartV = {}; self.setState(u); },
      save: function(){
        var st = self.state, c = st[cartKey], ids = Object.keys(c).filter(function(id){ return c[id] > 0; });
        var vIds = shop === 's' ? Object.keys(st.cartV||{}).filter(function(id){ return st.cartV[id] > 0; }) : [];
        if (!ids.length && !vIds.length){ self.flash('ยังไม่มีสินค้าในรายการ'); return; }
        var cd = shop==='u' ? (st.codeInput||'').trim() : '';
        if (shop==='u' && !cd){ self.flash('กรอกรหัสนักเรียนที่ช่องด้านบนก่อนบันทึก'); return; }
        var items = ids.map(function(id){ return {pid:id, qty:c[id], price:st.prices[id]}; });
        var tot = items.reduce(function(a,i){ return a+i.qty*i.price; },0);
        var isTr = shop==='u' && st.payMode==='transfer';
        var bdD = (st.role === 'owner' && st.sellDate && st.sellDate < TODAY) ? st.sellDate : null, rc0 = (st.bdRcpt||'').trim();
        if (bdD && !(st.bdSeller||'').trim()){ self.setState({dockOpen:true}); self.flash('ใส่ชื่อผู้ขายตามใบเสร็จก่อนบันทึก'); return; }
        if (bdD && rc0 && !st.bdDupOk && st.sales.some(function(x){ return x.shop === shop && x.rcpt === rc0; })){ self.setState({bdDupOk:true, dockOpen:true}); self.flash('ใบเสร็จเลขนี้บันทึกแล้ว ถ้าเป็นใบใหม่ แตะบันทึกอีกครั้ง'); return; }
        if (bdD && !okYMD(bdD)){ self.setState({sellDate:null}); self.flash('วันที่ย้อนหลังไม่ถูกต้อง เลือกวันใหม่อีกครั้ง'); return; }
        if (isTr && !st.transferTime && !bdD){ self.setState({dockOpen:true}); self.flash('กรอกเวลาที่โอนตามสลิปก่อนบันทึก'); return; }
        var tr = isTr ? tot : 0;
        var now = new Date(), time = String(now.getHours()).padStart(2,'0')+':'+String(now.getMinutes()).padStart(2,'0');
        // the vault part: saved on the vault items themselves
        var vTot = 0, vRec = {}, vShort = null, vStamp = Date.now().toString(36);
        vIds.forEach(function(id, i){ var x = (st.subs||[]).filter(function(y){ return y.id === id; })[0], n = st.cartV[id]; if (!x || (x.left||0) < n){ vShort = x ? x.name+' เหลือ '+(x.left||0) : 'ไม่พบสินค้าใน Vault'; return; }
          vTot += n*x.price; vRec[id] = {id:'v'+vStamp+i, date: bdD || TODAY, at: bdD ? (st.bdTime||'') : time, n:n, price:x.price, cost:x.cost, pay:'cash', by: bdD ? st.bdSeller.trim() : DATA.myName}; });
        if (vShort){ self.flash(vShort); return; }
        var vSell = function(list){ return list.map(function(x){ var r = vRec[x.id]; return r ? Object.assign({}, x, {left:(x.left||0) - r.n, sales:[r].concat(x.sales||[])}) : x; }); };
        var vBack = function(list){ return list.map(function(x){ var r = vRec[x.id]; return r && (x.sales||[]).some(function(y){ return y.id === r.id; }) ? Object.assign({}, x, {left:(x.left||0) + r.n, sales:x.sales.filter(function(y){ return y.id !== r.id; })}) : x; }); };
        if (!ids.length){
          self.setState({subs:vSell(st.subs), cartV:{}, bdRcpt:'', bdTime:'', bdDupOk:false, dockOpen:false});
          self.okFlash('บันทึกการขาย Vault แล้ว', baht2(vTot), 'ดูรายการ', function(){ self.setState({toastOk:null}); self.go('history'); self.setState({saleId:'vault:v'+vStamp}); }, 'เงินสด: เก็บแยกจากลิ้นชัก', '', function(){ self.setState({subs:vBack(self.state.subs), cartV:st.cartV}); self.okFlash('เลิกทำแล้ว', '', '', null, 'ของกลับมาอยู่ในตะกร้าให้แก้ต่อ', 'info'); });
          return;
        }
        var sale = {id:'n'+Date.now(), date:TODAY, time:time, shop:shop, code:cd, items:items, transfer:tr, transferTime: isTr ? st.transferTime : '', slip: isTr && st.trSlip ? st.trSlip.name : '', seller: DATA.myName, tempName: st.names[cd] ? '' : (st.nameInput||'')};
        if (bdD){ sale.date = bdD; sale.time = st.bdTime || ''; sale.seller = st.bdSeller.trim(); if (rc0) sale.rcpt = rc0; sale.backdated = {by:DATA.myName, at:thDate(TODAY)+' '+nowHM()}; }
        var stock = Object.assign({}, st.stock); items.forEach(function(i){ stock[i.pid] -= i.qty; });
        var flagged = shop==='u' && !self.classFor(cd, TODAY);
        var newDemand = shop==='u' ? ids.filter(function(id){ return st.cartWant && st.cartWant[id]; }).map(function(id){ return {id:'d'+Date.now()+id, date:TODAY, time:time, pid:st.cartWant[id], got:id, code:cd}; }) : [];
        items.forEach(function(i){ if (shop==='u' && st.cartWant && st.cartWant[i.pid]) i.wanted = st.cartWant[i.pid]; });
        var dm2 = st.demand; newDemand.forEach(function(e){ dm2 = addDemand(dm2, e); });
        if (cd) dm2 = dm2.map(function(d){ return (d.code === cd && !d.fulfilled && items.some(function(i){ return i.pid === d.pid; })) ? Object.assign({}, d, {fulfilled:TODAY}) : d; });
        var upd = {sales:[sale].concat(st.sales), stock:stock, bdRcpt:'', bdTime:'', bdDupOk:false, codeInput:'', classInput:'', nameInput:'', tempName:'', payMode:'cash', transferTime:'', trSlip:null, dockOpen:false, demand: dm2, resvOk:{}}; upd[cartKey] = {}; if (shop==='u') upd.cartWant = {}; if (vIds.length){ upd.subs = vSell(st.subs); upd.cartV = {}; }
        self.setState(upd); var upd2 = {};
        if (st.offline) upd2.pending = (st.pending||0) + 1;
        if (upd2.pending) self.setState(upd2);
        var nPcs = items.reduce(function(a,i){ return a+i.qty; },0), prevForm = {codeInput:st.codeInput, classInput:st.classInput, nameInput:st.nameInput, tempName:st.tempName, payMode:st.payMode, transferTime:st.transferTime, trSlip:st.trSlip, cartWant:st.cartWant, demand:st.demand};
        var undoSale = function(){ var s2 = self.state; if (!s2.sales.some(function(x){ return x.id === sale.id; })) return; var sk2 = Object.assign({}, s2.stock); items.forEach(function(i){ sk2[i.pid] += i.qty; });
          var u2 = Object.assign({}, prevForm, {sales: s2.sales.filter(function(x){ return x.id !== sale.id; }), stock: sk2}); u2[cartKey] = c; if (shop !== 'u'){ delete u2.cartWant; } if (vIds.length){ u2.subs = vBack(s2.subs); u2.cartV = st.cartV; } if (st.offline && s2.pending) u2.pending = s2.pending - 1; self.setState(u2);
          self.okFlash('เลิกทำแล้ว', '', '', null, 'คืนสต็อก '+nPcs+' ชิ้น ของกลับมาอยู่ในตะกร้าให้แก้ต่อ', 'info'); };
        self.okFlash(st.offline ? 'บันทึกในเครื่องแล้ว' : (bdD ? 'บันทึกย้อนหลัง '+thD2(bdD)+' แล้ว' : 'บันทึกการขายแล้ว'), baht(tot + vTot), 'ดูรายการ', function(){ self.setState({toastOk:null}); self.go('history'); self.setState({saleId:sale.id}); }, (isTr ? 'โอน '+sale.transferTime : (vTot ? 'ลิ้นชัก '+baht(tot)+', เก็บแยก Vault '+baht2(vTot) : 'เงินสด'))+(cd ? '\u2003'+(st.names[cd] || st.nameInput || 'รหัส '+cd) : '')+(flagged ? '\u2003ติดธง: รหัสยังไม่มีในรายชื่อ' : ''), '', undoSale);
      }
    };

    sell.ucolsEmpty = sell.isU && sell.ucols.length === 0;
    var cartQty = cartIds.reduce(function(a,id){ return a+cart[id]; },0) + vQty;
    sell.count = cartQty;
    sell.countCls = 'dcount'+(cartQty?'':' zero');
    var fitRows = window.innerWidth > 760 ? Math.max(2, Math.round(((s.dockDrag ? s.dockDrag.h : s.dockH) || 96) / 48)) : 2;
    var nRow = cartIds.length + vRows.length;
    sell.moreHint = nRow > fitRows ? 'เลื่อนดูอีก '+(nRow-fitRows)+' รายการ' : '';
    sell.summary = nRow ? cartIds.map(function(id){ return itemLabel(id)+' ×'+cart[id]; }).concat(vRows.map(function(x){ return x.name+' ×'+vCart[x.id]; })).join(', ') : 'ยังไม่มีสินค้า แตะสินค้าเพื่อเพิ่ม';
    var needsDetail = shop==='u' && !s.dockOpen && window.innerWidth < 1700;
    sell.primaryLabel = needsDetail ? 'ชำระเงิน' : 'บันทึกการขาย';
    sell.primary = needsDetail ? function(){
      if (!cartIds.length){ self.flash('ยังไม่มีสินค้าในรายการ'); return; }
      self.setState({dockOpen:true});
    } : sell.save;
    var FL = {u:{student:'ชุดนักเรียน', pe:'ชุดพละ'}, l:{primary:'ประถม', kg:'อนุบาล'}, p:{top:'ท่อนบน', bottom:'ท่อนล่าง'}, g:{boy:'ชาย', girl:'หญิง'}};
    var activePills = [];
    if (s.uFilter && s.uFilter!=='all') activePills.push({label:FL.u[s.uFilter], remove:function(){ self.setState({uFilter:'all'}); }});
    if (s.lFilter && s.lFilter!=='all') activePills.push({label:FL.l[s.lFilter], remove:function(){ self.setState({lFilter:'all', pFilter:'all'}); }});
    if (s.pFilter && s.pFilter!=='all') activePills.push({label:FL.p[s.pFilter], remove:function(){ self.setState({pFilter:'all'}); }});
    if (s.gFilter && s.gFilter!=='all') activePills.push({label:FL.g[s.gFilter], remove:function(){ self.setState({gFilter:'all'}); }});
    activePills.forEach(function(p){ p.aria = 'ลบตัวกรอง '+p.label; });
    var visibleCount = (sell.ucols||[]).reduce(function(a,c){ return a + c.groups.reduce(function(b,g){ return b + g.tiles.length; },0); },0);
    var payChips = [['cash','เงินสด'],['transfer','โอน']].map(function(c){
      return {label:c[1], cls:'segb'+(s.payMode===c[0]?' on':''), pick:function(){ self.setState({payMode:c[0]}); }};
    });

    // ---------- history (month > day > sale) ----------
    var allSales = s0.sales, vaultList = vaultSales(s0.subs), histSales = allSales.concat(vaultList);
    var hRange = s.hRange || 'all', hFrom = s.hFrom || '', hTo = s.hTo || '';
    var rng = hRange==='today' ? [TODAY, TODAY] : hRange==='7d' ? [addDays(TODAY,-6), TODAY] : hRange==='month' ? [TODAY.slice(0,8)+'01', TODAY] : hRange==='lastmonth' ? (function(){ var f = new Date(TODAY.slice(0,8)+'01T00:00:00'); f.setMonth(f.getMonth()-1); var a = f.toISOString().slice(0,10); return [a, addDays(TODAY.slice(0,8)+'01',-1)]; })() : hRange==='custom' ? [hFrom || '0000-01-01', hTo || '9999-12-31'] : null;
    var hShop = s.hShop || 'all', hq = (s.hQ||'').trim().toLowerCase(), hPay = s.hPay || 'all', hStuA = s.hStuSel || [], hSellerA = s.hSellerSel || [];
    var sellerNames = []; histSales.forEach(function(x){ if (sellerNames.indexOf(x.seller) < 0) sellerNames.push(x.seller); });
    var hList = histSales.filter(function(x){
      if (hShop !== 'all' && x.shop !== hShop) return false;
      if (rng && (x.date < rng[0] || x.date > rng[1])) return false;
      if (hPay === 'cash' && x.transfer > 0) return false;
      if (hPay === 'transfer' && !(x.transfer > 0)) return false;
      var un = self.isUnmatched(x);
      if (hStuA.length && !hStuA.some(function(k){ return k === 'has' ? !!(x.code && !un) : (k === 'unmatched' ? un : !x.code); })) return false;
      if (hSellerA.length && hSellerA.indexOf(x.seller) < 0) return false;
      if (hq){ var hay = [x.code, isOwner ? (s.names[x.code]||'') : '', x.tempName, x.seller, itemsText(x)].join(' ').toLowerCase(); if (hay.indexOf(hq) < 0) return false; }
      return true;
    }).sort(function(a,b){ return (b.date+b.time).localeCompare(a.date+a.time); });
    var hFiltering = !!(hq || rng || hPay !== 'all' || hStuA.length || hSellerA.length);
    var SHOPN = {u:'เครื่องแบบ', s:'เครื่องเขียน', v:'Vault'}, vOnly = hShop === 'v';
    var saleRow = function(x){
      var tot = saleTotal(x), un = self.isUnmatched(x), cl = x.code ? self.classFor(x.code, x.date) : null, v = !!x.voided;
      var who, whoSub;
      if (x.shop === 'v'){ who = 'ขายหน้าร้าน'; whoSub = 'เงินอุดหนุน'; }
      else if (x.shop === 's' && !x.code){ who = 'ขายหน้าร้าน'; whoSub = 'ไม่บันทึกนักเรียน'; }
      else if (!x.code){ who = 'ไม่ระบุนักเรียน'; whoSub = 'ไม่มีรหัสนักเรียน'; }
      else if (un){ who = 'รหัส '+x.code; whoSub = 'ยังไม่อยู่ในรายชื่อ'+(x.tempName ? '\u2003จดไว้: '+x.tempName : ''); }
      else if (isOwner){ who = s.names[x.code] || ('รหัส '+x.code); whoSub = 'รหัส '+x.code+(cl ? '\u2003'+cl : ''); }
      else { who = 'รหัส '+x.code; whoSub = cl || 'ในรายชื่อ'; }
      var tags = [];
      if (v) tags.push({label:'ยกเลิกแล้ว', cls:'dtag red'});
      if (x.shop === 'v') tags.push({label:'Vault', cls:'dtag vt'});
      if (x.transfer > 0 && x.transfer < tot) tags.push({label:'สด '+baht(tot-x.transfer)+', โอน '+baht(x.transfer), cls:'dtag'});
      else if (x.transfer > 0) tags.push({label:'โอน'+(x.transferTime ? ' '+x.transferTime : ''), cls:'dtag'});
      if (un && !v) tags.push({label:'รหัสยังไม่จับคู่', cls:'dtag amber'});
      if (x.log && x.log.length && !v) tags.push({label:'แก้ไขแล้ว', cls:'dtag grey'});
      if (x.backdated && !v) tags.push({label:'บันทึกย้อนหลัง'+(x.rcpt ? ' ใบเสร็จ '+x.rcpt : ''), cls:'dtag amber'});
      return {time:x.time, who:who, whoSub:whoSub, items:itemsText(x), tags:tags, total:(x.shop === 'v' ? baht2 : baht)(tot), shopLabel:SHOPN[x.shop], shopCls:'shoplbl '+x.shop,
        cls:'srow2 '+x.shop+(v ? ' void' : '')+(s.saleId === x.id ? ' sel' : ''), icoCls:'sico '+x.shop, isU:x.shop==='u', isS:x.shop==='s', isV:x.shop==='v', icoV:icoStyle('vault'), open:function(){ self.setState({saleId:x.id, saleEdit:null, saleVoidAsk:false}); }};
    };
    var THMF = ['มกราคม','กุมภาพันธ์','มีนาคม','เมษายน','พฤษภาคม','มิถุนายน','กรกฎาคม','สิงหาคม','กันยายน','ตุลาคม','พฤศจิกายน','ธันวาคม'];
    var THWD = ['อา.','จ.','อ.','พ.','พฤ.','ศ.','ส.'];
    var hMonths = [], mmap = {};
    hList.forEach(function(x){
      var mk = x.date.slice(0,7);
      if (!mmap[mk]){ var mp = mk.split('-').map(Number); mmap[mk] = {key:mk, title:THMF[mp[1]-1]+' '+(mp[0]+543), days:[], dmap:{}, n:0, t:0, vt:0}; hMonths.push(mmap[mk]); }
      var M = mmap[mk];
      if (!M.dmap[x.date]){ var dd = new Date(x.date+'T00:00:00'); M.dmap[x.date] = {key:x.date, title:THWD[dd.getDay()]+' '+thD2(x.date), sales:[], n:0, t:0, u:0, sv:0, cash:0, tr:0, pcs:0, vn:0, vt:0}; M.days.push(M.dmap[x.date]); }
      var D = M.dmap[x.date]; D.sales.push(x);
      if (x.shop === 'v'){ D.vn++; D.vt += saleTotal(x); M.vt += saleTotal(x); if (!vOnly) return; }
      if (!x.voided){ var tt = saleTotal(x); D.n++; D.t += tt; M.n++; M.t += tt; if (x.shop==='u') D.u += tt; else if (x.shop==='s') D.sv += tt; D.tr += (x.transfer||0); D.cash += tt - (x.transfer||0); D.pcs += x.items.reduce(function(a,i){ return a+i.qty; },0); }
    });
    var hKeys = hMonths.map(function(M){ return M.key; });
    var firstMonth = hMonths[0] && hMonths[0].key, firstDay = hList[0] && hList[0].date;
    hMonths = hMonths.map(function(M){
      var mo = (s.hMonths && M.key in s.hMonths) ? s.hMonths[M.key] : (hFiltering || M.key === firstMonth);
      return {title:M.title, sub:M.n+' รายการ'+(M.vt && !vOnly ? ', Vault '+baht2(M.vt) : ''), total:baht(M.t), isOpen:mo, chevCls:'hchev'+(mo ? ' up' : ''),
        toggle:function(){ var o = Object.assign({}, self.state.hMonths||{}); o[M.key] = !mo; self.setState({hMonths:o}); },
        days: M.days.map(function(D){
          var dop = (s.hDays && D.key in s.hDays) ? s.hDays[D.key] : (hFiltering || D.key === TODAY || D.key === firstDay);
          return {title:D.title, count:D.n+' รายการ'+(D.sales.length - (vOnly ? 0 : D.vn) > D.n ? ', ยกเลิก '+(D.sales.length - D.vn - D.n) : '')+(D.vn && !vOnly ? ', Vault '+D.vn : ''), total:baht(D.t), isOpen:dop, did:'hd-'+D.key, cls:'hday'+(dop ? ' open' : ''), chevCls:'hchev'+(dop ? ' up' : ''),
            hasU: D.u > 0, hasS: D.sv > 0, hasV: D.vn > 0, actCls:'brow cact hdact'+(D.u > 0 || D.sv > 0 ? '' : ' gone'), uTot:baht(D.u), sTot:baht(D.sv), vTot:baht2(D.vt), icoV:icoStyle('vault'),
            stats:'เงินสด '+baht(D.cash)+'\u2003โอน '+baht(D.tr)+'\u2003'+D.pcs+' ชิ้น'+(D.vn && !vOnly ? '\u2003Vault '+baht2(D.vt)+' (แยกยอด)' : ''),
            rows: D.sales.map(saleRow),
            toggle:function(){ var o = Object.assign({}, self.state.hDays||{}); o[D.key] = !dop; self.setState({hDays:o}); },
            copyU:function(){ self.setState({cpv:{k:'u', date:D.key}}); },
            copyS:function(){ self.setState({cpv:{k:'s', date:D.key}}); },
            xlsx:function(){ var bk = self.salesBook(D.sales.filter(function(x){ return x.shop !== 'v'; })), u = bk.bills.filter(function(b){ return b['ร้าน'] === 'เครื่องแบบ'; }), sv = bk.bills.filter(function(b){ return b['ร้าน'] !== 'เครื่องแบบ'; });
              self.makeFiles([{fmt:'xlsx', name:'รายงานประจำวัน '+thD2(D.key).replace(/\//g,'-'), sheets:[{name:'เครื่องแบบ', rows:u.length ? u : [{'หมายเหตุ':'ไม่มีการขาย'}], widths:BILLW}, {name:'เครื่องเขียน', rows:sv.length ? sv : [{'หมายเหตุ':'ไม่มีการขาย'}], widths:BILLW}, {name:'แยกสินค้า', rows:bk.rows, widths:ROWW}]}]); }};
        })};
    });
    hMonths.forEach(function(m){ m.cols = [{days:m.days}]; });
    // month calendar beside the list; a day opens in the list, a sale opens in the calendar's place
    var big = window.innerWidth >= 1700, hcalAt = hKeys.indexOf(s.hCalM) >= 0 ? hKeys.indexOf(s.hCalM) : 0, hcK = hKeys[hcalAt] || TODAY.slice(0,7), hcM = mmap[hcK] || {dmap:{}, n:0, t:0, days:[]};
    var hcal = (function(){
      var p = hcK.split('-').map(Number), last = new Date(p[0], p[1], 0).getDate(), cash = 0, tr = 0, mx = 0, u = {n:0, t:0}, v = {n:0, t:0}, w0 = {n:0, t:0}, wk = [1,2,3,4,5], cells = [];
      hcM.days.forEach(function(D){ cash += D.cash; tr += D.tr; mx = Math.max(mx, D.t); var w = new Date(D.key+'T00:00:00').getDay(); if (w === 6 && wk.indexOf(6) < 0) wk.push(6); if (w === 0 && wk.indexOf(0) < 0) wk.push(0);
        D.sales.forEach(function(x){ if (x.voided) return; var o = x.shop === 'u' ? u : x.shop === 'v' ? w0 : v; o.n++; o.t += saleTotal(x); }); });
      if (wk.indexOf(0) >= 0 && wk.indexOf(6) < 0) wk.push(6);
      wk.sort(function(a, b){ return (a||7) - (b||7); });
      for (var d = 1; d <= last; d++){
        var w = new Date(p[0], p[1]-1, d).getDay(), at = wk.indexOf(w); if (at < 0) continue;
        if (!cells.length) for (var g = 0; g < at; g++) cells.push({n:'', amt:'', cls:'hcc gap', sty:'', tip:'', off:'true', uCls:'', sCls:'', vCls:'', pick:function(){}});
        (function(key, n){
          var D = hcM.dmap[key], sold = D && D.n > 0, has = !!D;
          cells.push({n:n, amt: sold ? baht(D.t) : '', off: has ? 'false' : 'true', cls:'hcc'+(has ? '' : ' off')+(key === (s.hCalD || TODAY) ? ' on' : ''),
            sty: sold ? 'background: color-mix(in srgb, #1E2228 '+Math.round(4+(mx ? D.t/mx : 0)*22)+'%, #fff)' : '',
            uCls:'hcp'+(D && D.u > 0 ? ' u' : ''), sCls:'hcp'+(D && D.sv > 0 ? ' s' : ''), vCls:'hcp'+(D && D.vn > 0 ? ' v' : ''),
            tip: thDate(key)+(has ? ': เครื่องแบบ '+baht(D.u)+', เครื่องเขียน '+baht(D.sv)+(D.vn ? ', Vault '+baht2(D.vt) : '') : ': ไม่มีการขาย'),
            pick:function(){ if (!has) return; var om = Object.assign({}, self.state.hMonths||{}), od = Object.assign({}, self.state.hDays||{}); om[hcK] = true; od[key] = true;
              self.setState({hMonths:om, hDays:od, hCalD:key}); setTimeout(function(){ var el = document.getElementById('hd-'+key); if (el) el.scrollIntoView({behavior:'smooth', block:'start'}); }, 60); }});
        })(hcK+'-'+(d < 10 ? '0' : '')+d, d);
      }
      var step = function(k){ return function(){ var t = hKeys[hcalAt+k]; if (t) self.setState({hCalM:t}); }; };
      return {show: !(big && s.saleId && histSales.some(function(x){ return x.id === s.saleId; })), title: THMF[p[1]-1]+' '+(p[0]+543), cells:cells, gridCls:'hcalc c'+wk.length, heads: wk.map(function(w){ return {t:THWD[w]}; }),
        prev:step(1), next:step(-1), prevCls:'hcn'+(hKeys[hcalAt+1] ? '' : ' off'), nextCls:'hcn'+(hcalAt > 0 ? '' : ' off'),
        stats:[{l:'ยอดขาย', v:baht(hcM.t)}, {l:'เงินสด', v:baht(cash)}, {l:'โอน', v:baht(tr)}, {l:'รายการ', v:hcM.n}],
        shops:[{l:'เครื่องแบบ', n:u.n, v:baht(u.t)}, {l:'เครื่องเขียน', n:v.n, v:baht(v.t)}, {l:'Vault (แยกยอด)', n:w0.n, v:baht2(w0.t)}]};
    })();
    var dsh = {big:big, flat:!big};
    dsh.latest = allSales.filter(function(x){ return !x.voided; }).slice().sort(function(a, b){ var p = a.date+' '+a.time, q = b.date+' '+b.time; return p < q ? 1 : p > q ? -1 : 0; }).slice(0,6).map(function(x){
      var o = saleRow(x); return {t: x.date === TODAY ? x.time : thDate(x.date).split(' ').slice(0,2).join(' '), who: x.code ? o.who : o.items, amt:o.total, shop:o.shopLabel, dot:'dld '+x.shop,
        go:function(){ var od = {}, om = {}; od[x.date] = true; om[x.date.slice(0,7)] = true; self.go('history', {saleId:x.id, hDays:od, hMonths:om, hCalM:x.date.slice(0,7), hCalD:x.date}); }}; });
    dsh.none = !dsh.latest.length;
    var hPills = [];
    var chipSet = function(list, cur, key){ return list.map(function(c){ return {label:c[1], cls:'chip'+(c[0]==='all' ? ' all' : '')+(cur===c[0] ? ' on' : ''), pick:function(){ var o = {}; o[key] = c[0]; self.setState(o); }}; }); };
    var mkMulti = function(id, list, sel, key, allLabel, unit){ var on = function(v){ return sel.indexOf(v) >= 0; };
      return {label: !sel.length ? allLabel : (sel.length <= 2 ? list.filter(function(c){ return on(c[0]); }).map(function(c){ return c[1]; }).join(', ') : sel.length+' '+unit),
        openP: s.mOpen === id+'P', openR: s.mOpen === id+'R', toggleP: function(){ self.setState({mOpen: self.state.mOpen === id+'P' ? null : id+'P'}); }, toggleR: function(){ self.setState({mOpen: self.state.mOpen === id+'R' ? null : id+'R'}); }, close: function(){ self.setState({mOpen:null}); },
        allLabel: allLabel, allCls: 'mopt mall'+(!sel.length ? ' on' : ''), pickAll: function(){ var o = {}; o[key] = []; self.setState(o); },
        opts: list.map(function(c){ return {label:c[1], dot:c[2]||'', cls:'mopt'+(on(c[0]) ? ' on' : ''), pick:function(){ var cur = (self.state[key]||[]).slice(), i = cur.indexOf(c[0]); if (i >= 0) cur.splice(i,1); else cur.push(c[0]); var o = {}; o[key] = cur; self.setState(o); }}; })}; };
    var hPayList = [['all','ทั้งหมด'],['cash','เงินสด'],['transfer','โอน']];
    var hStuList = [['all','ทั้งหมด'],['has','มีรหัสนักเรียน'],['unmatched','รหัสยังไม่จับคู่'+(unmatchedSales.length ? ' ('+unmatchedSales.length+')' : '')],['none','ไม่ระบุนักเรียน']];
    var hSellerList = [['all','ทุกคน']].concat(sellerNames.map(function(n){ return [n, n]; }));
    [[hPayList,hPay,'hPay']].forEach(function(g){
      if (g[1] !== 'all'){ var lb = g[0].filter(function(c){ return c[0]===g[1]; })[0]; hPills.push({label: (g[2]==='hSeller' ? 'ผู้ขาย: ' : '')+(lb ? lb[1] : g[1]), aria:'เอาตัวกรองออก', remove:function(){ var o = {}; o[g[2]] = 'all'; self.setState(o); }}); }
    });
    hStuA.forEach(function(k){ var lb = hStuList.filter(function(c){ return c[0]===k; })[0]; hPills.push({label: lb ? lb[1] : k, aria:'เอาตัวกรองออก', remove:function(){ self.setState({hStuSel:(self.state.hStuSel||[]).filter(function(x){ return x !== k; })}); }}); });
    hSellerA.forEach(function(k){ hPills.push({label:'ผู้ขาย: '+k, aria:'เอาตัวกรองออก', remove:function(){ self.setState({hSellerSel:(self.state.hSellerSel||[]).filter(function(x){ return x !== k; })}); }}); });
    var hRangeList = [['all','ทั้งหมด'],['today','วันนี้'],['7d','7 วันล่าสุด'],['month','เดือนนี้'],['lastmonth','เดือนที่แล้ว'],['custom','กำหนดเอง']];
    if (hRange !== 'all'){ var rl = hRange==='custom' ? (hFrom ? thD2(hFrom) : 'เริ่มต้น')+' – '+(hTo ? thD2(hTo) : 'ล่าสุด') : hRangeList.filter(function(c){ return c[0]===hRange; })[0][1];
      hPills.unshift({label:rl, aria:'เอาช่วงวันที่ออก', remove:function(){ self.setState({hRange:'all'}); }}); }
    var hExport = hList;
    var hist = {
      months: hMonths, empty: hMonths.length === 0, emptyQ: hMonths.length === 0 && !!(s.hQ||'').trim(), emptyF: hMonths.length === 0 && !(s.hQ||'').trim(),
      clearQ: function(){ self.setState({hQ:''}); }, clearAll: function(){ self.setState({hQ:'', hStuSel:[], hSellerSel:[], hShop:'all', hPay:'all', hRange:'all', hFrom:'', hTo:''}); }, shop: hShop, shopBox: 'sbox'+(hShop==='all' ? '' : ' '+hShop), q: s.hQ || '',
      rangeChips: chipSet(hRangeList, hRange, 'hRange'), isCustom: hRange === 'custom', from: hFrom, to: hTo,
      payChips: icoFlags(chipSet(hPayList, hPay, 'hPay'), ['', 'cash', 'transfer']), stuM: mkMulti('hstu', hStuList.slice(1), hStuA, 'hStuSel', 'ทั้งหมด', 'แบบ'), sellerM: mkMulti('hsel', hSellerList.slice(1), hSellerA, 'hSellerSel', 'ทุกคน', 'คน'),
      rangeOpts: (function(l){ return l.map(function(c){ return {v:c[0], label:c[1]}; }); })(hRangeList), range: hRange,
      on_range: function(e){ self.setState({hRange:e.target.value}); }, 
      paySeg: hPayList.map(function(c){ return {label:c[1], cls:'segb'+(hPay===c[0] ? ' on' : ''), pick:function(){ self.setState({hPay:c[0]}); }}; }),
      pills: hPills, hasPills: hPills.length > 0, pillCount: hPills.length, fOpen: !!s.hFilterOpen, fbtnCls: 'fbtn'+(hPills.length ? ' act' : ''),
      resultText: 'แสดงผล', resultN: String(hList.filter(function(x){ return !x.voided; }).length),
      summary: hList.length ? (hList.filter(function(x){ return !x.voided; }).length+' รายการ, '+baht(hList.reduce(function(a,x){ return a+(x.voided || (x.shop === 'v' && !vOnly) ? 0 : saleTotal(x)); },0))) : ''
    };
    // ---------- sale detail ----------
    var mg = {open:false, opts:[]};
    if (s.mgOpen){
      // two slots: the item that goes away (left) and the one that stays (right). The list below fills the empty slot.
      var mf = s.mgFrom && PMAP[s.mgFrom], mt = s.mgTo && PMAP[s.mgTo], mShop = (mf || mt) ? (mf || mt).shop : (s.mgShop || 'u');
      var sameGrp = function(a, b){ return a.shop === b.shop && (a.shop === 's' ? (a.grp ? a.grp === b.grp : a.cat === b.cat) : a.part === b.part); };
      var ref = mf || mt, mq = (s.mgQ||'').trim().toLowerCase();
      var mList = PRODUCTS.filter(function(p){ return p.shop === mShop && !p.hidden && (!mf || p.id !== mf.id) && (!mt || p.id !== mt.id) && (!mq || itemLabel(p.id).toLowerCase().indexOf(mq) >= 0); });
      if (ref) mList.sort(function(a,b){ return (sameGrp(b, ref) - sameGrp(a, ref)); });
      var mSlot = !mf ? 'from' : (!mt ? 'to' : null);
      var mfSt = mf ? (s.stock[mf.id]||0) : 0, mtSt = mt ? (s.stock[mt.id]||0) : 0, mfP = mf ? (s.prices[mf.id]||0) : 0, mtP = mt ? (s.prices[mt.id]||0) : 0;
      var mSales = mf ? s0.sales.filter(function(x){ return x.items.some(function(i){ return i.pid === mf.id; }); }).length : 0;
      // likely duplicates: same shop and part, names that are the same or nearly the same once spaces and marks are ignored
      var skl = function(t){ return String(t).replace(/[\u0e31\u0e34-\u0e3a\u0e47-\u0e4e\s().]/g, ''); };
      var near = function(a, b){ if (a === b) return true; if (Math.abs(a.length - b.length) > 2) return false; var p = [], c; for (var x = 0; x <= b.length; x++) p[x] = x;
        for (var y = 1; y <= a.length; y++){ c = [y]; for (x = 1; x <= b.length; x++) c[x] = Math.min(p[x] + 1, c[x-1] + 1, p[x-1] + (a[y-1] === b[x-1] ? 0 : 1)); p = c; } return p[b.length] <= 1; };
      var dupes = [];
      if (!mf && !mt){
        var pool = PRODUCTS.filter(function(p){ return p.shop === mShop && !p.hidden; });
        for (var a = 0; a < pool.length && dupes.length < 6; a++) for (var b = a + 1; b < pool.length && dupes.length < 6; b++){
          var A = pool[a], B = pool[b]; if (!sameGrp(A, B) || (A.size || '') !== (B.size || '')) continue;
          var tok = function(t){ return (String(t).match(/[0-9a-zA-Z]+/g) || []).join(' ').toUpperCase(); };
          if (tok(A.name) === tok(B.name) && near(skl(A.name), skl(B.name))){ var keepB = (s.stock[B.id]||0) >= (s.stock[A.id]||0), fr = keepB ? A : B, to = keepB ? B : A;
            dupes.push({label: itemLabel(fr.id)+'  →  '+itemLabel(to.id), pick:(function(f, t){ return function(){ self.setState({mgFrom:f, mgTo:t, mgQ:''}); }; })(fr.id, to.id)}); }
        }
      }
      var card = function(p, st, pr, side){ return p ? {on:true, off:false, label:itemLabel(p.id), sub:'คงเหลือ '+st+' ชิ้น\u2003'+(pr ? baht(pr) : 'ยังไม่ตั้งราคา'), clear:function(){ var u = {}; u[side === 'from' ? 'mgFrom' : 'mgTo'] = null; self.setState(u); }, cls:'mgslot full'+(side === 'to' ? ' keep' : '')}
        : {on:false, off:true, label: side === 'from' ? 'รายการที่จะเลิกใช้' : 'รายการที่จะเก็บไว้', sub:'แตะเลือกจากรายการด้านล่าง', clear:function(){}, cls:'mgslot empty'+(mSlot === side ? ' next' : '')}; };
      mg = {open:true, panelCls:'mpanel mmid mfix cnr '+mShop, shopName: mShop === 'u' ? 'ร้านเครื่องแบบ' : 'ร้านเครื่องเขียน',
        A: card(mf, mfSt, mfP, 'from'), B: card(mt, mtSt, mtP, 'to'), canSwap: !!(mf && mt), swapCls:'mgswap'+(mf && mt ? '' : ' dis'),
        swap:function(){ if (mf && mt) self.setState({mgFrom:mt.id, mgTo:mf.id}); },
        listTitle: mSlot === 'from' ? 'เลือกรายการที่จะเลิกใช้' : (mSlot === 'to' ? 'เลือกรายการที่จะเก็บไว้' : 'เปลี่ยนรายการ: แตะช่องด้านบนเพื่อล้างก่อน'),
        showList: !!mSlot, q: s.mgQ||'', onQ:function(e){ self.setState({mgQ:e.target.value}); },
        hasDupes: dupes.length > 0, dupes: dupes,
        hint: ref ? 'สีเข้ม = หมวดเดียวกับ '+itemLabel(ref.id) : '',
        opts: mList.slice(0, 80).map(function(p){ var sg = !ref || sameGrp(p, ref); return {cls:'mgopt'+(sg ? '' : ' far'), label:itemLabel(p.id), sub:'คงเหลือ '+(s.stock[p.id]||0)+' ชิ้น', price: s.prices[p.id] ? baht(s.prices[p.id]) : 'ยังไม่ตั้งราคา',
          pick:function(){ var u = {mgQ:''}; u[mSlot === 'from' ? 'mgFrom' : 'mgTo'] = p.id; self.setState(u); }}; }),
        none: !mList.length, has: !!(mf && mt), pickHint: false,
        mvTitle: mf ? 'ย้ายสต็อก '+mfSt+' ชิ้น' : '', mvSub: mf && mt ? itemLabel(mt.id)+' คงเหลือ '+mtSt+' → '+(mtSt+mfSt)+' ชิ้น' : '',
        hTitle:'ประวัติการขาย '+mSales+' รายการยังอยู่ครบ', hSub: mf && mt ? 'แสดงชื่อเดิม พร้อมหมายเหตุว่ารวมเข้ากับ '+itemLabel(mt.id)+' แล้ว ยอดขายนับรวมกัน' : '',
        rTitle: mf ? 'ซ่อน '+itemLabel(mf.id) : '', rSub:'ไม่แสดงในหน้าขาย สต็อก และการค้นหาอีก',
        priceWarn: !!(mt && mf && mtP && mfP && mtP !== mfP), priceText: mt && mf ? 'ราคาไม่เท่ากัน ต่อไปจะขายในราคาของ '+itemLabel(mt.id)+' '+baht(mtP)+' (เดิม '+baht(mfP)+')' : '',
        btnCls:'btn'+(mf && mt ? '' : ' dis'),
        close:function(){ self.setState({mgOpen:false, mgFrom:null, mgTo:null, mgQ:''}); },
        go:function(){ var st = self.state, from = st.mgFrom, to = st.mgTo; if (!from || !to){ self.flash('เลือกทั้งสองรายการก่อน'); return; }
          var q = st.stock[from]||0, sk = Object.assign({}, st.stock); sk[to] = (sk[to]||0) + q; sk[from] = 0; PMAP[from].mergedInto = to;
          var rec = {from:from, to:to, qty:q, date:TODAY, at:nowHM()};
          self.setState({stock:sk, merges:[rec].concat(st.merges||[]), mgOpen:false, mgFrom:null, mgTo:null, mgQ:'', editId:null});
          self.okFlash('รวมสินค้าแล้ว', '', '', null, itemLabel(from)+' → '+itemLabel(to), '', function(){ var s2 = self.state; delete PMAP[from].mergedInto; var sk2 = Object.assign({}, s2.stock); sk2[to] -= q; sk2[from] = q;
            self.setState({stock:sk2, merges:(s2.merges||[]).filter(function(m){ return m !== rec; })}); self.okFlash('เลิกรวมสินค้าแล้ว', '', '', null, 'คืนสต็อก '+q+' ชิ้นให้ '+itemLabel(from), 'info'); }); }};
    }
    var ep0 = s.editId && PMAP[s.editId], epOld = ep0 ? (s.prices[s.editId]||0) : 0, epV = Number(s.editPrice), epHas = s.editPrice !== '' && s.editPrice != null && epV > 0;
    var epBig = epHas && epOld > 0 && (epV >= epOld*1.5 || epV <= epOld*0.5), epAck = epBig && s.editPriceAck === epV;
    var epQ = parseInt(s.editQty,10)||0, epSt = ep0 ? (s.stock[s.editId]||0) : 0;
    var epMax = ep0 ? s.receipts.filter(function(r){ return r.pid === s.editId; }).reduce(function(a,r){ return Math.max(a, r.qty||0); }, 0) : 0;
    var epQBig = epQ > Math.max(100, epMax*3), epQAck = epQBig && s.editQtyAck === epQ;
    var epSame = epHas && epV === epOld;
    var npe = {pHolder: epOld ? 'ตอนนี้ '+epOld : 'เช่น 240', btnCls:'btn ghost mbtn'+(epHas && !epSame ? '' : ' dis'),
      btn: !epHas || epSame ? 'บันทึกราคา' : (epAck ? 'ยืนยัน '+baht(epV) : (epOld ? baht(epOld)+' → '+baht(epV) : 'ตั้งราคา '+baht(epV))),
      warn: epBig, warnText:'ราคาใหม่ต่างจากเดิม '+baht(epOld)+' มากกว่าครึ่งหนึ่ง ตรวจจำนวนเลขศูนย์อีกครั้ง',
      qPrev: epQ > 0, qPrevText:'คงเหลือ '+epSt+' → '+(epSt+epQ)+' ชิ้น', qWarn: epQBig, qWarnText:'มากกว่าที่เคยรับเข้าต่อครั้ง ('+(epMax ? epMax+' ชิ้น' : 'ยังไม่มีประวัติ')+') หลายเท่า ตรวจอีกครั้ง',
      recvLabel: epQ > 0 ? (epQAck ? 'ยืนยันรับเข้า '+epQ+' ชิ้น' : 'รับเข้า '+epQ+' ชิ้น') : 'รับเข้า', recvCls:'btn mbig'+(epQ > 0 ? '' : ' dis'),
      mergeOpen:function(){ self.setState({mgOpen:true, mgFrom:self.state.editId, mgTo:null, mgQ:'', editId:null}); }};
    if (ep0){
      // rename: a uniform name belongs to every size of that item, so all sizes change together
      var enName = s.editName != null ? s.editName : ep0.name, enNew = (enName||'').replace(/\s+/g,' ').trim(), enOk = !!enNew && enNew !== ep0.name;
      var enIds = ep0.shop === 'u' ? ALLP.filter(function(p){ return p.shop === 'u' && p.cat === ep0.cat && p.name === ep0.name; }).map(function(p){ return p.id; }) : [ep0.id];
      Object.assign(npe, {name: enName, nameBtnCls:'btn ghost mbtn'+(enOk ? '' : ' dis'), nameAll: enIds.length > 1, nameAllText:'เปลี่ยนชื่อทุกไซส์ ('+enIds.length+' ไซส์)',
        onName: function(e){ self.setState({editName:e.target.value}); },
        saveName: function(){ if (self.state.role !== 'owner'){ self.flash('เฉพาะเจ้าของระบบ'); return; } if (!enOk) return;
          var pn = Object.assign({}, self.state.pnames||{}); enIds.forEach(function(id){ pn[id] = enNew; if (PMAP[id]) PMAP[id].name = enNew; });
          self.setState({pnames:pn, editName:null}); self.flash('เปลี่ยนชื่อเป็น '+enNew+' แล้ว'); }});
      // stationery card text (short name and the line under it)
      var cS = s.cardShort != null ? s.cardShort : (ep0.short||''), cSub = s.cardSub != null ? s.cardSub : (ep0.sub||''), cChanged = cS.trim() !== (ep0.short||'') || cSub.trim() !== (ep0.sub||'');
      Object.assign(npe, {isS: ep0.shop === 's', short:cS, sub:cSub, prevName: cS.trim() || ep0.name, prevSub: cSub.trim(), prevHasSub: !!cSub.trim(),
        cardBtnCls:'btn ghost sm'+(cChanged ? '' : ' dis'),
        onShort:function(e){ self.setState({cardShort:e.target.value}); }, onSub:function(e){ self.setState({cardSub:e.target.value}); },
        saveCard:function(){ if (self.state.role !== 'owner'){ self.flash('เฉพาะเจ้าของระบบ'); return; } if (!cChanged) return;
          var v = {short: cS.trim().slice(0,40), sub: cSub.trim().slice(0,60)}, pl = Object.assign({}, self.state.plabels||{}); pl[ep0.id] = v;
          if (PMAP[ep0.id]){ PMAP[ep0.id].short = v.short; PMAP[ep0.id].sub = v.sub; }
          self.setState({plabels:pl, cardShort:null, cardSub:null}); self.flash('บันทึกการ์ดแล้ว'); }});
      // physical count: set the stock to what is on the shelf, and keep a record of the change
      var cNow = s.stock[ep0.id]||0, cRaw = s.cntVal != null ? s.cntVal : '', cN = cRaw === '' ? null : Math.max(0, parseInt(cRaw,10)||0), cD = cN == null ? 0 : cN - cNow;
      var cLast = (s.adjusts||[]).filter(function(a){ return a.pid === ep0.id; }).sort(function(a,b){ return (b.date+b.at).localeCompare(a.date+a.at); })[0];
      Object.assign(npe, {cntVal: cRaw, cntHolder: 'ระบบ '+cNow, cntNote: s.cntNote||'', cntHas: cN != null,
        cntDiff: cN == null ? '' : (cD === 0 ? 'ตรงกับในระบบ ('+cNow+')' : 'ในระบบ '+cNow+' → นับได้ '+cN+' ('+(cD > 0 ? '+' : '')+cD+')'),
        cntDiffCls: 'cntd'+(cD < 0 ? ' minus' : (cD > 0 ? ' plus' : '')), cntBtnCls: 'btn ghost mbtn'+(cN == null ? ' dis' : ''),
        cntLastOn: !!cLast, cntLast: cLast ? 'นับล่าสุด '+thDate(cLast.date)+' '+cLast.at+' น.: '+cLast.from+' → '+cLast.to+(cLast.note ? ' ('+cLast.note+')' : '')+' โดย '+cLast.by : '',
        onCnt: function(e){ self.setState({cntVal:e.target.value}); }, onCntNote: function(e){ self.setState({cntNote:e.target.value}); },
        cntMinus: function(){ var v = self.state.cntVal; var q = v == null || v === '' ? cNow : (parseInt(v,10)||0); self.setState({cntVal:String(Math.max(0, q-1))}); },
        cntPlus: function(){ var v = self.state.cntVal; var q = v == null || v === '' ? cNow : (parseInt(v,10)||0); self.setState({cntVal:String(q+1)}); },
        cntSave: function(){ if (self.state.role !== 'owner'){ self.flash('เฉพาะเจ้าของระบบ'); return; } if (cN == null){ self.flash('กรอกจำนวนที่นับได้ก่อน'); return; }
          var sk = Object.assign({}, self.state.stock); sk[ep0.id] = cN;
          var rec = {id:'a'+Date.now().toString(36), pid:ep0.id, date:TODAY, at:nowHM(), from:cNow, to:cN, note:(self.state.cntNote||'').trim(), by:DATA.myName};
          self.setState({stock:sk, adjusts:[rec].concat(self.state.adjusts||[]), cntVal:null, cntNote:''});
          self.flash(cD === 0 ? 'บันทึกแล้ว ยอดตรงกับในระบบ' : 'แก้ยอดคงเหลือเป็น '+cN+' แล้ว ('+(cD > 0 ? '+' : '')+cD+')'); }});
    }
    var sale = {open:false, rows:[], eRows:[], tags:[], diff:[], log:[], payTabs:[], back:[]};
    var sx = s.saleId && histSales.filter(function(x){ return x.id === s.saleId; })[0];
    if (sx){
      var sr = saleRow(sx), stot = saleTotal(sx), ed = s.saleEdit;
      var payMain = sx.transfer > 0 && sx.transfer < stot ? 'สด + โอน' : (sx.transfer > 0 ? 'โอน' : 'เงินสด');
      var paySub = sx.transfer > 0 && sx.transfer < stot ? 'สด '+baht(stot-sx.transfer)+', โอน '+baht(sx.transfer) : (sx.transfer > 0 ? (sx.transferTime ? 'เวลาในสลิป '+sx.transferTime : 'ไม่ได้ระบุเวลาในสลิป') : '');
      var eTotal = 0, diff = [];
      if (ed){
        var om = {}, nm = {}, ks = [];
        sx.items.forEach(function(i){ om[i.pid] = (om[i.pid]||0) + i.qty; if (ks.indexOf(i.pid) < 0) ks.push(i.pid); });
        ed.items.forEach(function(i){ nm[i.pid] = (nm[i.pid]||0) + i.qty; eTotal += i.qty*i.price; if (ks.indexOf(i.pid) < 0) ks.push(i.pid); });
        ks.forEach(function(k){ var d0 = (om[k]||0) - (nm[k]||0); if (d0) diff.push({label:itemLabel(k), text: d0 > 0 ? 'คืนเข้าสต็อก +'+d0 : 'หักสต็อกเพิ่ม '+(-d0), cls:'rvrow vrow '+(d0 > 0 ? 'dplus' : 'dminus'), now:s.stock[k]||0, after:(s.stock[k]||0)+d0}); });
      }
      sale = {open:true, side: s.page === 'history' && window.innerWidth >= 1700, pop: !(s.page === 'history' && window.innerWidth >= 1700), sideCls:'mpanel hsale '+sx.shop, panelCls:'mpanel wide mfix cnr '+sx.shop, when: thDate(sx.date)+' เวลา '+sx.time+' น. โดย '+sx.seller, total: baht(stot), shopLabel: SHOPN[sx.shop], shopCls:'shoplbl '+sx.shop,
        tags: sr.tags.filter(function(t){ return t.cls !== 'dtag vt'; }), who: sr.who, whoSub: sr.whoSub || '—', payMain: payMain, paySub: paySub || '—',
        pieces: sx.items.reduce(function(a,i){ return a+i.qty; },0)+' ชิ้น', lines: sx.items.length+' รายการ',
        canOpenStudent: isOwner && !!sx.code && !self.isUnmatched(sx),
        openStudent: function(){ self.setState({saleId:null}); self.go('student',{studentId:sx.code}); },
        rows: sx.items.map(function(i){ var mi = PMAP[i.pid] && PMAP[i.pid].mergedInto; return {label:i.vn || itemLabel(i.pid), merged: mi ? 'รวมเข้ากับ '+itemLabel(mi)+' แล้ว' : '', qty:i.qty, price:baht(i.price), line:baht(i.qty*i.price)}; }),
        voided: !!sx.voided, voidText: sx.voided ? 'เมื่อ '+sx.voided.at+' โดย '+sx.voided.by : '',
        notEditing: !ed, editing: !!ed,
        isV: sx.shop === 'v', openV: function(){ self.setState({saleId:null, stockShop:'s', stockView:'shelf', shelfTab:Object.assign({}, self.state.shelfTab||{}, {s:'vault'})}); self.go('stock'); },
        noAsk: isOwner && sx.shop !== 'v' && !sx.voided && !ed && !s.saleVoidAsk, voidAsk: isOwner && !sx.voided && !!s.saleVoidAsk, staffNote: !isOwner && sx.shop !== 'v' && !sx.voided,
        back: sx.items.map(function(i){ var nw = s.stock[i.pid]||0; return {label:itemLabel(i.pid), now:nw, after:nw+i.qty, cls:'rvrow vrow dplus'}; }),
        log: (sx.log||[]).slice().reverse(), hasLog: !!(sx.log && sx.log.length),
        isU: sx.shop === 'u', isS: sx.shop === 's'};
      if (ed){
        sale.eRows = ed.items.map(function(i, ix){
          var upd = function(q){ var it = self.state.saleEdit.items.slice(); it[ix] = Object.assign({}, it[ix], {qty: Math.max(0, q)}); self.setState({saleEdit: Object.assign({}, self.state.saleEdit, {items: it})}); };
          return {label:itemLabel(i.pid), price:baht(i.price)+'/ชิ้น', qty:i.qty, line:baht(i.qty*i.price), cls:'erow'+(i.qty ? '' : ' off')+(ed.swapIx === ix ? ' swapping' : ''),
            swap:function(){ self.setState({saleEdit: Object.assign({}, self.state.saleEdit, {adding:true, swapIx:ix, addName: sx.shop === 'u' ? PMAP[i.pid].name : ''})}); }, inc:function(){ upd(i.qty+1); }, dec:function(){ upd(i.qty-1); }};
        });
        sale.eTotal = baht(eTotal); sale.eDelta = eTotal === stot ? 'ยอดเท่าเดิม' : (eTotal > stot ? 'เพิ่มขึ้น '+baht(eTotal-stot) : 'ลดลง '+baht(stot-eTotal));
        sale.eCode = ed.code; sale.eIsTransfer = ed.pay === 'transfer'; sale.eSlip = ed.slip; sale.eTime = ed.time || sx.time; sale.eTimeNote = 'วันที่ '+thDate(sx.date)+(ed.time && ed.time !== sx.time ? ' (เดิม '+sx.time+' น.)' : '');
        (function(){ var si = ed.slipImg, isT = ed.pay === 'transfer';
          sale.slipRowCls = 'eslip'+(isT ? '' : ' dis'); sale.slipHas = !!(si && isT);
          if (!isT){ sale.slipCls = 'slipcard'; sale.slipTitle = 'ไม่ต้องใช้สลิป'; sale.slipNote = 'เลือก โอน เพื่อแนบสลิปและเวลา'; }
          else if (!si){ sale.slipCls = 'slipcard'; sale.slipTitle = sx.slip ? 'มีสลิปเดิม: '+sx.slip : 'ยังไม่มีสลิป'; sale.slipNote = 'ถ่ายหรือเลือกรูปสลิป แล้วเวลาจะใส่ให้เอง หรือพิมพ์เวลาเอง'; }
          else { var ok = si.amt === eTotal; sale.slipCls = 'slipcard on'+(ok ? '' : ' warn'); sale.slipTitle = 'อ่านจากสลิป: เวลา '+si.time+' น., ยอด '+baht(si.amt);
            sale.slipNote = ok ? 'ยอดตรงกับรายการขาย จะแนบสลิปไว้กับการขายนี้' : 'ยอดในสลิปไม่ตรงกับยอดขาย '+baht(eTotal)+' ตรวจอีกครั้ง'; }
          sale.slipClear = function(){ self.setState({saleEdit: Object.assign({}, self.state.saleEdit, {slipImg:null})}); }; })();
        sale.payTabs = [['cash','เงินสด'],['transfer','โอน']].map(function(p){ return {label:p[1], i_cash: p[0]==='cash', i_transfer: p[0]==='transfer', cls:'segb segic'+(ed.pay===p[0] ? ' on' : ''), pick:function(){ self.setState({saleEdit: Object.assign({}, self.state.saleEdit, {pay:p[0]})}); }}; });
        sale.diff = diff; sale.hasDiff = diff.length > 0; sale.noDiff = diff.length === 0;
        var sxProds = PRODUCTS.filter(function(p){ return p.shop === sx.shop; }), pNames = [];
        sxProds.forEach(function(p){ if (pNames.indexOf(p.name) < 0) pNames.push(p.name); });
        sale.adding = !!ed.adding; sale.notAdding = !ed.adding;
        var swapItem = ed.swapIx != null ? ed.items[ed.swapIx] : null;
        sale.pickTitle = swapItem ? 'เปลี่ยน '+itemLabel(swapItem.pid)+' เป็น' : 'เลือกสินค้า';
        sale.pickHint = swapItem ? (sx.shop === 'u' ? 'เลือกไซส์ใหม่ หรือแตะสินค้าอื่นด้านบนถ้าคีย์ผิดชนิด' : 'แตะสินค้าที่ลูกค้าซื้อจริง จำนวนเท่าเดิม') : '';
        sale.hasHint = !!swapItem;
        var grpDef = sx.shop === 'u' ? [['top','เสื้อ'],['bottom','ท่อนล่าง'],['set','ชุดเต็มตัว']] : [['write','เขียนและลบ'],['paper','สมุดและบัตร'],['tools','ลูกเสือและเนตรนารี']];
        var mkName = function(n){ var p0 = sxProds.filter(function(p){ return p.name === n; })[0]; return Object.assign({label:n, cls:'chip ichip'+(ed.addName===n ? ' on' : '')+(ed.swapIx != null && sx.shop === 's' && PMAP[ed.items[ed.swapIx].pid].name === n ? ' cur' : ''), giCls:'gico gi-'+(p0.shop==='u' ? p0.tone : p0.cat)+gx(n), pick:function(){
          var sizes = sxProds.filter(function(p){ return p.name === n; });
          if (sizes.length === 1 && !sizes[0].size){ self.addSaleItem(sizes[0].id); return; }
          self.setState({saleEdit: Object.assign({}, self.state.saleEdit, {addName:n})}); }}, iconFlags(p0.icon, p0), sFlags(p0.icon, p0)); };
        sale.addGroups = grpDef.map(function(g){ var names = pNames.filter(function(n){ var p0 = sxProds.filter(function(p){ return p.name === n; })[0]; return (sx.shop === 'u' ? p0.part : p0.cat) === g[0]; });
          return {title:g[1], names:names.map(mkName), show:names.length > 0}; }).filter(function(g){ return g.show; });
        sale.hasSizes = !!ed.addName;
        sale.addSizes = ed.addName ? sxProds.filter(function(p){ return p.name === ed.addName; }).map(function(p){ var st0 = s.stock[p.id]||0;
          var isCur = ed.swapIx != null && ed.items[ed.swapIx].pid === p.id;
          return {label:'#'+p.size, sub: isCur ? 'ที่คีย์ไว้' : (st0 ? 'เหลือ '+st0 : 'หมด'), cls:'chip szchip'+(isCur ? ' cur' : (st0 ? '' : ' dis')), pick:function(){ if (isCur){ return; } if (!st0){ self.flash(itemLabel(p.id)+' หมดสต็อก'); return; } self.addSaleItem(p.id); }}; }) : [];
      }
    }

    // ---------- stock ----------
    var stockShopChips = [['u','เครื่องแบบ'],['s','เครื่องเขียน']].map(function(c){
      return {label:c[1], cls:'segb'+(s.stockShop===c[0]?' on':''), pick:function(){ self.setState({stockShop:c[0], restockOpen:null}); }};
    });
    var stockChips = [['all','ทั้งหมด'],['low','ใกล้หมด'],['out','หมด'],['zero','ยังไม่ตั้งราคา'],['want','ถูกถามหา']].map(function(c){
      return {label:c[1], dot: c[0]==='low' ? 'cdot low' : (c[0]==='out' ? 'cdot out' : ''), i_zero: c[0]==='zero', i_want: c[0]==='want', cls:'chip'+(c[0]==='all'?' all':'')+(s.stockFilter===c[0]?' on':''), pick:function(){ self.setState({stockFilter:c[0], restockOpen:null}); }};
    });
    var stockRows = PRODUCTS.filter(function(p){
      if (p.shop !== s.stockShop) return false;
      if (s.stockFilter==='low') return isLow(p.id);
      if (s.stockFilter==='zero') return !s.prices[p.id];
      return true;
    }).map(function(p){
      var st = s.stock[p.id], pr = s.prices[p.id];
      var status, scls;
      if (!pr){ status = 'ยังไม่ตั้งราคา'; scls = 'tag warn'; }
      else if (st <= 0){ status = 'หมด'; scls = 'tag out'; }
      else if (isLow(p.id)){ status = 'ใกล้หมด'; scls = 'tag warn'; }
      else { status = 'ปกติ'; scls = 'tag ok'; }
      var open = s.restockOpen === p.id;
      return {name:p.name, size:p.size||'—', price: pr?baht(pr):'—', stock:st, status:status, statusCls:scls, isOpen:open, btn: open?'ปิด':'รับเข้า',
        toggle:function(){ self.setState({restockOpen: open?null:p.id, restockQty:'', restockMemo:''}); }};
    });
    var receipts = s.receipts.map(function(r){ return {label:r.label, qty:'+'+r.qty, cost: r.cost ? '(ทุน '+baht(r.cost)+'/ชิ้น)' : '', date:thDate(r.date), memo:r.memo||'ไม่ระบุเลขที่'}; });

    // ---------- stock v2 ----------
    var sf = s.stockFilter || 'all';
    var stPass = function(p){ var st = s.stock[p.id], pr = s.prices[p.id];
      if (sf==='low') return isLow(p.id);
      if (sf==='out') return pr > 0 && st <= 0 && !offS[p.id];
      if (sf==='zero') return !pr;
      if (sf==='want') return !!DMD[p.id];
      return true; };
    var stTone = function(p){ return p.shop==='u' ? p.tone : p.cat; };
    var openEditFor = function(p){ return function(){ self.setState({editName:null, cardShort:null, cardSub:null, cntVal:null, cntNote:'', editFull:false, editId:p.id, editPrice: s.prices[p.id] ? String(s.prices[p.id]) : '', editQty:'', editMemo:'', editDate:TODAY}); }; };
    var mgSrc = s.mgPick && PMAP[s.mgPick];
    var mgSame = function(a, b){ return a.shop === b.shop && (a.shop === 's' ? (a.grp ? a.grp === b.grp : a.cat === b.cat) : a.part === b.part); };
    var mgMark = function(p){ if (!mgSrc) return ''; if (p.id === mgSrc.id) return ' mgsrc'; return mgSame(p, mgSrc) ? ' mgsame' : ' mgfar'; };
    var mkStockTile = function(p){
      var st = s.stock[p.id], pr = s.prices[p.id], out = st <= 0 || !!offS[p.id];
      return {big: p.shop==='u' ? p.size : p.name, bigCls: p.shop==='u' ? 'ss' : 'sn',
        price: pr ? baht(pr) : 'ตั้งราคา', priceCls: 'sp'+(pr ? '' : ' need'),
        stock: st, stockTxt: offS[p.id] ? 'พักขาย' : out ? 'หมด' : st+' ชิ้น', stockCls: 'tstock'+(out ? ' out' : (isLow(p.id) ? ' low' : '')),
        want: DMD[p.id] ? DMD[p.id].n : 0, hasWant: !!DMD[p.id],
        id: p.id, cls: 'st t-'+stTone(p)+(out ? ' outt' : ''), cellCls: 'lc '+(out ? 'out' : (isLow(p.id) ? 'low' : 'ok'))+(p.shop==='u' ? '' : ' solo')+mgMark(p), hasTop: p.shop==='u', cellTitle: (pr ? baht(pr) : 'ยังไม่ตั้งราคา')+(DMD[p.id] ? ', ถามหา '+DMD[p.id].n+' ครั้ง' : ''), aria: itemLabel(p.id)+' คงเหลือ '+st+(pr ? ' ราคา '+baht(pr) : ' ยังไม่ตั้งราคา'),
        open: mgSrc ? function(){ if (p.id === mgSrc.id){ self.setState({mgPick:null}); return; } if (p.shop !== mgSrc.shop){ self.flash('รวมได้เฉพาะสินค้าร้านเดียวกัน'); return; } self.setState({mgPick:null, mgOpen:true, mgFrom:mgSrc.id, mgTo:p.id, mgQ:''}); } : openEditFor(p),
        mpick: function(e){ if (e && e.preventDefault) e.preventDefault(); if (!isOwner) return; self.setState({mgPick: self.state.mgPick === p.id ? null : p.id}); }};
    };
    var shopU = (s.stockShop||'u')==='u';
    var mergedRows = (s.merges||[]).filter(function(m){ return PMAP[m.from] && PMAP[m.from].shop === (shopU ? 'u' : 's') && PMAP[m.from].mergedInto; }).map(function(m){
      var p = PMAP[m.from], ask = s.unmergeAsk === m.from;
      return Object.assign({name:itemLabel(m.from), sub:'รวมเข้ากับ '+itemLabel(m.to), date:thD2(m.date), giCls:'gico gi-'+(p.shop==='u' ? p.tone : p.cat)+gx(p.name),
        btnCls:'btn sm '+(ask ? 'warnb' : 'ghost'), btnLabel: ask ? 'แตะอีกครั้งเพื่อยืนยัน' : 'ยกเลิกการรวม',
        undo:function(){ var st = self.state; if (st.unmergeAsk !== m.from){ self.setState({unmergeAsk:m.from}); return; }
          var sk = Object.assign({}, st.stock), back = Math.min(m.qty, sk[m.to]||0); sk[m.to] = (sk[m.to]||0) - back; sk[m.from] = (sk[m.from]||0) + back; delete PMAP[m.from].mergedInto;
          self.setState({stock:sk, merges:(st.merges||[]).filter(function(x){ return x !== m; }), unmergeAsk:null}); self.okFlash('ยกเลิกการรวมแล้ว', '', '', null, itemLabel(m.from)+' กลับมาขายได้ คืนสต็อก '+back+' ชิ้น', 'info'); }}, iconFlags(p.icon, p), sFlags(p.icon, p));
    });
    var colsDef = shopU ? [['top','เสื้อ','shirt'],['bottom','ท่อนล่าง','pants'],['set','ชุดเต็มตัว','set']] : [['write','เขียนและลบ','pencil'],['paper','สมุดและบัตร','book'],['tools','ลูกเสือและเนตรนารี','scissors']];
    // stock timeline: deliveries placed on real dates, red where a size was sold out
    var tlOn = s.stockView === 'tl', TL0 = termStart, TLN = Math.max(1, dayGap(TL0, TODAY));
    var tlPct = function(iso){ return 3 + 94 * Math.max(0, Math.min(1, dayGap(TL0, iso) / TLN)); };
    var tlRec = s.receipts.filter(function(r){ var b = r.batch && s.batches[r.batch]; return !(b && b.voided) && PMAP[r.pid] && PMAP[r.pid].shop === (shopU ? 'u' : 's') && r.date >= TL0; });
    var tlDates = []; tlRec.forEach(function(r){ if (tlDates.indexOf(r.date) < 0) tlDates.push(r.date); }); tlDates.sort();
    // stock counts: every size checked on a count day, whether it matched or was corrected
    var tlAdj = (s.adjusts||[]).filter(function(a){ return PMAP[a.pid] && PMAP[a.pid].shop === (shopU ? 'u' : 's') && a.date >= TL0 && a.date <= TODAY; });
    var cntDates = []; tlAdj.forEach(function(a){ if (cntDates.indexOf(a.date) < 0) cntDates.push(a.date); }); cntDates.sort();
    var tlCnt = cntDates.map(function(d){ var rs = tlAdj.filter(function(a){ return a.date === d; }), off = rs.filter(function(a){ return a.to !== a.from; }).length, p = tlPct(d);
      return {pos:'left:'+p+'%', bcls:'tlcnt'+(p < 7 ? ' st' : (p > 93 ? ' en' : '')), date: Number(d.slice(8))+'/'+Number(d.slice(5,7)), meta: off ? 'แก้ '+off : 'ตรงหมด', aria:'นับสต็อก '+thD2(d)+': นับ '+rs.length+' รายการ แก้ '+off,
        open: function(){ self.setState({cntDay:d}); }}; });
    var tlHead = tlDates.map(function(d, i){ var r = tlRec.filter(function(x){ return x.date === d; })[0], gap = i ? dayGap(tlDates[i-1], d) : 0;
      return {pos:'left:'+tlPct(d)+'%', bcls:'tlbat'+(i % 2 ? ' odd' : '')+(tlPct(d) < 7 ? ' st' : (tlPct(d) > 93 ? ' en' : '')), date: Number(d.slice(8))+'/'+Number(d.slice(5,7)), memo: (r.memo||'').split(',')[0].replace('สถพ ซ ',''), gap: i ? '+'+gap+' วัน' : '', gapCls:'tlgap'+(gap > 40 ? ' w' : ''),
        open: function(){ if (r.batch) self.setState({rcvId:r.batch, rcvDoc:'memo', rcvPid:null}); }}; });
    var tlMonths = []; (function(){ var d = TL0.slice(0,8)+'01'; while (d <= TODAY){ var nx = addDays(d.slice(0,8)+'28', 4).slice(0,8)+'01'; var a = d < TL0 ? TL0 : d, b = nx > TODAY ? TODAY : nx;
      tlMonths.push({label:(tlPct(b)-tlPct(a)) >= 12 ? THM[Number(d.slice(5,7))-1] : '', pos:'left:'+tlPct(a)+'%;width:'+(tlPct(b)-tlPct(a))+'%', cls:'tlmb'+(tlMonths.length % 2 ? '' : ' alt')}); d = nx; } })();
    var tlRow = function(p){
      var lvl = s.stock[p.id]||0, ev = [];
      s0.sales.forEach(function(x){ if (x.voided || x.date > TODAY) return; x.items.forEach(function(i){ if (i.pid === p.id) ev.push({d:x.date, q:-i.qty}); }); });
      tlRec.forEach(function(r){ if (r.pid === p.id) ev.push({d:r.date, q:r.qty}); });
      tlAdj.forEach(function(a){ if (a.pid === p.id && a.to !== a.from) ev.push({d:a.date, q:a.to - a.from}); });
      ev.sort(function(a, b){ return b.d.localeCompare(a.d); });
      var spans = [], cur = TODAY;
      for (var k = 0; k < ev.length && cur > TL0; k++){ var d = ev[k].d < TL0 ? TL0 : ev[k].d; if (lvl === 0 && d < cur) spans.push([d, cur]); lvl -= ev[k].q; cur = d; }
      if (cur > TL0 && lvl === 0) spans.push([TL0, cur]);
      spans.reverse(); spans = spans.reduce(function(a, sp){ var l = a[a.length-1]; if (l && dayGap(l[1], sp[0]) <= 1) l[1] = sp[1]; else a.push(sp.slice()); return a; }, []);
      var boxes = tlRec.filter(function(r){ return r.pid === p.id; }).map(function(r){ return {q:r.qty, pos:'left:'+tlPct(r.date)+'%', title:thD2(r.date)+' '+r.memo+' รับ '+r.qty, open:function(){ if (r.batch) self.setState({rcvId:r.batch, rcvDoc:'memo', rcvPid:p.id}); }}; });
      var cnts = tlAdj.filter(function(a){ return a.pid === p.id; }).map(function(a){ var dq = a.to - a.from;
        return {pos:'left:'+tlPct(a.date)+'%', cls:'tlc'+(dq > 0 ? ' plus' : (dq < 0 ? ' minus' : ' ok')), q: dq ? (dq > 0 ? '+'+dq : '−'+(-dq)) : '',
          title:'นับ '+thD2(a.date)+': '+(dq ? a.from+' → '+a.to : 'ตรงกัน ('+a.to+')')+(a.note ? ' ('+a.note+')' : ''), open:function(){ self.setState({cntDay:a.date}); }}; });
      var st = s.stock[p.id]||0, never = !boxes.length;
      var hi = !!tlHi[p.id];
      return {id:p.id, hi:hi, rowCls:'tlrow'+(hi ? ' hi' : ''), starCls:'tlstar'+(hi ? ' on' : ''), starAria:(hi ? 'เลิกไฮไลต์ ' : 'ไฮไลต์ ')+itemLabel(p.id),
        star:function(){ var h = Object.assign({}, self.state.tlHi||{}); if (h[p.id]) delete h[p.id]; else h[p.id] = 1; self.setState({tlHi:h}); tlSave(self.state.tlFold||{}, h); },
        label: p.shop === 'u' ? (p.size ? '#'+p.size : p.name) : p.name, nameCls:'tlname'+(never ? ' never' : ''), open: openEditFor(p), boxes:boxes, cnts:cnts,
        outs: spans.map(function(sp){ return {pos:'left:'+tlPct(sp[0])+'%;width:'+Math.max(0.6, tlPct(sp[1])-tlPct(sp[0]))+'%', title:'หมด '+thD2(sp[0])+' ถึง '+(sp[1] === TODAY ? 'วันนี้' : thD2(sp[1]))+' ('+dayGap(sp[0], sp[1])+' วัน)'}; }),
        stock: st, nowCls: 'tlnow'+(st <= 0 ? ' z' : (isLow(p.id) ? ' l' : ''))};
    };
    var tlFold = s.tlFold || {}, tlHi = s.tlHi || {}, tlOnlyHi = !!s.tlOnlyHi;
    var tlSave = function(fold, hi){ try { localStorage.setItem('tlPrefs', JSON.stringify({fold:fold, hi:hi})); } catch(e){} };
    var tlSetFold = function(k, v){ var f = Object.assign({}, self.state.tlFold||{}); if (v) f[k] = 1; else delete f[k]; self.setState({tlFold:f}); tlSave(f, self.state.tlHi||{}); };
    var tlHiN = Object.keys(tlHi).filter(function(id){ return PMAP[id] && PMAP[id].shop === (shopU ? 'u' : 's'); }).length;
    var stockView = [['shelf','ชั้นวาง'],['grid','คงเหลือ'],['tl','ไทม์ไลน์']].map(function(v){ var on = (s.stockView||'shelf') === v[0]; return {label:v[1], cls:'segb'+(on ? ' on' : ''), pick:function(){ self.setState({stockView:v[0]}); }}; });
    // shelf view: the shop drawn as shelves. Stationery: two shelves (general and scout), 4 baskets per ชั้น, plus the storeroom
    // ลัง from store receipts. Uniform: one shelf per category, 8 folded stacks per ชั้น, no storeroom.
    var shOn = (s.stockView||'shelf') === 'shelf';
    var shelf = {on: shOn, rcOn: true, isShelf:false, isRoom:false, isVault:false, tabs: [], tiers: [], crates: [], u: shopU, s: !shopU, ask: {open:false, rows:[]}, subs:[], sub:{open:false, log:[]}};
    if (shOn){
      var shKey = s.shelfTab && s.shelfTab[shopU ? 'u' : 's'];
      var shDefs = shopU ? [['top','เสื้อ','shirt'],['bottom','ท่อนล่าง','pants'],['set','ชุดเต็มตัว','set']] : [['gen','ชั้นทั่วไป','pencil'],['scout','ชั้นลูกเสือ','scissors'],['room','ห้องเก็บของ','stroom']].concat((s.subs||[]).length ? [['vault','Vault','vault']] : []);
      shDefs.push(['hist','ประวัติรับเข้า','rclock']);
      if (!shKey || !shDefs.some(function(d){ return d[0] === shKey; })) shKey = shDefs[0][0];
      var shNo = {vault:1, room:1, hist:1}, shItems = function(k){ return shNo[k] ? [] : PRODUCTS.filter(function(p){ return p.shop === (shopU ? 'u' : 's') && !p.mergedInto && (shopU ? p.part === k : ((p.cat === 'tools') === (k === 'scout'))); }); };
      // stationery: what is in the storeroom = packs bought minus packs taken to the shelf, per brand
      var stInfo = function(p){
        var br = {}, keys = [];
        (s.costs||[]).forEach(function(c){ if (c.pid !== p.id) return; var k = brandKey(c); if (!br[k]){ br[k] = {k:k, code:c.code||'', bought:0, pulled:0, per:1, label:c.label||c.desc||''}; keys.push(k); } br[k].bought += Number(c.qty)||0; if (c.cost || br[k].per === 1) br[k].per = Number(c.per)||br[k].per; });
        (s.pulls||[]).forEach(function(u){ if (u.pid === p.id && br[u.key]) br[u.key].pulled += Number(u.packs)||0; });
        var room = 0, list = keys.map(function(k){ var b = br[k]; b.left = Math.max(0, b.bought - b.pulled); room += b.left * b.per; return b; });
        var total = s.stock[p.id]||0, onKey = (s.shelf||{})[p.id], onB = onKey && br[onKey];
        var shelfN = total, cap = (s.shelfCap||{})[p.id] || (onB && onB.per > 1 ? onB.per : 0) || 20;
        return {known: keys.length > 0, third: packOf(p.id).third, room: room, shelf: shelfN, off: !!offS[p.id], cap: cap, brands: list, onKey: onKey};
      };
      var lowShelf = function(i){ return !i.off && i.shelf <= i.third; };
      // what the to-do list counts, and what lights up on the shelf when a line is picked
      var shPick = {low:function(p){ return isLow(p.id); }, out:function(p){ return !offS[p.id] && s.prices[p.id] > 0 && !(s.stock[p.id] > 0) && !(p.shop === 's' && packOf(p.id).room > 0); }, want:function(p){ return !!DMD[p.id]; }, zero:function(p){ return !s.prices[p.id]; }};
      var shF = shPick[s.stockFilter] ? s.stockFilter : null, shAll = []; shDefs.forEach(function(d){ shAll = shAll.concat(shItems(d[0]).map(function(p){ return {p:p, tab:d[0]}; })); });
      var shGo = function(k){ var t = Object.assign({}, self.state.shelfTab||{}); t[shopU ? 'u' : 's'] = k; return t; };
      shelf.isRoom = shKey === 'room'; shelf.isVault = shKey === 'vault'; shelf.rcOn = shKey === 'hist'; shelf.isShelf = !shNo[shKey];
      // a blank paper count sheet for the storeroom: one line per brand (pack size, packs in the app) and a spare line per item
      shelf.print = function(){
        var esc = function(t){ return String(t).replace(/[&<>"]/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); };
        var part = function(k, title){
          var gs = [], gb = {};
          shItems(k).forEach(function(p){ if (offS[p.id] && !stInfo(p).known) return; var g = p.grp || 'อื่นๆ'; if (!gb[g]){ gb[g] = {name:g, items:[]}; gs.push(gb[g]); } gb[g].items.push(p); });
          return '<h2>'+esc(title)+'</h2>'+gs.map(function(g){
            return '<table><caption>'+esc(g.name)+'</caption><thead><tr><th class="it">รายการ</th><th>ยี่ห้อ</th><th class="n">ชิ้นต่อแพ็ค</th><th class="n">ในระบบ (แพ็ค)</th><th class="n">นับได้ (แพ็ค)</th><th class="n">เศษ (ชิ้น)</th></tr></thead>'+
              g.items.map(function(p){ var bs = stInfo(p).brands, nm = esc((p.short || String(p.name).split(' · ')[0])+(p.cat === 'tools' && p.sub ? ' ('+p.sub+')' : ''));
                var rows = bs.map(function(b){ return '<td>'+esc(b.label || b.code || '')+'</td><td class="n'+(b.per > 1 ? '' : ' box')+'">'+(b.per > 1 ? b.per : '')+'</td><td class="n">'+b.left+'</td><td class="box"></td><td class="box"></td>'; });
                rows.push('<td></td><td class="box"></td><td></td><td class="box"></td><td class="box"></td>');
                return '<tbody>'+rows.map(function(c, i){ return '<tr>'+(i ? '' : '<th class="it" rowspan="'+rows.length+'">'+nm+'</th>')+c+'</tr>'; }).join('')+'</tbody>'; }).join('')+'</table>'; }).join('');
        };
        var html = '<!doctype html><html lang="th"><head><meta charset="utf-8"><title>ใบนับห้องเก็บของ</title><link href="https://fonts.googleapis.com/css2?family=Kanit:wght@400;600&display=swap" rel="stylesheet"><style>'+
          '@page{size:A4;margin:12mm}*{box-sizing:border-box}body{font-family:Kanit,sans-serif;font-size:11pt;color:#111;margin:0}'+
          'header{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:1.5pt solid #111;padding-bottom:6pt;margin-bottom:6pt}h1{font-size:16pt;margin:0}'+
          '.meta{display:flex;gap:18pt;font-size:10.5pt}.meta span{display:inline-block;min-width:110pt;border-bottom:1pt dotted #555}'+
          '.how{font-size:10pt;margin:0 0 8pt}h2{font-size:13pt;margin:12pt 0 4pt;break-after:avoid}'+
          'table{width:100%;border-collapse:collapse;table-layout:fixed;margin:0 0 10pt}caption{text-align:left;font-weight:600;font-size:11.5pt;padding:0 0 3pt;break-after:avoid}thead{display:table-header-group}'+
          'thead th{font-size:8.5pt;font-weight:400;color:#444;text-align:left;border-bottom:1pt solid #111;padding:2pt 4pt}tbody{break-inside:avoid;border-bottom:1pt solid #777}'+
          'td{border-bottom:.6pt solid #ccc;padding:0 4pt;height:18.5pt}tbody th{font-weight:600;text-align:left;vertical-align:top;padding:1.5pt 4pt}'+
          '.it{width:31%}.n{width:11.5%}thead .n,td.n{text-align:right}td.box{border:1pt solid #111}</style></head><body><header><h1>ใบนับห้องเก็บของ</h1>'+
          '<div class="meta">วันที่นับ <span></span> ผู้นับ <span></span></div></header>'+
          '<p class="how">ไม่นับของบนชั้นวาง: แพ็คที่ยังไม่เปิดลงช่องแพ็ค แพ็คที่เปิดแล้วลงช่องเศษเป็นชิ้น ยี่ห้ออื่นเขียนในบรรทัดว่าง</p>'+
          part('gen', 'ของทั่วไป')+part('scout', 'ของลูกเสือ')+'</body></html>';
        var fr = document.createElement('iframe'); fr.setAttribute('aria-hidden', 'true'); fr.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
        document.body.appendChild(fr); var dd = fr.contentWindow.document; dd.open(); dd.write(html); dd.close();
        var fire = function(){ try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch(e){ self.flash('พิมพ์ไม่ได้ในหน้านี้'); } setTimeout(function(){ fr.remove(); }, 60000); };
        if (dd.fonts && dd.fonts.ready) dd.fonts.ready.then(function(){ setTimeout(fire, 150); }); else setTimeout(fire, 600);
      };
      var pullOne = function(p, info, key){
        var b = (key && info.brands.filter(function(x){ return x.k === key && x.left > 0; })[0]) || info.brands.filter(function(x){ return x.k === info.onKey && x.left > 0; })[0] || info.brands.filter(function(x){ return x.left > 0; })[0];
        if (!b) return null;
        var u = {id:'u'+Date.now().toString(36)+Math.floor(Math.random()*1e3), pid:p.id, key:b.k, code:b.code, date:TODAY, packs:1, add:b.per||1};
        return {rec:u, key:b.k, per:b.per||1};
      };
      // taking a pack to the shelf adds its pieces to the stock (the stock is what is on the shelf)
      var pullApply = function(rs){
        var sk = Object.assign({}, self.state.stock), adj = [];
        rs.forEach(function(r){ var from = sk[r.rec.pid]||0; sk[r.rec.pid] = from + r.per;
          adj.push({id:'a'+Date.now().toString(36)+Math.floor(Math.random()*1e4), pid:r.rec.pid, date:TODAY, at:nowHM(), from:from, to:from + r.per, note:'หยิบจากห้องเก็บ 1 แพ็ค ('+r.per+' ชิ้น)', by:DATA.myName}); });
        return {stock:sk, adjusts:adj.concat(self.state.adjusts||[])};
      };
      shelf.tabs = shDefs.map(function(d){
        var its = shItems(d[0]), on = d[0] === shKey, total = 0, warn = 0;
        its.forEach(function(p){ if (shopU){ var n = s.stock[p.id]||0; total += n; if (isLow(p.id)) warn++; } else { var i = stInfo(p); if (lowShelf(i) && i.room > 0) warn++; } });
        return {label:d[1], cls:'rm'+(on ? ' on' : '')+(d[0] === 'hist' ? ' end' : ''), sel: on ? 'true' : 'false', dot:'rmd'+(shF && its.some(shPick[shF]) ? ' on '+shF : ''),
          icoM: iconFlags(d[2]).icoM, pick:function(){ self.setState({shelfTab:shGo(d[0]), editId:null, editFull:false}); }}; });
      var shDef = shDefs.filter(function(d){ return d[0] === shKey; })[0];
      shelf.sign = shopU ? 'ชั้น'+shDef[1] : shDef[1];
      shelf.title = shopU ? 'ชั้นวางเครื่องแบบ' : 'ชั้นวางหน้าร้าน'; shelf.hint = shopU ? 'แตะไซส์เพื่อดูหรือแก้ไข' : 'แตะสินค้าเพื่อดูหรือแก้ไข';
      shelf.wrapCls = (shopU ? 'shwrap' : 'shwrap wst')+(shKey === 'vault' ? ' hid' : ''); shelf.vCls = 'card shsub';
      shelf.leg1 = 'มีของ'; shelf.leg2 = shopU ? 'ใกล้หมด' : 'ควรเติมชั้นวาง'; shelf.leg3 = shopU ? 'ความสูงของกองผ้าแทนจำนวนที่มี' : 'ตัวเลขบนป้าย: มีบนชั้น / ควรมี';
      var vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
      if (typeof window !== 'undefined' && !window.__shRz){ window.__shRz = 1; window.addEventListener('resize', function(){ clearTimeout(window.__shRzT); window.__shRzT = setTimeout(function(){ self.setState({vw: window.innerWidth}); }, 150); }); }
      var per = shopU ? (vw >= 1800 ? 12 : vw > 1180 ? 8 : (vw > 760 ? 6 : 4)) : (vw >= 1800 ? 6 : vw > 760 ? 4 : 2), groups = [], gby = {}, needList = [];
      var tagName = function(p){ var base = p.short || String(p.name).split(' · ')[0]; if (p.cat === 'tools' && p.grp){ var t = String(p.name).split(' · ')[0].replace(p.grp, '').trim(); if (t) return t; } return base; };
      (shelf.isRoom ? shItems('gen').concat(shItems('scout')) : shItems(shKey)).forEach(function(p){ var g = shopU ? p.name : (p.grp || 'อื่นๆ'); if (!gby[g]){ gby[g] = {name:g, items:[]}; groups.push(gby[g]); } gby[g].items.push(p); });
      if (!shopU) shAll.forEach(function(x){ var i = stInfo(x.p); if (lowShelf(i) && i.room > 0) needList.push({p:x.p, info:i}); });
      if (shelf.isShelf) groups.forEach(function(g){
        var tot = 0; g.items.forEach(function(p){ tot += s.stock[p.id]||0; });
        for (var r = 0; r < g.items.length; r += per){
          var slots = [];
          for (var i = 0; i < per; i++){
            var p = g.items[r+i];
            if (!p){ slots.push({blank:true, add:false, item:false}); continue; }
            var slC = 'shsl'+(shF && !shPick[shF](p) ? ' dim' : '')+(s.editId === p.id ? ' pk' : '');
            if (shopU){
              var n = s.stock[p.id]||0;
              slots.push({k:p.id, cls:slC, item:true, blank:false, add:false, artCls:'shart u', art: svgUri(stack(foldKind(p), n)), name:p.size, q: n ? String(n) : 'หมด', qCap: n ? (p.part === 'set' ? ' ชุด' : ' ตัว') : '', price:'', two:false,
                tgCls:'shtg one'+(n === 0 ? ' z' : (isLow(p.id) ? ' low' : '')), aria:itemLabel(p.id)+' เหลือ '+n, open: openEditFor(p)});
            } else {
              var info = stInfo(p), k = shelfKind(p), lo = isLow(p.id), fl = !lo && lowShelf(info) && info.room > 0;
              var it = Object.assign({sh: info.shelf, cap: info.cap}, k);
              slots.push({k:p.id, cls:slC, item:true, blank:false, add:false, art: svgUri(shelfArt(it)), artCls:'shart'+(info.shelf && !info.off ? '' : ' none'), name: tagName(p), q: info.off ? 'พักขาย' : String(info.shelf), qCap: info.off ? '' : ' / '+info.cap, price:'', two:true,
                tgCls:'shtg two'+(info.off ? ' z' : (lo && info.shelf > 0 ? ' low' : (fl ? ' fill' : (info.shelf <= 0 ? ' z' : '')))), aria:(p.short || p.name)+' บนชั้น '+info.shelf+' จาก '+info.cap, open: openEditFor(p)});
            }
          }
          var gg = shopU && g.items[0] ? g.items[0].gender : '';
          shelf.tiers.push({first: r === 0, gname: g.name, gxCls: 'shgx'+(gg === 'girl' ? ' gf' : (gg === 'boy' ? ' gm' : '')), gxAria: gg === 'girl' ? 'หญิง' : (gg === 'boy' ? 'ชาย' : ''), gmeta: shopU ? tot+(g.items[0] && g.items[0].part === 'set' ? ' ชุด' : ' ตัว') : '', cls:'shtr'+(r === 0 ? ' g1' : '')+(shopU ? ' u' : ''), cols:'grid-template-columns:repeat('+per+',minmax(0,1fr))', slots:slots});
        }
      });
      if (!shopU){
        if (shelf.isRoom) groups.forEach(function(g){
          var cr = g.items.map(function(p){ var info = stInfo(p); if (!info.known) return null; var lo = lowShelf(info);
            // one box per item with its whole name; one line per brand, each with its own ↑
            var bs = info.brands.filter(function(b){ return b.bought || b.pulled; }).sort(function(x, y){ return (y.k === info.onKey) - (x.k === info.onKey) || (y.left > 0) - (x.left > 0); });
            if (!bs.length) return null;
            var nm = p.short || String(p.name).split(' · ')[0]; if (p.cat === 'tools' && p.grp && nm.indexOf(p.grp) < 0) nm = String(p.name).split(' · ')[0];
            return {name: nm, total: info.room > 0 ? info.room+' ชิ้น' : 'หมด', cls:'shcr'+(info.room > 0 ? '' : ' out'),
              brands: bs.map(function(b){ var can = b.left > 0 && !info.off;
                return {name: b.label || b.code || 'ไม่ระบุยี่ห้อ', full: (b.label || b.code)+': แพ็คละ '+b.per+' ชิ้น', q: b.left+' แพ็ค', cls:'crb'+(b.left > 0 ? '' : ' z'), upCls:'crup'+(can ? (lo ? ' go' : '') : ' dis'),
                  aria:'หยิบ '+nm+' '+(b.label || '')+' ขึ้นชั้น 1 แพ็ค',
                  pull: function(){ if (self.state.role !== 'owner'){ self.flash('เฉพาะเจ้าของระบบ'); return; } if (b.left <= 0){ self.flash('ห้องเก็บหมดแล้ว'); return; } if (info.off){ self.flash('พักขายอยู่ เปิดขายก่อน'); return; }
                    self.setState({shAsk:{pids:[p.id], key:b.k}}); }}; })}; }).filter(Boolean);
          if (cr.length) shelf.crates.push({name:g.name, list:cr});
        });
        // the subsidy room: counted on its own, not in the shop's stock, alerts or purchase requests
        var subs = s.subs || [];
        shelf.hasSubs = subs.length > 0;
        shelf.subTot = subs.reduce(function(a, x){ return a + (x.left||0); }, 0); 
        // vault sales live on each item (item.sales) and never touch the shop's sales or the cash drawer
        var vs = []; subs.forEach(function(x){ (x.sales||[]).forEach(function(v){ vs.push({v:v, x:x}); }); });
        vs.sort(function(a, b){ var p = a.v.date+' '+a.v.at, q = b.v.date+' '+b.v.at; return p === q ? (a.v.id < b.v.id ? 1 : -1) : (p < q ? 1 : -1); });
        var vSum = function(t){ return baht(vs.reduce(function(a, r){ return a + (t(r.v) ? r.v.n*r.v.price : 0); }, 0)); };
        shelf.subSt = [{k:'เหลือ', v:shelf.subTot+' ชิ้น'}, {k:'มูลค่าคงเหลือ', v:baht(subs.reduce(function(a, x){ return a + (x.left||0)*(x.price||0); }, 0))},
          {k:'ขายวันนี้', v:vSum(function(v){ return v.date === TODAY; })}, {k:'เงินสด', v:vSum(function(v){ return v.pay !== 'transfer'; })}, {k:'เงินโอน', v:vSum(function(v){ return v.pay === 'transfer'; })}, {k:'ขายรวม', v:vSum(function(){ return true; })}];
        shelf.svNone = !vs.length; shelf.svMore = vs.length > 10; shelf.svMoreL = s.svAll ? 'ย่อรายการ' : 'ทั้งหมด ('+vs.length+')'; shelf.svAll = function(){ self.setState({svAll:!self.state.svAll}); };
        shelf.sales = (s.svAll ? vs : vs.slice(0, 10)).map(function(r){ var v = r.v, ask = s.svDel === v.id;
          return {d:thD2(v.date)+' '+v.at, name:r.x.name, by:v.by, q:'×'+v.n, pay:v.pay === 'transfer' ? 'โอน' : 'เงินสด', payM:icoStyle(v.pay === 'transfer' ? 'transfer' : 'cash'), amt:baht2(v.n*v.price), own:isOwner, xCls:'svx'+(ask ? ' ask' : ''), xL: ask ? 'ลบ?' : '×',
            del:function(){ if (self.state.role !== 'owner'){ self.flash('เฉพาะเจ้าของระบบ'); return; } if (self.state.svDel !== v.id){ self.setState({svDel:v.id}); return; }
              self.setState({svDel:null, subs:(self.state.subs||[]).map(function(x){ if (x.id !== r.x.id || !(x.sales||[]).some(function(y){ return y.id === v.id; })) return x; var t = (x.left||0) + v.n;
                return Object.assign({}, x, {left:t, sales:x.sales.filter(function(y){ return y.id !== v.id; }), log:[{date:TODAY, at:nowHM(), from:x.left||0, to:t, by:DATA.myName}].concat(x.log||[]).slice(0, 60)}); })});
              self.flash('ลบรายการขาย '+r.x.name+' แล้ว (+'+v.n+')'); }}; });
        shelf.subs = subs.map(function(x){ return {name:x.name, brand:x.brand, full:x.full||x.brand, left:x.left||0, of:'/ '+x.bought+' '+x.unit, price: baht2(x.price), cost: baht2(x.cost), cls:'shcr kb'+(x.left > 0 ? '' : ' out'),
          open:function(){ self.setState({subId:x.id, subN:null, subP:null, subQ:'1', subMode:'sell', subPay:'cash'}); }}; });
        var sx0 = subs.filter(function(x){ return x.id === s.subId; })[0];
        if (sx0){
          var sN = s.subN != null ? s.subN : String(sx0.left), sP = s.subP != null ? s.subP : String(sx0.price), nN = parseInt(sN, 10), nP = Number(sP);
          var okS = sN !== '' && nN >= 0 && nN <= sx0.bought && sP !== '' && nP >= 0, chS = nN !== sx0.left || nP !== sx0.price;
          var setN = function(d){ return function(){ self.setState({subN:String(Math.max(0, Math.min(sx0.bought, (nN||0) + d)))}); }; };
          var sell = !isOwner || s.subMode !== 'edit', nQ = parseInt(s.subQ, 10), okQ = nQ >= 1 && nQ <= (sx0.left||0);
          var setQ = function(d){ return function(){ self.setState({subQ:String(Math.max(1, Math.min(Math.max(1, sx0.left||0), (nQ||0) + d)))}); }; };
          var pick = function(k, v, l, ic, on){ return {label:l, icoM:icoStyle(ic), cls:'segb'+(on ? ' on' : ''), pick:function(){ var o = {}; o[k] = v; self.setState(o); }}; };
          var doSell = function(){ if (!okQ){ self.flash(sx0.left > 0 ? 'ใส่จำนวนที่ขาย' : sx0.name+' หมดแล้ว'); return; }
            var st = self.state, pay = st.subPay === 'transfer' ? 'transfer' : 'cash', cur = (self.state.subs||[]).filter(function(x){ return x.id === sx0.id; })[0];
            if (!cur || (cur.left||0) < nQ){ self.flash('เหลือ '+(cur ? cur.left||0 : 0)+' '+sx0.unit); return; }
            var rec = {id:'v'+Date.now().toString(36)+Math.floor(Math.random()*1e4), date:TODAY, at:nowHM(), n:nQ, price:cur.price, cost:cur.cost, pay:pay, by: DATA.myName};
            self.setState({subs:self.state.subs.map(function(x){ return x.id === sx0.id ? Object.assign({}, x, {left:x.left - nQ, sales:[rec].concat(x.sales||[])}) : x; }), subId:null, subN:null, subP:null, subQ:'1'});
            self.flash('ขาย '+sx0.name+' ×'+nQ+' แล้ว: '+baht2(nQ*cur.price)); };
          var hist = (sx0.log||[]).map(function(g){ return {k:g.date+' '+g.at, d:thD2(g.date)+' '+g.at, by:g.by, t:g.from+' → '+g.to}; }).concat((sx0.sales||[]).map(function(g){ return {k:g.date+' '+g.at, d:thD2(g.date)+' '+g.at, by:g.by, t:'ขาย '+g.n}; })).sort(function(a, b){ return a.k < b.k ? 1 : a.k > b.k ? -1 : 0; });
          shelf.sub = {isSell:sell, isEdit:!sell, q:s.subQ, qMinus:setQ(-1), qPlus:setQ(1), onQ:function(e){ self.setState({subQ:e.target.value.replace(/\D/g, '')}); }, qWarn:nQ > (sx0.left||0), qWarnT:'เหลือ '+(sx0.left||0)+' '+sx0.unit,
            modes:[pick('subMode', 'sell', 'ขายสินค้า', 'receipt', sell), pick('subMode', 'edit', 'แก้ไขยอด', 'pencil', !sell)], pays:[pick('subPay', 'cash', 'เงินสด', 'cash', s.subPay !== 'transfer'), pick('subPay', 'transfer', 'โอน', 'transfer', s.subPay === 'transfer')],
            goL: sell ? 'ขาย '+baht2((okQ ? nQ : 0)*sx0.price) : 'บันทึก',
            open:true, name:sx0.name, full:sx0.full||sx0.brand, date:thD2(sx0.date), unit:sx0.unit, left:sx0.left, bought:sx0.bought, price:baht2(sx0.price), cost:baht2(sx0.cost), n:sN, p:sP, owner:isOwner,
            minus:setN(-1), plus:setN(1), onN:function(e){ self.setState({subN:e.target.value.replace(/\D/g, '')}); }, onP:function(e){ self.setState({subP:e.target.value}); },
            warn: sN !== '' && nN > sx0.bought ? 'มากกว่าที่ซื้อมา ('+sx0.bought+')' : '', hasWarn: sN !== '' && nN > sx0.bought,
            goCls:'btn'+((sell ? okQ : okS && chS) ? '' : ' dis'), close:function(){ self.setState({subId:null, subN:null, subP:null}); },
            log:hist.slice(0, 5), hasLog:hist.length > 0,
            go: sell ? doSell : function(){ if (self.state.role !== 'owner'){ self.flash('เฉพาะเจ้าของระบบ'); return; } if (!okS || !chS) return;
              self.setState({subs:(self.state.subs||[]).map(function(x){ if (x.id !== sx0.id) return x;
                return Object.assign({}, x, {left:nN, price:nP, log: nN === x.left ? (x.log||[]) : [{date:TODAY, at:nowHM(), from:x.left, to:nN, by:DATA.myName}].concat(x.log||[]).slice(0, 60)}); }), subId:null, subN:null, subP:null});
              self.flash('บันทึก '+sx0.name+' แล้ว'); }};
        }
        shelf.hasCrates = shelf.crates.length > 0; shelf.noCrates = !shelf.hasCrates; shelf.storeSub = 'ลังของ'+shDef[1];
        var nn = needList.length;
        shelf.fillLabel = nn ? 'เติมชั้นวาง ('+nn+')' : 'เติมชั้นวาง'; shelf.fillCls = 'btn shb'+(nn ? '' : ' dis');
        shelf.fill = function(){ if (self.state.role !== 'owner'){ self.flash('เฉพาะเจ้าของระบบ'); return; } if (!nn){ self.flash('ไม่มีสินค้าที่ต้องเติม'); return; }
          self.setState({shAsk:{pids:needList.map(function(x){ return x.p.id; })}}); };
        // confirmation before packs leave the storeroom: what goes up, and what the shelf and storeroom become
        if (s.shAsk && s.shAsk.pids && s.shAsk.pids.length){
          var askRows = [];
          s.shAsk.pids.forEach(function(id){ var p = PMAP[id]; if (!p) return; var info = stInfo(p), r0 = pullOne(p, info, s.shAsk.key); if (!r0) return;
            var bl = info.brands.filter(function(b){ return b.k === r0.key; })[0] || {};
            askRows.push({name: p.short || p.name, brand: bl.label || r0.key, add: '+'+r0.per, from: String(info.shelf), to: String(info.shelf + r0.per), left: 'ห้องเก็บเหลือ '+Math.max(0, (bl.left||1) - 1)+' แพ็ค'}); });
          var closeAsk = function(){ self.setState({shAsk:null}); };
          shelf.ask = {open: askRows.length > 0, rows: askRows, title: 'หยิบของขึ้นชั้นวาง',
            sub: askRows.length === 1 ? '1 แพ็คจากห้องเก็บ' : askRows.length+' รายการ: รายการละ 1 แพ็ค', close: closeAsk,
            ok: function(){ if (self.state.role !== 'owner'){ self.flash('เฉพาะเจ้าของระบบ'); return; }
              var add = [], rs = [], sh = Object.assign({}, self.state.shelf||{});
              (self.state.shAsk && self.state.shAsk.pids || []).forEach(function(id){ var p = PMAP[id]; if (!p) return; var r0 = pullOne(p, stInfo(p), self.state.shAsk.key); if (r0){ rs.push(r0); add.push(r0.rec); if (!sh[id]) sh[id] = r0.key; } });
              if (!rs.length){ self.setState({shAsk:null}); self.flash('ห้องเก็บหมดแล้ว'); return; }
              self.setState(Object.assign({pulls:add.concat(self.state.pulls||[]), shelf:sh, shAsk:null}, pullApply(rs)));
              self.flash(rs.length === 1 ? 'หยิบ '+askRows[0].name+' ขึ้นชั้นแล้ว (+'+rs[0].per+')' : 'หยิบขึ้นชั้นแล้ว '+rs.length+' แพ็ค'); }};
        }
      }
    }
    var stockCols = colsDef.map(function(c){
      var groups = [], by = {}, total = 0;
      PRODUCTS.filter(function(p){ return p.shop===(shopU?'u':'s') && (shopU ? p.part===c[0] : p.cat===c[0]); }).forEach(function(p){
        total += s.stock[p.id];
        if (!stPass(p)) return;
        if (!by[p.name]){ by[p.name] = Object.assign({name:p.name, giCls:'gico gi-'+stTone(p)+gx(p.name), tiles:[]}, iconFlags(p.icon, p), sFlags(p.icon, p)); groups.push(by[p.name]); }
        by[p.name].tiles.push(mkStockTile(p)); if (tlOn){ by[p.name].tl = by[p.name].tl || []; by[p.name].tl.push(tlRow(p)); } by[p.name].sum = (by[p.name].sum||0) + s.stock[p.id];
      });
      groups.forEach(function(g){ g.sumTxt = shopU ? g.sum+' ชิ้น' : (g.tiles[0].price); });
      return Object.assign({title:c[1], tlCls:'tlgrid'+(shopU ? '' : ' wide'), tlHeads: shopU, giCls:'gico '+(shopU ? 'gi-boy' : 'gi-'+c[0]), total:total, ledCls: shopU ? 'led' : 'led two', groups:groups, tilesCls: shopU ? 'stiles' : 'stiles wide'}, iconFlags(c[2]), sFlags(c[2]));
    }).filter(function(c){ return c.groups.length; });
    // count sheet: the whole shop on one sheet, like the paper count; only the rows filled in are saved
    var cs = {open:false, groups:[], openBtn:function(){ if (self.state.role !== 'owner'){ self.flash('เฉพาะเจ้าของระบบ'); return; } self.setState({csOpen:true, csDate:self.state.csDate || TODAY}); }};
    if (s.csOpen){
      var csV = s.csVals || {}, csShop = shopU ? 'u' : 's', csQ = (s.csQ||'').trim().toLowerCase(), csToks = csQ ? csQ.split(/\s+/) : [];
      var setV = function(pid, v){ var o = Object.assign({}, self.state.csVals||{}); if (v === null || v === '') delete o[pid]; else o[pid] = String(Math.max(0, parseInt(v,10)||0)); self.setState({csVals:o}); };
      var csGroups = [], csBy = {}, nCnt = 0, nOff = 0, net = 0, nAll = 0;
      PRODUCTS.filter(function(p){ return p.shop === csShop && !p.mergedInto && !offS[p.id] && PMAP[p.id]; }).forEach(function(p){
        var sysN = s.stock[p.id]||0, raw = csV[p.id], has = raw != null, n = has ? parseInt(raw,10)||0 : null, dq = has ? n - sysN : 0;
        nAll++; if (has){ nCnt++; if (dq){ nOff++; net += dq; } }
        var hay = (p.name+' '+(p.size||'')).toLowerCase(), sz = String(p.size||'').toLowerCase();
        if (csToks.length && !csToks.every(function(t){ var tt = t.replace(/^#/, ''); return (sz && sz === tt) || hay.indexOf(t) >= 0; })) return;
        var key = shopU ? p.name : (p.cat || 'other');
        if (!csBy[key]){ csBy[key] = Object.assign({name: shopU ? p.name : ((colsDef.filter(function(c){ return c[0] === p.cat; })[0]||[])[1] || 'อื่นๆ'), giCls:'gico gi-'+stTone(p)+gx(p.name), rows:[], ids:[]}, iconFlags(p.icon, p), sFlags(p.icon, p)); csGroups.push(csBy[key]); }
        var g = csBy[key]; g.ids.push(p.id);
        g.rows.push({id:'cs_'+p.id, label: shopU ? (p.size ? '#'+p.size : p.name) : (p.short || String(p.name).split(' · ')[0]), sys:String(sysN), sysCls:'cssys'+(sysN === 0 ? ' z' : ''), val: has ? String(n) : '', holder:String(sysN),
          rowCls:'csrow'+(has ? (dq ? ' off' : ' ok') : ''), tag: has ? (dq ? (dq > 0 ? '+'+dq : '−'+(-dq)) : '✓') : 'ตรง', tagCls:'cstag'+(has ? (dq > 0 ? ' plus' : (dq < 0 ? ' minus' : ' ok')) : ''),
          aria:'นับได้ '+(shopU ? itemLabel(p.id) : p.name),
          onVal:function(e){ setV(p.id, e.target.value); },
          minus:function(){ var c = (self.state.csVals||{})[p.id]; setV(p.id, Math.max(0, (c == null ? sysN : parseInt(c,10)||0) - 1)); },
          plus:function(){ var c = (self.state.csVals||{})[p.id]; setV(p.id, (c == null ? sysN : parseInt(c,10)||0) + 1); },
          same:function(){ setV(p.id, sysN); }});
      });
      csGroups.forEach(function(g){ var left = g.ids.filter(function(id){ return csV[id] == null; }), done = g.ids.length - left.length;
        g.meta = done ? 'นับแล้ว '+done+'/'+g.ids.length : g.ids.length+' รายการ';
        g.allOk = function(){ var o = Object.assign({}, self.state.csVals||{}); left.forEach(function(id){ o[id] = String(self.state.stock[id]||0); }); self.setState({csVals:o}); };
        g.okCls = 'btn ghost sm csok'+(left.length ? '' : ' dis'); g.okDis = left.length ? null : 'true';
        g.clear = function(){ var o = Object.assign({}, self.state.csVals||{}); g.ids.forEach(function(id){ delete o[id]; }); self.setState({csVals:o}); };
        g.clrCls = 'btn quiet sm'+(done ? '' : ' dis'); g.clrDis = done ? null : 'true'; });
      var csDate = s.csDate || TODAY;
      cs = Object.assign(cs, {open:true, groups:csGroups, none: !csGroups.length, q:s.csQ||'', date:csDate, maxD:TODAY,
        title:'นับสต็อก'+(shopU ? 'เครื่องแบบ' : 'เครื่องเขียน'), col1: shopU ? 'ไซส์' : 'รายการ',
        sum: nCnt ? 'นับแล้ว '+nCnt+' จาก '+nAll+' รายการ: ตรง '+(nCnt-nOff)+', แก้ '+nOff+(nOff ? ' (สุทธิ '+(net > 0 ? '+' : (net < 0 ? '−' : ''))+Math.abs(net)+' ชิ้น)' : '') : 'ยังไม่ได้กรอก กดตรงเมื่อจำนวนเท่าในระบบ หรือกรอกจำนวนที่นับได้',
        goLabel: nCnt ? 'บันทึก '+nCnt+' รายการ' : 'บันทึกการนับ', goCls:'btn'+(nCnt ? '' : ' dis'),
        onQ:function(e){ self.setState({csQ:e.target.value}); },
        onDate:function(e){ if (okYMD(e.target.value)) self.setState({csDate:e.target.value}); },
        close:function(){ self.setState({csOpen:false}); },
        // a blank paper count sheet: sizes in stock, what the app has, empty boxes to write in (and a spare line per item)
        print:function(){
          var st = self.state, esc = function(t){ return String(t).replace(/[&<>"]/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); };
          var gs = [], gb = {};
          PRODUCTS.filter(function(p){ return p.shop === csShop && !p.mergedInto && !offS[p.id] && PMAP[p.id]; }).forEach(function(p){
            var key = shopU ? p.name : (p.cat || 'other');
            if (!gb[key]){ gb[key] = {name: shopU ? p.name : ((colsDef.filter(function(c){ return c[0] === p.cat; })[0]||[])[1] || 'อื่นๆ'), rows:[]}; gs.push(gb[key]); }
            var n = st.stock[p.id]||0; if (n > 0) gb[key].rows.push([shopU ? (p.size ? '#'+p.size : p.name) : (p.short || String(p.name).split(' · ')[0]), n]); });
          var body = gs.map(function(g){ return '<table><caption>'+esc(g.name)+'</caption><thead><tr><th>'+(shopU ? 'ไซส์' : 'รายการ')+'</th><th class="n">ในระบบ</th><th class="n">นับได้</th><th>หมายเหตุ</th></tr></thead><tbody>'+
            g.rows.map(function(r){ return '<tr><td>'+esc(r[0])+'</td><td class="n">'+r[1]+'</td><td class="box"></td><td></td></tr>'; }).join('')+'<tr class="spare"><td></td><td></td><td class="box"></td><td></td></tr></tbody></table>'; }).join('');
          var html = '<!doctype html><html><head><meta charset="utf-8"><title>ใบนับสต็อก</title><link href="https://fonts.googleapis.com/css2?family=Kanit:wght@400;600&display=swap" rel="stylesheet"><style>'+
            '@page{size:A4;margin:12mm}*{box-sizing:border-box}body{font-family:Kanit,sans-serif;font-size:11pt;color:#111;margin:0}'+
            'header{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:1.5pt solid #111;padding-bottom:6pt;margin-bottom:10pt}h1{font-size:16pt;margin:0}'+
            '.meta{display:flex;gap:18pt;font-size:10.5pt}.meta span{display:inline-block;min-width:110pt;border-bottom:1pt dotted #555}'+
            '.cols{columns:2;column-gap:14pt}table{width:100%;border-collapse:collapse;break-inside:avoid;margin:0 0 10pt}caption{text-align:left;font-weight:600;font-size:11.5pt;padding:0 0 3pt}'+
            'th{font-size:8.5pt;font-weight:400;color:#555;text-align:left;border-bottom:1pt solid #111;padding:2pt 4pt}td{border-bottom:.6pt solid #bbb;padding:0 4pt;height:19pt}'+
            '.n{text-align:right;width:44pt}td.box{width:52pt;border:1pt solid #111}th:last-child,td:last-child{width:auto}tr.spare td{color:#999}'+
            'footer{margin-top:6pt;font-size:8.5pt;color:#666}</style></head><body><header><h1>ใบนับสต็อก'+(shopU ? 'เครื่องแบบ' : 'เครื่องเขียน')+'</h1>'+
            '<div class="meta">วันที่นับ <span></span> ผู้นับ <span></span></div></header><div class="cols">'+body+'</div>'+
            '<footer>พิมพ์จากระบบ '+thD2(TODAY)+' '+nowHM()+' น.: ไซส์ที่ยอดในระบบเป็น 0 ไม่ได้พิมพ์ ถ้าเจอของให้เขียนในบรรทัดว่างของแต่ละรายการ</footer></body></html>';
          var fr = document.createElement('iframe'); fr.setAttribute('aria-hidden', 'true'); fr.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
          document.body.appendChild(fr); var dd = fr.contentWindow.document; dd.open(); dd.write(html); dd.close();
          var fire = function(){ try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch(e){ self.flash('พิมพ์ไม่ได้ในหน้านี้'); } setTimeout(function(){ fr.remove(); }, 60000); };
          if (dd.fonts && dd.fonts.ready) dd.fonts.ready.then(function(){ setTimeout(fire, 150); }); else setTimeout(fire, 600); },
        go:function(){ var st = self.state, v = st.csVals||{}, ids = Object.keys(v).filter(function(id){ return PMAP[id] && PMAP[id].shop === csShop; });
          if (!ids.length){ self.flash('ยังไม่ได้กรอกจำนวนที่นับได้'); return; }
          var sk = Object.assign({}, st.stock), stamp = Date.now().toString(36), at = nowHM(), recs = [], fixed = 0, d = st.csDate || TODAY;
          ids.forEach(function(id, i){ var to = parseInt(v[id],10)||0, from = st.stock[id]||0; if (to !== from){ sk[id] = to; fixed++; }
            recs.push({id:'c'+stamp+i, pid:id, date:d, at:at, from:from, to:to, note:'นับสต็อก', by:DATA.myName}); });
          var rest = Object.assign({}, v); ids.forEach(function(id){ delete rest[id]; });
          self.setState({stock:sk, adjusts:recs.concat(st.adjusts||[]), csVals:rest, csOpen:false, csQ:''});
          self.okFlash('บันทึกการนับแล้ว', recs.length+' รายการ', 'ดูสรุป', function(){ self.setState({toastOk:null, cntDay:d}); }, fixed ? 'แก้ยอด '+fixed+' รายการ' : 'ตรงกับในระบบทั้งหมด'); }});
    }
    var tlQ = (s.tlQ||'').trim().toLowerCase(), tlToks = tlQ ? tlQ.split(/\s+/) : [];
    var tlMatch = function(p, colTitle){ if (!tlToks.length) return true; var hay = (p.name+' '+colTitle).toLowerCase(), sz = String(p.size||'').toLowerCase();
      return tlToks.every(function(t){ var tt = t.replace(/^#/, ''); return (sz && sz === tt) || hay.indexOf(t) >= 0; }); };
    var tlJumpList = [];
    if (tlOn) stockCols = stockCols.map(function(c){
      var ck = (shopU ? 'u' : 's')+':'+c.title, cf = !!tlFold[ck] && !tlToks.length;
      var gs = c.groups.map(function(g){
        var gk = ck+':'+g.name, rows = (g.tl||[]).filter(function(r){ return (!tlOnlyHi || r.hi) && tlMatch(PMAP[r.id], c.title); }), gf = !!tlFold[gk] && !tlOnlyHi && !tlToks.length, nh = rows.filter(function(r){ return r.hi; }).length;
        var gid = 'tlg-'+gk.replace(/[^a-zA-Z0-9\u0E00-\u0E7F]+/g, '-'); if (rows.length) tlJumpList.push({col:c.title, name:g.name, id:gid, n:rows.length});
        return Object.assign({}, g, {tlId:gid, tl: gf ? [] : rows, tlShow: rows.length > 0, gOpen: !gf, gCls:'tlg'+(gf ? ' shut' : ''), gExp: gf ? 'false' : 'true', gMeta: (shopU ? (g.tl||[]).length+' ไซส์' : '')+(nh ? (shopU ? ', ' : '')+'★ '+nh : ''), gTgl: function(){ tlSetFold(gk, !gf); }});
      }).filter(function(g){ return g.tlShow; });
      return Object.assign({}, c, {groups: cf && !tlOnlyHi ? [] : gs, cOpen: !cf || tlOnlyHi, cCls:'ucolh lh tlch'+(cf && !tlOnlyHi ? ' shut' : ''), cExp: cf ? 'false' : 'true', cTgl: function(){ tlSetFold(ck, !cf); }, tlHas: gs.length > 0});
    }).filter(function(c){ return c.tlHas; });
    var tlAllKeys = []; if (tlOn) stockCols.forEach(function(c){ tlAllKeys.push((shopU ? 'u' : 's')+':'+c.title); });
    var tlAnyFold = tlAllKeys.some(function(k){ return tlFold[k]; }) || Object.keys(tlFold).some(function(k){ return k.indexOf((shopU ? 'u' : 's')+':') === 0; });
    var shopProds = PRODUCTS.filter(function(p){ return p.shop===(shopU?'u':'s'); });
    var cLow = shopProds.filter(function(p){ return isLow(p.id); }).length;
    var cOut = shopProds.filter(function(p){ return s.prices[p.id] > 0 && s.stock[p.id] <= 0; }).length;
    var cZero = shopProds.filter(function(p){ return !s.prices[p.id]; }).length;
    var lastRc = s.receipts.filter(function(r){ return PMAP[r.pid] && PMAP[r.pid].shop===(shopU?'u':'s'); })[0];
    var stockSum = [
      {key:'low', value:cLow, label:'ใกล้หมด', tone:'w'},
      {key:'out', value:cOut, label:'หมด', tone:'r'},
      {key:'zero', value:cZero, label:'ยังไม่ตั้งราคา', tone:'n'},
      {key:'want', value: shopProds.filter(function(p){ return DMD[p.id]; }).length, label:'ถูกถามหา', tone:'n'}
    ].map(function(k){ var tone = {low:'a', out:'r', zero:'n', want:'v'}[k.key]; return {value:k.value, label:k.label, i_low:k.key==='low', i_out:k.key==='out', i_zero:k.key==='zero', i_want:k.key==='want', pressed: sf===k.key ? 'true' : 'false', cls:'ktile '+tone+(sf===k.key ? ' on' : '')+(k.value ? '' : ' zero'), pick:function(){ self.setState({stockFilter: sf===k.key ? 'all' : k.key, restockOpen:null}); }}; });
    var stockTabs = [['u','เครื่องแบบ'],['s','เครื่องเขียน']].map(function(t){
      var on = (s.stockShop||'u')===t[0];
      return {label:t[1], isU:t[0]==='u', isS:t[0]==='s', cls:'stab '+t[0]+(on?' on':''), sel: on?'true':'false', go:function(){ self.setState({stockShop:t[0], rcShop:t[0]}); }};
    });
    // edit dialog
    var edit = {open:false, panelCls:'mpanel', title:'', sub:'', stock:0, price:'', cost:'', history:[], noHistory:true, giCls:'gico'};
    if (s.editId && PMAP[s.editId]){
      var ep = PMAP[s.editId];
      var eh = s.receipts.filter(function(r){ return r.pid===ep.id; });
      var ecv = latestCost(s, ep.id);
      var edWho = (s.demand||[]).some(function(d){ return d.pid===ep.id && live(d) && withWho(d); });
      var edPast = (s.demand||[]).filter(function(d){ return d.pid===ep.id && !dmdOpen(d); }).length, edm = DMD[ep.id], edl = (s.demand||[]).filter(function(d){ return d.pid===ep.id && dmdOpen(d); }).sort(function(a,b){ return (b.date+b.time).localeCompare(a.date+a.time); });
      var esg = sugg(ep.id);
      var esince = LASTRC[ep.id] ? 'ตั้งแต่รับเข้าครั้งล่าสุด '+esg.since : '';
      edit = Object.assign({open:true, panelCls:'mpanel cnr '+ep.shop, hasWant: !!edm || edPast > 0, suggText: esg.text, suggWhy: esg.why,
        sgCls:'nx-sug'+(esg.q > 0 ? ' go' : ''), sgTitle: esg.q > 0 ? 'ควรสั่ง '+esg.q+' ชิ้น' : 'ยังไม่ต้องสั่ง',
        sgWhy: esg.q > 0 ? 'ขายไป '+esg.sold+' ชิ้น'+(esg.unmet ? ' ถูกถามหา '+esg.unmet+' ครั้ง' : '')+' เหลือ '+esg.have+' ชิ้น' : 'มีอยู่ '+esg.have+' ชิ้น พอสำหรับที่ขาย'+(esg.unmet ? 'และถูกถามหา' : ''),
        sgSince: esince, hasSince: !!esince, sgTipOn: !!s.sgTip, sgTipTxt:'ขายไป '+esg.sold+' + ถามหา '+esg.unmet+' − มีอยู่ '+esg.have+' = '+esg.q+' ชิ้น', sgTipTog:function(){ self.setState({sgTip:!self.state.sgTip}); },
        askOn: !!edm, askOff: !edm, askCls: 'nx-ask'+(edWho ? ' nx-askb' : ''), askRole: edWho ? 'button' : 'group', askTab: edWho ? '0' : '-1', askGo: function(){ if (edWho) self.openWaitFor(ep.id); }, askN: edm ? edm.n : 0, askSub: edm ? edm.sub : 0, askLost: edm ? edm.lost : 0, askNote: LASTRC[ep.id] ? 'ตั้งแต่รับเข้า '+esg.since : 'ยังไม่เคยรับเข้า',
        askPast: edPast ? 'ก่อนรับเข้าครั้งล่าสุดเคยถูกถามหาอีก '+edPast+' ครั้ง' : '', hasAskPast: edPast > 0,
        wantText: (edm ? 'ลูกค้าถามหา '+edm.n+' ครั้ง'+sinceLabel(ep.id)+': ได้ไซส์อื่นแทน '+edm.sub+', ไม่ได้ซื้อ '+edm.lost : 'ยังไม่มีคนถามหาตั้งแต่รับเข้าครั้งล่าสุด')+(edPast ? ' (ก่อนรับเข้าครั้งนั้นเคยถามหา '+edPast+' ครั้ง)' : ''),
        pastWant: (s.demand||[]).filter(function(d){ return d.pid===ep.id && !dmdOpen(d); }).length,
        wantRows: edl.map(function(d){ return {date:thD2(d.date)+' '+d.time, text: d.got ? 'ได้ '+itemLabel(d.got)+' แทน' : 'ไม่ได้ซื้อของ'}; }), title:itemLabel(ep.id), sub:(ep.shop==='u'?'เครื่องแบบ':'เครื่องเขียน'), stock:s.stock[ep.id], price: s.prices[ep.id] ? baht(s.prices[ep.id]) : 'ยังไม่ตั้ง', cost: ecv ? baht2(ecv) : '—',
        history: eh.map(function(r){ var bb = r.batch && s.batches[r.batch]; return {tags: docTags(bb, r.memo), d2: thD2(r.date), cls:'ihrow'+(bb && bb.voided ? ' void' : ''), open:function(){ if (r.batch) self.setState({rcvId:r.batch, rcvDoc:'memo', rcvPid:r.pid, rcvVoidAsk:false}); }, hasDoc: !!(bb && (bb.memo || bb.po)), qty:'+'+r.qty, date:thDate(r.date), memo:(r.memo||'ไม่ระบุเลขที่')+(r.batch && s.batches[r.batch] && s.batches[r.batch].voided ? ' (ยกเลิกแล้ว)' : '')}; }), noHistory: eh.length===0, giCls:'gico gi-'+stTone(ep)}, iconFlags(ep.icon, ep), sFlags(ep.icon, ep));
    }
    // brands bought for this item, from store receipts: cheapest first, with the profit at today's price
    edit.brands = []; edit.hasBrands = false; edit.pullRows = [];
    edit.isS = !!(edit.open && ep.shop === 's'); edit.stockK = edit.isS ? 'บนชั้น' : 'คงเหลือ'; edit.statCls = 'mstats'+(edit.isS ? ' four' : ''); edit.room = '—';
    if (edit.isS) edit.title = (ep.cat !== 'tools' && ep.short) || String(edit.title).split(' · ')[0];
    edit.canSale = !!(edit.open && ep.shop === 's' && isOwner);
    edit.sale = !edit.canSale ? [] : [['เปิดขาย',false],['พักขาย',true]].map(function(o){ return {label:o[0], cls:'segb'+(!!offS[ep.id] === o[1] ? ' on' : ''), pick:function(){
      var m = Object.assign({}, self.state.offSale||{}); if (!!m[ep.id] === o[1]) return; if (o[1]) m[ep.id] = true; else delete m[ep.id];
      self.setState({offSale:m}); self.flash(o[1] ? 'พักขาย '+(ep.short || ep.name)+' แล้ว' : 'เปิดขาย '+(ep.short || ep.name)+' แล้ว'); }}; });
    if (edit.open){
      var bMap = {}, bKeys = [], bPrice = s.prices[ep.id] || 0, onKey = (s.shelf||{})[ep.id] || null, pDate = s.pullDate || TODAY;
      var epBase = String(ep.short || ep.name || '').split(' · ')[0];
      (s.costs||[]).forEach(function(c){ if (c.pid !== ep.id) return; var k = brandKey(c);
        if (!bMap[k]){ bMap[k] = {k:k, last:null, any:c, n:0, ids:[], bought:0, label:''}; bKeys.push(k); }
        var g = bMap[k]; g.ids.push(c.id); if (c.label && !g.label) g.label = c.label; if (c.code) g.code = c.code; if (c.desc && !g.desc) g.desc = c.desc;
        g.bought += Number(c.qty)||0; if (c.cost){ g.n++; if (!g.last || c.date > g.last.date) g.last = c; } });
      var myPulls = (s.pulls||[]).filter(function(u){ return u.pid === ep.id; }).sort(function(a, b){ return b.date.localeCompare(a.date) || String(b.id).localeCompare(String(a.id)); });
      var bList = bKeys.map(function(k){ return bMap[k]; }).sort(function(a, b){ return (a.k === onKey ? -1 : 0) - (b.k === onKey ? -1 : 0) || (a.last ? a.last.cost : 1e9) - (b.last ? b.last.cost : 1e9); });
      var cheapest = null; bList.forEach(function(g){ if (g.last && (!cheapest || g.last.cost < cheapest.last.cost)) cheapest = g; });
      var setShelf = function(g, extra){ var st = self.state, sh = Object.assign({}, st.shelf||{}), pn = Object.assign({}, st.pnames||{}), pl = Object.assign({}, st.plabels||{});
        sh[ep.id] = g.k;
        var sub = (g.label || g.desc || '').slice(0, 40), nm = g.code ? epBase+' · '+g.code : epBase;
        pl[ep.id] = {short: (PMAP[ep.id] && PMAP[ep.id].short) || epBase, sub: sub}; pn[ep.id] = nm;
        if (PMAP[ep.id]){ PMAP[ep.id].short = pl[ep.id].short; PMAP[ep.id].sub = sub; PMAP[ep.id].name = nm; }
        self.setState(Object.assign({shelf:sh, pnames:pn, plabels:pl, brDel:null}, extra||{})); };
      edit.hasBrands = bList.length > 0; edit.pullDate = pDate;
      edit.onPullDate = function(e){ if (okYMD(e.target.value)) self.setState({pullDate:e.target.value}); };
      edit.brandsNote = 'การ์ดขายจะแสดงยี่ห้อที่วางขายอยู่ กำไรคิดจากราคาขายตอนนี้ '+baht(bPrice);
      var roomN = 0, roomK = false;
      edit.brands = bList.map(function(g){ var c = g.last, on = g.k === onKey, pulled = 0, lastPull = null, asking = s.brDel === g.k;
        myPulls.forEach(function(u){ if (u.key === g.k){ pulled += Number(u.packs)||0; if (!lastPull) lastPull = u; } });
        var left = g.bought - pulled, pf = c ? bPrice - c.cost : 0, pct = c && bPrice ? Math.round(pf / bPrice * 100) : 0;
        var store = g.bought ? 'ซื้อ '+g.bought+' แพ็ค, ขึ้นชั้นแล้ว '+pulled+', '+(left > 0 ? 'เหลือในคลัง '+left+' แพ็ค' : 'คลังหมดแล้ว') : (pulled ? 'ขึ้นชั้นแล้ว '+pulled+' แพ็ค' : '');
        var gPer = Number((g.last || g.any).per)||1, canUp = left > 0; roomN += Math.max(0, left) * gPer; roomK = roomK || g.bought > 0;
        return {cardCls:'bc'+(on ? ' on' : ''), asking: asking, binCls:'bcb bin'+(asking ? ' ask' : ''), onCls:'bcb sel'+(on ? ' on' : ''), onStr: on ? 'true' : 'false', upCls:'bcb up'+(canUp ? '' : ' dis'),
          vCost: c ? baht2(c.cost) : '—', vProfit: c && bPrice ? (pf < 0 ? '−' : '')+baht2(Math.abs(pf)) : '—', vPer: gPer > 1 ? gPer+' ชิ้น' : '—', vLeft: g.bought || pulled ? Math.max(0, left)+' แพ็ค' : '—', leftCls: (g.bought || pulled) && left <= 0 ? 'z' : '',
          code: g.code||'', hasCode: !!g.code, shop: (c && c.store)||'', hasShop: !!(c && c.store), buyD: c ? thD2(c.date) : '', hasTags: !!(g.code || (c && c.store)),
          name: g.label || (g.desc || 'ไม่มีชื่อ').slice(0, 60), full: g.desc || g.label || '', hasFull: !!(g.label && g.desc && g.desc !== g.label),
          meta: [g.code ? 'รหัส '+g.code : '', c && c.store, c ? 'ซื้อล่าสุด '+thDate(c.date) : 'ยังไม่มีราคาทุน'].filter(Boolean).join(', '),
          store: store, hasStore: !!store, storeCls: 'brst'+(g.bought && left <= 0 ? ' out' : ''), lastPull: lastPull ? 'ขึ้นชั้นล่าสุด '+thDate(lastPull.date) : '', hasLastPull: !!lastPull,
          cost: c ? baht2(c.cost)+'/ชิ้น' : '—', pack: c && c.per > 1 ? baht2(c.packPrice)+' ÷ '+c.per+' ชิ้น' : '',
          profit: !c ? 'ใส่ทุนได้จากใบเสร็จ' : (bPrice ? (pf >= 0 ? 'กำไร '+baht2(pf)+' ('+pct+'%)' : 'ขาดทุน '+baht2(-pf)) : 'ยังไม่ตั้งราคาขาย'), pCls: 'brp'+(!c ? ' mute' : (pf < 0 ? ' bad' : '')),
          on: on, off: !on, rowCls: 'brrow'+(on ? ' on' : ''), best: bList.length > 1 && cheapest === g,
          canPull: g.bought > 0, pullLabel: 'ขึ้นชั้น 1 แพ็ค', pullAria: 'หยิบ '+(g.label || g.code || '')+' จากคลังขึ้นชั้น 1 แพ็ค',
          pull: function(){ if (self.state.role !== 'owner'){ self.flash('เฉพาะเจ้าของระบบ'); return; } if (left <= 0){ self.flash('ห้องเก็บหมดแล้ว'); return; }
            var d = self.state.pullDate || TODAY, u = {id:'u'+Date.now().toString(36), pid:ep.id, key:g.k, code:g.code||'', date:d, packs:1};
            // like ↑ on the shelf page: the pack's pieces join the stock, and undo takes them back
            var nPer = Number((g.last || g.any).per)||1, sFrom = self.state.stock[ep.id]||0, sk = Object.assign({}, self.state.stock); u.add = nPer; sk[ep.id] = sFrom + nPer;
            setShelf(g, {pulls:[u].concat(self.state.pulls||[]), stock:sk, adjusts:[{id:'a'+Date.now().toString(36)+Math.floor(Math.random()*1e4), pid:ep.id, date:d, at:nowHM(), from:sFrom, to:sFrom + nPer, note:'หยิบจากห้องเก็บ 1 แพ็ค ('+nPer+' ชิ้น)', by:DATA.myName}].concat(self.state.adjusts||[])});
            self.flash('ขึ้นชั้น '+(g.label || g.code)+' 1 แพ็ค (+'+nPer+') วันที่ '+thDate(d)+(left - 1 > 0 ? ' เหลือในคลัง '+(left-1)+' แพ็ค' : ' คลังหมดแล้ว')); },
          sell: function(){ if (self.state.role !== 'owner'){ self.flash('เฉพาะเจ้าของระบบ'); return; } if (on) return; setShelf(g); self.flash('การ์ดแสดง '+(g.label || g.code || '')+' แล้ว'); },
          delLabel: asking ? 'ลบจริง' : 'ลบ', delCls: 'btn quiet brdel'+(asking ? ' ask' : ''), delAria: 'ลบยี่ห้อ '+(g.label || g.desc || g.code || ''),
          del: function(){ if (self.state.role !== 'owner'){ self.flash('เฉพาะเจ้าของระบบ'); return; }
            if (self.state.brDel !== g.k){ self.setState({brDel:g.k}); return; }
            var sh = Object.assign({}, self.state.shelf||{}); if (sh[ep.id] === g.k) delete sh[ep.id];
            self.setState({costs:(self.state.costs||[]).filter(function(x){ return g.ids.indexOf(x.id) < 0; }), shelf:sh, brDel:null}); self.flash('ลบยี่ห้อแล้ว'); }}; });
      if (roomK) edit.room = roomN;
      edit.morePulls = myPulls.length > 3; edit.pullTogL = s.pullAll ? 'ย่อรายการ' : 'ดูทั้งหมด '+myPulls.length; edit.pullTog = function(){ self.setState({pullAll:!self.state.pullAll}); };
      edit.pullRows = myPulls.slice(0, s.pullAll ? 99 : 3).map(function(u){ var g = bMap[u.key], uPer = u.add || (g ? Number((g.last || g.any).per)||1 : 1);
        return {date: thD2(u.date), name: g ? (g.label || g.code || g.desc) : (u.code || u.key), packs: '+'+uPer*(Number(u.packs)||1)+' ชิ้น',
          undo: function(){ if (self.state.role !== 'owner'){ self.flash('เฉพาะเจ้าของระบบ'); return; }
            var o = {pulls:(self.state.pulls||[]).filter(function(x){ return x.id !== u.id; })};
            if (u.add){ var f0 = self.state.stock[ep.id]||0, t0 = Math.max(0, f0 - u.add), sk = Object.assign({}, self.state.stock); sk[ep.id] = t0; o.stock = sk;
              o.adjusts = [{id:'a'+Date.now().toString(36)+Math.floor(Math.random()*1e4), pid:ep.id, date:TODAY, at:nowHM(), from:f0, to:t0, note:'คืนเข้าห้องเก็บ 1 แพ็ค ('+u.add+' ชิ้น)', by:DATA.myName}].concat(self.state.adjusts||[]); }
            self.setState(o); self.flash('ลบรายการขึ้นชั้นแล้ว'+(u.add ? ' (−'+u.add+')' : '')); }}; });
      edit.hasPulls = edit.pullRows.length > 0;
      // add a brand by hand (one already on the shelf from an older purchase, without a receipt)
      var bc = (s.brCode||'').trim(), bl = (s.brLabel||'').replace(/\s+/g,' ').trim(), bcost = Number(s.brCost)||0, bDup = bc && bMap[bc];
      edit.brAdd = !!s.brAdd; edit.brAddOff = !s.brAdd; edit.brCode = s.brCode||''; edit.brLabel = s.brLabel||''; edit.brCost = s.brCost||'';
      edit.brOk = !!(bl && !bDup); edit.brGoCls = 'btn sm'+(bl && !bDup ? '' : ' dis'); edit.brWarn = bDup ? 'มีรหัสนี้อยู่แล้ว' : ''; edit.hasBrWarn = !!bDup;
      edit.brOpen = function(){ self.setState({brAdd:true, brCode:'', brLabel:'', brCost:''}); }; edit.brClose = function(){ self.setState({brAdd:false}); };
      edit.onBrCode = function(e){ self.setState({brCode:e.target.value}); }; edit.onBrLabel = function(e){ self.setState({brLabel:e.target.value}); }; edit.onBrCost = function(e){ self.setState({brCost:e.target.value}); };
      edit.brGo = function(){ if (self.state.role !== 'owner'){ self.flash('เฉพาะเจ้าของระบบ'); return; } if (!bl || bDup){ self.flash(bDup ? 'มีรหัสนี้อยู่แล้ว' : 'ใส่ชื่อยี่ห้อ'); return; }
        var rec = {id:'k'+Date.now().toString(36), pid:ep.id, date:TODAY, cost: bcost > 0 ? Math.round(bcost*100)/100 : null, store:'', code:bc, label:bl, desc:bl, per:1, packPrice: bcost > 0 ? bcost : 0, qty:0, no:''};
        var g = {k: brandKey(rec), code: bc, label: bl, desc: bl};
        self.setState({costs:[rec].concat(self.state.costs||[]), brAdd:false}); setShelf(g); self.flash('เพิ่ม '+bl+' และตั้งเป็นยี่ห้อที่วางขายแล้ว'); };
    }
    var todo = {show:false, rows:[], list:[]};
    if (shOn){
      var tdN = function(k){ return String(shAll.filter(function(x){ return shPick[k](x.p); }).length); };
      var tdRow = function(k, l, n, go, on){ return {label:l, n:n, on: on ? 'true' : 'false', cls:'tdk '+k+(n === '0' ? ' off' : '')+(on ? ' on' : ''), pick:go}; };
      var tdF = function(k, l){ return tdRow(k, l, tdN(k), function(){ self.setState({stockFilter: shF === k ? 'all' : k}); }, shF === k); };
      todo.rows = [tdRow('wait', 'นักเรียนรอของ', String(readyList.length + heldList.length + waitingList.length), function(){ self.setState({waitOpen:true}); })].concat(shopU ? [] : [tdRow('fill', 'เติมชั้นวาง', String(nn), shelf.fill)]).concat([tdF('low', 'ใกล้หมด'), tdF('out', 'หมด'), tdF('want', 'ถูกถามหา'), tdF('zero', 'ยังไม่ตั้งราคา')]);
      var tdK = shF || 'low'; todo.title = {low:'ใกล้หมด', out:'หมด', want:'ถูกถามหา', zero:'ยังไม่ตั้งราคา'}[tdK]; todo.cls = 'tdks'+(shopU ? '' : ' six');
      todo.list = shAll.filter(function(x){ return shPick[tdK](x.p); }).map(function(x){ var n = tdK === 'want' ? DMD[x.p.id].n : (s.stock[x.p.id]||0) + (shopU ? 0 : packOf(x.p.id).room);
        return {name: shopU ? itemLabel(x.p.id) : x.p.cat === 'tools' ? String(x.p.name).split(' · ')[0] : (x.p.short || String(x.p.name).split(' · ')[0]), n:String(n), nCls: tdK === 'low' ? 'lo' : '', go:function(){ openEditFor(x.p)(); self.setState({shelfTab:shGo(x.tab)}); }}; });
      todo.none = !todo.list.length;
    }
    var qkOn = !!(edit.open && s.page === 'stock' && shOn), qkBig = qkOn && window.innerWidth >= 1700 && shelf.isShelf;
    edit.full = edit.open && (!qkOn || !!s.editFull); edit.side = qkBig; edit.pop = qkOn && !qkBig && !s.editFull; todo.show = !edit.side;
    if (qkOn){
      var qI = edit.isS ? stInfo(ep) : null, qN = s.stock[ep.id]||0, qQ = parseInt(s.editQty, 10)||0;
      edit.qArtCls = 'shart'+(shopU && !edit.isS ? ' u' : ''); edit.qPanelCls = 'mpanel cnr qkp '+ep.shop;
      edit.qArt = edit.isS ? svgUri(shelfArt(Object.assign({sh:qI.shelf, cap:qI.cap}, shelfKind(ep)))) : svgUri(stack(foldKind(ep), qN));
      edit.qStats = [{l:edit.stockK, v:String(qN)}].concat(edit.isS ? [{l:'ห้องเก็บของ', v:String(edit.room)}] : []).concat([{l:'ราคาขาย', v:edit.price}]); edit.qStatCls = 'qk3'+(edit.isS ? '' : ' two');
      edit.qRoom = !edit.isS ? [] : qI.brands.filter(function(b){ return b.left > 0; }).map(function(b){ return {name:b.label || b.code || 'ไม่ระบุยี่ห้อ', full:(b.label || b.code)+': แพ็คละ '+b.per+' ชิ้น', q:b.left+' แพ็ค', btnCls:'btn ghost sm'+(qI.off ? ' dis' : ''),
        pull:function(){ if (self.state.role !== 'owner'){ self.flash('เฉพาะเจ้าของระบบ'); return; } if (qI.off){ self.flash('พักขายอยู่ เปิดขายก่อน'); return; } self.setState({shAsk:{pids:[ep.id], key:b.k}}); }}; });
      edit.qIn = qQ > 0 ? qN+' → '+(qN + qQ) : '\u00a0'; edit.qInL = epQAck ? 'ยืนยัน' : 'บันทึก'; edit.qInCls = 'btn ghost sm'+(qQ > 0 ? '' : ' dis');
      edit.qCnt = npe.cntHas ? qN+' → '+(parseInt(s.cntVal, 10)||0) : '\u00a0'; edit.qCntCls = 'btn ghost sm'+(npe.cntHas ? '' : ' dis');
      var qmv = [];
      s.sales.forEach(function(x){ if (x.voided) return; x.items.forEach(function(i){ if (i.pid === ep.id) qmv.push({k:x.date+' '+(x.time||''), d:x.date, t:'ขาย', q:'−'+i.qty}); }); });
      s.receipts.forEach(function(x){ var b = x.batch && s.batches[x.batch]; if (x.pid === ep.id && !(b && b.voided)) qmv.push({k:x.date+' '+((b && b.at)||''), d:x.date, t:'รับของเข้า', q:'+'+x.qty}); });
      (s.adjusts||[]).forEach(function(a){ if (a.pid !== ep.id) return; var dq = a.to - a.from, nt = String(a.note||''); qmv.push({k:a.date+' '+(a.at||''), d:a.date, t: nt.indexOf('หยิบจากห้องเก็บ') === 0 ? 'เติมชั้นวาง' : nt.indexOf('คืนเข้าห้องเก็บ') === 0 ? 'คืนเข้าห้องเก็บ' : 'นับสต็อก', q: dq ? (dq > 0 ? '+' : '−')+Math.abs(dq) : 'ตรงกัน'}); });
      qmv.sort(function(a, b){ return a.k < b.k ? 1 : a.k > b.k ? -1 : 0; });
      edit.qMoves = qmv.slice(0, 5).map(function(m){ return {d:thD2(m.d), t:m.t, q:m.q}; }); edit.qNoMoves = !qmv.length;
      edit.qSaleL = offS[ep.id] ? 'เปิดขาย' : 'พักขาย'; edit.qSale = edit.canSale ? edit.sale[offS[ep.id] ? 0 : 1].pick : function(){};
      edit.qFullL = isOwner ? 'แก้ไขสินค้า' : 'รายละเอียด'; edit.qFull = function(){ self.setState({editFull:true}); };
    }
    // import dialog
    var lines0 = s.impLines || [];
    var incLines = lines0.filter(function(l){ return l.inc && Number(l.qty) > 0 && l.pid; });
    var noPickN = lines0.filter(function(l){ return l.inc && Number(l.qty) > 0 && !l.pid; }).length;
    var CM = s.impMemoDoc || IMP_MEMO, CP = s.impPoDoc || IMP_PO;
    var memoD = CM.date, poD = CP.date;
    var dateChips = [['upload','วันอัปโหลด', TODAY]];
    if (s.memoLoaded && memoD) dateChips.push(['memo','วันที่บันทึก', memoD]);
    if (s.poLoaded && poD) dateChips.push(['po','วันที่ใบสั่งซื้อ', poD]);
    var impLinesView = lines0.map(function(l, ix){
      var exists = !!(l.pid && PMAP[l.pid]), pr = exists ? s.prices[l.pid] : 0, st = exists ? s.stock[l.pid] : 0, q = Number(l.qty)||0;
      var noPick = !l.pid, newSize = !exists && !noPick, cur0 = exists ? PMAP[l.pid] : (newSize ? PMAP[l.base] : null);
      var setLine = function(patch){ var arr = self.state.impLines.slice(); arr[ix] = Object.assign({}, arr[ix], patch); self.setState({impLines:arr}); };
      var tag, tagCls;
      if (noPick){ tag = 'เลือกสินค้า'; tagCls = 'tag bad'; }
      else if (l.check && !l.picked){ tag = 'ตรวจชื่อสินค้า'; tagCls = 'tag warn'; }
      else if (!exists){ tag = 'ไซส์ใหม่ (สร้างให้)'; tagCls = 'tag warn'; }
      else if (!pr){ tag = 'ต้องตั้งราคา'; tagCls = 'tag warn'; }
      else { tag = ''; tagCls = 'iltag-none'; }
      var match = exists ? itemLabel(l.pid) : (newSize ? PMAP[l.base].name+' #'+l.size : 'ยังไม่ได้เลือกสินค้า');
      var pickOn = noPick || !!l.check, opts = [];
      if (pickOn){
        var shop0 = cur0 ? cur0.shop : null;
        ALLP.forEach(function(p){ if (p.hidden || p.mergedInto || (shop0 && p.shop !== shop0)) return; opts.push({v:p.id, t:itemLabel(p.id), sel: p.id === l.pid}); });
      }
      return {doc:'ในเอกสาร: '+l.doc, docLine: pickOn ? 'ในเอกสาร: '+l.doc : '', hasDocLine: pickOn, pickOn: pickOn, notPick: !pickOn, opts: opts,
        onPick: function(e){ var v = e.target.value; setLine({pid: v || null, base: undefined, size: undefined, picked: !!v}); },
        match:match, stockTxt: noPick ? 'เลือกสินค้าที่ตรงกับรายการนี้' : 'สต็อก '+st+' → '+(st+q)+(exists ? '' : ' (ไซส์ใหม่)'), askOn: !!DMD[l.pid], askTxt: DMD[l.pid] ? 'มีคนถามหา '+DMD[l.pid].n+' ครั้ง' : '', qty:l.qty, cost: (s.poLoaded && l.cost) ? baht(l.cost) : '—', tag:tag, tagCls:tagCls,
        needPrice: !noPick && (!exists || !pr), selId:'isel_'+l.k, price:l.price||'', pid:'ip_'+l.k, qid:'iq_'+l.k, inc:!!l.inc, incAria:'รวมรายการ '+l.doc,
        rowCls:'ilrow'+(l.inc?'':' off'),
        toggle:function(){ setLine({inc:!l.inc}); }, minus:function(){ setLine({qty:String(Math.max(0,q-1))}); }, plus:function(){ setLine({qty:String(q+1)}); }, onQty:function(e){ setLine({qty:e.target.value}); }, onPrice:function(e){ setLine({price:e.target.value}); }};
    });
    var totQty = incLines.reduce(function(a,l){ return a+(Number(l.qty)||0); },0);
    var withCost = incLines.filter(function(l){ return s.poLoaded && l.cost; });
    var totCost = withCost.reduce(function(a,l){ return a+l.cost*(Number(l.qty)||0); },0);
    var newCount = incLines.filter(function(l){ return !PMAP[l.pid]; }).length;
    var needP = incLines.filter(function(l){ return (!PMAP[l.pid] || !s.prices[l.pid]) && !(Number(l.price) > 0); }).length;
    var rpB = s.replaceId && s.batches[s.replaceId], rpOld = rpB ? s.receipts.filter(function(r){ return r.batch === rpB.id; }) : [], rpDiff = [];
    if (rpB){
      var om = {}, nm = {}, keys = [];
      rpOld.forEach(function(r){ om[r.pid] = (om[r.pid]||0) + r.qty; if (keys.indexOf(r.pid) < 0) keys.push(r.pid); });
      incLines.forEach(function(l){ nm[l.pid] = (nm[l.pid]||0) + Number(l.qty); if (keys.indexOf(l.pid) < 0) keys.push(l.pid); });
      rpDiff = keys.map(function(k){ var o = om[k]||0, n2 = nm[k]||0, dl = n2 - o;
        return {label: PMAP[k] ? itemLabel(k) : k, old: o, nw: n2, delta: dl === 0 ? 'ไม่เปลี่ยน' : (dl > 0 ? '+'+dl : ''+dl), cls:'rvrow '+(dl > 0 ? 'dplus' : (dl < 0 ? 'dminus' : 'dsame'))}; });
    }
    var da = s.dupAlert, dup = {open:false};
    if (da && s.batches[da.id]){
      var db = s.batches[da.id], drs = s.receipts.filter(function(r){ return r.batch === da.id; }), dLines = da.doc.lines || IMP_LINES;
      var kn = da.kind === 'po' ? 'PO' : 'บันทึกข้อความ', lacks = !db[da.kind];
      dup = {open:true, kindName: kn,
        title: {file:'ไฟล์นี้เคยอัปโหลดแล้ว', number:'เลขที่เอกสารนี้มีในระบบแล้ว', data:'รายการตรงกับล็อตที่รับเข้าแล้ว'}[da.reason],
        body: da.reason === 'file' ? 'ไฟล์ "'+da.doc.file+'" ถูกใช้รับเข้าไปแล้ว ถ้ารับเข้าอีกครั้ง สต็อกจะถูกนับซ้ำ'
          : (da.reason === 'number' ? 'มีการรับเข้าด้วยเลขที่ '+da.doc.no+' อยู่แล้ว ถ้าไฟล์นี้เป็นฉบับแก้ไข ให้ใช้แทนที่ของเดิม'
          : 'สินค้า '+da.m+' จาก '+da.n+' รายการในไฟล์นี้ ตรงกับล็อตที่รับเข้าไปแล้ว อาจเป็นของล็อตเดียวกัน'+(lacks ? ' ซึ่งยังไม่มี '+kn+' แนบไว้' : '')),
        oldTitle: batchTitle(db), oldSub: 'รับเข้า '+thDate(db.date)+'\u2003'+drs.length+' รายการ\u2003+'+drs.reduce(function(a,r){ return a+r.qty; },0)+' ชิ้น โดย '+db.by,
        newTitle: da.doc.no, newSub: 'ลงวันที่ '+thDate(da.doc.date)+'\u2003'+dLines.length+' รายการ\u2003+'+dLines.reduce(function(a,l){ return a+Number(l.qty); },0)+' ชิ้น',
        canAttach: da.reason === 'data' && lacks, attachLabel: 'แนบกับล็อตเดิม',
        canReplace: da.reason === 'number', canNew: da.reason !== 'file',
        dropCls: da.reason === 'file' ? 'btn' : 'btn ghost'};
    }
    var imp2 = {
      open: !!s.imp2Open, s0: s.imp2Step===0, s1: s.imp2Step===1, s2: s.imp2Step===2,
      replace: !!rpB, rpTitle: rpB ? batchTitle(rpB) : '', rpSub: rpB ? 'รับเข้าเมื่อ '+thDate(rpB.date)+'\u2003'+rpOld.length+' รายการ\u2003+'+rpOld.reduce(function(a,r){ return a+r.qty; },0)+' ชิ้น' : '',
      title: rpB ? 'แก้ไขล็อต / แทนที่ไฟล์' : 'นำเข้าเอกสาร', confirmLabel: rpB ? 'ยืนยันแก้ไข' : 'ยืนยันรับของเข้า',
      diff: rpDiff,
      steps: (rpB ? ['อัปโหลดไฟล์ที่ถูกต้อง','เทียบและตรวจ','เสร็จ'] : ['อัปโหลด','ตรวจรายการ','เสร็จ']).map(function(l,ix){ var dn = (s.imp2Step||0) > ix || (s.imp2Step||0) === 2; return {label:l, n:String(ix+1), done:dn, notDone:!dn, cls:'pst'+((s.imp2Step||0)===ix && !dn ? ' on' : '')+(dn ? ' done' : '')}; }),
      fill: 'width: '+[0,50,100][s.imp2Step||0]+'%',
      memoLoaded: !!s.memoLoaded, poLoaded: !!s.poLoaded, memoCls:'dz'+(s.memoLoaded?' ok':''), poCls:'dz'+(s.poLoaded?' ok':''),
      memoFile: CM.file, memoNo: CM.no || 'ไม่พบ', memoDate: memoD ? thDate(memoD) : 'ไม่พบ', poFile: CP.file, poNo: CP.no || 'ไม่พบ', poDate: poD ? thDate(poD) : 'ไม่พบ', lineCount: ((s.poLoaded && CP.lines) || (s.memoLoaded && CM.lines) || IMP_LINES).length,
      memoBtn: s.memoLoaded ? 'เปลี่ยนไฟล์' : 'เลือกไฟล์', poBtn: s.poLoaded ? 'เปลี่ยนไฟล์' : 'เลือกไฟล์',
      dateVal: s.rDate || TODAY,
      dateChips: dateChips.map(function(d){ return {label:d[1], val:thShort(d[2]), cls:'chip'+((s.rDate||TODAY)===d[2]?' on':''), pick:function(){ self.setState({rDate:d[2]}); }}; }),
      lines: impLinesView, linesCls:'ilines'+(s.poLoaded ? '' : ' nocost'),
      summary: 'จะรับเข้า '+incLines.length+' รายการ รวม '+totQty+' ชิ้น ลงวันที่ '+thDate(s.rDate||TODAY)
        + (s.poLoaded ? ', ต้นทุนรวม '+baht(totCost)+(withCost.length < incLines.length ? ' (ไม่รวม '+(incLines.length-withCost.length)+' รายการที่ไม่มีราคาใน PO)' : '') : ' (ไม่ได้แนบ PO จึงยังไม่มีต้นทุน)')
        + (newCount ? ', สร้างไซส์ใหม่ '+newCount : '') + (noPickN ? ', ยังไม่ได้เลือกสินค้า '+noPickN+' รายการ (จะไม่รับเข้า)' : '') + (needP ? ', ยังไม่ตั้งราคา '+needP+' ไซส์ (ตั้งทีหลังได้)' : ''),
      doneText: s.impDone || ''
    };
    // receipts history: one card per delivery
    var rcMode = s.rcMode || 'date', rq = (s.rcQ||'').trim().toLowerCase();
    var rcShop = s.rcShop || s.stockShop || 'all';
    var rcList = s.receipts.filter(function(r){ var sh = PMAP[r.pid] ? PMAP[r.pid].shop : 'u'; if (rcShop !== 'all' && sh !== rcShop) return false; return !rq || (r.label||'').toLowerCase().indexOf(rq) >= 0 || (r.memo||'').toLowerCase().indexOf(rq) >= 0; });
    var chevOpen = function(bid, pid){ return function(){ if (bid) self.setState({rcvId:bid, rcvDoc:'memo', rcvPid:pid||null, rcvVoidAsk:false}); }; };
    var rcGroups = [], rcItems = [];
    if (rcMode === 'item'){
      var imap = {};
      rcList.forEach(function(r){
        var nm = PMAP[r.pid] ? PMAP[r.pid].name : r.label, bb = r.batch && s.batches[r.batch];
        if (!imap[nm]){ imap[nm] = {title:nm, rows:[], q:0, cls:'dgrp icard cnr '+((PMAP[r.pid] && PMAP[r.pid].shop) || 'u'), shopLabel:{u:'เครื่องแบบ', s:'เครื่องเขียน'}[(PMAP[r.pid] && PMAP[r.pid].shop) || 'u'], shopCls:'shoplbl '+((PMAP[r.pid] && PMAP[r.pid].shop) || 'u')}; rcItems.push(imap[nm]); }
        imap[nm].rows.push({size: PMAP[r.pid] && PMAP[r.pid].size ? '#'+PMAP[r.pid].size : r.label, qty:'+'+r.qty, date:thD2(r.date), tags:docTags(bb, r.memo), open:chevOpen(r.batch, r.pid), cls:'ihrow'+(bb && bb.voided ? ' void' : '')});
        if (!(bb && bb.voided)) imap[nm].q += r.qty;
      });
      rcItems.sort(function(x,y){ return x.title.localeCompare(y.title,'th'); });
      
    } else {
      var cards = [], cmap = {};
      rcList.forEach(function(r, ix){
        var key = r.batch || ('x'+ix), bb = r.batch && s.batches[r.batch];
        if (!cmap[key]){ cmap[key] = {key:key, date:r.date, b:bb, memo:r.memo, items:[], q:0}; cards.push(cmap[key]); }
        cmap[key].items.push(r); cmap[key].q += r.qty;
      });
      var mkCard = function(c, showDate){
        var shp = (PMAP[c.items[0].pid] && PMAP[c.items[0].pid].shop) || 'u', v = !!(c.b && c.b.voided), names = c.items.slice(0,3).map(function(r){ return r.label+' ×'+r.qty; });
        return {qty:'+'+c.q, count:c.items.length+' รายการ', date: showDate ? thD2(c.date) : '', hasDate: !!showDate,
          title: (showDate ? thD2(c.date)+', ' : '')+(c.b ? 'โดย '+c.b.by+(c.b.at ? ' เวลา '+c.b.at+' น.' : '') : 'รับเข้าเอง'), tags:docTags(c.b, c.memo), preview: names.join(', ')+(c.items.length > 3 ? ' และอีก '+(c.items.length-3)+' รายการ' : ''),
          by: c.b ? 'โดย '+c.b.by : '', cls:'dlv cnr '+shp+(v ? ' void' : ''), shopLabel:{u:'เครื่องแบบ', s:'เครื่องเขียน'}[shp], shopCls:'shoplbl '+shp, open:chevOpen(c.b && c.b.id, null)};
      };
      if (rcMode === 'date'){
        var dmap = {};
        cards.forEach(function(c){ if (!dmap[c.date]){ dmap[c.date] = {key:c.date, title:thD2(c.date), cards:[], q:0}; rcGroups.push(dmap[c.date]); }
          dmap[c.date].cards.push(mkCard(c, false)); if (!(c.b && c.b.voided)) dmap[c.date].q += c.q; });
        rcGroups.sort(function(x,y){ return y.key.localeCompare(x.key); });
        rcGroups.forEach(function(g){ g.sub = g.q ? '' : 'ยกเลิกทั้งหมด'; g.hasHead = true; });
      } else {
        cards.sort(function(x,y){ var a1 = x.b ? batchTitle(x.b) : (x.memo||''), b1 = y.b ? batchTitle(y.b) : (y.memo||''); return b1.localeCompare(a1); });
        rcGroups = [{key:'all', title:'', sub:'', hasHead:false, cards: cards.map(function(c){ return mkCard(c, true); })}];
      }
    }
    var rcv = {open:false, rows:[], docTabs:[]};
    var rb = s.rcvId && s.batches[s.rcvId];
    if (rb){
      var rItems = s.receipts.filter(function(r){ return r.batch===rb.id; }), tq = 0, tc = 0, anyCost = false;
      
      var rvRows = rItems.map(function(r, i){ tq += r.qty; if (r.cost){ tc += r.cost*r.qty; anyCost = true; }
        return {n:i+1, label:r.label, qty:r.qty, cost: r.cost ? baht(r.cost) : '—', line: r.cost ? baht(r.cost*r.qty) : '—', cls:'rvrow'+(r.pid===s.rcvPid ? ' hl' : '')}; });
      var docs = []; if (rb.memo) docs.push(['memo','บันทึกข้อความ']); if (rb.po) docs.push(['po','ใบสั่งซื้อ']);
      var cur = docs.filter(function(d){ return d[0]===s.rcvDoc; })[0] || docs[0], dd = cur ? rb[cur[0]] : null;
      rcv = {open:true, tags: docTags(rb), panelCls:'mpanel wide mfix cnr '+(((rItems[0] && PMAP[rItems[0].pid]) || {shop:'u'}).shop),
        title: rb.memo ? rb.memo.no : (rb.po ? rb.po.no : (rb.memoNo ? rb.memoNo : 'รับเข้าเอง')),
        tag: rb.src==='import' ? 'นำเข้าจากเอกสาร' : 'รับเข้าเอง',
        recvDate: thDate(rb.date), dateFrom: rb.dateFrom || '', by: rb.by, at: rb.at+' น.',
        hasDocs: docs.length > 0, noDocs: docs.length === 0,
        noDocText: rb.memoNo ? 'อ้างอิงเลขที่ '+rb.memoNo+' แต่ไม่ได้แนบไฟล์ เพราะรับเข้าเองจากหน้าสินค้า' : 'รับเข้าเองจากหน้าสินค้า ไม่มีเลขที่เอกสารหรือไฟล์แนบ',
        multiDoc: docs.length > 1,
        docTabs: docs.map(function(d){ return {label:d[1], cls:'segb'+(cur && cur[0]===d[0] ? ' on' : ''), pick:function(){ self.setState({rcvDoc:d[0]}); }}; }),
        isMemo: !!(cur && cur[0]==='memo'), isPo: !!(cur && cur[0]==='po'),
        docFile: dd ? dd.file : '', docNo: dd ? (dd.no || 'ไม่พบเลขที่') : '', docDate: dd && dd.date ? thDate(dd.date) : 'ไม่พบวันที่', vendor: (dd && dd.vendor) || (rb.po && rb.po.vendor) || 'ไม่ระบุ',
        rows: rvRows, count: rvRows.length, qty: '+'+tq+' ชิ้น', totalCost: anyCost ? baht(tc) : '—',
        costNote: anyCost ? '' : 'ยังไม่มีราคาทุน (ไม่มี PO)',
        voided: !!rb.voided, voidText: rb.voided ? 'เมื่อ '+rb.voided.at+' โดย '+rb.voided.by : '',
        canAct: !rb.voided && isOwner, voidAsk: isOwner && !rb.voided && !!s.rcvVoidAsk, noAsk: isOwner && !rb.voided && !s.rcvVoidAsk, staffNote: !isOwner && !rb.voided,
        impact: rItems.map(function(r){ var nw = s.stock[r.pid]||0, af = nw - r.qty; return {label:r.label, now:nw, after:af, cls:'rvrow vrow'+(af < 0 ? ' neg' : '')}; }),
        anyNeg: rItems.some(function(r){ return (s.stock[r.pid]||0) - r.qty < 0; }),
        log: (rb.log||[]).slice().reverse(), hasLog: !!(rb.log && rb.log.length)};
    }
    var rcShops = [['all','ทั้งหมด'],['u','เครื่องแบบ'],['s','เครื่องเขียน']].map(function(c){
      return {label:c[1], cls:'chip'+(c[0]==='all' ? ' all' : ' shopchip '+c[0])+(rcShop===c[0] ? ' on' : ''), pick:function(){ self.setState({rcShop:c[0]}); }};
    });
    var rcModes = [['date','ตามวันที่'],['doc','ตามเอกสาร'],['item','ตามสินค้า']].map(function(m){
      var o = {label:m[1], cls:'segb segic'+(rcMode===m[0]?' on':''), pick:function(){ self.setState({rcMode:m[0]}); }}; o['i_'+m[0]] = true; return o;
    });
    // ---------- students ----------
    var latest = this.latestRoster();
    var sq = (s.studentQ||'').trim().toLowerCase();
    var WSTU = {};
    [[readyList,'r'],[heldList,'h'],[waitingList,'w']].forEach(function(gp){ gp[0].forEach(function(d){ if (!d.code) return; var o = WSTU[d.code] = WSTU[d.code] || {n:0, ready:0, r:0, h:0, w:0}; o.n++; o[gp[1]]++; if (!dmdOpen(d)) o.ready++; }); });
    var studentRows = Object.keys(s.names).sort().map(function(c){
      var cl = self.classFor(c,'9999-12-31');
      var buys = s.sales.filter(function(x){ return x.code===c; }).sort(function(a,b){ return b.date.localeCompare(a.date); });
      var activeNow = !!(latest && latest.classes[c]);
      return {code:c, name:s.names[c], cls:cl||'—', status: activeNow?'อยู่ในรายชื่อ':'ไม่อยู่ในรายชื่อ', statusCls: activeNow?'tag ok':'tag off',
        buys:buys.length, last: buys.length?thDate(buys[0].date):'—', open:function(){ self.go('student',{studentId:c}); }, _cl:cl||'',
        inactive: !activeNow, wTags: WSTU[c] ? [['r','wdot ok','แจ้งรับของ'],['h','wdot held','รอรับของ'],['w','wdot no','รอของ']].filter(function(k){ return WSTU[c][k[0]]; }).map(function(k){ return {dot:k[1], label:k[2], n:String(WSTU[c][k[0]])}; }) : [], hasW: !!WSTU[c]};
    }).filter(function(r){
      if (sq && r.code.indexOf(sq) < 0 && r.name.toLowerCase().indexOf(sq) < 0) return false;
      if ((s.classSel||[]).length && (s.classSel||[]).indexOf(r._cl) < 0) return false;
      var stS = s.stuStSel || [];
      if (stS.length && !stS.some(function(k){ return k === 'off' ? r.inactive : !!(WSTU[r.code] && WSTU[r.code][k]); })) return false;
      return true;
    });
    var ROOMS = ['อ.1','อ.2','อ.3','ป.1','ป.2','ป.3','ป.4/1','ป.4/2','ป.5/1','ป.5/2','ป.6/1','ป.6/2'];
    var stuSt = s.stuStatus || 'all', stA = s.stuStSel || [];
    var STU_ST = [['all','ทั้งหมด',''],['r','แจ้งรับของ','wdot ok'],['h','รอรับของ','wdot held'],['w','รอของ','wdot no'],['off','ไม่อยู่ในรายชื่อ','']];
    var stuPills = [];
    var csel = s.classSel || []; csel.forEach(function(c){ stuPills.push({label:'ชั้น '+c, remove:function(){ self.setState({classSel:(self.state.classSel||[]).filter(function(x){ return x !== c; })}); }}); });
    stA.forEach(function(k){ stuPills.push({label:STU_ST.filter(function(x){ return x[0]===k; })[0][1], remove:function(){ self.setState({stuStSel:(self.state.stuStSel||[]).filter(function(x){ return x !== k; })}); }}); });
    var stuF = {statM: mkMulti('sst', STU_ST.slice(1), stA, 'stuStSel', 'ทั้งหมด', 'สถานะ'), roomLabel: !csel.length ? 'ทุกชั้น' : (csel.length <= 3 ? ROOMS.filter(function(r){ return csel.indexOf(r) >= 0; }).join(', ') : csel.length+' ชั้น'),
      roomOpenP: s.mOpen === 'roomP', roomOpenR: s.mOpen === 'roomR', toggleP: function(){ self.setState({mOpen: self.state.mOpen === 'roomP' ? null : 'roomP'}); }, toggleR: function(){ self.setState({mOpen: self.state.mOpen === 'roomR' ? null : 'roomR'}); }, closeRoom: function(){ self.setState({mOpen:null}); },
      allCls: 'mopt mall'+(!csel.length ? ' on' : ''), pickAll: function(){ self.setState({classSel:[]}); },
      roomGroups: [['อนุบาล', ROOMS.slice(0,3)], ['ประถม', ROOMS.slice(3)]].map(function(g){ return {label:g[0], rooms:g[1].map(function(r){ var on = csel.indexOf(r) >= 0; return {label:r, cls:'mopt'+(on ? ' on' : ''), pick:function(){ var cur = (self.state.classSel||[]).slice(), i = cur.indexOf(r); if (i >= 0) cur.splice(i,1); else cur.push(r); self.setState({classSel:cur}); }}; })}; }),
      room: s.classFilter || 'all', stat: stuSt, onRoom: function(e){ self.setState({classFilter:e.target.value}); }, onStat: function(e){ self.setState({stuStatus:e.target.value}); }, open: !!s.stuFOpen, btnCls:'fbtn'+(stuPills.length ? ' act' : ''), pills:stuPills, hasPills: stuPills.length > 0, pillCount:String(stuPills.length), n:String(studentRows.length),
      toggle:function(){ self.setState({stuFOpen:!self.state.stuFOpen}); }, close:function(){ self.setState({stuFOpen:false}); }, clear:function(){ self.setState({classSel:[], classFilter:'all', stuStSel:[]}); },
      rooms: [{id:'all', label:'ทุกชั้น', cls:'chip all wide'+(s.classFilter==='all' ? ' on' : '')}].concat(ROOMS.map(function(r){ return {id:r, label:r, sub: r === 'อ.1' ? 'อนุบาล' : (r === 'ป.1' ? 'ประถม' : ''), cls:'chip'+(r.indexOf('/') > 0 ? ' half' : '')+(s.classFilter===r ? ' on' : '')}; })).map(function(o){ o.pick = function(){ self.setState({classFilter:o.id}); }; return o; }),
      stats: STU_ST.map(function(x){ return {label:x[1], dot:x[2], i_off: x[0]==='off', cls:'chip'+(x[0]==='all' ? ' all wide' : (x[0]==='off' ? ' wide' : ''))+(stuSt===x[0] ? ' on' : ''), pick:function(){ self.setState({stuStatus:x[0]}); }}; })};
    var classChips = [['all','ทุกชั้น'],['อ.','อนุบาล'],['ป.4','ป.4'],['ป.5','ป.5'],['ป.6','ป.6']].map(function(c){
      return {label:c[1], cls:'chip'+(c[0]==='all'?' all':'')+(s.classFilter===c[0]?' on':''), pick:function(){ self.setState({classFilter:c[0]}); }};
    });
    var waitChip = {n: String(Object.keys(WSTU).filter(function(c){ return s.names[c]; }).length), cls:'chip wchip'+(s.stuWait ? ' on' : ''), pick:function(){ self.setState({stuWait: !self.state.stuWait}); }};
    var seenU = {};
    var unmatchedList = unmatchedSales.filter(function(x){ if (seenU[x.code]) return false; seenU[x.code] = 1; return true; }).map(function(x){
      return {code:x.code, name: x.tempName ? '('+x.tempName+')' : '', date:thDate(x.date)};
    });
    var umAll = unmatchedList.length, umShown = s.umAll ? unmatchedList : unmatchedList.slice(0, 24);

    // ---------- student detail ----------
    var sid = s.studentId;
    var stu = {code:'', name:'', cls:'', status:'', statusCls:'', spent:'', buys:0, items:0, sizes:'', history:[], purchases:[], noBuys:true, waits:[], hasWaits:false, waitTitle:''};
    if (sid && s.names[sid]){
      var sb = s.sales.filter(function(x){ return x.code===sid; }).sort(function(a,b){ return (b.date+b.time).localeCompare(a.date+a.time); });
      var sizes = []; sb.forEach(function(x){ x.items.forEach(function(i){ var l = itemLabel(i.pid); if (sizes.indexOf(l) < 0) sizes.push(l); }); });
      var act = !!(latest && latest.classes[sid]);
      stu = {code:sid, name:s.names[sid], cls: this.classFor(sid,'9999-12-31') || '—',
        status: act?'อยู่ในรายชื่อ':'ไม่อยู่ในรายชื่อ', statusCls: act?'tag ok':'tag off', inactive: !act,
        spent: baht(sb.reduce(function(a,x){ return a+saleTotal(x); },0)), buys: sb.length,
        items: sb.reduce(function(a,x){ return a+x.items.reduce(function(b,i){ return b+i.qty; },0); },0),
        sizes: sizes.length ? sizes.join(', ') : '—',
        sizeRows: (function(){ var by = {}, rows = [];
          sb.slice().sort(function(x,y){ return (y.date+y.time).localeCompare(x.date+x.time); }).forEach(function(x){ x.items.forEach(function(i){ var p = PMAP[i.pid]; if (!p || !p.size) return;
            var g = by[p.name]; if (!g){ g = by[p.name] = Object.assign({name:p.name, giCls:'gico gi-'+stTone(p)+gx(p.name), seen:{}, sizes:[], shop:p.shop}, iconFlags(p.icon, p), sFlags(p.icon, p)); rows.push(g); }
            if (!g.seen[p.size]){ g.seen[p.size] = 1; var first = g.sizes.length === 0; g.sizes.push({label:'#'+p.size, cls:'szc'+(first ? ' latest' : ''), title: first ? 'ไซส์ล่าสุด' : 'เคยซื้อ'}); } }); });
          return rows; })(),
        history: s.rosters.slice().sort(function(a,b){ return a.eff.localeCompare(b.eff); }).filter(function(r){ return r.classes[sid]; }).map(function(r){ return {cls:r.classes[sid], term:r.term, eff:thDate(r.eff)}; }),
        purchases: sb.slice().sort(function(x,y){ return (y.date+y.time).localeCompare(x.date+x.time); }).map(function(x){ return {items:itemsText(x), date:thDate(x.date)+' '+x.time, cls: self.classFor(sid, x.date) || 'ยังไม่จับคู่', total:baht(saleTotal(x)), lines: x.items.map(function(i){ var p = PMAP[i.pid]; return Object.assign({name:p.name, size: p.size ? '#'+p.size : '', qty:String(i.qty), giCls:'gico gi-'+stTone(p)}, iconFlags(p.icon, p), sFlags(p.icon, p)); })}; }),
        noBuys: sb.length === 0, noSizes: !sb.some(function(x){ return x.items.some(function(i){ return PMAP[i.pid] && PMAP[i.pid].size; }); }),
        waits: byShop([].concat(readyList, heldList, waitingList).filter(function(d){ return d.code === sid; })).map(function(d){ var r = waitRow(d), st = !dmdOpen(d) ? (d.notified ? 'แจ้งนักเรียนแล้ว, จองของไว้แล้ว' : 'ของมาแล้ว, ยังไม่ได้แจ้งนักเรียน') : 'รอของ';
          return Object.assign(pInfoT(d.pid), {meta: r.date+', '+r.gotTag, item:r.item, gotTag:r.gotTag, gotCls:r.gotCls, date:r.date, status: dmdOpen(d) ? 'รอของ' : (d.notified ? 'รอรับของ' : 'แจ้งรับของ'), dot: 'wdot '+(dmdOpen(d) ? 'no' : (d.notified ? 'held' : 'ok')), stCls:'wtag', askLabel:r.askLabel, askCls:r.askCls, openAsks:r.openAsks, multi:r.multi}); })};
      stu.hasWaits = stu.waits.length > 0; stu.waitTitle = 'กำลังรอของ ('+stu.waits.length+')';
    }

    // ---------- import ----------
    var effL = thDate(s.effDate);
    var curClasses = {};
    Object.keys(s.names).forEach(function(c){ var cl = self.classFor(c,'9999-12-31'); if (cl) curClasses[c] = cl; });
    var newRows = [], changes = [], missing = [], same = 0, matchTotal = 0;
    var NF = s.rosterFile || NEW_FILE;
    Object.keys(NF.classes).forEach(function(c){
      var to = NF.classes[c];
      if (!s.names[c]){
        var m = s.sales.filter(function(x){ return x.code===c && self.isUnmatched(x) && x.date >= s.effDate; }).length;
        matchTotal += m;
        newRows.push({code:c, name:NF.names[c]||'', cls:to, match: m ? 'จับคู่ยอดขาย '+m+' รายการ' : 'ยังไม่มียอดขาย', matchCls: m ? 'tag ok' : 'tag off'});
      } else if (curClasses[c] && curClasses[c] !== to){
        changes.push({code:c, name:s.names[c], from:curClasses[c], to:to});
      } else same++;
    });
    if (latest) Object.keys(latest.classes).forEach(function(c){ if (!NF.classes[c]) missing.push({code:c, name:s.names[c]||''}); });
    var hasR2 = s.rosters.length > 1;
    var imp = {
      s0: s.importStep===0, s1: s.importStep===1, s2: s.importStep===2,
      noFile: !s.fileChosen, hasFile: s.fileChosen, fileName: NF.fileName, fileCount: Object.keys(NF.classes).length, skipNote: NF.skipped && NF.skipped.length ? 'ข้าม '+NF.skipped.length+' คนที่ไม่มีเลขประจำตัว ('+NF.skipped.map(function(x){ return x.name+' '+x.cls; }).slice(0,3).join(', ')+(NF.skipped.length > 3 ? ' …' : '')+')' : '', hasSkip: !!(NF.skipped && NF.skipped.length), resetLabel: s.rosterFile || (typeof window !== 'undefined' && window.__shopRead) ? 'นำเข้าไฟล์อื่น' : 'รีเซ็ตตัวอย่าง',
      effLabel: effL, newRows:newRows, newCount:newRows.length, changes:changes, changeCount:changes.length, missing:missing, missingCount:missing.length,
      sameCount: same, matchTotal: matchTotal, doneTerm: s.doneTerm, doneEff: s.doneEff
    };
    var importSteps = ['เลือกไฟล์และวันที่','ตรวจสอบ','เสร็จสิ้น'].map(function(l,ix){
      var dn = s.importStep>ix || s.importStep===2;
      return {label:l, n:String(ix+1), done:dn, notDone:!dn, cls:'pst'+(s.importStep===ix && !dn?' on':'')+(dn?' done':'')};
    });
    var rosterRows = s.rosters.slice().sort(function(a,b){ return b.eff.localeCompare(a.eff); }).map(function(r, ix){
      var future = r.eff > TODAY;
      var st = future ? 'เริ่มใช้ในอนาคต' : (ix === s.rosters.filter(function(z){ return z.eff > TODAY; }).length ? 'ใช้อยู่' : 'ก่อนหน้า');
      var asking = s.rosterDel === r.id;
      return {term:r.term, count:Object.keys(r.classes).length, eff:thDate(r.eff), effRaw:r.eff, status:st, statusCls: st==='ใช้อยู่' ? 'tag ok' : 'tag off',
        canEdit: s.role === 'owner', viewOnly: s.role !== 'owner', effLabel:'วันที่เริ่มใช้ ภาคเรียน '+r.term,
        onEff: function(e){ var v = e.target.value; if (!okYMD(v)) return; self.setState({rosters: self.state.rosters.map(function(z){ return z.id === r.id ? Object.assign({}, z, {eff:v}) : z; })}); self.flash('ภาคเรียน '+r.term+' ใช้ตั้งแต่ '+thDate(v)); },
        rmCls: 'btn ghost sm rrm'+(asking ? ' danger' : ''), rmLabel: asking ? 'ยืนยันลบ' : 'ลบ', rmAria: 'ลบรายชื่อภาคเรียน '+r.term,
        rm: function(){ if (self.state.role !== 'owner'){ self.flash('เฉพาะเจ้าของระบบ'); return; }
          if (self.state.rosterDel !== r.id){ self.setState({rosterDel:r.id}); return; }
          self.setState({rosterDel:null, rosters: self.state.rosters.filter(function(z){ return z.id !== r.id; })}); self.flash('ลบรายชื่อภาคเรียน '+r.term+' แล้ว'); }};
    });

    // ---------- settings ----------
    var staffRows = s.staff.map(function(st, ix){
      return {name:st.name, email:st.email, remove:function(){ var l = self.state.staff.slice(); l.splice(ix,1); self.setState({staff:l}); self.flash('นำ '+st.name+' ออกแล้ว'); }};
    });
    var xfer = {s0: s.transferStep===0, s1: s.transferStep===1, s2: s.transferStep===2};

    return {
      navGroups: navGroups, roleChips: roleChips, user: user,
      q: s.q, searchPh: isOwner ? 'ค้นหาสินค้า รหัสนักเรียน หรือชื่อ' : 'ค้นหาสินค้าหรือรหัสนักเรียน',
      onQ: function(e){ self.setState({q:e.target.value, searchOpen:true}); },
      openSearch: function(){ self.setState({searchOpen:true}); },
      closeSearch: function(){ self.setState({searchOpen:false, q:''}); },
      showResults: s.searchOpen && q.length > 0, searchSections: sections, searchEmpty: q.length > 0 && sections.length === 0 && sizeHits.length === 0, sizeHits: sizeHits, hasSizeHits: sizeHits.length > 0, sizeTitle: 'ไซส์ “'+(s.q||'').trim()+'” และไซส์ใกล้เคียงที่มีของ',
      show: show,
      goSellU: function(){ self.go('sellU'); },
      dash: dash, periods: periods, days: days, alerts: alerts, top: top, topEmpty: top.length === 0, shopCards: shopCards, money: money, area: area, bell: bell, lowPop: lowPop,
      sell: sell, uv: uView, sv: sView,
      offline: !!s.offline, pending: s.pending||0, hasPending: (s.pending||0) > 0,
      okt: (function(){ var t = s.toastOk; if (!t) return {on:false}; var sellPg = s.page==='sellU' || s.page==='sellS';
        return {on:true, cls:'okt'+(t.cls?' '+t.cls:'')+(sellPg?' up':''), text:t.text, amt:t.amt, hasAmt:!!t.amt, sub:t.sub, hasSub:!!t.sub, actLabel:t.actLabel, hasAct:!!(t.act && t.actLabel), act:t.act, hasUndo:!!t.undo, undo:function(){ var u = t.undo; clearTimeout(self._ot); self.setState({toastOk:null}); if (u) u(); }, isInfo: t.cls==='info', notInfo: t.cls!=='info', hasActs: !!(t.undo || (t.act && t.actLabel))}; })(),
      lg: {on: !!s.auth && s.auth !== 'in', login: s.auth === 'login', denied: s.auth === 'denied',
        signIn: function(){ DATA.signIn(); }, other: function(){ DATA.signOut(); }, retry: function(){ location.reload(); }},
      demo: {offLabel: s.offline ? 'กลับมาออนไลน์' : 'จำลองออฟไลน์',
        toggleOff: function(){ if (self.state.offline){ var n = self.state.pending||0; self.setState({offline:false, pending:0}); self.okFlash(n ? 'กลับมาออนไลน์ ส่งยอดที่ค้างไว้ '+n+' รายการแล้ว' : 'กลับมาออนไลน์แล้ว', '', '', null, '', 'sync'); } else { self.setState({offline:true}); } },
        showLogin: function(){ self.setState({auth:'login'}); }, showDenied: function(){ self.setState({auth:'denied'}); }},
 codeInput: s.codeInput, tempName: s.tempName, transferInput: s.transferInput, lookup: lookup,
      pick: pick, classOptions: classOptions, nameOptions: nameOptions, classInput: s.classInput||'', nameInput: s.nameInput||'',
      onClass: (self._onClass = function(e){
        var v = e.target.value, st = self.state, upd = {classInput:v};
        var cc = st.codeInput && st.names[st.codeInput] ? self.classFor(st.codeInput,'9999-12-31') : null;
        if (cc && v && cc.indexOf(v) !== 0){ upd.nameInput = ''; upd.codeInput = ''; }
        self.setState(upd);
      }),
      onName: (self._onName = function(e){
        var v = e.target.value, st = self.state, upd = {nameInput:v};
        var cl = (st.classInput||'').trim();
        var hits = Object.keys(st.names).filter(function(c){ var k = self.classFor(c,'9999-12-31')||''; return st.names[c]===v && (!cl || k.indexOf(cl)===0); });
        if (hits.length === 1){ upd.codeInput = hits[0]; if (!cl) upd.classInput = self.classFor(hits[0],'9999-12-31')||''; }
        else if (st.codeInput && st.names[st.codeInput]) upd.codeInput = '';
        self.setState(upd);
      }),
      onCode: function(e){
        var v = e.target.value.trim(), st = self.state, upd = {codeInput:v};
        if (st.names[v]){ upd.nameInput = st.names[v]; upd.classInput = self.classFor(v,'9999-12-31')||''; }
        self.setState(upd);
      },
      onTempName: function(e){ self.setState({tempName:e.target.value}); },
      payChips: payChips, payIsTransfer: s.payMode==='transfer', transferTime: s.transferTime, transferShow: s.transferTime || 'เวลา', trBtnCls: 'trbtn'+(s.transferTime ? '' : ' empty'), trSheetOpen: !!s.trSheet, nowLabel: 'ตอนนี้', nowTime: nowHM(),
      onSlipFile: function(e){ var f = e && e.target && e.target.files && e.target.files[0]; var d = new Date(Date.now() - 2*60000), tm = ('0'+d.getHours()).slice(-2)+':'+('0'+d.getMinutes()).slice(-2);
        var ct = self.state.cartU || {}, amt = Object.keys(ct).reduce(function(a,id){ return a + ct[id]*(self.state.prices[id]||0); }, 0);
        self.setState({trSlip:{name: f ? f.name : 'slip.jpg', time: tm, amt: amt}, transferTime: tm}); if (e && e.target) e.target.value = ''; },
      slip: (function(){ var sl = s.trSlip, ct = s.cartU || {}, tot = Object.keys(ct).reduce(function(a,id){ return a + ct[id]*(s.prices[id]||0); }, 0);
        if (!sl) return {has:false, cls:'slipcard', title:'ยังไม่มีสลิป', note:'หรือพิมพ์เวลาเองด้านล่าง', pcCls:'slipic', clear:function(){}};
        var ok = sl.amt === tot;
        return {has:true, cls:'slipcard on'+(ok ? '' : ' warn'), title:'อ่านจากสลิป: เวลา '+sl.time+' น., ยอด '+baht(sl.amt), note: ok ? 'ยอดตรงกับรายการขาย, แนบสลิปไว้กับการขายนี้' : 'ยอดในสลิปไม่ตรงกับยอดขาย '+baht(tot)+' ตรวจอีกครั้ง',
          pcCls:'slipic on', clear:function(){ self.setState({trSlip:null}); }}; })(),
      sug: (function(){
        var empty = function(txt){ return {has:false, none:true, tiles:[], emptyText:txt, closePick:function(){}}; };
        if (shop !== 'u') return empty('');
        if (!code) return empty('ใส่รหัสนักเรียน แล้วจะแนะนำขนาดจากที่เคยซื้อ');
        var last = {}, ord = [];
        s.sales.filter(function(x){ return x.code === code && !x.voided && x.shop === 'u'; }).sort(function(a,b){ return (b.date+b.time).localeCompare(a.date+a.time); })
          .forEach(function(x){ x.items.forEach(function(i){ var p = PMAP[i.pid]; if (!p || last[p.name]) return; last[p.name] = {pid:i.pid, date:x.date}; ord.push(p.name); }); });
        if (!ord.length) return empty('ยังไม่เคยซื้อ เลือกจากรายการสินค้าได้เลย');
        var fmtSz = function(pid){ return PMAP[pid].size || PMAP[pid].name; };
        var tiles = ord.slice(0, 3).map(function(nm){
          var L = last[nm], sizes = PRODUCTS.filter(function(q){ return q.shop === 'u' && q.name === nm; }).map(function(q){ return q.id; });
          var li = sizes.indexOf(L.pid), up = dayGap(L.date, TODAY) >= 180 && li >= 0 && li < sizes.length - 1;
          var sugPid = up ? sizes[li + 1] : L.pid, key = code+'|'+nm, sel = (s.sugSel && s.sugSel[key]) || sugPid;
          var st = s.stock[sel] || 0, ok = st > 0 && s.prices[sel] > 0, low = ok && isLow(sel), open = s.sugOpen === key;
          var lo = Math.max(0, Math.min(li, sizes.indexOf(sugPid)) - 1), hi = Math.min(sizes.length - 1, Math.max(li, sizes.indexOf(sugPid)) + 1);
          while (hi - lo < 3 && (lo > 0 || hi < sizes.length - 1)){ if (hi < sizes.length - 1) hi++; else lo--; }
          var setSel = function(pid){ var o = Object.assign({}, self.state.sugSel); o[key] = pid; self.setState({sugSel:o, sugOpen:null}); };
          var differ = L.pid !== sugPid;
          return Object.assign(pInfo(sel), {pname:nm, size: fmtSz(sel), isUp: sel === sugPid && differ,
            zbCls:'zb btn'+(sel === sugPid && differ ? ' up' : '')+(open ? ' on' : ''), stk: ok ? 'เหลือ '+st : 'หมด', skCls:'sk'+(ok ? (low ? ' low' : '') : ' out'),
            cls:'sg2'+(ok ? '' : ' off'), adCls:'ad'+(ok ? '' : ' dis'),
            add: function(){ if (!ok){ self.flash(itemLabel(sel)+' หมด'); return; } self.quickAdd(sel); },
            jump: function(){ self.setState({uSel:nm, uSheet:true, jumpHi:sel}); setTimeout(function(){ var e = document.querySelector('.st.jhi'); if (e && window.innerWidth > 760) e.scrollIntoView({behavior:'smooth', block:'center'}); }, 80); clearTimeout(self._jt); self._jt = setTimeout(function(){ self.setState({jumpHi:null}); }, 6000); },
            hasUse: differ, noUse: !differ, why: 'ครั้งก่อน '+fmtSz(L.pid), lastDate: thD2(L.date),
            useLabel: sel === L.pid ? 'ใช้ ↑'+fmtSz(sugPid)+' ที่แนะนำ' : 'ใช้ '+fmtSz(L.pid)+' เหมือนครั้งก่อน',
            use: function(){ setSel(sel === L.pid ? sugPid : L.pid); },
            open: open, openPick: function(){ self.setState({sugOpen: self.state.sugOpen === key ? null : key}); },
            opts: sizes.slice(lo, hi + 1).map(function(pid){ var so = s.stock[pid] || 0, avail = so > 0 && s.prices[pid] > 0;
              return {size: fmtSz(pid), stk: avail ? 'เหลือ '+so : 'หมด', stCls: avail && isLow(pid) ? 'low' : '', tag: pid === L.pid ? 'ครั้งก่อน' : (pid === sugPid ? '↑ แนะนำ' : ''), tgCls:'tg'+(pid === L.pid ? ' last' : (pid === sugPid ? ' rec' : '')),
                cls:'zc'+(pid === sel ? ' on' : '')+(avail ? '' : ' out'), pick: function(){ if (!avail){ self.flash(itemLabel(pid)+' หมด'); return; } setSel(pid); }}; })}); });
        return {has:true, none:false, tiles:tiles, emptyText:'', closePick: function(){ self.setState({sugOpen:null}); }};
      })(),
      tally: tally,
      rcGroups: rcGroups, rcModes: rcModes, rcShop: rcShop, rcShopBox: 'sbox'+(rcShop==='all' ? '' : ' '+rcShop), onRcShop: function(e){ self.setState({rcShop:e.target.value}); }, rcv: rcv, dup: dup,
      rcvAskVoid: function(){ if (self.state.role !== 'owner'){ self.flash('เฉพาะเจ้าของระบบ'); return; } self.setState({rcvVoidAsk:true}); },
      rcvCancelVoid: function(){ self.setState({rcvVoidAsk:false}); },
      rcvConfirmVoid: function(){if (self.state.role !== 'owner'){ self.flash('เฉพาะเจ้าของระบบ'); return; } 
        var st = self.state, id = st.rcvId, b = st.batches[id], sk = Object.assign({}, st.stock), bt = Object.assign({}, st.batches), q = 0, by = DATA.myName, at = thDate(TODAY)+' '+nowHM();
        st.receipts.forEach(function(r){ if (r.batch === id){ sk[r.pid] = (sk[r.pid]||0) - r.qty; q += r.qty; } });
        bt[id] = Object.assign({}, b, {voided:{at:at, by:by}, log:(b.log||[]).concat([{at:at, by:by, text:'ยกเลิกการรับเข้า: หักสต็อกออก '+q+' ชิ้น'}])});
        self.setState({stock:sk, batches:bt, rcvVoidAsk:false}); self.flash('ยกเลิกการรับเข้า '+batchTitle(b)+' แล้ว (หักสต็อก '+q+' ชิ้น)'); },
      rcvEdit: function(){ if (self.state.role !== 'owner'){ self.flash('เฉพาะเจ้าของระบบ'); return; } var st = self.state, b = st.batches[st.rcvId];
        self.setState({rcvId:null, rcvVoidAsk:false, imp2Open:true, imp2Step:0, replaceId:b.id, memoLoaded:false, poLoaded:false, impMemoDoc:null, impPoDoc:null, impLines:null, dupAlert:null, rDate:b.date}); },
      dupDrop: function(){ var a = self.state.dupAlert, p = {dupAlert:null, impLines:null}; if (a.kind==='memo'){ p.memoLoaded = false; p.impMemoDoc = null; } else { p.poLoaded = false; p.impPoDoc = null; } self.setState(p); },
      dupKeep: function(){ self.setState({dupAlert:null}); },
      dupView: function(){ var a = self.state.dupAlert;
        self.setState({dupAlert:null, imp2Open:false, imp2Step:0, memoLoaded:false, poLoaded:false, impMemoDoc:null, impPoDoc:null, impLines:null, replaceId:null, rcvId:a.id, rcvDoc:'memo', rcvPid:null}); },
      dupReplace: function(){ var a = self.state.dupAlert; self.setState({dupAlert:null, replaceId:a.id}); self.flash('เปลี่ยนเป็นโหมดแก้ไขล็อต '+batchTitle(self.state.batches[a.id])); },
      dupAttach: function(){if (self.state.role !== 'owner'){ self.flash('เฉพาะเจ้าของระบบ'); return; } 
        var st = self.state, a = st.dupAlert, bt = Object.assign({}, st.batches), b = Object.assign({}, bt[a.id]), by = DATA.myName, at = thDate(TODAY)+' '+nowHM();
        b[a.kind] = a.doc; b.log = (b.log||[]).concat([{at:at, by:by, text:'แนบ '+(a.kind==='po' ? '' : 'บันทึกข้อความ ')+a.doc.no+' เข้ากับล็อตนี้ (สต็อกไม่เปลี่ยน'+(a.kind==='po' ? ', เติมราคาทุน' : '')+')'}]); bt[a.id] = b;
        var memoTxt = [b.memo && b.memo.no, b.po && b.po.no].filter(Boolean).join(', ');
        var rc = st.receipts.map(function(r){ if (r.batch !== a.id) return r; var l = (a.doc.lines||[]).filter(function(x){ return x.pid === r.pid; })[0];
          return Object.assign({}, r, {memo:memoTxt, cost:(a.kind==='po' && l && l.cost) ? l.cost : r.cost}); });
        self.setState({batches:bt, receipts:rc, dupAlert:null, imp2Open:false, imp2Step:0, memoLoaded:false, poLoaded:false, impMemoDoc:null, impPoDoc:null, impLines:null, replaceId:null, rcvId:a.id, rcvDoc:a.kind, rcvPid:null});
        self.flash('แนบ '+a.doc.no+' เข้ากับ '+batchTitle(b)+' แล้ว'); },
      pickDupPo: function(){ self.pickDoc('po', DEMO_PO_DUP); },
      pickOldMemo: function(){ self.pickDoc('memo', DEMO_MEMO_OLD); },
      closeRcv: function(){ self.setState({rcvId:null, rcvPid:null, rcvVoidAsk:false}); },
      openDocFile: function(){ self.flash('เวอร์ชันจริงจะเปิดไฟล์ PDF ต้นฉบับในแท็บใหม่'); },
      dlDocFile: function(){ self.flash('เวอร์ชันจริงจะดาวน์โหลดไฟล์ต้นฉบับ'); }, rcEmpty: rcMode === 'item' ? rcItems.length === 0 : !(rcGroups.length && rcGroups[0].cards.length), rcItems: rcItems, rcIsItem: rcMode === 'item', rcNotItem: rcMode !== 'item', rcQ: s.rcQ||'', onRcQ: function(e){ self.setState({rcQ:e.target.value}); },
      bk: bk, fld: fld, dv: dv, so: so, np: np, rx: rx, meEmail: DEVICE_ME, bellAlerts: bellAlerts, help: help, B: {sCash:bn(money.sCash), uCash:bn(money.uCash), uTr:bn(money.uTr), uTot:bn(money.uTot), sTot:bn(money.sTot), dTotal:bn(dash.total), tTotal:bn(tally.total), sTotal:bn(sell.total), ePrice:bn(edit.price), eCost:bn(edit.cost), saleTotal:bn(sale.total), clsExp:bn(cls.exp)}, cls: cls, mvp: mvp, mg: mg, ne: npe, canEdit: isOwner, viewOnly: !isOwner, stockCols: stockCols, mergedRows: mergedRows, hasMerged: mergedRows.length > 0, mergedCount: mergedRows.length+' รายการ', stockSum: stockSum, stockTabs: stockTabs, edit: edit, isOwnerOrBrands: !!(edit.open && PMAP[s.editId] && PMAP[s.editId].shop === 's' && (isOwner || edit.hasBrands)), imp2: imp2,
      editPrice: s.editPrice, editQty: s.editQty, editMemo: s.editMemo, editDate: s.editDate,
      closeEdit: function(){ if (self.state.editFull && self.state.page === 'stock' && window.innerWidth >= 1700){ self.setState({editFull:false, editName:null, cardShort:null, cardSub:null, cntVal:null, cntNote:''}); return; } self.setState({editFull:false, editId:null, editName:null, cardShort:null, cardSub:null, cntVal:null, cntNote:''}); },
      onEditPrice: function(e){ self.setState({editPrice:e.target.value, editPriceAck:null}); },
      onEditQty: function(e){ self.setState({editQty:e.target.value, editQtyAck:null}); },
      editQtyMinus: function(){ var q = parseInt(self.state.editQty,10)||0; self.setState({editQty: q > 1 ? String(q-1) : '', editQtyAck:null}); },
      editQtyPlus: function(){ var q = parseInt(self.state.editQty,10)||0; self.setState({editQty:String(q+1), editQtyAck:null}); },
      onEditMemo: function(e){ self.setState({editMemo:e.target.value}); },
      onEditDate: function(e){ if (okYMD(e.target.value)) self.setState({editDate:e.target.value}); },
      savePrice: function(){ if (self.state.role !== 'owner'){ self.flash('เฉพาะเจ้าของระบบ'); return; } var st = self.state, v = Number(st.editPrice); if (!(v > 0)){ self.flash('ใส่ราคามากกว่า 0'); return; } var old = st.prices[st.editId]||0; if (old > 0 && (v >= old*1.5 || v <= old*0.5) && st.editPriceAck !== v){ self.setState({editPriceAck:v}); self.flash('ราคาต่างจากเดิมมาก ถ้าถูกต้องให้กดยืนยันอีกครั้ง'); return; } var pr = Object.assign({}, st.prices); pr[st.editId] = v; self.setState({prices:pr, editPrice:'', editPriceAck:null}); self.flash('ตั้งราคา '+itemLabel(st.editId)+' เป็น '+baht(v)+' แล้ว'); },
      saveReceive: function(){ if (self.state.role !== 'owner'){ self.flash('เฉพาะเจ้าของระบบ'); return; } var st = self.state, q = parseInt(st.editQty,10); if (!q || q < 1){ self.flash('กรอกจำนวนรับเข้า'); return; } var qmax = st.receipts.filter(function(r){ return r.pid === st.editId; }).reduce(function(a,r){ return Math.max(a, r.qty||0); }, 0); if (q > Math.max(100, qmax*3) && st.editQtyAck !== q){ self.setState({editQtyAck:q}); self.flash('จำนวนมากผิดปกติ ถ้าถูกต้องให้กดยืนยันอีกครั้ง'); return; }
        var sk = Object.assign({}, st.stock); sk[st.editId] = (sk[st.editId]||0) + q;
        var bid = 'm'+Date.now(), bt = Object.assign({}, st.batches), mno = (st.editMemo||'').trim();
        bt[bid] = {id:bid, date:st.editDate||TODAY, at:nowHM(), by:DATA.myName, src:'manual', memoNo:mno, memo:null, po:null, dateFrom:'กรอกเอง'};
        self.setState({stock:sk, editQty:'', editQtyAck:null, batches:bt, receipts:[{date:st.editDate||TODAY, pid:st.editId, label:itemLabel(st.editId), qty:q, memo:mno, cost:null, batch:bid}].concat(st.receipts)});
        self.flash('รับเข้า '+itemLabel(st.editId)+' +'+q+' แล้ว'); },
      openImport: function(){ if (self.state.role !== 'owner'){ self.flash('เฉพาะเจ้าของระบบ'); return; } var st = self.state; self.setState(st.replaceId ? {imp2Open:true, imp2Step:0, memoLoaded:false, poLoaded:false, impLines:null, rDate:TODAY, replaceId:null, impMemoDoc:null, impPoDoc:null, dupAlert:null} : {imp2Open:true}); },
      closeImport: function(){ var st = self.state; self.setState(st.imp2Step===2 || st.replaceId ? {imp2Open:false, imp2Step:0, memoLoaded:false, poLoaded:false, impLines:null, rDate:TODAY, replaceId:null, impMemoDoc:null, impPoDoc:null, dupAlert:null} : {imp2Open:false}); },
      pickMemo: function(){ self.readDoc('memo', IMP_MEMO); },
      pickPo: function(){ self.readDoc('po', IMP_PO); },
      toReview: function(){ var st = self.state; if (!st.memoLoaded && !st.poLoaded){ self.flash('เลือกบันทึกข้อความหรือ PO อย่างน้อยหนึ่งไฟล์'); return; }
        var src = (st.poLoaded && st.impPoDoc && st.impPoDoc.lines) || (st.memoLoaded && st.impMemoDoc && st.impMemoDoc.lines) || IMP_LINES;
        self.setState({imp2Step:1, impLines: st.impLines || src.map(function(l){ return Object.assign({}, l, {inc:true, price:''}); })}); },
      backUpload: function(){ self.setState({imp2Step:0}); },
      onRDate: function(e){ if (okYMD(e.target.value)) self.setState({rDate:e.target.value}); },
      confirmReceive: function(){if (self.state.role !== 'owner'){ self.flash('เฉพาะเจ้าของระบบ'); return; } 
        var st = self.state, d = st.rDate || TODAY, sk = Object.assign({}, st.stock), pr = Object.assign({}, st.prices), rc = [], n = 0, made = 0, q0 = 0;
        var CM = st.impMemoDoc || IMP_MEMO, CP = st.impPoDoc || IMP_PO, rpId = st.replaceId, old = rpId ? st.batches[rpId] : null;
        var bid = rpId || ('b'+Date.now()), bt = Object.assign({}, st.batches), by = DATA.myName;
        var memoDoc = st.memoLoaded ? CM : (old ? old.memo : null), poDoc = st.poLoaded ? CP : (old ? old.po : null);
        var memoTxt = [memoDoc && memoDoc.no, poDoc && poDoc.no].filter(Boolean).join(', ');
        var base = st.receipts, oq = 0;
        if (old){ base = st.receipts.filter(function(r){ return r.batch !== rpId; }); st.receipts.forEach(function(r){ if (r.batch === rpId){ sk[r.pid] = (sk[r.pid]||0) - r.qty; oq += r.qty; } }); }
        (st.impLines||[]).forEach(function(l){
          var q = Number(l.qty)||0; if (!l.inc || q <= 0 || !l.pid) return;
          if (!PMAP[l.pid]){ var b = PMAP[l.base]; var np = Object.assign({}, b, {id:l.pid, size:l.size, price:0, stock:0});
            var at = 0; ALLP.forEach(function(p, i){ if (p.name===b.name) at = i; }); ALLP.splice(at+1, 0, np); PMAP[np.id] = np; sk[np.id] = 0; pr[np.id] = 0; made++; }
          sk[l.pid] = (sk[l.pid]||0) + q; if (Number(l.price) > 0) pr[l.pid] = Number(l.price);
          rc.push({date:d, pid:l.pid, label:itemLabel(l.pid), qty:q, memo:memoTxt, cost: poDoc ? (l.cost||null) : null, batch:bid}); n++; q0 += q;
        });
        var stamp = thDate(TODAY)+' '+nowHM();
        var log = old ? (old.log||[]).concat([{at:stamp, by:by, text:'แทนที่ '+[old.memo && old.memo.file, old.po && old.po.file].filter(Boolean).join(', ')+' ด้วย '+[st.memoLoaded && CM.file, st.poLoaded && CP.file].filter(Boolean).join(', ')+': สต็อก '+(q0-oq >= 0 ? '+' : '')+(q0-oq)+' ชิ้น'}]) : [];
        bt[bid] = {id:bid, date:d, at: old ? old.at : nowHM(), by: old ? old.by : by, src:'import', log:log,
          dateFrom: old && d===old.date ? old.dateFrom : memoDoc && d===memoDoc.date ? 'วันที่ในบันทึกข้อความ' : (poDoc && d===poDoc.date ? 'วันที่ใน PO' : (d===TODAY ? 'วันที่อัปโหลด' : 'กำหนดเอง')),
          memo: memoDoc, po: poDoc};
        var left = (st.impLines||[]).filter(function(l){ return l.inc && !(pr[l.pid] > 0); }).length;
        self.setState({stock:sk, prices:pr, batches:bt, receipts: rc.concat(base), imp2Step:2,
          impDone: (old ? 'แก้ไขล็อต '+memoTxt+' แล้ว: เดิม +'+oq+' ชิ้น → ใหม่ +'+q0+' ชิ้น (สต็อกปรับตามส่วนต่าง และบันทึกไว้ในประวัติการแก้ไขของล็อต)'
            : '+'+q0+' ชิ้น ใน '+n+' รายการ, ลงวันที่ '+thDate(d)+', อ้างอิง '+memoTxt)+(made ? ', สร้างไซส์ใหม่ '+made : '')+(left ? ', ยังต้องตั้งราคา '+left+' ไซส์ ดูได้จากการ์ด "ยังไม่ตั้งราคา"' : '')});
      },
      resetImport2: function(){ self.setState({imp2Step:0, memoLoaded:false, poLoaded:false, impLines:null, rDate:TODAY, replaceId:null, impMemoDoc:null, impPoDoc:null, dupAlert:null}); },
      launch: [['u','sellU','ขายเครื่องแบบ'],['s','sellS','ขายเครื่องเขียน']].map(function(L){
        var td = s.sales.filter(function(x){ return x.date===TODAY && x.shop===L[0]; });
        var low = PRODUCTS.filter(function(p){ return p.shop===L[0] && s.prices[p.id] > 0 && isLow(p.id); }).length;
        var cartN = Object.keys(s[L[0]==='u'?'cartU':'cartS']||{}).length + (L[0] === 's' ? Object.keys(s.cartV||{}).length : 0);
        var note = cartN ? 'มีสินค้าค้างในตะกร้า '+cartN+' รายการ' : (low ? 'ใกล้หมด '+low+' รายการ' : 'สต็อกปกติ');
        return {cls:'lcard cnr '+L[0], isU:L[0]==='u', isS:L[0]==='s', title:L[2], today:baht(sum(td)), count:td.length, note:note, go:function(){ self.go(L[1]); }};
      }),
      stn: lookup.found ? {t:'พบในรายชื่อ', cls:'stn ok'} : lookup.inactive ? {t:'ไม่อยู่ในรายชื่อ', cls:'stn off'} : lookup.notFound ? {t:'ไม่มีในรายชื่อ', cls:'stn warn'} : lookup.noMatch ? {t:'ไม่ตรงกับรายชื่อ', cls:'stn off'} : {t:'ยังไม่เลือก', cls:'stn off'},
      stuChip: (function(){
        var hasCart = Object.keys(s.cartU||{}).some(function(k){ return s.cartU[k] > 0; });
        var goUp = function(){ var el = document.getElementById('pclass'); if (el){ el.scrollIntoView({behavior:'smooth', block:'center'}); setTimeout(function(){ try{ el.focus({preventScroll:true}); }catch(e){} }, 350); } };
        var c1 = lookup.found ? lookup.cls : ((s.classInput||'').trim() || 'ชั้น');
        var nm = (lookup.found || lookup.inactive) ? lookup.name : ((s.nameInput||'').trim() || 'ชื่อนักเรียน');
        var cd = code || 'รหัส';
        var st, note;
        if (code && lookup.found){ st = 'ok'; note = 'พบในรายชื่อ'; }
        else if (code){ st = 'warn'; note = lookup.inactive ? 'ไม่อยู่ในรายชื่อ' : 'ยังไม่มีในรายชื่อ'; }
        else if (hasCart){ st = 'need'; note = 'ยังไม่ได้เลือกนักเรียน'; }
        else { st = 'idle'; note = 'แตะเพื่อเลือกนักเรียน'; }
        return {show:!!s.stuCompact && window.innerWidth < 1700, cls:'stuchip '+st, cls1:c1, name:nm, code:cd, note:note, title:'แตะเพื่อเลือกหรือแก้ไขนักเรียน', go:goUp};
      })(),
      shopTabs: [['sellU','เครื่องแบบ','cartU'],['sellS','เครื่องเขียน','cartS']].map(function(t){
        var on = s.page===t[0], c = s[t[2]]||{}, n = Object.keys(c).reduce(function(a,k){ return a+(c[k]||0); },0); if (t[0] === 'sellS') Object.keys(s.cartV||{}).forEach(function(k){ n += s.cartV[k]||0; });
        return {label:t[1], cls:'stab '+(t[0]==='sellU'?'u':'s')+(on?' on':''), sel: on?'true':'false', isU: t[0]==='sellU', isS: t[0]==='sellS', cart:n, hasCart: n>0 && !on, go:function(){ self.go(t[0]); }};
      }),
      activePills: activePills, activeCount: activePills.length, hasActive: activePills.length > 0, noActive: activePills.length === 0, visibleCount: visibleCount,
      filterOpen: !!s.filterOpen, filterExpanded: s.filterOpen ? 'true' : 'false',
      fbtnCls: 'fbtn'+(activePills.length ? ' act' : ''),
      fbarCls: 'fbar'+(s.filterOpen ? ' open' : ''),
      toggleFilter: function(){ self.setState({filterOpen: !self.state.filterOpen}); },
      closeFilter: function(){ self.setState({filterOpen:false}); },
      clearFilters: function(){ self.setState({uFilter:'all', lFilter:'all', pFilter:'all', gFilter:'all'}); },
      payIsCash: s.payMode==='cash', payCashCls: 'segb'+(s.payMode==='cash'?' on':''),
      pickCash: function(){ self.setState({payMode:'cash'}); },
      pickTransfer: function(){ self.setState({payMode:'transfer', trSheet: window.innerWidth <= 760}); },
      openTrSheet: function(){ self.setState({trSheet:true}); },
      trNow: function(){ self.setState({transferTime: nowHM()}); },
      trCancel: function(){ self.setState({trSheet:false, payMode: self.state.transferTime ? self.state.payMode : 'cash'}); },
      trDone: function(){ if (!self.state.transferTime){ self.flash('ใส่เวลาที่โอนตามสลิปก่อน'); return; } self.setState({trSheet:false}); },
      chevCls: 'chev'+(s.dockOpen?' up':''),
      decoCls: 'deco '+(s.page==='sellS'?'s':'u')+(s.sideMini?' mini':''),
      dockCls: 'dock'+(s.sideMini?' mini':''), dockSpaceCls: 'dockspace'+(s.dockOpen?' open':''),
      dockGripCls: 'dgrip'+(s.dockDrag ? ' on' : ''),
      dockRowsStyle: (function(){ var h = s.dockDrag ? s.dockDrag.h : s.dockH; return h && window.innerWidth > 760 ? 'height: '+h+'px' : ''; })(),
      dockSpaceStyle: (function(){ var h = s.dockH; return s.dockOpen && h && window.innerWidth > 760 ? 'height: '+(300 + h - 96)+'px' : ''; })(),
      dockGrip: function(e){ if (window.innerWidth <= 760 || (e.button != null && e.button !== 0)) return; e.preventDefault();
        var y0 = e.clientY, h0 = self.state.dockH || 96, maxH = function(){ return Math.max(96, Math.floor((window.innerHeight * 0.62 - 210) / 48) * 48); };
        var mv = function(ev){ var h = Math.max(96, Math.min(maxH(), h0 + (y0 - ev.clientY))); self.setState({dockDrag:{h:h}}); };
        var up = function(){ window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); document.documentElement.removeAttribute('data-dragging');
          var d = self.state.dockDrag, h = d ? Math.max(96, Math.min(maxH(), Math.round(d.h / 48) * 48)) : h0;
          try { localStorage.setItem('dockH', String(h)); } catch(err){}
          self.setState({dockH:h, dockDrag:null}); };
        document.documentElement.setAttribute('data-dragging', '');
        window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); },
      dockGripReset: function(){ try { localStorage.setItem('dockH', '96'); } catch(err){} self.setState({dockH:96, dockDrag:null}); },
      sideCls: 'side'+(s.sideMini?' mini':'')+(s.drawerOpen?' open':''),
      drawerOpen: !!s.drawerOpen,
      openDrawer: function(){ self.setState({drawerOpen:true}); },
      closeDrawer: function(){ self.setState({drawerOpen:false}); }, sideMini: s.sideMini, sideFull: !s.sideMini,
      sideTogLabel: s.sideMini ? 'ขยายเมนู' : 'ย่อเมนูเหลือไอคอน',
      toggleSide: function(){
        var phone = window.matchMedia && window.matchMedia('(max-width: 760px)').matches;
        if (phone) self.setState({drawerOpen:false}); else self.setState({sideMini: !self.state.sideMini});
      },
      dockShown: s.dockOpen || window.innerWidth >= 1700, dockExpanded: s.dockOpen || window.innerWidth >= 1700 ? 'true' : 'false',
      dockLabel: s.dockOpen ? 'ซ่อนรายละเอียด' : 'ดูรายละเอียด',
      toggleDock: function(){ self.setState({dockOpen: !self.state.dockOpen}); },
      onTTime: function(e){ self.setState({transferTime:e.target.value}); },
      hist: hist, hcal: hcal, dsh: dsh, todo: todo, stkm: stkm, stuTabs: stuTabs, sale: sale, want: want, waitChip: waitChip,
      waitSum: (function(){ var all = [].concat(fReady, fHeld, fWaiting), stu = {}, rows = [];
        all.forEach(function(d){ stu[d.code || d.name] = 1; });
        [[fReady,'แจ้งรับของ','ok'],[fHeld,'แจ้งแล้ว รอรับของ','held'],[fWaiting,'รอของ','no']].forEach(function(gp, gi){
          var m = {}, order = [];
          gp[0].forEach(function(d){ if (!m[d.pid]){ m[d.pid] = {pid:d.pid, n:0, who:{}}; order.push(m[d.pid]); } m[d.pid].n++; m[d.pid].who[d.code || d.name] = 1; });
          order.sort(function(a,b){ return ((PMAP[a.pid].shop === 's') - (PMAP[b.pid].shop === 's')) || b.n - a.n || itemLabel(a.pid).localeCompare(itemLabel(b.pid),'th'); });
          rows.push({isHead:true, isRow:false, isEmpty:false, head:gp[1], headN:String(gp[0].length), dot:'wdot '+gp[2], cls:'wshead'+(gi ? ' sep' : '')});
          if (!order.length) rows.push({isHead:false, isRow:false, isEmpty:true, cls:'wsempty'});
          order.forEach(function(o){ var u = PMAP[o.pid].shop === 'u'; rows.push({isHead:false, isRow:true, isEmpty:false, label:itemLabel(o.pid), pcs:o.n+' ชิ้น', ppl:Object.keys(o.who).length+' คน', icoCls:'wsico '+(u ? 'u' : 's'), isU:u, isS:!u, cls:'wsrow wsrowb', open:function(){ self.openItemFromWait(o.pid); }}); });
        });
        return {sumTotal: 'รวม '+all.length+' ชิ้น จากนักเรียน '+Object.keys(stu).length+' คน', sumRows: rows, hasSum: true};
      })(),
      wait: {open: !!s.waitOpen,
        readyGroups: byClass(fReady), held: fHeld.map(waitRow), waiting: fWaiting.map(waitRow),
        waitingGroups: (function(){ var g = [], m = {}; fWaiting.forEach(function(d){ if (!m[d.pid]){ m[d.pid] = Object.assign(pInfo(d.pid), {item:itemLabel(d.pid), rows:[], cls:'wgcard cnr '+PMAP[d.pid].shop+(s.waitHi === d.pid ? ' whi' : ''), open:(function(pid){ return function(){ self.openItemFromWait(pid); }; })(d.pid)}); g.push(m[d.pid]); } m[d.pid].rows.push(waitRow(d)); });
          g.forEach(function(x){ x.count = x.rows.length+' คน'; });
          return g.sort(function(a,b){ return (a.cls.slice(-1) === 's') - (b.cls.slice(-1) === 's') || b.rows.length - a.rows.length; }); })(),
        hasReady: fReady.length > 0, noReady: fReady.length === 0, hasHeld: fHeld.length > 0, hasWaiting: fWaiting.length > 0, noHeld: fHeld.length === 0, noWaiting: fWaiting.length === 0,
        readyN: String(fReady.length), heldN: String(fHeld.length), waitingN: String(fWaiting.length),
        readyU: splitB(fReady,'u'), readyS: splitB(fReady,'s'), heldU: splitB(fHeld,'u'), heldS: splitB(fHeld,'s'), waitingU: splitB(fWaiting,'u'), waitingS: splitB(fWaiting,'s'),
        q: s.waitQ || '', shop: wshop, shopBox: 'sbox'+(wshop === 'all' ? '' : ' '+wshop), filtered: !!(wq || wshop !== 'all'), noMatch: !!(wq || wshop !== 'all') && !(fReady.length + fHeld.length + fWaiting.length), readyTitle: 'ของมาแล้ว, รอแจ้งนักเรียน ('+readyList.length+')', heldTitle: 'แจ้งแล้ว, รอรับของ ('+heldList.length+')', waitingTitle: 'ยังรอของ ('+waitingList.length+')',
        canAct: isOwner},
      waitBtn: 'นักเรียนรอของ', waitBtnN: String(readyList.length + heldList.length + waitingList.length), waitBtnCls: 'btn ghost waitbtn'+(readyList.length ? ' hot' : ''), waitTileCls: readyList.length ? 'hot' : '',
      wx: (function(){
        var scope = s.wxScope || 'all', sort = s.wxSort || 'item', fmt = s.wxFmt || 'text';
        var all = [].concat(readyList.map(function(d){ return [d,'r']; }), heldList.map(function(d){ return [d,'h']; }), waitingList.map(function(d){ return [d,'w']; }));
        var list = all.filter(function(x){ return scope === 'all' || (scope === 'wait' ? x[1] === 'w' : (scope === 'ready' ? x[1] === 'r' : x[1] !== 'w')); });
        var rows = list.map(function(x){ var d = x[0], w = whoOf(d), p0 = PMAP[d.pid];
          return {who:w.who, cls:w.cls || '—', item:itemLabel(d.pid), date:thD2(d.date), asks: asksOf(d).length > 1 ? 'ถาม '+asksOf(d).length+' ครั้ง' : '', _d:d.date+(d.time||''), _n:p0.name, _z:p0.size||'', _s: p0.shop === 's' ? 1 : 0, _c:w.cls || 'ฮ',
            got: d.got ? 'ได้ '+(PMAP[d.got].size ? '#'+PMAP[d.got].size : PMAP[d.got].name)+' ไปก่อน' : '',
            status: x[1] === 'w' ? 'รอของ' : (x[1] === 'r' ? 'ของมาแล้ว, รอแจ้งนักเรียน' : 'แจ้งนักเรียนแล้ว, จองของไว้แล้ว'), stCls: 'wxst '+x[1]}; });
        rows.sort(function(a,b){ return (a._s - b._s) || (sort === 'cls' ? (a._c.localeCompare(b._c,'th') || a.who.localeCompare(b.who,'th')) : (sort === 'date' ? a._d.localeCompare(b._d) : (a._n.localeCompare(b._n,'th') || a._z.localeCompare(b._z,undefined,{numeric:true}) || a._d.localeCompare(b._d)))); });
        var seg = function(list0, cur, key){ return list0.map(function(o){ return {label:o[1], cls:'segb'+(cur===o[0] ? ' on' : ''), pick:function(){ var u = {}; u[key] = o[0]; self.setState(u); }}; }); };
        var anon = (s.demand||[]).filter(function(d){ return live(d) && !withWho(d) && dmdOpen(d); }).length;
        var ttl = scope === 'wait' ? 'รอของ' : (scope === 'arrived' ? 'ของมาแล้ว' : (scope === 'ready' ? 'ของมาแล้ว ยังไม่แจ้งนักเรียน' : 'ทั้งหมด'));
        return {open: !!s.wxOpen, scopeTabs: seg([['all','ทั้งหมด'],['ready','แจ้งรับของ'],['wait','รอของ']], scope, 'wxScope').map(function(k, i){ k.dots = [[],['wdot ok'],['wdot no']][i]; return k; }),
          sortTabs: segIco(seg([['item','ตามสินค้า'],['cls','ตามชั้น'],['date','ตามวันที่ขอ']], sort, 'wxSort'), ['item','cls','date']), fmtTabs: tileOf(segIco(seg([['text','ข้อความ'],['pdf','PDF'],['jpg','JPG']], fmt, 'wxFmt'), ['text','pdf','jpg'])), isText: fmt === 'text', isFile: fmt !== 'text', goLabel: fmt === 'text' ? 'คัดลอก' : 'ดาวน์โหลด',
          text: (function(){ var out = [], cur = null; rows.forEach(function(r){ var head = sort === 'cls' ? r.cls : (sort === 'item' ? r._n : thD2(r._d.slice(0,10))); if (head !== cur){ if (out.length) out.push(''); out.push(head); cur = head; } out.push('- '+r.who+(sort === 'cls' || r.cls === '—' ? '' : ' ('+r.cls+')')+': '+r.item+(scope === 'ready' ? ' มาแล้ว รับได้ที่'+PICKUP : '')); }); return out.join('\n') || 'ไม่มีรายชื่อ'; })(),
          rows: rows, empty: rows.length === 0, has: rows.length > 0, title: 'รายชื่อนักเรียนที่รอของ: '+ttl, date: 'ณ วันที่ '+thDate(TODAY)+' เวลา '+nowHM()+' น.',
          total: 'รวม '+rows.length+' รายการ, '+Object.keys(rows.reduce(function(m,r){ m[r.who] = 1; return m; },{})).length+' คน', anon: anon ? 'ไม่รวมคนที่แค่ถามโดยไม่ได้ให้ชื่อ '+anon+' ครั้ง' : '',
          file: 'นักเรียนรอของ '+ttl+' '+thD2(TODAY)+(fmt === 'pdf' ? '.pdf' : '.jpg')};
      })(),
      ah: (function(){ var d = (s.demand||[]).filter(function(x){ return x.id === s.askHist; })[0]; if (!d) return {open:false, rows:[]};
        var w = whoOf(d), h = asksOf(d).slice().sort(function(a,b){ return (a.date+a.time).localeCompare(b.date+b.time); });
        var first = h[0].date, last = h[h.length-1].date, ev = [];
        h.forEach(function(a, k){ ev.push({k:a.date+' '+a.time, kind:'a', a:a, n:k+1}); });
        var rcSeen = {}; s.receipts.forEach(function(r){ var b = r.batch && s.batches[r.batch]; if (b && b.voided) return; if (r.pid !== d.pid || r.date < first) return; var key = r.date+(r.batch||''); if (rcSeen[key]) return; rcSeen[key] = 1; ev.push({k:r.date+' '+((b && b.at) || '00:00'), kind:'r', r:r}); });
        ev.sort(function(a,b){ return a.k.localeCompare(b.k); });
        var prev = null, rows = ev.map(function(e){
          if (e.kind === 'r'){ var rk = e.k, rs = s.stock[d.pid]||0;
            s.receipts.forEach(function(r){ var b = r.batch && s.batches[r.batch]; if (b && b.voided) return; if (r.pid === d.pid && (r.date+' '+((b && b.at) || '00:00')) > rk) rs -= r.qty; });
            s.sales.forEach(function(x){ if (x.voided || (x.date+' '+x.time) <= rk) return; x.items.forEach(function(i){ if (i.pid === d.pid) rs += i.qty; }); });
            rs = Math.max(0, rs);
            return {stockTxt:'', stockCls:'', cls:'ahrow r', title:'ของเข้า '+e.r.qty+' ชิ้น', when:thD2(e.r.date), tag:'มีในสต็อก '+rs, tagCls:'dtag '+(rs > 5 ? 'ok' : (rs > 0 ? 'amber' : 'red')), gap:'', hasGap:false}; }
          var g = prev ? dayGap(prev, e.a.date) : null; prev = e.a.date;
          var key = e.a.date+' '+(e.a.time||'23:59'), sk = s.stock[d.pid]||0;
          s.receipts.forEach(function(r){ var b = r.batch && s.batches[r.batch]; if (b && b.voided) return; if (r.pid === d.pid && (r.date+' '+((b && b.at) || '00:00')) > key) sk -= r.qty; });
          s.sales.forEach(function(x){ if (x.voided || (x.date+' '+x.time) <= key) return; x.items.forEach(function(i){ if (i.pid === d.pid) sk += i.qty; }); });
          sk = Math.max(0, sk);
          return {stockTxt:'สต็อกตอนนั้น '+sk, stockCls:'dtag '+(sk > 5 ? 'ok' : (sk > 0 ? 'amber' : 'red')), cls:'ahrow', title:'ครั้งที่ '+e.n, when:thD2(e.a.date)+' '+(e.a.time||''), tag: e.a.got ? 'ได้ '+(PMAP[e.a.got].size ? '#'+PMAP[e.a.got].size : PMAP[e.a.got].name)+' ไปก่อน' : 'ไม่ได้ซื้อของ', tagCls: 'dtag grey', gap: g !== null ? '+'+g+' วัน' : '', hasGap: g !== null}; });
        var span = dayGap(first, last), avg = h.length > 1 ? Math.round(span/(h.length-1)) : 0, waited = dayGap(first, TODAY);
        return {open:true, title:itemLabel(d.pid), sub:w.who+(w.cls ? ', '+w.cls : ''), rows:rows,
          k1: h.length+' ครั้ง', k2: h.length > 1 ? 'ทุก ~'+avg+' วัน' : '—', k3: waited+' วัน',
          note: dmdOpen(d) ? 'ยังไม่มีของเข้าหลังจากถามครั้งแรก' : 'มีของเข้าแล้ว'+(d.notified ? ', แจ้งนักเรียนแล้ว' : ', ยังไม่ได้แจ้งนักเรียน')};
      })(),
      cpRange: function(){ self.setState({cpv:{k:'s', range:true, from:TODAY.slice(0,8)+'01', to:TODAY}}); },
      closeAh: function(){ self.setState({askHist:null}); },
      cntv: (function(){
        if (!s.cntDay) return {open:false, rows:[], okRows:[]};
        var d = s.cntDay, rs = (s.adjusts||[]).filter(function(a){ return a.date === d && PMAP[a.pid]; });
        rs.sort(function(a, b){ var pa = PMAP[a.pid], pb = PMAP[b.pid]; return (pa.shop === pb.shop ? 0 : (pa.shop === 'u' ? -1 : 1)) || String(itemLabel(a.pid)).localeCompare(String(itemLabel(b.pid)), 'th', {numeric:true}); });
        var off = rs.filter(function(a){ return a.to !== a.from; }), ok = rs.filter(function(a){ return a.to === a.from; }), net = 0;
        off.forEach(function(a){ net += a.to - a.from; });
        var row = function(a){ var dq = a.to - a.from; return {name:itemLabel(a.pid), from:String(a.from), to:String(a.to), d: dq ? (dq > 0 ? '+'+dq : '−'+(-dq)) : '', dCls:'cvd'+(dq > 0 ? ' plus' : (dq < 0 ? ' minus' : '')),
          meta:[a.at ? a.at+' น.' : '', a.by, a.note].filter(Boolean).join(', '), open: function(){ self.setState({cntDay:null}); openEditFor(PMAP[a.pid])(); }}; };
        return {open:true, title:'นับสต็อก '+thD2(d), sub:'นับ '+rs.length+' รายการ: แก้ '+off.length+', ตรงกัน '+ok.length+(off.length ? ' (สุทธิ '+(net > 0 ? '+' : (net < 0 ? '−' : ''))+Math.abs(net)+' ชิ้น)' : ''),
          rows: off.map(row), hasRows: off.length > 0, okRows: ok.map(row), hasOk: ok.length > 0, okHead:'ตรงกับในระบบ '+ok.length+' รายการ',
          close: function(){ self.setState({cntDay:null}); }};
      })(),
      cpv: (function(){
        var c = s.cpv; if (!c) return {open:false, cells:[]};
        var EN = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
        var sheet = function(iso){ var p = iso.split('-').map(Number); return EN[p[1]-1]+', '+p[2]; };
        var ds = s.drawerSince || '2026-09-30';
        var list = s.sales.filter(function(x){ return !x.voided && x.shop === c.k && (c.hand ? (x.date > ds && x.date <= TODAY) : (c.range ? (x.date >= c.from && x.date <= c.to) : x.date === c.date)); })
          .sort(function(a,b){ return (a.date+a.time).localeCompare(b.date+b.time); });
        var rows = [], shows = [], kinds = [], heads, tot = 0;
        if (c.k === 'u'){
          // เวลา in the Cash Book is the time of the transfer (from the slip); cash rows leave it empty
          heads = ['รหัส','ชื่อสินค้า','ไซส์','ราคา','จำนวน','สด','โอน','เวลา','อ้างอิงการโอน'];
          list.forEach(function(x){ var rem = x.transfer || 0; x.items.forEach(function(i){ var p = PMAP[i.pid], amt = i.qty*i.price, tr = Math.min(amt, rem); rem -= tr; tot += amt;
            rows.push([x.code || '', p.name, p.size || '', String(i.price), String(i.qty), amt-tr ? String(amt-tr) : '', tr ? String(tr) : '', tr ? (x.transferTime || x.time || '') : '', tr && x.transferTime ? 'สลิป '+x.transferTime : '']); }); });
        } else {
          // Same layout as the month sheets of Stationary.xlsx: the date on the day's first row, notebooks first
          // with their own total, then everything else with its total, and a blank row between days.
          heads = ['วัน เดือน ปี','รายการ','ราคา','จำนวน','รวม','สถานะ'];
          var days = [], byDay = {};
          list.forEach(function(x){ if (!byDay[x.date]){ byDay[x.date] = {M:{}, ord:[]}; days.push(x.date); } var D = byDay[x.date];
            x.items.forEach(function(i){ var p = PMAP[i.pid], nm = String(p.name).split(' · ')[0], k = nm+'|'+i.price;
              if (!D.M[k]){ D.M[k] = {name:nm, price:i.price, q:0}; D.ord.push(k); } D.M[k].q += i.qty; tot += i.qty*i.price; }); });
          days.sort().forEach(function(d, di){
            if (di) { rows.push(['', '', '', '', '', '']); shows.push(['', '', '', '', '', '']); kinds.push('gap'); }
            var D = byDay[d], first = true, groups = [[], []];
            D.ord.forEach(function(k){ groups[/^สมุด/.test(D.M[k].name) ? 0 : 1].push(D.M[k]); });
            groups.forEach(function(g, gi){ if (!g.length) return; var q = 0, sum = 0;
              g.forEach(function(r){ q += r.q; sum += r.q*r.price;
                rows.push([first ? d : '', r.name, String(r.price), String(r.q), String(r.q*r.price), '']);
                shows.push([first ? thD2(d) : '', r.name, String(r.price), String(r.q), String(r.q*r.price), '']); kinds.push('item'); first = false; });
              var lab = gi === 0 ? 'ยอดเงินรวม สมุด' : 'ยอดเงินรวม อุปกรณ์การศึกษา';
              rows.push(['', lab, '', String(q), String(sum), '']); shows.push(['', lab, '', String(q), String(sum), '']); kinds.push('sum'); }); });
        }
        var NUM = c.k === 'u' ? [3,4,5,6] : [2,3,4];
        var cells = heads.map(function(h, i){ return {v:h, cls:'cbc cbh'+(NUM.indexOf(i) >= 0 ? ' n' : '')}; });
        (c.k === 'u' ? rows : shows).forEach(function(r, ri){ var kd = kinds[ri] || ''; r.forEach(function(v, i){ cells.push({v:v, cls:'cbc'+(NUM.indexOf(i) >= 0 ? ' n mono' : '')+(kd === 'sum' ? ' cbtot' : (kd === 'gap' ? ' cbgap' : ''))}); }); });
        var day = c.hand ? TODAY : (c.range ? c.to : c.date), table = c.k === 'u' ? 'ยอดขายเครื่องแบบนักเรียน' : '';
        var title = c.range ? 'คัดลอกเครื่องเขียนหลายวัน' : c.hand ? 'นำส่งเงินเครื่องเขียน' : (c.k === 'u' ? 'คัดลอกเครื่องแบบ' : 'คัดลอกเครื่องเขียน')+' '+thD2(c.date);
        var mon = EN[Number(day.split('-')[1])-1];
        var sub = (c.range ? thD2(c.from)+' ถึง '+thD2(c.to)+', ' : '')+(c.hand ? 'ขายตั้งแต่ '+thD2(addDays(ds, 1))+' ถึง '+thD2(TODAY)+', ' : '')+(c.k === 'u' ? 'วางในตาราง '+table+' แผ่น '+sheet(day)+' ของ Cash Book' : 'วางที่ช่อง วัน เดือน ปี แถวว่างถัดไป แผ่น '+mon+' ของ Stationary.xlsx');
        var empty = rows.length === 0;
        return {open:true, title:title, sub:sub, cells:cells, gridCls:'cbt '+c.k, empty:empty, has:!empty, count: (c.k === 'u' ? rows.length : kinds.filter(function(k){ return k === 'item'; }).length)+(c.k === 'u' ? ' แถว' : ' รายการ'), total: baht(tot), totLabel: c.hand ? 'เงินที่นำส่ง' : 'รวม',
          range: !!c.range, from: c.from || '', to: c.to || '', maxD: TODAY, cross: !!(c.range && c.from.slice(0,7) !== c.to.slice(0,7)),
          onFrom: function(e){ var v = e.target.value; if (!okYMD(v)) return; var cc = Object.assign({}, self.state.cpv, {from:v}); if (cc.to < v) cc.to = v; self.setState({cpv:cc}); },
          onTo: function(e){ var v = e.target.value; if (!okYMD(v)) return; var cc = Object.assign({}, self.state.cpv, {to:v}); if (cc.from > v) cc.from = v; self.setState({cpv:cc}); },
          quick: c.range ? (function(){ var m0 = TODAY.slice(0,8)+'01', pm = addDays(m0, -1), p0 = pm.slice(0,8)+'01', w0 = addDays(TODAY, -6);
            return [['7 วันล่าสุด', w0, TODAY], ['เดือนนี้', m0, TODAY], ['เดือนที่แล้ว', p0, pm]].map(function(o){
              return {label:o[0], cls:'chip'+(c.from === o[1] && c.to === o[2] ? ' on' : ''), pick:function(){ self.setState({cpv:Object.assign({}, self.state.cpv, {from:o[1], to:o[2]})}); }}; }); })() : [],
          goLabel: c.hand ? 'คัดลอกและนำส่ง' : 'คัดลอก', goCls: 'btn'+(empty ? ' dis' : ''),
          close: function(){ self.setState({cpv:null}); },
          go: function(){ if (empty){ self.flash('ไม่มีรายการ'); return; } var txt = rows.map(function(r){ return r.join('\t'); }).join('\n'); try { navigator.clipboard.writeText(txt); } catch(e){}
            if (c.hand){ self.setState({cpv:null, drawerSince:TODAY}); self.flash('คัดลอก '+rows.length+' แถวและบันทึกนำส่ง '+baht(tot)+' แล้ว'); }
            else { self.setState({cpv:null}); self.flash('คัดลอก '+rows.length+' แถวแล้ว วางในแผ่น '+(c.k === 'u' ? sheet(day) : mon)+' ได้เลย'); } }};
      })(),
      memo: (function(){
        if (!s.memoOpen) return {open:false, rows:[], sum:[], poRows:[]};
        var fmt = function(n){ return Math.round(Number(n)||0).toLocaleString('en-US'); };
        var es = s.expShop || (s.stockShop || 'u'), shops = es === 'both' ? ['u','s'] : [es];
        var md = s.memoDate || TODAY, be = Number(md.slice(0,4))+543, yy = String(be).slice(-2), mon = md.slice(5,7), yearly = be >= 2570;
        var used = {}; Object.keys(s.batches).forEach(function(k){ var b = s.batches[k]; if (b.memo && b.memo.no) used[b.memo.no.replace(/\s+/g,' ')] = 1; });
        var raw = (s.memoNo||'').trim().replace(/\s+/g,' '), full = '', bad = !raw, chk;
        if (!raw) chk = {cls:'mchk', text:'ใช้เลขจากทะเบียนบันทึกข้อความ: กรอกแถวว่างแถวแรก ประเภท ซ - จัดซื้อ แล้วนำเลขในคอลัมน์ A มาใส่'};
        else if (!yearly){
          var m = raw.match(/^(?:สถพ\s*([ก-ฮ]{1,2})\s*(\d{2})\s*\/\s*)?(\d{4})$/);
          if (!m){ chk = {cls:'mchk bad', text:'รูปแบบไม่ตรง ควรเป็น สถพ ซ '+yy+'/'+mon+'01 หรือพิมพ์แค่ 4 หลัก (เดือน + ลำดับในเดือน)'}; bad = true; }
          else { var lt = m[1] || 'ซ', y = m[2] || yy, n = m[3]; full = 'สถพ ซ '+y+'/'+n;
            if (lt !== 'ซ'){ chk = {cls:'mchk bad', text:'บันทึกขอซื้อใช้ประเภท ซ (จัดซื้อ) ไม่ใช่ '+lt}; bad = true; }
            else if (Number(n.slice(0,2)) < 1 || Number(n.slice(0,2)) > 12 || n.slice(2) === '00'){ chk = {cls:'mchk bad', text:'สองหลักแรกคือเดือน (01–12) สองหลักหลังคือลำดับในเดือน (01 ขึ้นไป)'}; bad = true; }
            else if (used[full]){ chk = {cls:'mchk bad', text:'เลขนี้ใช้กับล็อตรับเข้าแล้ว ('+full+')'}; bad = true; }
            else if (y !== yy){ chk = {cls:'mchk warn', text:'ปีในเลขที่ ('+y+') ไม่ตรงกับวันที่บันทึก ('+yy+') ตรวจอีกครั้ง'}; }
            else if (n.slice(0,2) !== mon){ chk = {cls:'mchk warn', text:'เลขนี้เป็นของเดือน'+THMF[Number(n.slice(0,2))-1]+' แต่บันทึกลงวันที่เดือน'+THMF[Number(mon)-1]+' ตรวจอีกครั้ง'}; }
            else chk = {cls:'mchk ok', text:'จะใช้ '+full+' (ฉบับที่ '+Number(n.slice(2))+' ของเดือน'+THMF[Number(mon)-1]+')'}; }
        } else {
          var m2 = raw.match(/^(?:สถพ\s*([ก-ฮ]{1,2})\s*)?(\d{1,3})(?:\s*\/\s*(\d{4}))?$/);
          if (!m2){ chk = {cls:'mchk bad', text:'รูปแบบไม่ตรง ควรเป็น สถพ ซ 12/'+be+' หรือพิมพ์แค่ลำดับในปี'}; bad = true; }
          else { var lt2 = m2[1] || 'ซ', y2 = m2[3] || String(be), n2 = Number(m2[2]); full = 'สถพ ซ '+n2+'/'+y2;
            if (lt2 !== 'ซ'){ chk = {cls:'mchk bad', text:'บันทึกขอซื้อใช้ประเภท ซ (จัดซื้อ) ไม่ใช่ '+lt2}; bad = true; }
            else if (!n2){ chk = {cls:'mchk bad', text:'ลำดับในปีเริ่มที่ 1'}; bad = true; }
            else if (used[full]){ chk = {cls:'mchk bad', text:'เลขนี้ใช้กับล็อตรับเข้าแล้ว ('+full+')'}; bad = true; }
            else if (y2 !== String(be)){ chk = {cls:'mchk warn', text:'ปีในเลขที่ ('+y2+') ไม่ตรงกับวันที่บันทึก ('+be+') ตรวจอีกครั้ง'}; }
            else chk = {cls:'mchk ok', text:'จะใช้ '+full+' (ฉบับที่ '+n2+' ของปี '+be+')'}; }
        }
        var lc = function(pid){ return latestCost(s, pid); };
        var tot = 0, nOn = 0, noCost = 0, picked = [];
        var rows = PRODUCTS.filter(function(p){ return shops.indexOf(p.shop) >= 0 && !offS[p.id] && sugg(p.id).q > 0; }).map(function(p){
          var sg = sugg(p.id), q = s.memoQty[p.id] != null ? s.memoQty[p.id] : sg.q, on = !s.memoOff[p.id] && q > 0, c0 = lc(p.id), est = '';
          if (!c0){ PRODUCTS.forEach(function(o2){ if (c0 || o2.name !== p.name || o2.id === p.id) return; var c2 = lc(o2.id); if (c2){ c0 = c2; est = ' (ประมาณจาก #'+o2.size+')'; } }); }
          if (on){ nOn++; if (c0) tot += q*c0; else noCost++; picked.push({p:p, q:q, c:c0}); }
          return {label:itemLabel(p.id), why:sg.why, q:String(q), cost: c0 ? 'ทุน '+baht2(c0)+(est ? ' (จาก'+est.replace(' (ประมาณจาก','').replace(')','')+')' : '') : 'ทุน — (ไม่มีบันทึก)',
            tipTitle: 'ทำไมแนะนำ '+sg.q+' ชิ้น',
            tip: [sg.since ? 'ขายไปแล้ว '+sg.sold+' ชิ้น หลังของเข้ารอบล่าสุด ('+sg.since+')' : 'ขายไปแล้ว '+sg.sold+' ชิ้น (ยังไม่เคยรับของเข้า)', 'มีนักเรียนขอไว้แต่ยังไม่ได้ของ '+sg.unmet+' คน', 'เหลือในสต็อก '+sg.have+' ชิ้น'],
            tipSum: [sg.sold ? 'ถ้าขายได้เท่ารอบที่แล้ว' : '', sg.unmet ? 'ถ้าให้คนที่ขอไว้ได้ครบ' : ''].filter(Boolean).join(' และ')+' ต้องใช้ '+(sg.sold+sg.unmet)+' ชิ้น ตอนนี้เหลือ '+sg.have+' จึงควรสั่งอย่างน้อย '+sg.q+' ชิ้น',
            tipNote: est ? 'ราคาทุนใช้ของไซส์'+est.replace(' (ประมาณจาก','').replace(')','')+' เพราะไซส์นี้ยังไม่มีบันทึก' : (c0 ? '' : 'ยังไม่มีราคาทุน ใส่เองในไฟล์ Word ได้'),
            cls:'moi'+(on ? '' : ' off'), on:on,
            boxLabel: on ? 'ไม่สั่งรายการนี้' : 'สั่งรายการนี้',
            tog: function(){ var o = Object.assign({}, self.state.memoOff); if (o[p.id]) delete o[p.id]; else o[p.id] = 1; self.setState({memoOff:o}); },
            onQty: function(e){ var o = Object.assign({}, self.state.memoQty); o[p.id] = Math.max(0, Math.floor(Number(e.target.value)||0)); self.setState({memoQty:o}); },
            qMinus: function(){ var o = Object.assign({}, self.state.memoQty); o[p.id] = Math.max(0, q-1); self.setState({memoQty:o}); },
            qPlus: function(){ var o = Object.assign({}, self.state.memoQty); o[p.id] = q+1; self.setState({memoQty:o}); }}; });
        // summary by item (as in the memo body), sizes of the same price share a line (as in attachment 1)
        var G = {}, gord = [];
        picked.forEach(function(x){ var k = x.p.name; if (!G[k]){ G[k] = {name:k, unit: /ชุด/.test(k) ? 'ชุด' : (x.p.shop === 's' ? 'ชิ้น' : 'ตัว'), q:0, amt:0, lo:null, hi:null, byPrice:{}, pord:[]}; gord.push(k); }
          var g = G[k]; g.q += x.q; if (x.c){ g.amt += x.q*x.c; g.lo = g.lo === null ? x.c : Math.min(g.lo, x.c); g.hi = g.hi === null ? x.c : Math.max(g.hi, x.c); }
          var pk = String(x.c || 0); if (!g.byPrice[pk]){ g.byPrice[pk] = []; g.pord.push(pk); } g.byPrice[pk].push((x.p.size || '')+(x.p.size ? ' ' : '')+'('+x.q+')'); });
        var sum = gord.map(function(k, i){ var g = G[k];
          return {no:String(i+1), name:g.name, qty:g.q+' '+g.unit, price: g.lo === null ? '—' : (g.lo === g.hi ? fmt(g.lo) : fmt(g.lo)+' – '+fmt(g.hi)), amt: g.amt ? fmt(g.amt) : '—',
            sizes: g.pord.map(function(pk){ return (pk !== '0' ? fmt(Number(pk))+' บาท: ' : 'ไม่มีราคา: ')+g.byPrice[pk].join(', '); }).join('; ')}; });
        var subject = 'ขออนุมัติจัดซื้อ'+(es === 'u' ? 'เครื่องแบบนักเรียน' : (es === 's' ? 'เครื่องเขียน' : 'เครื่องแบบนักเรียนและเครื่องเขียน'));
        var vendor = s.memoVendor != null ? s.memoVendor : (es === 's' ? '' : 'ร้านธนากรพาณิชย์');
        var poNo = (full && !bad ? full.replace('สถพ ซ','สถพ สซ') : 'สถพ สซ '+(yearly ? '…/'+be : yy+'/…'))+'-01';
        var poName = function(p){ return p.shop === 'u' && p.size ? p.name+' ขนาด '+p.size : p.name; };
        var poRows = picked.map(function(x, i){ return {no:String(i+1), name:poName(x.p), q:String(x.q), price: x.c ? fmt(x.c) : '—', amt: x.c ? fmt(x.q*x.c) : '—'}; });
        return {open:true, no: s.memoNo, chkCls: chk.cls, chkText: chk.text, tickCls: 'mtick hide', tick: function(){}, tickLabel:'',
          date: s.memoDate, rows: rows, empty: rows.length === 0, vendor: vendor, subject: subject, sum: sum, hasSum: sum.length > 0,
          total: baht(tot), words: '('+bahtText(tot)+')', count: 'สั่ง '+nOn+' รายการ'+(noCost ? ', ยังไม่มีราคาทุน '+noCost+' รายการ (ใส่ในไฟล์ Word ได้)' : ''),
          poNo: poNo, poRows: poRows, poInfo: poRows.length+' รายการ, '+Math.max(1, Math.ceil(poRows.length/13))+' หน้า (หน้าละ 13 รายการ)', poTab: poNo.replace(/^สถพ สซ [^/]*\//,''),
          poCopy: function(){ if (!poRows.length){ self.flash('ยังไม่มีรายการที่จะสั่ง'); return; }
            var txt = picked.map(function(x){ return [poName(x.p), x.q, x.c || ''].join('\t'); }).join('\n'); try { navigator.clipboard.writeText(txt); } catch(e){}
            self.flash('คัดลอก '+poRows.length+' รายการแล้ว วางในคอลัมน์ รายการ ของแท็บ PO ใหม่ใน Purchase Order Log'); },
          file: full && !bad ? full.replace('/','-')+' '+subject+'.docx' : '(ใส่เลขที่ก่อน) '+subject+'.docx',
          // Claude drafts the memo and the PO from this, so the app hands over everything it knows as plain text
          go: function(){ if (raw && bad){ self.flash('ตรวจเลขที่บันทึกข้อความอีกครั้ง หรือเว้นว่างไว้'); return; } if (!nOn){ self.flash('ยังไม่มีรายการที่จะสั่ง'); return; }
            var L = [];
            L.push('ช่วยร่างบันทึกข้อความขอซื้อ และใบสั่งซื้อ (PO) จากข้อมูลนี้');
            L.push('เรื่อง: '+subject);
            L.push('เลขที่บันทึก: '+(full && !bad ? full : 'ยังไม่ระบุ (ใช้เลขถัดไปในทะเบียน)'));
            L.push('ลงวันที่: '+(s.memoDate ? thDate(s.memoDate) : thDate(TODAY)));
            L.push('ร้าน/ผู้ขาย: '+(vendor || 'ยังไม่ระบุ'));
            L.push('เลขที่ PO: '+poNo);
            L.push('');
            L.push('สรุปตามรายการ (สำหรับตัวบันทึก):');
            sum.forEach(function(g){ L.push(g.no+'. '+g.name+' | '+g.qty+' | ราคา '+g.price+' | รวม '+g.amt+(g.sizes ? ' | ขนาด '+g.sizes : '')); });
            L.push('');
            L.push('รายละเอียด (สำหรับ PO): ที่ | รายการ | จำนวน | ราคาต่อหน่วย | รวม | คงเหลือตอนนี้');
            picked.forEach(function(x, k){ L.push((k+1)+' | '+poName(x.p)+' | '+x.q+' | '+(x.c ? fmt(x.c) : 'ไม่มีราคา')+' | '+(x.c ? fmt(x.q*x.c) : '—')+' | '+(s.stock[x.p.id]||0)); });
            L.push('');
            L.push('รวมทั้งสิ้น '+baht(tot)+' ('+bahtText(tot)+')');
            if (noCost) L.push('หมายเหตุ: มี '+noCost+' รายการที่ยังไม่มีราคาทุนในระบบ ถามราคาก่อนร่าง');
            L.push('ราคาต่อหน่วยมาจากต้นทุนล่าสุดในระบบร้านค้า');
            var txt = L.join('\n');
            var done = function(){ self.setState({memoOpen:false, memoNo:'', memoQty:{}, memoOff:{}}); self.okFlash('คัดลอกแล้ว', '', '', null, 'วางในแชตกับ Claude เพื่อร่างบันทึกข้อความและ PO', ''); };
            try { navigator.clipboard.writeText(txt).then(done, function(){ self.flash('คัดลอกไม่สำเร็จ ลองอีกครั้ง'); }); } catch(e){ self.flash('คัดลอกไม่สำเร็จ ลองอีกครั้ง'); } }};
      })(),
      openMemo: function(){ if (self.state.role !== 'owner'){ self.flash('เฉพาะเจ้าของระบบ'); return; } self.setState({memoOpen:true}); },
      closeMemo: function(){ self.setState({memoOpen:false}); },
      onMemoNo: function(e){ self.setState({memoNo:e.target.value}); },
      onMemoDate: function(e){ if (okYMD(e.target.value)) self.setState({memoDate:e.target.value}); },
      onMemoVendor: function(e){ self.setState({memoVendor:e.target.value}); },
      sp: (function(){ var c = s.stuPop; if (!c || !s.names[c]) return {open:false, buys:[], waits:[]};
        var sb = s.sales.filter(function(x){ return x.code === c && !x.voided; }).sort(function(a,b){ return (b.date+b.time).localeCompare(a.date+a.time); });
        var act = !!(latest && latest.classes[c]);
        var wl = byShop([].concat(readyList, heldList, waitingList).filter(function(d){ return d.code === c; }));
        return {open:true, name:s.names[c], subA:'รหัส '+c, subB:(self.classFor(c,'9999-12-31') || 'ไม่ทราบชั้น'), status: act ? 'อยู่ในรายชื่อ' : 'ไม่อยู่ในรายชื่อ', statusCls: act ? 'tag ok' : 'tag off',
          spent: baht(sb.reduce(function(a,x){ return a+saleTotal(x); },0)), cA: sb.length+' ครั้ง', cB: sb.reduce(function(a,x){ return a+x.items.reduce(function(b,i){ return b+i.qty; },0); },0)+' ชิ้น',
          waits: wl.map(function(d){ return {item:itemLabel(d.pid), st: dmdOpen(d) ? 'รอของ' : (d.notified ? 'แจ้งนักเรียนแล้ว' : 'ของมาแล้ว'), stCls: dmdOpen(d) ? 'dtag amber' : 'dtag ok'}; }), hasWaits: wl.length > 0,
          buys: sb.slice(0,5).map(function(x){ return {items:itemsText(x), date:thD2(x.date), total:baht(saleTotal(x))}; }), hasBuys: sb.length > 0, noBuys: sb.length === 0, more: sb.length > 5 ? 'และอีก '+(sb.length-5)+' ครั้ง' : '',
          full: function(){ self.setState({stuPop:null, waitOpen:false, wxOpen:false, askHist:null}); self.go('student',{studentId:c}); }};
      })(),
      closeSp: function(){ self.setState({stuPop:null}); },
      openWx: function(){ if (self.state.role !== 'owner'){ self.flash('เฉพาะเจ้าของระบบ'); return; } self.setState({wxOpen:true, wxScope:'all', wxSort:'item', wxFmt:'text'}); },
      closeWx: function(){ self.setState({wxOpen:false}); },
      doWx: function(){ var st = self.state, f = st.wxFmt || 'text'; if (f !== 'text'){ self.makeFiles([{fmt:f, sel:'[aria-label="ส่งออกรายชื่อนักเรียนรอของ"] .paper', name:'นักเรียนรอของ '+thD2(TODAY).replace(/\//g,'-')}], function(){ self.setState({wxOpen:false}); }); return; } var t = self.renderVals().wx.text || ''; try { navigator.clipboard.writeText(t).then(function(){ self.setState({wxOpen:false}); self.flash('คัดลอกแล้ว วางในไลน์ได้เลย'); }, function(){ self.flash('คัดลอกไม่สำเร็จ ลองอีกครั้ง'); }); } catch(e){ self.flash('คัดลอกไม่สำเร็จ ลองอีกครั้ง'); } },
      resv: (function(){ var id = s.resvAsk; if (!id || !PMAP[id]) return {open:false, who:[]};
        return {open:true, title:itemLabel(id)+' จองไว้ให้นักเรียน', who:(RESV[id]||[]).map(function(d){ var w = whoOf(d); return {who:w.who, cls:w.cls, until:'ขอเมื่อ '+thShort(d.date)}; }),
          sub:'มีของ '+(s.stock[id]||0)+' ชิ้น จองไว้ '+(RESV[id]||[]).length+' ชิ้น ถ้าขายให้คนนี้ คนที่จองอาจไม่ได้ของ'}; })(),
      exp: (function(){
        var es = s.expShop || (s.stockShop || 'u'), fmt = s.expVer === 'own' ? 'pdf' : (s.expFmt || 'pdf'), ext = fmt === 'pdf' ? '.pdf' : '.jpg', d2 = thD2(TODAY);
        var shopsOut = es === 'both' ? ['u','s'] : [es];
        var files = shopsOut.map(function(k){ return 'สต็อก'+(k==='u' ? 'เครื่องแบบ' : 'เครื่องเขียน')+(s.expVer === 'own' ? ' สำหรับสั่งซื้อ' : '')+' '+d2+ext; });
        var seg = function(list, cur, key){ return list.map(function(o){ return {label:o[1], cls:'segb'+(cur===o[0] ? ' on' : ''), pick:function(){ var u = {}; u[key] = o[0]; self.setState(u); }}; }); };
        var pshop = shopsOut[0], prods = PRODUCTS.filter(function(p){ return p.shop === pshop; });
        var stc = function(n, id){ return 'ecell'+(n <= 0 ? ' z' : (isLow(id) ? ' l' : ' g')); };
        var lastCost = function(pid){ return latestCost(s, pid); };
        var own = s.expVer === 'own', showC = own, showP = true, showD = own, tot = 0, valP = 0, valC = 0, dTot = 0;
        var mkRow = function(p){ var n = s.stock[p.id]||0, c0 = lastCost(p.id), pr = s.prices[p.id]||0, dn = (DMD[p.id] && DMD[p.id].n) || 0, tn = TERMP[p.id] || 0; tot += n; valP += n*pr; valC += n*(c0||0); dTot += dn;
          return {label: pshop === 'u' ? p.size : p.name, n:n, cls:stc(n, p.id), dmd: dn ? String(dn) : '—', dmdCls: dn ? 'ecell d' : '', term: tn ? String(tn) : '—', cost: c0 ? baht2(c0) : '—', price: pr ? baht(pr) : '—'}; };
        var groups = [], gm = {};
        if (pshop === 'u'){
          prods.forEach(function(p){ if (!gm[p.name]){ gm[p.name] = {name:p.name, rows:[], total:0}; groups.push(gm[p.name]); } var r = mkRow(p); gm[p.name].rows.push(r); gm[p.name].total += r.n; });
          groups.forEach(function(g){ g.totalText = 'รวม '+g.total+' ชิ้น'; });
        }
        var rows = pshop === 's' ? prods.map(mkRow) : [];
        var cols = 'excols '+(own ? 'n5' : 'n2');
        return {open: !!s.expOpen, fmtTabs: tileOf(segIco(seg([['pdf','PDF'],['jpg','JPG']], fmt, 'expFmt'), ['pdf','jpg'])).map(function(k, i){ if (s.expVer === 'own' && i === 1){ k.cls += ' dis'; k.pick = function(){ self.flash('ฉบับสั่งซื้อส่งออกเป็น PDF เท่านั้น'); }; } return k; }),
          shopTabs: segIco(seg([['both','ทั้งหมด'],['u','เครื่องแบบ'],['s','เครื่องเขียน']], es, 'expShop'), ['','u','s']),
          showFmt: true, isOwn: s.expVer === 'own', memoCls: 'btn ghost'+(s.expVer === 'own' ? '' : ' dis'), memoGo: function(){ if (self.state.expVer !== 'own'){ self.flash('เลือก ใช้สำหรับ: สั่งซื้อ ก่อน'); return; } self.setState({memoOpen:true}); }, verTabs: segIco(seg([['school','ส่งโรงเรียน'],['own','สั่งซื้อ']], own ? 'own' : 'school', 'expVer'), ['school','cart']), showDmd: showD, listCls: 'exlist'+(own ? ' exwide' : ''),
          verNote: own ? 'เพิ่มคอลัมน์รอของ ขอทั้งเทอม และราคาทุน ใช้ประกอบการสั่งซื้อ ไม่ควรส่งต่อ (PDF เท่านั้น)' : 'คงเหลือและราคาขายเท่านั้น ไม่มีราคาทุนและชื่อนักเรียน', rowCls: 'exrow '+cols, headCls: 'exrow exth '+cols,
          files: files.map(function(f){ return {name:f}; }), fileNote: es === 'both' ? 'ได้ 2 ไฟล์ แยกเครื่องแบบกับเครื่องเขียน (ตัวอย่างด้านบนแสดงไฟล์เครื่องแบบ)' : (fmt === 'jpg' ? 'ถ้ายาวเกินหนึ่งหน้า จะแบ่งเป็นหลายรูปตามหน้า' : ''),
          previewTitle: 'รายงานสต็อก'+(pshop==='u' ? 'เครื่องแบบนักเรียน' : 'เครื่องเขียน')+(own ? ' (สำหรับสั่งซื้อ)' : ''), previewDate: 'ณ วันที่ '+thDate(TODAY)+' เวลา '+nowHM()+' น.',
          previewNote: es === 'both' ? 'ตัวอย่างไฟล์แรก (เครื่องแบบ)' : '', isU: pshop === 'u', isS: pshop === 's', showPrice: showP, showCost: showC, firstCol: pshop === 'u' ? 'ไซส์' : 'รายการ',
          groups: groups, rows: rows, total: 'รวม '+tot+' ชิ้น', value: [showD ? 'รอของ '+dTot : '', showC ? 'มูลค่าตามทุน '+baht(valC) : '', 'มูลค่าตามราคาขาย '+baht(valP)].filter(Boolean).join(', '),
          legend: own ? 'รอของ = ขอหลังของเข้าครั้งล่าสุด; ขอทั้งเทอม = นับตั้งแต่เปิดเทอม '+thD2(termStart)+' รวมคนที่แค่ถาม; ราคาทุนจาก PO ล่าสุด' : '',
          by: 'พิมพ์โดย '+DATA.myName};
      })(),
      openExp: function(){ if (self.state.role !== 'owner'){ self.flash('เฉพาะเจ้าของระบบ'); return; } self.setState({expOpen:true, expShop:null, expVer:'school'}); },
      closeExp: function(){ self.setState({expOpen:false}); },
      doExp: function(){ var st = self.state, es = st.expShop || (st.stockShop||'u'), fmt = (st.expVer === 'own' || (st.expFmt||'pdf') === 'pdf') ? 'pdf' : 'jpg';
        var jobs = (es === 'both' ? ['u','s'] : [es]).map(function(k){ return {fmt:fmt, sel:'[aria-label="ส่งออกสต็อก"] .paper', name:'สต็อก'+(k==='u' ? 'เครื่องแบบ' : 'เครื่องเขียน')+(st.expVer === 'own' ? ' สำหรับสั่งซื้อ' : '')+' '+thD2(TODAY).replace(/\//g,'-'), before: es === 'both' ? function(){ self.setState({expShop:k}); } : null}; });
        self.makeFiles(jobs, function(){ self.setState({expOpen:false, expShop:es}); }); },
      resvNo: function(){ self.setState({resvAsk:null}); },
      resvYes: function(){ var id = self.state.resvAsk, ok = Object.assign({}, self.state.resvOk); ok[id] = true; self.setState({resvAsk:null, resvOk:ok}); setCart(id, 1); },
      closeWant: function(){ self.setState({wantPop:null, wantFor:null}); },
      onWantCode: function(e){ self.setState({wantCode:e.target.value}); },
      onWantName: function(e){ self.setState({wantName:e.target.value}); },
      onWaitShop: function(e){ self.setState({waitShop:e.target.value}); },
      onWaitQ: function(e){ self.setState({waitQ:e.target.value}); },
      openWait: function(){ self.setState({waitOpen:true}); },
      mgPickOn: !!(s.mgPick && PMAP[s.mgPick] && s.page === 'stock'), mgPickText: s.mgPick && PMAP[s.mgPick] ? itemLabel(s.mgPick) : '', mgPickCancel: function(){ self.setState({mgPick:null}); },
      closeWait: function(){ self.setState({waitOpen:false}); },
      copyReady: function(){ self.setState({wxOpen:true, wxScope:'ready', wxSort:'cls', wxFmt:'text'}); },
      doneAll: function(){ if (self.state.role !== 'owner'){ self.flash('เฉพาะเจ้าของระบบ'); return; } var ids = {}; readyList.forEach(function(d){ ids[d.id] = 1; }); self.setState({demand: self.state.demand.map(function(x){ return ids[x.id] ? Object.assign({}, x, {notified:TODAY}) : x; })}); self.flash('แจ้งนักเรียนครบแล้ว (จองของไว้จนกว่าจะมารับของ)'); },
      quickAsk: function(){ var st = self.state, pid = st.wantPop; self.setState({demand: addDemand(st.demand, {date:TODAY, time:nowHM(), pid:pid, got:null, code:'', name:''}), wantPop:null, wantCode:'', wantName:''}); self.flash('จดไว้: มีคนถามหา '+itemLabel(pid)); },
      recordWant: function(){ var st = self.state, pid = st.wantPop;
        self.setState({demand: addDemand(st.demand, {date:TODAY, time:nowHM(), pid:pid, got:null, code:(st.wantCode||'').trim(), name:(st.wantName||'').trim()}), wantPop:null, wantCode:'', wantName:''});
        self.flash('จดไว้แล้ว: ลูกค้าต้องการ '+itemLabel(pid)+' (ไม่ได้ซื้อ)'); },
      onHQ: function(e){ self.setState({hQ:e.target.value}); },
      onHShop: function(e){ self.setState({hShop:e.target.value}); },
      toggleHFilter: function(){ self.setState({hFilterOpen:!self.state.hFilterOpen}); },
      closeHFilter: function(){ self.setState({hFilterOpen:false}); },
      clearHFilters: function(){ self.setState({hPay:'all', hStuSel:[], hSellerSel:[], hRange:'all'}); },
      onHFrom: function(e){ if (okYMD(e.target.value)) self.setState({hFrom:e.target.value}); },
      onHTo: function(e){ if (okYMD(e.target.value)) self.setState({hTo:e.target.value}); },
      closeSale: function(){ self.setState({saleId:null, saleEdit:null, saleVoidAsk:false}); },
      saleStartEdit: function(){ var st = self.state; if (st.role !== 'owner'){ self.flash('เฉพาะเจ้าของระบบ'); return; }
        var x = st.sales.filter(function(y){ return y.id === st.saleId; })[0];
        self.setState({saleVoidAsk:false, saleEdit:{items: x.items.map(function(i){ return Object.assign({}, i); }), code: x.code, pay: x.transfer > 0 ? 'transfer' : 'cash', slip: x.transferTime || '', time: x.time || ''}}); },
      saleEditCancel: function(){ self.setState({saleEdit:null}); },
      saleAddOpen: function(){ self.setState({saleEdit: Object.assign({}, self.state.saleEdit, {adding:true, addName:'', swapIx:null})}); },
      saleAddClose: function(){ self.setState({saleEdit: Object.assign({}, self.state.saleEdit, {adding:false, addName:'', swapIx:null})}); },
      onSaleTime: function(e){ self.setState({saleEdit: Object.assign({}, self.state.saleEdit, {time:e.target.value})}); },
      onSaleCode: function(e){ self.setState({saleEdit: Object.assign({}, self.state.saleEdit, {code:e.target.value})}); },
      onSaleSlip: function(e){ self.setState({saleEdit: Object.assign({}, self.state.saleEdit, {slip:e.target.value})}); },
      onSaleSlipFile: function(e){ var f = e && e.target && e.target.files && e.target.files[0], ed = self.state.saleEdit || {}, sx2 = self.state.sales.filter(function(x){ return x.id === self.state.saleId; })[0];
        var tm = (sx2 && sx2.time) || nowHM(), amt = (ed.items || []).reduce(function(a,i){ return a + i.qty*i.price; }, 0);
        self.setState({saleEdit: Object.assign({}, ed, {slipImg:{name: f ? f.name : 'slip.jpg', time: tm, amt: amt}, slip: tm})}); if (e && e.target) e.target.value = ''; },
      saleEditSave: function(){
        var st = self.state; if (st.role !== 'owner'){ self.flash('เฉพาะเจ้าของระบบ'); return; }
        var ed = st.saleEdit, sk = Object.assign({}, st.stock), at = thDate(TODAY)+' '+nowHM();
        var items = ed.items.filter(function(i){ return i.qty > 0; });
        if (!items.length){ self.flash('ไม่มีสินค้าเหลือ ใช้ "ยกเลิกการขาย" แทน'); return; }
        var sales = st.sales.map(function(x){
          if (x.id !== st.saleId) return x;
          x.items.forEach(function(i){ sk[i.pid] = (sk[i.pid]||0) + i.qty; });
          items.forEach(function(i){ sk[i.pid] = (sk[i.pid]||0) - i.qty; });
          var tot = items.reduce(function(a,i){ return a+i.qty*i.price; },0), was = saleTotal(x), tm = /^\d{1,2}:\d{2}$/.test(ed.time||'') ? ed.time : x.time;
          var what = 'แก้ไขรายการ: ยอด '+baht(was)+' → '+baht(tot)+(tm !== x.time ? ', เวลา '+x.time+' → '+tm : '');
          return Object.assign({}, x, {items: items, time: tm, code: (ed.code||'').trim(), transfer: ed.pay === 'transfer' ? tot : 0, transferTime: ed.pay === 'transfer' ? ed.slip : '',
            log: (x.log||[]).concat([{at:at, by:DATA.myName, text:what}])});
        });
        self.setState({sales:sales, stock:sk, saleEdit:null}); self.flash('บันทึกการแก้ไขแล้ว และปรับสต็อกตามส่วนต่าง'); },
      saleAskVoid: function(){ if (self.state.role !== 'owner'){ self.flash('เฉพาะเจ้าของระบบ'); return; } self.setState({saleVoidAsk:true}); },
      saleCancelVoid: function(){ self.setState({saleVoidAsk:false}); },
      saleConfirmVoid: function(){
        var st = self.state; if (st.role !== 'owner'){ self.flash('เฉพาะเจ้าของระบบ'); return; }
        var sk = Object.assign({}, st.stock), at = thDate(TODAY)+' '+nowHM(), q = 0;
        var sales = st.sales.map(function(x){
          if (x.id !== st.saleId) return x;
          x.items.forEach(function(i){ sk[i.pid] = (sk[i.pid]||0) + i.qty; q += i.qty; });
          return Object.assign({}, x, {voided:{at:at, by:DATA.myName}, log:(x.log||[]).concat([{at:at, by:DATA.myName, text:'ยกเลิกการขาย: คืนสต็อก '+q+' ชิ้น'}])});
        });
        self.setState({sales:sales, stock:sk, saleVoidAsk:false}); self.flash('ยกเลิกการขายแล้ว (คืนสต็อก '+q+' ชิ้น)'); },
      exportFake: function(){ if (self.state.role !== 'owner'){ self.flash('เฉพาะเจ้าของระบบ'); return; }
        var bk = self.salesBook(hExport), bills = bk.bills, rows = bk.rows;
        if (!bills.length){ self.flash('ไม่มีรายการตามตัวกรองนี้'); return; }
        self.makeFiles([{fmt:'xlsx', name:'ประวัติการขาย '+thD2(TODAY).replace(/\//g,'-'), sheets:[{name:'รายการขาย', rows:bills, widths:[11,6,11,12,24,7,40,10,9,9,12,14]}, {name:'แยกสินค้า', rows:rows, widths:[11,6,11,12,24,7,24,6,7,7,10,12,8]}]}]); },
      bd: bd, stockView: stockView, shelf: shelf, gridOn: (s.stockView||'shelf') === 'grid', cs: cs, tl: {on: tlOn, off: !tlOn, head: tlHead, cnt: tlCnt, months: tlMonths, range: thD2(TL0)+' ถึง '+thD2(TODAY), none: !tlHead.length,
        hiCls:'btn ghost sm tlhib'+(tlOnlyHi ? ' on' : ''), hiLabel: 'เฉพาะที่ไฮไลต์'+(tlHiN ? ' ('+tlHiN+')' : ''), hiPressed: tlOnlyHi ? 'true' : 'false',
        hiTgl: function(){ if (!tlHiN && !tlOnlyHi){ self.flash('แตะดาวหน้าไซส์เพื่อไฮไลต์ก่อน'); return; } self.setState({tlOnlyHi: !tlOnlyHi}); },
        foldLabel: tlAnyFold ? 'กางทั้งหมด' : 'พับทั้งหมด', foldAll: function(){ var f = Object.assign({}, self.state.tlFold||{}), pre = (shopU ? 'u' : 's')+':';
          Object.keys(f).forEach(function(k){ if (k.indexOf(pre) === 0) delete f[k]; }); if (!tlAnyFold) tlAllKeys.forEach(function(k){ f[k] = 1; }); self.setState({tlFold:f}); tlSave(f, self.state.tlHi||{}); },
        empty: (tlOnlyHi || tlToks.length) && !stockCols.length, emptyTxt: tlToks.length ? 'ไม่พบ “'+(s.tlQ||'').trim()+'” ในร้านนี้' : 'ยังไม่มีไซส์ที่ไฮไลต์ในร้านนี้',
        q: s.tlQ||'', hasQ: !!tlQ, onQ: function(e){ self.setState({tlQ:e.target.value, tlJump:false}); }, clearQ: function(){ self.setState({tlQ:'', tlQOpen:false}); },
        qOpen: !!s.tlQOpen || !!tlQ, qClosed: !(s.tlQOpen || tlQ), openQ: function(){ self.setState({tlQOpen:true, tlJump:false}); },
        barCls: 'stkview pinbar'+((s.tlQOpen || tlQ) ? ' qon' : ''), qHint: tlQ ? (function(){ var n = 0; stockCols.forEach(function(c){ c.groups.forEach(function(g){ n += (g.tl||[]).length; }); }); return n+' ไซส์'; })() : '',
        jumpOpen: !!s.tlJump, jumpTgl: function(){ self.setState({tlJump: !self.state.tlJump}); }, jumpClose: function(){ self.setState({tlJump:false}); },
        jumps: (function(){ var out = [], last = ''; tlJumpList.forEach(function(j){ out.push({isHead: j.col !== last, head: j.col, name: j.name, n: j.n+(shopU ? ' ไซส์' : ''), go: function(){ self.setState({tlJump:false}); setTimeout(function(){ var el = document.getElementById(j.id); if (!el) return; var off = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--tl3')) || 260; window.scrollTo({top: el.getBoundingClientRect().top + window.scrollY - off + 42, behavior:'smooth'}); }, 0); }}); last = j.col; }); return out; })()}, stockShopChips: stockShopChips, stockChips: stockChips, stockRows: stockRows, stockEmpty: stockCols.length === 0 && (s.stockView||'shelf') !== 'shelf',
      restockQty: s.restockQty, restockMemo: s.restockMemo, receipts: receipts,
      onRQty: function(e){ self.setState({restockQty:e.target.value}); },
      onRMemo: function(e){ self.setState({restockMemo:e.target.value}); },
      saveRestock: function(){if (self.state.role !== 'owner'){ self.flash('เฉพาะเจ้าของระบบ'); return; } 
        var st = self.state, id = st.restockOpen, qn = parseInt(st.restockQty,10);
        if (!id || !qn || qn < 1){ self.flash('กรอกจำนวนรับเข้า'); return; }
        var stock = Object.assign({}, st.stock); stock[id] += qn;
        self.setState({stock:stock, receipts:[{date:TODAY, label:itemLabel(id), qty:qn, memo:(st.restockMemo||'').trim()}].concat(st.receipts), restockOpen:null, restockQty:'', restockMemo:''});
        self.flash('รับเข้า '+itemLabel(id)+' +'+qn+' แล้ว');
      },
      hasUnmatched: unmatchedList.length > 0 && Object.keys(s.names||{}).length > 0, unmatchedCount: unmatchedList.length, unmatchedList: umShown, umMore: umAll > 24, umMoreLabel: s.umAll ? 'ย่อ' : 'ดูทั้งหมด '+umAll+' รหัส', umTgl: function(){ self.setState({umAll: !self.state.umAll}); },
      studentQ: s.studentQ, onStudentQ: function(e){ self.setState({studentQ:e.target.value}); },
      classChips: classChips, stuF: stuF, studentRows: studentRows, studentsEmpty: studentRows.length === 0, stuNoRoster: studentRows.length === 0 && !Object.keys(s.names||{}).length, stuNoMatch: studentRows.length === 0 && Object.keys(s.names||{}).length > 0,
      stuClear: function(){ self.setState({studentQ:'', classSel:[], stuStSel:[], stuStatus:'all'}); },
      goImport: function(){ self.go('import'); }, goStudents: function(){ self.go('students'); },
      stu: stu,
      rosterRows: rosterRows, importSteps: importSteps, importNow: String((s.importStep||0)+1), importFill: 'width: '+[0,50,100][s.importStep||0]+'%', imp: imp, termInput: s.termInput, effDate: s.effDate,
      onTerm: function(e){ self.setState({termInput:e.target.value}); },
      onEff: function(e){ if (okYMD(e.target.value)) self.setState({effDate:e.target.value}); },
      chooseFile: function(){
        var rd = typeof window !== 'undefined' && window.__shopRead;
        if (!rd){ self.setState({fileChosen:true}); return; }
        rd('roster', {used: self.state.rosters.filter(function(r){ return r.file; }).map(function(r){ return {file:r.file, no:r.term, date:r.eff}; })}).then(function(f){ if (f) self.setState({fileChosen:true, rosterFile:f}); }, function(err){ self.flash(err && err.message ? err.message : 'อ่านไฟล์ไม่สำเร็จ'); });
      },
      toPreview: function(){ if (!self.state.fileChosen){ self.flash('เลือกไฟล์ก่อน'); return; } if (!self.state.effDate){ self.flash('เลือกวันที่เริ่มใช้'); return; } if (!self.state.rosterFile && self.state.rosters.length > 1){ self.flash('ต้นแบบนี้นำเข้าได้ครั้งเดียว กดรีเซ็ตก่อน'); return; } self.setState({importStep:1}); },
      backToForm: function(){ self.setState({importStep:0}); },
      confirmImport: function(){
        var st = self.state;
        var NF = st.rosterFile || NEW_FILE;
        var r2 = {id: st.rosterFile ? 'r'+Date.now() : 'r2', term:st.termInput||'ไม่ระบุ', eff:st.effDate, classes:Object.assign({}, NF.classes)}; if (st.rosterFile) r2.file = NF.fileName;
        self.setState({rosterFile:null, rosters: st.rosters.concat([r2]), names: Object.assign({}, st.names, NF.names), importStep:2, doneTerm:r2.term, doneEff:thDate(r2.eff)});
        self.flash('นำเข้ารายชื่อแล้ว');
      },
      resetImport: function(){ if (typeof window !== 'undefined' && window.__shopRead){ self.setState({importStep:0, fileChosen:false, rosterFile:null}); return; } self.setState({rosters:DATA.rosters.slice(), names:Object.assign({}, BASE_NAMES), importStep:0, fileChosen:false}); },
      staffRows: staffRows, newStaff: s.newStaff,
      onNewStaff: function(e){ self.setState({newStaff:e.target.value}); },
      addStaff: function(){ var v = (self.state.newStaff||'').trim(); if (!v){ self.flash('กรอกอีเมลก่อน'); return; } self.setState({staff:self.state.staff.concat([{name:'ครูผู้ช่วยใหม่', email:v}]), newStaff:''}); self.flash('เพิ่ม '+v+' แล้ว'); },
      transferEmail: s.transferEmail, xfer: xfer,
      onXEmail: function(e){ self.setState({transferEmail:e.target.value}); },
      xferNext: function(){ if (!(self.state.transferEmail||'').trim()){ self.flash('กรอกอีเมลก่อน'); return; } self.setState({transferStep:1}); },
      xferBack: function(){ self.setState({transferStep:0}); },
      xferConfirm: function(){ self.setState({transferStep:2}); },
      xferReset: function(){ self.setState({transferStep:0, transferEmail:''}); },
      toast: s.toast, hasToast: !!s.toast
    };
  }
}
