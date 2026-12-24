import { useEffect, useRef, useState } from 'react';
import { isValidLocalDateTime } from '../../../utils/localDateTime';
import { canSyncAmazeChannel, getOrderIntegrationChannels, syncAmazeOrders } from '../api/orderIntegration';

export const SYNC_PAGE_SIZE = 50;
const MAX_SYNC_PAGES = 100;

function createEmptyAggregate(channelId) {
  return {
    integrationChannelId: channelId,
    warehouseId: null,
    pagesFetched: 0,
    fetchedCount: 0,
    totalItems: null,
    createdCount: 0,
    updatedCount: 0,
    promotedCount: 0,
    cancelledCount: 0,
    skippedCount: 0,
    reviewCount: 0,
    failedCount: 0,
    orders: [],
    issues: [],
  };
}

function isUncertainSyncError(error) {
  return !error?.status
    || error.status >= 500
    || error.code === 'request_timeout'
    || error.code === 'invalid_response';
}

function formatSummaryParts(result) {
  const parts = [
    `ดึงมา ${result.fetchedCount}`,
    `สร้างใหม่ ${result.createdCount}`,
    `อัปเดต ${result.updatedCount}`,
    `ข้าม ${result.skippedCount}`,
  ];
  if (result.reviewCount > 0) parts.push(`ต้องตรวจสอบ ${result.reviewCount}`);
  if (result.failedCount > 0) parts.push(`ล้มเหลว ${result.failedCount}`);
  return parts.join(' · ');
}

