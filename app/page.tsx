'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useApp } from '../lib/store';

export default function Home() {
  const { me, loading } = useApp();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    router.replace(me ? '/chats' : '/auth');
  }, [me, loading, router]);

  return (
    <div className="z-loading-screen">
      <div className="z-spinner" />
      <div style={{ fontSize: 13 }}>Loading Hydro…</div>
    </div>
  );
}
