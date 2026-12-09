export default function UserManagementFilters({ role, roles, table }) {
  const { search, roleFilter, status, changeSearch, changeRoleFilter, changeStatus, clearFilters } = table;
  return <div className="um-filters">
    <label className="um-search"><span aria-hidden="true">⌕</span>
      <input aria-label={role ? 'Search roles' : 'Search users'}
        placeholder={role ? 'Search role name or description...' : 'Search name, username or email...'}
        value={search} onChange={event => changeSearch(event.target.value)} />
    </label>
    {!role && <>
      <select aria-label="Filter by role" value={roleFilter} onChange={event => changeRoleFilter(event.target.value)}>
        <option value="">All roles</option>{roles.map(value => <option value={value.id} key={value.id}>{value.name}</option>)}
      </select>
      <select aria-label="Filter by status" value={status} onChange={event => changeStatus(event.target.value)}>
        <option value="">All statuses</option><option>Active</option><option>Inactive</option>
      </select>
    </>}
    {(search || roleFilter || status) && <button onClick={clearFilters}>Clear filters</button>}
  </div>;
}