export function useOrderIntegration(token, userId) {
  const [updatedFrom, setUpdatedFrom] = useState('');
  const [updatedTo, setUpdatedTo] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [noticeTone, setNoticeTone] = useState('success');
  const [channelLoad, setChannelLoad] = useState({ channels: [], loading: true, error: '', token: undefined, revision: 0 });
  const [reloadKey, setReloadKey] = useState(0);
  const [results, setResults] = useState({});
  const [syncingChannelId, setSyncingChannelId] = useState(null);
  const [syncProgress, setSyncProgress] = useState(null);
  const [syncResult, setSyncResult] = useState(null);
  const stopRequestedRef = useRef(false);
  const previousUserIdRef = useRef(userId);
  const { channels, error: channelsError } = channelLoad;
  const channelsLoading = channelLoad.loading || channelLoad.token !== token || channelLoad.revision !== reloadKey;

  useEffect(() => {
    if (previousUserIdRef.current !== undefined && userId !== undefined && previousUserIdRef.current !== userId) {
      setResults({});
      setSyncResult(null);
      setSyncProgress(null);
      setError('');
      setNotice('');
      setNoticeTone('success');
    }
    previousUserIdRef.current = userId;
  }, [userId]);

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

  function stopSync() {
    stopRequestedRef.current = true;
    setSyncProgress(previous => (previous ? { ...previous, stopping: true } : previous));
  }

  async function runSync(channel) {
    if (busy || invalidRange || !canSyncAmazeChannel(channel)) return;
    stopRequestedRef.current = false;
    setBusy(true);
    setSyncingChannelId(channel.integrationChannelId);
    setError('');
    setNotice('');
    setNoticeTone('success');

    const hasDateFilter = Boolean(updatedFrom || updatedTo);
    const aggregated = createEmptyAggregate(channel.integrationChannelId);
    const seenExternalIds = new Set();
    let currentPage = 1;

    setSyncProgress({ currentPage: 1, estimatedTotalPages: null, stopping: false });
    setSyncResult({ channel, syncedAt: new Date(), status: 'running', hasDateFilter, result: { ...aggregated } });

    try {
      while (currentPage <= MAX_SYNC_PAGES) {
        const estimatedTotalPages = aggregated.totalItems != null
          ? Math.max(1, Math.ceil(aggregated.totalItems / SYNC_PAGE_SIZE))
          : null;
        setSyncProgress({ currentPage, estimatedTotalPages, stopping: stopRequestedRef.current });

        const pageResult = await syncAmazeOrders(channel, {
          updatedFrom,
          updatedTo,
          page: currentPage,
          pageSize: SYNC_PAGE_SIZE,
          fetchAllPages: false,
        });

        aggregated.integrationChannelId = pageResult.integrationChannelId ?? aggregated.integrationChannelId;
        aggregated.warehouseId = pageResult.warehouseId ?? aggregated.warehouseId;
        aggregated.pagesFetched += Math.max(1, pageResult.pagesFetched);
        if (aggregated.totalItems == null && pageResult.totalItems != null) {
          aggregated.totalItems = pageResult.totalItems;
        }
        aggregated.createdCount += pageResult.createdCount;
        aggregated.updatedCount += pageResult.updatedCount;
        aggregated.promotedCount += pageResult.promotedCount;
        aggregated.cancelledCount += pageResult.cancelledCount;
        aggregated.skippedCount += pageResult.skippedCount;
        aggregated.reviewCount += pageResult.reviewCount;
        aggregated.failedCount += pageResult.failedCount;

        let addedNewOnPage = 0;
        for (const order of pageResult.orders) {
          const key = order.externalOrderId?.trim().toLowerCase();
          if (!key || !seenExternalIds.has(key)) {
            if (key) seenExternalIds.add(key);
            aggregated.orders.push({ ...order, syncPage: currentPage });
            addedNewOnPage += 1;
          }
        }
        aggregated.fetchedCount = aggregated.orders.length;

        const nonPaginationIssues = (pageResult.issues || []).filter(item => item.code !== 'more_pages_remaining');
        for (const item of nonPaginationIssues) {
          if (!aggregated.issues.some(existing => existing.message === item.message)) {
            aggregated.issues.push(item);
          }
        }

        const syncedAt = new Date();
        const snapshot = {
          ...aggregated,
          orders: [...aggregated.orders],
          issues: [...aggregated.issues],
        };

        setResults(previous => ({
          ...previous,
          [channel.integrationChannelId]: {
            syncedAt,
            count: snapshot.fetchedCount,
            createdCount: snapshot.createdCount,
            updatedCount: snapshot.updatedCount,
          },
        }));

        const reachedEnd = pageResult.orders.length === 0
          || addedNewOnPage === 0
          || (snapshot.totalItems != null && snapshot.fetchedCount >= snapshot.totalItems);

        if (stopRequestedRef.current && !reachedEnd) {
          setSyncResult({ channel, syncedAt, status: 'stopped', stoppedAtPage: currentPage, hasDateFilter, result: snapshot });
          setNoticeTone('info');
          setNotice(`หยุดการซิงก์ข้อมูลจาก ${channel.integrationName} / ${channel.sourceChannelName} หลังจบหน้าที่ ${currentPage}: ${formatSummaryParts(snapshot)}`);
          return;
        }

        if (reachedEnd) {
          setSyncResult({ channel, syncedAt, status: 'completed', hasDateFilter, result: snapshot });
          const hasMoreRemaining = snapshot.totalItems != null && snapshot.fetchedCount < snapshot.totalItems;
          if (snapshot.failedCount > 0) {
            setNoticeTone('warning');
            setNotice(`ซิงก์ข้อมูลจาก ${channel.integrationName} / ${channel.sourceChannelName} เสร็จสิ้น แต่มีรายการบันทึกล้มเหลว: ${formatSummaryParts(snapshot)}`);
          } else if (snapshot.reviewCount > 0 || hasMoreRemaining) {
            setNoticeTone('warning');
            setNotice(`ซิงก์ข้อมูลจาก ${channel.integrationName} / ${channel.sourceChannelName} เสร็จสิ้น (มีรายการต้องตรวจสอบหรือยังดึงไม่ครบ): ${formatSummaryParts(snapshot)}`);
          } else {
            setNoticeTone('success');
            setNotice(`ซิงก์ข้อมูลจาก ${channel.integrationName} / ${channel.sourceChannelName} สำเร็จ: ${formatSummaryParts(snapshot)}`);
          }
          return;
        }

        setSyncResult({ channel, syncedAt, status: 'running', hasDateFilter, result: snapshot });
        currentPage += 1;
      }

      const finalSyncedAt = new Date();
      if (aggregated.totalItems != null && aggregated.fetchedCount < aggregated.totalItems) {
        aggregated.issues.push({
          code: 'more_pages_remaining',
          severity: 'warning',
          path: 'total_items',
          message: `ดึงข้อมูลมาได้ ${aggregated.fetchedCount} จากทั้งหมด ${aggregated.totalItems} รายการ (จำกัดสูงสุด ${MAX_SYNC_PAGES} หน้าต่อรอบ)`,
        });
      }
      const finalSnapshot = { ...aggregated, orders: [...aggregated.orders], issues: [...aggregated.issues] };
      setSyncResult({ channel, syncedAt: finalSyncedAt, status: 'completed', hasDateFilter, result: finalSnapshot });
      setNoticeTone('warning');
      setNotice(`ซิงก์ข้อมูลจาก ${channel.integrationName} / ${channel.sourceChannelName} เสร็จสิ้น (มีรายการต้องตรวจสอบหรือยังดึงไม่ครบ): ${formatSummaryParts(finalSnapshot)}`);
    } catch (syncError) {
      if (isUncertainSyncError(syncError)) {
        setError(`ผลลัพธ์การซิงก์หน้าที่ ${currentPage} ไม่แน่นอน (${syncError.message}) กรุณาตรวจสอบที่หน้า Orders ก่อนลองซิงก์ใหม่`);
      } else {
        setError(syncError.message);
      }
      if (aggregated.pagesFetched > 0) {
        setSyncResult({
          channel,
          syncedAt: new Date(),
          status: 'error',
          failedPage: currentPage,
          hasDateFilter,
          result: { ...aggregated, orders: [...aggregated.orders], issues: [...aggregated.issues] },
        });
      } else {
        setSyncResult(null);
      }
    } finally {
      setBusy(false);
      setSyncingChannelId(null);
      setSyncProgress(null);
    }
  }

  return { updatedFrom, setUpdatedFrom, updatedTo, setUpdatedTo, busy, error, notice, noticeTone,
    channels, channelsError, channelsLoading, results, syncingChannelId, syncProgress, syncResult,
    invalidDate, invalidRange, runSync, stopSync, clearSyncResult: () => setSyncResult(null),
    clearDates: () => { setUpdatedFrom(''); setUpdatedTo(''); },
    reloadChannels: () => setReloadKey(previous => previous + 1) };
}
