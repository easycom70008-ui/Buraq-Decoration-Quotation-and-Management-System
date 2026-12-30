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
  let pdfLibrary;
  const supported = new Set(['application/pdf', 'image/jpeg', 'image/png', 'image/webp']);
  function message(text) { status.textContent = text; }
  function controls() {
    prev.disabled = busy || !documentPdf || pageNumber <= 1;
    next.disabled = busy || !documentPdf || pageNumber >= documentPdf.numPages;
    count.textContent = documentPdf ? pageNumber + ' / ' + documentPdf.numPages : '';
  }
  function release() {
    generation++;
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
    if (!documentPdf || busy || token !== generation) return;
    busy = true; controls(); message('PDF کھل رہی ہے…');
    try {
      const page = await documentPdf.getPage(n);
      if (token !== generation) return;
      const base = page.getViewport({scale:1});
      // Bound canvas memory on small Android devices; never send PDF elsewhere.
      const width = Math.max(200, pdfArea.clientWidth || dialog.clientWidth - 24);
      const scale = Math.min(width * Math.min(devicePixelRatio || 1, 2) / base.width, 2400 / Math.max(base.width, base.height));
      const viewport = page.getViewport({scale});
      canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
      task = page.render({canvas, canvasContext:canvas.getContext('2d'), viewport});
      await task.promise;
      if (token !== generation) return;
      task = null; pageNumber = n; message('');
    } catch (error) {
      if (token === generation) message('PDF کا صفحہ نہیں کھل سکا۔ اصل فائل شیئر یا محفوظ کر سکتے ہیں۔');
    } finally {
      if (token === generation) { busy = false; controls(); }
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
    dialog.scrollTop = 0;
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
  prev.addEventListener('click', () => renderPage(pageNumber - 1, generation));
  next.addEventListener('click', () => renderPage(pageNumber + 1, generation));
  dialog.addEventListener('close', () => { if (!dialog.open) release(); });
  window.bdReceiptPreview = {open, saved(proof) {
    try { return open(savedFile(proof)); } catch (_) { alert('رسید کی فائل درست نہیں۔'); }
  }};
})();
