import { getOrderProducts, getProductKey } from './orderProducts';

export function buildPickingGroups(orders, metadata = []) {
  const documents = new Map(metadata.map(document => [document.pickListNo, document]));
  const groups = new Map();
  for (const order of orders) {
    if (order.status !== 'Picking') continue;
    const key = order.pickListNo || `ORDER:${order.orderId}`;
    if (!groups.has(key)) groups.set(key, { key, pickListNo: order.pickListNo || 'ไม่พบเลข Pick List',
      document: documents.get(order.pickListNo), orders: [], total: 0, products: new Map() });
    const group = groups.get(key);
    group.orders.push(order);
    group.total += Number(order.total || 0);
    getOrderProducts(order).forEach(product => {
      const key = getProductKey(product);
      const current = group.products.get(key) || { ...product, quantity: 0 };
      current.quantity += product.quantity;
      group.products.set(key, current);
    });
  }
  return [...groups.values()];
}
