<div align="center">

<img src="docs/banner.svg" alt="Hydro — Private Messenger" width="100%">

[![CI](https://github.com/JAATgamer-system/hydro-messenger/actions/workflows/ci.yml/badge.svg)](https://github.com/JAATgamer-system/hydro-messenger/actions/workflows/ci.yml)
[![version](https://img.shields.io/badge/version-5.1.0-22d3ee?style=flat-square&labelColor=12314f)](https://neon-messenger-seven.vercel.app)
[![Next.js](https://img.shields.io/badge/Next.js-14.2-000000?style=flat-square&logo=next.js&logoColor=white)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.5-3178c6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%C2%B7%20Realtime%20%C2%B7%20RLS-3fcf8e?style=flat-square&logo=supabase&logoColor=white)](https://supabase.com)
[![WebRTC](https://img.shields.io/badge/WebRTC-peer--to--peer-ff6b35?style=flat-square&logo=webrtc&logoColor=white)](https://webrtc.org)
[![license](https://img.shields.io/badge/license-MIT-22d3ee?style=flat-square&labelColor=12314f)](LICENSE)
[![tests](https://img.shields.io/badge/tests-17%20suites%20%E2%9C%93%20355%20asserts-34d399?style=flat-square&labelColor=12314f)](#-testing)

**🌐 Live demo → [neon-messenger-seven.vercel.app](https://neon-messenger-seven.vercel.app)**

<img src="docs/screenshots/tour.gif" alt="Hydro product tour" width="920">

<sub><b>Hydro in motion</b> — sign in → live chat → send → theme switch → group call ready</sub>

</div>

---

## 🧭 Contents

- [✨ Features](#-features)
- [📸 Screenshots](#-screenshots)
- [🛠 Tech stack](#-tech-stack)
- [🏗 Architecture](#-architecture)
- [🚀 Quickstart](#-quickstart)
- [🧪 Testing](#-testing)
- [🔐 Security](#-security)
- [📄 License](#-license)

---

## ✨ Features

<table>
  <tr>
    <td width="50%" valign="top">

### 💬 Real-time chat
Messages · replies · reactions · forwards · edits · pins · stars · typing indicators · read receipts · drafts · in-chat search

### 📞 Voice & video calls
True WebRTC peer-to-peer media, ringback/ringtone/end tones, busy / missed / declined flows, call summaries

### 👥 Group calls
Mesh calls up to **8 people**, live quality meter *(Good / Fair / Weak)*, switch camera, speaker routing, ICE-restart reconnect

    </td>
    <td width="50%" valign="top">

### 🔔 Closed-app ringing
Web Push with **Accept / Decline** actions — rings even when Hydro is fully closed, then leaves a system note if unanswered

### 🎨 Liquid Glass UI
Azure light / dark / gold themes, springy motion, parallax depth, animated aurora — all respecting `prefers-reduced-motion`

### 🔐 Privacy first
Postgres **Row-Level Security on every table**, membership-enforced queries, SECURITY DEFINER push RPC — the anon key never sees more than it should

    </td>
  </tr>
</table>

---

## 📸 Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/desktop.png" alt="Desktop"><br><sub><b>Desktop</b> — three-pane glass layout</sub></td>
    <td width="50%"><img src="docs/screenshots/conversation.png" alt="Conversation"><br><sub><b>Conversation</b> — replies, reactions, aurora wallpaper</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/group-chat.png" alt="Group chat"><br><sub><b>Groups</b> — voice & video call buttons built in</sub></td>
    <td><img src="docs/screenshots/dark-theme.png" alt="Dark theme"><br><sub><b>Dark theme</b> — easy on the eyes</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/settings.png" alt="Settings"><br><sub><b>Settings</b> — notifications, sound, appearance</sub></td>
    <td><img src="docs/screenshots/mobile.png" alt="Mobile"><br><sub><b>Mobile</b> — native-feeling responsive flow</sub></td>
  </tr>
</table>

---

## 🛠 Tech stack

| Layer | Choice |
|---|---|
| **Frontend** | Next.js 14 (App Router) · React 18 · TypeScript · hand-rolled CSS design system (no UI kit) |
| **Backend** | Supabase — Postgres + RLS, Realtime channels, Auth, Storage, Edge Functions (Deno) |
| **Calling** | WebRTC mesh · STUN always · TURN pluggable via env · `getStats()` quality HUD |
| **Push** | Web Push + VAPID · service-worker Accept/Decline · `notify-call` Edge Function |
| **Deploy** | Vercel · GitHub Actions CI (type-check + production build on every push) |

---

## 🏗 Architecture

```text
 caller app ──insert──▶ calls row ──realtime──▶ callee app rings (in-app + OS)
      │                                          │
      └──▶ notify-call Edge Function ──Web Push──┘   (works with app CLOSED)
                │                                      Accept / Decline
                └──45s──▶ status-guarded "missed" + system note (single writer)

 media path:  A ◀──────── WebRTC mesh (STUN / optional TURN) ────────▶ B
              └── group: every peer meshed via rtc-group-<callId> broadcast ──▶ C …
```

---

## 🚀 Quickstart

```bash
git clone https://github.com/JAATgamer-system/hydro-messenger.git
cd hydro-messenger
npm install
```

Create `.env.local`:

```env
NEXT_PUBLIC_SUPABASE_URL=your-project-url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key

# optional — TURN relay for restrictive networks (read at runtime, no redeploy)
# TURN_URLS=turn:relay.example.com:3478
# TURN_USERNAME=…
# TURN_CREDENTIAL=…
```

```bash
npm run dev        # http://localhost:3000
npm run build      # production build (tsc-clean)
```

---

## 🧪 Testing

A Playwright battery runs against a **production build** — last full run: **17/17 suites green · 355 assertions · 0 failures**.

| Suite | ✅ | Covers |
|---|---:|---|
| `call-e2e` | 10 | full WebRTC handshake, accept/decline, summaries |
| `group-call-e2e` | 16 | 3-user mesh, ring all, leave / last-leaver semantics |
| `call-extras-e2e` | 15 | quality HUD, switch camera, speaker routing |
| `notify-call-e2e` | 10 | Edge Function 45 s flow, single-writer missed notes |
| `push-e2e` | 8 | subscription lifecycle in `push_subscriptions` |
| +12 more suites | 296 | auth, RLS, notifications, settings, UI, upgrade flows |

Every push to `main` re-verifies the build via **GitHub Actions** → badge above stays honest.

---

## 🔐 Security

- **RLS everywhere** — the browser's anon key can only ever read rows the signed-in user is a member of; membership is enforced in Postgres, not app code.
- **`notify-call`** validates the caller's JWT, verifies call ownership, and resolves push targets through a `SECURITY DEFINER` RPC — no service-role key ever reaches the client.
- **Push subscriptions** are row-locked to their owner; the VAPID private key lives only in Edge Function secrets.

---

## 📄 License

[MIT](LICENSE) — do whatever, credit appreciated.

<div align="center">
<br>

**⭐ If you like it, star the repo — it helps a lot!**

<sub>Built with Next.js, Supabase & WebRTC · © 2026 Hydro</sub>
</div>
