import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {normalizeCheckoutQuoteInput} from '../api/_checkout-input.ts';

test('checkout gateway sends sanitized product ids and quantities, not client prices', () => {
  const productId = '11111111-1111-4111-8111-111111111111';
  const variantId = '33333333-3333-4333-8333-333333333333';
  const quote = normalizeCheckoutQuoteInput({slug: 'shop', region: 'Yangon', township: 'Thanlyin', items: [{productId, variantId, qty: 2, price: 1, unit_price: 1, shippingFee: 0}]});
  assert.deepEqual(quote?.items, [{product_id: productId, variant_id: variantId, qty: 2}]);
  const gateway = fs.readFileSync('api/checkout.ts', 'utf8');
  assert.match(gateway, /p_items:\s*input\.items/);
  assert.doesNotMatch(gateway, /p_price|shippingFee/);
});
