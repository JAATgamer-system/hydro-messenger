import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** VAPID public key for Web Push (private key lives as an edge-function secret). */
export async function GET() {
  const pub = (process.env.VAPID_PUBLIC_KEY || '').trim();
  if (!pub) return NextResponse.json({ key: null }, { headers: { 'Cache-Control': 'public, max-age=300' } });
  return NextResponse.json({ key: pub }, { headers: { 'Cache-Control': 'public, max-age=300' } });
}
