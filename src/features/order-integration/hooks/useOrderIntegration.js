import { useEffect, useState } from 'react';
import { isValidLocalDateTime } from '../../../utils/localDateTime';
import { fetchIntegrationOrders, getOrderIntegrationChannels } from '../api/orderIntegration';

function getFetchedCount(response) {
  const data = response?.data;
  if (Array.isArray(data)) return data.length;
  for (const value of [data?.orders, data?.items, data?.results, data?.data]) {
    if (Array.isArray(value)) return value.length;
  }
  return null;
}

export function useOrderIntegration(token) {
  const [updatedFrom, setUpdatedFrom] = useState('');
  const [updatedTo, setUpdatedTo] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [channelLoad, setChannelLoad] = useState({ channels: [], loading: true, error: '', token: undefined, revision: 0 });
  const [reloadKey, setReloadKey] = useState(0);
  const [results, setResults] = useState({});
  const [fetchingChannelId, setFetchingChannelId] = useState(null);
  const [latestResponse, setLatestResponse] = useState(null);
  const { channels, error: channelsError } = channelLoad;
  const channelsLoading = channelLoad.loading || channelLoad.token !== token || channelLoad.revision !== reloadKey;

  useEffect(() => {
    const controller = new AbortController();
    const request = { token, revision: reloadKey };
    getOrderIntegrationChannels(controller.signal)
      .then(data => {
        if (!controller.signal.aborted) setChannelLoad({ ...request, channels: data, loading: false, error: '' });
      })
      .catch(loadError => {
        if (!controller.signal.aborted) setChannelLoad(previous => ({ ...request, channels: previous.channels, loading: false, error: loadError.message }));
      });
    return () => controller.abort();
  }, [reloadKey, token]);

  const invalidDate = !isValidLocalDateTime(updatedFrom) || !isValidLocalDateTime(updatedTo);
  const invalidRange = invalidDate || Boolean(updatedFrom && updatedTo && updatedFrom > updatedTo);

  async function runFetch(channel) {
    if (busy || invalidRange || !channel.canFetchOrders) return;
    setBusy(true);
    setFetchingChannelId(channel.integrationChannelId);
    setError('');
    setNotice('');
    try {
      const response = await fetchIntegrationOrders(channel, { updatedFrom, updatedTo });
      setLatestResponse({ channel, response });
      const count = getFetchedCount(response);
      setResults(previous => ({ ...previous, [channel.integrationChannelId]: { fetchedAt: new Date(), count } }));
      setNotice(count === null
        ? `ดึงข้อมูลจาก ${channel.integrationName} สำเร็จ แต่ไม่พบรายการ Orders ในรูปแบบที่นับจำนวนได้`
        : `ดึงข้อมูลจาก ${channel.integrationName} / ${channel.sourceChannelName} สำเร็จ ${count} รายการ (รอบล่าสุด)`);
    } catch (fetchError) {
      setError(fetchError.message);
    } finally {
      setBusy(false);
      setFetchingChannelId(null);
    }
  }

  return { updatedFrom, setUpdatedFrom, updatedTo, setUpdatedTo, busy, error, notice,
    channels, channelsError, channelsLoading, results, fetchingChannelId, latestResponse,
    invalidDate, invalidRange, runFetch, clearDates: () => { setUpdatedFrom(''); setUpdatedTo(''); },
    reloadChannels: () => setReloadKey(previous => previous + 1) };
}
