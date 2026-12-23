<div align="center">

# FastTools

**A customizable developer toolkit — your dev tools, one click away.**

QR codes, JWTs, API requests, color picking, image conversion and more, in one customizable workspace that syncs across devices.

[**Live demo →**](https://fasttools.vercel.app)

![Next.js](https://img.shields.io/badge/Next.js-16-000?logo=nextdotjs)
![React](https://img.shields.io/badge/React-19-149eca?logo=react)
![Firebase](https://img.shields.io/badge/Firebase-Auth%20%2B%20Firestore-ffca28?logo=firebase&logoColor=black)
![Tailwind CSS](https://img.shields.io/badge/Tailwind-3-38bdf8?logo=tailwindcss)
![Cloudflare R2](https://img.shields.io/badge/Cloudflare-R2-f38020?logo=cloudflare&logoColor=white)

![Dragging tools into the workspace](docs/screenshots/demo.gif)

</div>

## Why

Developers jump between a dozen single-purpose websites every day: one to decode a JWT, another for a QR code, another to grab a color from a screenshot. FastTools puts them in a single workspace that you arrange yourself, and keeps your notes, links and palettes with you on every device.

## Features

### Tools

| Tool | What it does |
| --- | --- |
| **QR** | Generate (custom colors, center logo, PNG/SVG), read with the camera or from an image, and generate in batches as a ZIP |
| **JWT** | Encode and decode tokens with HMAC and RSA algorithms, optional expiry |
| **API Tester** | HTTP requests (any method, headers, JSON body) and WebSocket sessions |
| **Color Picker** | Paste a screenshot and pick colors with a pixel-level zoom lens |
| **Image Converter** | Convert to WEBP, JPEG, PNG, AVIF, ICO or a Data URL; batch mode with ZIP download |
| **Image Cropper** | Crop to any ratio and export; batch center-crop with ZIP download |
| **Camera Studio** | Mirror, floating camera, and screen or camera recording with mic and system audio (Light, Normal and 60 fps quality) |
| **Video Trimmer** | Trim one or several segments and export MP4, WEBM, GIF or audio, entirely in the browser |
| **Web Analyzer** | Tech stack, SEO report, metadata, security headers, share previews, and the images, videos and fonts of any public page |
| **Voice to Text** | Dictation and Google Meet transcripts (tab audio + mic, timestamped) with Whisper running locally (WebGPU or WASM) or the browser's speech engine; saves as a note |
| **Notes · Links · Colors** | Personal boards with drag-to-reorder |
| **Calculator** | With operator precedence and parentheses |

### Workspace

- **One click** adds a tool to your board or hides it; **drag** to reorder ([dnd-kit](https://dndkit.com)).
- **Two modes, one UI:** guests keep everything in the browser; signed-in users sync through Firestore in real time.
- **Image and video wallpapers**, with separate desktop and mobile backgrounds. Built to run gameplay-style video backgrounds without hogging the CPU.
- **Themes:** every border, glow, scrollbar and focus ring follows the theme and accent colors you choose.
- **Schedule mode** for daily, weekly, monthly and one-off tasks that renew automatically, with notes and images.
- **Responsive:** two columns on desktop, one on mobile.

| First visit | Workspace | Mobile |
| --- | --- | --- |
| ![Welcome screen](docs/screenshots/welcome.png) | ![Workspace with several tools](docs/screenshots/workspace.png) | ![Mobile layout](docs/screenshots/mobile.png) |

## Architecture

```mermaid
flowchart LR
    subgraph Client["Browser · Next.js + React 19"]
        UI["Tools & workspace"] --> Store["Zustand stores"]
    end

    Store -- "guest" --> LS[("localStorage")]
    Store -- "signed in · partial, debounced writes" --> FS[("Cloud Firestore<br/>stores/{uid}")]
    UI -- "Firebase ID token" --> API["Next.js Route Handlers"]
    API -- "verify token<br/>(jose + Google JWKS)" --> API
    API --> R2[("Cloudflare R2<br/>images · wallpapers · temporary PDFs")]
    UI -- "WebCodecs (Mediabunny)" --> VT["In-browser video trimming"]
    UI -- "presigned upload" --> R2
```

## Engineering decisions

**Conflict-free sync.** The first version rewrote the whole user document on every change, even on each keystroke. With two devices open, the last write could silently overwrite the other device's notes. The store now:

- writes only the fields that changed;
- batches keystrokes into a single debounced write;
- never lets an incoming snapshot overwrite a field the user is still editing;
- flushes pending changes when the tab is hidden.

**API auth without a service account.** Route handlers verify the Firebase ID token against Google's public keys with [`jose`](https://github.com/panva/jose). No Admin SDK and no secret service-account key are needed. Every user-scoped route checks that the token owner matches the `uid` it touches (`401` without a valid token, `403` for someone else's data).

**SSRF protection.** The public proxy (API Tester) and the Web Analyzer resolve DNS and reject private, loopback and link-local addresses. They validate **every redirect hop**, so a public URL can't bounce the server into its own network.

**Firestore security rules.** Each user can read and write only their own documents ([`firestore.rules`](firestore.rules)).

**Performance with video wallpapers.** Profiled with Chrome DevTools on a 1280×1024 H.264 background:

| Scenario | Before | After |
| --- | --- | --- |
| Main thread, idle | 3.3% | **0.3%** |
| Whole browser, settings gallery open | 34% CPU | **18% CPU** |

How:

- **Clocks:** 16 one-second intervals were re-rendering the toolbar and every task. Clocks are now isolated components, and the schedule only mounts when it's used.
- **Video:** removed a full-screen CSS filter that the GPU recomputed on every frame. The wallpaper pauses when the tab is hidden.
- **Gallery previews:** they load only metadata and play on hover, instead of auto-playing six videos at once.

**Resilience.** Each tool card is wrapped in an error boundary, so one tool crashing shows a retry card instead of taking down the workspace.

**Design system.** A small CSS layer (`ft-card`, `ft-tool`, `ft-title`…) driven by CSS variables gives the whole app a consistent HUD look:

- it follows the user's theme;
- animates only `transform` and `opacity`;
- avoids `backdrop-filter` over video;
- respects `prefers-reduced-motion`.

**Input that feels native.** Horizontal boards tell a trackpad from a mouse wheel: trackpad gestures keep native momentum and scroll 1:1, while mouse wheels get smooth, larger steps.

## Tech stack

- **Framework:** Next.js 16 (App Router, Turbopack), React 19
- **State:** Zustand (persisted locally for guests, synced with Firestore for users)
- **Auth & data:** Firebase Authentication (email with verification, Google, GitHub) and Cloud Firestore
- **Storage & media:** Cloudflare R2 (S3 API, presigned uploads); video editing in the browser with Mediabunny (WebCodecs)
- **UI:** Tailwind CSS, Radix UI primitives, Framer Motion, dnd-kit, Tabler and Lucide icons, Geist fonts

## Getting started

```bash
git clone https://github.com/DiegoPowerDev/FastTools.git
cd FastTools
npm install
cp .env.example .env.local   # then fill in your keys
npm run dev
```

Open <http://localhost:3000>. Guest mode works with only the Firebase variables; uploads need R2. The video trimmer runs entirely in the browser (Mediabunny + WebCodecs) and needs no keys.

| Variable | Used for |
| --- | --- |
| `NEXT_PUBLIC_FIREBASE_*` | Firebase Auth and Firestore (client config) |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_PUBLIC_URL` | Image and wallpaper storage, temporary PDF files |

Deploy the security rules with the Firebase console, or with `firebase deploy --only firestore:rules`.

## Project structure

```text
src/
├── app/                 # Next.js routes: / (guest), /welcome (signed in), /api/*
├── components/
│   ├── <tool>/          # one folder per tool
│   ├── tables/          # the workspace grid (guest & user)
│   ├── toolbars/        # header + toolbar with drag and drop
│   ├── onboarding/      # first-visit welcome and empty states
│   └── ui/              # shared primitives (button, input, dialog…)
├── store/               # Zustand stores, defaults and data migrations
├── lib/                 # authFetch, server auth, SSRF-safe fetch
└── hooks/               # useClock, useHorizontalWheel
```

## Author

Designed and developed by **Diego Torres** — [portfolio](https://diegotorres-portfoliodev.vercel.app) · [GitHub](https://github.com/DiegoPowerDev)
