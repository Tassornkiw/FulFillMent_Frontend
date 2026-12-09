import { useEffect, useMemo, useRef, useState } from 'react';
import { previewAmazeOrders } from '../api/orderIntegration';
import { getStatusLabel } from '../../../utils/orderPresentation';

const actionLabels = {
  ReviewRequired: 'รอตรวจสอบ', WouldHold: 'รับไว้รอยืนยัน', WouldCreatePending: 'รับเข้า Pending',
  WouldPromoteToPending: 'ย้าย Order เดิมเข้า Pending', PreserveWarehouseStatus: 'คงสถานะคลังเดิม',
  HistoricalOrder: 'ข้อมูลย้อนหลัง ไม่เข้าคิวหยิบใหม่', HistoricalCancellation: 'รายการยกเลิกย้อนหลัง',
  WouldCancel: 'ยกเลิก Order เดิม', AlreadyCancelled: 'ยกเลิกอยู่แล้ว', CancellationReview: 'ตรวจงานคลังก่อนยกเลิก',
  HandoverReview: 'ตรวจการส่งมอบก่อนปิดงาน', ProcessedOrderReview: 'ตรวจความหมาย Processed ก่อนรับเข้า',
};
const MAX_JSON_BYTES = 8 * 1024 * 1024;

export default function AmazeOrderPreviewPanel({ channels, latestResponse }) {
  const eligible = useMemo(() => channels.filter(channel => channel.integrationCode === 'AMAZE' && channel.sourceChannelCode === 'AXTRA_MALL'), [channels]);
  const [selectedChannelId, setChannelId] = useState('');
  const channelId = eligible.some(channel => String(channel.integrationChannelId) === selectedChannelId)
    ? selectedChannelId : eligible.length ? String(eligible[0].integrationChannelId) : '';
  const [text, setText] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const requestRef = useRef(null);
  const fileReadRef = useRef(0);
  useEffect(() => () => { requestRef.current?.abort(); fileReadRef.current++; }, []);

  function changeInput(value) { setText(value); setResult(null); setError(''); }
  async function readFile(event) {
    const file = event.target.files?.[0];
    const version = ++fileReadRef.current;
    if (!file) return;
    setText(''); setResult(null); setError('');
    if (file.size > MAX_JSON_BYTES) { setText(''); setError('ไฟล์ JSON ต้องไม่เกิน 8 MiB'); return; }
    try {
      const contents = await file.text();
      if (version === fileReadRef.current) changeInput(contents);
    } catch { if (version === fileReadRef.current) setError('อ่านไฟล์ไม่สำเร็จ กรุณาลองใหม่'); }
  }
  async function runPreview(event) {
    event.preventDefault();
    if (busy || !channelId) return;
    setError(''); setResult(null);
    let response;
    try {
      if (new Blob([text]).size > MAX_JSON_BYTES) throw new Error('JSON ต้องไม่เกิน 8 MiB');
      response = JSON.parse(text);
    } catch (parseError) { setError(parseError.message === 'JSON ต้องไม่เกิน 8 MiB' ? parseError.message : 'JSON ไม่ถูกต้อง กรุณาวาง response ทั้งก้อนจาก Amaze'); return; }
    const controller = new AbortController(); requestRef.current = controller;
    setBusy(true);
    try {
      const preview = await previewAmazeOrders(Number(channelId), response, controller.signal);
      if (!controller.signal.aborted) setResult(preview);
    } catch (previewError) { if (!controller.signal.aborted) setError(previewError.message); }
    finally { if (!controller.signal.aborted) setBusy(false); }
  }
  return <section className="amaze-preview-panel" aria-labelledby="amaze-preview-title">
    <h2 id="amaze-preview-title">Preview ข้อมูล Amaze</h2>
    <p>ตรวจสถานะและข้อมูลจาก JSON พร้อมเทียบกับ Order เดิมได้โดยไม่ต้องใช้บัญชีร้าน ผลที่แสดงยังไม่บันทึกเป็น Order จริง</p>
    <form onSubmit={runPreview}>
      <div className="amaze-preview-inputs">
        <label>ช่องทางสำหรับ Preview<select value={channelId} disabled={busy || eligible.length === 0} onChange={event => { setChannelId(event.target.value); setResult(null); setError(''); }}>
          {eligible.length === 0 && <option value="">ยังไม่มีช่องทาง Amaze ที่เปิดใช้งาน</option>}
          {eligible.map(channel => <option value={channel.integrationChannelId} key={channel.integrationChannelId}>{channel.integrationName} / {channel.sourceChannelName}</option>)}
        </select></label>
        <label>เลือกไฟล์ JSON หรือ TXT<input type="file" accept=".json,.txt,application/json,text/plain" disabled={busy} onChange={readFile} /></label>
        {latestResponse?.channel?.integrationCode === 'AMAZE' && <button className="integration-button integration-button-quiet" type="button" disabled={busy} onClick={() => {
          fileReadRef.current++; setChannelId(String(latestResponse.channel.integrationChannelId)); changeInput(JSON.stringify(latestResponse.response, null, 2));
        }}>ใช้ response ที่ดึงล่าสุด</button>}
      </div>
      <label className="amaze-preview-json">JSON response จาก Amaze<textarea rows="10" value={text} disabled={busy} spellCheck="false" onChange={event => { fileReadRef.current++; changeInput(event.target.value); }} placeholder={'{ "succeeded": true, "data": [...] }'} /></label>
      <div className="amaze-preview-actions"><small>สูงสุด 500 Order ต่อครั้ง · ไฟล์ไม่เกิน 8 MiB</small><button className="integration-button integration-button-primary" type="submit" disabled={busy || !channelId || !text.trim()}>{busy ? 'กำลัง Preview…' : 'Preview JSON'}</button></div>
    </form>
    {error && <p className="integration-message error" role="alert">{error}</p>}
    {result && <div className="amaze-preview-result">
      <p role="status">Preview {result.returnedCount} รายการ · ต้องตรวจสอบ {result.reviewCount} รายการ · บันทึก Order จริง {result.businessRowsWritten} รายการ</p>
      {result.issues?.length > 0 && <ul className="amaze-preview-notes">{result.issues.map((issue, index) => <li key={index}>{issue.message}</li>)}</ul>}
      <div className="integration-table-wrap"><table className="integration-table amaze-preview-table">
        <thead><tr><th>ORDER</th><th>สถานะ AMAZE</th><th>MAPPING</th><th>สถานะคลังเดิม</th><th>ผลที่เสนอ</th><th>รายละเอียด / ตรวจสอบ</th></tr></thead>
        <tbody>{result.orders.map(order => <tr key={order.index}>
          <td><strong>{order.displayOrderNo || order.sourceOrderNo || order.externalOrderId || `รายการ ${order.index + 1}`}</strong><small>{order.sourceOrderNo}</small></td>
          <td>{order.sourceStatus || 'ไม่พบสถานะ'}</td><td>{getStatusLabel(order.mappedStatus) || 'ไม่มี mapping'}</td>
          <td>{getStatusLabel(order.existingStatus) || 'ยังไม่มี Order'}</td>
          <td>{actionLabels[order.proposedAction] || 'รอตรวจสอบ'}{order.proposedStatus && <small>สถานะที่เสนอ: {getStatusLabel(order.proposedStatus)}</small>}{order.requiresReview && <small className="amaze-preview-review">ต้องตรวจสอบข้อมูลก่อน</small>}</td>
          <td><details><summary>สินค้า {order.actualItemCount} รายการ / {order.packages.length} package · ข้อสังเกต {order.issues.length}</summary>
            {order.packages.map((pack, index) => <div key={index} className="amaze-preview-package"><strong>{pack.packageNumber || `Package ${index + 1}`}</strong><p>Tracking: {pack.trackingNumbers.join(', ') || '-'}</p>
              <ul>{pack.items.map((item, itemIndex) => <li key={itemIndex}>{item.productName || '-'} × {item.quantity ?? '-'} · SKU: {item.sku || item.sellerSku || 'ว่าง'}</li>)}</ul>
            </div>)}
            {order.requests.map((request, index) => <p key={index}>คำขอ {request.type || '-'}: {request.status || '-'} {request.reason || ''}</p>)}
            <ul>{order.issues.map((issue, index) => <li key={index}>{issue.message}</li>)}</ul>
          </details></td>
        </tr>)}</tbody>
      </table></div>
    </div>}
  </section>;
}
