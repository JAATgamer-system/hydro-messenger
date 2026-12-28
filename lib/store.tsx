'use client';
import React, { createContext, useContext, useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { supabase } from './supabase';
import {
  Profile, Chat, Message, ChatListItem, Contact, Call, IncomingCall, ActiveCall, Status, CallQuality,
} from './types';
import { getIceServers } from './ice';
import { generateHydroNumber, uid, escapeRegExp, formatCallDuration } from './utils';
import { translate, Lang } from './i18n';
import { startRing, stopRing, startRingback, stopRingback, playMsg, playEnd, armAudioUnlock } from './sfx';

/** one-time service-worker hook */
let swHooked = false;
/** peers whose initial offer is done — only they may renegotiate (ICE restart) */
const renegotiationReady = new WeakSet<RTCPeerConnection>();

export interface Prefs {
  notifications: boolean;
  sound: boolean;
  ringtone: boolean;
  vibrate: boolean;
  previews: boolean;
  readReceipts: boolean;
  typing: boolean;
  lastSeen: boolean;
  fontSize: 'sm' | 'md' | 'lg';
  saveData: boolean;
  autoDownload: boolean;
}

/** Android/iOS permission-failure guidance shown instead of a dead-end toast. */
export interface MediaGuideState { video: boolean; name: string; inApp: boolean; }

const DEFAULT_PREFS: Prefs = {
  notifications: true, sound: true, ringtone: true, vibrate: true, previews: true,
  readReceipts: true, typing: true, lastSeen: true,
  fontSize: 'md', saveData: false, autoDownload: true,
};

function loadPrefs(): Prefs {
  if (typeof window === 'undefined') return DEFAULT_PREFS;
  try {
    const raw = localStorage.getItem('zangi-prefs');
    return raw ? { ...DEFAULT_PREFS, ...JSON.parse(raw) } : DEFAULT_PREFS;
  } catch { return DEFAULT_PREFS; }
}

interface AppState {
  me: Profile | null;
  loading: boolean;
  chats: ChatListItem[];
  contacts: Contact[];
  contactProfiles: Record<string, Profile>;
  profilesCache: Record<string, Profile>;
  messages: Message[] | null;
  messagesChatId: string | null;
  activeChatId: string | null;
  onlineMap: Record<string, boolean>;
  lastSeenMap: Record<string, string>;
  readingChatId: string | null;
  messageReads: Record<string, string[]>;
  messageDeliveries: Record<string, string[]>;
  queuedIds: string[];
  connStatus: 'ok' | 'reconnecting';
  uploading: string | null;
  screen: { id: string; data?: unknown } | null;
  openScreen: (id: string, data?: unknown) => void;
  closeScreen: () => void;
  prefs: Prefs;
  setPref: (key: keyof Prefs, value: Prefs[keyof Prefs]) => void;
  theme: 'light' | 'dark' | 'system' | 'gold';
  setTheme: (t: 'light' | 'dark' | 'system' | 'gold') => void;
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (key: string) => string;
  archiveChat: (chatId: string, archived: boolean) => Promise<void>;
  callSummary: { name: string; type: 'voice' | 'video'; status: string; seconds: number } | null;
  mediaGuide: MediaGuideState | null;
  setCallSummary: (v: { name: string; type: 'voice' | 'video'; status: string; seconds: number } | null) => void;
  toggleStarMessage: (m: Message) => Promise<void>;
  togglePinMessage: (m: Message) => Promise<void>;
  setChatMute: (chatId: string, expiresAt: string | null) => Promise<void>;
  deleteAccount: () => Promise<boolean>;
  typingMap: Record<string, Record<string, number>>;
  pendingForward: Message | null;
  statuses: Status[];
  calls: Call[];
  incomingCall: IncomingCall | null;
  activeCall: ActiveCall | null;
  inCallPeerId: string | null;
  searchResults: { users: Profile[]; query: string };
  toast: string | null;

  setMe: (p: Profile | null) => void;
  signIn: (username: string, password: string) => Promise<{ error: string | null }>;
  signUp: (data: { username: string; displayName: string; password: string; about: string }) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  refreshMe: () => Promise<void>;
  updateProfile: (patch: Partial<Profile>) => Promise<void>;
  refreshChats: () => Promise<void>;
  setActiveChat: (chatId: string | null) => void;
  openChatWith: (userId: string) => Promise<string | null>;
  loadMoreMessages: () => Promise<void>;
  sendMessage: (chatId: string, content: string, opts?: { replyTo?: string; type?: Message['type']; forwardedFrom?: string; tmpId?: string; skipOptimistic?: boolean; createdAt?: string }) => Promise<boolean>;
  sendFile: (chatId: string, file: File, replyTo?: string) => Promise<boolean>;
  markRead: (chatId: string) => void;
  sendTyping: (chatId: string) => void;
  editMessage: (messageId: string, content: string) => Promise<void>;
  forwardMessage: (chatId: string, src: Message) => Promise<void>;
  clearChat: (chatId: string) => Promise<void>;
  leaveGroup: (chatId: string) => Promise<void>;
  removeGroupMember: (chatId: string, userId: string) => Promise<void>;
  setPendingForward: (m: Message | null) => void;
  toggleReaction: (chatId: string, messageId: string, emoji: string) => Promise<void>;
  togglePin: (chatId: string) => Promise<void>;
  toggleMute: (chatId: string) => Promise<void>;
  deleteMessage: (messageId: string) => Promise<void>;
  createGroup: (name: string, memberIds: string[]) => Promise<string | null>;
  addGroupMembers: (chatId: string, userIds: string[]) => Promise<void>;
  setContactMute: (contactId: string, value: boolean) => Promise<void>;
  removeContact: (contactId: string) => Promise<void>;
  blockContact: (contactId: string, blocked: boolean) => Promise<void>;
  fetchProfile: (id: string) => Promise<Profile | null>;
  searchUsers: (query: string) => Promise<void>;
  clearSearch: () => void;
  refreshStatuses: () => Promise<void>;
  addStatus: (input: { mediaUrl: string | null; caption: string; type: 'text' | 'image' }) => Promise<void>;
  markStatusViewed: (statusId: string) => Promise<void>;
  refreshCalls: () => Promise<void>;
  startCall: (calleeId: string, type: 'voice' | 'video') => Promise<void>;
  answerCall: () => Promise<void>;
  rejectCall: () => Promise<void>;
  endCall: () => Promise<void>;
  startGroupCall: (chatId: string, type: 'voice' | 'video') => Promise<void>;
  switchCamera: () => Promise<void>;
  toggleSpeaker: () => Promise<void>;
  subscribePush: (enable: boolean) => Promise<boolean>;
  pushStatus: 'on' | 'off' | 'unsupported';
  mediaElRef: { current: HTMLMediaElement | null };
  groupPeers: Record<string, Profile>;
  rtc: {
    peer: RTCPeerConnection | null;
    localStream: MediaStream | null;
    remoteStream: MediaStream | null;
    micOn: boolean;
    camOn: boolean;
    elapsed: number;
    quality: CallQuality | null;
    groupStreams: Record<string, MediaStream>;
    /** v5.4 live call status: calling → ringing (callee device rang) → connecting → connected ⇄ reconnecting */
    phase?: 'calling' | 'ringing' | 'connecting' | 'connected' | 'reconnecting';
  };
  setRtcPatch: (patch: Partial<AppState['rtc']>) => void;
  /** v5.4: switch a 1:1 voice call to video mid-call (either side) */
  upgradeToVideo: () => Promise<void>;
  setToast: (t: string | null) => void;
  dismissMediaGuide: () => void;
  retryMediaGuide: () => Promise<void>;
}

/** A message waiting for the network to come back (offline queue). */
interface QueuedMsg {
  tmpId: string;
  chat_id: string;
  content: string;
  replyTo?: string;
  created_at: string;
}

const Ctx = createContext<AppState | null>(null);

const RT_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302', 'stun:global.stun.twilio.com:3478'] },
  ],
};

