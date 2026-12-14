import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Returns the TURN portion of the ICE config (STUN is compiled into the client).
 *  Enabled by either:
 *    TURN_URLS (comma list) + TURN_USERNAME + TURN_CREDENTIAL   — static relay, or
 *    METERED_API_KEY                                           — Metered/OpenRelay REST
 *  Otherwise returns STUN-only (works on most home/mobile networks). */
export async function GET() {
  const stun: RTCIceServer[] = [{
    urls: [
      'stun:stun.l.google.com:19302',
      'stun:stun1.l.google.com:19302',
      'stun:global.stun.twilio.com:3478',
    ],
  }];

  const urls = (process.env.TURN_URLS || '').trim();
  const user = (process.env.TURN_USERNAME || '').trim();
  const cred = (process.env.TURN_CREDENTIAL || '').trim();
  if (urls && user && cred) {
    return NextResponse.json(
      { iceServers: [...stun, { urls: urls.split(',').map((s) => s.trim()).filter(Boolean), username: user, credential: cred }] },
      { headers: { 'Cache-Control': 'public, max-age=300' } },
    );
  }

  const key = (process.env.METERED_API_KEY || '').trim();
  if (key) {
    try {
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), 4000);
      const r = await fetch(`https://api.metered.ca/v1/turn/credentials?apiKey=${encodeURIComponent(key)}`, { signal: ctl.signal });
      clearTimeout(t);
      const j = await r.json();
      if (Array.isArray(j.iceServers) && j.iceServers.length) {
        return NextResponse.json(
          { iceServers: [...stun, ...j.iceServers] },
          { headers: { 'Cache-Control': 'public, max-age=120' } },
        );
      }
    } catch { /* fall through to STUN-only */ }
  }

  return NextResponse.json(
    { iceServers: stun },
    { headers: { 'Cache-Control': 'public, max-age=300' } },
  );
}
