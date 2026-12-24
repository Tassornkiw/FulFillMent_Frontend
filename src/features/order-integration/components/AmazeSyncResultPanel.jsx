import { Link } from 'react-router-dom';
import { getStatusLabel } from '../../../utils/orderPresentation';

const syncActionLabels = {
  Created: 'สร้าง Order ใหม่',
  CreatedCancelled: 'บันทึก Order ยกเลิก',
  PromotedToPending: 'ย้ายเข้า Pending',
  Cancelled: 'ยกเลิก Order',
  SyncedExisting: 'อัปเดต Order เดิม',
  SkippedReview: 'ข้าม (รอตรวจสอบ)',
  CancellationReview: 'คงสถานะคลัง (ตรวจยกเลิก)',
  SkippedInvalid: 'ข้าม (ข้อมูลไม่ครบ)',
  Failed: 'บันทึกล้มเหลว',
};

function formatStatusTransition(previousStatus, currentStatus) {
  const prev = getStatusLabel(previousStatus);
  const curr = getStatusLabel(currentStatus);
  if (prev && curr && prev !== curr) return `${prev} → ${curr}`;
  return curr || prev || '—';
}

function getSyncSubtitle(syncResult, syncProgress) {
  const { status, stoppedAtPage, failedPage, result } = syncResult;
  const hasMoreRemaining = result.totalItems != null && result.fetchedCount < result.totalItems;

  if (status === 'running') {
    const pageLabel = syncProgress?.estimatedTotalPages
      ? `หน้าที่ ${syncProgress.currentPage} / ${syncProgress.estimatedTotalPages}`
      : `หน้าที่ ${syncProgress?.currentPage ?? result.pagesFetched + 1}`;
    return syncProgress?.stopping
      ? `กำลังหยุดหลังจบ${pageLabel} ข้อมูลที่ดึงมาแล้วถูกบันทึกลงฐานข้อมูลแล้ว`
      : `กำลังซิงก์${pageLabel} ข้อมูลที่ดึงมาแล้วถูกบันทึกลงฐานข้อมูลแล้ว`;
  }
  if (status === 'stopped') {
    return `หยุดการซิงก์หลังจบหน้าที่ ${stoppedAtPage} ข้อมูลจาก ${result.pagesFetched} หน้าที่ดึงมาถูกบันทึกลงฐานข้อมูลแล้ว สามารถกดซิงก์ซ้ำได้`;
  }
  if (status === 'error') {
    return `การซิงก์หยุดชะงักที่หน้าที่ ${failedPage} ข้อมูลจาก ${result.pagesFetched} หน้าก่อนหน้าถูกบันทึกลงฐานข้อมูลแล้ว`;
  }
  if (result.failedCount > 0) {
    return `ซิงก์เสร็จสิ้น แต่มี ${result.failedCount} รายการที่บันทึกล้มเหลว กรุณาตรวจสอบรายละเอียดด้านล่าง`;
  }
  if (result.reviewCount > 0 || hasMoreRemaining) {
    return 'ซิงก์เสร็จสิ้น มีรายการที่ต้องตรวจสอบหรือยังดึงไม่ครบ กรุณาตรวจสอบรายละเอียดด้านล่าง';
  }
  if (result.fetchedCount === 0) {
    return 'ไม่พบรายการ Order ที่ต้องบันทึกในรอบนี้';
  }
  return 'บันทึกข้อมูลลงฐานข้อมูล Fulfillment เรียบร้อยแล้ว';
}

