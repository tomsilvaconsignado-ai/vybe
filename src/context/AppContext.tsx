import React, { createContext, useContext, useState, useEffect, useRef, useMemo } from 'react';
import {
  UserProfile,
  Post,
  Community,
  Conversation,
  NotificationItem,
  ModerationReport,
  AdminAuditLog,
  AdminUserRecord,
  AdminMediaRecord,
  UserAccountStatus,
  ChatMessage,
  PostComment,
  StoryGroup,
  VybeEvent,
  Ad,
  ProfileType,
  EventRsvpStatus
} from '../types';
import type { Session } from '@supabase/supabase-js';
import { supabase, authRedirectUrl, authLinkError, translateAuthError, isSupabaseConfigured } from '../lib/supabase';
import { GUEST_USER, AdminRole, fetchOwnProfile, fetchAdminRole, saveOwnProfile, saveOwnPreferences, saveOwnPartners, changeOwnUsername } from '../lib/profiles';
import { calculateCompatibility, CompatibilityBreakdown } from '../utils/compatibility';
import { fetchCompatibilityMap } from '../lib/compatibility';
import { touchPresence, fetchOnlineUsers } from '../lib/presence';
import { caminhoDoEstado, estadoDoCaminho, storyDoEndereco } from '../lib/rotas';
import { iniciarRolagem, lembrarRolagem, restaurarRolagem } from '../lib/rolagem';
import { getDevicePosition, locationPermissionGranted, saveMyLocation, clearMyLocation, fetchMyLocationStatus, fetchProfileDistances } from '../lib/geo';
import {
  SocialGraph,
  fetchProfiles,
  fetchProfilesByIds,
  fetchSocialGraph,
  fetchFeed,
  fetchForYou,
  FEED_PAGE_SIZE,
  countNewPosts,
  fetchPost,
  insertPost,
  removePost,
  repostar,
  publicacaoNoStory,
  definirRepostDaPublicacao,
  setLike,
  setSave,
  fixarComentario,
  insertComment,
  insertPollVote,
  setFollow,
  removeFollower as removeFollowerRow,
  sendConnectionRequest,
  acceptConnectionRequest,
  BlockedUser,
  fetchBlockedUsers,
  blockUser as blockUserRequest,
  unblockUser as unblockUserRequest
} from '../lib/social';
import {
  fetchConversations,
  fetchMessages,
  insertMessage,
  reactToMessage,
  type RespostaA,
  startConversation,
  acceptConversation,
  declineConversation,
  markConversationRead,
  markMessagesDelivered
} from '../lib/messaging';
import { fetchCommunities, joinCommunity, leaveCommunity } from '../lib/comunidades';
import { conviteGuardado, limparConvite } from '../lib/convite';
import { esquecerCodigo, meuCodigo } from '../lib/crescimento';
import {
  fetchNotifications,
  fetchNotification,
  MESSAGE_NOTIFICATION_TYPES,
  markConversationNotificationsRead,
  markNotificationsRead,
  insertReport,
  deleteOwnAccount,
  touchLastActive,
  requestAvatarReminder
} from '../lib/activity';
import * as adminApi from '../lib/admin';
import { requestVaultAccess, grantVaultAccess, removeVaultAccess } from '../lib/albums';
import { fetchStoryGroups } from '../lib/stories';
import { fetchEvents, fetchActiveAds, setEventRsvp } from '../lib/events';
import type { EvidenceMessage } from '../lib/admin';
import { notify } from '../components/common/Feedback';
import { avisarAcaoMissao } from '../lib/missoes';
import { chaveDoPost } from '../lib/repost';

// Dados enviados ao Supabase Auth no cadastro; o gatilho handle_new_user cria o perfil a partir deles
export interface SignUpMetadata {
  /** código de convite (link de indicação) e campanha */
  invite_code?: string;
  invite_campaign?: string;
  username: string;
  display_name: string;
  birthdate: string;
  profile_type: UserProfile['profileType'];
  age?: number;
  city: string;
  state: string;
  location_privacy: UserProfile['locationPrivacy'];
  bio: string;
  interests: string[];
  gender?: string;
  orientation?: string;
  verification_requested: boolean;
  partners?: { name: string; age: number; gender: string; orientation?: string; consentConfirmed: boolean }[];
  prefs: Partial<UserProfile['compatibilityPrefs']>;
}

export interface ReportTarget {
  targetType: 'profile' | 'post' | 'media' | 'message';
  targetId: string;
  reportedUserId: string;
  reportedUserName: string;
}

interface AppContextType {
  // Auth & Session
  currentUser: UserProfile;
  isLoggedIn: boolean;
  authLoading: boolean;
  isAgeConfirmed: boolean;
  confirmAge: () => void;
  login: (email: string, password: string, captchaToken?: string | null) => Promise<string | null>;
  register: (email: string, password: string, metadata: SignUpMetadata, captchaToken?: string | null) => Promise<{ error: string | null; needsEmailConfirmation: boolean }>;
  requestPasswordReset: (email: string, captchaToken?: string | null) => Promise<string | null>;
  resendConfirmationEmail: (email: string, captchaToken?: string | null) => Promise<string | null>;
  passwordRecoveryMode: boolean;
  updatePassword: (newPassword: string) => Promise<string | null>;
  logout: () => Promise<void>;
  updateCurrentUser: (updated: Partial<UserProfile>) => Promise<string | null>;
  savePreferences: (prefs: UserProfile['compatibilityPrefs']) => Promise<string | null>;
  savePartners: (partners: NonNullable<UserProfile['partners']>) => Promise<string | null>;
  changeUsername: (username: string) => Promise<string | null>;
  changeEmail: (email: string) => Promise<string | null>;
  verifyPassword: (password: string, captchaToken?: string | null) => Promise<string | null>;

  // Navigation
  activeTab: string;
  setActiveTab: (tab: string) => void;
  selectedProfileId: string | null;
  discoverSearch: string;
  setDiscoverSearch: (query: string) => void;
  setSelectedProfileId: (id: string | null) => void;
  selectedConversationId: string | null;
  setSelectedConversationId: (id: string | null) => void;
  /** publicação aberta por link (/publicacao/:id) */
  openPostId: string | null;
  setOpenPostId: (id: string | null) => void;
  /** evento e comunidade abertos (/eventos/:id, /comunidades/:id) */
  selectedEventId: string | null;
  setSelectedEventId: (id: string | null) => void;
  selectedCommunityId: string | null;
  setSelectedCommunityId: (id: string | null) => void;
  /** abre um endereço interno (links das notificações) */
  abrirEndereco: (caminho: string) => void;

  // Data
  profiles: UserProfile[];
  hasLocation: boolean | null;               // compartilha a localização para a busca por distância
  enableLocation: () => Promise<string | null>;
  disableLocation: () => Promise<string | null>;
  ensureProfiles: (ids: string[]) => Promise<void>;
  getCompatibility: (profile: UserProfile) => CompatibilityBreakdown;
  isOnline: (userId: string) => boolean;
  canSeeActivity: (profile: { showOnlineStatus?: boolean }) => boolean;
  posts: Post[];
  communities: Community[];
  conversations: Conversation[];
  notifications: NotificationItem[];
  reports: ModerationReport[];
  adminLogs: AdminAuditLog[];
  adminUsers: AdminUserRecord[];
  adminMediaList: AdminMediaRecord[];

  // Post Actions
  toggleLikePost: (postId: string) => void;
  toggleSavePost: (postId: string) => void;
  /** autor fixa (ou solta, com null) um comentário da própria publicação */
  pinComment: (postId: string, commentId: string | null) => void;
  addComment: (postId: string, text: string, parentId?: string) => void;
  votePoll: (postId: string, optionId: string) => void;
  createPost: (content: string, mediaUrls: string[], tags: string[], pollData?: { question: string; options: string[] }, mediaType?: 'image' | 'video') => Promise<void>;
  deletePost: (postId: string) => void;
  /** reposta no meu perfil (comentário opcional); devolve erro em texto ou null */
  repostPost: (post: Post, comment: string) => Promise<string | null>;
  undoRepost: (repostId: string) => Promise<void>;
  /** coloca a publicação no meu story */
  sharePostToStory: (post: Post, caption: string, audience: 'all' | 'connections') => Promise<string | null>;
  /** liga/desliga o repost de uma publicação minha */
  setPostReposts: (postId: string, allow: boolean) => Promise<void>;
  /** próxima página do feed (rolagem infinita) */
  loadMorePosts: () => Promise<void>;
  /** filtro do feed (aplicado no servidor) */
  feedFilter: 'foryou' | 'all' | 'following' | 'verified';
  changeFeedFilter: (filter: 'foryou' | 'all' | 'following' | 'verified') => Promise<void>;
  /** publicações mais novas que o topo do feed (aviso "novas publicações") */
  newPostsCount: number;
  checkNewPosts: () => Promise<void>;
  feedHasMore: boolean;
  feedLoadingMore: boolean;
  postCache: Record<string, Post>;
  cachePosts: (list: Post[]) => void;

