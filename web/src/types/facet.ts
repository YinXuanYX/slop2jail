import type { Gender } from '../lib/genders';

export type AttributeKey = 'looks' | 'competence' | 'real' | 'humble' | 'normality';

export type MotionMode = 'full' | 'balanced' | 'reduced';
export type ThemeName = 'charcoal' | 'slate' | 'graphite' | 'daylight';
export type TierLetter = 'S' | 'A' | 'B' | 'C' | 'D' | 'F';

export interface Member {
  id: string;
  username: string;
  displayName: string;
  role: 'admin' | 'member';
  linkedProfileId?: string;
}

export interface Preferences {
  theme: ThemeName;
  customAccent: string;
  motionMode: MotionMode;
  defaultBlindMode: boolean;
}

export interface AppSettings {
  app_title: string;
  normality_description: string;
  overall_formula_status: string;
  trend_window_days: string;
}

export interface AuthMeResponse {
  authenticated: boolean;
  csrfToken?: string;
  member?: Member;
  preferences?: Preferences;
  settings: AppSettings;
}

export interface ProfileStats {
  ratingCount: number;
  looks: number | null;
  competence: number | null;
  real: number | null;
  humble: number | null;
  normality: number | null;
}

export interface MyRating {
  id: string;
  looks: number;
  competence: number;
  real: number;
  humble: number;
  normality: number;
  isAnonymous?: boolean;
  blindModeUsed?: boolean;
  version?: number;
  review?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ProfileSummary {
  gender: Gender;
  id: string;
  displayName: string;
  nickname: string;
  categoryId?: string;
  categoryName: string;
  categoryColor: string;
  description?: string;
  avatarSeed: string;
  hasAvatar: boolean;
  avatarUrl: string;
  isSelfLinked?: boolean;
  linkedMemberId?: string;
  createdBy?: string;
  creatorName?: string;
  canEdit?: boolean;
  tags?: string[];
  createdAt?: string;
  updatedAt?: string;
  stats: ProfileStats;
  myRating?: MyRating | null;
  recentDistinctRaters?: number;
  ratingCount?: number;
}

export interface AuthorView {
  displayName: string;
  username?: string;
  isAnonymous: boolean;
  isMine: boolean;
}

export interface ReviewItem {
  id: string;
  ratingId: string;
  body: string;
  moderatedRemoved: boolean;
  moderatedReason: string;
  author: AuthorView;
  scores: Record<AttributeKey, number>;
  createdAt: string;
  updatedAt: string;
}

export interface CommentItem {
  id: string;
  body: string;
  moderatedRemoved: boolean;
  moderatedReason: string;
  author: AuthorView;
  createdAt: string;
  updatedAt: string;
}

export interface ChatAttachment {
  id: string;
  url: string;
  name: string;
  mime: string;
  size: number;
  /** Set only for images that can be shown inline. */
  width?: number;
  height?: number;
}

/** A member who can be, or was, tagged with "@username". */
export interface ChatMention {
  username: string;
  displayName: string;
  isMe: boolean;
}

export interface ChatReaction {
  emoji: string;
  names: string[];
  mine: boolean;
}

/** The start of the message a reply answers. The author is null once that message is deleted. */
export interface ChatQuote {
  id: number;
  author: AuthorView | null;
  body: string;
  mentions: ChatMention[];
  attachmentName?: string;
}

export interface ChatMessage {
  id: number;
  /** Empty when the message is only attachments. */
  body: string;
  attachments: ChatAttachment[];
  mentions: ChatMention[];
  author: AuthorView;
  createdAt: string;
  editedAt?: string;
  replyTo?: ChatQuote;
  reactions: ChatReaction[];
}

export interface ChatPage {
  /** Oldest first. */
  messages: ChatMessage[];
  hasMore: boolean;
}

export interface ProfileBadge {
  key: string;
  title: string;
  description: string;
  ruleType: string;
  minSampleSize: number;
  icon: string;
  earned: boolean;
  gatedByFormula: boolean;
  summary: string;
}

export interface MemberAchievement {
  key: string;
  title: string;
  description: string;
  ruleType: string;
  threshold: number;
  minSampleSize: number;
  icon: string;
  progress: number;
  unlocked: boolean;
  gatedByFormula: boolean;
}

export interface HistoryPoint {
  at: string;
  action: string;
  ratingCount: number;
  looks: number | null;
  competence: number | null;
  real: number | null;
  humble: number | null;
  normality: number | null;
}

export interface ProfileDetailResponse {
  profile: ProfileSummary & { canEdit: boolean; creatorName: string; tags: string[] };
  myRating: MyRating | null;
  blindModeActive: boolean;
  overallFormulaStatus: string;
  selfLinkAliasNote: string;
  anonymityPrivacyNotice: string;
  stats: ProfileStats | null;
  distributions: Record<AttributeKey, number[]> | null;
  extremes: {
    highest: { key: AttributeKey; label: string; value: number } | null;
    lowest: { key: AttributeKey; label: string; value: number } | null;
  } | null;
  history: HistoryPoint[];
  reviews: ReviewItem[];
  comments: CommentItem[];
  badges: ProfileBadge[];
}

export interface Category {
  id: string;
  name: string;
  color: string;
  created_at?: string;
}

export interface LeaderboardEntry {
  gender?: string;
  rank: number;
  tied: boolean;
  movement: number | null;
  profileId: string;
  displayName: string;
  nickname: string;
  categoryName: string;
  categoryColor: string;
  avatarSeed: string;
  hasAvatar: boolean;
  avatarUrl: string;
  score: number;
  ratingCount: number;
}

export interface TierCardItem {
  gender?: string;
  profileId: string;
  displayName: string;
  nickname: string;
  avatarSeed: string;
  hasAvatar: boolean;
  avatarUrl: string;
  categoryName: string;
  ratingCount: number;
  tier?: TierLetter;
  position?: number;
}
