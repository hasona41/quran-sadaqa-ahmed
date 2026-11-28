(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const arNum = n => String(n).replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  let toastT;
  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2200);
  }
  /* ---------- quran ---------- */
  const qa = $('#qa');
  const recSel = $('#reciter'), surahSel = $('#surah');
  RECITERS.forEach((r, i) => recSel.appendChild(new Option(r.name, i)));
  SURAHS.forEach((n, i) => surahSel.appendChild(new Option(arNum(i + 1) + ' · ' + n, i + 1)));
  { const mi = RECITERS.findIndex(r => r.name === 'محمد صديق المنشاوي'); recSel.value = mi > -1 ? mi : 1; }
  surahSel.value = 2;
  const qState = s => { $('#qState').textContent = s; };
  function qSrc() {
    const r = RECITERS[Number(recSel.value)] || RECITERS[0];
    const n = String(surahSel.value).padStart(3, '0');
    return r.server + n + '.mp3';
  }
  function qLoad(autoplay) {
    recovers = 0; lastPos = 0; recovering = false;
    qa.src = qSrc();
    $('#qNow').textContent = 'سورة ' + SURAHS[Number(surahSel.value) - 1];
    qState('جاهز');
    qMediaSession();
    paintSave();
    if (autoplay) qa.play().then(() => qState('بيشتغل')).catch(() => qState('اضغط تشغيل'));
  }
  /* lock-screen / notification controls so Android keeps the stream alive */
  function qMediaSession() {
    if (!('mediaSession' in navigator)) return;
    const r = RECITERS[Number(recSel.value)] || RECITERS[0];
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: 'سورة ' + SURAHS[Number(surahSel.value) - 1],
        artist: r.name,
        album: 'على روح المرحوم أحمد محمد أبو شحاته'
      });
      navigator.mediaSession.setActionHandler('play', () => qa.play());
      navigator.mediaSession.setActionHandler('pause', () => qa.pause());
      navigator.mediaSession.setActionHandler('previoustrack', () => { surahSel.value = Math.max(1, Number(surahSel.value) - 1); qLoad(true); });
      navigator.mediaSession.setActionHandler('nexttrack', () => { surahSel.value = Math.min(114, Number(surahSel.value) + 1); qLoad(true); });
    } catch (e) {}
  }
  /* stall watchdog: if the stream drops, reconnect and continue from the same spot */
  let lastPos = 0, recovering = false, recovers = 0, stallT = null;
  function qRecover() {
    if (recovering || !qa.src || qa.paused || qa.ended) return;
    if (recovers >= 3) { qState('النت ضعيف — جرّب تاني'); return; }
    recovering = true; recovers++;
    const pos = lastPos;
    qState('النت اتقطع… بنكمل من نفس المكان');
    clearTimeout(stallT);
    setTimeout(() => {
      const onMeta = () => {
        qa.removeEventListener('loadedmetadata', onMeta);
        try { qa.currentTime = pos; } catch (e) {}
        qa.play().catch(() => {});
        recovering = false;
      };
      qa.addEventListener('loadedmetadata', onMeta);
      qa.src = qSrc();
      qa.load();
    }, 1500);
  }
  function armStall(ms) {
    clearTimeout(stallT);
    stallT = setTimeout(() => { if (!qa.paused && !qa.ended && qa.src) qRecover(); }, ms);
  }
  recSel.addEventListener('change', () => qLoad(!qa.paused));
  surahSel.addEventListener('change', () => qLoad(!qa.paused));
  $('#qVol').addEventListener('input', e => { qa.volume = Number(e.target.value) / 100; });
  qa.volume = 0.8;
  /* playback progress / seek bar */
  const seek = $('#qSeek'), qTime = $('#qTime');
  let seeking = false;
  const fmt = t => { t = Math.max(0, Math.floor(t || 0)); const h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = t % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0'); };
  const hasDur = () => isFinite(qa.duration) && qa.duration > 0;
  function seekUi() {
    seek.disabled = !hasDur();
    if (!seeking) seek.value = hasDur() ? Math.round(qa.currentTime / qa.duration * 1000) : 0;
    const shown = seeking && hasDur() ? seek.value / 1000 * qa.duration : qa.currentTime;
    qTime.textContent = fmt(shown) + ' / ' + (hasDur() ? fmt(qa.duration) : '0:00');
  }
  ['timeupdate', 'durationchange', 'loadedmetadata', 'emptied', 'seeked'].forEach(ev => qa.addEventListener(ev, seekUi));
  seek.addEventListener('input', () => { seeking = true; seekUi(); });
  seek.addEventListener('change', () => {
    if (hasDur()) { try { qa.currentTime = seek.value / 1000 * qa.duration; lastPos = qa.currentTime; } catch (e) {} }
    seeking = false; seekUi();
  });
  $('#qPlay').addEventListener('click', () => {
    if (!qa.src) { qLoad(true); return; }
    if (qa.paused) { qa.play().then(() => qState('بيشتغل')).catch(() => qState('مش قادر يشغّل')); }
    else { qa.pause(); qState('متوقف'); }
  });
  qa.addEventListener('timeupdate', () => { lastPos = qa.currentTime; });
  qa.addEventListener('progress', () => clearTimeout(stallT));
  qa.addEventListener('waiting', () => { qState('بيحمّل…'); armStall(10000); });
  qa.addEventListener('stalled', () => armStall(8000));
  qa.addEventListener('playing', () => {
    qState('بيشتغل'); recovers = 0; clearTimeout(stallT);
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'playing';
  });
  qa.addEventListener('pause', () => { if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'paused'; });
  qa.addEventListener('ended', () => { qState('خلصت'); if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'none'; });
  qa.addEventListener('error', () => {
    if (!qa.src) return;
    qState('مش قادر يجيب التلاوة');
    if (lastPos > 0) qRecover();
  });

  /* offline: save the chosen surah (this reciter) into the media cache */
  const MEDIA_CACHE = 'quranmemorial-media-v1';
  async function savedHit() {
    try { const c = await caches.open(MEDIA_CACHE); return await c.match(qSrc()); } catch (e) { return null; }
  }
  async function paintSave() {
    const btn = $('#qSave'), st = $('#qSaveState');
    if (!btn) return;
    const hit = await savedHit();
    btn.classList.toggle('on', !!hit);
    $('b', btn).textContent = hit ? 'محفوظة عندك — امسحها' : 'احفظ السورة بدون نت';
    if (st && hit) st.textContent = 'بتشتغل حتى لو النت مقطوع';
    if (st && !hit) st.textContent = '';
  }
  $('#qSave').addEventListener('click', async () => {
    if (!('caches' in window)) { toast('المتصفح مش بيدعم الحفظ'); return; }
    const st = $('#qSaveState');
    try {
      const c = await caches.open(MEDIA_CACHE);
      const hit = await c.match(qSrc());
      if (hit) { await c.delete(qSrc()); paintSave(); toast('اتمسحت من المحفوظات'); return; }
      st.textContent = 'بيتحمّل للحفظ…';
      const res = await fetch(qSrc());
      if (!res.ok) throw new Error('bad');
      const mb = Number(res.headers.get('content-length') || 0) / 1048576;
      await c.put(qSrc(), res);
      paintSave();
      toast('اتحفظت' + (mb ? ' (' + mb.toFixed(1) + ' ميجا)' : '') + ' — متاحة بدون نت');
    } catch (e) {
      if (st) st.textContent = '';
      toast('مش قادر يحفظ دلوقتي — اتأكد من النت');
    }
  });
  paintSave();


  /* timer / share / favourite */
  const KEYF = 'quranmemorial.fav';
  let timerLeft = 0, timerInt = null, timerMin = 0;
  $('#timerBtn').addEventListener('click', () => {
    const seq = [0, 15, 30, 60];
    timerMin = seq[(seq.indexOf(timerMin) + 1) % seq.length]; timerLeft = timerMin * 60;
    clearInterval(timerInt);
    const btn = $('#timerBtn');
    if (!timerMin) { btn.classList.remove('on'); $('#timerVal').textContent = 'مؤقت'; return; }
    btn.classList.add('on');
    const paintT = () => { $('#timerVal').textContent = Math.floor(timerLeft / 60) + ':' + String(timerLeft % 60).padStart(2, '0'); };
    paintT();
    timerInt = setInterval(() => {
      timerLeft--;
      if (timerLeft <= 0) { clearInterval(timerInt); timerMin = 0; btn.classList.remove('on'); $('#timerVal').textContent = 'مؤقت'; qa.pause(); toast('خلص الوقت'); return; }
      paintT();
    }, 1000);
  });
  $('#shareBtn').addEventListener('click', async () => {
    const url = location.origin + location.pathname;
    try { if (navigator.share) { await navigator.share({ title: document.title, url }); return; } } catch (e) { return; }
    try { await navigator.clipboard.writeText(url); toast('اتنسخ اللينك'); } catch (e) { toast(url); }
  });
  const favNow = () => ({ r: Number(recSel.value), s: Number(surahSel.value) });
  const getFav = () => { try { return JSON.parse(localStorage.getItem(KEYF)); } catch (e) { return null; } };
  const paintFav = () => { const f = getFav(), n = favNow(); $('#favBtn').classList.toggle('on', !!f && f.r === n.r && f.s === n.s); };
  $('#favBtn').addEventListener('click', () => {
    const f = getFav(), n = favNow();
    if (f && f.r === n.r && f.s === n.s) { try { localStorage.removeItem(KEYF); } catch (e) {} toast('اتشالت من المفضلة'); }
    else { try { localStorage.setItem(KEYF, JSON.stringify(n)); } catch (e) {} toast('اتحفظت في المفضلة'); }
    paintFav();
  });
  { const f = getFav(); if (f && RECITERS[f.r] && f.s >= 1 && f.s <= 114) { recSel.value = f.r; surahSel.value = f.s; qLoad(false); qa.removeAttribute('src'); } }
  recSel.addEventListener('change', paintFav); surahSel.addEventListener('change', paintFav);
  paintFav();

  $('#themeBtn').addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'day' ? 'night' : 'day';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('quranmemorial.theme', next); } catch (e) {}
    const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = next === 'day' ? '#F6F8F5' : '#050505';
  });
  let installEvt = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; $('#installBtn').hidden = false; });
  $('#installBtn').addEventListener('click', async () => {
    if (!installEvt) return;
    installEvt.prompt(); await installEvt.userChoice; installEvt = null; $('#installBtn').hidden = true;
  });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js?v=1').catch(() => {});
})();
