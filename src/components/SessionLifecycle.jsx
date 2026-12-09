import { createPortal } from 'react-dom';
import { useEffect } from 'react';
import { useSessionLifecycle } from '../hooks/useSessionLifecycle';
import { useSessionDialog } from '../hooks/useSessionDialog';
import './SessionLifecycle.css';

export default function SessionLifecycle({ token, onBlockedChange, verification = null }) {
  const {
    notice, remaining, idleRemaining, password, setPassword, error, busy,
    username, idleDuration, absoluteDuration, continueSession, dismissNotice, endSession,
  } = useSessionLifecycle(token);
  const { overlayRef, dialogRef: dialog } = useSessionDialog({
    isOpen: Boolean(notice || verification), onClose: notice ? dismissNotice : undefined, onBlockedChange,
  });
  const mode = notice?.type || (verification ? 'verification' : null);
  const verificationLoading = mode === 'verification' && verification.loading;
  useEffect(() => {
    if (mode) dialog.current?.querySelector('[data-dialog-initial-focus]:not([disabled])')?.focus();
  }, [mode, verificationLoading, dialog]);

  if (!notice && !verification) return null;
  if (!notice) return createPortal(<div className="session-overlay" ref={overlayRef}>
    <section ref={dialog} className="session-dialog" role="dialog" aria-modal="true" aria-labelledby="session-title" aria-describedby="session-description" tabIndex={-1}>
      <h2 id="session-title">ตรวจสอบการเข้าสู่ระบบ</h2>
      <p id="session-description" role={verification.loading ? 'status' : 'alert'}>
        {verification.loading ? 'กำลังตรวจสอบการเข้าสู่ระบบ…' : verification.error}
      </p>
      <p>งานในหน้านี้ยังอยู่ ระบบจะให้ทำงานต่อเมื่อตรวจสอบการเข้าสู่ระบบสำเร็จ</p>
      <div className="session-dialog-actions">
        {!verification.loading && <button type="button" onClick={verification.onRetry} data-dialog-initial-focus>ลองใหม่</button>}
        <button type="button" onClick={verification.onLogout} data-dialog-initial-focus={verification.loading || undefined}>ออกจากระบบ</button>
      </div>
    </section>
  </div>, document.body);
  const absolute = notice.type === 'absolute';
  return createPortal(<div className="session-overlay" ref={overlayRef}>
    <section ref={dialog} className="session-dialog" role="dialog" aria-modal="true" aria-labelledby="session-title" aria-describedby="session-description" tabIndex={-1}>
      <h2 id="session-title">{absolute ? 'ยืนยันรหัสผ่านเพื่อทำงานต่อ' : 'ยังใช้งานระบบอยู่ไหม?'}</h2>
      <p id="session-description">{absolute
        ? (notice.required ? `เข้าสู่ระบบครบ ${absoluteDuration}แล้ว กรุณายืนยันรหัสผ่าน งานในหน้านี้ยังอยู่` : `อีก ${remaining} นาทีจะครบ ${absoluteDuration} ยืนยันรหัสผ่านตอนนี้เพื่อทำงานต่อ งานในหน้านี้ยังอยู่`)
        : `ไม่ได้ใช้งานใกล้ครบ ${idleDuration} ระบบจะออกจากระบบใน ${remaining} วินาที`}</p>
      {absolute && idleRemaining !== null && <p role="status">หากไม่ใช้งาน ระบบจะออกจากระบบใน {idleRemaining} วินาที เพราะไม่ได้ใช้งานใกล้ครบ {idleDuration}</p>}
      <form onSubmit={event => { event.preventDefault(); void continueSession(); }}>
        {absolute && <>
          <p>บัญชี: <strong>{username}</strong></p>
          <label htmlFor="session-password">รหัสผ่าน</label>
          <input id="session-password" type="password" autoComplete="current-password" required value={password} onChange={event => setPassword(event.target.value)} data-dialog-initial-focus />
        </>}
        {error && <p role="alert">{error}</p>}
        <div className="session-dialog-actions">
          <button type="submit" disabled={busy} data-dialog-initial-focus={!absolute || undefined}>{busy ? 'กำลังตรวจสอบ…' : absolute ? 'ยืนยันและทำงานต่อ' : 'ใช้งานต่อ'}</button>
          {absolute && !notice.required && <button type="button" disabled={busy} onClick={dismissNotice}>ไว้ก่อน</button>}
          <button type="button" disabled={busy} onClick={endSession}>ออกจากระบบ</button>
        </div>
      </form>
    </section>
  </div>, document.body);
}
