/* Local-only receipt preview. No ledger or storage writes. */
(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const dialog = el('bdReceiptPhotoDialog'), img = el('bdReceiptPhotoImg');
  const pdfArea = el('bdReceiptPdfArea'), canvas = el('bdReceiptPdfCanvas');
  const status = el('bdReceiptViewStatus'), share = el('bdReceiptShare');
  const prev = el('bdReceiptPdfPrev'), next = el('bdReceiptPdfNext');
  const count = el('bdReceiptPdfCount'), download = el('bdReceiptDownload');
  let file = null, imageUrl = '', loading = null, documentPdf = null, task = null;
  let generation = 0, pageNumber = 1, busy = false, zoom = 1, expanded = false;
  let resizeTimer = 0, redrawPending = false;
  const header = share.parentElement, close = header.querySelector('button');
  const name = el('bdReceiptViewName'), scroll = document.createElement('div');
  scroll.id = 'bdReceiptViewport';
  // Reuse the existing elements so owner, worker and incoming-share callers are unchanged.
  header.className = 'bd-receipt-toolbar';
  const glyph = (button, label, text) => {
    button.textContent = text;
    const paths = {
      '↗':'M18 8a3 3 0 1 0-3-3 3 3 0 0 0 3 3ZM6 15a3 3 0 1 0-3-3 3 3 0 0 0 3 3Zm12 7a3 3 0 1 0-3-3 3 3 0 0 0 3 3ZM8.6 10.5l6.8-4M8.6 13.5l6.8 4',
      '↓':'M12 3v13m-5-5 5 5 5-5M4 17v4h16v-4',
      '⛶':'M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5',
      '×':'M6 6l12 12M18 6 6 18'
    };
    if (paths[text]) {
      const ns = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(ns, 'svg'), path = document.createElementNS(ns, 'path');
      svg.setAttribute('viewBox','0 0 24 24'); svg.setAttribute('width','19'); svg.setAttribute('height','19');
      svg.setAttribute('aria-hidden','true'); svg.setAttribute('fill','none'); svg.setAttribute('stroke','currentColor');
      svg.setAttribute('stroke-width','2'); svg.setAttribute('stroke-linecap','round'); svg.setAttribute('stroke-linejoin','round');
      path.setAttribute('d', paths[text]); svg.append(path); button.replaceChildren(svg);
    }
    button.title = label;
    button.setAttribute('aria-label', label);
    return button;
  };
  const newButton = (id, label, text) => {
    const button = document.createElement('button');
    button.type = 'button'; button.id = id; button.className = 'secondary';
    return glyph(button, label, text);
  };
  const zoomOut = newButton('bdReceiptZoomOut', 'زوم کم کریں', '−');
  const zoomIn = newButton('bdReceiptZoomIn', 'زوم بڑھائیں', '+');
  const full = newButton('bdReceiptFullscreen', 'فل اسکرین', '⛶');
  full.setAttribute('aria-pressed', 'false');
  glyph(close, 'رسید بند کریں', '×');
  glyph(share, 'اصل فائل WhatsApp پر شیئر کریں', '↗');
  glyph(download, 'اصل فائل محفوظ کریں', '↓');
  glyph(prev, 'پچھلا صفحہ', '‹');
  glyph(next, 'اگلا صفحہ', '›');
  share.classList.remove('secondary');
  header.append(close, share, download, full, zoomIn, zoomOut, prev, next);
  // Keep the page count separate from the buttons, on the compact filename line.
  const details = document.createElement('div');
  details.className = 'bd-receipt-details';
  dialog.insertBefore(details, name);
  details.append(name, count);
  const oldPager = pdfArea.querySelector('.actions');
  if (oldPager) oldPager.remove();
  // Keep the controls below the scrollable receipt in normal and fullscreen views.
  dialog.append(scroll, header); scroll.append(img, pdfArea);
  const style = document.createElement('style');
  style.textContent = `
#bdReceiptPhotoDialog[open]{display:flex!important;flex-direction:column!important;gap:3px!important;width:min(97vw,900px)!important;height:94vh!important;height:94dvh!important;max-height:94vh!important;max-height:94dvh!important;max-width:97vw!important;padding:5px!important;margin:auto!important;overflow:hidden!important}
#bdReceiptPhotoDialog.bd-receipt-expanded[open]{width:100vw!important;max-width:100vw!important;height:100vh!important;height:100dvh!important;max-height:100vh!important;max-height:100dvh!important;border-radius:0!important;border:0!important;padding:4px!important}
#bdReceiptPhotoDialog .bd-receipt-toolbar{display:flex!important;flex-flow:row nowrap!important;align-items:center;justify-content:center;gap:3px!important;flex:none;direction:rtl;width:100%;overflow-x:auto}
#bdReceiptPhotoDialog .bd-receipt-toolbar button{display:inline-flex!important;align-items:center!important;justify-content:center!important;flex:0 0 34px!important;width:34px!important;min-width:34px!important;max-width:34px!important;height:36px!important;min-height:36px!important;max-height:36px!important;padding:0!important;margin:0!important;font:600 23px/1 Arial,sans-serif!important;white-space:nowrap!important;box-shadow:none!important;border-radius:7px!important}
#bdReceiptPhotoDialog .bd-receipt-toolbar button:disabled{opacity:.42;cursor:default}
#bdReceiptPhotoDialog .bd-receipt-toolbar button[hidden],#bdReceiptPhotoDialog [hidden]{display:none!important}
#bdReceiptPhotoDialog .bd-receipt-details{display:flex;align-items:center;justify-content:space-between;gap:5px;flex:none;min-width:0}
#bdReceiptPhotoDialog #bdReceiptViewName{margin:0!important;font-size:11px!important;line-height:1.25!important;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#bdReceiptPhotoDialog #bdReceiptPdfCount{font:12px/1.2 Arial,sans-serif;flex:none}
#bdReceiptPhotoDialog #bdReceiptViewStatus{margin:0!important;font-size:12px!important;line-height:1.4!important;flex:none}
#bdReceiptPhotoDialog #bdReceiptViewStatus:empty{display:none!important}
#bdReceiptPhotoDialog #bdReceiptViewport{direction:ltr;flex:1 1 0;min-height:0;min-width:0;width:100%;overflow:auto;overscroll-behavior:contain;background:#e7eee9;border-radius:4px}
#bdReceiptPhotoDialog #bdReceiptPdfArea{width:max-content!important;min-width:100%;max-width:none!important;margin:0!important}
#bdReceiptPhotoDialog #bdReceiptPhotoImg,#bdReceiptPhotoDialog #bdReceiptPdfCanvas{display:block;max-width:none!important;max-height:none!important;margin:0 auto!important;height:auto!important;background:white}
#bdReceiptPhotoDialog #bdReceiptPhotoImg[hidden]{display:none!important}
@media(max-width:330px){#bdReceiptPhotoDialog .bd-receipt-toolbar button{flex-basis:29px!important;width:29px!important;min-width:29px!important;max-width:29px!important}}
  `;
  document.head.append(style);
  let pdfLibrary;
  const supported = new Set(['application/pdf', 'image/jpeg', 'image/png', 'image/webp']);
  function message(text) { status.textContent = text; }
  function controls() {
    prev.disabled = busy || !documentPdf || pageNumber <= 1;
    next.disabled = busy || !documentPdf || pageNumber >= documentPdf.numPages;
    const multiple = !!documentPdf && documentPdf.numPages > 1;
    prev.hidden = next.hidden = count.hidden = !multiple;
    count.textContent = multiple ? pageNumber + ' / ' + documentPdf.numPages : '';
    const ready = !!file && (file.type !== 'application/pdf' || !!documentPdf);
    zoomIn.disabled = !ready || busy || zoom >= 4;
    zoomOut.disabled = !ready || busy || zoom <= 1;
    full.disabled = !file;
  }
  function release() {
    generation++;
    clearTimeout(resizeTimer); redrawPending = false; zoom = 1; expanded = false;
    dialog.classList.remove('bd-receipt-expanded'); full.setAttribute('aria-pressed', 'false'); full.title = 'فل اسکرین'; full.setAttribute('aria-label', full.title);
    scroll.scrollTop = scroll.scrollLeft = 0;
    if (task) { task.cancel(); task = null; }
    if (loading) { void loading.destroy().catch(() => {}); loading = null; }
    documentPdf = null; file = null; busy = false;
    if (imageUrl) URL.revokeObjectURL(imageUrl);
    imageUrl = ''; img.removeAttribute('src'); img.hidden = true;
    canvas.width = canvas.height = 1; pdfArea.hidden = true;
    share.disabled = true; download.disabled = true;
    message(''); controls();
  }
  function savedFile(proof) {
    if (!bdOTFileValid(proof)) throw Error('رسید کی فائل درست نہیں۔');
    const [head, b64] = proof.data.split(',');
    const type = head.slice(5, -7);
    const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    const ext = {'application/pdf':'.pdf','image/jpeg':'.jpg','image/png':'.png','image/webp':'.webp'}[type];
    let name = String(proof.name || 'receipt').replace(/[\\/\u0000-\u001f]/g, '_').slice(0,160);
    if (!name.toLowerCase().endsWith(ext) && !(type === 'image/jpeg' && /\.jpeg$/i.test(name))) name += ext;
    return new File([bytes], name, {type});
  }
  function library() {
    if (!pdfLibrary) pdfLibrary = import('./vendor/pdfjs/pdf.min.mjs').then(pdf => {
      pdf.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdfjs/pdf.worker.min.mjs', location.href).href;
      return pdf;
    }).catch(error => { pdfLibrary = null; throw error; });
    return pdfLibrary;
  }
  async function renderPage(n, token) {
    if (!documentPdf || token !== generation || n < 1 || n > documentPdf.numPages) return;
    if (busy) { redrawPending = true; return; }
    busy = true; controls(); message('PDF کھل رہی ہے…');
    try {
      const page = await documentPdf.getPage(n);
      if (token !== generation) return;
      const base = page.getViewport({scale:1});
      // Render again from the vector PDF at every zoom. Separate CSS size from backing pixels.
      const cssWidth = Math.max(1, scroll.clientWidth) * zoom;
      const cssScale = cssWidth / base.width;
      const pixelRatio = Math.max(2, Math.min(window.devicePixelRatio || 1, 3));
      // Cap allocation (~40 MB RGBA) and texture dimensions on mobile.
      const scale = Math.min(cssScale * pixelRatio, 6144 / Math.max(base.width, base.height),
        Math.sqrt(10000000 / (base.width * base.height)));
      const viewport = page.getViewport({scale});
      canvas.style.width = cssWidth + 'px';
      canvas.width = Math.max(1, Math.floor(viewport.width)); canvas.height = Math.max(1, Math.floor(viewport.height));
      task = page.render({canvas, canvasContext:canvas.getContext('2d'), viewport});
      await task.promise;
      if (token !== generation) return;
      task = null; pageNumber = n; message('');
    } catch (error) {
      if (token === generation) message('PDF کا صفحہ نہیں کھل سکا۔ اصل فائل شیئر یا محفوظ کر سکتے ہیں۔');
    } finally {
      if (token === generation) {
        busy = false; task = null; controls();
        if (redrawPending) { redrawPending = false; void renderPage(pageNumber, token); }
      }
    }
  }
  async function open(original) {
    if (!(original instanceof File) || !supported.has(original.type) || !original.size) {
      alert('رسید کی فائل درست نہیں۔'); return;
    }
    release(); const token = generation; file = original; pageNumber = 1;
    share.disabled = download.disabled = false;
    name.textContent = original.name; name.title = original.name;
    if (!dialog.open) dialog.showModal();
    scroll.scrollTop = scroll.scrollLeft = 0; controls();
    if (original.type !== 'application/pdf') {
      imageUrl = URL.createObjectURL(original);
      img.hidden = false; img.src = imageUrl;
      resizeImage(); controls(); return;
    }
    pdfArea.hidden = false; controls(); message('PDF کھل رہی ہے…');
    try {
      const [pdf, bytes] = await Promise.all([library(), original.arrayBuffer()]);
      if (token !== generation) return;
      loading = pdf.getDocument({data:new Uint8Array(bytes), isEvalSupported:false, useWasm:false, enableXfa:false});
      const doc = await loading.promise;
      if (token !== generation) return;
      documentPdf = doc;
      await renderPage(1, token);
    } catch (error) {
      if (token === generation) message('PDF نہیں کھل سکی۔ اصل فائل شیئر یا محفوظ کر سکتے ہیں۔');
    }
  }
  function resizeImage() {
    img.style.width = Math.max(1, scroll.clientWidth) * zoom + 'px';
  }
  function redraw() {
    if (!dialog.open || !file) return;
    if (file.type === 'application/pdf') {
      if (documentPdf) void renderPage(pageNumber, generation);
    } else resizeImage();
  }
  function scheduleRedraw() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(redraw, 120);
  }
  function changeZoom(delta) {
    if (!file || busy) return;
    const value = Math.max(1, Math.min(4, zoom + delta));
    if (value === zoom) return;
    zoom = value; redraw(); controls();
  }
  zoomIn.addEventListener('click', () => changeZoom(.5));
  zoomOut.addEventListener('click', () => changeZoom(-.5));
  full.addEventListener('click', () => {
    expanded = !expanded;
    dialog.classList.toggle('bd-receipt-expanded', expanded);
    full.setAttribute('aria-pressed', String(expanded));
    full.title = expanded ? 'فل اسکرین ختم کریں' : 'فل اسکرین';
    full.setAttribute('aria-label', full.title);
    redraw();
  });
  window.addEventListener('resize', scheduleRedraw);
  // A native share action must start directly from the button tap.
  share.addEventListener('click', async () => {
    const current = file, token = generation;
    if (!current) return;
    try {
      const payload = {files:[current]};
      if (!navigator.share || !navigator.canShare || !navigator.canShare(payload)) {
        message('اس براؤزر میں فائل شیئر نہیں ہو سکتی۔ فائل محفوظ کرکے WhatsApp میں منسلک کریں۔'); return;
      }
      await navigator.share(payload);
      if (token === generation) message('');
    } catch (error) {
      if (token === generation && error.name !== 'AbortError') message('فائل شیئر نہیں ہو سکی۔ دوبارہ کوشش کریں یا فائل محفوظ کریں۔');
    }
  });
  download.addEventListener('click', () => {
    if (!file) return;
    const url = URL.createObjectURL(file), a = document.createElement('a');
    a.href = url; a.download = file.name; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  });
  img.addEventListener('error', () => { if (file && !img.hidden) message('تصویر نہیں کھل سکی۔ اصل فائل شیئر یا محفوظ کریں۔'); });
  prev.addEventListener('click', () => renderPage(pageNumber - 1, generation));
  next.addEventListener('click', () => renderPage(pageNumber + 1, generation));
  dialog.addEventListener('close', () => { if (!dialog.open) release(); });
  window.bdReceiptPreview = {open, saved(proof) {
    try { return open(savedFile(proof)); } catch (_) { alert('رسید کی فائل درست نہیں۔'); }
  }};
})();
