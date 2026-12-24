import { useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import PageHeader from '../../../components/PageHeader';
import DayFirstDateTimeInput from '../../../components/DayFirstDateTimeInput';
import AmazeSyncConfirmModal from '../components/AmazeSyncConfirmModal';
import AmazeSyncResultPanel from '../components/AmazeSyncResultPanel';
import { canSyncAmazeChannel } from '../api/orderIntegration';
import { useOrderIntegration } from '../hooks/useOrderIntegration';
import './OrderIntegrationPage.css';

function formatLastSync(date) {
  if (!date) return '—';
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
  }).format(date);
}

function OrderIntegrationPage() {
  const session = useOutletContext();
  const [confirmChannel, setConfirmChannel] = useState(null);
  const { updatedFrom, setUpdatedFrom, updatedTo, setUpdatedTo, busy, error, notice, noticeTone,
    channels, channelsError, channelsLoading, results, syncingChannelId, syncProgress, syncResult,
    invalidDate, invalidRange, runSync, stopSync, clearSyncResult, clearDates, reloadChannels } = useOrderIntegration(session?.token, session?.user_id);

  function handleConfirmSync(channel) {
    setConfirmChannel(null);
    runSync(channel);
  }

  return (
    <div className="order-integration-page page-container">
      <PageHeader title="Order Integration" description="ซิงก์รายการ Order จากช่องทางขายที่เชื่อมต่อไว้เข้าสู่ระบบ Fulfillment" icon="integration" />

      <section className="integration-filter-card" aria-label="Order update date and time range">
        <div className="integration-filter-title">
          <span>Update date & time range</span>
          <small>ใช้ช่วงวันและเวลานี้กับการซิงก์ข้อมูลทุกช่องทาง · เวลาอ้างอิงตามเครื่องของคุณ</small>
        </div>
        <div className="integration-date-fields">
          <DayFirstDateTimeInput label="UPDATED FROM" value={updatedFrom} onChange={setUpdatedFrom} disabled={busy} />
          <span className="integration-date-divider">—</span>
          <DayFirstDateTimeInput label="UPDATED TO" value={updatedTo} onChange={setUpdatedTo} disabled={busy} />
          <button className="integration-button integration-button-quiet" type="button" disabled={busy} onClick={clearDates}>Clear</button>
        </div>
        {invalidRange && <p className="integration-error" role="alert">{invalidDate ? 'กรุณาระบุวันที่และเวลาในรูปแบบ dd/mm/yyyy HH:mm' : 'Updated To ต้องไม่ก่อน Updated From'}</p>}
      </section>

      <section className="integration-channels" aria-label="Connected sales channels">
        <div className="integration-section-heading">
          <div><h2>Sales channels</h2><p>กด Sync orders เพื่อดึงและบันทึก Order จากช่องทางขายเข้าฐานข้อมูลจริง</p></div>
          <button className="integration-button integration-button-primary" type="button" disabled title="เปิดใช้ได้เมื่อ Backend ของทุกช่องทางพร้อม">
            Sync all
          </button>
        </div>
        <div className="integration-table-wrap">
          <table className="integration-table">
            <thead><tr><th>SALES CHANNEL</th><th>LAST SYNC</th><th>ORDERS SYNCED</th><th>ACTION</th></tr></thead>
            <tbody>
              {channelsLoading ? <tr><td colSpan="4" role="status">กำลังโหลดช่องทางขาย…</td></tr>
                : channelsError ? <tr><td colSpan="4"><span role="alert">{channelsError}</span> <button className="integration-button integration-button-quiet" type="button" onClick={reloadChannels}>Retry</button></td></tr>
                : channels.length === 0 ? <tr><td colSpan="4">ไม่พบช่องทางขายที่เปิดใช้งานและผูกกับ Integration</td></tr>
                : channels.map(channel => {
                  const result = results[channel.integrationChannelId];
                  const canSync = canSyncAmazeChannel(channel);
                  const isSyncingThis = syncingChannelId === channel.integrationChannelId;
                  return <tr key={channel.integrationChannelId}>
                    <td><div className="integration-channel"><span className={`integration-logo ${canSync ? 'amaze' : 'mirakl'}`} aria-hidden="true">{channel.integrationName?.slice(0, 2).toUpperCase()}</span><span><strong>{channel.integrationName}</strong><small>{channel.sourceChannelName}</small></span></div></td>
                    <td>{formatLastSync(result?.syncedAt)}</td>
                    <td className="integration-number">
                      {result?.count ?? '—'}
                      {result && <small className="integration-sync-meta">สร้างใหม่ {result.createdCount} · อัปเดต {result.updatedCount}</small>}
                    </td>
                    <td>
                      <button
                        className={`integration-button ${canSync ? 'integration-button-primary' : 'integration-button-disabled'}`}
                        type="button"
                        disabled={!canSync || busy || invalidRange}
                        onClick={() => setConfirmChannel(channel)}
                        title={canSync ? undefined : 'Backend ยังไม่รองรับการซิงก์ Orders ของช่องทางนี้'}
                      >
                        {isSyncingThis ? `Syncing p.${syncProgress?.currentPage ?? 1}…` : canSync ? 'Sync orders' : 'Coming soon'}
                      </button>
                    </td>
                  </tr>;
                })}
            </tbody>
          </table>
        </div>
      </section>
      <p className="integration-footnote">ช่องทางขายอ่านจาก Database · Last Sync และ Orders Synced แสดงผลเฉพาะรอบล่าสุดในหน้าจอนี้ เมื่อรีเฟรชหน้าจะเริ่มใหม่ (Order ที่ซิงก์แล้วอยู่ในฐานข้อมูลและดูได้ที่หน้า Orders)</p>
      {notice && <div className={`integration-message ${noticeTone}`} role="status">{notice}</div>}
      {error && <div className="integration-message error" role="alert">{error}</div>}

      <AmazeSyncResultPanel syncResult={syncResult} syncProgress={syncProgress} onStop={stopSync} onClear={clearSyncResult} />

      <AmazeSyncConfirmModal
        channel={confirmChannel}
        updatedFrom={updatedFrom}
        updatedTo={updatedTo}
        busy={busy}
        onConfirm={handleConfirmSync}
        onCancel={() => setConfirmChannel(null)}
      />
    </div>
  );
}

export default OrderIntegrationPage;
