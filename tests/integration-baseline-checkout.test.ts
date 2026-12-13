import assert from 'node:assert/strict';
import {test} from 'node:test';
import {normalizeCheckoutInput, normalizeCheckoutQuoteInput} from '../api/_checkout-input.ts';

const productId = '11111111-1111-4111-8111-111111111111';
const variantId = '33333333-3333-4333-8333-333333333333';
const idempotencyKey = '22222222-2222-4222-8222-222222222222';
const location = {region: 'Yangon', township: 'Thanlyin'};
const request = {slug: 'test-shop', customer: {name: 'Test', phone: '09000000000', street: 'Test street', ...location}, paymentMethod: 'cod', expectedItemTotal: 20000, expectedDeliveryFee: 3000, idempotencyKey};
const line = {productId, variantId, qty: 2, price: 1};

test('quote preserves normalized product and variant identity without client price', () => {
  assert.deepEqual(normalizeCheckoutQuoteInput({slug: 'test-shop', ...location, items: [line]})?.items, [{product_id: productId, variant_id: variantId, qty: 2}]);
});
test('order preserves variant identity and retry key', () => {
  const actual = normalizeCheckoutInput({...request, items: [line]});
  assert.equal(actual?.idempotencyKey, idempotencyKey);
  assert.deepEqual(actual?.items, [{product_id: productId, variant_id: variantId, qty: 2}]);
});
test('nonvariant lines preserve explicit null and snake-case identity', () => {
  assert.deepEqual(normalizeCheckoutQuoteInput({slug: 'test-shop', ...location, items: [{product_id: productId, variant_id: null, qty: 1}]})?.items, [{product_id: productId, variant_id: null, qty: 1}]);
});
test('malformed variant rejects the entire cart instead of silently dropping a line', () => {
  assert.equal(normalizeCheckoutInput({...request, items: [line, {...line, variantId: 'invalid'}]}), null);
});
test('synthetic cart identifier is not a product identifier', () => {
  assert.equal(normalizeCheckoutInput({...request, items: [{id: `${productId}:${variantId}`, qty: 1}]}), null);
});
test('missing retry key is rejected before RPC', () => {
  assert.equal(normalizeCheckoutInput({...request, items: [{product_id: productId, qty: 1}], idempotencyKey: undefined}), null);
});
