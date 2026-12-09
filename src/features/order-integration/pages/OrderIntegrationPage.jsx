import { useOutletContext } from 'react-router-dom';
import PageHeader from '../../../components/PageHeader';
import DayFirstDateTimeInput from '../../../components/DayFirstDateTimeInput';
import AmazeOrderPreviewPanel from '../components/AmazeOrderPreviewPanel';
import { useOrderIntegration } from '../hooks/useOrderIntegration';
import './OrderIntegrationPage.css';

function formatLastFetch(date) {
  if (!date) return '—';
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
  }).format(date);
}

function OrderIntegrationPage() {
  const session = useOutletContext();
  const { updatedFrom, setUpdatedFrom, updatedTo, setUpdatedTo, busy, error, notice,
    channels, channelsError, channelsLoading, results, fetchingChannelId, latestResponse,
    invalidDate, invalidRange, runFetch, clearDates, reloadChannels } = useOrderIntegration(session?.token);

  return (
    <div className="order-integration-page page-container">
      <PageHeader title="Order Integration" description="ดึงรายการ Order จากช่องทางขายที่เชื่อมต่อไว้" icon="integration" />

      <section className="integration-filter-card" aria-label="Order update date and time range">
        <div className="integration-filter-title">
          <span>Update date & time range</span>
          <small>ใช้ช่วงวันและเวลานี้กับการดึงข้อมูลทุกช่องทาง · เวลาอ้างอิงตามเครื่องของคุณ</small>
        </div>
        <div className="integration-date-fields">
          <DayFirstDateTimeInput label="UPDATED FROM" value={updatedFrom} onChange={setUpdatedFrom} />
          <span className="integration-date-divider">—</span>
          <DayFirstDateTimeInput label="UPDATED TO" value={updatedTo} onChange={setUpdatedTo} />
          <button className="integration-button integration-button-quiet" type="button" onClick={clearDates}>Clear</button>
        </div>
        {invalidRange && <p className="integration-error" role="alert">{invalidDate ? 'กรุณาระบุวันที่และเวลาในรูปแบบ dd/mm/yyyy HH:mm' : 'Updated To ต้องไม่ก่อน Updated From'}</p>}
      </section>

      <section className="integration-channels" aria-label="Connected sales channels">
        <div className="integration-section-heading">
          <div><h2>Sales channels</h2><p>Orders Fetched คือจำนวนที่ API ส่งกลับในรอบล่าสุด ไม่ใช่จำนวนที่บันทึกลงฐานข้อมูล</p></div>
          <button className="integration-button integration-button-primary" type="button" disabled title="เปิดใช้ได้เมื่อ Backend ของทุกช่องทางพร้อม">
            Fetch all
          </button>
        </div>
        <div className="integration-table-wrap">
          <table className="integration-table">
            <thead><tr><th>SALES CHANNEL</th><th>LAST FETCH</th><th>ORDERS FETCHED</th><th>ACTION</th></tr></thead>
            <tbody>
              {channelsLoading ? <tr><td colSpan="4" role="status">กำลังโหลดช่องทางขาย…</td></tr>
                : channelsError ? <tr><td colSpan="4"><span role="alert">{channelsError}</span> <button className="integration-button integration-button-quiet" type="button" onClick={reloadChannels}>Retry</button></td></tr>
                : channels.length === 0 ? <tr><td colSpan="4">ไม่พบช่องทางขายที่เปิดใช้งานและผูกกับ Integration</td></tr>
                : channels.map(channel => {
                  const result = results[channel.integrationChannelId];
                  return <tr key={channel.integrationChannelId}>
                    <td><div className="integration-channel"><span className={`integration-logo ${channel.canFetchOrders ? 'amaze' : 'mirakl'}`} aria-hidden="true">{channel.integrationName?.slice(0, 2).toUpperCase()}</span><span><strong>{channel.integrationName}</strong><small>{channel.sourceChannelName}</small></span></div></td>
                    <td>{formatLastFetch(result?.fetchedAt)}</td>
                    <td className="integration-number">{result?.count ?? '—'}</td>
                    <td><button className={`integration-button ${channel.canFetchOrders ? 'integration-button-primary' : 'integration-button-disabled'}`} type="button" disabled={!channel.canFetchOrders || busy || invalidRange} onClick={() => runFetch(channel)} title={channel.canFetchOrders ? undefined : 'Backend ยังไม่รองรับการดึง Orders ของช่องทางนี้'}>{fetchingChannelId === channel.integrationChannelId ? 'Fetching…' : channel.canFetchOrders ? 'Fetch orders' : 'Coming soon'}</button></td>
                  </tr>;
                })}
            </tbody>
          </table>
        </div>
      </section>
      <p className="integration-footnote">ช่องทางขายอ่านจาก Database · Last Fetch และ Orders Fetched แสดงผลเฉพาะการดึงในหน้าจอนี้ เมื่อรีเฟรชหน้าจะเริ่มใหม่</p>
      {notice && <div className="integration-message success" role="status">{notice}</div>}
      {error && <div className="integration-message error" role="alert">{error}</div>}

      <AmazeOrderPreviewPanel channels={channels} latestResponse={latestResponse} />

    </div>
  );
}

export default OrderIntegrationPage;
