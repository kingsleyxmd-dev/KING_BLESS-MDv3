// KING_BLESS BOT - Commands.js : all commands, grouped into 9 menus
const fs = require('fs');
const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
const cfg = require('./config');
const api = require('./API');
const S = cfg.settings;

const CATS = ['general', 'download', 'settings', 'owner', 'prank', 'group', 'ai', 'anti', 'auto'];
const EMO = { general: '📌', download: '📥', settings: '⚙️', owner: '👑', prank: '🎭', group: '👥', ai: '🤖', anti: '🛡️', auto: '♻️' };
const registry = new Map();
const cats = Object.fromEntries(CATS.map((k) => [k, []]));
const started = Date.now();

/* ───────── helpers ───────── */
const num = (j) => (j || '').split('@')[0].split(':')[0];
const rand = (a) => a[Math.floor(Math.random() * a.length)];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const onoff = (a) => ({ on: true, off: false, enable: true, disable: false })[String(a || '').toLowerCase()];
const uptime = () => {
  const s = Math.floor((Date.now() - started) / 1000);
  return `${Math.floor(s / 86400)}d ${Math.floor((s % 86400) / 3600)}h ${Math.floor((s % 3600) / 60)}m ${s % 60}s`;
};

function add(cat, names, desc, flags, run) {
  if (typeof flags === 'function') { run = flags; flags = {}; }
  const [name, ...alias] = names.split('|');
  const cmd = { name, alias, cat, desc, ...flags, run };
  if (cat) cats[cat].push(cmd);
  [name, ...alias].forEach((n) => registry.set(n, cmd));
}

function globalToggle(cat, name, key, desc, flags = { owner: true }) {
  add(cat, name, `${desc} on/off`, flags, async (c) => {
    const v = onoff(c.args[0]);
    if (v === undefined) return c.reply(`⚙️ *${desc}*: ${S[key] ? 'ON ✅' : 'OFF ❌'}\nUse: ${S.prefix}${name} on/off`);
    S[key] = v; cfg.save();
    c.reply(`✅ ${desc} is now *${v ? 'ON' : 'OFF'}*`);
  });
}

function groupToggle(cat, name, key, desc) {
  add(cat, name, `${desc} on/off (group)`, { group: true, admin: true }, async (c) => {
    const list = S[key + 'Groups'];
    const v = onoff(c.args[0]);
    if (v === undefined) return c.reply(`⚙️ *${desc}*: ${list.includes(c.jid) ? 'ON ✅' : 'OFF ❌'}\nUse: ${S.prefix}${name} on/off`);
    const i = list.indexOf(c.jid);
    if (v && i < 0) list.push(c.jid);
    if (!v && i >= 0) list.splice(i, 1);
    cfg.save();
    c.reply(`✅ ${desc} is now *${v ? 'ON' : 'OFF'}* in this group`);
  });
}

const target = (c) => {
  const ci = c.ctx || {};
  if (ci.mentionedJid && ci.mentionedJid[0]) return ci.mentionedJid[0];
  if (ci.participant && ci.quotedMessage) return ci.participant;
  const n = (c.args[0] || '').replace(/\D/g, '');
  return n ? n + '@s.whatsapp.net' : null;
};

async function quotedMedia(c) {
  let q = c.ctx && c.ctx.quotedMessage;
  if (!q) return null;
  q = (q.viewOnceMessageV2 && q.viewOnceMessageV2.message) || (q.viewOnceMessage && q.viewOnceMessage.message) ||
      (q.viewOnceMessageV2Extension && q.viewOnceMessageV2Extension.message) || q;
  const key = Object.keys(q).find((k) => /^(image|video|audio|sticker)Message$/.test(k));
  if (!key) return null;
  const type = key.replace('Message', '');
  const stream = await downloadContentFromMessage(q[key], type);
  const chunks = [];
  for await (const ch of stream) chunks.push(ch);
  return { type, buffer: Buffer.concat(chunks), msg: q[key] };
}

