# 👑KING_BLESS-MDv3

Advanced, light-weight WhatsApp bot built on **Baileys** with **Groq AI** chatbot, ~87 commands in 9 menus, menu image + sound, auto channel join and auto channel react.

**Developer:** KINGSLEY-XMD TECH · **Owner:** 233535502036

## Menus
`.menu` · `.generalmenu` · `.downloadmenu` · `.settingsmenu` · `.ownermenu` · `.prankmenu` · `.groupmenu` · `.aimenu` · `.antimenu` · `.automenu` · `.allmenu`

## Highlights
- 🤖 Auto chatbot in DMs (Groq) + AI tools: translate, summarize, rewrite, grammar, code, explain, story, email, idea, caption, roast, imagine, tts
- 📥 `.song` `.play` `.video` `.ytmp3` `.ytmp4` `.tiktok` `.instagram` `.facebook` `.twitter` `.lyrics` `.vv`
- 👁️ Auto status view / like, auto react, custom channel react (`.setchannelemojis`)
- 🛡️ Anti-link, anti-bad-words, anti-delete, anti-call, welcome/goodbye
- 📢 Auto join WhatsApp channels via `CHANNEL_LINKS`
- Downloader tries several servers, then falls back to `yt-dlp`

## Environment variables
| Key | Purpose |
|---|---|
| `PAIR_NUMBER` | Number the bot logs in with (defaults to owner) |
| `GROQ_API_KEY` | Free key from console.groq.com |
| `CHATBOT` | `true` = auto AI replies in DMs |
| `SESSION_ID` | Printed in logs after first login; keeps you logged in |
| `PREFIX`, `MODE` | Prefix (`.`) and `public` / `private` |

## Deploy on Render
1. Push these files to a GitHub repo.
2. Render → **New + → Blueprint** → select the repo (uses `render.yaml`).
3. Fill `GROQ_API_KEY`, `PAIR_NUMBER` → **Apply**.
4. Open **Logs**, wait for `PAIRING CODE`.
5. WhatsApp → Settings → Linked devices → Link a device → **Link with phone number** → enter the code.
6. Copy the `KING_BLESS~...` line from Logs into the `SESSION_ID` env var and save.
7. Send `.menu` to the bot.

## Notes
- Render free web services sleep after 15 min idle. The bot self-pings; for extra safety add a free UptimeRobot monitor on your Render URL.
- Free disk is wiped on redeploy, which is why `SESSION_ID` matters.
- Public download APIs change; edit the server lists at the top of `API.js` if one stops working.
- Keep `SESSION_ID` and `GROQ_API_KEY` secret.

## Disclaimer
Unofficial bot. Use responsibly and follow WhatsApp's Terms of Service.

© KINGSLEY-XMD TECH
