export const emptyTabs = { all: 0, awaitingConfirmation: 0, pending: 0, picking: 0, shipping: 0, completed: 0, cancelled: 0 };
export const orderRow = { orderId: 7, sourceOrderNo: 'SOURCE-7', status: 'Pending', total: 10, items: [] };
export const orderList = { orders: [], tabs: emptyTabs, pagination: { page: 1, pageSize: 10, totalCount: 0, totalPages: 1 } };
export const orderChange = { orderId: 7, previousStatus: 'Pending', pickListNo: null, pickListRevision: null,
  requiresReprint: false, pickListCancelled: false, reportReady: true, reportMessage: null };
export const managementSnapshot = { users: [], roles: [] };
export const integrationChannel = { integrationChannelId: 7, integrationCode: 'AMAZE', integrationName: 'Amaze',
  sourceChannelCode: 'AXTRA_MALL', sourceChannelName: 'Axtra Mall', canFetchOrders: true, fetchPath: '/integrations/amaze/orders' };
export const previewOrder = { index: 0, actualItemCount: 0, requiresReview: false, proposedAction: 'ReviewRequired',
  packages: [], requests: [], issues: [] };
export const previewResult = { returnedCount: 0, reviewCount: 0, businessRowsWritten: 0, orders: [], issues: [] };
export const sessionTiming = () => ({ serverTime: new Date().toISOString(), idleExpiresAt: new Date(Date.now() + 1800_000).toISOString(),
  absoluteExpiresAt: new Date(Date.now() + 57600_000).toISOString(), idleTimeoutSeconds: 1800,
  absoluteTimeoutSeconds: 57600, idleWarningSeconds: 120, absoluteWarningSeconds: 600 });
