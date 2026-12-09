import { useEffect, useState } from 'react';
import { acknowledgeMutation, getMutationOperation, MUTATIONS_UPDATED_EVENT, pendingMutations } from '../../../api/mutation';

export function useMutationRecovery() {
  const [records, setRecords] = useState(pendingMutations);
  const [results, setResults] = useState({});
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const key = records.map(item => item.id).join(',');
  useEffect(() => {
    const update = () => setRecords(pendingMutations());
    window.addEventListener(MUTATIONS_UPDATED_EVENT, update);
    window.addEventListener('storage', update);
    return () => {
      window.removeEventListener(MUTATIONS_UPDATED_EVENT, update);
      window.removeEventListener('storage', update);
    };
  }, []);
  useEffect(() => {
    if (!key) return undefined;
    const controller = new AbortController();
    let timer;
    async function check() {
      const next = {};
      let message = '';
      await Promise.all(key.split(',').map(async id => {
        try { next[id] = await getMutationOperation(id, controller.signal); }
        catch (failure) { if (!controller.signal.aborted) message = failure.message; }
      }));
      if (controller.signal.aborted) return;
      setResults(next); setError(message);
      if (Object.values(next).some(item => item.state === 'Running')
        && pendingMutations().some(item => Date.now() - item.startedAt < 10 * 60_000)) {
        timer = window.setTimeout(check, 3000);
      }
    }
    void check();
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [key, revision]);

  const resolved = records.length > 0 && records.every(item => ['Succeeded', 'Rejected'].includes(results[item.id]?.state));
  async function acknowledge(refresh, onRecovered) {
    if (!resolved || busy) return;
    setBusy(true); setError('');
    try {
      if (!await refresh()) { setError('ยังโหลดข้อมูลล่าสุดไม่สำเร็จ กรุณาลองตรวจสอบอีกครั้ง'); return; }
      onRecovered(records.map(item => ({ ...item, ...results[item.id] })));
      records.forEach(item => acknowledgeMutation(item.id));
    } finally { setBusy(false); }
  }
  return { records, results, error, busy, resolved, blocked: records.length > 0,
    checkAgain: () => setRevision(value => value + 1), acknowledge };
}
