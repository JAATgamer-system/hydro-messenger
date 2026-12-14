<div align="center">

# 💧 Hydro

### Private, real-time messenger — with production-grade calling

[![version](https://img.shields.io/badge/version-5.1.0-22d3ee?style=flat-square&labelColor=12314f)](https://neon-messenger-seven.vercel.app)
[![Next.js](https://img.shields.io/badge/Next.js-14.2-000000?style=flat-square&logo=next.js&logoColor=white)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.5-3178c6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%C2%B7%20Realtime%20%C2%B7%20RLS-3fcf8e?style=flat-square&logo=supabase&logoColor=white)](https://supabase.com)
[![WebRTC](https://img.shields.io/badge/WebRTC-peer--to--peer-ff6b35?style=flat-square&logo=webrtc&logoColor=white)](https://webrtc.org)
[![license](https://img.shields.io/badge/license-MIT-22d3ee?style=flat-square&labelColor=12314f)](LICENSE)
[![tests](https://img.shields.io/badge/tests-17%20suites%20%E2%9C%93%20355%20asserts-34d399?style=flat-square&labelColor=12314f)](#-testing)

**Live now → [neon-messenger-seven.vercel.app](https://neon-messenger-seven.vercel.app)**

<img src="docs/screenshots/desktop.png" alt="Hydro desktop" width="920">

</div>

---

## ✨ What's inside

| | Feature | Highlights |
|---|---|---|
| 💬 | **Real-time chat** | Messages, replies, reactions, forwards, edits, pins, stars, typing indicators, read receipts, drafts, search |
| 📞 | **Voice & video calling** | True WebRTC peer-to-peer, ringback/ringtone/end tones, busy & missed & declined flows |
| 👥 | **Group calls** | Mesh calls up to 8, live quality meter, camera switch, speaker routing, ICE-restart reconnect |
| 🔔 | **Closed-app ringing** | Web Push with **Accept / Decline** actions — rings even with the app fully closed |
| 🎨 | **Liquid Glass UI** | Azure light/dark/gold themes, springy motion, parallax depth, reduced-motion support |
| 🔐 | **Privacy first** | Postgres Row-Level Security on **every** table, membership-enforced queries, no service-role in the client |
| 📱 | **Responsive** | Desktop three-pane layout that collapses into a native-feeling mobile flow |
| 🌐 | **Self-hostable** | One Next.js app + one Supabase project — no other servers |

## 📸 Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/conversation.png" alt="Conversation"><br><sub>Conversation — glass surfaces, replies & reactions</sub></td>
    <td width="50%"><img src="docs/screenshots/group-chat.png" alt="Group chat"><br><sub>Groups with voice & video call buttons</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/settings.png" alt="Settings"><br><sub>Settings — notifications, sound, appearance</sub></td>
    <td><img src="docs/screenshots/dark-theme.png" alt="Dark theme"><br><sub>Dark theme</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/mobile.png" alt="Mobile"><br><sub>Mobile layout</sub></td>
    <td><img src="docs/screenshots/auth.png" alt="Auth"><br><sub>Sign-in & sign-up</sub></td>
  </tr>
</table>

## 🛠 Tech stack

```
Frontend   Next.js 14 (App Router) · React 18 · TypeScript · hand-rolled CSS design system
Backend    Supabase — Postgres + RLS, Realtime channels, Auth, Storage, Edge Functions (Deno)
Calling    WebRTC (mesh P2P) · STUN always, TURN pluggable via env · getStats quality HUD
Push       Web Push + VAPID · service-worker Accept/Decline actions · notify-call Edge Function
Deploy     Vercel (production alias, preview deploys) · GitHub-ready repository
```

### Calling architecture at a glance

```text
 caller app ──insert──▶ calls row ──realtime──▶ callee app rings (in-app + OS)
      │                                          │
      └──▶ notify-call Edge Function ──Web Push──┘   (works with app CLOSED)
                │                                      Accept / Decline
                └──45s──▶ status-guarded "missed" + system note (single writer)

 media path:  A ◀──────── WebRTC mesh (STUN / optional TURN) ────────▶ B
              └── group: every peer meshed via rtc-group-<callId> broadcast ──▶ C …
```

## 🚀 Quickstart

```bash
git clone <your-repo-url> && cd hydro
npm install
```

Create `.env.local`:

```env
NEXT_PUBLIC_SUPABASE_URL=your-project-url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
# optional: TURN relay for restrictive networks (runtime-pluggable)
# TURN_URLS=turn:relay.example.com:3478
# TURN_USERNAME=…
# TURN_CREDENTIAL=…
```

```bash
npm run dev        # http://localhost:3000
npm run build      # production build (tsc-clean)
```

> The Supabase schema (tables, RLS policies, `call_participants`, `push_subscriptions`,
> edge function `notify-call`) is described in the release notes inside the project wiki.

## 🧪 Testing

The repo ships with a Playwright battery that runs against a production build:

| Suite | Asserts | Covers |
|---|---|---|
| `call-e2e` | 10 ✅ | full WebRTC handshake, accept/decline, summaries |
| `group-call-e2e` | 16 ✅ | 3-user mesh, ring all, leave/last-leaver semantics |
| `call-extras-e2e` | 15 ✅ | quality HUD, switch camera, speaker routing |
| `notify-call-e2e` | 10 ✅ | edge function45 s flow, single-writer missed notes |
| `push-e2e` | 8 ✅ | subscription lifecycle in `push_subscriptions` |
| +12 more suites | 296 ✅ | auth, RLS, notifications, settings, UI, upgrade flows |

**Last full run: 17/17 suites green — 355 assertions, 0 failures.**

## 🔐 Security model

- **RLS everywhere** — the anon key in the browser can only ever see rows the signed-in
  user is a member of; membership is enforced in Postgres, not in app code.
- The `notify-call` Edge Function validates the caller's JWT, verifies call ownership,
  and resolves push targets through a `SECURITY DEFINER` RPC — no service key in the client.
- Push subscriptions are row-locked to their owner; VAPID private keys live only in
  Edge Function secrets.

## 📄 License

[MIT](LICENSE) — do whatever, credit appreciated.

<div align="center"><sub>Built with Next.js, Supabase and WebRTC · © 2026 Hydro</sub></div>
