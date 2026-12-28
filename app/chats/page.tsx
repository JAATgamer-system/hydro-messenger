'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useApp } from '../../lib/store';
import Sidebar from '../../components/Sidebar';
import ChatArea from '../../components/ChatArea';
import IncomingCall from '../../components/IncomingCall';
import ActiveCallScreen from '../../components/ActiveCallScreen';
import CallMiniButton from '../../components/CallMiniButton';
import Toast from '../../components/Toast';
import UpdatePopup from '../../components/UpdatePopup';
import NotifyPrompt from '../../components/NotifyPrompt';
import ScreenHost from '../../components/screens/ScreenHost';
import ChatContextMenu from '../../components/ChatContextMenu';
import { CallSummaryModal } from '../../components/dialogs';
import MediaGuideDialog from '../../components/MediaGuideDialog';

export default function ChatsPage() {
  const { me, loading, activeChatId, incomingCall, activeCall, connStatus, callSummary, setCallSummary } = useApp();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    if (!me) router.replace('/auth');
  }, [me, loading, router]);

  // v5.4: minimise the call screen to a floating bubble (WhatsApp style)
  const [callMin, setCallMin] = useState(false);
  useEffect(() => { if (!activeCall) setCallMin(false); }, [activeCall]);
  useEffect(() => {
    const show = () => setCallMin(false);
    const hide = () => setCallMin(true);
    window.addEventListener('zangi-show-call', show);
    window.addEventListener('zangi-min-call', hide);
    return () => { window.removeEventListener('zangi-show-call', show); window.removeEventListener('zangi-min-call', hide); };
  }, []);

  if (loading || !me) {
    return (
      <div className="z-loading-screen">
        <div className="z-spinner" />
      </div>
    );
  }

  return (
    <>
      <div className={`z-app${activeChatId ? ' chat-open' : ''}`}>
        <Sidebar />
        <ChatArea />
      </div>
      <ChatContextMenu />
      <ScreenHost />
      {callSummary && (
        <CallSummaryModal
          summary={callSummary}
          onClose={() => setCallSummary(null)}
        />
      )}
      <MediaGuideDialog />
      {incomingCall && !activeCall && <IncomingCall />}
      {activeCall && <ActiveCallScreen minimized={callMin} onMinimize={() => setCallMin(true)} />}
      {activeCall && callMin && <CallMiniButton onRestore={() => setCallMin(false)} />}
      <Toast />
      {connStatus !== 'ok' && (
        <div className="z-conn-banner" role="status">
          <span className="z-conn-dot" />
          Connection lost — trying to reconnect…
        </div>
      )}
      <UpdatePopup />
      <NotifyPrompt />
    </>
  );
}
