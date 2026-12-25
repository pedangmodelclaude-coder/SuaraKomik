// Logika inti: parser naskah, gender, reaksi, ganti key, gabung MP3.
const API = 'https://api.elevenlabs.io/v1';

const MALE = 'raka budi andi joko agus dimas rizky rizki reza bayu eko dani doni fajar arif hendra herto joni tory tiyo bima arya aldi aldo ahmad muhammad yoga yudi wahyu rian ryan ilham iqbal farhan rafi raffi dika gilang galih surya putra bagas bagus seno tono toni asep ujang ucup udin adit aditya angga rendi randi kevin david john rudi hadi fauzi naufal akbar zaki'.split(' ');
const FEMALE = 'sinta shinta siti ani ana dewi rina rini lina maya putri ayu wati sari indah fitri nur nurul aisyah aulia bella citra dian dina eka intan kartika lestari mawar melati nia nisa novi ratna rara sri susi tika tari vina wulan yuni zahra nadia nabila salsa amel amelia rahma laila lia mira yanti desi devi gita hana anisa annisa keisha kayla'.split(' ');

function guessGender(name) {
  const words = name.toLowerCase().replace(/[^a-z ]/g, ' ').split(/\s+/).filter(Boolean);
  if (!words.length) return 'male';
  if (/^(pak|bapak|ayah|papa|mas|bang|abang|om|paman|kakek|raja|pangeran|cowok|pria)$/.test(words[0])) return 'male';
  if (/^(bu|ibu|bunda|mama|mbak|tante|bibi|nenek|ratu|putri|cewek|wanita|neng)$/.test(words[0])) return 'female';
  for (const w of words) {
    if (MALE.includes(w)) return 'male';
    if (FEMALE.includes(w)) return 'female';
  }
  return /(ah|ni|ti|wi|ita|ina|isa|lia|sya)$/.test(words[0]) ? 'female' : 'male';
}

// "Nama: dialog" -> {speaker, text}. Nama TIDAK ikut dikirim ke ElevenLabs.
function parseScript(src) {
  const out = [];
  let speaker = 'Narator';
  for (const raw of src.split('\n')) {
    let line = raw.trim();
    if (!line) continue;
    const m = line.match(/^([^:\[\]]{1,30}):(?!\/\/)\s*(.*)$/);
    if (m && !/^\d+$/.test(m[1].trim())) {
      speaker = m[1].replace(/[*_]/g, '').trim();
      line = m[2];
    }
    for (const text of splitLong(line, 2500)) {
      // Lewati baris tanpa kata yang bisa diucapkan
      if (/[\p{L}\p{N}]/u.test(text)) out.push({ speaker, text });
    }
  }
  return out;
}

function splitLong(text, max) {
  const out = [];
  while (text.length > max) {
    const head = text.slice(0, max);
    let cut = Math.max(head.lastIndexOf('. '), head.lastIndexOf('? '), head.lastIndexOf('! '));
    if (cut < max / 2) cut = head.lastIndexOf(' ');
    if (cut < 1) cut = max - 1;
    out.push(text.slice(0, cut + 1).trim());
    text = text.slice(cut + 1).trim();
  }
  if (text) out.push(text);
  return out;
}

const TAGS = { sedih:'sad', marah:'angry', tertawa:'laughs', ketawa:'laughs', tawa:'laughs', ngakak:'laughs harder',
  menangis:'crying', nangis:'crying', bisik:'whispers', berbisik:'whispers', teriak:'shouting', berteriak:'shouting',
  kaget:'surprised', terkejut:'surprised', takut:'scared', gugup:'nervous', senang:'happy', bahagia:'happy',
  semangat:'excited', 'menghela napas':'sighs', 'menghela nafas':'sighs', kesal:'annoyed', bingung:'confused',
  penasaran:'curious', lelah:'tired', capek:'tired', sinis:'sarcastic', batuk:'coughs', jeda:'short pause' };

function prepareText(text, model) {
  text = text.replace(/\(([^)]*)\)/g, (all, t) => TAGS[t.trim().toLowerCase()] ? '[' + t + ']' : all);
  if (model !== 'eleven_v3') return text.replace(/\[[^\]]*\]/g, '').replace(/\s+/g, ' ').trim();
  return text.replace(/\[([^\]]*)\]/g, (all, t) => '[' + (TAGS[t.trim().toLowerCase()] || t.trim()) + ']');
}

class ApiError extends Error {
  constructor(kind, message) { super(message); this.kind = kind; }
}

// kind: 'key' = ganti key, 'retry' = coba ulang, 'stop' = jeda
function classify(status, body) {
  const d = (body && body.detail) || {};
  const code = [d.status, d.code, d.type].join(' ');
  const msg = d.message || (typeof d === 'string' ? d : 'HTTP ' + status);
  if (/paid_plan_required|voice_not_found|library voice/i.test(code + msg))
    return new ApiError('stop', 'Suara ini tidak bisa dipakai akun tersebut. Ganti di menu Pemeran. (' + msg + ')');
  if (/quota_exceeded|insufficient_credits|invalid_api_key|missing_api_key|unusual_activity|missing_permissions/.test(code) || [401, 402, 403].includes(status))
    return new ApiError('key', msg);
  if (status === 429 || status >= 500) return new ApiError('retry', msg);
  return new ApiError('stop', msg);
}

async function tts(key, voiceId, text, model, signal) {
  let res;
  try {
    res = await fetch(`${API}/text-to-speech/${voiceId}?output_format=mp3_44100_128`, {
      method: 'POST', signal,
      headers: { 'xi-api-key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, model_id: model })
    });
    if (res.ok) return new Uint8Array(await res.arrayBuffer());
  } catch (e) {
    if (e.name === 'AbortError') throw new ApiError('stop', 'Proses dijeda.');
    throw new ApiError('retry', 'Koneksi internet bermasalah.');
  }
  throw classify(res.status, await res.json().catch(() => null));
}

// Buang tag ID3 dan frame info Xing supaya durasi gabungan benar.
function cleanMp3(b) {
  let i = 0;
  if (b[0] === 73 && b[1] === 68 && b[2] === 51)
    i = 10 + ((b[6] << 21) | (b[7] << 14) | (b[8] << 7) | b[9]);
  if (b[i] === 0xFF && (b[i + 1] & 0xE0) === 0xE0) {
    const head = String.fromCharCode(...b.subarray(i, i + 64));
    if (/Xing|Info/.test(head)) i += Math.floor(144 * 128000 / 44100) + ((b[i + 2] >> 1) & 1);
  }
  let end = b.length;
  if (end >= 128 && b[end - 128] === 84 && b[end - 127] === 65 && b[end - 126] === 71) end -= 128;
  return b.subarray(i, end);
}
