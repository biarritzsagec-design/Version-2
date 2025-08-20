// ===== Sagec Plan Élec — V3 UX+ (Fix) =====
const canvas = document.getElementById('planCanvas');
const ctx = canvas.getContext('2d');

// UI refs
const fileInput = document.getElementById('fileInput');
const numeroLogement = document.getElementById('numeroLogement');
const nomResidence = document.getElementById('nomResidence');
const pdfControls = document.getElementById('pdfControls');
const prevPageBtn = document.getElementById('prevPage');
const nextPageBtn = document.getElementById('nextPage');
const pageInfo = document.getElementById('pageInfo');
const starter = document.getElementById('starter');

// Rightbar tools
const toolMask = document.getElementById('toolMask');
const toolAdd = document.getElementById('toolAdd');
const toolCircuit = document.getElementById('toolCircuit');
const toolPan = document.getElementById('toolPan');
const toolUndo = document.getElementById('toolUndo');
const toolDownload = document.getElementById('toolDownload');

// Palette (drawer)
const palette = document.getElementById('palette');
const closePalette = document.getElementById('closePalette');
const heightPicker = document.getElementById('heightPicker');
const heightCmInput = document.getElementById('heightCm');
const confirmHeight = document.getElementById('confirmHeight');
const maskControls = document.getElementById('maskControls');
const maskSizeInput = document.getElementById('maskSize');

// Elements list buttons
function eltButtons(){ return Array.from(document.querySelectorAll('.elt')); }

// Symbols + default heights + icon glyphs
const SYMBOLS = {
  'prise_standard':      { glyph: '⭘',  defaultHeight: 30,  name: 'Prise 16A' },
  'prise_etanche':       { glyph: '💧🔌', defaultHeight: 30,  name: 'Prise étanche' },
  'prise_rj45':          { glyph: '⌗',  defaultHeight: 110, name: 'Prise RJ45' },
  'prise_tv':            { glyph: '⌁',  defaultHeight: 110, name: 'Prise TV' },
  'prise_micro_onde':    { glyph: '🍲', defaultHeight: 110, name: 'Prise Micro-ondes' },
  'prise_four':          { glyph: '🔥', defaultHeight: 30,  name: 'Prise Four' },
  'prise_frigo':         { glyph: '🧊', defaultHeight: 110, name: 'Prise Frigo' },
  'prise_mal':           { glyph: '🧺', defaultHeight: 110, name: 'Prise MAL' },
  'prise_lave_vaisselle':{ glyph: '🍽️', defaultHeight: 110, name: 'Prise LV' },
  'seche_linge':         { glyph: '🌀', defaultHeight: 110, name: 'Sèche‑linge' },
  'seche_serviette':     { glyph: '♨️', defaultHeight: 120, name: 'Sèche‑serviette' },
  'robinet_puisage':     { glyph: '🚰', defaultHeight: 50,  name: 'Robinet de puisage' },
  'interrupteur':        { glyph: '⎋',  defaultHeight: 110, name: 'Interrupteur' },
  'lampe':               { glyph: '☼',  defaultHeight: null, name: 'Point lumineux' },
};

// ===== State =====
let baseImage = null; // plan rendu (image ou PDF)
let baseW = 1600, baseH = 900;
let pdfDoc = null, currentPage = 1, totalPages = 0;

let items = [];    // {id,x,y,type,status,heightCm}
let circuits = []; // {color, points:[{x,y}]}
let masks = [];    // {x,y,size}
let currentCircuit = null;

let mode = 'pan';
let zoom = 1, offsetX = 0, offsetY = 0;
let isMouseDown = false, isPanning = false, isMasking = false;
let panStart = {x:0,y:0};
let rafId = null;

// Undo/Redo
let undoStack = [], redoStack = [];
function snapshot(){
  undoStack.push(JSON.parse(JSON.stringify({items, circuits, masks, zoom, offsetX, offsetY, currentPage})));
  if (undoStack.length>150) undoStack.shift();
  redoStack = [];
}
function undo(){ if(!undoStack.length) return;
  redoStack.push(JSON.parse(JSON.stringify({items, circuits, masks, zoom, offsetX, offsetY, currentPage})));
  const prev = undoStack.pop(); ({items, circuits, masks, zoom, offsetX, offsetY, currentPage} = prev);
  if (pdfDoc) renderPDFPage(currentPage, false).then(requestDraw); else requestDraw();
}

// ===== Rendering =====
function resizeCanvas(){
  const rect = document.getElementById('canvasWrap').getBoundingClientRect();
  canvas.width = Math.max(800, Math.floor(rect.width));
  canvas.height = Math.max(600, Math.floor(rect.height));
  requestDraw();
}
window.addEventListener('resize', throttle(resizeCanvas, 60));