const MSG_PAGE = 30;

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [me, setMe] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [chats, setChats] = useState<ChatListItem[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [contactProfiles, setContactProfiles] = useState<Record<string, Profile>>({});
  const [profilesCache, setProfilesCache] = useState<Record<string, Profile>>({});
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [messagesChatId, setMessagesChatId] = useState<string | null>(null);
  const [activeChatId, setActiveChatIdState] = useState<string | null>(null);
  const [onlineMap, setOnlineMap] = useState<Record<string, boolean>>({});
  const [lastSeenMap, setLastSeenMap] = useState<Record<string, string>>({});
  const [readingChatId, setReadingChatId] = useState<string | null>(null);
  const [messageReads, setMessageReads] = useState<Record<string, string[]>>({});
  const [messageDeliveries, setMessageDeliveries] = useState<Record<string, string[]>>({});
  const [offlineQueue, setOfflineQueue] = useState<QueuedMsg[]>(() => {
    try {
      const raw = localStorage.getItem('zangi-offline-queue');
      const v = raw ? JSON.parse(raw) : [];
      return Array.isArray(v) ? (v as QueuedMsg[]) : [];
    } catch { return []; }
  });
  const offlineQueueRef = useRef<QueuedMsg[]>(offlineQueue);
  offlineQueueRef.current = offlineQueue;
  const queuedIds = offlineQueue.map((q) => q.tmpId);
  useEffect(() => {
    try { localStorage.setItem('zangi-offline-queue', JSON.stringify(offlineQueue)); } catch { /* ignore */ }
  }, [offlineQueue]);
  const [connStatus, setConnStatus] = useState<'ok' | 'reconnecting'>('ok');
  const [uploading, setUploading] = useState<string | null>(null);
  const [screen, setScreen] = useState<{ id: string; data?: unknown } | null>(null);
  const [callSummary, setCallSummary] = useState<{ name: string; type: 'voice' | 'video'; status: string; seconds: number } | null>(null);
  const [mediaGuide, setMediaGuide] = useState<MediaGuideState | null>(null);
  const [prefs, setPrefsState] = useState<Prefs>(loadPrefs);
  const [theme, setThemeState] = useState<'light' | 'dark' | 'system' | 'gold'>(() => {
    if (typeof window === 'undefined') return 'light';
    return (localStorage.getItem('zangi-theme') as 'light' | 'dark' | 'system' | 'gold') || 'light';
  });
  const [lang, setLangState] = useState<Lang>(() => {
    if (typeof window === 'undefined') return 'en';
    return (localStorage.getItem('zangi-lang') as Lang) || 'en';
  });
  const prefsRef = useRef<Prefs>(prefs);
  prefsRef.current = prefs;
  const [typingMap, setTypingMap] = useState<Record<string, Record<string, number>>>({});
  const [pendingForward, setPendingForward] = useState<Message | null>(null);
  const [statuses, setStatuses] = useState<Status[]>([]);
  const [calls, setCalls] = useState<Call[]>([]);
  const [incomingCall, setIncomingCall] = useState<IncomingCall | null>(null);
  const [activeCall, setActiveCall] = useState<ActiveCall | null>(null);
  const [inCallPeerId, setInCallPeerId] = useState<string | null>(null);
  const [searchResults, setSearchResults] = useState<{ users: Profile[]; query: string }>({ users: [], query: '' });
  const [toast, setToast] = useState<string | null>(null);
  const [rtc, setRtc] = useState<AppState['rtc']>({
    peer: null,
    localStream: null,
    remoteStream: null,
    micOn: true,
    camOn: true,
    elapsed: 0,
    quality: null,
    groupStreams: {},
  });
  const [groupPeers, setGroupPeers] = useState<Record<string, Profile>>({});
  const [pushStatus, setPushStatus] = useState<'on' | 'off' | 'unsupported'>('off');
  const mediaElRef = useRef<HTMLMediaElement | null>(null);

  const meRef = useRef<Profile | null>(null);
  const activeChatRef = useRef<string | null>(null);
  const readChatRef = useRef<string | null>(null);
  const incomingRef = useRef<IncomingCall | null>(null);
  const inCallRef = useRef<string | null>(null);
  const signalChannelRef = useRef<string | null>(null); // rtc-signal-<callId>
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]); // ICE arriving before the callee accepts
  const groupPcsRef = useRef<Map<string, RTCPeerConnection>>(new Map()); // group-call mesh, keyed by userId
  const groupChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const groupCallIdRef = useRef<string | null>(null);
  const groupPendingIceRef = useRef<{ from: string; candidate: RTCIceCandidateInit }[]>([]);
  const iceBufRef = useRef<Record<string, RTCIceCandidateInit[]>>({});
  const iceFlushTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const qualityTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const qualityPrevRef = useRef<{ at: number; loss: number; recv: number; bin: number; bout: number } | null>(null);
  const lastIceRestartRef = useRef(0);
  const activeCallRef = useRef<any>(null); // mirror for realtime handlers (effect deps = [me.id] only)
  const rtcRef = useRef<any>(null);
  const finishingRef = useRef(false); // one finishCall at a time
  const mediaIntentRef = useRef<{ kind: 'out'; calleeId: string; type: 'voice' | 'video' } | { kind: 'in' } | null>(null); // pending call whose mic/camera was blocked
  const callSignalRef = useRef<any>(null); // callee-side realtime channel
  const channelsRef = useRef<ReturnType<typeof supabase.channel>[]>([]);
  const chatsRef = useRef<ChatListItem[]>([]);
  const profilesCacheRef = useRef<Record<string, Profile>>({});
  const rtcStateRef = useRef({ peer: null as RTCPeerConnection | null, localStream: null as MediaStream | null });
  const elapsedTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  meRef.current = me;
  activeChatRef.current = activeChatId;
  readChatRef.current = readingChatId;
  incomingRef.current = incomingCall;
  inCallRef.current = inCallPeerId;
  activeCallRef.current = activeCall;
  rtcRef.current = rtc;
  chatsRef.current = chats;
  profilesCacheRef.current = profilesCache;

  const showToast = useCallback((t: string | null) => {
    setToast(t);
    if (t) setTimeout(() => setToast((cur) => (cur === t ? null : cur)), 2600);
  }, []);

  /* ---------------------------------------------------------------- profiles */
  const cacheProfiles = useCallback((list: (Profile | null | undefined)[]) => {
    const updates: Record<string, Profile> = {};
    for (const p of list) {
      if (p && !updates[p.id]) updates[p.id] = p;
    }
    if (!Object.keys(updates).length) return;
    setProfilesCache((prev) => ({ ...prev, ...updates }));
  }, []);

  const fetchProfile = useCallback(async (id: string): Promise<Profile | null> => {
    if (profilesCacheRef.current[id]) return profilesCacheRef.current[id];
    const { data } = await supabase.from('profiles').select('*').eq('id', id).maybeSingle();
    if (data) {
      setProfilesCache((prev) => ({ ...prev, [data.id]: data }));
    }
    return data as Profile | null;
  }, []);

  /* ------------------------------------------------------------------- auth */
  const loadProfileFor = useCallback(async (userId: string): Promise<Profile> => {
    let { data: prof } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
    if (!prof) {
      const num = generateHydroNumber();
      const { data: created } = await supabase
        .from('profiles')
        .insert({ id: userId, zangi_number: num, display_name: 'Hydro User', username: null, bio: '' })
        .select()
        .single();
      prof = created;
    }
    setProfilesCache((prev) => ({ ...prev, [userId]: prof! }));
    setMe(prof as Profile);
    return prof as Profile;
  }, []);

  const refreshMe = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setMe(null); return; }
    await loadProfileFor(user.id);
  }, [loadProfileFor]);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (session?.user) {
        await loadProfileFor(session.user.id);
      }
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      if (session?.user) {
        loadProfileFor(session.user.id);
      } else {
        setMe(null);
        setChats([]);
        setMessages(null);
        setActiveChatIdState(null);
      }
    });
    return () => sub.subscription.unsubscribe();
  }, [loadProfileFor]);

  const signUp = useCallback(async ({ username, displayName, password, about }: { username: string; displayName: string; password: string; about: string }) => {
    const uname = username.trim().toLowerCase();
    if (!/^[a-z0-9_]{3,24}$/.test(uname)) return { error: 'Username: 3-24 chars, a-z 0-9 _' };
    if (!displayName.trim()) return { error: 'Display name is required' };
    if (password.length < 6) return { error: 'Password must be at least 6 characters' };

    const { data: taken } = await supabase
      .from('profiles').select('id').eq('username', uname).maybeSingle();
    if (taken) return { error: 'This username is already taken' };

    const { data: auth, error } = await supabase.auth.signUp({
      email: `${uname}@hydro.app`,
      password,
      options: {
        data: {
          username: uname,
          display_name: displayName.trim(),
          about: about.trim(),
        },
      },
    });
    if (error) return { error: error.message };
    const userId = auth.user?.id;
    if (!userId) {
      // Supabase returns a user without session when the email already exists
      return { error: 'This account already exists — try signing in instead.' };
    }

    // The DB trigger already creates the profile from metadata; upsert so this
    // call always wins the race and never leaves a half-filled row.
    const num = generateHydroNumber();
    const { error: pErr } = await supabase.from('profiles').upsert({
      id: userId,
      zangi_number: num,
      username: uname,
      display_name: displayName.trim(),
      bio: about.trim(),
      about: about.trim(),
    }, { onConflict: 'id' });
    if (pErr && pErr.code !== '23505') return { error: pErr.message };

    const { data: sessData } = await supabase.auth.getSession();
    if (!sessData.session) {
      // No session after signup = this email already had an account.
      return { error: 'This account already exists — switch to Sign in.' };
    }
    await loadProfileFor(userId);
    return { error: null };
  }, [loadProfileFor]);

  const signIn = useCallback(async (username: string, password: string) => {
    const uname = username.trim().toLowerCase();
    if (!uname || !password) return { error: 'Enter username and password' };
    const { error } = await supabase.auth.signInWithPassword({
      email: `${uname}@hydro.app`,
      password,
    });
    if (error) {
      // give a precise message: unknown username vs wrong password
      const { data: prof } = await supabase
        .from('profiles').select('id').eq('username', uname).maybeSingle();
      if (!prof) return { error: 'No account found with this username' };
      return { error: 'Incorrect password' };
    }
    return { error: null };
  }, []);

  const signOut = useCallback(async () => {
    channelsRef.current.forEach((c) => supabase.removeChannel(c));
    channelsRef.current = [];
    Object.values(typingChannelsRef.current).forEach((c) => supabase.removeChannel(c).catch(() => {}));
    typingChannelsRef.current = {};
    await supabase.auth.signOut();
    setMe(null); setChats([]); setMessages(null); setContacts([]); setCalls([]);
    setActiveCall(null); setIncomingCall(null);
  }, []);

  const updateProfile = useCallback(async (patch: Partial<Profile>) => {
    if (!meRef.current) return;
    const { error } = await supabase.from('profiles').update(patch).eq('id', meRef.current.id);
    if (error) { showToast(error.message); return; }
    setMe((prev) => (prev ? { ...prev, ...patch } : prev));
    setProfilesCache((prev) => ({ ...prev, [meRef.current!.id]: { ...meRef.current!, ...patch } }));
    showToast('Saved');
  }, [showToast]);

  /* ------------------------------------------------------------------ chats */
  const chatsVersionRef = useRef(0);
  const pendingChatWithRef = useRef<Set<string>>(new Set()); // bumps on optimistic chat mutations so stale refreshes are dropped

  const refreshChats = useCallback(async () => {
    const user = meRef.current;
    if (!user) return;
    const chatsVer = chatsVersionRef.current;
    const [{ data: memberRows }, { data: chatRows }, { data: contactRows }] = await Promise.all([
      supabase.from('chat_members').select('*').eq('user_id', user.id),
      supabase.from('chats').select('*'),
      supabase.from('contacts').select('*').eq('user_id', user.id),
    ]);
    const members = (memberRows || []) as { chat_id: string; user_id: string; pinned: boolean; muted: boolean; role: string; last_read_at: string | null; cleared_at: string | null; archived: boolean; mute_expires_at: string | null }[];
    const chatIds = members.map((m) => m.chat_id);
    const filteredChats = ((chatRows || []) as Chat[]).filter((c) => chatIds.includes(c.id));
    // ALL members of my chats (RLS allows reading members of chats I belong to)
    const { data: allMemberRows } = chatIds.length
      ? await supabase.from('chat_members').select('chat_id, user_id').in('chat_id', chatIds)
      : { data: null as { chat_id: string; user_id: string }[] | null };
    const allMembers = (allMemberRows || []) as { chat_id: string; user_id: string }[];
    const ids = new Set<string>();
    filteredChats.forEach((c) => ids.add(c.id));
    allMembers.forEach((m) => { if (ids.has(m.chat_id)) ids.add(m.user_id); });
    const userIds = new Set<string>(ids);
    userIds.delete(user.id);

    const profilesList: (Profile | null)[] = [];
    const idArr = Array.from(userIds);
    for (let i = 0; i < idArr.length; i += 200) {
      const { data } = await supabase.from('profiles').select('*').in('id', idArr.slice(i, i + 200));
      (data || []).forEach((p) => profilesList.push(p as Profile));
    }
    cacheProfiles(profilesList);
    const pmap: Record<string, Profile> = {};
    profilesList.forEach((p) => { if (p) pmap[p.id] = p; });

    const lastMessages: Record<string, Message> = {};
    if (filteredChats.length) {
      const { data: lm } = await supabase
        .from('messages')
        .select('*')
        .in('chat_id', filteredChats.map((c) => c.id))
        .order('created_at', { ascending: false })
        .limit(200);
      (lm || []).forEach((m: Message) => {
        if (!lastMessages[m.chat_id]) lastMessages[m.chat_id] = m;
      });
    }

    // collapse accidental duplicate direct chats (same pair) into the newest one
    const seenPairs = new Set<string>();
    const dedupedChats = filteredChats.filter((chat) => {
      if (chat.type !== 'direct') return true;
      const mem = allMembers.filter((m) => m.chat_id === chat.id).map((m) => m.user_id).sort();
      if (mem.length !== 2) return true;
      const key = mem.join(':');
      if (seenPairs.has(key)) return false;
      seenPairs.add(key);
      return true;
    });

    const items: ChatListItem[] = dedupedChats.map((chat) => {
      const memberMeta = members.find((m) => m.chat_id === chat.id)!;
      const chatMembers = allMembers
        .filter((m) => m.chat_id === chat.id)
        .map((m) => m.user_id);
      const memberProfiles = chatMembers.map((id: string) => pmap[id]).filter(Boolean) as Profile[];
      const other = chat.type === 'direct'
        ? memberProfiles.find((p) => p.id !== user.id) || null
        : null;
      return {
        chat,
        members: memberProfiles,
        otherUser: other,
        lastMessage: lastMessages[chat.id] || null,
        unread: 0,
        pinned: memberMeta.pinned,
        muted: memberMeta.muted
          && (!memberMeta.mute_expires_at || new Date(memberMeta.mute_expires_at) > new Date()),
        myRole: memberMeta.role,
        lastReadAt: memberMeta.last_read_at ?? null,
        clearedAt: memberMeta.cleared_at ?? null,
        archived: !!memberMeta.archived,
        muteExpiresAt: memberMeta.mute_expires_at ?? null,
      };
    });
    items.sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      const ta = a.lastMessage?.created_at || a.chat.created_at;
      const tb = b.lastMessage?.created_at || b.chat.created_at;
      return new Date(tb).getTime() - new Date(ta).getTime();
    });
    try {
      const { data: unreadRows } = await supabase.rpc('unread_counts');
      const uMap: Record<string, number> = {};
      (unreadRows || []).forEach((r: any) => { uMap[r.chat_id] = Number(r.unread); });
      items.forEach((it) => { it.unread = uMap[it.chat.id] || 0; });
    } catch { /* unread optional */ }
    if (chatsVer !== chatsVersionRef.current) return; // a newer optimistic mutation owns the state now
    setChats(items);
    setContacts((contactRows || []) as Contact[]);

    const cpIds = (contactRows || []).map((c: Contact) => c.contact_id).filter((id) => !pmap[id]);
    if (cpIds.length) {
      const { data } = await supabase.from('profiles').select('*').in('id', cpIds);
      const cps: Record<string, Profile> = {};
      (data || []).forEach((p: any) => { cps[p.id] = p; });
      setContactProfiles(cps);
      cacheProfiles(data || []);
    } else {
      const cps: Record<string, Profile> = {};
      (contactRows || []).forEach((c: Contact) => { if (pmap[c.contact_id]) cps[c.contact_id] = pmap[c.contact_id]; });
      setContactProfiles(cps);
    }
  }, [cacheProfiles]);

  const setActiveChat = useCallback((chatId: string | null) => {
    setActiveChatIdState(chatId);
    setMessages(null);
    setMessagesChatId(null);
  }, []);

  /** Find (or create exactly one) direct chat with userId — duplicate-proof. */
  const findOrCreateDirectChat = useCallback(async (userId: string): Promise<string | null> => {
    const user = meRef.current;
    if (!user || userId === user.id) return null;
    // 1. in-memory reuse
    const local = chatsRef.current.find(
      (item) => item.chat.type === 'direct' && item.members.some((m) => m.id === userId),
    );
    if (local) return local.chat.id;
    // 2. fresh DB check (chatsRef can be stale mid-load) — look for an existing direct chat
    const [{ data: myRows }, { data: theirRows }] = await Promise.all([
      supabase.from('chat_members').select('chat_id').eq('user_id', user.id),
      supabase.from('chat_members').select('chat_id').eq('user_id', userId),
    ]);
    const theirIds = new Set((theirRows || []).map((r: any) => r.chat_id));
    const sharedIds = (myRows || []).map((r: any) => r.chat_id).filter((id: string) => theirIds.has(id));
    if (sharedIds.length) {
      const { data: rows } = await supabase.from('chats').select('id').in('id', sharedIds).eq('type', 'direct');
      if (rows && rows.length) return rows[0].id as string;
    }
    // 3. create — guarded so a parallel call cannot insert a second chat
    if (pendingChatWithRef.current.has(userId)) {
      await new Promise((r) => setTimeout(r, 400));
      return findOrCreateDirectChat(userId);
    }
    pendingChatWithRef.current.add(userId);
    try {
      const { data: chat, error } = await supabase
        .from('chats').insert({ type: 'direct', created_by: user.id })
        .select()
        .single();
      if (error || !chat) { showToast('Could not start chat'); return null; }
      await supabase.from('chat_members').insert([
        { chat_id: chat.id, user_id: user.id, role: 'member' },
        { chat_id: chat.id, user_id: userId, role: 'member' },
      ]);
      await refreshChats();
      return chat.id as string;
    } finally {
      pendingChatWithRef.current.delete(userId);
    }
  }, [refreshChats, showToast]);

  const openChatWith = useCallback(async (userId: string): Promise<string | null> => {
    const chatId = await findOrCreateDirectChat(userId);
    if (chatId) setActiveChat(chatId);
    return chatId;
  }, [findOrCreateDirectChat, setActiveChat]);

  const createGroup = useCallback(async (name: string, memberIds: string[]): Promise<string | null> => {
    const user = meRef.current;
    if (!user || !name.trim() || !memberIds.length) return null;
    const { data: chat, error } = await supabase
      .from('chats').insert({ type: 'group', name: name.trim(), created_by: user.id })
      .select().single();
    if (error || !chat) { showToast('Could not create group'); return null; }
    const rows = [user.id, ...memberIds].map((id) => ({
      chat_id: chat.id, user_id: id, role: id === user.id ? 'admin' : 'member',
    }));
    await supabase.from('chat_members').insert(rows);
    await supabase.from('messages').insert({
      chat_id: chat.id, sender_id: user.id,
      content: `${user.display_name} created group "${name.trim()}"`, type: 'system',
    });
    await refreshChats();
    setActiveChat(chat.id);
    return chat.id;
  }, [refreshChats, setActiveChat, showToast]);

  const addGroupMembers = useCallback(async (chatId: string, userIds: string[]) => {
    const user = meRef.current;
    if (!user || !userIds.length) return;
    const rows = userIds.map((id) => ({ chat_id: chatId, user_id: id, role: 'member' }));
    await supabase.from('chat_members').insert(rows);
    await supabase.from('messages').insert({
      chat_id: chatId, sender_id: user.id,
      content: `${user.display_name} added ${userIds.length} member${userIds.length > 1 ? 's' : ''}`,
      type: 'system',
    });
    await refreshChats();
    showToast('Members added');
  }, [refreshChats, showToast]);

  /* --------------------------------------------------------------- messages */
  const fetchReadsFor = useCallback(async (ids: string[]) => {
    if (!ids.length) return;
    const { data: reads } = await supabase
      .from('message_reads')
      .select('message_id,user_id')
      .in('message_id', ids);
    if (!reads?.length) return;
    setMessageReads((prev) => {
      const next = { ...prev };
      reads.forEach((r: any) => {
        const arr = new Set(next[r.message_id] || []);
        arr.add(r.user_id);
        next[r.message_id] = Array.from(arr);
      });
      return next;
    });
  }, []);

  const fetchDeliveriesFor = useCallback(async (ids: string[]) => {
    if (!ids.length) return;
    const { data: rows } = await supabase
      .from('message_deliveries')
      .select('message_id,user_id')
      .in('message_id', ids);
    if (!rows?.length) return;
    setMessageDeliveries((prev) => {
      const next = { ...prev };
      rows.forEach((r: any) => {
        const arr = new Set(next[r.message_id] || []);
        arr.add(r.user_id);
        next[r.message_id] = Array.from(arr);
      });
      return next;
    });
  }, []);

  const loadHistory = useCallback(async (chatId: string) => {
    const { data } = await supabase
      .from('messages')
      .select('*')
      .eq('chat_id', chatId)
      .order('created_at', { ascending: false })
      .limit(MSG_PAGE);
    const list = ((data || []) as Message[]).slice().reverse();
    // re-surface anything still waiting in the offline queue
    const uidQ = meRef.current?.id;
    const queuedMsgs: Message[] = uidQ ? offlineQueue.filter((q) => q.chat_id === chatId).map((q) => ({
      id: q.tmpId, chat_id: chatId, sender_id: uidQ, content: q.content, type: 'text' as const,
      file_url: null, file_name: null, file_size: null, reply_to: q.replyTo || null,
      reactions: {}, edited: false, deleted_for_everyone: false, expires_at: null,
      created_at: q.created_at,
    })) : [];
    const merged = queuedMsgs.length
      ? [...list, ...queuedMsgs].sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
      : list;
    setMessages(merged);
    setMessagesChatId(chatId);
    const ids = list.map((m) => m.sender_id);
    if (ids.length) {
      const unique = Array.from(new Set(ids)).filter((id) => !profilesCacheRef.current[id]);
      if (unique.length) {
        const { data: ps } = await supabase.from('profiles').select('*').in('id', unique);
        cacheProfiles(ps || []);
      }
    }
    const uidMe = meRef.current?.id;
    if (uidMe) {
      const mineIds = list.filter((m) => m.sender_id === uidMe).map((m) => m.id);
      fetchReadsFor(mineIds);
      fetchDeliveriesFor(mineIds);
      // device just received these — mark them delivered
      const theirs = list.filter((m) => m.sender_id !== uidMe && m.type !== 'system');
      if (theirs.length) {
        supabase.from('message_deliveries')
          .upsert(theirs.map((m) => ({ message_id: m.id, user_id: uidMe })),
            { onConflict: 'message_id,user_id', ignoreDuplicates: true })
          .then(() => {});
      }
    }
  }, [cacheProfiles, fetchReadsFor, fetchDeliveriesFor, offlineQueue]);

  useEffect(() => {
    if (activeChatId && me) {
      loadHistory(activeChatId);
      markRead(activeChatId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeChatId, me?.id]);

  const loadMoreMessages = useCallback(async () => {
    const chatId = messagesChatId;
    if (!chatId || !messages?.length) return;
    const oldest = messages[0].created_at;
    const { data } = await supabase
      .from('messages')
      .select('*')
      .eq('chat_id', chatId)
      .lt('created_at', oldest)
      .order('created_at', { ascending: false })
      .limit(MSG_PAGE);
    const older = (data || []) as Message[];
    if (older.length) {
      setMessages((prev) => [...older.slice().reverse(), ...(prev || [])]);
      const unique = Array.from(new Set(older.map((m) => m.sender_id)))
        .filter((id) => !profilesCacheRef.current[id]);
      if (unique.length) {
        const { data: ps } = await supabase.from('profiles').select('*').in('id', unique);
        cacheProfiles(ps || []);
      }
      const uidMe = meRef.current?.id;
      if (uidMe) {
        const mineIds = older.filter((m) => m.sender_id === uidMe).map((m) => m.id);
        fetchReadsFor(mineIds);
        fetchDeliveriesFor(mineIds);
        const theirs = older.filter((m) => m.sender_id !== uidMe && m.type !== 'system');
        if (theirs.length) {
          supabase.from('message_deliveries')
            .upsert(theirs.map((m) => ({ message_id: m.id, user_id: uidMe })),
              { onConflict: 'message_id,user_id', ignoreDuplicates: true })
            .then(() => {});
        }
      }
    }
  }, [messages, messagesChatId, cacheProfiles, fetchReadsFor, fetchDeliveriesFor]);

  const sendMessage = useCallback(async (
    chatId: string,
    content: string,
    opts: { replyTo?: string; type?: Message['type']; forwardedFrom?: string; tmpId?: string; skipOptimistic?: boolean; createdAt?: string } = {},
  ): Promise<boolean> => {
    const user = meRef.current;
    if (!user || !content.trim()) return false;
    const body = content.trim();
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    // Optimistic bubble: appears instantly, then reconciled (or rolled back)
    // after the round-trip — a message is never lost, never double-shown.
    const tmpId = opts.tmpId || `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    const tmp: Message = {
      id: tmpId, chat_id: chatId, sender_id: user.id, content: body,
      type: opts.type || 'text', file_url: null, file_name: null, file_size: null,
      reply_to: opts.replyTo || null, reactions: {}, edited: false,
      deleted_for_everyone: false, expires_at: null,
      forwarded_from: opts.forwardedFrom || null,
      created_at: opts.createdAt || new Date().toISOString(),
    };
    const showing = activeChatRef.current === chatId;
    if (!opts.skipOptimistic && showing) setMessages((prev) => (prev ? [...prev, tmp] : [tmp]));
    // optimistic sidebar preview + rollback snapshot
    const prevIt = chatsRef.current.find((it) => it.chat.id === chatId);
    const prevLast: Message | null = prevIt?.lastMessage || null;
    const prevAt: string | null = prevIt?.chat.last_message_at || null;
    const applyPreview = (m: Message) => setChats((prev) => {
      const next = prev.map((it) => (it.chat.id === chatId
        ? { ...it, lastMessage: m, chat: { ...it.chat, last_message_at: m.created_at } } : it));
      next.sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return new Date(b.chat.last_message_at || b.chat.created_at).getTime()
          - new Date(a.chat.last_message_at || a.chat.created_at).getTime();
      });
      return next;
    });
    applyPreview(tmp);
    const enqueue = () => setOfflineQueue((prev) => (prev.some((q) => q.tmpId === tmpId) ? prev
      : [...prev, { tmpId, chat_id: chatId, content: body, replyTo: opts.replyTo || undefined, created_at: tmp.created_at }]));
    const queueToast = () => showToast('\ud83d\udfe3 Offline \u2014 message queued, it\u2019ll send when you\u2019re back');
    if (offline) {
      enqueue();
      queueToast();
      return true;
    }
    const { data: inserted, error } = await supabase.from('messages').insert({
      chat_id: chatId,
      sender_id: user.id,
      content: body,
      type: opts.type || 'text',
      reply_to: opts.replyTo || null,
      forwarded_from: opts.forwardedFrom || null,
    }).select().single();
    if (error) {
      const netFail = typeof navigator !== 'undefined' && (!navigator.onLine
        || /fetch|network|Failed to fetch|timeout|AbortError/i.test(error.message || ''));
      if (netFail) {
        // connection died mid-send — keep the bubble, park it in the queue
        enqueue();
        queueToast();
        return true;
      }
      // hard failure: roll back bubble + preview, drop any queue entry
      setOfflineQueue((prev) => prev.filter((q) => q.tmpId !== tmpId));
      if (showing) setMessages((prev) => (prev || []).filter((m) => m.id !== tmpId));
      setChats((prev) => prev.map((it) => (it.chat.id === chatId
        ? { ...it, lastMessage: prevLast, chat: { ...it.chat, last_message_at: prevAt || it.chat.last_message_at } } : it)));
      showToast("\u26a0\ufe0f Couldn\u2019t send \u2014 your message was restored");
      return false;
    }
    const msg = inserted as Message;
    setOfflineQueue((prev) => prev.filter((q) => q.tmpId !== tmpId));
    if (activeChatRef.current === chatId) {
      setMessages((prev) => {
        if (!prev) return [msg];
        const next = prev.filter((m) => m.id !== tmpId);
        if (next.some((m) => m.id === msg.id)) return next; // realtime beat us to it
        return [...next, msg];
      });
    }
    applyPreview(msg);
    return true;
  }, [showToast]);

  /** Send everything parked while offline, in order, one chat at a time. */
  const flushOfflineQueue = useCallback(async () => {
    const items = [...offlineQueueRef.current];
    if (!items.length) return;
    let sent = 0;
    for (const it of items) {
      const ok = await sendMessage(it.chat_id, it.content, {
        replyTo: it.replyTo, tmpId: it.tmpId, skipOptimistic: true, createdAt: it.created_at,
      });
      if (ok) sent += 1;
      else break; // hard failure or still offline — keep the rest for later
    }
    if (sent > 0) showToast(sent === 1 ? '\u2705 Queued message sent' : `\u2705 Sent ${sent} queued messages`);
  }, [sendMessage, showToast]);
  const flushRef = useRef<() => Promise<void>>(async () => {});
  flushRef.current = flushOfflineQueue;

  const sendFile = useCallback(async (chatId: string, file: File, replyTo?: string): Promise<boolean> => {
    const user = meRef.current;
    if (!user) return false;
    setUploading(chatId);
    const path = `${user.id}/${Date.now()}-${file.name.replace(/[^\w.\-]+/g, '_')}`;
    let upErr: { message: string } | null = null;
    try {
      const res = await supabase.storage.from('files').upload(path, file);
      upErr = res.error;
    } catch (e) { upErr = { message: e instanceof Error ? e.message : 'network error' }; }
    if (upErr) { setUploading(null); showToast('Upload failed: ' + upErr.message); return false; }
    const { data: urlData } = supabase.storage.from('files').getPublicUrl(path);
    const isImage = file.type.startsWith('image/');
    const { data: inserted, error } = await supabase.from('messages').insert({
      chat_id: chatId,
      sender_id: user.id,
      content: file.name,
      type: isImage ? 'image' : 'file',
      file_url: urlData.publicUrl,
      file_name: file.name,
      file_size: file.size,
      reply_to: replyTo || null,
    }).select().single();
    if (error) { setUploading(null); showToast("\u26a0\ufe0f Upload failed \u2014 nothing was sent"); return false; }
    const msg = inserted as Message;
    if (messagesChatId === chatId) {
      setMessages((prev) => {
        if (!prev) return [msg];
        if (prev.some((m) => m.id === msg.id)) return prev;
        return [...prev, msg];
      });
    }
    setChats((prev) => {
      const next = prev.map((it) => (it.chat.id === chatId
        ? { ...it, lastMessage: msg, chat: { ...it.chat, last_message_at: msg.created_at } } : it));
      next.sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return new Date(b.chat.last_message_at || b.chat.created_at).getTime()
          - new Date(a.chat.last_message_at || a.chat.created_at).getTime();
      });
      return next;
    });
    setUploading(null);
    return true;
  }, [messagesChatId, showToast]);

  const lastReadSyncRef = useRef(0);
  const syncLastRead = useCallback((chatId: string, force = false) => {
    const user = meRef.current;
    if (!user) return;
    const now = Date.now();
    if (!force && now - lastReadSyncRef.current < 4000) return;
    lastReadSyncRef.current = now;
    supabase.from('chat_members')
      .update({ last_read_at: new Date().toISOString() })
      .eq('chat_id', chatId)
      .eq('user_id', user.id)
      .then(() => {});
  }, []);

  const markRead = useCallback((chatId: string) => {
    setChats((prev) => prev.map((it) => (it.chat.id === chatId && it.unread ? { ...it, unread: 0 } : it)));
    const openedNew = readChatRef.current !== chatId;
    if (openedNew) {
      readChatRef.current = chatId;
      setReadingChatId(chatId);
    }
    // opening a chat must always persist last_read_at (throttle applies only to per-message syncs)
    syncLastRead(chatId, true);
  }, [syncLastRead]);

  const toggleReaction = useCallback(async (chatId: string, messageId: string, emoji: string) => {
    const user = meRef.current;
    if (!user) return;
    const target = (messages || []).find((m) => m.id === messageId);
    if (!target) return;
    const reactions = { ...(target.reactions || {}) };
    const list = new Set(reactions[emoji] || []);
    if (list.has(user.id)) list.delete(user.id); else list.add(user.id);
    if (list.size) reactions[emoji] = Array.from(list); else delete reactions[emoji];
    setMessages((prev) => prev?.map((m) => (m.id === messageId ? { ...m, reactions } : m)) || prev);
    await supabase.from('messages').update({ reactions }).eq('id', messageId);
  }, [messages]);

  const togglePin = useCallback(async (chatId: string) => {
    const user = meRef.current;
    if (!user) return;
    const item = chatsRef.current.find((c) => c.chat.id === chatId);
    if (!item) return;
    const next = !item.pinned;
    chatsVersionRef.current += 1;
    setChats((prev) => prev.map((c) => (c.chat.id === chatId ? { ...c, pinned: next } : c)));
    await supabase.from('chat_members').update({ pinned: next }).eq('chat_id', chatId).eq('user_id', user.id);
    setChats((prev) => {
      const copy = [...prev];
      copy.sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return new Date(b.chat.last_message_at || b.chat.created_at).getTime()
          - new Date(a.chat.last_message_at || a.chat.created_at).getTime();
      });
      return copy;
    });
  }, []);

  const toggleMute = useCallback(async (chatId: string) => {
    const user = meRef.current;
    if (!user) return;
    const item = chatsRef.current.find((c) => c.chat.id === chatId);
    if (!item) return;
    const next = !item.muted;
    chatsVersionRef.current += 1;
    setChats((prev) => prev.map((c) => (c.chat.id === chatId ? { ...c, muted: next } : c)));
    await supabase.from('chat_members').update({ muted: next }).eq('chat_id', chatId).eq('user_id', user.id);
    showToast(next ? 'Chat muted' : 'Chat unmuted');
  }, [showToast]);

  const deleteMessage = useCallback(async (messageId: string) => {
    setMessages((prev) => prev?.map((m) => (m.id === messageId
      ? { ...m, deleted_for_everyone: true, content: '', reactions: {} } : m)) || prev);
    await supabase.from('messages').update({ deleted_for_everyone: true, content: '', reactions: {} }).eq('id', messageId);
  }, []);

  const forwardMessage = useCallback(async (chatId: string, src: Message) => {
    const user = meRef.current;
    if (!user) return;
    const { data: inserted, error } = await supabase.from('messages').insert({
      chat_id: chatId,
      sender_id: user.id,
      content: src.content,
      type: src.type === 'system' ? 'text' : src.type,
      file_url: src.file_url,
      file_name: src.file_name,
      file_size: src.file_size,
      forwarded_from: src.sender_id,
    }).select().single();
    if (error) { showToast(error.message); return; }
    const msg = inserted as Message;
    if (messagesChatId === chatId) {
      setMessages((prev) => {
        if (!prev) return [msg];
        if (prev.some((m) => m.id === msg.id)) return prev;
        return [...prev, msg];
      });
    }
    setChats((prev) => {
      const next = prev.map((it) => (it.chat.id === chatId
        ? { ...it, lastMessage: msg, chat: { ...it.chat, last_message_at: msg.created_at } } : it));
      next.sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return new Date(b.chat.last_message_at || b.chat.created_at).getTime()
          - new Date(a.chat.last_message_at || a.chat.created_at).getTime();
      });
      return next;
    });
    showToast('Forwarded');
  }, [messagesChatId, showToast]);

  const editMessage = useCallback(async (messageId: string, content: string) => {
    const body = content.trim();
    if (!body) return;
    setMessages((prev) => prev?.map((m) => (m.id === messageId ? { ...m, content: body, edited: true } : m)) || prev);
    const { error } = await supabase.from('messages')
      .update({ content: body, edited: true })
      .eq('id', messageId);
    if (error) showToast(error.message);
  }, [showToast]);

  const clearChat = useCallback(async (chatId: string) => {
    const user = meRef.current;
    if (!user) return;
    const now = new Date().toISOString();
    await supabase.from('chat_members')
      .update({ cleared_at: now, last_read_at: now })
      .eq('chat_id', chatId)
      .eq('user_id', user.id);
    setChats((prev) => prev.map((it) => (it.chat.id === chatId
      ? { ...it, lastMessage: null, clearedAt: now, lastReadAt: now, unread: 0 }
      : it)));
    if (activeChatRef.current === chatId) setMessages([]);
    showToast('Chat cleared');
  }, [showToast]);

  const leaveGroup = useCallback(async (chatId: string) => {
    const user = meRef.current;
    if (!user) return;
    await supabase.from('messages').insert({
      chat_id: chatId,
      sender_id: user.id,
      content: `${user.display_name} left the group`,
      type: 'system',
    }).then(() => {});
    await supabase.from('chat_members')
      .delete()
      .eq('chat_id', chatId)
      .eq('user_id', user.id);
    setActiveChat(null);
    await refreshChats();
    showToast('You left the group');
  }, [refreshChats, setActiveChat, showToast]);

  const removeGroupMember = useCallback(async (chatId: string, userId: string) => {
    const user = meRef.current;
    if (!user || userId === user.id) return;
    const target = profilesCacheRef.current[userId];
    await supabase.from('messages').insert({
      chat_id: chatId,
      sender_id: user.id,
      content: `${target?.display_name || 'Member'} was removed by ${user.display_name}`,
      type: 'system',
    }).then(() => {});
    await supabase.from('chat_members')
      .delete()
      .eq('chat_id', chatId)
      .eq('user_id', userId);
    await refreshChats();
    showToast('Member removed');
  }, [refreshChats, showToast]);

  /* ---------------------------------------------------- screens & prefs */
  const openScreen = useCallback((id: string, data?: unknown) => setScreen({ id, data }), []);
  const closeScreen = useCallback(() => setScreen(null), []);

  const setPref = useCallback((key: keyof Prefs, value: Prefs[keyof Prefs]) => {
    setPrefsState((prev) => {
      const next = { ...prev, [key]: value };
      try { localStorage.setItem('zangi-prefs', JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  }, []);

  const setTheme = useCallback((t: 'light' | 'dark' | 'system' | 'gold') => {
    setThemeState(t);
    try { localStorage.setItem('zangi-theme', t); } catch { /* ignore */ }
  }, []);

    const setLang = useCallback((l: Lang) => {
    setLangState(l);
    try { localStorage.setItem('zangi-lang', l); } catch { /* ignore */ }
  }, []);

  const t = useCallback((key: string) => translate(lang, key), [lang]);

  // apply theme to the document (light/dark/system)
  useEffect(() => {
    const apply = () => {
      const resolved: string = theme === 'system'
        ? (typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
        : theme;
      const el = document.documentElement;
      if (resolved === 'gold') {
        el.dataset.theme = 'dark';
        el.dataset.accent = 'gold';
      } else {
        el.dataset.theme = resolved;
        delete el.dataset.accent;
      }
    };
    apply();
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme]);

  /* ----------------------------------------------------- v3 chat actions */
  const archiveChat = useCallback(async (chatId: string, archived: boolean) => {
    const user = meRef.current;
    if (!user) return;
    chatsVersionRef.current += 1;
    setChats((prev) => prev.map((it) => (it.chat.id === chatId ? { ...it, archived } : it)));
    await supabase.from('chat_members').update({ archived }).eq('chat_id', chatId).eq('user_id', user.id);
    showToast(archived ? 'Chat archived' : 'Chat unarchived');
  }, [showToast]);

  const toggleStarMessage = useCallback(async (m: Message) => {
    const user = meRef.current;
    if (!user || !m) return;
    const cur = m.starred_by || [];
    const has = cur.includes(user.id);
    const next = has ? cur.filter((id) => id !== user.id) : [...cur, user.id];
    setMessages((prev) => prev?.map((x) => (x.id === m.id ? { ...x, starred_by: next } : x)) || prev);
    const { error } = await supabase.from('messages').update({ starred_by: next }).eq('id', m.id);
    if (error) showToast(error.message);
    else showToast(has ? 'Removed from starred' : '⭐ Message starred');
  }, [showToast]);

  const togglePinMessage = useCallback(async (m: Message) => {
    const pinned = !m.pinned;
    setMessages((prev) => prev?.map((x) => (x.id === m.id ? { ...x, pinned } : x)) || prev);
    const { error } = await supabase.from('messages').update({ pinned }).eq('id', m.id);
    if (error) showToast(error.message);
    else showToast(pinned ? '📌 Message pinned' : 'Message unpinned');
  }, [showToast]);

  const setChatMute = useCallback(async (chatId: string, expiresAt: string | null) => {
    const user = meRef.current;
    if (!user) return;
    chatsVersionRef.current += 1;
    const muted = expiresAt !== null;
    setChats((prev) => prev.map((it) => (it.chat.id === chatId ? { ...it, muted, muteExpiresAt: expiresAt } : it)));
    await supabase.from('chat_members')
      .update({ muted, mute_expires_at: expiresAt })
      .eq('chat_id', chatId)
      .eq('user_id', user.id);
    showToast(muted ? '🔇 Chat muted' : 'Chat unmuted');
  }, [showToast]);

  const deleteAccount = useCallback(async () => {
    const { error } = await supabase.rpc('delete_my_account');
    if (error) { showToast(error.message); return false; }
    try { localStorage.clear(); } catch { /* ignore */ }
    window.location.href = '/auth';
    return true;
  }, [showToast]);

  /* ----------------------------------------------------------------- typing */
  const typingSendRef = useRef<Record<string, number>>({});
  const typingChannelsRef = useRef<Record<string, ReturnType<typeof supabase.channel>>>({});
  const typingReadyRef = useRef<Record<string, Promise<void>>>({});
  const typingHandlerRef = useRef<((chatId: string, uid: string) => void) | null>(null);

  const ensureTypingChannel = useCallback((chatId: string) => {
    let ch = typingChannelsRef.current[chatId];
    if (!ch) {
      ch = supabase.channel(`typing-${chatId}`);
      ch.on('broadcast', { event: 't' }, ({ payload }) => {
        const u = payload?.u as string | undefined;
        if (u) typingHandlerRef.current?.(chatId, u);
      });
      typingChannelsRef.current[chatId] = ch;
      typingReadyRef.current[chatId] = new Promise<void>((resolve) => {
        ch!.subscribe((st) => { if (st === 'SUBSCRIBED') resolve(); });
      });
    }
    return ch;
  }, []);

  const sendTyping = useCallback((chatId: string) => {
    const user = meRef.current;
    if (!user || !chatId || !prefsRef.current.typing) return;
    const now = Date.now();
    if ((typingSendRef.current[chatId] || 0) > now - 700) return;
    typingSendRef.current[chatId] = now;
    const ch = ensureTypingChannel(chatId);
    const msg = { type: 'broadcast' as const, event: 't', payload: { u: user.id } };
    (typingReadyRef.current[chatId] || Promise.resolve())
      .then(() => ch.send(msg))
      .catch(() => {});
  }, [ensureTypingChannel]);

  // keep the broadcast handler current without re-subscribing
  typingHandlerRef.current = (chatId, u) => {
    if (!me || u === me.id) return;
    setTypingMap((prev) => {
      const chat = { ...(prev[chatId] || {}) };
      chat[u] = Date.now() + 3000;
      return { ...prev, [chatId]: chat };
    });
  };

  /* --------------------------------------------------------------- contacts */
  const searchUsers = useCallback(async (query: string) => {
    const user = meRef.current;
    const q = query.trim();
    if (!user || q.length < 1) { setSearchResults({ users: [], query }); return; }
    const like = `%${escapeRegExp(q).replace(/%/g, '')}%`;
    const numLike = `%${q.replace(/\D/g, '')}%`;
    const [byName, byUser, byNum] = await Promise.all([
      supabase.from('profiles').select('*').neq('id', user.id).ilike('display_name', like).limit(20),
      supabase.from('profiles').select('*').neq('id', user.id).ilike('username', like).limit(20),
      q.replace(/\D/g, '').length >= 3
        ? supabase.from('profiles').select('*').neq('id', user.id).ilike('zangi_number', numLike).limit(20)
        : Promise.resolve({ data: [] as Profile[] }),
    ]);
    const map = new Map<string, Profile>();
    [...(byName.data || []), ...(byUser.data || []), ...(byNum.data || [])].forEach((p: any) => map.set(p.id, p));
    setSearchResults({ users: Array.from(map.values()), query: q });
  }, []);

  const clearSearch = useCallback(() => setSearchResults({ users: [], query: '' }), []);

  const fetchContactProfiles = useCallback(async () => {
    const user = meRef.current;
    if (!user) return;
    const { data } = await supabase.from('contacts').select('*').eq('user_id', user.id);
    const rows = (data || []) as Contact[];
    setContacts(rows);
    if (rows.length) {
      const { data: ps } = await supabase.from('profiles').select('*').in('id', rows.map((r) => r.contact_id));
      const map: Record<string, Profile> = {};
      (ps || []).forEach((p: any) => { map[p.id] = p; });
      setContactProfiles(map);
      cacheProfiles(ps || []);
    }
  }, [cacheProfiles]);

  const setContactMute = useCallback(async (contactId: string, value: boolean) => {
    setContacts((prev) => prev.map((c) => (c.id === contactId ? { ...c, muted: value } : c)));
    await supabase.from('contacts').update({ muted: value }).eq('id', contactId);
  }, []);

  const removeContact = useCallback(async (contactId: string) => {
    setContacts((prev) => prev.filter((c) => c.id !== contactId));
    await supabase.from('contacts').delete().eq('id', contactId);
    showToast('Contact removed');
  }, [showToast]);

  const blockContact = useCallback(async (contactId: string, blocked: boolean) => {
    setContacts((prev) => prev.map((c) => (c.id === contactId ? { ...c, blocked } : c)));
    await supabase.from('contacts').update({ blocked }).eq('id', contactId);
    showToast(blocked ? 'Contact blocked' : 'Contact unblocked');
  }, [showToast]);

  /* --------------------------------------------------------------- statuses */
  const refreshStatuses = useCallback(async () => {
    const { data } = await supabase
      .from('statuses')
      .select('*')
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false })
      .limit(100);
    setStatuses((data || []) as Status[]);
    const uids = Array.from(new Set((data || []).map((s: any) => s.user_id)));
    const missing = uids.filter((id) => !profilesCacheRef.current[id]);
    if (missing.length) {
      const { data: ps } = await supabase.from('profiles').select('*').in('id', missing);
      cacheProfiles(ps || []);
    }
  }, [cacheProfiles]);

  const addStatus = useCallback(async (input: { mediaUrl: string | null; caption: string; type: 'text' | 'image' }) => {
    const user = meRef.current;
    if (!user) return;
    const { error } = await supabase.from('statuses').insert({
      user_id: user.id,
      media_url: input.mediaUrl,
      caption: input.caption,
      type: input.type,
    });
    if (error) { showToast(error.message); return; }
    await refreshStatuses();
    showToast('Status updated');
  }, [refreshStatuses, showToast]);

  const markStatusViewed = useCallback(async (statusId: string) => {
    const user = meRef.current;
    if (!user) return;
    await supabase.from('status_views').upsert(
      { status_id: statusId, viewer_id: user.id },
      { onConflict: 'status_id,viewer_id' },
    );
  }, []);

  /* ------------------------------------------------------------------ calls */
  const refreshCalls = useCallback(async () => {
    const user = meRef.current;
    if (!user) return;
    const { data } = await supabase
      .from('calls')
      .select('*')
      .or(`caller_id.eq.${user.id},callee_id.eq.${user.id},callee_id.is.null`)
      .order('created_at', { ascending: false })
      .limit(50);
    setCalls((data || []) as Call[]);
  }, []);

  const stopAllTracks = useCallback(() => {
    rtcStateRef.current.localStream?.getTracks().forEach((t) => t.stop());
    rtcStateRef.current.peer?.close();
    rtcStateRef.current.peer = null;
    rtcStateRef.current.localStream = null;
    if (elapsedTimer.current) { clearInterval(elapsedTimer.current); elapsedTimer.current = null; }
  }, []);

  const setRtcPatch = useCallback((patch: Partial<AppState['rtc']>) => {
    setRtc((prev) => ({ ...prev, ...patch }));
    if ('peer' in patch && patch.peer !== undefined) rtcStateRef.current.peer = patch.peer;
    if ('localStream' in patch && patch.localStream !== undefined) rtcStateRef.current.localStream = patch.localStream;
  }, []);

  const getMedia = useCallback(async (video: boolean): Promise<MediaStream | null> => {
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
    // Android in-app browsers (Instagram/Facebook/WebView…) silently block getUserMedia
    const inApp = /\bwv\)/.test(ua) || /FBAN|FBAV|Instagram|Line\/|MicroMessenger|TikTok|Twitter/i.test(ua);
    const fail = (name: string) => { setMediaGuide({ video, name, inApp }); return null; };
    if (typeof navigator === 'undefined' || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      return fail('SecurityError');
    }
    // 1. preferred constraints
    try {
      const echo = typeof localStorage !== 'undefined' && localStorage.getItem('zangi-echo') !== '0';
      const noise = typeof localStorage !== 'undefined' && localStorage.getItem('zangi-noise') !== '0';
      // honour the devices picked in Settings → Voice and video ("ideal" = falls back if unplugged)
      const micId = typeof localStorage !== 'undefined' ? localStorage.getItem('zangi-mic') || '' : '';
      const camId = typeof localStorage !== 'undefined' ? localStorage.getItem('zangi-cam') || '' : '';
      const stream = await navigator.mediaDevices.getUserMedia({
        video: video ? (camId ? { deviceId: { ideal: camId } } : true) : false,
        audio: { echoCancellation: echo, noiseSuppression: noise, ...(micId ? { deviceId: { ideal: micId } } : {}) },
      });
      setMediaGuide(null);
      return stream;
    } catch (e) {
      // 2. plain constraints — some Android devices reject the rich hint set
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video, audio: true });
        setMediaGuide(null);
        return stream;
      } catch (e2) {
        const name = (e2 as { name?: string })?.name || (e as { name?: string })?.name || 'NotAllowedError';
        return fail(name);
      }
    }
  }, []);

  const startElapsed = useCallback(() => {
    if (elapsedTimer.current) clearInterval(elapsedTimer.current);
    setRtc((p) => ({ ...p, elapsed: 0 }));
    elapsedTimer.current = setInterval(() => {
      setRtc((p) => ({ ...p, elapsed: p.elapsed + 1 }));
    }, 1000);
  }, []);

  const bufferIceForRow = useCallback((callId: string, cand: RTCIceCandidateInit) => {
    const arr = iceBufRef.current[callId] || (iceBufRef.current[callId] = []);
    arr.push(cand);
    if (arr.length > 48) arr.shift();
    clearTimeout(iceFlushTimers.current[callId]);
    iceFlushTimers.current[callId] = setTimeout(() => {
      const list = iceBufRef.current[callId];
      if (!list || !list.length) return;
      supabase.from('calls').update({ ice_candidates: list }).eq('id', callId).then(() => {}, () => {});
    }, 400);
  }, []);

  const scheduleIceRestart = useCallback((peer: RTCPeerConnection, isInitiator: boolean, delayMs = 2500) => {
    if (!isInitiator) return; // the offerer alone renegotiates — avoids glare
    const now = Date.now();
    if (now - lastIceRestartRef.current < 9000) return;
    lastIceRestartRef.current = now;
    setTimeout(() => {
      try {
        if (peer.connectionState === 'connected') return;
        if (peer.signalingState !== 'stable') return;
        peer.restartIce();
      } catch { /* ignore */ }
    }, delayMs);
  }, []);

  const stopQuality = useCallback(() => {
    if (qualityTimer.current) { clearInterval(qualityTimer.current); qualityTimer.current = null; }
    qualityPrevRef.current = null;
  }, []);

  const startQualityPoll = useCallback(() => {
    stopQuality();
    qualityPrevRef.current = null;
    qualityTimer.current = setInterval(async () => {
      const pcs: RTCPeerConnection[] = [];
      const one = rtcStateRef.current.peer;
      if (one) pcs.push(one);
      groupPcsRef.current.forEach((gp) => pcs.push(gp));
      if (!pcs.length) return;
      let loss = 0, recv = 0, bin = 0, bout = 0, rttSum = 0, rttN = 0, fps: number | null = null;
      for (const pc of pcs) {
        try {
          const stats = await pc.getStats();
          stats.forEach((r: any) => {
            if (r.type === 'inbound-rtp') {
              if (typeof r.packetsLost === 'number') loss += r.packetsLost;
              if (typeof r.packetsReceived === 'number') recv += r.packetsReceived;
              if (typeof r.bytesReceived === 'number') bin += r.bytesReceived;
              if (r.kind === 'video' && typeof r.framesPerSecond === 'number' && r.framesPerSecond > 0) fps = Math.round(r.framesPerSecond);
            } else if (r.type === 'outbound-rtp' && typeof r.bytesSent === 'number') {
              bout += r.bytesSent;
            } else if (r.type === 'candidate-pair' && r.state === 'succeeded' && typeof r.currentRoundTripTime === 'number') {
              rttSum += r.currentRoundTripTime; rttN++;
            }
          });
        } catch { /* ignore */ }
      }
      const now = Date.now();
      const prev = qualityPrevRef.current;
      qualityPrevRef.current = { at: now, loss, recv, bin, bout };
      if (!prev) return;
      const dt = Math.max(0.5, (now - prev.at) / 1000);
      const dRecv = recv - prev.recv;
      const dLoss = Math.max(0, loss - prev.loss);
      const lossPct = dRecv + dLoss > 0 ? (dLoss / (dRecv + dLoss)) * 100 : 0;
      const rttMs = rttN ? Math.round((rttSum / rttN) * 1000) : 0;
      const down = Math.max(0, Math.round(((bin - prev.bin) * 8) / dt / 1000));
      const up = Math.max(0, Math.round(((bout - prev.bout) * 8) / dt / 1000));
      const level: CallQuality['level'] = lossPct < 2 && (rttMs === 0 || rttMs < 180) ? 'good' : lossPct < 10 && rttMs < 450 ? 'fair' : 'poor';
      setRtc((p) => ({ ...p, quality: { level, loss: Math.round(lossPct * 10) / 10, rtt: rttMs, down, up, fps } }));
    }, 2500);
  }, [stopQuality]);

  const buildPeer = useCallback(async (stream: MediaStream, isInitiator: boolean, onIce?: (c: RTCIceCandidateInit) => void) => {
    const peer = new RTCPeerConnection({ ...RT_CONFIG, iceServers: await getIceServers() });
    stream.getTracks().forEach((track) => peer.addTrack(track, stream));
    peer.ontrack = (ev) => {
      // merge by kind: a mid-call video upgrade can arrive on a transceiver with
      // no stream association — never let it replace (and silence) the audio
      setRtc((p) => {
        const keep = (p.remoteStream?.getTracks() || []).filter((t) => t.kind !== ev.track.kind && t.readyState !== 'ended');
        const extra = (ev.streams[0]?.getTracks() || []).filter((t) => t !== ev.track && t.kind !== ev.track.kind && !keep.includes(t));
        return { ...p, remoteStream: new MediaStream([...keep, ...extra, ev.track]) };
      });
    };
    peer.onicecandidate = (ev) => {
      if (!ev.candidate) return;
      const cand = ev.candidate.toJSON();
      const ch = signalChannelRef.current;
      if (ch) {
        supabase.channel(ch).send({
          type: 'broadcast',
          event: 'ice',
          payload: { candidate: cand },
        }).catch(() => {});
      }
      onIce?.(cand);
    };
    peer.onconnectionstatechange = () => {
      const st = peer.connectionState;
      if (st === 'connected') setRtc((p) => (p.peer && p.peer !== peer ? p : { ...p, phase: 'connected' }));
      else if (st === 'disconnected' || st === 'failed') setRtc((p) => (p.peer && p.peer !== peer ? p : { ...p, phase: 'reconnecting' }));
      if (st === 'failed') scheduleIceRestart(peer, isInitiator);
      else if (st === 'disconnected') scheduleIceRestart(peer, isInitiator, 4000);
    };
    if (isInitiator) {
      peer.onnegotiationneeded = async () => {
        try {
          if (!renegotiationReady.has(peer)) return; // initial offer is driven by startCall
          if (peer.signalingState !== 'stable') return;
          const o = await peer.createOffer();
          await peer.setLocalDescription(o);
          const ch = signalChannelRef.current;
          if (ch) {
            supabase.channel(ch).send({
              type: 'broadcast',
              event: 'offer',
              payload: { offer: peer.localDescription!.toJSON() },
            }).catch(() => {});
          }
        } catch { /* ignore */ }
      };
    }
    return peer;
  }, [scheduleIceRestart]);

  const insertCallNote = useCallback(async (chatId: string | null | undefined, text: string) => {
    if (!chatId || !meRef.current) return;
    try {
      await supabase.from('messages').insert({
        chat_id: chatId,
        sender_id: meRef.current.id,
        content: text,
        type: 'system',
      });
    } catch { /* note optional */ }
  }, []);

  /* ---------------- group calls (peer-to-peer mesh, ≤8 seats) ---------------- */
  const sendGroup = useCallback((event: string, payload: Record<string, unknown>) => {
    groupChannelRef.current?.send({ type: 'broadcast', event, payload }).catch(() => {});
  }, []);

  const closeGroupPeer = useCallback((userId: string) => {
    const pc = groupPcsRef.current.get(userId);
    if (pc) { try { pc.close(); } catch { /* ignore */ } groupPcsRef.current.delete(userId); }
    setRtc((p) => {
      if (!p.groupStreams[userId]) return p;
      const gs = { ...p.groupStreams };
      delete gs[userId];
      return { ...p, groupStreams: gs };
    });
  }, []);

  const createGroupPc = useCallback(async (otherId: string, localStream: MediaStream) => {
    const existing = groupPcsRef.current.get(otherId);
    if (existing) return existing;
    const pc = new RTCPeerConnection({ ...RT_CONFIG, iceServers: await getIceServers() });
    localStream.getTracks().forEach((track) => pc.addTrack(track, localStream));
    pc.ontrack = (ev) => {
      const remote = ev.streams[0] || new MediaStream([ev.track]);
      setRtc((p) => ({ ...p, groupStreams: { ...p.groupStreams, [otherId]: remote } }));
    };
    pc.onicecandidate = (ev) => {
      if (ev.candidate) sendGroup('g-ice', { from: meRef.current?.id, to: otherId, candidate: ev.candidate.toJSON() });
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState !== 'failed') return;
      const meId = meRef.current?.id;
      if (!meId || !(meId < otherId)) return; // deterministic offerer reconnects — no glare
      const now = Date.now();
      if (now - lastIceRestartRef.current < 9000) return;
      lastIceRestartRef.current = now;
      setTimeout(async () => {
        try {
          if (pc.connectionState === 'connected') return;
          const o = await pc.createOffer({ iceRestart: true });
          await pc.setLocalDescription(o);
          sendGroup('g-offer', { from: meRef.current!.id, to: otherId, offer: pc.localDescription!.toJSON() });
        } catch { /* ignore */ }
      }, 2500);
    };
    groupPcsRef.current.set(otherId, pc);
    return pc;
  }, [sendGroup]);

  const joinGroupSignal = useCallback((callId: string) => {
    if (groupCallIdRef.current === callId && groupChannelRef.current) return;
    if (groupChannelRef.current) { try { supabase.removeChannel(groupChannelRef.current); } catch { /* ignore */ } }
    groupCallIdRef.current = callId;
    const ch = supabase.channel(`rtc-group-${callId}`);
    ch.on('broadcast', { event: 'g-offer' }, async ({ payload }) => {
      if (payload.to !== meRef.current?.id) return;
      const local = rtcStateRef.current.localStream;
      if (!local) return;
      try {
        const pc = await createGroupPc(payload.from, local);
        await pc.setRemoteDescription(payload.offer);
        const a = await pc.createAnswer();
        await pc.setLocalDescription(a);
        sendGroup('g-answer', { from: meRef.current!.id, to: payload.from, answer: pc.localDescription!.toJSON() });
        const drain = groupPendingIceRef.current.filter((x) => x.from === payload.from);
        groupPendingIceRef.current = groupPendingIceRef.current.filter((x) => x.from !== payload.from);
        for (const x of drain) { try { await pc.addIceCandidate(x.candidate); } catch { /* ignore */ } }
      } catch { /* ignore */ }
    })
    .on('broadcast', { event: 'g-answer' }, async ({ payload }) => {
      if (payload.to !== meRef.current?.id) return;
      const pc = groupPcsRef.current.get(payload.from);
      if (!pc) return;
      try {
        if (pc.signalingState === 'have-local-offer') await pc.setRemoteDescription(payload.answer);
        const drain = groupPendingIceRef.current.filter((x) => x.from === payload.from);
        groupPendingIceRef.current = groupPendingIceRef.current.filter((x) => x.from !== payload.from);
        for (const x of drain) { try { await pc.addIceCandidate(x.candidate); } catch { /* ignore */ } }
      } catch { /* ignore */ }
    })
    .on('broadcast', { event: 'g-ice' }, async ({ payload }) => {
      if (payload.to !== meRef.current?.id) return;
      const pc = groupPcsRef.current.get(payload.from);
      try {
        if (pc && pc.remoteDescription) await pc.addIceCandidate(payload.candidate);
        else groupPendingIceRef.current.push({ from: payload.from, candidate: payload.candidate });
      } catch { /* ignore */ }
    })
    .on('broadcast', { event: 'g-leave' }, ({ payload }) => {
      if (payload.from !== meRef.current?.id) closeGroupPeer(payload.from);
    })
    .subscribe();
    channelsRef.current.push(ch);
    groupChannelRef.current = ch;
  }, [createGroupPc, sendGroup, closeGroupPeer]);

  const connectGroupWith = useCallback(async (otherId: string, localStream: MediaStream) => {
    const meId = meRef.current?.id;
    if (!meId) return;
    const pc = await createGroupPc(otherId, localStream);
    if (!(meId < otherId)) return; // only the lower id opens the offer — symmetric rule, no glare
    if (pc.signalingState !== 'stable') return;
    try {
      const o = await pc.createOffer();
      await pc.setLocalDescription(o);
      sendGroup('g-offer', { from: meId, to: otherId, offer: pc.localDescription!.toJSON() });
    } catch { /* ignore */ }
  }, [createGroupPc, sendGroup]);

  const startGroupCall = useCallback(async (chatId: string, type: 'voice' | 'video') => {
    const user = meRef.current;
    if (!user || inCallRef.current || incomingRef.current) { showToast('Already in a call'); return; }
    const chatIt = chatsRef.current.find((c) => c.chat.id === chatId);
    const groupName = chatIt?.chat.name || 'Group call';
    const stream = await getMedia(type === 'video');
    if (!stream) return;
    const { data: callRow, error } = await supabase.from('calls').insert({
      caller_id: user.id, callee_id: null, chat_id: chatId, type, status: 'ringing', offer: null,
    }).select().single();
    if (error || !callRow) { showToast('Could not start call'); stream.getTracks().forEach((tr) => tr.stop()); return; }
    await supabase.from('call_participants').upsert(
      { call_id: callRow.id, user_id: user.id, state: 'joined' },
      { onConflict: 'call_id,user_id' },
    );
    rtcStateRef.current.peer = null;
    rtcStateRef.current.localStream = stream;
    joinGroupSignal(callRow.id);
    setInCallPeerId(null);
    setRtc({ peer: null, localStream: stream, remoteStream: null, micOn: true, camOn: type === 'video', elapsed: 0, quality: null, groupStreams: {} });
    setActiveCall({ callId: callRow.id, otherUser: null, type, direction: 'outgoing', chatId, isGroup: true, groupName });
    startRingback();
    startQualityPoll();
    supabase.functions.invoke('notify-call', {
      body: { callId: callRow.id, chatId, type, callerName: user.display_name || user.username },
    }).catch(() => {});
    // fallback: if nobody joins within 45s mark missed (status-guarded — the push
    // edge function does the same, only the winner writes the note)
    setTimeout(async () => {
      try {
        const { data } = await supabase.from('calls')
          .update({ status: 'missed', ended_at: new Date().toISOString() })
          .eq('id', callRow.id).eq('status', 'ringing').select('id');
        if (data && data.length) insertCallNote(chatId, `Missed ${type} call`);
      } catch { /* ignore */ }
    }, 45000);
  }, [getMedia, showToast, joinGroupSignal, startRingback, startQualityPoll, insertCallNote]);

  const joinGroupCall = useCallback(async () => {
    const inc = incomingRef.current;
    const user = meRef.current;
    if (!inc || !inc.isGroup || !user) return;
    stopRing();
    const stream = await getMedia(inc.type === 'video');
    if (!stream) return;
    rtcStateRef.current.peer = null;
    rtcStateRef.current.localStream = stream;
    joinGroupSignal(inc.callId);
    setRtc({ peer: null, localStream: stream, remoteStream: null, micOn: true, camOn: inc.type === 'video', elapsed: 0, quality: null, groupStreams: {} });
    // snapshot who is already here BEFORE inserting self
    const { data: existing } = await supabase.from('call_participants')
      .select('user_id').eq('call_id', inc.callId).eq('state', 'joined');
    await supabase.from('call_participants').upsert(
      { call_id: inc.callId, user_id: user.id, state: 'joined' },
      { onConflict: 'call_id,user_id' },
    );
    // first accept flips the row live (status-guarded → single writer)
    await supabase.from('calls')
      .update({ status: 'accepted', started_at: new Date().toISOString() })
      .eq('id', inc.callId).eq('status', 'ringing');
    const others = (existing || []).filter((r) => r.user_id !== user.id);
    const peers: Record<string, Profile> = { [inc.caller.id]: inc.caller };
    for (const r of others) {
      const pr = await fetchProfile(r.user_id);
      if (pr) peers[r.user_id] = pr;
    }
    setGroupPeers((prev) => ({ ...prev, ...peers }));
    for (const r of others) await connectGroupWith(r.user_id, stream);
    setActiveCall({ callId: inc.callId, otherUser: null, type: inc.type, direction: 'incoming', chatId: inc.chatId, isGroup: true, groupName: inc.groupName || 'Group call' });
    setIncomingCall(null);
    setInCallPeerId(null);
    startElapsed();
    startQualityPoll();
  }, [getMedia, showToast, joinGroupSignal, fetchProfile, connectGroupWith, startElapsed, startQualityPoll]);

  const facingRef = useRef<'user' | 'environment'>('user');
  const handledCallIdsRef = useRef<Set<string>>(new Set());

  const switchCamera = useCallback(async () => {
    try {
      const next = facingRef.current === 'user' ? 'environment' : 'user';
      const fresh = await navigator.mediaDevices.getUserMedia({ video: { facingMode: next } });
      const newTrack = fresh.getVideoTracks()[0];
      if (!newTrack) { fresh.getTracks().forEach((tr) => tr.stop()); return; }
      const senders: RTCRtpSender[] = [];
      const one = rtcStateRef.current.peer;
      if (one) senders.push(...one.getSenders());
      groupPcsRef.current.forEach((pc) => senders.push(...pc.getSenders()));
      let replaced = false;
      for (const s of senders) {
        if (s.track && s.track.kind === 'video') {
          try { await s.replaceTrack(newTrack); replaced = true; } catch { /* ignore */ }
        }
      }
      if (!replaced) { newTrack.stop(); showToast('No camera to switch'); return; }
      const local = rtcStateRef.current.localStream;
      if (local) {
        local.getVideoTracks().forEach((tr) => { if (tr !== newTrack) { tr.stop(); local.removeTrack(tr); } });
        local.addTrack(newTrack);
        rtcStateRef.current.localStream = new MediaStream(local.getTracks());
      }
      facingRef.current = next;
      setRtc((prev) => ({ ...prev, localStream: rtcStateRef.current.localStream }));
      showToast(next === 'environment' ? 'Back camera on' : 'Front camera on');
    } catch { showToast('Could not switch camera'); }
  }, [showToast]);

  const toggleSpeaker = useCallback(async () => {
    const el = mediaElRef.current as (HTMLMediaElement & { setSinkId?: (id: string) => Promise<void>; sinkId?: string }) | null;
    if (!el || typeof el.setSinkId !== 'function') { showToast('Speaker control is not available in this browser'); return; }
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      const outs = list.filter((d) => d.kind === 'audiooutput');
      if (outs.length < 2) { showToast('Only one audio output found'); return; }
      const cur = el.sinkId || 'default';
      const idx = outs.findIndex((d) => d.deviceId === cur);
      const nxt = outs[(idx + 1) % outs.length];
      await el.setSinkId(nxt.deviceId);
      showToast(`Speaker: ${nxt.label || 'default output'}`);
    } catch { showToast('Could not switch speaker'); }
  }, [showToast]);

  /* ---------------- v5.4: voice → video mid-call (1:1) ---------------- */
  // remote side turned its camera on → flip our layout to video (WhatsApp style)
  const onRemoteVideoOn = useCallback(() => {
    const ac = activeCallRef.current;
    if (!ac || ac.isGroup || ac.type === 'video') return;
    const next: ActiveCall = { ...ac, type: 'video' };
    activeCallRef.current = next;
    setActiveCall(next);
    setRtc((p) => ({ ...p, camOn: !!p.localStream?.getVideoTracks().length }));
    showToast(`📹 ${ac.otherUser?.display_name || 'They'} switched to video`);
  }, [showToast]);

  const upgradeToVideo = useCallback(async () => {
    const ac = activeCallRef.current;
    const peer = rtcStateRef.current.peer;
    const local = rtcStateRef.current.localStream;
    if (!ac || ac.isGroup || !peer || !local) return;
    if (local.getVideoTracks().length) return; // already sending video
    let cam: MediaStream;
    try {
      cam = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
    } catch {
      showToast('Camera blocked — allow camera access to switch to video');
      return;
    }
    const track = cam.getVideoTracks()[0];
    if (!track) return;
    facingRef.current = 'user';
    try {
      // reuse a video transceiver the other side already negotiated (they went video first)
      const tx = peer.getTransceivers().find((t) => !(t as any).stopped && t.receiver.track?.kind === 'video' && !t.sender.track);
      if (tx) {
        await tx.sender.replaceTrack(track);
        try { (tx.sender as any).setStreams?.(local); } catch { /* optional */ }
        try { tx.direction = 'sendrecv'; } catch { /* ignore */ }
      } else {
        peer.addTrack(track, local);
      }
    } catch {
      track.stop();
      showToast('Could not turn on video');
      return;
    }
    local.addTrack(track);
    const fresh = new MediaStream(local.getTracks());
    rtcStateRef.current.localStream = fresh;
    const next: ActiveCall = { ...ac, type: 'video' };
    activeCallRef.current = next;
    setActiveCall(next);
    setRtc((p) => ({ ...p, localStream: fresh, camOn: true }));
    const ch = signalChannelRef.current;
    if (ch) {
      supabase.channel(ch).send({ type: 'broadcast', event: 'video-on', payload: {} }).catch(() => {});
      // only the offerer renegotiates — the callee asks the caller to send a fresh offer
      if (ac.direction === 'incoming') {
        supabase.channel(ch).send({ type: 'broadcast', event: 'reneg-request', payload: {} }).catch(() => {});
      }
    }
  }, [showToast]);

  const urlB64ToUint8Array = useCallback((b64: string) => {
    const pad = '='.repeat((4 - (b64.length % 4)) % 4);
    const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
    const out = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }, []);

  const refreshPushStatus = useCallback(async () => {
    try {
      if (typeof window === 'undefined' || !('serviceWorker' in navigator) || typeof PushManager === 'undefined') {
        setPushStatus('unsupported');
        return;
      }
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      setPushStatus(sub ? 'on' : 'off');
    } catch { setPushStatus('off'); }
  }, []);

  const subscribePush = useCallback(async (enable: boolean): Promise<boolean> => {
    try {
      if (typeof window === 'undefined' || !('serviceWorker' in navigator) || typeof PushManager === 'undefined') {
        setPushStatus('unsupported');
        return false;
      }
      const reg = await navigator.serviceWorker.ready;
      if (!enable) {
        const sub = await reg.pushManager.getSubscription();
        if (sub) {
          const endpoint = sub.endpoint;
          await sub.unsubscribe().catch(() => {});
          await supabase.from('push_subscriptions').delete().eq('endpoint', endpoint);
        }
        setPushStatus('off');
        return true;
      }
      if (typeof Notification === 'undefined' || Notification.permission !== 'granted') {
        const p = await Notification.requestPermission();
        if (p !== 'granted') return false;
      }
      const keyRes = await fetch('/api/vapid-public-key').then((r) => r.json()).catch(() => ({ key: null }));
      if (!keyRes?.key) { showToast('Push is not configured on this server'); return false; }
      let sub = await reg.pushManager.getSubscription();
      if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64ToUint8Array(keyRes.key) });
      const json = sub.toJSON();
      if (!json.keys?.p256dh || !json.keys?.auth || !meRef.current) return false;
      const { error } = await supabase.from('push_subscriptions').upsert(
        { user_id: meRef.current.id, endpoint: sub.endpoint, p256dh: json.keys.p256dh, auth: json.keys.auth },
        { onConflict: 'endpoint' },
      );
      if (error) return false;
      setPushStatus('on');
      return true;
    } catch { return false; }
  }, [showToast, urlB64ToUint8Array]);

  const startCall = useCallback(async (calleeId: string, type: 'voice' | 'video') => {
    const user = meRef.current;
    if (!user || inCallRef.current || incomingRef.current) { showToast('Already in a call'); return; }
    mediaIntentRef.current = { kind: 'out', calleeId, type };
    const stream = await getMedia(type === 'video');
    if (!stream) return;

    // reuse the existing direct chat — never create a duplicate for calls
    const chatId = await findOrCreateDirectChat(calleeId);
    const chat = chatId ? { id: chatId } : null;

    // build peer + offer BEFORE inserting so the callee can ring with the offer in-row
    // (reliable — no broadcast race with the callee's subscription)
    let callIdForIce: string | null = null;
    const preIce: RTCIceCandidateInit[] = [];
    const peer = await buildPeer(stream, true, (cand) => {
      // persist every candidate on the row so a late-joining callee (opened via
      // push notification) can still connect — broadcast alone would be missed
      if (callIdForIce) bufferIceForRow(callIdForIce, cand);
      else { preIce.push(cand); if (preIce.length > 48) preIce.shift(); }
    });
    let offer: RTCSessionDescriptionInit;
    try {
      const o = await peer.createOffer();
      await peer.setLocalDescription(o);
      offer = peer.localDescription!.toJSON();
    } catch {
      showToast('Could not start call');
      stream.getTracks().forEach((t) => t.stop());
      return;
    }

    const { data: callRow, error } = await supabase
      .from('calls')
      .insert({
        caller_id: user.id,
        callee_id: calleeId,
        chat_id: chat?.id || null,
        type,
        status: 'ringing',
        offer,
      })
      .select()
      .single();
    if (error || !callRow) { showToast('Could not start call'); stream.getTracks().forEach((t) => t.stop()); return; }

    rtcStateRef.current.peer = peer;
    rtcStateRef.current.localStream = stream;
    setInCallPeerId(calleeId);
    callIdForIce = callRow.id;
    preIce.forEach((c) => bufferIceForRow(callRow.id, c));
    preIce.length = 0;
    renegotiationReady.add(peer); // from now on this peer may renegotiate (ICE restart)

    // subscribe for the answer BEFORE the callee can possibly reply
    const signalName = `rtc-signal-${callRow.id}`;
    signalChannelRef.current = signalName;
    const signal = supabase.channel(signalName);
    signal
      .on('broadcast', { event: 'answer' }, async ({ payload }) => {
        if (peer.signalingState === 'have-local-offer') {
          await peer.setRemoteDescription(payload.answer);
          stopRingback(); // they picked up
          setRtc((p) => (p.peer === peer && p.phase !== 'connected' ? { ...p, phase: 'connecting' } : p));
        }
      })
      .on('broadcast', { event: 'ice' }, async ({ payload }) => {
        try { await peer.addIceCandidate(payload.candidate); } catch { /* ignore */ }
      })
      .on('broadcast', { event: 'ringing' }, () => {
        // callee's device is actually ringing (WhatsApp: "Calling…" → "Ringing…")
        setRtc((p) => (p.peer === peer && (!p.phase || p.phase === 'calling') ? { ...p, phase: 'ringing' } : p));
      })
      .on('broadcast', { event: 'video-on' }, () => onRemoteVideoOn())
      .on('broadcast', { event: 'reneg-request' }, async () => {
        // callee switched to video — caller (offerer) renegotiates
        try {
          const hasVideo = peer.getTransceivers().some((t) => !(t as any).stopped && t.receiver.track?.kind === 'video');
          if (!hasVideo) { peer.addTransceiver('video', { direction: 'recvonly' }); return; } // → onnegotiationneeded
          if (peer.signalingState !== 'stable') return;
          const o = await peer.createOffer();
          await peer.setLocalDescription(o);
          supabase.channel(signalName).send({
            type: 'broadcast', event: 'offer', payload: { offer: peer.localDescription!.toJSON() },
          }).catch(() => {});
        } catch { /* ignore */ }
      })
      .subscribe();
    channelsRef.current.push(signal);
    startRingback(); // real ringback tone until they answer (or it ends)
    startQualityPoll();
    // closed-app ringing: hand off to the push edge function (no-op without secrets)
    supabase.functions.invoke('notify-call', {
      body: { callId: callRow.id, calleeId, type, callerName: user.display_name || user.username },
    }).catch(() => {});

    setRtc({
      peer, localStream: stream, remoteStream: null,
      micOn: true, camOn: type === 'video', elapsed: 0,
      quality: null, groupStreams: {}, phase: 'calling',
    });
    setActiveCall({ callId: callRow.id, otherUser: profilesCacheRef.current[calleeId] || (await fetchProfile(calleeId))!, type, direction: 'outgoing', chatId: chat?.id || null });
  }, [buildPeer, getMedia, fetchProfile, showToast, findOrCreateDirectChat, bufferIceForRow, startQualityPoll, onRemoteVideoOn]);

  const answerCall = useCallback(async () => {
    const inc = incomingRef.current;
    if (!inc) { showToast('The call has ended'); return; }
    if (inc.isGroup) { await joinGroupCall(); return; }
    if (!inc.offer) { showToast('The call has ended'); setIncomingCall(null); return; }
    stopRing(); // phone stopped ringing — we're in
    mediaIntentRef.current = { kind: 'in' };
    const stream = await getMedia(inc.type === 'video');
    if (!stream) return;

    signalChannelRef.current = `rtc-signal-${inc.callId}`;
    pendingIceRef.current = [];
    const peer = await buildPeer(stream, false);
    rtcStateRef.current.peer = peer;
    rtcStateRef.current.localStream = stream;
    await peer.setRemoteDescription(inc.offer);
    const answer = await peer.createAnswer();
    await peer.setLocalDescription(answer);
    // send the answer on the channel opened while ringing (make sure it is joined)
    const signal = callSignalRef.current || supabase.channel(`rtc-signal-${inc.callId}`);
    callSignalRef.current = signal;
    try { await signal.subscribe(); } catch { /* already joined */ }
    signal.send({
      type: 'broadcast', event: 'answer', payload: { answer: peer.localDescription!.toJSON() },
    }).catch(() => {});
    // flush ICE that arrived while ringing + everything the caller persisted on
    // the row (covers a callee who opened the app late via push notification)
    let rowIce: RTCIceCandidateInit[] = [];
    try {
      const { data: row } = await supabase.from('calls').select('ice_candidates').eq('id', inc.callId).single();
      rowIce = (row?.ice_candidates as RTCIceCandidateInit[] | null) || [];
    } catch { /* optional */ }
    const seenIce = new Set<string>();
    for (const c of [...rowIce, ...pendingIceRef.current.splice(0)]) {
      if (!c || !c.candidate || seenIce.has(c.candidate)) continue;
      seenIce.add(c.candidate);
      try { await peer.addIceCandidate(c); } catch { /* ignore */ }
    }

    await supabase.from('calls').update({ status: 'accepted', started_at: new Date().toISOString() }).eq('id', inc.callId);
    setInCallPeerId(inc.caller.id);
    setRtc((p) => ({ peer, localStream: stream, remoteStream: p.remoteStream, micOn: true, camOn: inc.type === 'video', elapsed: 0, quality: null, groupStreams: {}, phase: p.phase === 'connected' ? 'connected' : 'connecting' }));
    setActiveCall({ callId: inc.callId, otherUser: inc.caller, type: inc.type, direction: 'incoming', chatId: inc.chatId, offer: inc.offer });
    setIncomingCall(null);
    startElapsed();
    startQualityPoll();
  }, [buildPeer, getMedia, startElapsed, showToast, startQualityPoll, joinGroupCall]);

  const rejectCall = useCallback(async () => {
    const inc = incomingRef.current;
    if (!inc) return;
    stopRing();
    if (inc.isGroup) {
      // group decline: just stop ringing locally — the row keeps ringing for others
      setIncomingCall(null);
      showToast('Call declined');
      return;
    }
    await supabase.from('calls').update({ status: 'declined', ended_at: new Date().toISOString() }).eq('id', inc.callId);
    insertCallNote(inc.chatId, `Declined ${inc.type} call`);
    setIncomingCall(null);
    showToast('Call declined');
  }, [showToast, insertCallNote]);

  const finishCall = useCallback(async (status: 'ended' | 'declined' | 'missed' | 'cancelled') => {
    if (finishingRef.current) return;
    finishingRef.current = true;
    try {
      stopRing();
      stopRingback();
      stopQuality();
      setMediaGuide(null);
      mediaIntentRef.current = null;
      const ac = activeCallRef.current;
      const elapsed = rtcRef.current?.elapsed ?? 0;
      if (ac?.isGroup) {
        const meId = meRef.current?.id;
        try {
          sendGroup('g-leave', { from: meId });
          await supabase.from('call_participants')
            .update({ state: 'left', updated_at: new Date().toISOString() })
            .eq('call_id', ac.callId).eq('user_id', meId!);
          const { data: rest } = await supabase.from('call_participants')
            .select('user_id').eq('call_id', ac.callId).eq('state', 'joined');
          const othersLeft = (rest || []).filter((r) => r.user_id !== meId);
          if (!othersLeft.length) {
            // last one out ends the call for everyone (status-guarded)
            const { data: crow } = await supabase.from('calls').select('status').eq('id', ac.callId).single();
            const finalStatus = crow?.status === 'ringing' ? 'cancelled' : 'ended';
            await supabase.from('calls')
              .update({ status: finalStatus, ended_at: new Date().toISOString(), duration: elapsed })
              .eq('id', ac.callId).in('status', ['ringing', 'accepted']);
          }
        } catch { /* ignore */ }
        Array.from(groupPcsRef.current.keys()).forEach((uid2) => closeGroupPeer(uid2));
        if (groupChannelRef.current) {
          try { supabase.removeChannel(groupChannelRef.current); } catch { /* ignore */ }
          groupChannelRef.current = null;
        }
        groupCallIdRef.current = null;
        groupPendingIceRef.current = [];
        setGroupPeers({});
      }
      const callId = ac?.callId || incomingRef.current?.callId;
      if (callId && (status === 'ended' || status === 'declined')) playEnd();
      // single-writer note: only the outgoing side logs the in-chat call summary
      // (the remote side would otherwise write a second identical note)
      if (status === 'ended' && ac && ac.direction === 'outgoing') {
        const label = ac.type === 'video' ? 'Video call' : 'Voice call';
        insertCallNote(ac.chatId, elapsed > 0 ? `${label} · ${formatCallDuration(elapsed)}` : 'Cancelled call');
      }
      if (callId) {
        // caller hung up before anyone answered → 'cancelled' (the callee's Calls tab
        // shows it as a missed call, WhatsApp-style); otherwise the normal final status
        let done = false;
        if (status === 'ended' && ac && !ac.isGroup && ac.direction === 'outgoing') {
          const { data: cx } = await supabase.from('calls')
            .update({ status: 'cancelled', ended_at: new Date().toISOString(), duration: 0 })
            .eq('id', callId).eq('status', 'ringing').select('id');
          done = !!(cx && cx.length);
        }
        if (!done) {
          await supabase.from('calls')
            .update({ status, ended_at: new Date().toISOString(), duration: elapsed })
            .eq('id', callId)
            .in('status', ['ringing', 'accepted']);
        }
      }
      // v3: ended-call summary overlay
      try {
        const it = chatsRef.current.find((c) => c.chat.id === ac?.chatId);
        const name = it
          ? (it.chat.type === 'group' ? it.chat.name || 'Group call' : it.otherUser?.display_name || 'Call')
          : 'Call';
        setCallSummary({
          name,
          type: ac?.type === 'video' ? 'video' : 'voice',
          status,
          seconds: elapsed,
        });
      } catch { /* best-effort */ }
      stopAllTracks();
      setActiveCall(null);
      setIncomingCall(null);
      setInCallPeerId(null);
      activeCallRef.current = null;
      signalChannelRef.current = null;
      callSignalRef.current = null;
      pendingIceRef.current = [];
      setRtc({ peer: null, localStream: null, remoteStream: null, micOn: true, camOn: true, elapsed: 0, quality: null, groupStreams: {} });
      refreshCalls();
    } finally {
      setTimeout(() => { finishingRef.current = false; }, 800);
    }
  }, [stopAllTracks, refreshCalls, insertCallNote, stopQuality, sendGroup, closeGroupPeer]);

  const dismissMediaGuide = useCallback(() => {
    setMediaGuide(null);
    mediaIntentRef.current = null;
  }, []);

  const retryMediaGuide = useCallback(async () => {
    const intent = mediaIntentRef.current;
    setMediaGuide(null);
    if (!intent) return;
    if (intent.kind === 'out') await startCall(intent.calleeId, intent.type);
    else await answerCall();
  }, [startCall, answerCall]);

  const endCall = useCallback(() => finishCall('ended'), [finishCall]);

  /* ------------------------------------------------------ realtime wiring */
  const handleIncomingCall = useCallback(async (row: Call) => {
    const user = meRef.current;
    if (!user) return;
    // each call rings at most once: late realtime UPDATEs of the same row (ICE
    // candidate writes still carrying status 'ringing') must never re-ring it or
    // mark our OWN live call 'busy'
    if (activeCallRef.current?.callId === row.id || incomingRef.current?.callId === row.id) return;
    if (handledCallIdsRef.current.has(row.id)) return;
    handledCallIdsRef.current.add(row.id);
    if (handledCallIdsRef.current.size > 200) handledCallIdsRef.current = new Set(Array.from(handledCallIdsRef.current).slice(-100));
    setCallSummary(null); // a fresh ring clears any ended-call summary on screen
    const isGroup = !row.callee_id;
    if (inCallRef.current) {
      if (isGroup) return; // group rings are silently skipped while already in a call
      await supabase.from('calls').update({ status: 'busy', ended_at: new Date().toISOString() }).eq('id', row.id);
      insertCallNote(row.chat_id, `Missed ${row.type} call`);
      return;
    }
    const caller = await fetchProfile(row.caller_id);
    if (!caller) return;

    let ringSubtitle = '';
    const showRingNotif = () => {
      try {
        if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
        if (typeof document === 'undefined') return;
        if (!(document.hidden || (typeof document.hasFocus === 'function' && !document.hasFocus()))) return;
        const note = new Notification(caller.display_name, {
          body: (`Incoming ${row.type} call${ringSubtitle ? ' · ' + ringSubtitle : ''}`).trim(),
          tag: `call-${row.id}`,
          icon: '/icon.svg',
          data: { chatId: row.chat_id, type: 'call', callId: row.id },
          actions: [
            { action: 'accept', title: 'Accept' },
            { action: 'decline', title: 'Decline' },
          ],
        } as NotificationOptions);
        (note as any).onclick = (ev: any) => {
          const act = ev?.action;
          try { note.close(); } catch { /* ignore */ }
          window.focus();
          if (act === 'accept') {
            if (incomingRef.current?.callId === row.id) { answerCall().catch(() => {}); }
            else sessionStorage.setItem('zangi-pending-call-action', JSON.stringify({ action: 'accept', callId: row.id }));
          } else if (act === 'decline') {
            if (incomingRef.current?.callId === row.id) { rejectCall().catch(() => {}); }
          } else if (row.chat_id) {
            setActiveChat(row.chat_id);
          }
        };
      } catch { /* optional */ }
    };

    if (isGroup) {
      if (incomingRef.current?.callId === row.id) return;
      if (!row.chat_id) return;
      const chatIt = chatsRef.current.find((c) => c.chat.id === row.chat_id);
      const groupName = chatIt?.chat.name || 'Group call';
      ringSubtitle = groupName;
      joinGroupSignal(row.id);
      setIncomingCall({ callId: row.id, caller, type: row.type, chatId: row.chat_id, offer: null, isGroup: true, groupName });
      showRingNotif();
      return; // no per-member timeout — the push edge function marks the global miss
    }

    // ---- direct call: ICE buffer + renegotiation channel ----
    const signal = supabase.channel(`rtc-signal-${row.id}`);
    signal
      .on('broadcast', { event: 'ice' }, async ({ payload }) => {
        const peer = rtcStateRef.current.peer;
        if (peer && peer.remoteDescription) {
          try { await peer.addIceCandidate(payload.candidate); } catch { /* ignore */ }
        } else {
          pendingIceRef.current.push(payload.candidate);
        }
      })
      .on('broadcast', { event: 'offer' }, async ({ payload }) => {
        // caller-initiated ICE restart mid-call (renegotiation)
        const peer = rtcStateRef.current.peer;
        if (!peer || !inCallRef.current) return;
        try {
          await peer.setRemoteDescription(payload.offer);
          const a = await peer.createAnswer();
          await peer.setLocalDescription(a);
          const ch = signalChannelRef.current;
          if (ch) {
            supabase.channel(ch).send({
              type: 'broadcast', event: 'answer',
              payload: { answer: peer.localDescription!.toJSON() },
            }).catch(() => {});
          }
        } catch { /* ignore */ }
      })
      .on('broadcast', { event: 'video-on' }, () => onRemoteVideoOn())
      .subscribe((st) => {
        if (st !== 'SUBSCRIBED') return;
        // tell the caller this device is ringing (twice — their channel may join a beat later)
        const ack = () => { if (incomingRef.current?.callId === row.id) signal.send({ type: 'broadcast', event: 'ringing', payload: {} }).catch(() => {}); };
        ack();
        setTimeout(ack, 1500);
      });
    channelsRef.current.push(signal);
    callSignalRef.current = signal;
    // …then ring immediately: the offer travels in the call row itself (no broadcast race)
    if (incomingRef.current?.callId === row.id || inCallRef.current) return;
    if (!row.offer) return; // legacy row without offer — cannot be answered
    setIncomingCall({
      callId: row.id,
      caller,
      type: row.type,
      chatId: row.chat_id,
      offer: row.offer,
      isGroup: false,
    });
    showRingNotif();

    setTimeout(async () => {
      if (incomingRef.current?.callId === row.id && !inCallRef.current) {
        try {
          // status-guarded: the push edge function may have already marked it missed
          const { data } = await supabase.from('calls')
            .update({ status: 'missed', ended_at: new Date().toISOString() })
            .eq('id', row.id).eq('status', 'ringing').select('id');
          setIncomingCall(null);
          if (data && data.length) {
            insertCallNote(row.chat_id, `Missed ${row.type} call`);
            try {
              if (typeof Notification !== 'undefined' && Notification.permission === 'granted'
                  && typeof document !== 'undefined'
                  && (document.hidden || (typeof document.hasFocus === 'function' && !document.hasFocus()))) {
                new Notification(`Missed ${row.type} call`, {
                  body: `${caller.display_name} called you`,
                  tag: `missed-${row.id}`,
                  icon: '/icon.svg',
                  data: { chatId: row.chat_id },
                });
              }
            } catch { /* optional */ }
          }
        } catch { /* ignore */ }
      }
    }, 45000);
  }, [fetchProfile, insertCallNote, joinGroupSignal, answerCall, rejectCall, onRemoteVideoOn]);

  useEffect(() => {
    if (!me) return;
    let cancelled = false;

    refreshChats();
    refreshStatuses();
    refreshCalls();

    // drop ANY stale channels first: supabase-js caches channels by topic, so a
    // sign-out → sign-in with the same account would otherwise hand back an
    // already-subscribed channel and `.on()` would throw (killing this effect)
    try {
      supabase.getChannels().slice().forEach((c) => { try { supabase.removeChannel(c); } catch { /* ignore */ } });
    } catch { /* ignore */ }

    const chChats = supabase.channel(`rt-chats-${me.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chats' }, () => refreshChats())
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'chats' }, () => refreshChats())
      .subscribe((st) => {
        if (st === 'SUBSCRIBED') setConnStatus('ok');
        else if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT') setConnStatus('reconnecting');
      });

    const chMembers = supabase.channel(`rt-members-${me.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_members', filter: `user_id=eq.${me.id}` }, () => refreshChats())
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'chat_members', filter: `user_id=eq.${me.id}` }, () => refreshChats())
      .subscribe();

    const chMessages = supabase.channel(`rt-messages-${me.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (payload) => {
        const msg = payload.new as Message;
        // this client just received the message on the device → delivered
        if (msg.sender_id !== me.id && msg.type !== 'system') {
          supabase.from('message_deliveries')
            .upsert({ message_id: msg.id, user_id: me.id },
              { onConflict: 'message_id,user_id', ignoreDuplicates: true })
            .then(() => {});
        }
        setChats((prev) => {
          const idx = prev.findIndex((it) => it.chat.id === msg.chat_id);
          if (idx === -1) { refreshChats(); return prev; }
          const next = [...prev];
          next[idx] = { ...next[idx], lastMessage: msg, chat: { ...next[idx].chat, last_message_at: msg.created_at } };
          next.sort((a, b) => {
            if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
            return new Date(b.chat.last_message_at || b.chat.created_at).getTime()
              - new Date(a.chat.last_message_at || a.chat.created_at).getTime();
          });
          return next;
        });
        if (msg.sender_id !== me.id) {
          if (activeChatRef.current === msg.chat_id) {
            syncLastRead(msg.chat_id);
          } else {
            setChats((prev) => prev.map((it) => (it.chat.id === msg.chat_id ? { ...it, unread: it.unread + 1 } : it)));
          }
          try {
            const pf = prefsRef.current;
            const hidden = typeof document !== 'undefined' && document.hidden;
            const unfocused = typeof document !== 'undefined'
              && typeof document.hasFocus === 'function' && !document.hasFocus();
            // "backgrounded" = tab not in the foreground OR window unfocused —
            // exactly when a real app would fire an OS notification
            const bg = hidden || unfocused;
            const otherChat = activeChatRef.current !== msg.chat_id;
            const alertNow = bg || otherChat;
            // chime + buzz — like a real messenger, whenever it's not the open chat
            if (pf.sound && alertNow) playMsg();
            if (pf.vibrate && alertNow && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
              try { navigator.vibrate(bg ? [180, 90, 180] : 120); } catch { /* ignore */ }
            }
            // system notification ONLY when the app is actually in the background
            // (a visible, focused app shows in-app alerts instead — no OS spam)
            if (pf.notifications && typeof Notification !== 'undefined' && Notification.permission === 'granted'
                && bg) {
              const item = chatsRef.current.find((c) => c.chat.id === msg.chat_id);
              const title = item?.chat.type === 'group'
                ? (item.chat.name || 'Group chat')
                : (profilesCacheRef.current[msg.sender_id]?.display_name || 'Hydro');
              const body = !pf.previews
                ? 'New message'
                : msg.type === 'image' ? '📷 Photo' : msg.type === 'file' ? '📎 File' : msg.content;
              const payload: NotificationOptions = {
                body,
                tag: msg.chat_id,
                icon: '/icon.svg',
                badge: '/icon.svg',
                data: { chatId: msg.chat_id },
              };
              // prefer the service worker: the notification survives a frozen
              // background tab and sw.js handles the click → opens the chat
              (async () => {
                if ('serviceWorker' in navigator) {
                  try {
                    const reg = await navigator.serviceWorker.ready;
                    await reg.showNotification(title, payload);
                    return;
                  } catch { /* fall through */ }
                }
                const note = new Notification(title, payload);
                note.onclick = () => {
                  window.focus();
                  note.close();
                  setActiveChat(msg.chat_id);
                };
              })().catch(() => { /* notifications optional */ });
            }
          } catch { /* notifications optional */ }
        }
        if (activeChatRef.current === msg.chat_id) {
          setMessages((prev) => {
            if (!prev) return prev;
            if (prev.some((m) => m.id === msg.id)) return prev;
            // drop our optimistic twin if the real row arrived first
            const cleaned = prev.filter((m) => !(m.id.startsWith('tmp-')
              && m.chat_id === msg.chat_id && m.sender_id === msg.sender_id && m.content === msg.content));
            return [...cleaned, msg];
          });
          if (msg.sender_id !== me.id && prefsRef.current.readReceipts) {
            supabase.from('message_reads').upsert(
              { message_id: msg.id, user_id: me.id },
              { onConflict: 'message_id,user_id' },
            ).then(() => {});
          }
        }
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages' }, (payload) => {
        const msg = payload.new as Message;
        if (activeChatRef.current === msg.chat_id) {
          setMessages((prev) => prev?.map((m) => (m.id === msg.id ? msg : m)) || prev);
        }
        setChats((prev) => prev.map((it) => (it.lastMessage?.id === msg.id ? { ...it, lastMessage: msg } : it)));
      })
      .subscribe();

    const chProfiles = supabase.channel(`rt-profiles-${me.id}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'profiles' }, (payload) => {
        const p = payload.new as Profile;
        setProfilesCache((prev) => ({ ...prev, [p.id]: p }));
        if (p.id === me.id) setMe((prev) => (prev ? { ...prev, ...p } : prev));
        setChats((prev) => prev.map((it) => ({
          ...it,
          otherUser: it.otherUser?.id === p.id ? p : it.otherUser,
          members: it.members.map((m) => (m.id === p.id ? p : m)),
        })));
      })
      .subscribe();

    const chPresence = supabase.channel(`presence-${me.id}`);
    chPresence
      .on('presence', { event: 'sync' }, () => {
        const state = chPresence.presenceState<Record<string, unknown>>();
        const online: Record<string, boolean> = {};
        const seen: Record<string, string> = {};
        Object.keys(state).forEach((uid) => {
          const metas = state[uid];
          if (metas?.length) {
            online[uid] = true;
            const m = metas[0] as { at?: string };
            if (m?.at) seen[uid] = m.at;
          }
        });
        setOnlineMap(online);
        setLastSeenMap((prev) => ({ ...prev, ...seen }));
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await chPresence.track({ at: new Date().toISOString(), online: true });
          const { data: rows } = await supabase
            .from('profiles').select('id, last_seen')
            .neq('id', me.id).not('last_seen', 'is', null).limit(500);
          const seen: Record<string, string> = {};
          (rows || []).forEach((r: any) => { if (r.last_seen) seen[r.id] = r.last_seen; });
          setLastSeenMap((prev) => ({ ...prev, ...seen }));
        }
      });

    const chCalls = supabase.channel(`rt-calls-${me.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'calls' }, (payload) => {
        const row = payload.new as Call;
        if (row.status !== 'ringing') return;
        if (row.callee_id === me.id) { handleIncomingCall(row); return; }
        // group call: RLS already limits us to chats we belong to
        if (!row.callee_id && row.chat_id && chatsRef.current.some((c) => c.chat.id === row.chat_id)) {
          handleIncomingCall(row);
        }
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'calls' }, (payload) => {
        const row = payload.new as Call;
        if (row.callee_id === me.id && row.status === 'ringing' && !incomingRef.current) {
          handleIncomingCall(row);
        }
        // a ringing screen must die when the call stops being ringable
        // (global missed from the push edge function, remote cancel, busy…)
        if (incomingRef.current && row.id === incomingRef.current.callId
            && ['missed', 'declined', 'cancelled', 'ended', 'busy'].includes(row.status)) {
          stopRing();
          const who = incomingRef.current.caller?.display_name || 'someone';
          if (row.status === 'missed' || row.status === 'cancelled' || row.status === 'ended') {
            showToast(`📵 Missed ${row.type} call from ${who}`);
          }
          setIncomingCall(null);
        }
        const ac = activeCallRef.current;
        if (ac && row.id === ac.callId && row.status === 'accepted') {
          stopRingback();
          if (!elapsedTimer.current) startElapsed(); // outgoing side starts its timer on answer
        }
        if (ac && row.id === ac.callId) {
          if (['declined', 'missed', 'busy', 'cancelled'].includes(row.status)) {
            finishCall(row.status as 'declined');
          } else if (row.status === 'ended') {
            finishCall('ended');
          }
        }
        if (row.caller_id === me.id && ac && row.id === ac.callId && row.status === 'ended' && !inCallRef.current) {
          finishCall('ended');
        }
        refreshCalls();
      })
      .subscribe();

    const chParts = supabase.channel(`rt-cparts-${me.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'call_participants' }, async (payload) => {
        const row = payload.new as { call_id: string; user_id: string };
        if (!row || row.user_id === me.id) return;
        const ac = activeCallRef.current;
        if (!ac || !ac.isGroup || ac.callId !== row.call_id) return;
        if (ac.direction === 'outgoing') {
          stopRingback();
          if (!elapsedTimer.current) startElapsed();
          await supabase.from('calls')
            .update({ status: 'accepted', started_at: new Date().toISOString() })
            .eq('id', row.call_id).eq('status', 'ringing');
        }
        const pr = await fetchProfile(row.user_id);
        if (pr) setGroupPeers((prev) => ({ ...prev, [row.user_id]: pr }));
        const local = rtcStateRef.current.localStream;
        if (local) await connectGroupWith(row.user_id, local);
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'call_participants' }, (payload) => {
        const row = payload.new as { call_id: string; user_id: string; state: string };
        if (row.state === 'left' && row.user_id !== me.id) closeGroupPeer(row.user_id);
      })
      .subscribe();

    const chStatuses = supabase.channel(`rt-statuses-${me.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'statuses' }, () => refreshStatuses())
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'statuses' }, () => refreshStatuses())
      .subscribe();

    const chContacts = supabase.channel(`rt-contacts-${me.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'contacts', filter: `user_id=eq.${me.id}` }, () => fetchContactProfiles())
      .subscribe();

    const chReads = supabase.channel(`rt-reads-${me.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'message_reads' }, (payload) => {
        const row = payload.new as { message_id: string; user_id: string };
        if (!row?.message_id || row.user_id === me.id) return;
        setMessageReads((prev) => {
          const arr = new Set(prev[row.message_id] || []);
          if (arr.has(row.user_id)) return prev;
          arr.add(row.user_id);
          return { ...prev, [row.message_id]: Array.from(arr) };
        });
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'message_deliveries' }, (payload) => {
        const row = payload.new as { message_id: string; user_id: string };
        if (!row?.message_id || row.user_id === me.id) return;
        setMessageDeliveries((prev) => {
          const arr = new Set(prev[row.message_id] || []);
          if (arr.has(row.user_id)) return prev;
          arr.add(row.user_id);
          return { ...prev, [row.message_id]: Array.from(arr) };
        });
      })
      .subscribe();

    // audio must be unlocked by a real gesture before background chimes can
    // play — arm on first pointer/key (permission prompt is handled by the
    // NotifyPrompt card, which requests from a user gesture where browsers allow it)
    armAudioUnlock();

    // service worker: notification clicks reopen the app on the right chat
    if (!swHooked && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      swHooked = true;
      navigator.serviceWorker.register('/sw.js').catch(() => {});
      navigator.serviceWorker.addEventListener('message', (ev: MessageEvent) => {
        const d = ev.data as { type?: string; chatId?: string | null } | null;
        if (d && d.type === 'hydro-open-chat') {
          if (d.chatId) setActiveChat(d.chatId);
          window.focus();
        }
        if (d && d.type === 'hydro-call-action') {
          const act = (d as { action?: string; callId?: string });
          window.focus();
          const inc = incomingRef.current;
          if (inc && act.callId && inc.callId === act.callId) {
            if (act.action === 'accept') answerCall().catch(() => {});
            else rejectCall().catch(() => {});
          } else if (act.callId && act.action) {
            sessionStorage.setItem('zangi-pending-call-action', JSON.stringify({ action: act.action, callId: act.callId }));
          }
        }
      });
    }

    const goOffline = () => setConnStatus('reconnecting');
    const goOnline = () => { setConnStatus('ok'); flushRef.current().catch(() => {}); };
    window.addEventListener('offline', goOffline);
    window.addEventListener('online', goOnline);
    if (typeof navigator !== 'undefined' && navigator.onLine) {
      window.setTimeout(() => { flushRef.current().catch(() => {}); }, 1500);
    }

    chPresence.track({ at: new Date().toISOString(), online: prefsRef.current.lastSeen }).catch(() => {});
    const beat = setInterval(() => {
      chPresence.track({ at: new Date().toISOString(), online: prefsRef.current.lastSeen }).catch(() => {});
    }, 30000);

    const chans = [chChats, chMembers, chMessages, chProfiles, chPresence, chCalls, chStatuses, chContacts, chReads];
    channelsRef.current.push(...chans);

    return () => {
      if (cancelled) return;
      cancelled = true;
      clearInterval(beat);
      window.removeEventListener('offline', goOffline);
      window.removeEventListener('online', goOnline);
      chans.forEach((c) => supabase.removeChannel(c));
      channelsRef.current = channelsRef.current.filter((c) => !chans.includes(c));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me?.id]);

  // ensure the typing broadcast channel exists for the open chat
  useEffect(() => {
    if (!activeChatId) return;
    ensureTypingChannel(activeChatId);
  }, [activeChatId, ensureTypingChannel]);

  // prune expired typing indicators
  useEffect(() => {
    const iv = setInterval(() => {
      setTypingMap((prev) => {
        const now = Date.now();
        let changed = false;
        const next: Record<string, Record<string, number>> = {};
        for (const [chat, users] of Object.entries(prev)) {
          const nu: Record<string, number> = {};
          for (const [u, exp] of Object.entries(users)) {
            if (exp > now) nu[u] = exp;
            else changed = true;
          }
          if (Object.keys(nu).length) next[chat] = nu;
          else if (Object.keys(users).length) changed = true;
        }
        return changed ? next : prev;
      });
    }, 1000);
    return () => clearInterval(iv);
  }, []);

  // mark others' messages as read (rows power read receipts on the sender side)
  useEffect(() => {
    const user = meRef.current;
    if (!user || !messages || !messagesChatId || !prefsRef.current.readReceipts) return;
    if (activeChatRef.current !== messagesChatId) return;
    const rows = messages
      .filter((m) => m.sender_id !== user.id)
      .map((m) => ({ message_id: m.id, user_id: user.id }));
    if (!rows.length) return;
    supabase.from('message_reads')
      .upsert(rows, { onConflict: 'message_id,user_id', ignoreDuplicates: true })
      .then(() => {});
  }, [messages, messagesChatId]); // eslint-disable-line react-hooks/exhaustive-deps

  // mark freshly-received messages as delivered on this device
  useEffect(() => {
    const user = meRef.current;
    if (!user || !messages || !messagesChatId) return;
    if (activeChatRef.current !== messagesChatId) return;
    const rows = messages
      .filter((m) => m.sender_id !== user.id && m.type !== 'system')
      .map((m) => ({ message_id: m.id, user_id: user.id }));
    if (!rows.length) return;
    supabase.from('message_deliveries')
      .upsert(rows, { onConflict: 'message_id,user_id', ignoreDuplicates: true })
      .then(() => {});
  }, [messages, messagesChatId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => stopAllTracks(), [stopAllTracks]);

  // global keyboard shortcuts: Ctrl+K / Ctrl+/ focus search, Ctrl+Shift+N new chat
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;
      const key = e.key.toLowerCase();
      if (key === 'k') {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent('zangi-focus-search'));
      } else if (e.key === '/') {
        e.preventDefault();
        setScreen({ id: 'shortcuts' });
      } else if (e.shiftKey && key === 'n') {
        e.preventDefault();
        setScreen({ id: 'new-chat' });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // text size preference scales the whole UI
  useEffect(() => {
    const z = prefs.fontSize === 'sm' ? 0.94 : prefs.fontSize === 'lg' ? 1.12 : 1;
    document.documentElement.style.zoom = String(z);
  }, [prefs.fontSize]);

  // keep the push toggle in sync with the browser subscription
  useEffect(() => { refreshPushStatus(); }, [refreshPushStatus]);

  // remember ?call-action= sent by the service worker (app may have just been
  // opened from a closed state, possibly through sign-in first)
  useEffect(() => {
    try {
      const q = new URLSearchParams(window.location.search);
      const act = q.get('call-action');
      const cid = q.get('callId');
      if (act && cid) {
        sessionStorage.setItem('zangi-pending-call-action', JSON.stringify({ action: act, callId: cid }));
        q.delete('call-action');
        q.delete('callId');
        const qs = q.toString();
        window.history.replaceState({}, '', window.location.pathname + (qs ? `?${qs}` : '') + window.location.hash);
      }
    } catch { /* ignore */ }
  }, []);

  // run a pending accept/decline as soon as the matching call rings
  useEffect(() => {
    if (!incomingCall) return;
    try {
      const raw = sessionStorage.getItem('zangi-pending-call-action');
      if (!raw) return;
      const pend = JSON.parse(raw) as { action: string; callId: string };
      if (pend.callId !== incomingCall.callId) return;
      sessionStorage.removeItem('zangi-pending-call-action');
      if (pend.action === 'accept') setTimeout(() => { answerCall().catch(() => {}); }, 400);
      else rejectCall();
    } catch { /* ignore */ }
  }, [incomingCall, answerCall, rejectCall]);

  const value = useMemo<AppState>(() => ({
    me, loading, chats, contacts, contactProfiles, profilesCache,
    messages, messagesChatId, activeChatId, onlineMap, lastSeenMap,
    messageReads, messageDeliveries, queuedIds, typingMap, pendingForward, connStatus, uploading,
    screen, openScreen, closeScreen, prefs, setPref, theme, setTheme, lang, setLang, t,
    readingChatId, statuses, calls, incomingCall, activeCall, inCallPeerId,
    searchResults, toast, rtc, mediaGuide,
    setMe, signIn, signUp, signOut, refreshMe, updateProfile,
    refreshChats, setActiveChat, openChatWith, loadMoreMessages, sendMessage, sendFile,
    markRead, sendTyping, editMessage, forwardMessage, clearChat, leaveGroup, removeGroupMember,
    setPendingForward, toggleReaction, togglePin, toggleMute, deleteMessage,
    archiveChat, toggleStarMessage, togglePinMessage, setChatMute, deleteAccount,
    callSummary, setCallSummary,
    createGroup, addGroupMembers,
    setContactMute, removeContact, blockContact, fetchProfile,
    searchUsers, clearSearch,
    refreshStatuses, addStatus, markStatusViewed,
    refreshCalls, startCall, answerCall, rejectCall, endCall, startGroupCall, upgradeToVideo,
    switchCamera, toggleSpeaker, subscribePush, pushStatus, mediaElRef, groupPeers,
    dismissMediaGuide, retryMediaGuide,
    setRtcPatch, setToast: showToast,
  }), [
    me, loading, chats, contacts, contactProfiles, profilesCache,
    messages, messagesChatId, activeChatId, onlineMap, lastSeenMap,
    messageReads, messageDeliveries, offlineQueue, typingMap, pendingForward, connStatus, uploading,
    screen, openScreen, closeScreen, prefs, setPref, theme, setTheme, lang, setLang, t,
    readingChatId, statuses, calls, incomingCall, activeCall, inCallPeerId,
    searchResults, toast, rtc, mediaGuide,
    signIn, signUp, signOut, refreshMe, updateProfile,
    refreshChats, setActiveChat, openChatWith, loadMoreMessages, sendMessage, sendFile,
    markRead, sendTyping, editMessage, forwardMessage, clearChat, leaveGroup, removeGroupMember,
    setPendingForward, toggleReaction, togglePin, toggleMute, deleteMessage,
    archiveChat, toggleStarMessage, togglePinMessage, setChatMute, deleteAccount,
    callSummary, setCallSummary,
    createGroup, addGroupMembers,
    setContactMute, removeContact, blockContact, fetchProfile,
    searchUsers, clearSearch,
    refreshStatuses, addStatus, markStatusViewed,
    refreshCalls, startCall, answerCall, rejectCall, endCall, startGroupCall, upgradeToVideo,
    switchCamera, toggleSpeaker, subscribePush, pushStatus, mediaElRef, groupPeers,
    dismissMediaGuide, retryMediaGuide,
    setRtcPatch, showToast,
  ]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
