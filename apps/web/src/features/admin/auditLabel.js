/**
 * auditLabel.js — Map a stored audit action to its translated label.
 *
 * Unknown actions fall back to the raw action, so a new server action never
 * renders blank in an older client.
 */

const LABELS = {
  'user.role': 'admin.actionUserRole',
  'user.suspend': 'admin.actionUserSuspend',
  'user.restore': 'admin.actionUserRestore',
  'user.password': 'admin.actionUserPassword',
  'user.signout': 'admin.actionUserSignout',
  'user.delete': 'admin.actionUserDelete',
};

export function auditLabel(t, action) {
  const key = LABELS[action];
  return key ? t(key) : String(action || '—');
}
