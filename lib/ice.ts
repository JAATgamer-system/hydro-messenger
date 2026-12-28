'use client';
/** ICE server resolution: STUN always; TURN when the server has one configured.
 *  The /api/ice-servers route reads runtime env (TURN_URLS/TURN_USERNAME/TURN_CREDENTIAL
 *  or METERED_API_KEY) so enabling a relay later = set one env var, no redeploy. */

const STUN: RTCIceServer[] = [{
  urls: [
    'stun:stun.l.google.com:19302',
    'stun:stun1.l.google.com:19302',
    'stun:global.stun.twilio.com:3478',
  ],
}];

let cache: { at: number; servers: RTCIceServer[] } | null = null;
let relayOn: boolean | null = null;

/** true when the server handed out a TURN relay (Metered / static TURN) */
export function relayEnabled(): boolean | null { return relayOn; }

export async function getIceServers(): Promise<RTCIceServer[]> {
  if (cache && Date.now() - cache.at < 5 * 60_000) return cache.servers;
  let turn: RTCIceServer[] = [];
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 3000);
    const r = await fetch('/api/ice-servers', { signal: ctl.signal, cache: 'no-store' });
    clearTimeout(t);
    if (r.ok) {
      const j = await r.json();
      if (Array.isArray(j.iceServers)) turn = j.iceServers;
      relayOn = !!j.relay;
    }
  } catch { /* offline / slow — STUN-only is still a valid config */ }
  const servers = turn.length ? [...STUN, ...turn] : STUN;
  cache = { at: Date.now(), servers };
  return servers;
}
