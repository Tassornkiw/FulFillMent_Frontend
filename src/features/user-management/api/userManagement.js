import { API_BASE_URL } from '../../../config/api';
import { requestJson } from '../../../api/request';
import { objectOf, arrayOf, textFields, isString, isNonEmptyString, isBoolean } from '../../../api/validation';

const managedUser = objectOf({ id: isNonEmptyString, username: isNonEmptyString, firstName: isString,
  roleId: isNonEmptyString, status: value => ['Active', 'Inactive'].includes(value), ...textFields(['lastName', 'email']) });
const managedRole = objectOf({ id: isNonEmptyString, name: isNonEmptyString, system: isBoolean, ...textFields(['description']) });
const snapshot = objectOf({ users: arrayOf(managedUser), roles: arrayOf(managedRole) });

function request(path = '', options = {}) {
  return requestJson(`${API_BASE_URL}/api/user-management${path}`, { ...options, validate: snapshot });
}
export const loadManagement = signal => request('', { signal });
export function saveManagement(type, item, creating) {
  const { password, name, ...fields } = item;
  if (type === 'roles') fields.name = name;
  const body = { ...fields, ...(password ? { password } : {}) };
  return request(`/${type}${creating ? '' : `/${encodeURIComponent(item.id)}`}`, {
    method: creating ? 'POST' : 'PUT',
    json: body,
  });
}
export const deleteManagement = (type, id) => request(`/${type}/${encodeURIComponent(id)}`, { method: 'DELETE' });

