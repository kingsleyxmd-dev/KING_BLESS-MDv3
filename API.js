// KING_BLESS BOT - API.js : Groq AI + downloader engine with multi-server fallback
const axios = require('axios');
const yts = require('yt-search');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');
const cfg = require('./config');

const UA = 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/124 Mobile Safari/537.36';
const http = axios.create({ timeout: 30000, headers: { 'User-Agent': UA } });
const enc = encodeURIComponent;

/* ───────────── GROQ AI ───────────── */
async function groq(messages, { max = 1024, temp = 0.7 } = {}) {
  if (!cfg.GROQ_API_KEY) throw new Error('GROQ_API_KEY is not set on the server.');
  const r = await http.post(
    'https://api.groq.com/openai/v1/chat/completions',
    { model: cfg.settings.aimodel, messages, max_tokens: max, temperature: temp },
    { headers: { Authorization: `Bearer ${cfg.GROQ_API_KEY}` }, timeout: 60000 }
  );
  return r.data.choices[0].message.content.trim();
}

const ask = (prompt, system = 'You are a helpful assistant. Be concise and clear.') =>
  groq([{ role: 'system', content: system }, { role: 'user', content: prompt }]);

const memory = new Map(); // per-chat conversation memory
async function chat(id, text) {
  const h = memory.get(id) || [];
  h.push({ role: 'user', content: text });
  while (h.length > 12) h.shift();
  const out = await groq([
    { role: 'system', content: `You are ${cfg.BOT_NAME}, a friendly smart WhatsApp assistant built by ${cfg.DEVELOPER}. Reply in the user's language, keep answers short and natural, use emojis sparingly.` },
    ...h,
  ]);
  h.push({ role: 'assistant', content: out });
  memory.set(id, h);
  return out;
}
const clearChat = (id) => memory.delete(id);

