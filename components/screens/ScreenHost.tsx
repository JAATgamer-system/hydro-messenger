'use client';
import React, { useEffect } from 'react';
import { useApp } from '../../lib/store';
import { ArrowLeft, X } from '../Icons';
import { APP_VERSION } from '../../lib/version';
import {
  NotificationsScreen, PrivacyScreen, AppearanceScreen, LanguageScreen,
  StorageScreen, ShortcutsScreen, SessionsScreen, HelpScreen, AboutScreen,
  ChangePasswordScreen, DeleteAccountScreen, EditProfileScreen,
  VoiceVideoScreen,
} from './SettingsScreens';
import { ArchivedScreen, StarredScreen, BlockedScreen, NewChatScreen } from './ChatScreens';

const TITLES: Record<string, string> = {
  notifications: 'Notifications',
  privacy: 'Privacy & safety',
  appearance: 'Appearance',
  language: 'Language',
  storage: 'Storage and data',
  shortcuts: 'Keyboard shortcuts',
  sessions: 'Active sessions',
  help: 'Help and FAQ',
  about: 'About Hydro',
  password: 'Change password',
  'delete-account': 'Delete account',
  'edit-profile': 'Edit profile',
  'voice-video': 'Voice and video',
  archived: 'Archived chats',
  starred: 'Starred messages',
  blocked: 'Blocked users',
  'new-chat': 'New chat',
};

function Body({ id, data }: { id: string; data?: unknown }) {
  switch (id) {
    case 'notifications': return <NotificationsScreen />;
    case 'privacy': return <PrivacyScreen />;
    case 'appearance': return <AppearanceScreen />;
    case 'language': return <LanguageScreen />;
    case 'storage': return <StorageScreen />;
    case 'shortcuts': return <ShortcutsScreen />;
    case 'sessions': return <SessionsScreen />;
    case 'help': return <HelpScreen />;
    case 'about': return <AboutScreen />;
    case 'password': return <ChangePasswordScreen />;
    case 'delete-account': return <DeleteAccountScreen />;
    case 'edit-profile': return <EditProfileScreen />;
    case 'voice-video': return <VoiceVideoScreen />;
    case 'archived': return <ArchivedScreen />;
    case 'starred': return <StarredScreen />;
    case 'blocked': return <BlockedScreen />;
    case 'new-chat': return <NewChatScreen />;
    default: return <div style={{ padding: 24, color: 'var(--z-muted)' }}>Unknown screen</div>;
  }
}

/** Full-screen slide-over host for all secondary UIs. */
export default function ScreenHost() {
  const { screen, closeScreen, t } = useApp();

  useEffect(() => {
    if (!screen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      closeScreen();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen, closeScreen]);

  if (!screen) return null;
  const title = TITLES[screen.id] || screen.id;

  return (
    <div className="z-screen-host" role="dialog" aria-modal="true" aria-label={title}>
      <div className="z-screen-backdrop" onClick={closeScreen} />
      <div className="z-screen-panel">
        <header className="z-screen-head">
          <button className="z-icon-btn" onClick={closeScreen} aria-label="Back">
            <ArrowLeft size={20} />
          </button>
          <h2>{title}</h2>
          <button className="z-icon-btn" onClick={closeScreen} aria-label="Close">
            <X size={19} />
          </button>
        </header>
        <div className="z-screen-body">
          <Body id={screen.id} data={screen.data} />
        </div>
        <footer className="z-screen-foot">
          <span>{t('about')} · Hydro v{APP_VERSION}</span>
        </footer>
      </div>
    </div>
  );
}
