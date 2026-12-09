const statusClasses = {
  'Awaiting Confirmation': 'status-awaiting-confirmation',
  Pending: 'status-pending',
  Picking: 'status-picking',
  Shipping: 'status-shipping',
  Completed: 'status-completed',
  Cancelled: 'status-cancelled',
};

export const getStatusColor = status => Object.hasOwn(statusClasses, status) ? statusClasses[status] : '';
export const getStatusLabel = status => status === 'Awaiting Confirmation' ? 'รอยืนยัน' : status;

export const getChannelClass = channel => {
  const slug = String(channel || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `channel-badge channel-${slug || 'default'}`;
};
