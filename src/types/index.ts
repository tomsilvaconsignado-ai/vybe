export type ProfileType =
  | 'couple'             // Casal
  | 'single_female'      // Mulher solteira
  | 'single_male'        // Homem solteiro
  | 'single_other'       // Pessoa solteira (não binária, fluida e outras identidades)
  | 'joint_profile'      // Perfil conjunto (dupla/trio consensual)
  | 'polyamorous';       // Poliamor / Outro formato consensual

export type LocationPrivacy = 'city' | 'approximate_region' | 'hidden';

export type AlbumVisibility = 'public' | 'connections_only' | 'private_vault';

export interface JointPartner {
  id: string;
  name: string;
  age: number;
  gender: string;
  orientation?: string;
  consentConfirmed: boolean;
  avatarUrl?: string;
  bio?: string;
}

// Respostas da aba opcional de preferências: id da pergunta -> opção (ou opções) escolhidas
export type PreferenceExtras = Record<string, string | string[]>;

export interface CompatibilityPreferences {
  objectives: string[];              // e.g. ['conhecer_casais', 'amizades', 'conhecer_terceira_pessoa']
  interestedIn: ('couples' | 'singles_female' | 'singles_male' | 'singles_other' | 'all')[];
  ageRange: [number, number];        // e.g. [25, 45]
  maxDistanceKm: number;             // e.g. 50
  meetingPreference: 'in_person' | 'virtual_first' | 'undecided';
  pacePreference: 'slow_chat' | 'spontaneous' | 'flexible';
  discretionLevel: 'high' | 'medium' | 'relaxed';
  groupReadiness: 'open' | 'curious' | 'only_duo';
  personalLimits: string[];          // e.g. ['Sem fotos sem consentimento', 'Respeito ao não', 'Discrição no trabalho']
  lifestyleTags: string[];           // e.g. ['BDSM leve', 'Vinho & Jantar', 'Baladas liberais', 'Praia', 'Resort liberal']
  extras?: PreferenceExtras;          // respostas da aba opcional de preferências do perfil
}

export interface MediaItem {
  id: string;
  url: string;
  type: 'image' | 'video';
  albumId?: string;
  visibility: AlbumVisibility;
  caption?: string;
  blurPreview?: boolean;
  createdAt: string;
}

export interface MediaAlbum {
  id: string;
  userId: string;
  title: string;
  description: string;
  coverUrl: string;
  visibility: AlbumVisibility;
  mediaCount: number;
  allowedUserIds: string[];          // Who has explicit permission to view this private vault
  pendingRequestUserIds: string[];   // Who requested access
  items: MediaItem[];
  createdAt: string;
}

export interface ProfileGrowth {
  founderNumber: number | null;
  /** selos (VIP, Fundador, Embaixador, Destaque, Indicador) só aparecem com foto de perfil; sem foto ficam reservados */
  hasPhoto: boolean;
  ambassador: boolean;
  vip: boolean;
  featured: boolean;
  badges: string[];
}

export interface UserProfile {
  id: string;
  username: string;
  displayName: string;
  email: string;
  profileType: ProfileType;
  partners?: JointPartner[];          // Details if couple/joint
  city: string;
  state: string;
  locationPrivacy: LocationPrivacy;
  approximateDistanceKm?: number;
  age: number;                        // Primary age or average
  birthdate?: string;                 // só no perfil do próprio usuário (AAAA-MM-DD)
  gender?: string;
  orientation?: string;
  bio: string;
  avatarUrl: string;
  coverUrl: string;
  isVerified: boolean;
  verifiedBadgeType?: 'selfie_age' | 'curated_couple' | 'identity';
  followersCount: number;
  followingCount: number;
  connectionsCount: number;
  compatibilityPrefs: CompatibilityPreferences;
  albums: MediaAlbum[];
  interests: string[];
  isPremium?: boolean;
  lastActive: string;
  statusText?: string;
  discreetModeEnabled?: boolean;
  showOnlineStatus?: boolean;         // mostra "online" (e vê o dos outros); ligado por padrão
  allowReposts?: boolean;             // deixa repostarem e levarem minhas publicações ao story; ligado por padrão
  pedidosFiltrados?: boolean | null;  // pedidos de conversa só de verificados ou de quem sigo; null = padrão do tipo de perfil
  criadoEm?: string;                  // data do cadastro (ISO)
  /** selos e benefícios do programa de crescimento (fundador, embaixador, VIP, destaque, indicador) */
  growth?: ProfileGrowth;
}

export interface PostComment {
  id: string;
  postId: string;
  userId: string;
  username: string;
  userDisplayName: string;
  userAvatar: string;
  isVerified: boolean;
  content: string;
  createdAt: string;
  likesCount: number;
  /** comentário respondido (um nível) */
  parentId?: string;
}

