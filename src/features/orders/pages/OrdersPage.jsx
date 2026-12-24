import OrdersSelectionToolbar from '../components/OrdersSelectionToolbar';
import OrdersDialogs from '../components/OrdersDialogs';
import { useState, useMemo } from 'react';
import OrdersTable from '../components/OrdersTable';
import OrdersPagination from '../components/OrdersPagination';
import { useOrders } from '../hooks/useOrders';
import { useOrderSelection } from '../hooks/useOrderSelection';
import { useOrderActions } from '../hooks/useOrderActions';
import { useOrderReports } from '../hooks/useOrderReports';
import OrdersFilters from '../components/OrdersFilters';
import PageHeader from '../../../components/PageHeader';
import OrderActionMenu from '../components/OrderActionMenu';
import { APP_CONFIG } from '../../../config/app';
import { buildPickingGroups } from '../utils/pickingGroups';
import { useMutationRecovery } from '../hooks/useMutationRecovery';
import MutationRecoveryPanel from '../components/MutationRecoveryPanel';
import './OrdersPage.css';

function OrdersPage() {
  const [today] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  });
  const { DEFAULT_PAGE_SIZE, PAGE_SIZE_OPTIONS } = APP_CONFIG.ORDERS.PAGINATION;
  const [activeTab, setActiveTab] = useState('all');
  const [searchInput, setSearchInput] = useState('');
  const [dateFromInput, setDateFromInput] = useState(today);
  const [dateToInput, setDateToInput] = useState(today);
  const [productTypesInput, setProductTypesInput] = useState('');
  const [filters, setFilters] = useState({ search: '', dateFrom: today, dateTo: today, productTypes: '' });
  const [viewingOrder, setViewingOrder] = useState(null);
  const [pickingActionError, setPickingActionError] = useState('');
  const [actionMenu, setActionMenu] = useState(null);
  const [sortConfig, setSortConfig] = useState({ key: 'date', direction: 'desc' });
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const { selectedOrderIds, setSelectedOrderIds, clearSelection, toggleOrder, toggleOrders } = useOrderSelection();
  const orderQuery = useMemo(() => ({
    ...filters,
    status: activeTab,
    sortBy: sortConfig.key,
    sortDirection: sortConfig.direction,
    page: currentPage,
    pageSize,
  }), [filters, activeTab, sortConfig.key, sortConfig.direction, currentPage, pageSize]);
  const { orders, tabs, pagination, pickLists, workflowPolicy, loading, error, refresh } = useOrders(orderQuery, setCurrentPage);
  const recovery = useMutationRecovery();
  const mutationBlocked = recovery.blocked;
  const shippingLabelLimit = workflowPolicy.maxShippingLabelOrders;

  const applyFilters = () => {
    clearSelection();
    setCurrentPage(1);
    setFilters({
      search: searchInput,
      dateFrom: dateFromInput,
      dateTo: dateToInput,
      productTypes: productTypesInput === '4plus' ? '4' : productTypesInput,
      productTypesOrMore: productTypesInput === '4plus',
    });
  };

  const clearFilters = () => {
    setSearchInput('');
    setDateFromInput('');
    setDateToInput('');
    setProductTypesInput('');
    clearSelection();
    setCurrentPage(1);
    setFilters({ search: '', dateFrom: '', dateTo: '', productTypes: '' });
  };

  const displayedOrders = orders;
  const eligibleStatus = { pending: 'Pending', picking: 'Picking', shipping: 'Shipping' }[activeTab];
  const selectedOrders = orders.filter(order => order.status === eligibleStatus && selectedOrderIds.has(order.orderId));
  const shippingSelectionTooLarge = selectedOrders.length > shippingLabelLimit;

  const changeSort = key => {
    clearSelection();
    setCurrentPage(1);
    setSortConfig(previous => previous.key === key
      ? { key, direction: previous.direction === 'asc' ? 'desc' : 'asc' }
      : { key, direction: ['date', 'updatedDate'].includes(key) ? 'desc' : 'asc' });
  };

  const changePage = page => {
    if (page === currentPage || page < 1 || page > pagination.totalPages) return;
    clearSelection();
    setActionMenu(null);
    setCurrentPage(page);
  };

  const changePageSize = event => {
    const nextPageSize = Number(event.target.value);
    if (!PAGE_SIZE_OPTIONS.includes(nextPageSize) || nextPageSize === pageSize) return;
    clearSelection();
    setActionMenu(null);
    setCurrentPage(1);
    setPageSize(nextPageSize);
  };

  const pickingGroups = activeTab === 'picking'
    ? buildPickingGroups(displayedOrders, pickLists)
    : [];
  const selectedPickingGroups = pickingGroups.filter(group =>
    group.orders.some(order => selectedOrderIds.has(order.orderId))
  );
  const togglePickListOrders = (pickListOrders, shouldSelect) => {
    setPickingActionError('');
    toggleOrders(pickListOrders, shouldSelect);
  };

  const reports = useOrderReports({ selectedOrders, selectedPickingGroups, clearSelection, refresh, setPickingActionError,
    mutationBlocked, shippingLabelLimit });
  const actions = useOrderActions({ selectedOrders, setSelectedOrderIds, refresh, setActionMenu, setPickingActionError,
    isReprinting: reports.isReprinting, mutationBlocked });
  const selection = { orders: selectedOrders, pickLists: selectedPickingGroups, shippingLabelLimit, shippingSelectionTooLarge };
  const onRecovered = () => {
    clearSelection(); actions.resetCancellation(); reports.setIsPickListOpen(false);
    reports.setIsShippingPrintConfirmOpen(false); actions.setIsCompleteConfirmOpen(false);
    setPickingActionError(''); reports.setDocumentError('');
  };
  const printRevisedPickList = () => reports.printRevisedPickList(actions.cancellationResult, {
    onError: actions.setCancellationError,
    onOpened: actions.resetCancellation,
  });

  const toggleActionMenu = (event, order) => {
    const trigger = event.currentTarget;
    const rect = trigger.getBoundingClientRect();
    const menuHeight = ['Cancelled', 'Completed'].includes(order.status) ? 58 : order.status === 'Picking' ? 150 : 104;
    const opensAbove = rect.bottom + menuHeight + 12 > window.innerHeight;

    setActionMenu(previous => previous?.order.orderId === order.orderId ? null : {
      order,
      trigger,
      top: opensAbove ? rect.top - menuHeight - 6 : rect.bottom + 6,
      right: Math.max(12, window.innerWidth - rect.right),
    });
  };

  return (
    <div className="page-container orders-page">
      {/* Page Title */}
      <PageHeader title="Order List" description="จัดการรายการ Order และติดตามขั้นตอนการจัดส่ง" />
      <MutationRecoveryPanel recovery={recovery} refresh={refresh} onRecovered={onRecovered} />

      <OrdersFilters
        values={{ search: searchInput, dateFrom: dateFromInput, dateTo: dateToInput, productTypes: productTypesInput }}
        onChange={(field, value) => ({ search: setSearchInput, dateFrom: setDateFromInput, dateTo: setDateToInput, productTypes: setProductTypesInput })[field](value)}
        onSearch={applyFilters}
        onClear={clearFilters}
      />

      {/* Tabs Area */}
      <div className="tabs-container">
        {tabs.map(tab => (
          <button
            key={tab.id}
            className={`tab-btn tab-${tab.id} ${activeTab === tab.id ? 'active' : ''}`}
            onClick={() => {
              if (tab.id !== activeTab) {
                setSelectedOrderIds(new Set());
                setCurrentPage(1);
                setActiveTab(tab.id);
              }
            }}
          >
            <span className="tab-status-dot" aria-hidden="true" />
            {tab.label} <span className="tab-count">{tab.count}</span>
          </button>
        ))}
      </div>

      {activeTab === 'awaitingConfirmation' && <p className="awaiting-order-notice" role="status">Order กลุ่มนี้รอการยืนยันจากช่องทางต้นทาง ยังไม่สามารถสร้าง Pick List หรือ Shipping Label ได้</p>}

      {/* Loading State */}
      {loading && (
        <div className="orders-loading">
          <div className="loading-spinner"></div>
          <p>กำลังโหลดข้อมูล...</p>
        </div>
      )}

      {/* Error State */}
      {error && !loading && (
        <div className="orders-error">
          <p>⚠️ {error}</p>
          <button className="btn-search" onClick={refresh}>
            ลองใหม่
          </button>
        </div>
      )}

      {/* Table Area */}
      {reports.documentError && <p className="picking-action-error" role="alert">{reports.documentError}</p>}
      {!loading && !error && (
        <div className="table-container">
          {reports.lastPickListNo && <div className="pick-success" role="status">สร้าง {reports.lastPickListNo} เรียบร้อยแล้ว</div>}
          {actions.completionMessage && <div className="pick-success" role="status">{actions.completionMessage}</div>}
          {reports.documentMessage && <div className="pick-success" role="status">{reports.documentMessage}</div>}
          <OrdersSelectionToolbar activeTab={activeTab} selection={selection} reports={reports} actions={actions}
            mutationBlocked={mutationBlocked} pickingActionError={pickingActionError} />
          <OrdersTable {...{ displayedOrders, activeTab, pickingGroups, selectedOrderIds, sortConfig, actionMenu, changeSort, toggleOrder, togglePickListOrders, setSelectedOrderIds, toggleActionMenu, dateFrom: filters.dateFrom, dateTo: filters.dateTo }} />
          <OrdersPagination {...{ pagination, pageSize, activeTab, loading, changePage, changePageSize }} pageSizeOptions={PAGE_SIZE_OPTIONS} />
        </div>
      )}

      <OrdersDialogs selection={selection} reports={reports} actions={actions}
        details={{ order: viewingOrder, close: () => setViewingOrder(null) }} mutationBlocked={mutationBlocked}
        pickingActionError={pickingActionError} onPrintRevised={printRevisedPickList} />

      <OrderActionMenu
        menu={actionMenu}
        onClose={() => setActionMenu(null)}
        onView={menu => { menu.trigger?.focus(); setViewingOrder(menu.order); setActionMenu(null); }}
        onCancel={menu => { menu.trigger?.focus(); actions.openCancelOrder(menu.order); }}
        onMoveBack={menu => { menu.trigger?.focus(); actions.openMoveBackToPending(menu.order); }}
      />

    </div>
  );
}

export default OrdersPage;