function requestDraw(){
  if (rafId) cancelAnimationFrame(rafId);
  rafId = requestAnimationFrame(draw);
}

function draw(){
  ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.save(); ctx.translate(offsetX, offsetY); ctx.scale(zoom, zoom);

  // Plan
  if (baseImage) { 
    ctx.drawImage(baseImage, 0,0, baseW, baseH);
    if (starter) starter.style.display = 'none';
  } else { 
    ctx.fillStyle='#fff'; ctx.fillRect(0,0,baseW,baseH); drawGrid(40);
    if (starter) starter.style.display = 'flex';
  }

  // Masques
  for (const m of masks){
    ctx.fillStyle = '#fff';
    const s = (m.size||60);
    ctx.fillRect(m.x - s/2, m.y - s/2, s, s);
  }

  // Circuits
  for (const c of circuits){
    ctx.strokeStyle = c.color || '#0a7cff'; ctx.lineWidth = 2;
    const pts = c.points; if (!pts?.length) continue;
    ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
    for(let i=1;i<pts.length;i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();
  }

  // Items
  ctx.textAlign='center';
  for (const it of items){
    const spec = SYMBOLS[it.type] || {glyph:'?', name: it.type};
    const color = it.status==='remove' ? '#ef4444' : '#22c55e';
    ctx.fillStyle=color; ctx.beginPath(); ctx.arc(it.x,it.y,12,0,Math.PI*2); ctx.fill();
    ctx.fillStyle='#0f172a'; ctx.font='13px system-ui, Arial';
    ctx.fillText(spec.glyph, it.x, it.y+4);
    ctx.fillStyle='#0f172a'; ctx.font='12px system-ui, Arial';
    ctx.fillText(spec.name||it.type, it.x, it.y+20);
    if (it.type!=='lampe' && it.heightCm!=null){
      ctx.fillStyle='#64748b'; ctx.font='11px system-ui, Arial';
      ctx.fillText(`${it.heightCm} cm`, it.x, it.y+34);
    }
  }
  ctx.textAlign='start';

  ctx.restore();
  if (pdfDoc) pageInfo.textContent = `${currentPage} / ${totalPages}`;
  rafId = null;
}

function drawGrid(step=40){
  ctx.strokeStyle='#eef2f7'; ctx.lineWidth=1;
  for(let x=0;x<baseW;x+=step){ ctx.beginPath(); ctx.moveTo(x,0); ctx.lineTo(x,baseH); ctx.stroke(); }
  for(let y=0;y<baseH;y+=step){ ctx.beginPath(); ctx.moveTo(0,y); ctx.lineTo(baseW,y); ctx.stroke(); }
}

// ===== PDF/Image handling =====
fileInput.addEventListener('change', async (e)=>{
  const file = e.target.files?.[0];
  if(!file) return;
  snapshot();

  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  if (isPdf) {
    if (!window.pdfjsLib){
      alert("PDF non disponible : ajoutez les fichiers PDF.js dans /libs/pdfjs/ ou convertissez votre plan en image.");
      return;
    }
    try {
      const buf = await file.arrayBuffer();
      try {
        pdfDoc = await pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise;
      } catch (err) {
        console.warn('Échec worker, fallback sans worker:', err);
        pdfjsLib.disableWorker = true;
        pdfDoc = await pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise;
      }
      totalPages = pdfDoc.numPages; currentPage = 1;
      pdfControls.style.display = 'inline-flex';
      await renderPDFPage(currentPage, true);
    } catch (err) {
      alert("PDF non lisible. Essayez d'exporter en PNG/JPG.\\nDétail: " + err.message);
      console.error(err);
    }
  } else {
    pdfDoc = null; pdfControls.style.display = 'none';
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = ()=>{
      baseImage = img;
      baseW = img.naturalWidth; baseH = img.naturalHeight;
      fitToScreen(); requestDraw();
    };
    img.src = url;
  }
});

async function renderPDFPage(pageNum, resetView=true){
  const page = await pdfDoc.getPage(pageNum);
  const viewport = page.getViewport({ scale: 3.0 }); // haute qualité
  baseW = viewport.width; baseH = viewport.height;
  const off = document.createElement('canvas');
  off.width = baseW; off.height = baseH;
  await page.render({ canvasContext: off.getContext('2d'), viewport }).promise;
  const img = new Image();
  return new Promise((resolve)=>{
    img.onload = ()=>{
      baseImage = img;
      if (resetView) fitToScreen();
      requestDraw(); resolve();
    };
    img.src = off.toDataURL('image/png');
  });
}
prevPageBtn?.addEventListener('click', async ()=>{
  if(!pdfDoc || currentPage<=1) return;
  snapshot(); currentPage--; await renderPDFPage(currentPage, false);
});
nextPageBtn?.addEventListener('click', async ()=>{
  if(!pdfDoc || currentPage>=totalPages) return;
  snapshot(); currentPage++; await renderPDFPage(currentPage, false);
});

function fitToScreen(){
  const rect = document.getElementById('canvasWrap').getBoundingClientRect();
  canvas.width = Math.max(800, Math.floor(rect.width));
  canvas.height = Math.max(600, Math.floor(rect.height));
  const z = Math.min(canvas.width / baseW, canvas.height / baseH) * 0.98;
  zoom = z;
  offsetX = (canvas.width - baseW * zoom) / 2;
  offsetY = (canvas.height - baseH * zoom) / 2;
}

// ===== Interactions =====
canvas.addEventListener('contextmenu', e=>e.preventDefault());

canvas.addEventListener('mousedown', (e)=>{
  const rect = canvas.getBoundingClientRect();
  const sx = e.clientX - rect.left, sy = e.clientY - rect.top;
  isMouseDown = true;

  if (mode === 'pan' || e.button===2){
    isPanning = true;
    panStart = {x: sx - offsetX, y: sy - offsetY};
    canvas.style.cursor = 'grab';
    return;
  }

  if (mode === 'mask'){
    snapshot();
    isMasking = true;
    const w = screenToWorld(sx, sy);
    masks.push({ x: w.x, y: w.y, size: Number(maskSizeInput.value) || 60 });
    requestDraw();
    return;
  }

  if (mode === 'add'){
    if (!selectedAddType) return;
    snapshot();
    const w = screenToWorld(sx, sy);
    const t = selectedAddType;
    const hDefault = SYMBOLS[t]?.defaultHeight;
    const h = (t==='lampe') ? null : Number(heightCmInput.value || hDefault || 30);
    items.push({ id: uid(), x: w.x, y: w.y, type: t, status: 'new', heightCm: h });
    requestDraw();
    return;
  }

  if (mode === 'circuit'){
    const w = screenToWorld(sx, sy);
    if (!currentCircuit) { snapshot(); currentCircuit = { color: '#0a7cff', points: [w] }; }
    else { currentCircuit.points.push(w); requestDraw(); }
  }
});

canvas.addEventListener('mousemove', (e)=>{
  const rect = canvas.getBoundingClientRect();
  const sx = e.clientX - rect.left, sy = e.clientY - rect.top;

  if (isPanning && isMouseDown){
    offsetX = sx - panStart.x; offsetY = sy - panStart.y;
    requestDraw(); return;
  }
  if (isMasking && isMouseDown){
    const w = screenToWorld(sx, sy);
    masks.push({ x: w.x, y: w.y, size: Number(maskSizeInput.value) || 60 });
    requestDraw(); return;
  }
  if (currentCircuit){
    requestDraw();
    const last = currentCircuit.points[currentCircuit.points.length-1];
    const a = worldToScreen(last.x, last.y);
    ctx.strokeStyle = currentCircuit.color; ctx.lineWidth = 2; ctx.setLineDash([6,4]);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(sx, sy); ctx.stroke();
    ctx.setLineDash([]);
  }
});

['mouseup','mouseleave'].forEach(ev=>canvas.addEventListener(ev, ()=>{
  isMouseDown = false; isPanning = false; isMasking = false;
  canvas.style.cursor = 'crosshair';
}));

canvas.addEventListener('dblclick', ()=>{
  if (currentCircuit && currentCircuit.points.length>1){ circuits.push(currentCircuit); currentCircuit=null; requestDraw(); }
});

canvas.addEventListener('wheel', (e)=>{
  e.preventDefault();
  const rect = canvas.getBoundingClientRect();
  const sx = e.clientX - rect.left, sy = e.clientY - rect.top;
  const before = screenToWorld(sx, sy);
  const factor = e.deltaY>0 ? 0.9 : 1.1;
  zoom = Math.max(0.1, Math.min(8, zoom*factor));
  const scr = { x: before.x*zoom, y: before.y*zoom };
  offsetX = sx - scr.x; offsetY = sy - scr.y;
  requestDraw();
}, {passive:false});

window.addEventListener('keydown', (e)=>{
  if ((e.ctrlKey||e.metaKey) && e.key.toLowerCase()==='z'){ e.preventDefault(); undo(); }
});

// ===== Tools logic =====
let selectedAddType = null;

toolMask.addEventListener('click', ()=>{
  mode = 'mask';
  palette.classList.remove('hidden');
  heightPicker.classList.add('hidden');
  maskControls.classList.remove('hidden');
  highlight(toolMask);
});

toolAdd.addEventListener('click', ()=>{
  mode = 'add';
  palette.classList.remove('hidden');
  maskControls.classList.add('hidden');
  heightPicker.classList.add('hidden');
  selectedAddType = null;
  highlight(toolAdd);
});

eltButtons().forEach(btn => btn.addEventListener('click', ()=>{
  selectedAddType = btn.dataset.type;
  if (selectedAddType === 'lampe'){
    heightPicker.classList.add('hidden'); // pas de hauteur pour lampe
  } else {
    heightCmInput.value = SYMBOLS[selectedAddType]?.defaultHeight ?? 30;
    heightPicker.classList.remove('hidden');
  }
}));

confirmHeight.addEventListener('click', ()=>{
  heightPicker.classList.add('hidden');
});

document.getElementById('closePalette').addEventListener('click', ()=>{
  palette.classList.add('hidden');
});

toolCircuit.addEventListener('click', ()=>{
  mode = 'circuit';
  palette.classList.add('hidden');
  highlight(toolCircuit);
});

toolPan.addEventListener('click', ()=>{
  mode = 'pan';
  palette.classList.add('hidden');
  highlight(toolPan);
});

toolUndo.addEventListener('click', ()=>{
  undo();
});

toolDownload.addEventListener('click', ()=>{
  exportHD();
});

function highlight(btn){
  [toolMask,toolAdd,toolCircuit,toolPan].forEach(b=>b.classList.remove('primary'));
  btn.classList.add('primary');
}

// ===== Export HD =====
function exportHD(){
  if (!baseW || !baseH) { alert("Importe d'abord un plan."); return; }
  const out = document.createElement('canvas');
  out.width = baseW; out.height = baseH;
  const ox = out.getContext('2d');

  // Plan
  if (baseImage) ox.drawImage(baseImage, 0,0, baseW, baseH);
  else { ox.fillStyle='#fff'; ox.fillRect(0,0,baseW,baseH); }

  // Masques
  for (const m of masks){
    ox.fillStyle = '#fff';
    const s = (m.size||60);
    ox.fillRect(m.x - s/2, m.y - s/2, s, s);
  }

  // Circuits
  for (const c of circuits){
    ox.strokeStyle = c.color || '#0a7cff'; ox.lineWidth = 2;
    const pts = c.points; if (!pts?.length) continue;
    ox.beginPath(); ox.moveTo(pts[0].x, pts[0].y);
    for(let i=1;i<pts.length;i++) ox.lineTo(pts[i].x, pts[i].y);
    ox.stroke();
  }

  // Items (symbole + nom + hauteur)
  ox.textAlign='center';
  for (const it of items){
    const spec = SYMBOLS[it.type] || {glyph:'?', name: it.type};
    const color = it.status==='remove' ? '#ef4444' : '#22c55e';
    ox.fillStyle=color; ox.beginPath(); ox.arc(it.x,it.y,12,0,Math.PI*2); ox.fill();
    ox.fillStyle='#0f172a'; ox.font='13px system-ui, Arial';
    ox.fillText(spec.glyph, it.x, it.y+4);
    ox.fillStyle='#0f172a'; ox.font='12px system-ui, Arial';
    ox.fillText(spec.name||it.type, it.x, it.y+20);
    if (it.type!=='lampe' && it.heightCm!=null){
      ox.fillStyle='#64748b'; ox.font='11px system-ui, Arial';
      ox.fillText(`${it.heightCm} cm`, it.x, it.y+34);
    }
  }
  ox.textAlign='start';

  // Cartouche
  ox.fillStyle='rgba(0,0,0,.75)';
  const boxW = 420, boxH = 70;
  ox.fillRect(baseW - boxW - 20, baseH - boxH - 20, boxW, boxH);
  ox.fillStyle='#fff'; ox.font = '18px system-ui, Arial';
  ox.fillText(`Résidence : ${nomResidence.value||'-'}`, baseW - boxW, baseH - boxH);
  ox.fillText(`Logement : ${numeroLogement.value||'-'}`, baseW - boxW, baseH - boxH + 28);

  const a = document.createElement('a');
  a.download = `plan_${(numeroLogement.value||'N_A')}_${(nomResidence.value||'Residence')}_HD.png`;
  a.href = out.toDataURL('image/png'); a.click();
}

// ===== Helpers =====
function screenToWorld(sx, sy){ return { x:(sx - offsetX)/zoom, y:(sy - offsetY)/zoom }; }
function worldToScreen(wx, wy){ return { x: wx*zoom + offsetX, y: wy*zoom + offsetY }; }
function uid(){ return (crypto.randomUUID ? crypto.randomUUID() : ('id-'+Math.random().toString(36).slice(2))); }
function throttle(fn, ms){
  let last=0, timer;
  return (...args)=>{
    const now = performance.now();
    if (now - last >= ms){ last = now; fn(...args); }
    else { clearTimeout(timer); timer = setTimeout(()=>{ last = performance.now(); fn(...args); }, ms-(now-last)); }
  };
}

// Init
resizeCanvas();
requestDraw();
