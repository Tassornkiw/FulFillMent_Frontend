export const emptyTabs = { all: 0, awaitingConfirmation: 0, pending: 0, picking: 0, shipping: 0, completed: 0, cancelled: 0 };
export const orderRow = { orderId: 7, sourceOrderNo: 'SOURCE-7', status: 'Pending', total: 10, items: [] };
export const orderList = { orders: [], tabs: emptyTabs, pagination: { page: 1, pageSize: 10, totalCount: 0, totalPages: 1 } };
export const orderChange = { orderId: 7, previousStatus: 'Pending', pickListNo: null, pickListRevision: null,
  requiresReprint: false, pickListCancelled: false, reportReady: true, reportMessage: null };
export const managementSnapshot = { users: [], roles: [] };
export const integrationChannel = { integrationChannelId: 7, integrationCode: 'AMAZE', integrationName: 'Amaze',
  sourceChannelCode: 'AXTRA_MALL', sourceChannelName: 'Axtra Mall', canFetchOrders: true, fetchPath: '/integrations/amaze/orders' };
export const syncOrderOutcome = {
  index: 0, orderId: 101, orderNo: 'ORD2026121000001', externalOrderId: 'amz-uuid-1', externalOrderNo: 'AMZ-ORD-001',
  displayOrderNo: 'AMZ-ORD-001', action: 'Created', previousStatus: null, currentStatus: 'Pending',
  sourceStatus: 'confirmed', externalPackageNo: 'PKG-001', trackingNo: 'TH123456',
  requiresReview: false, issues: [], error: null,
};
export const syncResult = {
  integrationChannelId: 7, warehouseId: 1, pagesFetched: 1, fetchedCount: 0, totalItems: 0,
  createdCount: 0, updatedCount: 0, promotedCount: 0, cancelledCount: 0, skippedCount: 0,
  reviewCount: 0, failedCount: 0, orders: [], issues: [],
};
export const sessionTiming = () => ({ serverTime: new Date().toISOString(), idleExpiresAt: new Date(Date.now() + 1800_000).toISOString(),
  absoluteExpiresAt: new Date(Date.now() + 57600_000).toISOString(), idleTimeoutSeconds: 1800,
  absoluteTimeoutSeconds: 57600, idleWarningSeconds: 120, absoluteWarningSeconds: 600 });
