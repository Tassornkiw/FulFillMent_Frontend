function parseProduct(product) {
  if (typeof product === 'object' && product !== null) {
    return {
      name: product.productName || product.name || product.product || '-',
      sku: String(product.sku || '').trim(),
      quantity: Number(product.quantity ?? product.qty ?? 1),
      unit: product.unit || '',
    };
  }

  const value = String(product || '').trim();
  const match = value.match(/^(.*?)(?:\s+(\d+(?:\.\d+)?)\s*([a-zA-Zก-๙]+))?$/);
  return {
    name: match?.[1]?.trim() || value || '-',
    sku: '',
    quantity: Number(match?.[2] || 1),
    unit: match?.[3] || '',
  };
}

export function getOrderProducts(order) {
  const products = order.items?.length ? order.items : order.products || [];
  return products.map((product, index) => ({
    ...parseProduct(product),
    id: product?.orderItemId ?? index,
  }));
}

// JSON encoding keeps identifiers distinct even when a name/SKU contains separators.
export const getProductKey = product => JSON.stringify([product.sku, product.name, product.unit]);
