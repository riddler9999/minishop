import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';

function baseFunction(sql: string) {
  const start = sql.indexOf('create or replace function public.place_order(');
  assert.ok(start >= 0);
  const end = sql.indexOf('\n$$;', start);
  assert.ok(end > start);
  return sql.slice(start, end + 4);
}

test('0043 restores same-key lookup after entitlement lock and before quota without rewriting unrelated checkout logic', () => {
  const original = baseFunction(readFileSync('supabase/migrations/0040_variant_checkout_inventory.sql', 'utf8'));
  const corrected = baseFunction(readFileSync('supabase/migrations/0043_idempotent_checkout_post_lock_recheck.sql', 'utf8'));
  const start = corrected.indexOf('  -- Another transaction may have committed');
  const end = corrected.indexOf('  if not v_ent.active', start);
  assert.ok(start > corrected.indexOf('select * into v_ent from public.shop_entitlements'));
  assert.ok(end > start);
  const recheck = corrected.slice(start, end);
  assert.match(recheck, /idempotency_key = p_idempotency_key/);
  assert.match(recheck, /checkout_request_fingerprint is distinct from v_request_fingerprint/);
  assert.match(recheck, /idempotency_key_conflict/);
  assert.match(recheck, /return jsonb_build_object/);
  assert.equal(corrected.slice(0, start) + corrected.slice(end), original);
});
