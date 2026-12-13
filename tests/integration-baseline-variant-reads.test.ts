import assert from 'node:assert/strict';
import {test} from 'node:test';
import {loadProductVariantRows, mapVariantRow} from '../src/core/supabase/productVariantReads.ts';

const shopId = 'shop-a';
const productId = 'product-a';
function row(id: number, overrides: Record<string, unknown> = {}) {
  return {id: String(id).padStart(5, '0'), shop_id: shopId, product_id: productId, sku: null, name: `Variant ${id}`, size: 'M', color: null, price: 12000, promo_price: 10000, stock: 2, status: 'active', ...overrides};
}
function database(rows: ReturnType<typeof row>[], options: {cap?: number; failAfter?: number; ignoreFilters?: boolean; repeatPage?: boolean} = {}) {
  const requests: {relation: string; shop?: string; ids?: string[]; status?: string; after?: string; limit?: number}[] = [];
  const client = {from(relation: string) {
    const request: typeof requests[number] = {relation};
    const q = {
      select(_columns: string) {return q;},
      eq(column: string, value: string) {if (column === 'shop_id') request.shop = value; if (column === 'status') request.status = value; return q;},
      in(_column: string, ids: string[]) {request.ids = ids; return q;},
      order(_column: string, _options: unknown) {return q;},
      gt(_column: string, value: string) {request.after = value; return q;},
      limit(limit: number) {request.limit = limit; return q;},
      then(resolve: (value: unknown) => unknown) {
        requests.push(request);
        if (options.failAfter !== undefined && requests.length > options.failAfter) return Promise.resolve(resolve({data: null, error: {code: '42P01'}}));
        const filtered = rows.filter(item => options.ignoreFilters || (item.shop_id === request.shop && request.ids?.includes(item.product_id) && (!request.status || item.status === request.status)))
          .filter(item => options.repeatPage || !request.after || item.id > request.after).sort((a, b) => a.id.localeCompare(b.id));
        return Promise.resolve(resolve({data: filtered.slice(0, Math.min(request.limit ?? Infinity, options.cap ?? Infinity)), error: null}));
      },
    };
    return q;
  }};
  return {client, requests};
}

test('reads every variant even when server returns fewer rows than requested', async () => {
  const {client, requests} = database(Array.from({length: 107}, (_, i) => row(i + 1)), {cap: 17});
  const groups = await loadProductVariantRows(client, shopId, [productId], 'seller');
  assert.equal(groups.get(productId)?.length, 107);
  assert.ok(requests.length > 1);
});
test('buyer uses only public projection and active tenant variants', async () => {
  const {client, requests} = database([row(1), row(2, {status: 'hidden'}), row(3, {shop_id: 'shop-b'}), row(4, {product_id: 'product-b'})]);
  const groups = await loadProductVariantRows(client, shopId, [productId], 'buyer');
  assert.deepEqual(groups.get(productId)?.map(v => v.id), ['00001']);
  assert.ok(requests.every(r => r.relation === 'buyer_public_product_variants' && r.shop === shopId && r.status === 'active'));
});
test('seller reads hidden variants as well as active variants', async () => {
  const {client} = database([row(1), row(2, {status: 'hidden'})]);
  const groups = await loadProductVariantRows(client, shopId, [productId], 'seller');
  assert.deepEqual(groups.get(productId)?.map(v => v.status), ['active', 'hidden']);
});
test('missing buyer projection fails closed, never falls back to base table', async () => {
  const {client, requests} = database([], {failAfter: 0});
  await assert.rejects(loadProductVariantRows(client, shopId, [productId], 'buyer'));
  assert.deepEqual(requests.map(r => r.relation), ['buyer_public_product_variants']);
});
test('a failure on a later page rejects rather than returning partial variants', async () => {
  const {client} = database([row(1), row(2)], {cap: 1, failAfter: 1});
  await assert.rejects(loadProductVariantRows(client, shopId, [productId], 'seller'));
});
test('unexpected tenant row is rejected even if data source misbehaves', async () => {
  const {client} = database([row(1, {shop_id: 'shop-b'})], {ignoreFilters: true});
  await assert.rejects(loadProductVariantRows(client, shopId, [productId], 'seller'));
});
test('non-progressing pages fail closed', async () => {
  const {client} = database([row(1)], {cap: 1, repeatPage: true});
  await assert.rejects(loadProductVariantRows(client, shopId, [productId], 'buyer'));
});
test('large catalog batches product ids without omission or duplicate reads', async () => {
  const ids = Array.from({length: 105}, (_, i) => `product-${i}`);
  const {client, requests} = database(ids.map((id, i) => row(i + 1, {product_id: id})));
  const groups = await loadProductVariantRows(client, shopId, [...ids, ids[0]], 'seller');
  assert.equal(groups.size, 105);
  assert.ok([...groups.values()].every(group => group.length === 1));
  assert.ok(requests.every(r => (r.ids?.length ?? 0) <= 50));
});
test('empty catalog performs no query; no variants is an explicit empty result', async () => {
  const {client, requests} = database([]);
  assert.equal((await loadProductVariantRows(client, shopId, [], 'seller')).size, 0);
  assert.equal(requests.length, 0);
  assert.equal((await loadProductVariantRows(client, shopId, [productId], 'seller')).size, 0);
});
test('normalized seller variant includes price, stock, identity and visibility', () => {
  assert.deepEqual(mapVariantRow(row(1, {status: 'hidden'})), {id: '00001', name: 'Variant 1', sku: null, color: null, size: 'M', price: 12000, promoPrice: 10000, stock: 2, status: 'hidden'});
});
