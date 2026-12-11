// KING_BLESS BOT - index.js : connection, events, auto features, command dispatcher
const fs = require('fs');
const path = require('path');
const http = require('http');
const axios = require('axios');
const pino = require('pino');
const {
  default: makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion,
  makeCacheableSignalKeyStore, Browsers, jidNormalizedUser, getContentType,
} = require('@whiskeysockets/baileys');

const cfg = require('./config');
const api = require('./API');
const { registry, num, rand } = require('./Commands');
const S = cfg.settings;

const AUTH = path.join(__dirname, 'session');
const PORT = process.env.PORT || 3000;
const OWNER_JID = cfg.OWNER_NUMBER + '@s.whatsapp.net';
const STATUS_EMOJIS = ['💚', '🔥', '😍', '👏', '💯', '🙌', '❤️', '😎'];
const cache = new Map();      // recent messages (for antidelete + retries)
const metaCache = new Map();  // group metadata cache
let timer = null;
let skipRestore = false;

/* ───────── health server (Render needs an open port) ───────── */
http.createServer((_, res) => { res.writeHead(200); res.end(`${cfg.BOT_NAME} is running ✅`); }).listen(PORT, () => console.log('🌐 Health server on', PORT));
if (process.env.RENDER_EXTERNAL_URL) setInterval(() => axios.get(process.env.RENDER_EXTERNAL_URL).catch(() => {}), 10 * 60 * 1000);

/* ───────── session restore from SESSION_ID ───────── */
function restoreSession() {
  if (!cfg.SESSION_ID || skipRestore) return;
  const f = path.join(AUTH, 'creds.json');
  if (fs.existsSync(f)) return;
  try {
    fs.mkdirSync(AUTH, { recursive: true });
    fs.writeFileSync(f, Buffer.from(cfg.SESSION_ID.replace(/^KING_BLESS~/, ''), 'base64').toString('utf8'));
    console.log('♻️ Session restored from SESSION_ID');
  } catch { console.log('❌ SESSION_ID is invalid'); }
}

const getMeta = async (sock, jid) => {
  const hit = metaCache.get(jid);
  if (hit && Date.now() - hit.t < 60000) return hit.m;
  const m = await sock.groupMetadata(jid);
  metaCache.set(jid, { m, t: Date.now() });
  return m;
};
const isIn = (p, who) => num(p.id) === num(who) || num(p.phoneNumber) === num(who) || num(p.jid) === num(who);

/* ───────── start ───────── */
async function start() {
  restoreSession();
  const { state, saveCreds } = await useMultiFileAuthState(AUTH);
  const { version } = await fetchLatestBaileysVersion();
  const logger = pino({ level: 'silent' });

  const sock = makeWASocket({
    version, logger,
    auth: { creds: state.creds, keys: makeCacheableSignalKeyStore(state.keys, logger) },
    browser: Browsers.ubuntu('Chrome'),
    printQRInTerminal: false,
    markOnlineOnConnect: false,
    syncFullHistory: false,
    getMessage: async (k) => (cache.get(k.id) || {}).message,
  });

  // pairing code login
  if (!sock.authState.creds.registered) {
    setTimeout(async () => {
      try {
        const code = await sock.requestPairingCode(cfg.PAIR_NUMBER);
        console.log(`\n🔑 PAIRING CODE for +${cfg.PAIR_NUMBER}:  ${(code || '').match(/.{1,4}/g).join('-')}\n`);
      } catch (e) { console.log('Pairing error:', e.message); }
    }, 4000);
  }

  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', async ({ connection, lastDisconnect }) => {
    if (connection === 'open') { console.log(`✅ ${cfg.BOT_NAME} connected as ${sock.user.id}`); onOpen(sock); }
    if (connection === 'close') {
      const code = lastDisconnect && lastDisconnect.error && lastDisconnect.error.output && lastDisconnect.error.output.statusCode;
      console.log('Connection closed, code:', code);
      if (timer) clearInterval(timer);
      if (code === DisconnectReason.loggedOut) { skipRestore = true; fs.rmSync(AUTH, { recursive: true, force: true }); console.log('⚠️ Logged out — a new pairing code will be generated.'); }
      setTimeout(start, 3000);
    }
  });

  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify' && type !== 'append') return;
    for (const m of messages) { try { await onMessage(sock, m); } catch (e) { console.log('msg error:', e.message); } }
  });

  sock.ev.on('group-participants.update', async (ev) => {
    try {
      if (!S.welcomeGroups.includes(ev.id)) return;
      const meta = await sock.groupMetadata(ev.id);
      for (const p of ev.participants) {
        const id = typeof p === 'string' ? p : p.id;
        if (ev.action === 'add') {
          let pp = S.menuImage;
          try { pp = await sock.profilePictureUrl(id, 'image'); } catch {}
          await sock.sendMessage(ev.id, { image: { url: pp }, caption: `👋 Welcome @${num(id)} to *${meta.subject}*!\n\n📜 ${meta.desc || 'Be respectful and enjoy your stay.'}\n\n_${cfg.BOT_NAME}_`, mentions: [id] });
        } else if (ev.action === 'remove') {
          await sock.sendMessage(ev.id, { text: `👋 Goodbye @${num(id)}, we will miss you!`, mentions: [id] });
        }
      }
    } catch (e) { console.log('welcome error:', e.message); }
  });

  sock.ev.on('call', async (calls) => {
    if (!S.anticall) return;
    for (const c of calls) {
      if (c.status !== 'offer') continue;
      try { await sock.rejectCall(c.id, c.from); await sock.sendMessage(c.from, { text: `📵 Calls are not allowed. Please send a message instead.\n_${cfg.BOT_NAME}_` }); } catch {}
    }
  });
}