/* ───────── menu engine ───────── */
async function sendMenu(c, cat) {
  const p = S.prefix;
  const total = CATS.reduce((a, k) => a + cats[k].length, 0);
  const head =
`╭═══〔 👑 *${cfg.BOT_NAME}* 👑 〕═══╮
┃ 👋 Hi @${num(c.sender)}
┃ 🛠️ Dev: ${cfg.DEVELOPER}
┃ ⚙️ Mode: ${S.mode} | Prefix: ${p}
┃ ⏱️ Uptime: ${uptime()}
┃ 🧩 Commands: ${total}
╰═══════════════════╯`;
  const index = CATS.map((k) => `${EMO[k]} *${p}${k}menu* (${cats[k].length})`).join('\n');
  const list = cat
    ? `${EMO[cat]} *${cat.toUpperCase()} MENU*\n` + cats[cat].map((x) => `┃ ➤ ${p}${x.name} — _${x.desc}_`).join('\n')
    : null;
  const caption = cat ? head : `${head}\n\n${index}\n\n_Use ${p}allmenu to see every command_`;
  try { await c.send({ image: { url: S.menuImage }, caption, mentions: [c.sender] }); }
  catch { await c.reply(caption, { mentions: [c.sender] }); }
  if (list) await c.reply(list + `\n\n_© ${cfg.DEVELOPER}_`);
  if (S.menusound) { try { await c.send({ audio: { url: S.menuAudio }, mimetype: 'audio/mpeg', ptt: false }); } catch {} }
}

add('general', 'menu|help|start', 'Show main menu', (c) => sendMenu(c));
for (const k of CATS) add(null, `${k}menu`, `${k} menu`, (c) => sendMenu(c, k));
add(null, 'allmenu|list', 'All commands', async (c) => {
  const txt = CATS.map((k) => `${EMO[k]} *${k.toUpperCase()}*\n` + cats[k].map((x) => `${S.prefix}${x.name}`).join(' • ')).join('\n\n');
  await c.reply(`👑 *${cfg.BOT_NAME} — ALL COMMANDS*\n\n${txt}`);
});

/* ───────── 📌 GENERAL ───────── */
add('general', 'ping|speed', 'Bot speed', async (c) => {
  const t = Date.now();
  const r = await c.reply('🏓 Pinging...');
  await c.sock.sendMessage(c.jid, { text: `🏓 Pong! *${Date.now() - t}ms*`, edit: r.key });
});
add('general', 'alive|test', 'Check if bot is online', (c) => c.reply(`✅ *${cfg.BOT_NAME}* is alive!\n⏱️ Uptime: ${uptime()}\n👑 Dev: ${cfg.DEVELOPER}`));
add('general', 'uptime|runtime', 'Bot uptime', (c) => c.reply(`⏱️ Uptime: *${uptime()}*`));
add('general', 'owner|creator', 'Contact owner', async (c) => {
  const vcard = `BEGIN:VCARD\nVERSION:3.0\nFN:${cfg.DEVELOPER}\nTEL;type=CELL;waid=${cfg.OWNER_NUMBER}:+${cfg.OWNER_NUMBER}\nEND:VCARD`;
  await c.send({ contacts: { displayName: cfg.DEVELOPER, contacts: [{ vcard }] } });
});
add('general', 'botinfo|info', 'Bot information', (c) => c.reply(
  `🤖 *${cfg.BOT_NAME}*\n👑 Developer: ${cfg.DEVELOPER}\n📞 Owner: wa.me/${cfg.OWNER_NUMBER}\n🧩 Commands: ${CATS.reduce((a, k) => a + cats[k].length, 0)}\n⚙️ Mode: ${S.mode}\n🧠 AI: ${S.aimodel}\n💾 RAM: ${(process.memoryUsage().rss / 1048576).toFixed(0)} MB`));
add('general', 'time|date', 'Current time (UTC)', (c) => c.reply(`🕒 ${new Date().toUTCString()}`));
add('general', 'id|jid', 'Get chat / user ID', (c) => c.reply(`🆔 Chat: ${c.jid}\n👤 You: ${c.sender}`));
add('general', 'report|bug', 'Report a bug to owner', async (c) => {
  if (!c.text) return c.reply(`Usage: ${S.prefix}report <message>`);
  await c.sock.sendMessage(cfg.OWNER_NUMBER + '@s.whatsapp.net', { text: `🐞 *Report* from @${num(c.sender)}:\n${c.text}`, mentions: [c.sender] });
  c.reply('✅ Report sent to the owner.');
});

