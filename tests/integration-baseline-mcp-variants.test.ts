import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createBusinessReadService} from '../api/_mcp/read-models.ts';
import {McpError} from '../api/_mcp/errors.ts';

const shopId = 'shop-a';
function product(id: string, shop = shopId) {
  return {id, shop_id: shop, name: id, price: 12000, stock: 2, status: 'active', created_at: '2026-01-01T00:00:00Z'};
}
function variant(id: string, productId: string, status = 'active', shop = shopId) {
  return {id, shop_id: shop, product_id: productId, name: id, sku: `${id}-sku`, size: 'M', color: 'Black', price: 12000, promo_price: 10000, stock: status === 'active' ? 2 : 9, status};
}
function service(options: {failVariantPage?: number; failProduct?: boolean} = {}) {
  const products = [product('product-a'), product('product-b'), product('foreign-product', 'shop-b')];
  const variants = [variant('v1', 'product-a'), variant('v2', 'product-a', 'hidden'), variant('v3', 'foreign-product', 'active', 'shop-b')];
  const calls: {table: string; shop?: string; ids?: string[]; after?: string}[] = [];
  let variantPages = 0;
  const client: any = {from(table: string) {
    const call: typeof calls[number] = {table};
    let id: string | undefined, limit = 100;
    const q = {
      select(){return q;},
      eq(column: string, value: string){if (column === 'shop_id') call.shop = value; if (column === 'id') id = value; return q;},
      in(_column: string, ids: string[]){call.ids = ids; return q;},
      order(){return q;},
      limit(value: number){limit = value; return q;},
      gt(_column: string, value: string){call.after = value; return q;},
      or(){return q;},
      async maybeSingle(){calls.push(call); return options.failProduct ? {data: null, error: {message: 'private failure'}} : {data: products.find(p => p.shop_id === call.shop && p.id === id) ?? null, error: null};},
      then(resolve: (value: unknown) => unknown){
        calls.push(call);
        if (table === 'products') return Promise.resolve(resolve(options.failProduct ? {data: null, error: {message: 'private failure'}} : {data: products.filter(p => p.shop_id === call.shop).slice(0, limit), error: null}));
        variantPages++;
        if (options.failVariantPage === variantPages) return Promise.resolve(resolve({data: null, error: {message: 'private failure'}}));
        return Promise.resolve(resolve({data: variants.filter(v => v.shop_id === call.shop && call.ids?.includes(v.product_id) && (!call.after || v.id > call.after)).slice(0, Math.min(limit, 1)), error: null}));
      },
    };
    return q;
  }};
  return {svc: createBusinessReadService(client, {userId: 'seller-a', shopId, capabilities: new Set()}), calls};
}
const internalError = (error: unknown) => error instanceof McpError && error.code === 'INTERNAL_ERROR' && !error.message.includes('private failure');

test('MCP product list returns all normalized variants for visible products only', async () => {
  const {svc, calls} = service();
  const page = await svc.listProducts({limit: 1});
  assert.equal(page.products.length, 1);
  assert.ok(page.nextCursor);
  assert.deepEqual(page.products[0].variants.map(v => [v.id, v.status, v.stock]), [['v1', 'active', 2], ['v2', 'hidden', 9]]);
  assert.equal(page.products[0].stock, 2);
  const reads = calls.filter(c => c.table === 'product_variants');
  assert.ok(reads.length > 1);
  assert.ok(reads.every(c => c.shop === shopId && c.ids?.length === 1 && c.ids[0] === 'product-a'));
});
test('MCP product detail returns normalized variant pricing and visibility', async () => {
  const {svc} = service();
  const result = await svc.getProduct({id: 'product-a'});
  assert.deepEqual(result.product.variants[0], {id: 'v1', name: 'v1', sku: 'v1-sku', color: 'Black', size: 'M', price: 12000, promoPrice: 10000, stock: 2, status: 'active'});
  assert.equal(result.product.variants[1].status, 'hidden');
});
test('MCP foreign product lookup does not query its variants', async () => {
  const {svc, calls} = service();
  await assert.rejects(svc.getProduct({id: 'foreign-product'}), e => e instanceof McpError && e.code === 'RESOURCE_NOT_FOUND');
  assert.ok(calls.every(c => c.table !== 'product_variants'));
});
test('MCP list fails safely when a later variant page errors', async () => {
  const {svc} = service({failVariantPage: 2});
  await assert.rejects(svc.listProducts({}), internalError);
});
test('MCP detail fails safely when a later variant page errors', async () => {
  const {svc} = service({failVariantPage: 2});
  await assert.rejects(svc.getProduct({id: 'product-a'}), internalError);
});
test('MCP no-variant product returns explicit empty variant array', async () => {
  const {svc} = service();
  assert.deepEqual((await svc.getProduct({id: 'product-b'})).product.variants, []);
});
test('MCP distinguishes product query failure from product not found', async () => {
  const {svc} = service({failProduct: true});
  await assert.rejects(svc.getProduct({id: 'product-a'}), internalError);
});
