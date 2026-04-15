# Carlo

Minimalistisches Chat-Interface zu Carlo, dem Familien-Assistenten.
PWA. Vanilla JS + Fastify. Claude API. Liest und schreibt direkt in den
`Family OS` Obsidian-Vault (iCloud).

## Start

```bash
npm install
npm run build
npm start
```

Dann im Browser: <http://localhost:3000>

Beim ersten Öffnen fragt Carlo nach dem Claude-API-Key → wird in macOS
Keychain gespeichert (`Schlüsselbund → carlo-app`). Der Key verlässt den
Server nie Richtung Frontend.

## Dev (mit HMR)

```bash
npm run dev
```

- Vite auf `:5173` (Frontend mit Hot-Reload)
- Fastify auf `:3000` (Backend mit `--watch`)
- Vite proxy leitet `/api/*` automatisch an `:3000`

## Auf iPhone installieren

1. Mac und iPhone im gleichen WLAN
2. Auf iPhone Safari öffnen: `http://macstudio-von-maximilian.local:3000`
   (oder die LAN-IP — `192.168.x.x:3000`)
3. Share-Button → "Zum Home-Bildschirm"
4. Icon "Carlo" liegt jetzt auf dem Home-Screen, startet fullscreen ohne
   Safari-Chrome

## Auf Mac installieren

Chrome/Edge/Arc: URL-Bar → Install-Icon (PC-mit-Pfeil) → App installiert.
Startet als eigenes Fenster ohne Tab-Bar.

## Struktur

```
carlo-app/
├── server/
│   ├── index.js            — Fastify bootstrap
│   ├── routes/
│   │   ├── health.js       — GET /api/health
│   │   ├── setup.js        — GET/POST/DELETE /api/setup/* (keychain)
│   │   ├── home.js         — GET /api/home, /api/tasks, /api/today …
│   │   ├── chat.js         — POST /api/chat (SSE streaming + tool use)
│   │   └── dump.js         — POST /api/dump
│   └── lib/
│       ├── keychain.js     — macOS `security` CLI wrapper
│       ├── familyOS.js     — vault reader + task/frist parser
│       ├── carloPersona.js — builds system prompt with live context
│       └── inbox.js        — appends to _system/inbox.md
└── web/
    ├── index.html
    ├── public/
    │   ├── manifest.webmanifest
    │   ├── sw.js           — minimal offline shell
    │   └── icons/*.png
    └── src/
        ├── main.js         — entry, service worker registration
        ├── style.css       — design tokens, all layout
        └── views/
            ├── onboarding.js — first-run: ask for API key
            ├── home.js     — greeting, input, top 3 tasks
            ├── today.js    — full drawer (termine, fristen, aufgaben)
            └── chat.js     — chat with streaming + voice input
```

## Family OS

Default path: `~/Library/Mobile Documents/com~apple~CloudDocs/Family OS`

Override with env var: `CARLO_VAULT_PATH=/some/other/path npm start`

Carlo liest aus:
- `_system/aufgaben-zentral.md` — strukturierte Aufgaben
- `_system/fristen-kalender.md` — Termine und Fristen (Markdown-Tabellen)
- `_system/inbox.md` — Dump-Inbox (auch schreibend!)
- `_system/wochenfokus.md` — aktueller Wochenfokus

## Persona

Die Carlo-Persona steht in `server/lib/carloPersona.js`. Bei jedem Chat wird
sie zusammen mit dem aktuellen Family-OS-Stand als System-Prompt injiziert.
Edit die Datei um Carlo zu verfeinern.

## Design

Linear-Schwarz, warm:
- `#faf8f4` warm off-white bg
- `#1c1a17` ink fg
- `#527a84` petrol accent (input focus, mic active, dringend-dots)
- `#c9a24e` senfgelb accent (task-nummern, wichtig-dots)
- Serif: New York / Charter (greeting, input, carlo messages)
- Sans: SF Pro (user messages, UI chrome)
- Mono: SF Mono (labels, dates)

Keine Bubbles, keine Borders um Blöcke, viel Luft.
