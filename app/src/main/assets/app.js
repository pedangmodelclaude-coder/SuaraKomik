const $ = id => document.getElementById(id);
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const icon = n => `<svg><use href="#i-${n}"/></svg>`;

// Suara bawaan, dipakai jika daftar dari akun belum dimuat
const DEFAULTS = [
  ['8dEUmyPMdDdK91vboYih','Sawyer','male'], ['gOupLcAkjEnguROwi4oS','Darian','male'],
  ['ktkP7Nsj67dw2zcplQYt','Lawrence','male'], ['jSuBIjxMKhqIfb0wCK1F','Baxter','male'],
  ['6WwXjDDEMyNmFG95zycZ','Eldrin','male'], ['7QN34D2r3hCNwbOYIeK0','Warren','male'],
  ['OZ0L6eISlOejga3XjDFt','Talia','female'], ['g7LVvkPWALzPxOQbF6OE','Jade','female'],
  ['WQP7cQUF5aAS6Axh5yaa','Elara','female'], ['QtY3JBOUKEB5xzrRfOKc','Maisie','female'],
  ['22N9cF8z0o7y23njdyaY','Florence','female']
].map(([id, name, gender]) => ({ id, name, gender }));

let keys = load('keys', [{ k: '', dead: '' }]);   // indeks 0 = utama
let voices = load('voices', DEFAULTS);
let cast = load('cast', {});                      // nama -> {gender, voice}
let job = load('job', null);                      // {id, segs, done, model}
let running = false, abort = null, audioBlob = null, audioUrl = '';

