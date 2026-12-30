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
  let generation = 0, pageNumber = 1, busy = false;
  let pdfLibrary, zoom = 1, pending = false, resizeTimer, pinch = null;
  const viewportBox = el('bdReceiptViewport'), pages = el('bdReceiptPages');
  const zoomIn = el('bdReceiptZoomIn'), zoomOut = el('bdReceiptZoomOut'), fit = el('bdReceiptFit'), full = el('bdReceiptFull');
  const fitWidth = () => Math.max(1, viewportBox.clientWidth - 2);
  const clampZoom = z => Math.min(4, Math.max(1, z));
  function sizePreview() {
    const width = Math.round(fitWidth() * zoom);
    img.style.width = canvas.style.width = width + 'px';
    el('bdReceiptZoomValue').textContent = Math.round(zoom * 100) + '%';
    zoomIn.disabled = !file || zoom >= 4;
    zoomOut.disabled = fit.disabled = !file || zoom <= 1;
  }
  function setZoom(z) {
    if (!file) return;
    zoom = clampZoom(z); sizePreview();
    if (zoom === 1) viewportBox.scrollLeft = 0;
    if (documentPdf) {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => renderPage(pageNumber, generation), 120);
    }
  }
  function refreshSize() {
    if (file && dialog.open) setZoom(zoom);
  }
  const supported = new Set(['application/pdf', 'image/jpeg', 'image/png', 'image/webp']);
  function message(text) { status.textContent = text; }
  function controls() {
    pages.hidden = !documentPdf || documentPdf.numPages <= 1;
    prev.disabled = busy || !documentPdf || pageNumber <= 1;
    next.disabled = busy || !documentPdf || pageNumber >= documentPdf.numPages;
    count.textContent = documentPdf ? pageNumber + ' / ' + documentPdf.numPages : '';
  }
  function release() {
    generation++;
    clearTimeout(resizeTimer); pending = false; pinch = null; zoom = 1;
    dialog.classList.remove('bd-r-full'); full.setAttribute('aria-pressed','false');
    if (task) { task.cancel(); task = null; }
    if (loading) { void loading.destroy().catch(() => {}); loading = null; }
    documentPdf = null; file = null; busy = false;
    if (imageUrl) URL.revokeObjectURL(imageUrl);
    imageUrl = ''; img.removeAttribute('src'); img.hidden = true;
    canvas.width = canvas.height = 1; pdfArea.hidden = true;
    share.disabled = true; download.disabled = true;
    message(''); controls(); sizePreview();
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
    if (!documentPdf || token !== generation) return;
    if (busy) { pending = true; return; }
    busy = true; controls(); message('PDF کھل رہی ہے…');
    try {
      const page = await documentPdf.getPage(n);
      if (token !== generation) return;
      const base = page.getViewport({scale:1});
      // Render at actual zoom and device density, not CSS-upscaled pixels.
      // Bound both dimensions and area to protect Android memory.
      const width = fitWidth() * zoom;
      const scale = Math.min(width * Math.max(2, devicePixelRatio || 1) / base.width,
        4096 / Math.max(base.width, base.height), Math.sqrt(8000000 / (base.width * base.height)));
      const viewport = page.getViewport({scale});
      // Render offscreen so the existing page stays visible during zoom.
      const buffer = document.createElement('canvas');
      buffer.width = Math.max(1, Math.floor(viewport.width)); buffer.height = Math.max(1, Math.floor(viewport.height));
      task = page.render({canvas:buffer, canvasContext:buffer.getContext('2d'), viewport});
      await task.promise;
      if (token !== generation) return;
      task = null; canvas.width = buffer.width; canvas.height = buffer.height;
      canvas.getContext('2d').drawImage(buffer,0,0); buffer.width = buffer.height = 1;
      pageNumber = n; sizePreview(); message('');
    } catch (error) {
      if (token === generation) message('PDF کا صفحہ نہیں کھل سکا۔ اصل فائل شیئر یا محفوظ کر سکتے ہیں۔');
    } finally {
      if (token === generation) { busy = false; controls(); if (pending) { pending = false; void renderPage(pageNumber, token); } }
    }
  }
  async function open(original) {
    if (!(original instanceof File) || !supported.has(original.type) || !original.size) {
      alert('رسید کی فائل درست نہیں۔'); return;
    }
    release(); const token = generation; file = original; pageNumber = 1;
    share.disabled = download.disabled = false;
    el('bdReceiptViewName').textContent = original.name;
    if (!dialog.open) dialog.showModal();
    viewportBox.scrollTop = viewportBox.scrollLeft = 0; sizePreview();
    if (original.type !== 'application/pdf') {
      imageUrl = URL.createObjectURL(original);
      img.hidden = false; img.src = imageUrl;
      return;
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
  function changePage(delta) {
    if (!documentPdf || busy) return;
    clearTimeout(resizeTimer);
    const n = pageNumber + delta;
    if (n < 1 || n > documentPdf.numPages) return;
    viewportBox.scrollTop = viewportBox.scrollLeft = 0;
    void renderPage(n, generation);
  }
  prev.addEventListener('click', () => changePage(-1));
  next.addEventListener('click', () => changePage(1));
  el('bdReceiptClose').addEventListener('click', () => dialog.close());
  zoomIn.addEventListener('click', () => setZoom(zoom * 1.5));
  zoomOut.addEventListener('click', () => setZoom(zoom / 1.5));
  fit.addEventListener('click', () => setZoom(1));
  full.addEventListener('click', () => {
    const expanded = dialog.classList.toggle('bd-r-full');
    full.setAttribute('aria-pressed', String(expanded));
    full.setAttribute('aria-label', expanded ? 'چھوٹی اسکرین' : 'پوری اسکرین');
    refreshSize();
  });
  window.addEventListener('resize', refreshSize);
  const distance = e => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
  viewportBox.addEventListener('touchstart', e => {
    if (e.touches.length === 2) {
      e.preventDefault();
      pinch = {distance: Math.max(1, distance(e)), zoom};
    }
  }, {passive:false});
  viewportBox.addEventListener('touchmove', e => {
    if (pinch && e.touches.length === 2) { e.preventDefault(); setZoom(pinch.zoom * distance(e) / pinch.distance); }
  }, {passive:false});
  for (const event of ['touchend','touchcancel']) viewportBox.addEventListener(event, () => { pinch = null; });

  dialog.addEventListener('close', () => { if (!dialog.open) release(); });
  window.bdReceiptPreview = {open, saved(proof) {
    try { const result = open(savedFile(proof)); if (proof.compressed) el('bdReceiptViewName').textContent += ' — مختصر محفوظ تصویر'; return result; } catch (_) { alert('رسید کی فائل درست نہیں۔'); }
  }};
})();
