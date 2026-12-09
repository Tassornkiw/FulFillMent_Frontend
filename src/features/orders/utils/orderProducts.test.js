import { describe, expect, it } from 'vitest';
import { getOrderProducts, getProductKey } from './orderProducts';

describe('Order products', () => {
  it('prefers structured items and preserves zero and fractional quantities', () => {
    expect(getOrderProducts({ items: [
      { orderItemId: 7, productName: 'สินค้า', sku: ' SKU-1 ', quantity: 0, qty: 9, unit: 'ชิ้น' },
      { orderItemId: 8, productName: 'สินค้า', quantity: '1.25', unit: 'กก' },
    ], products: ['Old product 99 box'] })).toEqual([
      { id: 7, name: 'สินค้า', sku: 'SKU-1', quantity: 0, unit: 'ชิ้น' },
      { id: 8, name: 'สินค้า', sku: '', quantity: 1.25, unit: 'กก' },
    ]);
  });

  it('parses legacy strings and object aliases consistently when items are absent', () => {
    expect(getOrderProducts({ items: [], products: ['ข้าว 2.5 กก', 'รุ่น 123',
      { name: 'Box', qty: 0, sku: 'BOX', unit: 'box' }] })).toEqual([
      { id: 0, name: 'ข้าว', sku: '', quantity: 2.5, unit: 'กก' },
      { id: 1, name: 'รุ่น 123', sku: '', quantity: 1, unit: '' },
      { id: 2, name: 'Box', sku: 'BOX', quantity: 0, unit: 'box' },
    ]);
  });

  it('returns an empty list for an Order without products', () => {
    expect(getOrderProducts({})).toEqual([]);
  });

  it('separates keys whose SKU/name/unit would collide when joined with separators', () => {
    expect(getProductKey({ sku: 'SKU::A', name: 'B', unit: 'box' }))
      .not.toBe(getProductKey({ sku: 'SKU', name: 'A::B', unit: 'box' }));
    expect(getProductKey({ sku: 'SKU', name: 'B', unit: 'box' }))
      .not.toBe(getProductKey({ sku: 'SKU', name: 'B', unit: 'piece' }));
  });
});
