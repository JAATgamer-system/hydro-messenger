export interface Profile {
  id: string;
  zangi_number: string;
  username: string | null;
  display_name: string;
  avatar_url: string | null;
  bio: string;
  about: string;
  is_premium: boolean;
  is_online: boolean;
  last_seen: string;
  wallpaper: string;
  created_at: string;
}

export interface Chat {
  id: string;
  type: 'direct' | 'group';
  name: string | null;
  avatar_url: string | null;
  created_by: string | null;
  last_message_at: string;
  created_at: string;
}

export interface ChatMember {
  id: string;
  chat_id: string;
  user_id: string;
  role: string;
  pinned: boolean;
  muted: boolean;
  joined_at: string;
}

export interface Message {
  id: string;
  chat_id: string;
  sender_id: string;
  content: string;
  type: 'text' | 'image' | 'file' | 'audio' | 'system';
  file_url: string | null;
  file_name: string | null;
  file_size: number | null;
  reply_to: string | null;
  reactions: Record<string, string[]>;
  forwarded_from?: string | null;
  pinned?: boolean;
  starred_by?: string[];
  edited: boolean;
  deleted_for_everyone: boolean;
  expires_at: string | null;
  created_at: string;
}

export interface Contact {
  id: string;
  user_id: string;
  contact_id: string;
  blocked: boolean;
  muted: boolean;
  created_at: string;
}

export interface Call {
  id: string;
  caller_id: string;
  callee_id: string | null;
  chat_id: string | null;
  type: 'voice' | 'video';
  status: 'ringing' | 'accepted' | 'declined' | 'missed' | 'ended' | 'busy' | 'cancelled';
  started_at: string;
  ended_at: string | null;
  duration: number;
  created_at?: string;
  offer?: RTCSessionDescriptionInit | null;
}

export interface Status {
  id: string;
  user_id: string;
  media_url: string | null;
  caption: string;
  type: 'text' | 'image';
  expires_at: string;
  created_at: string;
}

export interface ChatListItem {
  chat: Chat;
  members: Profile[];
  otherUser: Profile | null;
  lastMessage: Message | null;
  unread: number;
  pinned: boolean;
  muted: boolean;
  myRole: string;
  lastReadAt: string | null;
  clearedAt: string | null;
  archived: boolean;
  muteExpiresAt: string | null;
}

export interface IncomingCall {
  callId: string;
  caller: Profile;
  type: 'voice' | 'video';
  chatId: string | null;
  offer: RTCSessionDescriptionInit | null;
  isGroup?: boolean;
  groupName?: string | null;
}

export interface ActiveCall {
  callId: string;
  otherUser: Profile | null;
  type: 'voice' | 'video';
  direction: 'outgoing' | 'incoming';
  chatId: string | null;
  offer?: RTCSessionDescriptionInit | null;
  isGroup?: boolean;
  groupName?: string | null;
}

export interface CallQuality {
  level: 'good' | 'fair' | 'poor';
  loss: number;
  rtt: number;
  down: number;
  up: number;
  fps: number | null;
}