/* ───────── on connect ───────── */
async function onOpen(sock) {
  const me = jidNormalizedUser(sock.user.id);

  // print a SESSION_ID once so you can paste it into Render and stay logged in across redeploys
  if (!cfg.SESSION_ID) {
    setTimeout(() => {
      try {
        const b64 = Buffer.from(fs.readFileSync(path.join(AUTH, 'creds.json'))).toString('base64');
        console.log('\n======== COPY THIS INTO RENDER AS  SESSION_ID  (keep it secret!) ========');
        console.log('KING_BLESS~' + b64);
        console.log('===========================================================================\n');
      } catch {}
    }, 8000);
  }

  // auto join channels
  for (const link of cfg.CHANNEL_LINKS) {
    try {
      const code = (link.match(/channel\/([\w-]+)/) || [])[1] || link;
      const meta = await sock.newsletterMetadata('invite', code);
      await sock.newsletterFollow(meta.id);
      try { await sock.subscribeNewsletterUpdates(meta.id); } catch {}
      console.log('📢 Joined channel:', meta.id);
    } catch (e) { console.log('Channel join failed:', e.message); }
  }

  try {
    await sock.sendMessage(OWNER_JID, { image: { url: S.menuImage }, caption: `✅ *${cfg.BOT_NAME}* connected!\n👑 Dev: ${cfg.DEVELOPER}\n⚙️ Mode: ${S.mode} | Prefix: ${S.prefix}\n\nType *${S.prefix}menu* to begin.` });
  } catch {}

  timer = setInterval(async () => {
    try {
      if (S.alwaysonline) await sock.sendPresenceUpdate('available');
      if (S.autobio) await sock.updateProfileStatus(`👑 ${cfg.BOT_NAME} | ${new Date().toUTCString().slice(17, 22)} UTC`);
    } catch {}
  }, 60000);
}

