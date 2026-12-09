import { userFullName } from '../../../utils/userName';

export default function UserManagementTable({ type, data, table, currentUserId, onEdit, onDelete }) {
  const role = type === 'roles';
  const { rows, visible, columns, counts, sort, changeSort, currentPage, pageCount, setPage, pageSize } = table;

  function renderRow(item) {
    const itemName = role ? item.name : userFullName(item);
    const locked = role ? (item.system || counts(item.id) > 0) : item.id === currentUserId;
    const deleteTitle = !locked ? 'Delete' : !role ? 'ไม่สามารถลบบัญชีที่กำลังใช้งานได้'
      : item.system ? 'ไม่สามารถลบ System role ได้' : 'ย้ายผู้ใช้ไป Role อื่นก่อนลบ';
    return <tr key={item.id}>
      {role ? <>
        <td><div className="um-identity">
          <span className="um-avatar um-role-icon">◇</span>
          <div><strong>{itemName}</strong><small>{item.system ? 'System role' : 'Custom role'}</small></div>
        </div></td>
        <td>{item.description || '—'}</td>
        <td><span className="um-count">{counts(item.id)} users</span></td>
      </> : <>
        <td><div className="um-identity">
          <span className="um-avatar">{itemName.slice(0, 2).toUpperCase()}</span>
          <div><strong>{itemName}</strong><small>@{item.username}</small></div>
        </div></td>
        <td>{item.email}</td>
        <td><span className="um-role-badge">{data.roles.find(value => value.id === item.roleId)?.name || '—'}</span></td>
        <td><span className={`um-status ${item.status.toLowerCase()}`}><i />{item.status}</span></td>
      </>}
      <td><div className="um-actions">
        <button aria-label={`Edit ${itemName}`} onClick={() => onEdit(item)}>
          Edit<span className="um-sr-only"> {itemName}</span>
        </button>
        <button aria-label={`Delete ${itemName}`} disabled={locked} title={deleteTitle} onClick={() => onDelete(item)}>
          Delete<span className="um-sr-only"> {itemName}</span>
        </button>
      </div></td>
    </tr>;
  }

  return <>
    <div className="um-table-scroll"><table>
      <thead><tr>
        {columns.map(([key, label]) => <th key={key} scope="col" aria-sort={sort.key === key ? sort.direction : 'none'}>
          <button type="button" className="um-sort-button" onClick={() => changeSort(key)}>
            {label}<span aria-hidden="true" className={sort.key === key ? 'um-sort-active' : ''}>
              {sort.key === key ? (sort.direction === 'ascending' ? '↑' : '↓') : '↕'}
            </span>
          </button>
        </th>)}
        <th scope="col">Actions</th>
      </tr></thead>
      <tbody>{visible.map(renderRow)}</tbody>
    </table></div>
    {!rows.length && <div className="um-empty">
      <span>⌕</span><h3>No {type} found</h3><p>ลองเปลี่ยนคำค้นหาหรือล้างตัวกรอง</p>
    </div>}
    <footer className="um-table-footer">
      <span>{rows.length
        ? `Showing ${(currentPage - 1) * pageSize + 1}–${Math.min(currentPage * pageSize, rows.length)} of ${rows.length}`
        : '0 results'}</span>
      <div>
        <button disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Previous</button>
        <span>{currentPage} / {pageCount}</span>
        <button disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}>Next</button>
      </div>
    </footer>
  </>;
}
