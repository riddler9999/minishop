import assert from 'node:assert/strict';
import {test} from 'node:test';
import * as productDomain from '../src/domain/product.ts';
import {mapProduct} from '../src/features/catalog/api/mappers.ts';

const active = {id: 'active', name: 'Active', stock: 2, status: 'active' as const};
const hidden = {id: 'hidden', name: 'Hidden', stock: 9, status: 'hidden' as const};
const original = {stock: 2, variants: [active, hidden]};

test('available stock excludes hidden variants', () => {
  assert.equal(productDomain.getProductTotalStock(original as productDomain.Product), 2);
});
test('metadata-only editor save does not replay variant or stock snapshots', () => {
  assert.deepEqual(productDomain.getProductInventoryPatch(original, {hasVariants: true, variants: [{...active}, {...hidden}], stock: 2}), {});
});
test('variant edits send only variants and conversion explicitly sends simple stock', () => {
  const changed = [{...active, stock: 4}, hidden];
  assert.deepEqual(productDomain.getProductInventoryPatch(original, {hasVariants: true, variants: changed, stock: 4}), {variants: changed});
  assert.deepEqual(productDomain.getProductInventoryPatch(original, {hasVariants: false, variants: [], stock: 7}), {variants: [], stock: 7});
  assert.deepEqual(productDomain.getProductInventoryPatch({stock: 2, variants: []}, {hasVariants: false, variants: [], stock: 2}), {});
  assert.deepEqual(productDomain.getProductInventoryPatch({stock: 2, variants: []}, {hasVariants: false, variants: [], stock: 3}), {stock: 3});
});
test('seller catalog preserves the exact database edit revision', () => {
  const revision = '2026-12-14T08:00:00.123456+00:00';
  const product = mapProduct({id:'p', item_code:null, name:'P', category:null, color:null, size:null, price:100, promo_price:null, is_promotion:false, stock:2, status:'active', images:[], description:'', arrival_date:null, created_at:revision, updated_at:revision, variants:[active,hidden]});
  assert.equal(product.updatedAt, revision);
  assert.equal(product.stock, 2);
});
