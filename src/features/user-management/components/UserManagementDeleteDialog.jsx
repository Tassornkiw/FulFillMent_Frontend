import { useDialogAccessibility } from '../../../hooks/useDialogAccessibility';
import { userFullName } from '../../../utils/userName';

export default function DeleteDialog({ item, type, onClose, onDelete, busy, error }) {
  const ref = useDialogAccessibility({ isOpen: true, onClose });
  return <div className="um-overlay"><section className="um-dialog" ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="um-delete-title"><header><h2 id="um-delete-title">Delete {type === 'roles' ? 'role' : 'user'}?</h2></header><p className="um-delete-copy">ต้องการลบ {type === 'roles' ? item.name : userFullName(item)} ออกจากระบบหรือไม่?</p>{error && <p className="um-error" role="alert">{error}</p>}<footer><button disabled={busy} data-dialog-initial-focus type="button" onClick={onClose}>Cancel</button><button disabled={busy} className="um-danger" onClick={onDelete}>{busy ? "Deleting…" : "Delete"}</button></footer></section></div>;
}
