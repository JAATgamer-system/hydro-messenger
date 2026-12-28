import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Returns the full ICE config: { iceServers, relay }.
 *  TURN relay is enabled by any of:
 *    TURN_URLS (comma list) + TURN_USERNAME + TURN_CREDENTIAL        — static relay
 *    METERED_TURN_URL (full credentials URL incl. ?apiKey=…)         — Metered REST
 *    METERED_DOMAIN (<app>.metered.live) + METERED_API_KEY           — Metered REST
 *  Otherwise returns STUN-only with relay:false (works on most home/mobile
 *  networks; strict NAT / some mobile carriers need a relay). */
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
      { iceServers: [...stun, { urls: urls.split(',').map((s) => s.trim()).filter(Boolean), username: user, credential: cred }], relay: true },
      { headers: { 'Cache-Control': 'public, max-age=300' } },
    );
  }

  // Metered TURN (credential-scoped key — safe, read-only):
  //   METERED_TURN_URL = full "https://<app>.metered.live/api/v1/turn/credentials?apiKey=…"  or
  //   METERED_DOMAIN   = "<app>" | "<app>.metered.live"  +  METERED_API_KEY
  const key = (process.env.METERED_API_KEY || '').trim();
  const dom = (process.env.METERED_DOMAIN || '').trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  let meteredUrl = (process.env.METERED_TURN_URL || '').trim();
  if (!meteredUrl && key && dom) {
    const host = dom.includes('.') ? dom : `${dom}.metered.live`;
    meteredUrl = `https://${host}/api/v1/turn/credentials?apiKey=${encodeURIComponent(key)}`;
  }
  if (meteredUrl) {
    try {
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), 4000);
      const r = await fetch(meteredUrl, { signal: ctl.signal, cache: 'no-store' });
      clearTimeout(t);
      const j = await r.json();
      const list: RTCIceServer[] = Array.isArray(j) ? j : (Array.isArray(j?.iceServers) ? j.iceServers : []);
      const relays = list.filter((x) => x && x.urls && x.username && x.credential);
      if (r.ok && relays.length) {
        return NextResponse.json(
          { iceServers: [...stun, ...relays], relay: true },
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