export interface PostPoll {
  question: string;
  options: { id: string; text: string; votes: number }[];
  voterIds: { [userId: string]: string }; // userId -> optionId
}

export interface Post {
  id: string;
  userId: string;
  user: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string;
    profileType: ProfileType;
    isVerified: boolean;
    city: string;
  };
  content: string;
  mediaUrls: string[];
  mediaType?: 'image' | 'video';
  tags: string[];
  location?: string;
  poll?: PostPoll;
  likesCount: number;
  likedByCurrentUser: boolean;
  commentsCount: number;
  savedByCurrentUser: boolean;
  comments: PostComment[];
  createdAt: string;
  /** data ISO de criação (cursor da paginação do feed) */
  createdAtIso?: string;
  visibility: 'public' | 'connections_only';
  communityId?: string;
  /** o autor deixa repostar/levar ao story (padrão: sim) */
  allowReposts?: boolean;
  /** comentário fixado pelo autor (aparece primeiro) */
  pinnedCommentId?: string;
  /** quando esta entrada do feed é um repost: quem repostou e o comentário dele */
  repost?: { id: string; comment: string; createdAt: string; by: Post['user'] };
}

export type CommunityAccess = 'public' | 'approval' | 'private';
export type CommunityRole = 'admin' | 'moderator' | 'member';

export interface Community {
  id: string;
  name: string;
  slug: string;
  description: string;
  coverUrl: string;
  iconUrl: string;
  category: 'regional' | 'lifestyle' | 'beginners' | 'events' | 'discussions';
  rules: string[];
  membersCount: number;
  isJoined: boolean;
  isPrivate: boolean;
  /** aberta, com aprovação ou secreta */
  access: CommunityAccess;
  /** minha função (null = não participo) */
  myRole: CommunityRole | null;
  /** pedi para entrar e aguardo a moderação */
  requested: boolean;
  /** fui convidado */
  invited: boolean;
  createdBy?: string;
  postsCount: number;
  moderators: string[];
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  senderAvatar: string;
  content: string;
  mediaUrl?: string;
  mediaAlbumReference?: {
    albumId: string;
    albumTitle: string;
    grantedAccess: boolean;
  };
  createdAt: string;
  status: 'sent' | 'delivered' | 'read';
  isDiscreet?: boolean;
  /** resposta a outra mensagem da conversa (e, se houver, o trecho citado dela) */
  /** data e hora de envio (ISO), para os separadores de dia */
  sentAt?: string;
  replyToId?: string;
  replyQuote?: string;
  /** convite do Match de Desejos (jogo a dois) anexado à mensagem */
  gameId?: string;
  /** reações: um emoji por pessoa */
  reactions?: Array<{ userId: string; emoji: string }>;
}

export interface Conversation {
  id: string;
  createdBy?: string; // quem iniciou; só o destinatário pode aceitar o pedido
  participantIds: string[];
  participants: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string;
    profileType: ProfileType;
    isVerified: boolean;
    lastActive: string;
  }[];
  lastMessage?: ChatMessage;
  unreadCount: number;
  isPendingRequest: boolean; // Message request gate
  isMuted?: boolean;
  isArchived?: boolean;
}

export interface NotificationItem {
  id: string;
  userId: string;
  actor: {
    id: string;
    displayName: string;
    username: string;
    avatarUrl: string;
  };
  type:
    | 'like'
    | 'comment'
    | 'connection_request'
    | 'connection_accepted'
    | 'vault_access_request'
    | 'vault_access_granted'
    | 'system_safety'
    | 'community_invite'
    | 'follow'
    | 'event_comment'
    | 'profile_photo_reminder'
    | 'comment_reply'
    | 'mention'
    | 'message'
    | 'message_request'
    | 'admin_broadcast'
    | (string & {});
  title: string;
  message: string;
  referenceId?: string;
  /** endereço interno do conteúdo (/publicacao/…, /perfil/…, /mensagens/…) */
  link?: string;
  createdAt: string;
  read: boolean;
}

export type UserAccountStatus = 'active' | 'warned' | 'restricted' | 'suspended' | 'blocked';

export interface AdminModerationNote {
  id: string;
  adminId: string;
  adminName: string;
  note: string;
  createdAt: string;
}

export interface AdminUserRecord {
  id: string;
  username: string;
  displayName: string;
  email: string;
  profileType: ProfileType;
  city: string;
  state: string;
  age: number;
  status: UserAccountStatus;
  isVerified: boolean;
  verifiedBadgeType?: 'selfie_age' | 'curated_couple' | 'identity';
  avatarUrl: string;
  coverUrl: string;
  createdAt: string;
  lastActive: string;
  reportsReceivedCount: number;
  moderationNotes: AdminModerationNote[];
  restrictions?: {
    cannotPost?: boolean;
    cannotMessage?: boolean;
    cannotRequestVault?: boolean;
    until?: string;
  };
  adminRole?: 'superadmin' | 'moderator' | 'support' | 'auditor';
  verificationRequested?: boolean;
  birthdate?: string;
  // Safe administrative metadata (excluding tokens/passwords)
  birthdateVerified: boolean;
  consentConfirmed: boolean;
  albumsCount: number;
  postsCount: number;
}