/* ───────── 📥 DOWNLOAD ───────── */
async function yt(c, kind, byLink) {
  if (!c.text) return c.reply(`Usage: ${S.prefix}${c.cmd} ${byLink ? '<youtube link>' : '<name or link>'}`);
  if (byLink && !/youtu/.test(c.text)) return c.reply('❌ Please send a valid YouTube link.');
  await c.react('🔍');
  const v = await api.ytInfo(c.text);
  if (!v) return c.reply('❌ Nothing found.');
  await c.send({ image: { url: v.thumbnail }, caption: `${kind === 'audio' ? '🎵' : '🎬'} *${v.title}*\n👤 ${v.author && v.author.name}\n⏱️ ${v.timestamp}\n🔗 ${v.url}\n\n_⏳ Downloading ${kind}..._` });
  const m = await api.ytMedia(v.url, kind);
  const src = m.file ? fs.readFileSync(m.file) : { url: m.url };
  if (kind === 'audio') await c.send({ audio: src, mimetype: m.file ? 'audio/mp4' : 'audio/mpeg', fileName: `${v.title}.mp3` });
  else await c.send({ video: src, mimetype: 'video/mp4', caption: `🎬 ${v.title}\n_© ${cfg.BOT_NAME}_` });
  if (m.file) fs.unlink(m.file, () => {});
  c.react('✅');
}
add('download', 'song|audio', 'Download song (name/link)', (c) => yt(c, 'audio'));
add('download', 'play', 'Play a song (name/link)', (c) => yt(c, 'audio'));
add('download', 'video|vid', 'Download video (name/link)', (c) => yt(c, 'video'));
add('download', 'ytmp3', 'YouTube link → mp3', (c) => yt(c, 'audio', true));
add('download', 'ytmp4', 'YouTube link → mp4', (c) => yt(c, 'video', true));
add('download', 'yts|ytsearch', 'Search YouTube', async (c) => {
  if (!c.text) return c.reply(`Usage: ${S.prefix}yts <query>`);
  const r = await api.ytSearch(c.text);
  c.reply(r.map((v, i) => `*${i + 1}.* ${v.title}\n⏱️ ${v.timestamp} | 👁️ ${v.views}\n🔗 ${v.url}`).join('\n\n'));
});
add('download', 'tiktok|tt', 'TikTok video (no watermark)', async (c) => {
  if (!/tiktok/.test(c.text)) return c.reply(`Usage: ${S.prefix}tiktok <link>`);
  await c.react('⏳');
  const r = await api.tiktok(c.text);
  await c.send({ video: { url: r.url }, caption: `🎬 ${r.title || 'TikTok'}\n_© ${cfg.BOT_NAME}_` });
});
for (const p of ['instagram|ig', 'facebook|fb', 'twitter|x']) {
  const name = p.split('|')[0];
  add('download', p, `${name} downloader`, async (c) => {
    if (!/^https?:\/\//.test(c.text)) return c.reply(`Usage: ${S.prefix}${name} <link>`);
    await c.react('⏳');
    const r = await api.social(name, c.text);
    await c.send(r.type === 'image' ? { image: { url: r.url }, caption: `_© ${cfg.BOT_NAME}_` } : { video: { url: r.url }, caption: `_© ${cfg.BOT_NAME}_` });
  });
}
add('download', 'lyrics', 'Song lyrics', async (c) => {
  if (!c.text) return c.reply(`Usage: ${S.prefix}lyrics <song name>`);
  const r = await api.lyrics(c.text);
  c.reply(`🎤 *${r.title}*\n\n${r.text.slice(0, 3500)}`);
});
add('download', 'meme', 'Random meme', async (c) => { const m = await api.meme(); await c.send({ image: { url: m.url }, caption: m.title }); });
add('download', 'vv|viewonce|reveal', 'Reveal view-once (reply to it)', async (c) => {
  const m = await quotedMedia(c);
  if (!m) return c.reply('❌ Reply to a view-once image / video / audio.');
  const cap = (m.msg.caption || '') + `\n_© ${cfg.BOT_NAME}_`;
  if (m.type === 'image') await c.send({ image: m.buffer, caption: cap });
  else if (m.type === 'video') await c.send({ video: m.buffer, caption: cap });
  else await c.send({ audio: m.buffer, mimetype: 'audio/mp4' });
});
groupToggle('download', 'welcome', 'welcome', 'Welcome/Goodbye messages');
globalToggle('download', 'autoreact', 'autoreact', 'Auto-react to messages');
globalToggle('download', 'statusview', 'autoviewstatus', 'Auto status view');
globalToggle('download', 'statuslike', 'autolikestatus', 'Auto status like');
globalToggle('download', 'channelreact|custom-channelreact', 'channelreact', 'Custom channel auto-react');

/* ───────── ⚙️ SETTINGS ───────── */
add('settings', 'settings|config', 'Show all settings', { owner: true }, (c) => {
  const f = (v) => (v ? '✅' : '❌');
  c.reply(`⚙️ *${cfg.BOT_NAME} SETTINGS*\n\nMode: *${S.mode}*\nPrefix: *${S.prefix}*\nAI model: ${S.aimodel}\nMenu sound: ${f(S.menusound)}\nChatbot: ${f(S.chatbot)}\nAutoreact: ${f(S.autoreact)}\nStatus view: ${f(S.autoviewstatus)}\nStatus like: ${f(S.autolikestatus)}\nChannel react: ${f(S.channelreact)}\nAntidelete: ${f(S.antidelete)}\nAnticall: ${f(S.anticall)}\nAuto typing: ${f(S.autotyping)}\nAuto recording: ${f(S.autorecording)}\nAlways online: ${f(S.alwaysonline)}\nAuto read: ${f(S.autoread)}\nAuto bio: ${f(S.autobio)}`);
});
add('settings', 'mode', 'public / private', { owner: true }, (c) => {
  const m = (c.args[0] || '').toLowerCase();
  if (!['public', 'private'].includes(m)) return c.reply(`Mode: *${S.mode}*\nUse: ${S.prefix}mode public/private`);
  S.mode = m; cfg.save(); c.reply(`✅ Mode set to *${m}*`);
});
add('settings', 'setprefix', 'Change prefix', { owner: true }, (c) => {
  if (!c.args[0] || c.args[0].length > 3) return c.reply(`Usage: ${S.prefix}setprefix <symbol>`);
  S.prefix = c.args[0]; cfg.save(); c.reply(`✅ Prefix is now *${S.prefix}*`);
});
globalToggle('settings', 'menusound', 'menusound', 'Menu sound');
globalToggle('settings', 'chatbot', 'chatbot', 'Auto chatbot replies (DMs)');
add('settings', 'aimodel', 'Change Groq model', { owner: true }, (c) => {
  if (!c.args[0]) return c.reply(`Model: *${S.aimodel}*\nUse: ${S.prefix}aimodel <groq-model-id>`);
  S.aimodel = c.args[0]; cfg.save(); c.reply(`✅ AI model: *${S.aimodel}*`);
});
add('settings', 'setmenuimg', 'Set menu image URL', { owner: true }, (c) => {
  if (!/^https?:\/\//.test(c.args[0] || '')) return c.reply(`Usage: ${S.prefix}setmenuimg <image url>`);
  S.menuImage = c.args[0]; cfg.save(); c.reply('✅ Menu image updated.');
});
add('settings', 'setmenuaudio', 'Set menu sound URL', { owner: true }, (c) => {
  if (!/^https?:\/\//.test(c.args[0] || '')) return c.reply(`Usage: ${S.prefix}setmenuaudio <mp3 url>`);
  S.menuAudio = c.args[0]; cfg.save(); c.reply('✅ Menu sound updated.');
});
add('settings', 'setchannelemojis', 'Set channel react emojis', { owner: true }, (c) => {
  const list = [...c.text.matchAll(/\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*/gu)].map((m) => m[0]);
  if (!list.length) return c.reply(`Usage: ${S.prefix}setchannelemojis 🔥 😂 ❤️ 👑`);
  S.channelEmojis = list; cfg.save(); c.reply(`✅ Channel emojis: ${list.join(' ')}`);
});
add('settings', 'resetsettings', 'Reset to defaults', { owner: true }, (c) => {
  Object.assign(S, JSON.parse(JSON.stringify(cfg.defaults))); cfg.save(); c.reply('✅ Settings reset.');
});

/* ───────── 👑 OWNER ───────── */
add('owner', 'block', 'Block a user', { owner: true }, async (c) => {
  const t = target(c); if (!t) return c.reply('Tag, reply or give a number.');
  await c.sock.updateBlockStatus(t, 'block'); c.reply('🚫 Blocked.');
});
add('owner', 'unblock', 'Unblock a user', { owner: true }, async (c) => {
  const t = target(c); if (!t) return c.reply('Tag, reply or give a number.');
  await c.sock.updateBlockStatus(t, 'unblock'); c.reply('✅ Unblocked.');
});
add('owner', 'broadcast|bc', 'Message all groups', { owner: true }, async (c) => {
  if (!c.text) return c.reply(`Usage: ${S.prefix}broadcast <text>`);
  const groups = Object.keys(await c.sock.groupFetchAllParticipating());
  for (const g of groups) { await c.sock.sendMessage(g, { text: `📢 *BROADCAST*\n\n${c.text}\n\n_${cfg.BOT_NAME}_` }); await sleep(1500); }
  c.reply(`✅ Sent to ${groups.length} groups.`);
});
add('owner', 'join', 'Join group by link', { owner: true }, async (c) => {
  const code = (c.text.match(/chat\.whatsapp\.com\/([\w-]+)/) || [])[1];
  if (!code) return c.reply('Send a valid group invite link.');
  await c.sock.groupAcceptInvite(code); c.reply('✅ Joined.');
});
add('owner', 'leave', 'Leave this group', { owner: true, group: true }, async (c) => { await c.reply('👋 Bye!'); await c.sock.groupLeave(c.jid); });
add('owner', 'setpp', 'Set bot profile picture (reply to image)', { owner: true }, async (c) => {
  const m = await quotedMedia(c);
  if (!m || m.type !== 'image') return c.reply('❌ Reply to an image.');
  await c.sock.updateProfilePicture(c.me, m.buffer); c.reply('✅ Profile picture updated.');
});
add('owner', 'followchannel|joinchannel', 'Follow a WhatsApp channel', { owner: true }, async (c) => {
  const code = (c.text.match(/channel\/([\w-]+)/) || [])[1];
  if (!code) return c.reply(`Usage: ${S.prefix}followchannel <channel link>`);
  const meta = await c.sock.newsletterMetadata('invite', code);
  await c.sock.newsletterFollow(meta.id);
  c.reply(`✅ Following *${meta.thread_metadata && meta.thread_metadata.name && meta.thread_metadata.name.text}*`);
});
add('owner', 'restart|reboot', 'Restart the bot', { owner: true }, async (c) => { await c.reply('🔄 Restarting...'); setTimeout(() => process.exit(0), 1000); });

/* ───────── 🎭 PRANK ───────── */
add('prank', 'hack', 'Fake hacking animation', async (c) => {
  const t = c.text || 'target';
  const r = await c.reply(`☠️ Hacking *${t}*...`);
  for (const s of ['🔓 Bypassing firewall...', '📡 Injecting payload...', '🧠 Cracking passwords 62%...', '📂 Downloading data 91%...', '✅ *HACK COMPLETE!* 😂 It was just a prank!']) {
    await sleep(1300); await c.sock.sendMessage(c.jid, { text: s, edit: r.key });
  }
});
add('prank', 'fakeban', 'Fake ban message', (c) => c.reply(`🚫 *ACCOUNT BANNED*\n\n@${num(target(c) || c.sender)} violated WhatsApp terms.\nBan duration: 99 years 😂\n\n_(just kidding!)_`, { mentions: [target(c) || c.sender] }));
add('prank', 'fakevirus', 'Fake virus alert', async (c) => {
  const r = await c.reply('⚠️ *VIRUS DETECTED!* Scanning...');
  for (const s of ['🦠 Trojan.KingBless found...', '🗑️ Deleting your memes...', '😂 Just kidding, you are safe!']) { await sleep(1500); await c.sock.sendMessage(c.jid, { text: s, edit: r.key }); }
});
add('prank', 'lovetest|ship', 'Love meter', (c) => { const t = target(c) || c.sender; c.reply(`💘 *LOVE TEST*\n@${num(c.sender)} ❤️ @${num(t)}\nCompatibility: *${Math.floor(Math.random() * 101)}%*`, { mentions: [c.sender, t] }); });
add('prank', 'iqtest|iq', 'Random IQ score', (c) => { const t = target(c) || c.sender; c.reply(`🧠 @${num(t)}'s IQ: *${60 + Math.floor(Math.random() * 120)}*`, { mentions: [t] }); });
add('prank', 'rate', 'Rate anything', (c) => c.reply(`⭐ I rate *${c.text || 'you'}* a *${Math.floor(Math.random() * 11)}/10*`));

/* ───────── 👥 GROUP ───────── */
const G = { group: true, admin: true, botAdmin: true };
add('group', 'tagall|everyone', 'Tag all members', { group: true, admin: true }, (c) => {
  const ids = c.meta.participants.map((p) => p.id);
  c.reply(`📣 *${c.text || 'Attention everyone!'}*\n\n` + ids.map((i) => `➤ @${num(i)}`).join('\n'), { mentions: ids });
});
add('group', 'hidetag|tag', 'Hidden tag', { group: true, admin: true }, (c) =>
  c.sock.sendMessage(c.jid, { text: c.text || c.quotedText || '📣', mentions: c.meta.participants.map((p) => p.id) }));
add('group', 'kick|remove', 'Remove member', G, async (c) => { const t = target(c); if (!t) return c.reply('Tag or reply to someone.'); await c.sock.groupParticipantsUpdate(c.jid, [t], 'remove'); });
add('group', 'add', 'Add member (number)', G, async (c) => { const t = target(c); if (!t) return c.reply(`Usage: ${S.prefix}add 233xxxxxxxxx`); await c.sock.groupParticipantsUpdate(c.jid, [t], 'add'); c.reply('✅ Done.'); });
add('group', 'promote', 'Make admin', G, async (c) => { const t = target(c); if (!t) return c.reply('Tag or reply.'); await c.sock.groupParticipantsUpdate(c.jid, [t], 'promote'); c.reply('👑 Promoted.'); });
add('group', 'demote', 'Remove admin', G, async (c) => { const t = target(c); if (!t) return c.reply('Tag or reply.'); await c.sock.groupParticipantsUpdate(c.jid, [t], 'demote'); c.reply('⬇️ Demoted.'); });
add('group', 'link|invite', 'Group invite link', G, async (c) => c.reply(`🔗 https://chat.whatsapp.com/${await c.sock.groupInviteCode(c.jid)}`));
add('group', 'revoke|resetlink', 'Reset invite link', G, async (c) => { await c.sock.groupRevokeInvite(c.jid); c.reply('✅ Link reset.'); });
add('group', 'mute|close', 'Only admins can chat', G, async (c) => { await c.sock.groupSettingUpdate(c.jid, 'announcement'); c.reply('🔇 Group closed.'); });
add('group', 'unmute|open', 'Everyone can chat', G, async (c) => { await c.sock.groupSettingUpdate(c.jid, 'not_announcement'); c.reply('🔊 Group opened.'); });
add('group', 'groupinfo|ginfo', 'Group information', { group: true }, (c) =>
  c.reply(`👥 *${c.meta.subject}*\n👤 Members: ${c.meta.participants.length}\n👑 Admins: ${c.meta.participants.filter((p) => p.admin).length}\n📝 ${c.meta.desc || 'No description'}`));
add('group', 'setname', 'Change group name', G, async (c) => { if (!c.text) return c.reply('Give a name.'); await c.sock.groupUpdateSubject(c.jid, c.text); });
add('group', 'setdesc', 'Change group description', G, async (c) => { if (!c.text) return c.reply('Give a description.'); await c.sock.groupUpdateDescription(c.jid, c.text); });
add('group', 'admins', 'List admins', { group: true }, (c) => {
  const a = c.meta.participants.filter((p) => p.admin).map((p) => p.id);
  c.reply('👑 *Admins*\n' + a.map((i) => `➤ @${num(i)}`).join('\n'), { mentions: a });
});

/* ───────── 🤖 AI (Groq) ───────── */
add('ai', 'ai|ask|gpt|bot', 'Chat with AI (has memory)', async (c) => {
  const t = c.text || c.quotedText;
  if (!t) return c.reply(`Usage: ${S.prefix}ai <question>`);
  await c.react('🤖'); c.reply(await api.chat(c.jid + c.sender, t));
});
function aiCmd(names, desc, system, usage) {
  add('ai', names, desc, async (c) => {
    const t = c.text || c.quotedText;
    if (!t) return c.reply(`Usage: ${S.prefix}${c.cmd} ${usage}`);
    await c.react('🤖'); c.reply(await api.ask(t, system));
  });
}
add('ai', 'imagine|img|aiimg', 'Generate an AI image', async (c) => {
  if (!c.text) return c.reply(`Usage: ${S.prefix}imagine <description>`);
  await c.react('🎨'); await c.send({ image: { url: api.imagineUrl(c.text) }, caption: `🎨 ${c.text}\n_© ${cfg.BOT_NAME}_` });
});
aiCmd('translate|tr', 'Translate (lang | text)', 'You are a translator. The user writes "<language> | <text>". Reply with ONLY the translation.', 'french | Good morning');
aiCmd('summarize|sum', 'Summarize text', 'Summarize the text in a few short bullet points.', '<text>');
aiCmd('rewrite', 'Rewrite text better', 'Rewrite the text to be clearer and more professional. Reply with only the rewritten text.', '<text>');
aiCmd('grammar|fix', 'Fix grammar', 'Correct spelling and grammar. Reply with only the corrected text.', '<text>');
aiCmd('code', 'Write code', 'You are an expert programmer. Give working code in a markdown block with a one-line explanation.', '<what to build>');
aiCmd('explain|eli5', 'Explain simply', 'Explain the topic simply, like to a curious teenager, in under 150 words.', '<topic>');
aiCmd('story', 'Short story', 'Write an engaging short story (max 250 words) on the topic.', '<topic>');
aiCmd('email', 'Write an email', 'Write a polished email with subject line for the request.', '<what the email is about>');
aiCmd('idea', 'Brainstorm ideas', 'Give 7 creative, practical ideas as a numbered list.', '<topic>');
aiCmd('caption', 'Social media caption', 'Write 3 catchy captions with hashtags and emojis.', '<topic>');
aiCmd('roast', 'Friendly roast', 'Write a short, funny, harmless roast. No insults about race, religion, looks or tragedy.', '<name or topic>');
add('ai', 'tts|say', 'Text to speech', async (c) => {
  const t = c.text || c.quotedText;
  if (!t) return c.reply(`Usage: ${S.prefix}tts <text>`);
  await c.send({ audio: { url: api.ttsUrl(t) }, mimetype: 'audio/mpeg' });
});

/* ───────── 🛡️ ANTI ───────── */
groupToggle('anti', 'antilink', 'antilink', 'Anti-link');
groupToggle('anti', 'antibad', 'antibad', 'Anti bad-words');
globalToggle('anti', 'antidelete', 'antidelete', 'Anti-delete (sent to owner)');
globalToggle('anti', 'anticall', 'anticall', 'Anti-call');

/* ───────── ♻️ AUTO ───────── */
globalToggle('auto', 'autotyping', 'autotyping', 'Auto typing');
globalToggle('auto', 'autorecording', 'autorecording', 'Auto recording');
globalToggle('auto', 'alwaysonline', 'alwaysonline', 'Always online');
globalToggle('auto', 'autoread', 'autoread', 'Auto read messages');
globalToggle('auto', 'autobio', 'autobio', 'Auto bio');

module.exports = { registry, cats, CATS, num, rand };
