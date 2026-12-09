import { useState } from 'react';

export function useOrderSelection() {
  const [selectedOrderIds, setSelectedOrderIds] = useState(new Set());
  const clearSelection = () => setSelectedOrderIds(new Set());
  const toggleOrder = id => setSelectedOrderIds(previous => {
    const next = new Set(previous);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });
  const toggleOrders = (orders, shouldSelect) => setSelectedOrderIds(previous => {
    const next = new Set(previous);
    orders.forEach(order => shouldSelect ? next.add(order.orderId) : next.delete(order.orderId));
    return next;
  });
  return { selectedOrderIds, setSelectedOrderIds, clearSelection, toggleOrder, toggleOrders };
}
