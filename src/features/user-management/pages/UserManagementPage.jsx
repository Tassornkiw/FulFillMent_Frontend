import PageHeader from '../../../components/PageHeader';
import Editor from '../components/UserManagementEditor';
import DeleteDialog from '../components/UserManagementDeleteDialog';
import UserManagementFilters from '../components/UserManagementFilters';
import UserManagementTable from '../components/UserManagementTable';
import { useUserManagement } from '../hooks/useUserManagement';
import { useManagementTable } from '../hooks/useManagementTable';
import './UserManagement.css';

export default function UserManagementPage({ type }) {
  const role = type === 'roles';
  const management = useUserManagement(type);
  const table = useManagementTable(type, management.data);
  const { data, loading, loadError, busy, mutationError, editor, deleting, notice } = management;
  const header = <PageHeader title={role ? 'Roles' : 'Users'} description="User Management" icon={role ? 'roles' : 'users'} />;

  if (loading || loadError) return <div className="page-container um-page">
    {header}
    <section className="um-card um-empty">{loading ? <p role="status">กำลังโหลดข้อมูล...</p>
      : <div role="alert"><h3>โหลดข้อมูลไม่สำเร็จ</h3><p>{loadError}</p><button onClick={management.retryLoad}>ลองใหม่</button></div>}
    </section>
  </div>;

  return <div className="page-container um-page">
    <div className="um-heading">
      <PageHeader title={role ? 'Roles' : 'Users'} description={role ? 'จัดการบทบาทผู้ใช้งานและดูจำนวนสมาชิกในแต่ละ Role' : 'จัดการบัญชีผู้ใช้งาน บทบาท และสถานะการใช้งาน'} icon={role ? 'roles' : 'users'} />
      <button className="um-primary" onClick={() => management.openEditor()}><span aria-hidden="true">＋</span> Create {role ? 'role' : 'user'}</button>
    </div>
    {notice && <div className="um-notice" role="status">{notice}<button aria-label="Dismiss message" onClick={management.dismissNotice}>×</button></div>}
    <section className="um-card">
      <div className="um-card-heading"><div><h2>{role ? 'All roles' : 'All users'}</h2><p>{role ? 'กำหนดบทบาทให้ผู้ใช้ได้จากหน้า Users' : 'ค้นหาและจัดการผู้ใช้งานในพื้นที่ทำงาน'}</p></div><span className="um-count">{table.rows.length} {type}</span></div>
      <UserManagementFilters role={role} roles={data.roles} table={table} />
      <UserManagementTable type={type} data={data} table={table} currentUserId={management.currentUserId}
        onEdit={management.openEditor} onDelete={management.openDelete} />
    </section>
    {role && <p className="um-help">System roles ลบไม่ได้ · Role ที่มีผู้ใช้งานต้องย้ายผู้ใช้ไป Role อื่นก่อนลบ</p>}
    {editor && <Editor key={editor.item?.id || 'new'} type={type} item={editor.item} data={data}
      onClose={management.closeEditor} onSave={management.save} busy={busy} serverError={mutationError} />}
    {deleting && <DeleteDialog item={deleting} type={type} onClose={management.closeDelete}
      onDelete={management.remove} busy={busy} error={mutationError} />}
  </div>;
}
