import { getCurrentUser } from '../api/auth';

export function isAdmin(user = getCurrentUser()) {
  return ['admin', 'administrator'].includes(String(user?.role || '').trim().toLowerCase());
}
