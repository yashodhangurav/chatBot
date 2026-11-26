import { AiProvider } from './chat';
import { ChatMode } from './agent';

export type UserRole = 'user' | 'admin';
export type ThemePreference = 'system' | 'light' | 'dark';
export type VoiceLanguagePreference = 'en-IN' | 'hi-IN';

export interface UserPreferencesDTO {
  theme: ThemePreference;
  preferredProvider: AiProvider;
  preferredModel: string;
  preferredChatMode: ChatMode;
  voiceLanguage: VoiceLanguagePreference;
  speechRate: number;
  autoSpeak: boolean;
}

export interface SafeUserDTO {
  id: string;
  name: string;
  email: string;
  avatar?: string;
  role: UserRole;
  isEmailVerified: boolean;
  authProvider: string;
  preferences: UserPreferencesDTO;
  lastLoginAt?: string;
  createdAt: string;
  updatedAt: string;
}