export default function AmazeSyncResultPanel({ syncResult, syncProgress, onStop, onClear }) {
  if (!syncResult) return null;
  const { channel, result, status, hasDateFilter } = syncResult;
  const isRunning = status === 'running';
  const subtitle = getSyncSubtitle(syncResult, syncProgress);

  const stats = [
    { label: 'ดึงมา', value: result.totalItems != null ? `${result.fetchedCount} / ${result.totalItems}` : String(result.fetchedCount), note: `${result.pagesFetched} หน้า` },
    { label: 'สร้างใหม่', value: String(result.createdCount), tone: result.createdCount > 0 ? 'success' : undefined },
    {
      label: 'อัปเดต',
      value: String(result.updatedCount),
      note: [
        result.promotedCount > 0 ? `ย้ายเข้า Pending ${result.promotedCount}` : '',
        result.cancelledCount > 0 ? `ยกเลิก ${result.cancelledCount}` : '',
      ].filter(Boolean).join(' · ') || undefined,
    },
    { label: 'ข้าม', value: String(result.skippedCount) },
    { label: 'ต้องตรวจสอบ', value: String(result.reviewCount), tone: result.reviewCount > 0 ? 'warning' : undefined },
    { label: 'ล้มเหลว', value: String(result.failedCount), tone: result.failedCount > 0 ? 'error' : undefined },
  ];

  return (
    <section className="amaze-sync-panel" aria-labelledby="amaze-sync-result-title">
      <div className="amaze-sync-header">
        <div>
          <h2 id="amaze-sync-result-title">ผลการซิงก์ Orders ({channel.integrationName} / {channel.sourceChannelName})</h2>
          <p>{subtitle}</p>
        </div>
        <div className="amaze-sync-header-actions">
          {isRunning && onStop && (
            <button
              className="integration-button integration-button-danger"
              type="button"
              disabled={syncProgress?.stopping}
              onClick={onStop}
            >
              {syncProgress?.stopping ? 'กำลังหยุด…' : 'หยุดซิงก์'}
            </button>
          )}
          <Link className="integration-button integration-button-primary integration-link-button" to="/orders">ไปที่หน้า Orders</Link>
          <button className="integration-button integration-button-quiet" type="button" disabled={isRunning} onClick={onClear}>ล้างผลลัพธ์</button>
        </div>
      </div>

      <div className="amaze-sync-stats">
        {stats.map(stat => (
          <div key={stat.label} className={`amaze-sync-stat ${stat.tone ? `tone-${stat.tone}` : ''}`}>
            <span>{stat.label}</span>
            <strong>{stat.value}</strong>
            {stat.note && <small>{stat.note}</small>}
          </div>
        ))}
      </div>

      {result.issues?.length > 0 && (
        <ul className="amaze-sync-notes">
          {result.issues.map((item, index) => <li key={index}>{item.message}</li>)}
        </ul>
      )}

      {result.orders.length === 0 ? (
        <p className="amaze-sync-empty">
          {hasDateFilter ? 'ไม่พบรายการ Order จาก Amaze ในช่วงเวลาที่เลือก' : 'ไม่พบรายการ Order จาก Amaze'}
        </p>
      ) : (
        <div className="integration-table-wrap">
          <table className="integration-table amaze-sync-table">
            <thead>
              <tr>
                <th>ORDER</th>
                <th>สถานะ AMAZE</th>
                <th>สถานะคลัง</th>
                <th>ผลการซิงก์</th>
                <th>พัสดุ / หมายเหตุ</th>
              </tr>
            </thead>
            <tbody>
              {result.orders.map(order => {
                const distinctIssues = (order.issues || []).filter(item => !order.error || item.message !== order.error);
                const rowKey = `${order.syncPage ?? 0}-${order.index}-${order.externalOrderId || order.orderNo || 'row'}`;
                return (
                  <tr key={rowKey}>
                    <td>
                      <strong>{order.externalOrderNo || order.displayOrderNo || order.externalOrderId || `รายการ ${order.index + 1}`}</strong>
                    </td>
                    <td>{order.sourceStatus || '—'}</td>
                    <td>{formatStatusTransition(order.previousStatus, order.currentStatus)}</td>
                    <td>
                      <span>{syncActionLabels[order.action] || order.action}</span>
                      {order.requiresReview && <small className="amaze-sync-review">ต้องตรวจสอบข้อมูล</small>}
                    </td>
                    <td>
                      {order.externalPackageNo && <div>Package: {order.externalPackageNo}</div>}
                      {order.trackingNo && <div>Tracking: {order.trackingNo}</div>}
                      {order.error && <div className="amaze-sync-row-error">{order.error}</div>}
                      {distinctIssues.length > 0 && (
                        <ul>
                          {distinctIssues.map((item, index) => <li key={index}>{item.message}</li>)}
                        </ul>
                      )}
                      {!order.externalPackageNo && !order.trackingNo && !order.error && distinctIssues.length === 0 && '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