  // Profile & Social Connections
  connections: string[]; // userIds
  following: string[];   // userIds
  incomingConnectionRequests: string[]; // quem pediu conexão comigo
  outgoingConnectionRequests: string[]; // a quem eu pedi conexão
  refreshSocialData: () => Promise<void>;
  toggleFollow: (userId: string) => void;
  removeFollower: (userId: string) => Promise<string | null>;
  requestConnection: (userId: string) => void;
  acceptConnection: (userId: string) => void;

  // Bloqueio (a pessoa bloqueada não vê mais o perfil nem consegue interagir)
  blockedUsers: BlockedUser[];
  blockUser: (userId: string) => Promise<boolean>;
  unblockUser: (userId: string) => Promise<void>;

  // Private Album Vault Permissions
  requestAlbumAccess: (albumId: string, ownerUserId: string) => Promise<boolean>;
  approveAlbumAccess: (albumId: string, requesterUserId: string) => Promise<boolean>;
  revokeAlbumAccess: (albumId: string, requesterUserId: string) => Promise<boolean>;

  // Community Actions
  toggleJoinCommunity: (communityId: string, message?: string) => Promise<void>;
  refreshCommunities: () => Promise<void>;

  // Stories, eventos e publicidade
  storyGroups: StoryGroup[];
  refreshStories: () => Promise<void>;
  storyPedido: string | null;
  setStoryPedido: (id: string | null) => void;
  events: VybeEvent[];
  refreshEvents: () => Promise<void>;
  rsvpEvent: (eventId: string, status: EventRsvpStatus | null) => Promise<void>;
  ads: Ad[];

  // Messaging Actions
  conversationMessages: Record<string, ChatMessage[]>;
  loadConversationMessages: (conversationId: string) => Promise<void>;
  sendMessage: (conversationId: string, content: string, mediaUrl?: string, resposta?: RespostaA | null) => Promise<boolean>;
  reactMessage: (conversationId: string, messageId: string, emoji: string) => Promise<void>;
  startOrOpenConversation: (targetUserId: string) => Promise<void>;
  acceptMessageRequest: (conversationId: string) => Promise<void>;
  rejectMessageRequest: (conversationId: string) => Promise<void>;

  // Notifications
  markNotificationAsRead: (notifId: string) => void;
  markAllNotificationsAsRead: () => void;

  // Reports & Safety
  submitReport: (data: {
    reportedUserId: string;
    reportedUserName: string;
    targetType: 'profile' | 'post' | 'media' | 'message';
    targetId: string;
    category: ModerationReport['category'];
    description: string;
  }) => Promise<boolean>;
  deleteAccount: () => Promise<string | null>;
  profileMissing: boolean;

  // Admin Security & Portal Controls
  isAuthorizedAdmin: boolean;
  isAdminMode: boolean;
  setIsAdminMode: (active: boolean) => void;
  adminRole: AdminRole;
  setAdminRole: (role: AdminRole) => void;
  adminMfaVerified: boolean;
  refreshAdminMfa: () => Promise<void>;

  // Advanced Admin Management Actions
  adminResolveReport: (reportId: string, resolution: 'resolved' | 'dismissed', note: string, actionTaken?: string) => Promise<boolean>;
  adminUpdateUserStatus: (userId: string, status: UserAccountStatus, reason: string) => Promise<boolean>;
  adminAddUserNote: (userId: string, note: string) => Promise<boolean>;
  adminSetRestrictions: (userId: string, restrictions: AdminUserRecord['restrictions'], reason: string) => Promise<boolean>;
  adminModerateMedia: (mediaId: string, status: 'approved' | 'pending_review' | 'flagged' | 'removed', reason: string) => Promise<boolean>;
  adminVerifyUserAge: (userId: string, reason?: string) => Promise<boolean>;
  adminSetUserRole: (userId: string, role: AdminRole | null, reason: string) => Promise<boolean>;
  adminInvestigateMessage: (reportId: string, justification: string) => Promise<{ messages: EvidenceMessage[]; error: string | null }>;
  refreshAdminData: () => Promise<void>;

  // Modals
  authModalType: 'login' | 'register' | null;
  setAuthModalType: (type: 'login' | 'register' | null) => void;
  registerProfileType: ProfileType | null;
  setRegisterProfileType: (type: ProfileType | null) => void;
  reportModalTarget: ReportTarget | null;
  setReportModalTarget: (target: ReportTarget | null) => void;
  privacyTermsModalOpen: boolean;
  setPrivacyTermsModalOpen: (open: boolean) => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

// Safe LocalStorage helpers with try/catch to prevent white screen crashes in private browsing or on corrupted state
function safeStorageGet<T>(key: string, fallback: T): T {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return fallback;
    const saved = localStorage.getItem(key);
    if (!saved || saved === 'null' || saved === 'undefined') return fallback;
    const parsed = JSON.parse(saved);
    if (parsed === null || parsed === undefined) return fallback;
    if (Array.isArray(fallback)) {
      return Array.isArray(parsed) && parsed.length > 0 ? (parsed as unknown as T) : fallback;
    }
    if (typeof fallback === 'object' && fallback !== null) {
      if (typeof parsed !== 'object' || parsed === null) return fallback;
      // Ensure key properties exist if fallback has an id or email
      if ('id' in (fallback as any) && !(parsed as any).id) return fallback;
    }
    return parsed;
  } catch (err) {
    console.warn(`[Vybelog] Safe storage fallback for "${key}":`, err);
    return fallback;
  }
}

