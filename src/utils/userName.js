export function userFullName(user) {
  const first = user?.firstName ?? user?.first_name ?? '';
  const last = user?.lastName ?? user?.last_name ?? '';
  return [first, last].map(value => String(value).trim()).filter(Boolean).join(' ') || user?.username || 'Account';
}
