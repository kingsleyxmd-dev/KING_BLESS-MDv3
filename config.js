// KING_BLESS BOT - config.js
// Static config comes from environment variables. Runtime settings are saved in settings.json
const fs = require('fs');
const path = require('path');

const FILE = path.join(__dirname, 'settings.json');
const digits = (v) => String(v || '').replace(/\D/g, '');

const config = {
  BOT_NAME: 'KING_BLESS BOT',
  DEVELOPER: 'KINGSLEY-XMD TECH',
  OWNER_NUMBER: digits(process.env.OWNER_NUMBER || '233535502036'),
  // WhatsApp number the bot logs in with (pairing code). Defaults to owner number.
  PAIR_NUMBER: digits(process.env.PAIR_NUMBER || process.env.OWNER_NUMBER || '233535502036'),
  SESSION_ID: process.env.SESSION_ID || '',
  GROQ_API_KEY: process.env.GROQ_API_KEY || '',
  // Channels the bot auto-joins on every start (comma separated links)
  CHANNEL_LINKS: (process.env.CHANNEL_LINKS || '').split(',').map((s) => s.trim()).filter(Boolean),
};

const EMOJIS = ['❤️', '🔥', '😂', '😍', '👏', '💯', '🙏', '😎', '🤩', '🥳', '💚', '👑', '⚡', '🎉', '😇', '🤝', '💎', '🌟', '🚀', '😮', '🥰', '👍', '🤣', '💪', '🙌'];

const defaults = {
  prefix: process.env.PREFIX || '.',
  mode: process.env.MODE || 'public', // public | private
  menusound: true,
  chatbot: process.env.CHATBOT === 'true',
  aimodel: process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
  menuImage: process.env.MENU_IMAGE || 'https://cdn.phototourl.com/anon/2026-12-10-38e7d769-5626-4040-af89-a2f2c812f7b5.jpg',
  menuAudio: process.env.MENU_AUDIO || 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3',
  autoreact: false,
  autoviewstatus: true,
  autolikestatus: true,
  channelreact: true,
  channelEmojis: EMOJIS,
  antidelete: false,
  anticall: false,
  autotyping: false,
  autorecording: false,
  alwaysonline: false,
  autoread: false,
  autobio: false,
  badWords: ['fuck', 'shit', 'bitch', 'asshole', 'bastard'],
  welcomeGroups: [],
  antilinkGroups: [],
  antibadGroups: [],
};

let saved = {};
try { saved = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch {}

config.EMOJIS = EMOJIS;
config.defaults = defaults;
config.settings = { ...JSON.parse(JSON.stringify(defaults)), ...saved };
config.save = () => { try { fs.writeFileSync(FILE, JSON.stringify(config.settings, null, 2)); } catch {} };

module.exports = config;