function safeStorageSet(key: string, value: any): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      localStorage.setItem(key, JSON.stringify(value));
    }
  } catch (err) {
    console.warn(`[Vybelog] Safe storage write failed for "${key}":`, err);
  }
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Sessão vem do Supabase Auth; o perfil vem da tabela profiles
  const [session, setSession] = useState<Session | null>(null);
  const [currentUser, setCurrentUser] = useState<UserProfile>(GUEST_USER);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [passwordRecoveryMode, setPasswordRecoveryMode] = useState<boolean>(false);
  const isLoggedIn = Boolean(session && currentUser.id);

  const [isAgeConfirmed, setIsAgeConfirmed] = useState<boolean>(() =>
    safeStorageGet('vybe_age_confirmed', false)
  );

  // Perfis, feed e grafo social vêm do Supabase
  const [profiles, setProfiles] = useState<UserProfile[]>([]);
  // Scores de compatibilidade calculados no banco (RPC). Chave: id do perfil.
  const [compatibilityMap, setCompatibilityMap] = useState<Map<string, CompatibilityBreakdown>>(new Map());
  const [posts, setPosts] = useState<Post[]>([]);
  const [feedHasMore, setFeedHasMore] = useState(true);
  const [feedLoadingMore, setFeedLoadingMore] = useState(false);
  const [feedFilter, setFeedFilter] = useState<'foryou' | 'all' | 'following' | 'verified'>('foryou');
  const [newPostsCount, setNewPostsCount] = useState(0);
  const [postCache, setPostCache] = useState<Record<string, Post>>({});

  const [communities, setCommunities] = useState<Community[]>([]);
  const [storyGroups, setStoryGroups] = useState<StoryGroup[]>([]);
  // story pedido pelo endereço (/?story=<id>, avisos de marcação/reação/comentário)
  const [storyPedido, setStoryPedido] = useState<string | null>(() => storyDoEndereco(window.location.search));
  const [events, setEvents] = useState<VybeEvent[]>([]);
  const [ads, setAds] = useState<Ad[]>([]);

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const conversationsRef = useRef<Conversation[]>([]);
  conversationsRef.current = conversations;
  const [conversationMessages, setConversationMessages] = useState<Record<string, ChatMessage[]>>({});
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [profileMissing, setProfileMissing] = useState<boolean>(false);

  // Dados do painel: carregados apenas para a equipe com MFA
  const [reports, setReports] = useState<ModerationReport[]>([]);
  const [adminLogs, setAdminLogs] = useState<AdminAuditLog[]>([]);
  const [adminUsers, setAdminUsers] = useState<AdminUserRecord[]>([]);
  const [adminMediaList, setAdminMediaList] = useState<AdminMediaRecord[]>([]);

  // UI state — a tela inicial vem do endereço (F5, link direto, notificação)
  const rotaInicial = useRef(estadoDoCaminho(window.location.pathname, window.location.search)).current;
  const [activeTab, setActiveTabState] = useState<string>(rotaInicial.aba);
  const [selectedProfileId, setSelectedProfileIdState] = useState<string | null>(rotaInicial.perfilId);
  const [openPostId, setOpenPostId] = useState<string | null>(rotaInicial.postId);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(rotaInicial.eventoId);
  const [selectedCommunityId, setSelectedCommunityId] = useState<string | null>(rotaInicial.comunidadeId);
  // painel administrativo pedido pelo endereço: só abre depois de confirmado o papel administrativo
  const adminPedidoPelaRota = useRef(rotaInicial.admin);

  // Ir para "Meu Perfil", "Eventos" ou "Comunidades" pelo menu volta para a lista (sem item aberto)
  const setActiveTab = (tab: string) => {
    if (tab === 'profile') setSelectedProfileIdState(null);
    if (tab === 'events') setSelectedEventId(null);
    if (tab === 'communities') setSelectedCommunityId(null);
    setActiveTabState(tab);
  };

  // Selecionar um perfil abre a tela de perfil
  const setSelectedProfileId = (id: string | null) => {
    setSelectedProfileIdState(id);
    if (id) {
      setIsAdminModeInternal(false);
      setActiveTabState('profile');
      window.scrollTo({ top: 0 });
    }
  };
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(rotaInicial.conversaId);
  const [discoverSearch, setDiscoverSearch] = useState<string>('');

  const [connections, setConnections] = useState<string[]>([]);
  const [following, setFollowing] = useState<string[]>([]);
  const [incomingConnectionRequests, setIncomingConnectionRequests] = useState<string[]>([]);
  const [outgoingConnectionRequests, setOutgoingConnectionRequests] = useState<string[]>([]);
  const [blockedUsers, setBlockedUsers] = useState<BlockedUser[]>([]);

  // Papel administrativo vem da tabela admin_users; os poderes no banco exigem sessão MFA (aal2)
  const [dbAdminRole, setDbAdminRole] = useState<AdminRole | null>(null);
  const isAuthorizedAdmin = dbAdminRole !== null;

  const [isAdminMode, setIsAdminModeInternal] = useState<boolean>(false);
  const [adminRole, setAdminRole] = useState<AdminRole>('moderator');
  const [adminMfaVerified, setAdminMfaVerified] = useState<boolean>(false);

  const [authModalType, setAuthModalType] = useState<'login' | 'register' | null>(null);
  // Tipo de perfil escolhido no card da página inicial, usado como padrão no cadastro
  const [registerProfileType, setRegisterProfileType] = useState<ProfileType | null>(null);
  const [reportModalTarget, setReportModalTarget] = useState<ReportTarget | null>(null);
  const [privacyTermsModalOpen, setPrivacyTermsModalOpen] = useState<boolean>(false);

  const refreshAdminMfa = async () => {
    const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    setAdminMfaVerified(data?.currentLevel === 'aal2');
  };

  const applySocialGraph = (graph: SocialGraph) => {
    setFollowing(graph.following);
    setConnections(graph.connections);
    setIncomingConnectionRequests(graph.incomingRequests);
    setOutgoingConnectionRequests(graph.outgoingRequests);
  };

  const loadSocialData = async (userId: string) => {
    const [loadedProfiles, graph, feed, loadedConversations, loadedNotifications, loadedCommunities, blocked] = await Promise.all([
      fetchProfiles(userId),
      fetchSocialGraph(userId),
      fetchForYou(userId),
      fetchConversations(userId),
      fetchNotifications(userId),
      fetchCommunities(userId),
      fetchBlockedUsers(userId)
    ]);
    setCommunities(loadedCommunities);
    setBlockedUsers(blocked);
    // Stories, eventos e anúncios não bloqueiam a abertura do app
    fetchStoryGroups(userId).then(setStoryGroups);
    fetchEvents(userId).then(setEvents);
    fetchActiveAds().then(setAds);
    // Quem eu bloqueei continua visível no banco (para a lista de desbloqueio), mas não na descoberta
    const blockedIds = new Set(blocked.map(b => b.id));
    const visibleProfiles = loadedProfiles.filter(p => !blockedIds.has(p.id));
    setProfiles(visibleProfiles);
    // Pré-calcula os scores no banco; se a RPC não existir ainda, o mapa fica
    // vazio e getCompatibility recai no cálculo local.
    fetchCompatibilityMap(visibleProfiles.map(p => p.id)).then(setCompatibilityMap);
    applySocialGraph(graph);
    setPosts(feed);
    setFeedFilter('foryou');
    setFeedHasMore(feed.length >= FEED_PAGE_SIZE);
    setConversations(loadedConversations);
    setNotifications(loadedNotifications);
    markMessagesDelivered();
    void meuCodigo(userId);
    touchLastActive(userId);
    requestAvatarReminder();
  };

  const refreshSocialData = async () => {
    if (currentUser.id) await loadSocialData(currentUser.id);
  };

  // Score de compatibilidade: usa o valor vindo do banco (RPC) e, enquanto ele
  // não chega (ou a RPC não existe), recai no cálculo local — assim nada quebra
  // durante a migração nem antes de trancar o RLS das preferências.
  const getCompatibility = (profile: UserProfile): CompatibilityBreakdown =>
    compatibilityMap.get(profile.id) ?? calculateCompatibility(currentUser, profile);

  // ---------- Status online ----------
  // Sinal de presença a cada minuto (com a aba visível) e consulta de quem está online
  // entre os perfis da tela. Quem escondeu o próprio status não vê o dos outros (o banco garante).
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(new Set());
  const presenceTargets = useRef<string[]>([]);
  presenceTargets.current = [...new Set([
    ...profiles.map(p => p.id),
    ...conversations.flatMap(c => c.participantIds),
    ...(selectedProfileId ? [selectedProfileId] : [])
  ])].filter(id => id !== currentUser.id);

  const refreshOnline = async () => {
    setOnlineUserIds(await fetchOnlineUsers(presenceTargets.current));
  };

  useEffect(() => {
    if (!currentUser.id) {
      setOnlineUserIds(new Set());
      return;
    }
    let cancelled = false;
    const tick = async () => {
      if (document.hidden) return;
      await touchPresence();
      const online = await fetchOnlineUsers(presenceTargets.current);
      if (!cancelled) setOnlineUserIds(online);
    };
    tick();
    const timer = window.setInterval(tick, 60_000);
    const onVisibility = () => { if (!document.hidden) tick(); };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [currentUser.id, currentUser.showOnlineStatus]);

  // Perfis novos na tela (descoberta carregada, perfil aberto) já mostram o status
  useEffect(() => {
    if (currentUser.id) refreshOnline();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profiles.length, conversations.length, selectedProfileId]);

  const seesPresence = currentUser.showOnlineStatus !== false;
  const isOnline = (userId: string) => seesPresence && onlineUserIds.has(userId);
  // "Visto há X" também segue a regra recíproca
  const canSeeActivity = (profile: { showOnlineStatus?: boolean }) => seesPresence && profile.showOnlineStatus !== false;

  // ---------- Distância ----------
  // null = ainda verificando. As distâncias vêm do banco já arredondadas e respeitando a
  // privacidade de cada perfil; quem não compartilha a localização não vê a dos outros.
  const [hasLocation, setHasLocation] = useState<boolean | null>(null);
  const [distances, setDistances] = useState<Map<string, number>>(new Map());

  const refreshDistances = async () => {
    const ids = [...new Set([...profiles.map(p => p.id), ...(selectedProfileId ? [selectedProfileId] : [])])];
    setDistances(await fetchProfileDistances(ids));
  };

  useEffect(() => {
    if (!currentUser.id) {
      setHasLocation(null);
      setDistances(new Map());
      return;
    }
    let cancelled = false;
    (async () => {
      const status = await fetchMyLocationStatus(currentUser.id);
      if (cancelled) return;
      setHasLocation(status.hasLocation);
      // Quem já autorizou tem a posição atualizada ao abrir o app (no máximo a cada 30 min),
      // para a busca continuar certa quando a pessoa viaja
      const stale = !status.updatedAt || Date.now() - new Date(status.updatedAt).getTime() > 30 * 60 * 1000;
      if (status.hasLocation && stale && await locationPermissionGranted()) {
        const pos = await getDevicePosition();
        if (!cancelled && 'lat' in pos) await saveMyLocation(pos.lat, pos.lng);
      }
    })();
    return () => { cancelled = true; };
  }, [currentUser.id]);

  useEffect(() => {
    if (hasLocation && currentUser.locationPrivacy !== 'hidden') refreshDistances();
    else setDistances(new Map());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasLocation, profiles.length, selectedProfileId, currentUser.locationPrivacy]);

  const enableLocation = async (): Promise<string | null> => {
    const pos = await getDevicePosition();
    if ('error' in pos) return pos.error;
    const error = await saveMyLocation(pos.lat, pos.lng);
    if (error) return error;
    setHasLocation(true);
    fetchCompatibilityMap(profiles.map(p => p.id)).then(setCompatibilityMap);
    return null;
  };

  const disableLocation = async (): Promise<string | null> => {
    const error = await clearMyLocation();
    if (error) return error;
    setHasLocation(false);
    setDistances(new Map());
    fetchCompatibilityMap(profiles.map(p => p.id)).then(setCompatibilityMap);
    return null;
  };

  // Pessoas próximas que não estavam entre os perfis carregados entram na lista
  const ensureProfiles = async (ids: string[]) => {
    const missing = ids.filter(id => id !== currentUser.id && !profiles.some(p => p.id === id));
    if (missing.length === 0) return;
    const blockedIds = new Set(blockedUsers.map(b => b.id));
    const loaded = (await fetchProfilesByIds(missing)).filter(p => !blockedIds.has(p.id));
    if (loaded.length === 0) return;
    setProfiles(prev => [...prev, ...loaded.filter(p => !prev.some(x => x.id === p.id))]);
    fetchCompatibilityMap(loaded.map(p => p.id)).then(map => setCompatibilityMap(prev => new Map([...prev, ...map])));
  };

  // Perfis com a distância aplicada (os componentes leem approximateDistanceKm)
  const profilesWithDistance = useMemo(
    () => profiles.map(p => ({ ...p, approximateDistanceKm: distances.get(p.id) })),
    [profiles, distances]
  );

  const loadSession = async (nextSession: Session | null) => {
    setSession(nextSession);

    if (!nextSession) {
      setCurrentUser(GUEST_USER);
      setProfiles([]);
      setPosts([]);
      setConversations([]);
      setConversationMessages({});
      setCommunities([]);
      setStoryGroups([]);
      setEvents([]);
      setAds([]);
      setReports([]);
      setAdminLogs([]);
      setAdminUsers([]);
      setAdminMediaList([]);
      setNotifications([]);
      setProfileMissing(false);
      setSelectedConversationId(null);
      applySocialGraph({ following: [], connections: [], incomingRequests: [], outgoingRequests: [] });
      setBlockedUsers([]);
      setDbAdminRole(null);
      setAdminMfaVerified(false);
      setIsAdminModeInternal(false);
      setAuthLoading(false);
      return;
    }

    const userId = nextSession.user.id;
    const [profile, role] = await Promise.all([fetchOwnProfile(userId), fetchAdminRole(userId)]);

    if (profile) {
      // O e-mail de login (Auth) é a fonte da verdade; a cópia em profile_private pode estar atrasada
      setCurrentUser({ ...profile, email: nextSession.user.email || profile.email || '' });
    } else {
      console.error('[Vybelog] Sessão sem perfil correspondente. O script supabase/setup.sql foi executado?');
      setCurrentUser(GUEST_USER);
    }
    setProfileMissing(!profile);

    setDbAdminRole(role);
    if (role) setAdminRole(role);
    await Promise.all([refreshAdminMfa(), profile ? loadSocialData(userId) : Promise.resolve()]);
    setAuthLoading(false);
  };

  useEffect(() => {
    if (!isSupabaseConfigured()) {
      setAuthLoading(false);
      return;
    }

    if (authLinkError) {
      notify(authLinkError);
      setAuthModalType('login');
    }

    // onAuthStateChange também emite INITIAL_SESSION ao assinar, cobrindo o carregamento inicial
    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (event === 'PASSWORD_RECOVERY') setPasswordRecoveryMode(true);
      if (event === 'TOKEN_REFRESHED') {
        setSession(nextSession);
        return;
      }
      // Chamadas ao Supabase dentro do callback podem travar o cliente; adia para o próximo ciclo
      setTimeout(() => loadSession(nextSession), 0);
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  // Ao voltar para o app (aba ou celular), atualiza feed, perfis e comunidades — no máximo 1x por minuto
  useEffect(() => {
    const me = currentUser.id;
    if (!me) return;
    let lastRefresh = Date.now();
    const onVisible = () => {
      if (document.visibilityState !== 'visible' || Date.now() - lastRefresh < 60_000) return;
      lastRefresh = Date.now();
      loadSocialData(me);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser.id]);

  // Conversa aberta na tela: os avisos dela (central e push) ficam lidos
  const conversaNaTelaRef = useRef<string | null>(null);
  conversaNaTelaRef.current = activeTab === 'messages' && !isAdminMode ? selectedConversationId : null;
  useEffect(() => {
    if (currentUser.id && conversaNaTelaRef.current) markConversationNotificationsRead(conversaNaTelaRef.current);
  }, [currentUser.id, activeTab, selectedConversationId, isAdminMode]);

  // Tempo real: novas mensagens, conversas aceitas e notificações
  useEffect(() => {
    const me = currentUser.id;
    if (!me) return;

    const recargaStatus: Record<string, number> = {};
    // Várias mensagens seguidas viram uma recarga só (antes: 3 consultas por mensagem)
    const novas = { conversas: new Set<string>(), recebida: false, timer: 0 };
    const recarregarNovas = () => {
      const { conversas, recebida } = novas;
      novas.conversas = new Set();
      novas.recebida = false;
      conversas.forEach(id => {
        if (conversationMessagesRef.current[id]) loadConversationMessagesRef.current(id);
      });
      if (recebida) markMessagesDelivered();
      refreshConversationsRef.current();
    };
    const channel = supabase
      .channel(`vybe-live-${me}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, payload => {
        const row = payload.new as { conversation_id: string; sender_id?: string };
        novas.conversas.add(row.conversation_id);
        if (row.sender_id !== me) novas.recebida = true;
        window.clearTimeout(novas.timer);
        novas.timer = window.setTimeout(recarregarNovas, 300);
        if (row.sender_id !== me && conversaNaTelaRef.current === row.conversation_id) {
          // chegou na conversa que está aberta: o aviso não fica pendente
          setTimeout(() => markConversationNotificationsRead(row.conversation_id), 800);
        }
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages' }, payload => {
        // entregue / visualizada: atualiza as confirmações da conversa aberta
        const row = payload.new as { conversation_id: string };
        if (!conversationMessagesRef.current[row.conversation_id]) return;
        window.clearTimeout(recargaStatus[row.conversation_id]);
        recargaStatus[row.conversation_id] = window.setTimeout(() => loadConversationMessagesRef.current(row.conversation_id), 400);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'message_reactions' }, payload => {
        // reação nova, trocada ou tirada: atualiza a conversa aberta
        const row = (payload.new && 'conversation_id' in payload.new ? payload.new : payload.old) as { conversation_id?: string };
        if (!row?.conversation_id || !conversationMessagesRef.current[row.conversation_id]) return;
        window.clearTimeout(recargaStatus[row.conversation_id]);
        recargaStatus[row.conversation_id] = window.setTimeout(() => loadConversationMessagesRef.current(row.conversation_id!), 300);
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'conversations' }, () => {
        refreshConversationsRef.current();
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${me}` }, async payload => {
        const nova = payload.new as { id: string; type?: string };
        // aviso de mensagem é para o push; na tela, a conversa já mostra o "não lido"
        if (nova.type && MESSAGE_NOTIFICATION_TYPES.includes(nova.type)) return;
        // convite ou aprovação de comunidade: a lista precisa mostrar a comunidade (inclusive secreta)
        if (nova.type?.startsWith('group_')) refreshCommunities();
        const notification = await fetchNotification(nova.id);
        if (notification) setNotifications(prev => [notification, ...prev.filter(n => n.id !== notification.id)]);
      })
      .subscribe();

    return () => {
      window.clearTimeout(novas.timer);
      supabase.removeChannel(channel);
    };
  }, [currentUser.id]);

  // Protected Admin Mode Switcher
  const setIsAdminMode = (active: boolean) => {
    if (active && !isAuthorizedAdmin) {
      notify('Acesso negado: sua conta não possui papel administrativo.');
      return;
    }
    setIsAdminModeInternal(active);
  };

  // ---------------------------------------------------------------- endereço ↔ tela
  // Cada mudança de tela vira um endereço (pushState); voltar/avançar e F5 reconstroem a tela a partir
  // dele. Deslogado, o endereço fica como está: depois do login a pessoa cai exatamente onde queria ir.
  const vindoDoHistorico = useRef(false);
  const primeiraSincronia = useRef(true);
  const adminAutorizadoRef = useRef(isAuthorizedAdmin);
  adminAutorizadoRef.current = isAuthorizedAdmin;

  useEffect(() => iniciarRolagem(), []);

  // Aplica na tela o que o endereço atual representa (voltar/avançar e abrir por notificação)
  const aplicarEnderecoAtual = (restaurar: boolean) => {
    const e = estadoDoCaminho(window.location.pathname, window.location.search);
    vindoDoHistorico.current = true;
    setIsAdminModeInternal(e.admin && adminAutorizadoRef.current);
    setActiveTabState(e.aba);
    setSelectedProfileIdState(e.perfilId);
    setSelectedConversationId(e.conversaId);
    setOpenPostId(e.postId);
    setSelectedEventId(e.eventoId);
    setSelectedCommunityId(e.comunidadeId);
    setStoryPedido(storyDoEndereco(window.location.search));
    if (restaurar) restaurarRolagem(); else window.scrollTo(0, 0);
  };

  /** Abre um endereço interno (link de notificação, push): vira um passo no histórico */
  const abrirEndereco = (caminho: string) => {
    if (!caminho.startsWith('/') || caminho.startsWith('//')) return;
    if (caminho !== window.location.pathname + window.location.search) {
      lembrarRolagem(window.location.pathname);
      window.history.pushState(null, '', caminho);
    }
    aplicarEnderecoAtual(false);
  };

  useEffect(() => {
    const aoNavegarNoHistorico = () => aplicarEnderecoAtual(true);
    window.addEventListener('popstate', aoNavegarNoHistorico);
    // toque numa notificação push com o Vybelog já aberto: o service worker pede para abrir aqui
    const sw = navigator.serviceWorker;
    const aoReceberDoSw = (ev: MessageEvent) => {
      const d = ev.data as { tipo?: string; caminho?: string } | null;
      if (d?.tipo === 'abrir' && typeof d.caminho === 'string') abrirEndereco(d.caminho);
    };
    sw?.addEventListener('message', aoReceberDoSw);
    return () => { window.removeEventListener('popstate', aoNavegarNoHistorico); sw?.removeEventListener('message', aoReceberDoSw); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // /admin: abre o painel quando o papel administrativo for confirmado; sem papel, fica no feed
  useEffect(() => {
    if (authLoading || !adminPedidoPelaRota.current) return;
    adminPedidoPelaRota.current = false;
    if (isAuthorizedAdmin) setIsAdminModeInternal(true);
  }, [authLoading, isAuthorizedAdmin]);

  useEffect(() => {
    if (authLoading || !isLoggedIn || adminPedidoPelaRota.current) return;
    const caminho = caminhoDoEstado({ aba: activeTab, perfilId: selectedProfileId, conversaId: selectedConversationId, admin: isAdminMode,
      postId: openPostId, eventoId: selectedEventId, comunidadeId: selectedCommunityId });
    if (vindoDoHistorico.current) {
      vindoDoHistorico.current = false;
      primeiraSincronia.current = false;
      return;
    }
    const mudou = caminho !== window.location.pathname || window.location.search.includes('post=');
    if (primeiraSincronia.current) {
      primeiraSincronia.current = false;
      if (mudou) window.history.replaceState(null, '', caminho);   // endereço antigo ou inválido: corrige sem criar histórico
      restaurarRolagem(caminho);                                    // F5: volta para onde estava
      return;
    }
    if (mudou) {
      lembrarRolagem(window.location.pathname);
      window.history.pushState(null, '', caminho);
      window.scrollTo(0, 0);
    }
  }, [authLoading, isLoggedIn, activeTab, selectedProfileId, selectedConversationId, isAdminMode, openPostId, selectedEventId, selectedCommunityId]);

  const confirmAge = () => {
    setIsAgeConfirmed(true);
    localStorage.setItem('vybe_age_confirmed', 'true');
  };

  const login = async (email: string, password: string, captchaToken?: string | null): Promise<string | null> => {
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password, options: { captchaToken: captchaToken ?? undefined } });
    if (error) return translateAuthError(error.message);
    setAuthModalType(null);
    // continua na tela do endereço (link direto, F5); na página inicial, abre o feed
    return null;
  };

  const register = async (email: string, password: string, metadata: SignUpMetadata, captchaToken?: string | null) => {
    const convite = conviteGuardado();
    const dados: SignUpMetadata = convite ? { ...metadata, invite_code: convite.codigo, ...(convite.campanha ? { invite_campaign: convite.campanha } : {}) } : metadata;
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: dados, emailRedirectTo: authRedirectUrl(), captchaToken: captchaToken ?? undefined }
    });
    if (error) return { error: translateAuthError(error.message), needsEmailConfirmation: false };
    limparConvite();

    // Com confirmação de e-mail ativa, o Supabase não devolve sessão até o usuário clicar no link
    const needsEmailConfirmation = !data.session;
    if (!needsEmailConfirmation) setAuthModalType(null);
    return { error: null, needsEmailConfirmation };
  };

  const resendConfirmationEmail = async (email: string, captchaToken?: string | null): Promise<string | null> => {
    const { error } = await supabase.auth.resend({ type: 'signup', email: email.trim(), options: { emailRedirectTo: authRedirectUrl(), captchaToken: captchaToken ?? undefined } });
    return error ? translateAuthError(error.message) : null;
  };

  const requestPasswordReset = async (email: string, captchaToken?: string | null): Promise<string | null> => {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: authRedirectUrl(), captchaToken: captchaToken ?? undefined });
    return error ? translateAuthError(error.message) : null;
  };

  const updatePassword = async (newPassword: string): Promise<string | null> => {
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) return translateAuthError(error.message);
    setPasswordRecoveryMode(false);
    return null;
  };

  const logout = async () => {
    await supabase.auth.signOut();
    // fotos guardadas neste aparelho saem junto com a conta
    void window.caches?.delete('vy-midia-v1');
    esquecerCodigo();
    setIsAdminModeInternal(false);
    setActiveTab('feed');
    setSelectedConversationId(null);
    setOpenPostId(null);
    primeiraSincronia.current = true;
    window.history.replaceState(null, '', '/');
    // Continua no Vybelog, na tela de login
    setAuthModalType('login');
  };

  const updateCurrentUser = async (updated: Partial<UserProfile>): Promise<string | null> => {
    setCurrentUser(prev => ({ ...prev, ...updated }));
    if (!currentUser.id) return null;
    const error = await saveOwnProfile(currentUser.id, updated);
    if (error) {
      console.error('[Vybelog] Falha ao salvar perfil:', error);
      notify('Não foi possível salvar as alterações do perfil. Tente novamente.');
    } else avisarAcaoMissao();
    return error;
  };

  const savePreferences = async (prefs: UserProfile['compatibilityPrefs']): Promise<string | null> => {
    const error = await saveOwnPreferences(currentUser.id, prefs);
    if (error) return error;
    setCurrentUser(prev => ({ ...prev, compatibilityPrefs: prefs }));
    // Os scores mudam com as novas respostas
    fetchCompatibilityMap(profiles.map(p => p.id)).then(setCompatibilityMap);
    return null;
  };

  const savePartners = async (partners: NonNullable<UserProfile['partners']>): Promise<string | null> => {
    const error = await saveOwnPartners(currentUser.id, partners, currentUser.partners ?? []);
    // Recarrega para pegar os ids dos parceiros novos (e o estado real se algo falhou no meio)
    const fresh = await fetchOwnProfile(currentUser.id);
    if (fresh) setCurrentUser(prev => ({ ...prev, partners: fresh.partners }));
    return error;
  };

  const changeUsername = async (username: string): Promise<string | null> => {
    const { username: saved, error } = await changeOwnUsername(username);
    if (error) return error;
    setCurrentUser(prev => ({ ...prev, username: saved ?? prev.username }));
    return null;
  };

  // O Supabase manda um link de confirmação; o e-mail só muda depois do clique
  const changeEmail = async (email: string): Promise<string | null> => {
    const { error } = await supabase.auth.updateUser({ email: email.trim() }, { emailRedirectTo: authRedirectUrl() });
    return error ? translateAuthError(error.message) : null;
  };

  // Área restrita do perfil: confirma a senha de quem já está logado (protege o celular desbloqueado)
  const verifyPassword = async (password: string, captchaToken?: string | null): Promise<string | null> => {
    const email = session?.user.email;
    if (!email) return 'Sessão expirada. Entre novamente.';
    const { error } = await supabase.auth.signInWithPassword({ email, password, options: { captchaToken: captchaToken ?? undefined } });
    if (!error) return null;
    return error.message.toLowerCase().includes('invalid login credentials') ? 'Senha incorreta.' : translateAuthError(error.message);
  };

  // Posts fora do feed (ex.: abertos pelo perfil) ficam neste cache para as ações funcionarem neles também
  const findPost = (postId: string) => posts.find(p => p.id === postId) ?? postCache[postId];

  const updatePost = (postId: string, change: (p: Post) => Post) => {
    setPosts(prev => prev.map(p => (p.id === postId ? change(p) : p)));
    setPostCache(prev => (prev[postId] ? { ...prev, [postId]: change(prev[postId]) } : prev));
  };

  const cachePosts = (list: Post[]) => {
    setPostCache(prev => ({ ...prev, ...Object.fromEntries(list.map(p => [p.id, p])) }));
  };

  // Atualiza um post com o estado do banco (contadores, comentários, votos)
  const reloadPost = async (postId: string) => {
    const fresh = await fetchPost(postId, currentUser.id);
    if (fresh) updatePost(postId, () => fresh);
  };

  const reportFailure = (action: string, error: string) => {
    console.error(`[Vybelog] Falha ao ${action}:`, error);
    notify(`Não foi possível ${action}. Tente novamente.`);
  };

  const toggleLikePost = async (postId: string) => {
    const post = findPost(postId);
    if (!post) return;
    const like = !post.likedByCurrentUser;
    updatePost(postId, p => ({ ...p, likedByCurrentUser: like, likesCount: p.likesCount + (like ? 1 : -1) }));
    const error = await setLike(currentUser.id, postId, like);
    if (error) reportFailure('registrar a curtida', error);
    else avisarAcaoMissao();
    await reloadPost(postId);
  };

  const toggleSavePost = async (postId: string) => {
    const post = findPost(postId);
    if (!post) return;
    const save = !post.savedByCurrentUser;
    updatePost(postId, p => ({ ...p, savedByCurrentUser: save }));
    const error = await setSave(currentUser.id, postId, save);
    if (error) {
      reportFailure('salvar a publicação', error);
      await reloadPost(postId);
    }
  };

  const pinComment = async (postId: string, commentId: string | null) => {
    const antes = findPost(postId)?.pinnedCommentId;
    updatePost(postId, p => ({ ...p, pinnedCommentId: commentId ?? undefined }));
    const error = await fixarComentario(postId, commentId);
    if (error) {
      updatePost(postId, p => ({ ...p, pinnedCommentId: antes }));
      reportFailure('fixar o comentário', error);
    }
  };

  const addComment = async (postId: string, text: string, parentId?: string) => {
    if (!text.trim()) return;
    const error = await insertComment(currentUser.id, postId, text.trim(), parentId);
    if (error) reportFailure('publicar o comentário', error);
    else avisarAcaoMissao();
    await reloadPost(postId);
  };

  const votePoll = async (postId: string, optionId: string) => {
    const post = findPost(postId);
    if (!post?.poll || post.poll.voterIds[currentUser.id]) return;
    const error = await insertPollVote(currentUser.id, postId, optionId);
    if (error) reportFailure('registrar o voto', error);
    await reloadPost(postId);
  };

  const createPost = async (
    content: string,
    mediaUrls: string[],
    tags: string[],
    pollData?: { question: string; options: string[] },
    mediaType: 'image' | 'video' = 'image'
  ) => {
    const { postId, error } = await insertPost(currentUser.id, content, mediaUrls, tags, pollData, mediaType);
    if (error) reportFailure('publicar', error);
    if (!postId) return;
    avisarAcaoMissao();
    const fresh = await fetchPost(postId, currentUser.id);
    if (fresh) setPosts(prev => [fresh, ...prev]);
  };

  // Filtro do feed traduzido para a consulta: "Seguindo" = quem eu sigo + eu; "Verificados" = autores verificados
  const filtroDoFeed = (f: 'foryou' | 'all' | 'following' | 'verified') =>
    f === 'following' ? { autores: [...following, currentUser.id] } : f === 'verified' ? { verificados: true } : {};

  const changeFeedFilter = async (filter: 'foryou' | 'all' | 'following' | 'verified') => {
    if (!currentUser.id) return;
    setFeedFilter(filter);
    setFeedLoadingMore(true);
    try {
      const page = filter === 'foryou' ? await fetchForYou(currentUser.id) : await fetchFeed(currentUser.id, undefined, filtroDoFeed(filter));
      setPosts(page);
      setFeedHasMore(page.length >= FEED_PAGE_SIZE);
      setNewPostsCount(0);
    } finally {
      setFeedLoadingMore(false);
    }
  };

  const checkNewPosts = async () => {
    const newest = posts[0]?.createdAtIso;
    if (!currentUser.id || !newest) return;
    // "Para você" não é cronológico: compara com a publicação mais recente que já está na tela
    const maisRecente: string = feedFilter === 'foryou' ? posts.reduce<string>((m, p) => (p.createdAtIso && p.createdAtIso > m ? p.createdAtIso : m), newest) : newest;
    setNewPostsCount(await countNewPosts(currentUser.id, maisRecente, filtroDoFeed(feedFilter)));
  };

  // Próxima página do feed, a partir da publicação mais antiga já carregada (sem repetir)
  const loadMorePosts = async () => {
    if (feedLoadingMore || !feedHasMore || !currentUser.id) return;
    const oldest = posts[posts.length - 1]?.createdAtIso;
    if (!oldest) { setFeedHasMore(false); return; }
    setFeedLoadingMore(true);
    try {
      const page = feedFilter === 'foryou' ? await fetchForYou(currentUser.id, posts.length) : await fetchFeed(currentUser.id, oldest, filtroDoFeed(feedFilter));
      setPosts(prev => {
        const known = new Set(prev.map(chaveDoPost));
        return [...prev, ...page.filter(p => !known.has(chaveDoPost(p)))];
      });
      setFeedHasMore(page.length >= FEED_PAGE_SIZE);
    } finally {
      setFeedLoadingMore(false);
    }
  };

  const deletePost = async (postId: string) => {
    const error = await removePost(postId);
    if (error) {
      reportFailure('excluir a publicação', error);
      return;
    }
    setPosts(prev => prev.filter(p => p.id !== postId));
    setPostCache(prev => {
      const { [postId]: _removed, ...rest } = prev;
      return rest;
    });
  };

  // Repost aparece na hora no topo do feed (a original, com "você repostou" por cima)
  const repostPost = async (post: Post, comment: string) => {
    const { id, error } = await repostar(currentUser.id, post.id, comment);
    if (error || !id) return error ?? 'Não foi possível repostar.';
    const by = { id: currentUser.id, username: currentUser.username, displayName: currentUser.displayName, avatarUrl: currentUser.avatarUrl,
      profileType: currentUser.profileType, isVerified: currentUser.isVerified ?? false, city: '' };
    const { repost: _r, ...original } = post;
    setPosts(prev => [{ ...original, createdAtIso: new Date().toISOString(), repost: { id, comment: comment.trim(), createdAt: 'agora', by } }, ...prev]);
    avisarAcaoMissao();
    return null;
  };

  const undoRepost = async (repostId: string) => {
    const error = await removePost(repostId);
    if (error) { reportFailure('desfazer o repost', error); return; }
    setPosts(prev => prev.filter(p => p.repost?.id !== repostId));
  };

  const sharePostToStory = async (post: Post, caption: string, audience: 'all' | 'connections') => {
    const error = await publicacaoNoStory(currentUser.id, post.id, caption, audience);
    if (error) return error;
    avisarAcaoMissao();
    await refreshStories();
    return null;
  };

  const setPostReposts = async (postId: string, allow: boolean) => {
    updatePost(postId, p => ({ ...p, allowReposts: allow }));
    const error = await definirRepostDaPublicacao(postId, allow);
    if (error) { reportFailure('mudar o repost da publicação', error); await reloadPost(postId); return; }
    // desligar desfaz os reposts no banco; some também da tela
    if (!allow) setPosts(prev => prev.filter(p => !(p.id === postId && p.repost)));
  };

  // Contadores de seguidores/seguindo acompanham a ação na hora, como no Instagram
  const bumpFollowCounts = (userId: string, delta: number) => {
    setCurrentUser(prev => ({ ...prev, followingCount: Math.max(prev.followingCount + delta, 0) }));
    setProfiles(prev => prev.map(p => (p.id === userId ? { ...p, followersCount: Math.max(p.followersCount + delta, 0) } : p)));
  };

  const toggleFollow = async (userId: string) => {
    const follow = !following.includes(userId);
    setFollowing(prev => follow ? [...prev, userId] : prev.filter(id => id !== userId));
    bumpFollowCounts(userId, follow ? 1 : -1);
    const error = await setFollow(currentUser.id, userId, follow);
    if (error) {
      reportFailure(follow ? 'seguir o perfil' : 'deixar de seguir', error);
      bumpFollowCounts(userId, follow ? -1 : 1);
      applySocialGraph(await fetchSocialGraph(currentUser.id));
    } else avisarAcaoMissao();
  };

  const removeFollower = async (userId: string): Promise<string | null> => {
    const error = await removeFollowerRow(currentUser.id, userId);
    if (error === 'unavailable') return 'Remover seguidores estará disponível em breve.';
    if (error) return 'Não foi possível remover o seguidor. Tente novamente.';
    setCurrentUser(prev => ({ ...prev, followersCount: Math.max(prev.followersCount - 1, 0) }));
    setProfiles(prev => prev.map(p => (p.id === userId ? { ...p, followingCount: Math.max(p.followingCount - 1, 0) } : p)));
    return null;
  };

  const requestConnection = async (userId: string) => {
    if (connections.includes(userId)) return;
    if (incomingConnectionRequests.includes(userId)) {
      await acceptConnection(userId);
      return;
    }
    if (outgoingConnectionRequests.includes(userId)) {
      notify('Pedido de conexão já enviado. Aguarde a resposta.', 'info');
      return;
    }
    const error = await sendConnectionRequest(currentUser.id, userId);
    if (error) {
      notify(error);
      return;
    }
    setOutgoingConnectionRequests(prev => [...prev, userId]);
    notify('Pedido de conexão enviado', 'success');
  };

  const acceptConnection = async (userId: string) => {
    const error = await acceptConnectionRequest(currentUser.id, userId);
    if (error) reportFailure('aceitar a conexão', error);
    applySocialGraph(await fetchSocialGraph(currentUser.id));
  };

  const blockUser = async (userId: string) => {
    const error = await blockUserRequest(userId);
    if (error) {
      reportFailure('bloquear o perfil', error);
      return false;
    }
    // O banco já desfez seguir/conexão e escondeu posts, stories e conversas; recarrega tudo
    if (selectedProfileId === userId) setSelectedProfileIdState(null);
    if (conversations.some(c => c.id === selectedConversationId && c.participantIds.includes(userId))) {
      setSelectedConversationId(null);
    }
    await loadSocialData(currentUser.id);
    return true;
  };

  const unblockUser = async (userId: string) => {
    const error = await unblockUserRequest(currentUser.id, userId);
    if (error) {
      reportFailure('desbloquear o perfil', error);
      return;
    }
    await loadSocialData(currentUser.id);
  };

  // Cofres: o banco notifica o dono (pedido) e quem pediu (aprovação)
  const requestAlbumAccess = async (albumId: string, _ownerUserId: string) => {
    const error = await requestVaultAccess(currentUser.id, albumId);
    if (error) {
      notify(error);
      return false;
    }
    notify('Pedido de acesso enviado. O dono do cofre será notificado e decidirá se libera.');
    return true;
  };

  const approveAlbumAccess = async (albumId: string, requesterUserId: string) => {
    const error = await grantVaultAccess(albumId, requesterUserId);
    if (error) reportFailure('liberar o acesso', error);
    return !error;
  };

  const revokeAlbumAccess = async (albumId: string, requesterUserId: string) => {
    const error = await removeVaultAccess(albumId, requesterUserId);
    if (error) reportFailure('remover o acesso', error);
    return !error;
  };

  const refreshStories = async () => {
    if (currentUser.id) setStoryGroups(await fetchStoryGroups(currentUser.id));
  };

  const refreshEvents = async () => {
    if (currentUser.id) setEvents(await fetchEvents(currentUser.id));
  };

  const rsvpEvent = async (eventId: string, status: EventRsvpStatus | null) => {
    const previous = events.find(e => e.id === eventId)?.myStatus ?? null;
    if (previous === status) return;
    // Atualização otimista dos contadores
    setEvents(prev => prev.map(e => {
      if (e.id !== eventId) return e;
      const delta = (s: 'going' | 'interested') => (status === s ? 1 : 0) - (previous === s ? 1 : 0);
      return {
        ...e,
        myStatus: status ?? undefined,
        goingCount: Math.max(0, e.goingCount + delta('going')),
        interestedCount: Math.max(0, e.interestedCount + delta('interested'))
      };
    }));
    const error = await setEventRsvp(currentUser.id, eventId, status);
    if (error) {
      reportFailure('confirmar presença', error);
      await refreshEvents();
    }
  };

  const refreshCommunities = async () => {
    if (currentUser.id) setCommunities(await fetchCommunities(currentUser.id));
  };

  // Participar: entra direto (aberta ou convidado) ou envia o pedido (com aprovação); se já participa, sai
  const toggleJoinCommunity = async (communityId: string, message = '') => {
    const community = communities.find(c => c.id === communityId);
    if (!community) return;
    if (community.isJoined) {
      setCommunities(prev => prev.map(c => c.id !== communityId ? c : { ...c, isJoined: false, myRole: null, membersCount: Math.max(0, c.membersCount - 1) }));
      const error = await leaveCommunity(currentUser.id, communityId);
      if (error) notify(error);
    } else {
      const { status, error } = await joinCommunity(communityId, message);
      if (error) notify(error);
      else if (status === 'requested') notify('Pedido enviado! A moderação da comunidade vai analisar.');
      else if (status === 'joined') { notify(`Bem-vindo(a) a ${community.name}!`); avisarAcaoMissao(); }
    }
    await refreshCommunities();
  };

  const refreshConversations = async () => {
    if (currentUser.id) setConversations(await fetchConversations(currentUser.id));
  };

  // Carrega o histórico de uma conversa e marca como lida
  const loadConversationMessages = async (conversationId: string) => {
    const conversation = conversationsRef.current.find(c => c.id === conversationId);
    if (!conversation || !currentUser.id) return;
    const messages = await fetchMessages(conversation, currentUser);
    setConversationMessages(prev => ({ ...prev, [conversationId]: messages }));
    if (conversation.unreadCount > 0) {
      await markConversationRead(conversationId);
      setConversations(prev => prev.map(c => (c.id === conversationId ? { ...c, unreadCount: 0 } : c)));
    }
  };

  const sendMessage = async (conversationId: string, content: string, mediaUrl?: string, resposta?: RespostaA | null) => {
    if (!content.trim() && !mediaUrl) return false;
    const error = await insertMessage(currentUser.id, conversationId, content.trim(), mediaUrl, resposta);
    if (error) {
      notify(error);
      return false;
    }
    avisarAcaoMissao();
    // A mensagem chega também pelo Realtime; recarregar garante consistência se o Realtime falhar
    await loadConversationMessages(conversationId);
    await refreshConversations();
    return true;
  };

  // Reação: aparece na hora (otimista) e confirma no banco; tocar no mesmo emoji tira a reação
  const reactMessage = async (conversationId: string, messageId: string, emoji: string) => {
    const me = currentUser.id;
    setConversationMessages(prev => ({
      ...prev,
      [conversationId]: (prev[conversationId] ?? []).map(m => {
        if (m.id !== messageId) return m;
        const outras = (m.reactions ?? []).filter(r => r.userId !== me);
        const atual = (m.reactions ?? []).find(r => r.userId === me)?.emoji;
        return { ...m, reactions: atual === emoji ? outras : [...outras, { userId: me, emoji }] };
      }),
    }));
    const error = await reactToMessage(messageId, emoji);
    if (error) {
      notify(error);
      await loadConversationMessages(conversationId);
    }
  };

  const startOrOpenConversation = async (targetUserId: string) => {
    const { conversationId, error } = await startConversation(targetUserId);
    if (error || !conversationId) {
      // recusas com motivo (perfil que filtra pedidos, limite diário) aparecem como o banco explicou
      if (error && /só recebe pedidos|limite de 10 pedidos/.test(error)) notify(error);
      else reportFailure('abrir a conversa', error ?? 'sem id');
      return;
    }
    await refreshConversations();
    setSelectedConversationId(conversationId);
    setActiveTab('messages');
  };

  const acceptMessageRequest = async (conversationId: string) => {
    const error = await acceptConversation(conversationId);
    if (error) reportFailure('aceitar a conversa', error);
    await refreshConversations();
  };

  const rejectMessageRequest = async (conversationId: string) => {
    const error = await declineConversation(conversationId);
    if (error) {
      reportFailure('recusar a conversa', error);
      return;
    }
    setConversations(prev => prev.filter(c => c.id !== conversationId));
    if (selectedConversationId === conversationId) setSelectedConversationId(null);
  };

  const markNotificationAsRead = async (notifId: string) => {
    setNotifications(prev => prev.map(n => n.id === notifId ? { ...n, read: true } : n));
    await markNotificationsRead(currentUser.id, [notifId]);
  };

  const markAllNotificationsAsRead = async () => {
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
    await markNotificationsRead(currentUser.id);
  };

  const submitReport = async (data: {
    reportedUserId: string;
    reportedUserName: string;
    targetType: 'profile' | 'post' | 'media' | 'message';
    targetId: string;
    category: ModerationReport['category'];
    description: string;
  }): Promise<boolean> => {
    const error = await insertReport(currentUser.id, data);
    if (error) {
      reportFailure('enviar a denúncia', error);
      return false;
    }
    setReportModalTarget(null);
    notify('Denúncia recebida pela Equipe de Segurança & Moderação do Vybelog. Investigaremos o caso com rigor e discrição.');
    return true;
  };

  const conversationMessagesRef = useRef(conversationMessages);
  conversationMessagesRef.current = conversationMessages;
  const loadConversationMessagesRef = useRef(loadConversationMessages);
  loadConversationMessagesRef.current = loadConversationMessages;
  const refreshConversationsRef = useRef(refreshConversations);
  refreshConversationsRef.current = refreshConversations;

  const deleteAccount = async (): Promise<string | null> => {
    const error = await deleteOwnAccount(currentUser.id);
    if (error) return error;
    await supabase.auth.signOut();
    return null;
  };

  // ----------------- ADMIN (Supabase; cada ação é validada e auditada no banco) ----------------- //

  const refreshAdminData = async () => {
    const [users, loadedReports, logs, media] = await Promise.all([
      adminApi.fetchAdminUsers(),
      adminApi.fetchAdminReports(),
      adminApi.fetchAdminLogs(),
      adminApi.fetchAdminMedia()
    ]);
    setAdminUsers(users);
    setReports(loadedReports);
    setAdminLogs(logs);
    setAdminMediaList(media);
  };

  useEffect(() => {
    if (isAuthorizedAdmin && adminMfaVerified) refreshAdminData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthorizedAdmin, adminMfaVerified]);

  const runAdminAction = async (action: () => Promise<string | null>): Promise<boolean> => {
    const error = await action();
    if (error) {
      notify(`Ação não realizada: ${error}`);
      return false;
    }
    await refreshAdminData();
    return true;
  };

  const adminResolveReport = (reportId: string, resolution: 'resolved' | 'dismissed', note: string) =>
    runAdminAction(() => adminApi.adminResolveReport(reportId, resolution, note));

  const adminUpdateUserStatus = (userId: string, status: UserAccountStatus, reason: string) =>
    runAdminAction(() => adminApi.adminSetUserStatus(userId, status, reason));

  const adminAddUserNote = (userId: string, note: string) =>
    runAdminAction(() => adminApi.adminAddNote(userId, note));

  const adminSetRestrictions = (userId: string, restrictions: AdminUserRecord['restrictions'], reason: string) =>
    runAdminAction(() => adminApi.adminSetRestrictions(userId, restrictions, reason));

  const adminModerateMedia = (mediaId: string, status: 'approved' | 'pending_review' | 'flagged' | 'removed', reason: string) =>
    runAdminAction(() => adminApi.adminModeratePost(mediaId, status, reason));

  const adminVerifyUserAge = (userId: string, reason = 'Identidade e maioridade conferidas pela moderação.') =>
    runAdminAction(() => adminApi.adminSetVerified(userId, true, reason));

  const adminSetUserRole = (userId: string, role: AdminRole | null, reason: string) =>
    runAdminAction(() => adminApi.adminSetRole(userId, role, reason));

  const adminInvestigateMessage = async (reportId: string, justification: string) => {
    const result = await adminApi.adminReportEvidence(reportId, justification);
    if (!result.error) refreshAdminData();
    return result;
  };

  return (
    <AppContext.Provider
      value={{
        currentUser,
        isLoggedIn,
        authLoading,
        isAgeConfirmed,
        confirmAge,
        login,
        register,
        requestPasswordReset,
        resendConfirmationEmail,
        passwordRecoveryMode,
        updatePassword,
        logout,
        updateCurrentUser,
        savePreferences,
        savePartners,
        changeUsername,
        changeEmail,
        verifyPassword,
        activeTab,
        setActiveTab,
        selectedProfileId,
        discoverSearch,
        setDiscoverSearch,
        setSelectedProfileId,
        selectedConversationId,
        setSelectedConversationId,
        openPostId,
        setOpenPostId,
        selectedEventId,
        setSelectedEventId,
        selectedCommunityId,
        setSelectedCommunityId,
        abrirEndereco,
        profiles: profilesWithDistance,
        hasLocation,
        enableLocation,
        disableLocation,
        ensureProfiles,
        getCompatibility,
        isOnline,
        canSeeActivity,
        posts,
        communities,
        conversations,
        notifications,
        reports,
        adminLogs,
        adminUsers,
        adminMediaList,
        toggleLikePost,
        toggleSavePost,
        pinComment,
        addComment,
        votePoll,
        createPost,
        deletePost,
        repostPost,
        undoRepost,
        sharePostToStory,
        setPostReposts,
        loadMorePosts,
        feedFilter,
        changeFeedFilter,
        newPostsCount,
        checkNewPosts,
        feedHasMore,
        feedLoadingMore,
        blockedUsers,
        blockUser,
        unblockUser,
        postCache,
        cachePosts,
        connections,
        following,
        incomingConnectionRequests,
        outgoingConnectionRequests,
        refreshSocialData,
        toggleFollow,
        removeFollower,
        requestConnection,
        acceptConnection,
        requestAlbumAccess,
        approveAlbumAccess,
        revokeAlbumAccess,
        toggleJoinCommunity,
        refreshCommunities,
        storyGroups,
        refreshStories,
        storyPedido,
        setStoryPedido,
        events,
        refreshEvents,
        rsvpEvent,
        ads,
        conversationMessages,
        loadConversationMessages,
        sendMessage,
        reactMessage,
        startOrOpenConversation,
        acceptMessageRequest,
        rejectMessageRequest,
        markNotificationAsRead,
        markAllNotificationsAsRead,
        submitReport,
        deleteAccount,
        profileMissing,
        isAuthorizedAdmin,
        isAdminMode,
        setIsAdminMode,
        adminRole,
        setAdminRole,
        adminMfaVerified,
        refreshAdminMfa,
        adminResolveReport,
        adminUpdateUserStatus,
        adminAddUserNote,
        adminSetRestrictions,
        adminModerateMedia,
        adminVerifyUserAge,
        adminInvestigateMessage,
        adminSetUserRole,
        refreshAdminData,
        authModalType,
        setAuthModalType,
        registerProfileType,
        setRegisterProfileType,
        reportModalTarget,
        setReportModalTarget,
        privacyTermsModalOpen,
        setPrivacyTermsModalOpen
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
