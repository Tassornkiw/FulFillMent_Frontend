import { useEffect, useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { loadManagement, saveManagement, deleteManagement } from '../api/userManagement';
import { getCurrentUser } from '../../../api/auth';

export function useUserManagement(type) {
  const navigate = useNavigate();
  const session = useOutletContext();
  const [data, setData] = useState({ users: [], roles: [] });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [mutationError, setMutationError] = useState('');
  const [editor, setEditor] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    localStorage.removeItem('fulfillment.management.preview.v1');
    loadManagement(controller.signal).then(result => {
      if (!controller.signal.aborted) { setData(result); setLoadError(''); setLoading(false); }
    }).catch(error => {
      if (controller.signal.aborted) return;
      if (error.status === 403) navigate('/orders', { replace: true });
      else if (error.status !== 401) { setLoadError(error.message); setLoading(false); }
    });
    return () => controller.abort();
  }, [revision, navigate, session?.token]);

  function retryLoad() {
    setLoading(true); setLoadError(''); setRevision(value => value + 1);
  }
  function handleMutationError(error) {
    if (error.status === 403) navigate('/orders', { replace: true });
    else if (error.status !== 401) setMutationError(error.message);
  }
  async function save(item) {
    if (busy) return;
    setBusy(true); setMutationError('');
    try {
      const result = await saveManagement(type, item, !editor.item);
      setData(result); setEditor(null); setNotice('บันทึกข้อมูลเรียบร้อยแล้ว');
      if (type === 'users' && item.id === String(getCurrentUser()?.user_id)) session?.refreshSession?.();
    } catch (error) { handleMutationError(error); }
    finally { setBusy(false); }
  }
  async function remove() {
    if (busy || !deleting) return;
    setBusy(true); setMutationError('');
    try {
      const result = await deleteManagement(type, deleting.id);
      setData(result); setDeleting(null); setNotice('ลบข้อมูลเรียบร้อยแล้ว');
    } catch (error) { handleMutationError(error); }
    finally { setBusy(false); }
  }

  return {
    data, loading, loadError, retryLoad, busy, mutationError, editor, deleting, notice,
    currentUserId: String(getCurrentUser()?.user_id), save, remove,
    openEditor: item => { setMutationError(''); setEditor(item ? { item } : {}); },
    closeEditor: () => { if (!busy) setEditor(null); },
    openDelete: item => { setMutationError(''); setDeleting(item); },
    closeDelete: () => { if (!busy) setDeleting(null); },
    dismissNotice: () => setNotice(''),
  };
}
