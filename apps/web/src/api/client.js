/**
 * client.js — Thin fetch client for the Shatria API.
 *
 * The browser talks to `/api` on its own origin: Vite proxies that prefix to
 * the API in development, and the API serves the built client in production.
 * Session cookies are HttpOnly and sent automatically, so no token ever lives
 * in JavaScript-accessible storage.
 */

export class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

async function request(path, { method = 'GET', body } = {}) {
  let response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      credentials: 'include',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'network', 'Cannot reach the server.');
  }

  if (response.status === 204) return null;

  const text = await response.text();
  let data = null;
  if (text) {
    try { data = JSON.parse(text); } catch { data = null; }
  }

  if (!response.ok) {
    throw new ApiError(
      response.status,
      data?.error?.code || 'request_failed',
      data?.error?.message || 'The request failed.',
    );
  }
  return data;
}

export const api = {
  register: body => request('/auth/register', { method: 'POST', body }),
  login: body => request('/auth/login', { method: 'POST', body }),
  logout: () => request('/auth/logout', { method: 'POST' }),
  me: () => request('/auth/me'),
  verifyEmail: token => request('/auth/verify-email', { method: 'POST', body: { token } }),
  resendVerification: email => request('/auth/resend-verification', { method: 'POST', body: { email } }),
  forgotPassword: email => request('/auth/forgot-password', { method: 'POST', body: { email } }),
  resetPassword: body => request('/auth/reset-password', { method: 'POST', body }),
  changePassword: body => request('/auth/change-password', { method: 'POST', body }),

  // Verified email change (phase 4). The link goes to the new address only.
  requestEmailChange: body => request('/auth/email/change', { method: 'POST', body }),
  confirmEmailChange: token => request('/auth/email/confirm', { method: 'POST', body: { token } }),

  // Device sessions and the TOTP second factor (phase 3).
  sessions: () => request('/auth/sessions'),
  revokeSession: id => request(`/auth/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  revokeOtherSessions: () => request('/auth/sessions/revoke-others', { method: 'POST' }),
  mfaStatus: () => request('/auth/mfa'),
  startMfaSetup: password => request('/auth/mfa/setup', { method: 'POST', body: { password } }),
  enableMfa: code => request('/auth/mfa/enable', { method: 'POST', body: { code } }),
  disableMfa: body => request('/auth/mfa/disable', { method: 'POST', body }),
  regenerateRecoveryCodes: password => request('/auth/mfa/recovery-codes', {
    method: 'POST',
    body: { password },
  }),
  loginMfa: body => request('/auth/login/mfa', { method: 'POST', body }),

  updateProfile: body => request('/account/profile', { method: 'PATCH', body }),
  games: (limit = 10) => request(`/account/games?limit=${limit}`),
  updateGame: (id, body) => request(`/account/games/${encodeURIComponent(id)}`, { method: 'PATCH', body }),
  deleteGame: id => request(`/account/games/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  shareGame: id => request(`/account/games/${encodeURIComponent(id)}/share`, { method: 'POST' }),
  unshareGame: id => request(`/account/games/${encodeURIComponent(id)}/share`, { method: 'DELETE' }),
  sharedGame: token => request(`/public/games/${encodeURIComponent(token)}`),
  ledger: (limit = 20) => request(`/account/ledger?limit=${limit}`),
  leaderboard: (category = 'rating') => request(`/leaderboard?category=${encodeURIComponent(category)}`),
  friends: () => request('/friends'),
  searchFriends: q => request(`/friends/search?q=${encodeURIComponent(q)}`),
  friendsLeaderboard: (category = 'rating') => request(`/friends/leaderboard?category=${encodeURIComponent(category)}`),
  requestFriend: handle => request('/friends/requests', { method: 'POST', body: { handle } }),
  acceptFriend: id => request(`/friends/${encodeURIComponent(id)}/accept`, { method: 'POST' }),
  blockFriend: id => request(`/friends/${encodeURIComponent(id)}/block`, { method: 'POST' }),
  removeFriend: id => request(`/friends/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  createRoom: body => request('/rooms', { method: 'POST', body }),
  myRooms: () => request('/rooms/mine'),
  room: code => request(`/rooms/${encodeURIComponent(code)}`),
  joinRoom: code => request(`/rooms/${encodeURIComponent(code)}/join`, { method: 'POST' }),
  roomMove: (code, uci, ply) => request(`/rooms/${encodeURIComponent(code)}/move`, { method: 'POST', body: { uci, ply } }),
  resignRoom: code => request(`/rooms/${encodeURIComponent(code)}/resign`, { method: 'POST' }),
  abortRoom: code => request(`/rooms/${encodeURIComponent(code)}/abort`, { method: 'POST' }),
  offerDraw: code => request(`/rooms/${encodeURIComponent(code)}/draw`, { method: 'POST' }),
  acceptDraw: code => request(`/rooms/${encodeURIComponent(code)}/draw/accept`, { method: 'POST' }),
  declineDraw: code => request(`/rooms/${encodeURIComponent(code)}/draw/decline`, { method: 'POST' }),
  notifications: () => request('/notifications'),
  readNotifications: ids => request('/notifications/read', { method: 'POST', body: { ids } }),
  challengeFriend: (id, body) => request(`/friends/${encodeURIComponent(id)}/challenge`, { method: 'POST', body }),
  publicProfile: handle => request(`/public/profiles/${encodeURIComponent(handle)}`),

  progress: () => request('/progress'),
  importProgress: body => request('/progress/import', { method: 'POST', body }),
  recordLesson: body => request('/progress/lesson', { method: 'POST', body }),
  recordExercise: body => request('/progress/exercise', { method: 'POST', body }),
  recordTactic: body => request('/progress/tactic', { method: 'POST', body }),
  recordGame: body => request('/progress/game', { method: 'POST', body }),

  shop: () => request('/shop'),
  purchase: itemId => request('/shop/purchase', { method: 'POST', body: { itemId } }),
  equip: itemId => request('/shop/equip', { method: 'POST', body: { itemId } }),

  // Staff only: every call returns 403 for a learner and 401 for a guest.
  admin: {
    overview: () => request('/admin/overview'),
    users: ({ q = '', role = '', limit = 25, offset = 0 } = {}) => {
      const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
      if (q) params.set('q', q);
      if (role) params.set('role', role);
      return request(`/admin/users?${params.toString()}`);
    },
    updateUser: (id, body) => request(`/admin/users/${encodeURIComponent(id)}`, { method: 'PATCH', body }),
    setUserPassword: (id, password) => request(`/admin/users/${encodeURIComponent(id)}/password`, {
      method: 'POST',
      body: { password },
    }),
    revokeUserSessions: id => request(`/admin/users/${encodeURIComponent(id)}/signout`, { method: 'POST' }),
    deleteUser: id => request(`/admin/users/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    audit: (limit = 50) => request(`/admin/audit?limit=${limit}`),
  },
};