/* ───────── message handler ───────── */
async function onMessage(sock, m) {
  if (!m.message) return;
  const me = jidNormalizedUser(sock.user.id);
  const jid = m.key.remoteJid;
  if (!jid) return;
  const fromMe = !!m.key.fromMe;

  let msg = m.message;
  if (msg.ephemeralMessage) msg = msg.ephemeralMessage.message;
  if (msg.viewOnceMessage) msg = msg.viewOnceMessage.message;
  if (msg.viewOnceMessageV2) msg = msg.viewOnceMessageV2.message;
  if (msg.documentWithCaptionMessage) msg = msg.documentWithCaptionMessage.message;
  if (!msg) return;

  // anti-delete
  if (msg.protocolMessage && msg.protocolMessage.type === 0) {
    if (!S.antidelete) return;
    const orig = cache.get(msg.protocolMessage.key.id);
    if (orig && !orig.key.fromMe) {
      const who = orig.key.participant || orig.key.remoteJid;
      await sock.sendMessage(OWNER_JID, { text: `🗑️ *Deleted message*\n👤 @${num(who)}\n💬 ${orig.key.remoteJid}`, mentions: [who] });
      await sock.sendMessage(OWNER_JID, { forward: orig });
    }
    return;
  }
  if (m.key.id) { cache.set(m.key.id, m); if (cache.size > 500) cache.delete(cache.keys().next().value); }

  // status auto view / like
  if (jid === 'status@broadcast') {
    if (fromMe) return;
    try {
      if (S.autoviewstatus) await sock.readMessages([m.key]);
      if (S.autolikestatus) await sock.sendMessage('status@broadcast', { react: { text: rand(STATUS_EMOJIS), key: m.key } }, { statusJidList: [m.key.participant, me].filter(Boolean) });
    } catch {}
    return;
  }

  // custom channel auto react
  if (jid.endsWith('@newsletter')) {
    const sid = m.newsletter_server_id || (m.key && m.key.server_id);
    if (S.channelreact && sid) { try { await sock.newsletterReactMessage(jid, String(sid), rand(S.channelEmojis)); } catch {} }
    return;
  }

  const type = getContentType(msg);
  const body = msg.conversation || (msg.extendedTextMessage && msg.extendedTextMessage.text) ||
    (msg.imageMessage && msg.imageMessage.caption) || (msg.videoMessage && msg.videoMessage.caption) ||
    (msg.buttonsResponseMessage && msg.buttonsResponseMessage.selectedButtonId) ||
    (msg.listResponseMessage && msg.listResponseMessage.singleSelectReply && msg.listResponseMessage.singleSelectReply.selectedRowId) || '';
  const ctx = msg[type] && msg[type].contextInfo;
  const isGroup = jid.endsWith('@g.us');
  const sender = fromMe ? me : (isGroup ? (m.key.participantPn || m.key.participantAlt || m.key.participant) : (m.key.remoteJidAlt || jid));
  const isOwner = fromMe || num(sender) === cfg.OWNER_NUMBER;

  // auto presence / read / react
  if (!fromMe) {
    try {
      if (S.autoread) await sock.readMessages([m.key]);
      if (S.autotyping) await sock.sendPresenceUpdate('composing', jid);
      if (S.autorecording) await sock.sendPresenceUpdate('recording', jid);
      if (S.autoreact) await sock.sendMessage(jid, { react: { text: rand(cfg.EMOJIS), key: m.key } });
    } catch {}
  }

  // group security (anti-link / anti-bad-words)
  let meta = null, isAdmin = false, isBotAdmin = false;
  if (isGroup) {
    try {
      meta = await getMeta(sock, jid);
      isAdmin = isOwner || meta.participants.some((p) => p.admin && isIn(p, sender));
      isBotAdmin = meta.participants.some((p) => p.admin && isIn(p, me));
    } catch {}
    if (meta && !fromMe && !isAdmin && isBotAdmin && body) {
      const link = S.antilinkGroups.includes(jid) && /(https?:\/\/|chat\.whatsapp\.com|www\.)\S+/i.test(body);
      const bad = S.antibadGroups.includes(jid) && S.badWords.some((w) => new RegExp(`\\b${w}\\b`, 'i').test(body));
      if (link || bad) {
        try {
          await sock.sendMessage(jid, { delete: m.key });
          await sock.sendMessage(jid, { text: `⚠️ @${num(sender)} ${link ? 'links are' : 'bad words are'} not allowed here!`, mentions: [sender] });
          if (link) await sock.groupParticipantsUpdate(jid, [sender], 'remove');
        } catch {}
        return;
      }
    }
  }

  const prefix = S.prefix;
  const isCmd = body.startsWith(prefix);

  // auto chatbot (Groq) in private chats
  if (!isCmd) {
    if (S.chatbot && cfg.GROQ_API_KEY && !isGroup && !fromMe && body.trim()) {
      try {
        await sock.sendPresenceUpdate('composing', jid);
        const reply = await api.chat(jid, body);
        await sock.sendMessage(jid, { text: reply }, { quoted: m });
      } catch (e) { console.log('chatbot error:', e.message); }
    }
    return;
  }

  const [cmdName, ...args] = body.slice(prefix.length).trim().split(/\s+/);
  const cmd = registry.get((cmdName || '').toLowerCase());
  if (!cmd) return;
  if (S.mode === 'private' && !isOwner) return;

  const quotedMsg = ctx && ctx.quotedMessage;
  const c = {
    sock, m, msg, jid, sender, me, isGroup, isOwner, isAdmin, isBotAdmin, meta, body, ctx,
    cmd: (cmdName || '').toLowerCase(), args, text: args.join(' '),
    quotedText: quotedMsg ? (quotedMsg.conversation || (quotedMsg.extendedTextMessage && quotedMsg.extendedTextMessage.text) || '') : '',
    reply: (text, o = {}) => sock.sendMessage(jid, { text, ...o }, { quoted: m }),
    send: (content, o = {}) => sock.sendMessage(jid, content, { quoted: m, ...o }),
    react: (e) => sock.sendMessage(jid, { react: { text: e, key: m.key } }),
  };

  if (cmd.owner && !isOwner) return c.reply('👑 This command is for the bot owner only.');
  if (cmd.group && !isGroup) return c.reply('👥 This command works in groups only.');
  if (cmd.admin && !isAdmin) return c.reply('🛡️ Group admins only.');
  if (cmd.botAdmin && !isBotAdmin) return c.reply('🤖 Please make me a group admin first.');

  try { await cmd.run(c); }
  catch (e) {
    console.log(`cmd ${cmd.name} error:`, e.message);
    c.reply(`❌ ${e.message || 'Something went wrong'}`);
  }
}

process.on('unhandledRejection', (e) => console.log('unhandled:', e && e.message));
process.on('uncaughtException', (e) => console.log('uncaught:', e && e.message));

start();