/* ───────────── helpers ───────────── */
function collectUrls(o, out = [], depth = 0) {
  if (!o || depth > 6) return out;
  if (typeof o === 'string') { if (/^https?:\/\//i.test(o)) out.push(o); return out; }
  if (typeof o === 'object') {
    const pri = ['download_url', 'downloadUrl', 'dl', 'download', 'url', 'link', 'audio', 'video', 'result', 'data'];
    for (const k of pri) if (o[k] !== undefined) collectUrls(o[k], out, depth + 1);
    for (const v of Object.values(o)) collectUrls(v, out, depth + 1);
  }
  return [...new Set(out)];
}

// Returns the content-type if the link really serves media, otherwise false
async function mediaType(link, kind) {
  try {
    const r = await axios.get(link, {
      headers: { Range: 'bytes=0-256', 'User-Agent': UA },
      responseType: 'stream', timeout: 20000, validateStatus: (s) => s < 400,
    });
    r.data.destroy();
    const ct = String(r.headers['content-type'] || '').toLowerCase();
    const ok = kind === 'audio' ? /audio|mpeg|mp4|octet/.test(ct)
      : kind === 'video' ? /video|mp4|octet/.test(ct)
      : /video|audio|image|octet/.test(ct);
    return ok ? ct : false;
  } catch { return false; }
}

/* ───────────── YouTube ───────────── */
async function ytInfo(q) {
  const id = (q.match(/(?:v=|youtu\.be\/|shorts\/|embed\/)([\w-]{11})/) || [])[1];
  if (id) { try { return await yts({ videoId: id }); } catch {} }
  const r = await yts(q);
  return r.videos[0];
}
const ytSearch = async (q, n = 5) => (await yts(q)).videos.slice(0, n);

// Servers are tried in order. Public APIs change often: edit / add servers here if one dies.
const YT = {
  audio: [
    (u) => `https://api.giftedtech.co.ke/api/download/ytmp3?apikey=gifted&url=${enc(u)}`,
    (u) => `https://api.siputzx.my.id/api/d/ytmp3?url=${enc(u)}`,
    (u) => `https://api.vreden.my.id/api/ytmp3?url=${enc(u)}`,
    (u) => `https://api.ryzumi.vip/api/downloader/ytmp3?url=${enc(u)}`,
  ],
  video: [
    (u) => `https://api.giftedtech.co.ke/api/download/ytmp4?apikey=gifted&url=${enc(u)}`,
    (u) => `https://api.siputzx.my.id/api/d/ytmp4?url=${enc(u)}`,
    (u) => `https://api.vreden.my.id/api/ytmp4?url=${enc(u)}`,
    (u) => `https://api.ryzumi.vip/api/downloader/ytmp4?url=${enc(u)}`,
  ],
};

// Last-resort fallback: yt-dlp binary (installed in the Dockerfile)
function ytdlp(url, kind) {
  return new Promise((resolve, reject) => {
    const base = path.join(os.tmpdir(), `kb_${Date.now()}`);
    const fmt = kind === 'audio' ? 'bestaudio[ext=m4a]/bestaudio' : 'best[ext=mp4][height<=480]/best[ext=mp4]/best';
    execFile('yt-dlp', ['-f', fmt, '--no-playlist', '--no-warnings', '--max-filesize', '90M', '-o', `${base}.%(ext)s`, url],
      { timeout: 150000 }, (err) => {
        if (err) return reject(err);
        const f = fs.readdirSync(os.tmpdir()).find((x) => x.startsWith(path.basename(base)));
        f ? resolve(path.join(os.tmpdir(), f)) : reject(new Error('no file'));
      });
  });
}

async function ytMedia(url, kind) {
  for (const make of YT[kind]) {
    try {
      const { data } = await http.get(make(url));
      for (const link of collectUrls(data).slice(0, 6)) {
        if (await mediaType(link, kind)) return { url: link };
      }
    } catch {}
  }
  try { return { file: await ytdlp(url, kind) }; } catch {}
  throw new Error('All download servers failed right now. Please try again in a moment.');
}

/* ───────────── Social downloaders ───────────── */
async function tiktok(url) {
  const { data } = await http.post('https://www.tikwm.com/api/', new URLSearchParams({ url, hd: '1' }));
  const d = data && data.data;
  if (!d) throw new Error('TikTok video not found.');
  return { url: d.hdplay || d.play, title: d.title, audio: d.music };
}

const SOCIAL = {
  instagram: [
    (u) => `https://api.siputzx.my.id/api/d/igdl?url=${enc(u)}`,
    (u) => `https://api.giftedtech.co.ke/api/download/instadl?apikey=gifted&url=${enc(u)}`,
    (u) => `https://api.vreden.my.id/api/igdownload?url=${enc(u)}`,
  ],
  facebook: [
    (u) => `https://api.siputzx.my.id/api/d/facebook?url=${enc(u)}`,
    (u) => `https://api.giftedtech.co.ke/api/download/facebook?apikey=gifted&url=${enc(u)}`,
    (u) => `https://api.vreden.my.id/api/fbdl?url=${enc(u)}`,
  ],
  twitter: [
    (u) => `https://api.siputzx.my.id/api/d/twitter?url=${enc(u)}`,
    (u) => `https://api.giftedtech.co.ke/api/download/twitter?apikey=gifted&url=${enc(u)}`,
    (u) => `https://api.vreden.my.id/api/twitter?url=${enc(u)}`,
  ],
};

async function social(platform, url) {
  for (const make of SOCIAL[platform]) {
    try {
      const { data } = await http.get(make(url));
      for (const link of collectUrls(data).slice(0, 8)) {
        const ct = await mediaType(link, 'any');
        if (ct) return { url: link, type: ct.startsWith('image') ? 'image' : 'video' };
      }
    } catch {}
  }
  throw new Error(`Could not download from ${platform}. Make sure the link is public.`);
}

/* ───────────── Misc ───────────── */
async function lyrics(q) {
  const { data } = await http.get(`https://lrclib.net/api/search?q=${enc(q)}`);
  const s = data.find((x) => x.plainLyrics);
  if (!s) throw new Error('Lyrics not found.');
  return { title: `${s.trackName} - ${s.artistName}`, text: s.plainLyrics };
}
const meme = async () => (await http.get('https://meme-api.com/gimme')).data;
const imagineUrl = (p) => `https://image.pollinations.ai/prompt/${enc(p)}?width=1024&height=1024&nologo=true&seed=${Date.now() % 100000}`;
const ttsUrl = (t, lang = 'en') => `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${lang}&q=${enc(t.slice(0, 190))}`;

module.exports = { groq, ask, chat, clearChat, ytInfo, ytSearch, ytMedia, tiktok, social, lyrics, meme, imagineUrl, ttsUrl };