export interface AdminMediaRecord {
  id: string;
  userId: string;
  userName: string;
  userAvatar: string;
  url: string;
  urls: string[];                 // todas as fotos do post (url = a primeira)
  type: 'image' | 'video';
  visibility: AlbumVisibility;
  albumTitle?: string;
  caption?: string;
  status: 'approved' | 'pending_review' | 'flagged' | 'removed';
  reportId?: string;
  flagReason?: string;
  createdAt: string;
  isPrivateVaultItem?: boolean;
}

export interface ModerationReport {
  id: string;
  reporterUserId: string;
  reporterName: string;
  reportedUserId: string;
  reportedUserName: string;
  targetType: 'profile' | 'post' | 'media' | 'message';
  targetId: string;
  category: 'unsolicited_explicit' | 'underage_suspicion' | 'fake_profile' | 'harassment' | 'non_consensual' | 'scam';
  description: string;
  status: 'pending' | 'under_review' | 'resolved' | 'dismissed';
  priority: 'urgent' | 'high' | 'medium' | 'low';
  createdAt: string;
  reviewedBy?: string;
  resolutionNote?: string;
  evidenceSnapshot?: string;
}

export interface AdminAuditLog {
  id: string;
  adminId: string;
  adminName: string;
  adminRole: 'superadmin' | 'moderator' | 'support' | 'auditor';
  action: string;
  targetId: string;
  targetType: string;
  reason: string;
  timestamp: string;
  ipAddress?: string;
}


export interface Story {
  id: string;
  userId: string;
  mediaUrl: string;
  mediaType: 'image' | 'video';
  caption?: string;
  audience: 'all' | 'connections';
  createdAt: string;
  expiresAt: string;
  viewedByMe: boolean;
  /** publicação levada ao story (null = indisponível para quem vê) */
  sharedPost?: { id: string; username: string; avatarUrl: string; content: string; mediaUrl: string; mediaType: 'image' | 'video' } | null;
  /** pessoas marcadas (@ na legenda) */
  tags: { userId: string; username: string }[];
  /** minha reação (emoji) a este story */
  myReaction?: string;
  /** enquete (2 opções) ou caixa de pergunta */
  sticker?: StorySticker;
  /** minha resposta: voto (0/1) na enquete ou texto na pergunta */
  myAnswer?: { opcao?: number; texto?: string };
}

export type StorySticker =
  | { tipo: 'enquete'; pergunta: string; opcoes: [string, string] }
  | { tipo: 'pergunta'; pergunta: string };

// Stories agrupados por pessoa, como na barra do Instagram
export interface StoryGroup {
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  stories: Story[];
  hasUnseen: boolean;
}

export type EventCategory = 'festa' | 'encontro' | 'clube' | 'viagem' | 'workshop' | 'outro';

// Resposta na arte do evento ('interested' vem de versões anteriores do app)
export type EventRsvpStatus = 'going' | 'not_going' | 'not_interested' | 'interested';

export interface VybeEvent {
  id: string;
  createdBy?: string;
  title: string;
  description: string;
  category: EventCategory;
  startsAt: string; // ISO
  endsAt?: string;
  venueName: string;
  city: string;
  state: string;
  coverUrl: string;
  priceInfo?: string;
  ticketUrl?: string;
  dressCode?: string;
  audience?: string;
  status: 'pending' | 'approved' | 'rejected';
  isFeatured: boolean;
  reviewNote?: string;
  goingCount: number;
  interestedCount: number;
  commentsCount: number;
  myStatus?: EventRsvpStatus;
  /** última edição depois do envio (pelo organizador ou pela equipe) */
  editedAt?: string;
  editedBy?: string;
}

export type AdPlacement = 'feed' | 'sidebar' | 'events' | 'carousel' | 'destaques';

export interface Ad {
  id: string;
  advertiser: string;
  title: string;
  body: string;
  imageUrl: string;
  linkUrl?: string;
  ctaLabel: string;
  placement: AdPlacement;
  startsAt: string;
  endsAt?: string;
  isActive: boolean;
  /** a administração escolheu este anúncio para a janela de publicidade (revezando durante o uso) */
  showInPopup: boolean;
  impressions: number;
  clicks: number;
}

export interface EventComment {
  id: string;
  eventId: string;
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  content: string;
  createdAt: string;
}
