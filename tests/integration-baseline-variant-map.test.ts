import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mapProductRow} from '../api/_map.ts';

test('buyer product maps normalized variant identity, prices and stock', () => {
  const product = mapProductRow({id:'product', name:'Test', stock:99, variants:[{id:'variant', name:'M', sku:'M1', size:'M', color:'Black', price:12000, promo_price:10000, stock:3, status:'active'}]});
  assert.equal(product.stock, 3);
  assert.equal(product.inStock, true);
  assert.deepEqual(product.variants, [{id:'variant', name:'M', sku:'M1', size:'M', color:'Black', price:12000, promoPrice:10000, stock:3, status:'active'}]);
});
test('nonvariant product keeps its own stock and an empty variant list', () => {
  const product = mapProductRow({id:'product', name:'Test', stock:0});
  assert.equal(product.stock, 0);
  assert.equal(product.inStock, false);
  assert.deepEqual(product.variants, []);
});
