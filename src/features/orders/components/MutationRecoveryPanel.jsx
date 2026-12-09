import './MutationRecoveryPanel.css';

export default function MutationRecoveryPanel({ recovery, refresh, onRecovered }) {
  if (!recovery.blocked) return null;
  return <section className="mutation-recovery" aria-labelledby="mutation-recovery-title">
    <h2 id="mutation-recovery-title">ตรวจสอบผลรายการก่อนทำงานต่อ</h2>
    <p>การเชื่อมต่อขาดช่วงหรือคำตอบไม่สมบูรณ์ ระบบกำลังตรวจผลเดิมและพักการเปลี่ยนสถานะไว้</p>
    {recovery.records.map(item => {
      const result = recovery.results[item.id];
      const pickListNo = result?.result?.pickListNo || result?.result?.details?.pickListNo;
      const labels = { Running: 'กำลังประมวลผล', Succeeded: 'ทำรายการสำเร็จแล้ว', Rejected: 'คำขอถูกปฏิเสธ', Unknown: 'ยังยืนยันผลไม่ได้' };
      return <div key={item.id} role="status">
        <strong>{labels[result?.state] || 'กำลังตรวจสอบผล'}</strong>
        <p>หมายเลขงาน: {item.id} · Orders: {item.orderIds.join(', ')}</p>
        {pickListNo && <p>Pick List: {pickListNo} · ไปที่ Picking เพื่อ Reprint เอกสารฉบับปัจจุบัน</p>}
        {result?.state === 'Succeeded' && item.path.endsWith('/shipping-labels') && <p>ไปที่ Shipping เพื่อ Reprint Shipping Label</p>}
        {result?.result?.message && <p>{result.result.message}</p>}
      </div>;
    })}
    {!recovery.resolved && <p>หากยังยืนยันผลไม่ได้ กรุณาติดต่อผู้ดูแลระบบพร้อมหมายเลขงาน การตรวจสอบจะไม่ส่งคำสั่งเดิมซ้ำ</p>}
    {recovery.error && <p role="alert">{recovery.error}</p>}
    <button type="button" onClick={recovery.checkAgain} disabled={recovery.busy}>ตรวจสอบผลอีกครั้ง</button>
    {recovery.resolved && <button type="button" disabled={recovery.busy}
      onClick={() => recovery.acknowledge(refresh, onRecovered)}>
      {recovery.busy ? 'กำลังโหลดข้อมูลล่าสุด…' : 'โหลดข้อมูลล่าสุดและทำงานต่อ'}
    </button>}
  </section>;
}
