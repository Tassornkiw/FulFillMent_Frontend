import { useState } from 'react';
import { userFullName } from '../../../utils/userName';

const PAGE_SIZE = 8;

export function useManagementTable(type, data) {
  const role = type === 'roles';
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState({ key: '', direction: 'ascending' });
  const counts = id => data.users.filter(user => user.roleId === id).length;
  const rows = data[type].filter(item => {
    const haystack = role ? [item.name, item.description] : [userFullName(item), item.firstName, item.lastName, item.username, item.email];
    return haystack.join(' ').toLowerCase().includes(search.toLowerCase())
      && (role || ((!roleFilter || item.roleId === roleFilter) && (!status || item.status === status)));
  });
  const columns = role ? [['name', 'Role'], ['description', 'Description'], ['users', 'Users']]
    : [['name', 'User'], ['email', 'Email'], ['role', 'Role'], ['status', 'Status']];

  function sortValue(item, key) {
    if (key === 'name') return role ? item.name : userFullName(item);
    if (key === 'users') return counts(item.id);
    if (key === 'role') return data.roles.find(value => value.id === item.roleId)?.name || '';
    return item[key] || '';
  }
  if (sort.key) rows.sort((a, b) => {
    const first = sortValue(a, sort.key), second = sortValue(b, sort.key);
    const result = typeof first === 'number' ? first - second
      : String(first).localeCompare(String(second), 'th', { numeric: true, sensitivity: 'base' });
    return (sort.direction === 'ascending' ? result : -result)
      || String(a.id).localeCompare(String(b.id), undefined, { numeric: true });
  });
  function changeSort(key) {
    setSort(current => ({ key, direction: current.key === key && current.direction === 'ascending' ? 'descending' : 'ascending' }));
    setPage(1);
  }
  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);

  return {
    rows, columns, counts, sort, changeSort, pageCount, currentPage, setPage,
    visible: rows.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE), pageSize: PAGE_SIZE,
    search, roleFilter, status,
    changeSearch: value => { setSearch(value); setPage(1); },
    changeRoleFilter: value => { setRoleFilter(value); setPage(1); },
    changeStatus: value => { setStatus(value); setPage(1); },
    clearFilters: () => { setSearch(''); setRoleFilter(''); setStatus(''); setPage(1); },
  };
}
