'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useApp } from '../../lib/store';
import AuthScreen from '../../components/AuthScreen';

export default function AuthPage() {
  const { me, loading } = useApp();
  const router = useRouter();

  useEffect(() => {
    if (!loading && me) router.replace('/chats');
  }, [loading, me, router]);

  if (loading) {
    return (
      <div className="z-loading-screen">
        <div className="z-spinner" />
      </div>
    );
  }
  if (me) {
    return (
      <div className="z-loading-screen">
        <div className="z-spinner" />
        <div style={{ fontSize: 13 }}>Redirecting…</div>
      </div>
    );
  }
  return <AuthScreen />;
}