/* ---------- penyimpanan potongan audio ---------- */
const dbp = new Promise((ok, no) => {
  const r = indexedDB.open('suarakomik', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('parts');
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
async function db(mode, fn) {
  const d = await dbp;
  return new Promise((ok, no) => {
    const t = d.transaction('parts', mode), req = fn(t.objectStore('parts'));
    t.oncomplete = () => ok(req.result); t.onerror = t.onabort = () => no(t.error);
  });
}

/* ---------- tampilan ---------- */
let toastTimer;
function toast(msg) {
  $('toast').textContent = msg; $('toast').classList.add('on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('on'), 4500);
}
function tab(name) {
  document.querySelectorAll('.tab').forEach(s => s.classList.toggle('on', s.id === 'tab-' + name));
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === name));
  if (name === 'voices') renderCast();
  if (name === 'keys') renderKeys();
  scrollTo(0, 0);
}
function role(name) {
  if (!cast[name]) {
    const gender = guessGender(name);
    const pool = voices.filter(v => v.gender === gender);
    const used = Object.values(cast).map(c => c.voice);
    const free = pool.find(v => !used.includes(v.id)) || pool[used.length % (pool.length || 1)] || voices[0];
    cast[name] = { gender, voice: free.id };
    save('cast', cast);
  }
  return cast[name];
}
function renderCast() {
  const names = [...new Set(parseScript($('script').value).map(s => s.speaker))];
  const box = $('cast');
  box.textContent = names.length ? '' : 'Tulis naskah dulu di Studio.';
  for (const name of names) {
    const r = role(name), el = document.createElement('div');
    el.className = 'cast';
    el.innerHTML = `<header><strong></strong><button class="btn small white">${icon('play')}Tes</button></header>
      <select class="g"><option value="male">Laki-laki</option><option value="female">Perempuan</option></select><select class="v"></select>`;
    el.querySelector('strong').textContent = name;
    const g = el.querySelector('.g'), v = el.querySelector('.v');
    g.value = r.gender;
    for (const x of voices.filter(x => x.gender === r.gender)) v.add(new Option(x.name, x.id));
    v.value = r.voice;
    g.onchange = () => {
      r.gender = g.value;
      r.voice = (voices.find(x => x.gender === g.value) || voices[0]).id;
      save('cast', cast); renderCast();
    };
    v.onchange = () => { r.voice = v.value; save('cast', cast); };
    el.querySelector('button').onclick = () => {
      const url = voices.find(x => x.id === v.value)?.preview;
      if (url) new Audio(url).play(); else toast('Tekan "Muat suara dari akun" dulu untuk bisa tes.');
    };
    box.append(el);
  }
}
async function loadVoices() {
  const k = keys.find(x => x.k && !x.dead);
  if (!k) return toast('Isi API key dulu di menu Kunci.');
  try {
    const res = await fetch(API + '/voices', { headers: { 'xi-api-key': k.k } });
    if (!res.ok) throw 0;
    // Lewati suara kloning/buatan sendiri karena tidak ada di akun cadangan
    const list = (await res.json()).voices
      .filter(v => !['cloned', 'generated'].includes(v.category) && ['male', 'female'].includes(v.labels?.gender))
      .map(v => ({ id: v.voice_id, name: v.name, gender: v.labels.gender, preview: v.preview_url }));
    if (!list.some(v => v.gender === 'male') || !list.some(v => v.gender === 'female')) throw 0;
    voices = list; save('voices', voices);
    for (const r of Object.values(cast))
      if (!voices.some(v => v.id === r.voice)) r.voice = voices.find(v => v.gender === r.gender).id;
    save('cast', cast); renderCast(); toast(list.length + ' suara dimuat.');
  } catch { toast('Daftar suara tidak bisa dimuat. Suara bawaan tetap dipakai.'); }
}

/* ---------- API key ---------- */
function renderKeys() {
  $('mainKey').value = keys[0].k;
  badge($('mainBadge'), keys[0]);
  $('backups').textContent = keys.length > 1 ? '' : 'Belum ada cadangan.';
  keys.slice(1).forEach((item, i) => {
    const row = document.createElement('div');
    row.innerHTML = `<div class="keyrow"><input type="password" autocomplete="off" placeholder="Cadangan ${i + 1}: sk_..."><button class="btn small white" aria-label="Hapus">${icon('trash')}</button></div><span class="badge"></span>`;
    const input = row.querySelector('input'), b = row.querySelector('.badge');
    input.value = item.k; badge(b, item);
    input.oninput = () => { item.k = input.value.trim(); item.dead = ''; save('keys', keys); badge(b, item); };
    row.querySelector('button').onclick = () => { keys.splice(i + 1, 1); save('keys', keys); renderKeys(); };
    $('backups').append(row);
  });
}
function badge(el, item) {
  el.textContent = item.dead ? 'Tidak bisa dipakai: ' + item.dead.slice(0, 90) : item.k ? 'Siap' : '';
  el.classList.toggle('dead', !!item.dead);
}

/* ---------- proses ---------- */
const sleep = ms => new Promise(r => setTimeout(r, ms));
function progress(seg) {
  const p = Math.round(job.done / job.segs.length * 100);
  $('fill').style.width = p + '%'; $('pct').textContent = `${job.done}/${job.segs.length} (${p}%)`;
  if (seg) $('now').textContent = seg.speaker + ' sedang berbicara: ' + seg.text.slice(0, 80);
}
async function generate() {
  const segs = parseScript($('script').value);
  if (!segs.length) return toast('Naskahnya masih kosong.');
  if (!keys.some(x => x.k)) { tab('keys'); return toast('Pasang API key dulu.'); }
  if (job && job.done < job.segs.length && !confirm('Ada proses yang belum selesai. Mulai dari awal?')) return;
  keys.forEach(x => x.dead = ''); save('keys', keys);
  await db('readwrite', s => s.clear());
  job = { id: Date.now(), segs, done: 0, model: $('model').value };
  save('job', job);
  $('result').classList.add('hide'); $('audio').pause();
  run();
}
async function run() {
  if (running || !job) return;
  running = true; abort = new AbortController();
  $('loading').classList.remove('hide'); $('resumeBox').classList.add('hide');
  const words = ['WUSH!', 'ZAP!', 'BOOM!', 'POW!', 'DUAR!']; let w = 0;
  const shout = setInterval(() => $('shout').textContent = words[++w % words.length], 1200);
  let fails = 0;
  try {
    while (job.done < job.segs.length) {
      if (abort.signal.aborted) throw new ApiError('stop', 'Proses dijeda.');
      const n = keys.findIndex(x => x.k && !x.dead);
      if (n < 0) throw new ApiError('stop', 'Semua API key sudah habis atau tidak valid. Pasang key baru lalu tekan Lanjutkan.');
      const seg = job.segs[job.done];
      progress(seg);
      $('keyInfo').textContent = n ? 'Memakai key cadangan ' + n : 'Memakai key utama';
      try {
        const bytes = await tts(keys[n].k, role(seg.speaker).voice, prepareText(seg.text, job.model), job.model, abort.signal);
        // Simpan dulu, baru tandai selesai: aman jika aplikasi tertutup
        await db('readwrite', s => s.put(bytes, job.done));
        job.done++; save('job', job); fails = 0;
      } catch (e) {
        if (e.kind === 'key') {
          keys[n].dead = e.message; save('keys', keys);
          toast((n ? 'Cadangan ' + n : 'Key utama') + ' tidak bisa dipakai, pindah ke berikutnya.');
        } else if (e.kind === 'retry' && ++fails < 4) {
          $('keyInfo').textContent = 'Mencoba lagi (' + fails + '/3)...';
          await sleep(fails * 3000);
        } else throw e;
      }
    }
    progress();
    await showResult(); confetti();
  } catch (e) {
    showResume(e.message || 'Terjadi kesalahan.');
  } finally {
    clearInterval(shout); running = false; $('loading').classList.add('hide');
  }
}
function showResume(msg) {
  $('resumeText').textContent = `${msg} Selesai ${job.done} dari ${job.segs.length} dialog.`;
  $('resumeBox').classList.remove('hide'); tab('studio');
  $('resumeBox').scrollIntoView({ behavior: 'smooth' });
}
async function showResult() {
  const parts = [];
  for (let i = 0; i < job.segs.length; i++) {
    const p = await db('readonly', s => s.get(i));
    if (!p) { job.done = i; save('job', job); throw new Error('Sebagian audio hilang, tekan Lanjutkan.'); }
    parts.push(cleanMp3(p));
  }
  audioBlob = new Blob(parts, { type: 'audio/mpeg' });
  URL.revokeObjectURL(audioUrl); audioUrl = URL.createObjectURL(audioBlob);
  $('audio').src = audioUrl;
  $('result').classList.remove('hide');
  $('result').scrollIntoView({ behavior: 'smooth' });
}
function confetti() {
  const colors = ['#FF4D6D', '#FFD23F', '#4CC9F0', '#70E000'];
  for (let i = 0; i < 45; i++) {
    const el = document.createElement('div');
    el.className = 'boom'; el.innerHTML = icon('spark');
    el.style.cssText = `left:50%;top:45%;color:${colors[i % 4]};font-size:22px;--x:${(Math.random() - .5) * 100}vw;--y:${(Math.random() - .5) * 90}vh`;
    document.body.append(el); setTimeout(() => el.remove(), 1200);
  }
}
function download() {
  if (!audioBlob) return;
  const name = 'suara-komik-' + job.id;
  if (window.Android) {
    const r = new FileReader();
    r.onload = () => Android.saveMp3(r.result.split(',')[1], name);
    r.readAsDataURL(audioBlob);
  } else {
    const a = document.createElement('a'); a.href = audioUrl; a.download = name + '.mp3'; a.click();
  }
}

/* ---------- event ---------- */
const audio = $('audio');
const fmt = s => isFinite(s) ? Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0') : '0:00';
const tick = () => {
  $('time').textContent = fmt(audio.currentTime) + ' / ' + fmt(audio.duration);
  $('seek').value = audio.duration ? audio.currentTime / audio.duration * 1000 : 0;
};
audio.ontimeupdate = audio.onloadedmetadata = tick;
audio.onplay = () => $('playIcon').setAttribute('href', '#i-pause');
audio.onpause = audio.onended = () => $('playIcon').setAttribute('href', '#i-play');
$('play').onclick = () => audio.paused ? audio.play() : audio.pause();
$('seek').oninput = () => { if (isFinite(audio.duration)) audio.currentTime = $('seek').value / 1000 * audio.duration; };
const count = () => { $('count').textContent = $('script').value.length + ' huruf'; save('script', $('script').value); };
$('script').oninput = count;
$('sample').onclick = () => { $('script').value = 'Raka: [sedih] Apa salah aku?\nSinta: [marah] Kamu masih tanya? Kamu lupa janji kita!\nRaka: [menghela napas] Maaf, aku benar-benar lupa.\nSinta: [tertawa] Ya sudah, traktir aku bakso.'; count(); };
$('clear').onclick = () => { $('script').value = ''; count(); };
$('generate').onclick = generate;
$('resume').onclick = () => run();
$('stop').onclick = () => abort?.abort();
$('goKeys').onclick = () => tab('keys');
$('drop').onclick = async () => { job = null; save('job', null); await db('readwrite', s => s.clear()); $('resumeBox').classList.add('hide'); };
$('download').onclick = download;
$('loadVoices').onclick = loadVoices;
$('model').value = load('model', 'eleven_v3');
$('model').onchange = () => save('model', $('model').value);
$('mainKey').oninput = () => { keys[0] = { k: $('mainKey').value.trim(), dead: '' }; save('keys', keys); badge($('mainBadge'), keys[0]); };
$('addKey').onclick = () => { keys.push({ k: '', dead: '' }); save('keys', keys); renderKeys(); };
$('resetKeys').onclick = () => { keys.forEach(x => x.dead = ''); save('keys', keys); renderKeys(); };
document.querySelectorAll('nav button').forEach(b => b.onclick = () => tab(b.dataset.tab));

$('script').value = load('script', ''); count(); renderKeys();
if (job) {
  if (job.done < job.segs.length) showResume('Ada proses yang tertunda.');
  else showResult().catch(e => showResume(e.message));
}
