import { useEffect, useRef, useState } from 'react';
import { getOrders } from '../api/orders';
import { logger } from '../../../utils/logger';
import { ABSOLUTE_EXPIRED_CODE, SESSION_UPDATED_EVENT } from '../../../utils/session';

const initialTabs = [
  { id: 'all', label: 'All', count: 0 }, { id: 'awaitingConfirmation', label: 'Unconfirmed', count: 0 },
  { id: 'pending', label: 'Pending', count: 0 },
  { id: 'picking', label: 'Picking', count: 0 }, { id: 'shipping', label: 'Shipping', count: 0 },
  { id: 'completed', label: 'Completed', count: 0 }, { id: 'cancelled', label: 'Cancelled', count: 0 },
];

export function useOrders(filters, onPageResolved) {
  const [orders, setOrders] = useState([]);
  const [tabs, setTabs] = useState(initialTabs);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [pagination, setPagination] = useState({ page: 1, pageSize: 10, totalCount: 0, totalPages: 1 });
  const [pickLists, setPickLists] = useState([]);
  const [workflowPolicy, setWorkflowPolicy] = useState({ maxShippingLabelOrders: 50 });
  const refreshWaiters = useRef([]);
  const [refreshKey, setRefreshKey] = useState(0);
  const awaitingReauthentication = useRef(false);
  const correctedRequest = useRef(null);
  useEffect(() => {
    const onRenewed = () => {
      if (!awaitingReauthentication.current) return;
      awaitingReauthentication.current = false;
      setRefreshKey(value => value + 1);
    };
    window.addEventListener(SESSION_UPDATED_EVENT, onRenewed);
    return () => window.removeEventListener(SESSION_UPDATED_EVENT, onRenewed);
  }, []);

  useEffect(() => {
    const correction = correctedRequest.current;
    correctedRequest.current = null;
    if (correction?.refreshKey === refreshKey
      && Object.keys(correction.filters).length === Object.keys(filters).length
      && Object.keys(filters).every(key => correction.filters[key] === filters[key])) {
      // The backend already returned this corrected page's rows. Updating the
      // requested page should not fetch those same rows a second time.
      return undefined;
    }
    const controller = new AbortController();
    async function load() {
      setLoading(true); setError(null);
      try {
        const data = await getOrders(filters, controller.signal);
        if (controller.signal.aborted) return;
        setOrders(data.orders || []);
        setPickLists(data.pickLists || []);
        setWorkflowPolicy(data.workflowPolicy || { maxShippingLabelOrders: 50 });
        if (data.tabs) setTabs(initialTabs.map(tab => ({ ...tab, count: data.tabs[tab.id] ?? 0 })));
        if (data.pagination) {
          setPagination(data.pagination);
          if (Number.isInteger(data.pagination.page) && data.pagination.page > 0 && onPageResolved) {
            if (data.pagination.page !== filters.page) {
              correctedRequest.current = { filters: { ...filters, page: data.pagination.page }, refreshKey };
            }
            onPageResolved(data.pagination.page);
          }
        }
        logger.info('orders.load_succeeded', { orderCount: data.orders?.length || 0 });
        refreshWaiters.current.splice(0).forEach(resolve => resolve(true));
      } catch (requestError) {
        if (!controller.signal.aborted && requestError.name !== 'AbortError') {
          if (requestError.code === ABSOLUTE_EXPIRED_CODE) awaitingReauthentication.current = true;
          logger.error('orders.load_failed', requestError);
          setError(requestError.message || 'เกิดข้อผิดพลาดในการโหลดข้อมูล');
          refreshWaiters.current.splice(0).forEach(resolve => resolve(false));
        }
      } finally { if (!controller.signal.aborted) setLoading(false); }
    }
    load();
    return () => controller.abort();
  }, [filters, refreshKey, onPageResolved]);

  useEffect(() => () => { refreshWaiters.current.splice(0).forEach(resolve => resolve(false)); }, []);
  return { orders, tabs, pagination, pickLists, workflowPolicy, loading, error,
    refresh: () => new Promise(resolve => {
      refreshWaiters.current.push(resolve);
      setRefreshKey(value => value + 1);
    }) };
}
