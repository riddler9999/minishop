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

test('rejects oversized carts without truncating valid lines', () => {
  const items = Array.from({length: 26}, () => line);
  assert.equal(normalizeCheckoutQuoteInput({slug: 'test-shop', ...location, items}), null);
  assert.equal(normalizeCheckoutInput({...request, items}), null);
});
test('rejects invalid quantities without rounding or clamping', () => {
  for (const qty of [0, 101, 1.5, true, '1e1', '1.5', null]) {
    const items = [{...line, qty}];
    assert.equal(normalizeCheckoutQuoteInput({slug: 'test-shop', ...location, items}), null);
    assert.equal(normalizeCheckoutInput({...request, items}), null);
  }
});
test('rejects malformed variant identity rather than treating it as no variant', () => {
  for (const variantId of ['', 'invalid', true, 5, [line.variantId]]) {
    const items = [{...line, variantId}];
    assert.equal(normalizeCheckoutQuoteInput({slug: 'test-shop', ...location, items}), null);
    assert.equal(normalizeCheckoutInput({...request, items}), null);
  }
});
test('requires explicit nonnegative safe integer quote totals', () => {
  for (const value of [null, undefined, false, '0', -1, 1.1, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(normalizeCheckoutInput({...request, items: [line], expectedItemTotal: value}), null);
    assert.equal(normalizeCheckoutInput({...request, items: [line], expectedDeliveryFee: value}), null);
  }
});
test('accepts exact limits and integer digit quantities', () => {
  const items = Array.from({length: 25}, () => ({...line, qty: '100'}));
  assert.equal(normalizeCheckoutInput({...request, items, expectedDeliveryFee: 0})?.items.length, 25);
  assert.equal(normalizeCheckoutQuoteInput({slug: 'test-shop', ...location, items})?.items[0].qty, 100);
});
