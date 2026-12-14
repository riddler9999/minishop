import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = process.env.SUPABASE_URL;
const anonKey = process.env.SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

assert.ok(url, 'SUPABASE_URL is required');
assert.ok(anonKey, 'SUPABASE_ANON_KEY is required');
assert.ok(serviceKey, 'SUPABASE_SERVICE_ROLE_KEY is required');
assert.match(url, /^http:\/\/(127\.0\.0\.1|localhost):\d+$/, 'runtime must target local Supabase only');

type Plan = 'free_trial' | 'starter' | 'business';
type Seller = {
  id: string;
  email: string;
  password: string;
  client: SupabaseClient;
};

const options = {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
};

const service = createClient(url, serviceKey, options);
const anon = createClient(url, anonKey, options);

let ipCounter = 10;
function apiClient(key: string, ip?: string) {
  const syntheticIp = ip ?? `198.51.100.${ipCounter++}`;
  return createClient(url!, key, {
    ...options,
    global: { headers: { 'x-forwarded-for': syntheticIp } },
  });
}

function ok<T>(result: { data: T; error: unknown }, label: string): T {
  assert.equal(result.error, null, `${label}: ${JSON.stringify(result.error)}`);
  return result.data;
}

function errorText(error: unknown): string {
  if (!error) return '';
  if (typeof error === 'string') return error;
  if (typeof error === 'object') {
    const record = error as Record<string, unknown>;
    return [record.message, record.details, record.hint, record.code].filter(Boolean).join(' ');
  }
  return String(error);
}

async function expectBlocked(promise: Promise<{ data: unknown; error: unknown }>, label: string) {
  const result = await promise;
  assert.ok(result.error || (Array.isArray(result.data) && result.data.length === 0), `${label}: operation unexpectedly succeeded`);
  return result;
}

async function race<T>(ops: Array<() => Promise<T>>): Promise<PromiseSettledResult<T>[]> {
  let release!: () => void;
  const barrier = new Promise<void>((resolve) => { release = resolve; });
  const tasks = ops.map((operation) => (async () => {
    await barrier;
    return operation();
  })());
  release();
  return Promise.allSettled(tasks);
}

async function createSeller(label: string): Promise<Seller> {
  const suffix = randomUUID().slice(0, 8);
  const email = `runtime-${label}-${suffix}@example.test`;
  const password = `Runtime-${suffix}-Pass!23`;
  const created = await service.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  assert.equal(created.error, null, `create ${label} auth user: ${created.error?.message}`);
  const id = created.data.user!.id;
  const client = apiClient(anonKey!);
  const signedIn = await client.auth.signInWithPassword({ email, password });
  assert.equal(signedIn.error, null, `sign in ${label}: ${signedIn.error?.message}`);
  return { id, email, password, client };
}

async function createShop(ownerId: string, plan: Plan, label: string) {
  const id = randomUUID();
  const safeLabel = label.toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 20).replace(/-+$/g, '') || 'shop';
  const slug = `rt-${safeLabel}-${randomUUID().slice(0, 8)}`;
  const result = await service.from('shops').insert({
    id,
    owner_id: ownerId,
    slug,
    name: `Runtime ${label}`,
    plan,
    is_active: true,
    default_delivery_fee: 2500,
    delivery_service: 'custom',
  }).select('id,slug,plan').single();
  return ok(result, `create ${label} shop`);
}

async function setEntitlement(shopId: string, plan: Plan, quota: number, used = 0, purchased = 0) {
  const values: Record<string, unknown> = {
    plan,
    active: true,
    monthly_quota: quota,
    monthly_used: used,
    purchased_balance: purchased,
    cycle_start: new Date().toISOString(),
    cycle_end: plan === 'free_trial' ? null : new Date(Date.now() + 86_400_000 * 30).toISOString(),
  };
  const result = await service.from('shop_entitlements').update(values).eq('shop_id', shopId).select().single();
  return ok(result, `set entitlement ${shopId}`);
}

async function createProduct(shopId: string, label: string, opts: Record<string, unknown> = {}) {
  const payload = {
    id: randomUUID(),
    shop_id: shopId,
    name: `Runtime ${label}`,
    price: 10000,
    stock: 20,
    status: 'active',
    ...opts,
  };
  const result = await service.from('products').insert(payload).select().single();
  return ok(result, `create ${label} product`);
}

function orderArgs(shopSlug: string, productId: string, key: string, phone: string, qty = 1) {
  return {
    p_shop_slug: shopSlug,
    p_customer_name: 'Runtime Buyer',
    p_customer_phone: phone,
    p_street: '1 Runtime Street',
    p_region: 'Yangon',
    p_township: 'Runtime',
    p_payment_method: 'cod',
    p_payment_ref_tail: null,
    p_items: [{ product_id: productId, qty }],
    p_idempotency_key: key,
  };
}

async function callOrder(client: SupabaseClient, args: ReturnType<typeof orderArgs>) {
  const result = await client.rpc('place_order', args);
  if (result.error) throw new Error(errorText(result.error));
  return result.data as Record<string, unknown>;
}

function countFulfilled<T>(results: PromiseSettledResult<T>[]) {
  return results.filter((r) => r.status === 'fulfilled').length;
}

function countRejected<T>(results: PromiseSettledResult<T>[]) {
  return results.filter((r) => r.status === 'rejected').length;
}

function settledResultsText<T>(results: PromiseSettledResult<T>[]) {
  return JSON.stringify(results.map((result) => result.status === 'fulfilled'
    ? { status: result.status, value: result.value }
    : {
        status: result.status,
        reason: result.reason instanceof Error
          ? { name: result.reason.name, message: result.reason.message, stack: result.reason.stack }
          : String(result.reason),
      }));
}

const evidence: Record<string, unknown> = {
  runtime: 'local_supabase',
  connections: {},
};

async function main() {
  console.log('DATABASE_RUNTIME_EVIDENCE_BEGIN');
  console.log(JSON.stringify({ runtime: url, production_credentials_used: false }));

  const sellerA = await createSeller('seller-a');
  const sellerB = await createSeller('seller-b');
  const shopA = await createShop(sellerA.id, 'starter', 'seller-a');
  const shopB = await createShop(sellerB.id, 'starter', 'seller-b');
  await setEntitlement(shopA.id, 'starter', 60);
  await setEntitlement(shopB.id, 'starter', 60);
  const productA = await createProduct(shopA.id, 'seller-a');
  const productB = await createProduct(shopB.id, 'seller-b');

  const paymentAccounts = ok(await service.from('payment_accounts').insert([
    {
      shop_id: shopA.id,
      provider: 'kpay',
      account_name: 'Seller A',
      phone: '091111111',
      is_active: true,
    },
    {
      shop_id: shopB.id,
      provider: 'wave',
      account_name: 'Seller B',
      phone: '092222222',
      is_active: true,
    },
  ]).select('id,shop_id'), 'seed payment accounts');
  const paymentAccountA = paymentAccounts.find((row) => row.shop_id === shopA.id)!;
  const paymentAccountB = paymentAccounts.find((row) => row.shop_id === shopB.id)!;

  const shippingZones = ok(await service.from('shipping_zones').insert([
    {shop_id: shopA.id, region: 'Yangon', township: 'Ahlone', fee: 2500},
    {shop_id: shopB.id, region: 'Yangon', township: 'Bahan', fee: 3000},
  ]).select('id,shop_id'), 'seed shipping zones');
  const shippingZoneA = shippingZones.find((row) => row.shop_id === shopA.id)!;
  const shippingZoneB = shippingZones.find((row) => row.shop_id === shopB.id)!;

  // Task 2: platform suspension is independent from seller operational intent.
  {
    const suspended = await service.from('shops').update({ platform_suspended: true }).eq('id', shopA.id).select('id,is_active,seller_is_active,platform_suspended').single();
    assert.equal(suspended.error, null, errorText(suspended.error));
    assert.equal(suspended.data?.is_active, false);
    assert.equal(suspended.data?.seller_is_active, true);
    assert.equal(suspended.data?.platform_suspended, true);

    const bypassPlatformField = await sellerA.client.from('shops').update({ platform_suspended: false }).eq('id', shopA.id).select('id');
    assert.ok(bypassPlatformField.error || bypassPlatformField.data?.length === 0, 'seller cleared platform suspension');

    const legacyOpenAttempt = await sellerA.client.from('shops').update({ is_active: true }).eq('id', shopA.id).select('is_active,seller_is_active,platform_suspended').single();
    assert.equal(legacyOpenAttempt.error, null, errorText(legacyOpenAttempt.error));
    assert.equal(legacyOpenAttempt.data?.is_active, false, 'legacy seller open bypassed platform suspension');
    assert.equal(legacyOpenAttempt.data?.platform_suspended, true);

    const anonSuspendedShop = await anon.from('buyer_public_shops').select('id').eq('id', shopA.id);
    assert.equal(anonSuspendedShop.error, null, errorText(anonSuspendedShop.error));
    assert.deepEqual(anonSuspendedShop.data, [], 'anonymous buyer could read a platform-suspended shop');

    const sellerClose = await sellerA.client.from('shops').update({ seller_is_active: false }).eq('id', shopA.id).select('is_active,seller_is_active,platform_suspended').single();
    assert.equal(sellerClose.error, null, errorText(sellerClose.error));
    assert.equal(sellerClose.data?.is_active, false);
    assert.equal(sellerClose.data?.seller_is_active, false);
    assert.equal(sellerClose.data?.platform_suspended, true);

    const unsuspendedClosed = ok(
      await service.from('shops').update({ platform_suspended: false }).eq('id', shopA.id).select('is_active,seller_is_active,platform_suspended').single(),
      'unsuspend seller-closed shop',
    );
    assert.equal(unsuspendedClosed.platform_suspended, false);
    assert.equal(unsuspendedClosed.seller_is_active, false);
    assert.equal(unsuspendedClosed.is_active, false, 'unsuspend erased seller close intent');

    const sellerOpen = await sellerA.client.from('shops').update({ seller_is_active: true }).eq('id', shopA.id).select('is_active,seller_is_active,platform_suspended').single();
    assert.equal(sellerOpen.error, null, errorText(sellerOpen.error));
    assert.equal(sellerOpen.data?.seller_is_active, true);
    assert.equal(sellerOpen.data?.platform_suspended, false);
    assert.equal(sellerOpen.data?.is_active, true);

    evidence.platform_suspension_bypass = 'PASS';
    evidence.seller_operational_state = 'PASS';
  }

  // Task 2: a seller cannot delete the lifecycle root and cascade away quota,
  // entitlements, or ledger history before recreating a fresh trial.
  {
    const lifecycleSeller = await createSeller('lifecycle-delete');
    const lifecycleShop = await createShop(lifecycleSeller.id, 'free_trial', 'lifecycle-delete');
    await setEntitlement(lifecycleShop.id, 'free_trial', 20, 7, 3);
    const seededLedger = await service.from('entitlement_ledger').insert({
      shop_id: lifecycleShop.id,
      event_type: 'adjust',
      monthly_delta: 0,
      purchased_delta: 0,
      source_type: 'manual',
      source_id: `task2-${randomUUID()}`,
      note: 'task2 lifecycle history',
    });
    assert.equal(seededLedger.error, null, errorText(seededLedger.error));

    const deletion = await lifecycleSeller.client.from('shops').delete().eq('id', lifecycleShop.id).select('id');
    assert.equal(deletion.error, null, errorText(deletion.error));
    assert.deepEqual(deletion.data, [], 'seller deleted own shop lifecycle row');

    const preservedShop = await service.from('shops').select('id').eq('id', lifecycleShop.id).maybeSingle();
    assert.equal(preservedShop.error, null, errorText(preservedShop.error));
    assert.ok(preservedShop.data, 'shop lifecycle row was deleted');

    const ent = ok(
      await service.from('shop_entitlements').select('monthly_used,purchased_balance').eq('shop_id', lifecycleShop.id).single(),
      'preserved lifecycle entitlement',
    );
    assert.equal(ent.monthly_used, 7);
    assert.equal(ent.purchased_balance, 3);

    const ledger = await service.from('entitlement_ledger').select('id').eq('shop_id', lifecycleShop.id);
    assert.equal(ledger.error, null, errorText(ledger.error));
    assert.equal(ledger.data?.length, 2, 'lifecycle ledger history was erased');

    const recreate = await lifecycleSeller.client.from('shops').insert({
      owner_id: lifecycleSeller.id,
      slug: `rt-recreated-${randomUUID().slice(0, 8)}`,
      name: 'Lifecycle Recreated',
    }).select('id');
    assert.ok(recreate.error, 'seller recreated a second lifecycle after blocked delete');

    evidence.seller_shop_delete_blocked = 'PASS';
    evidence.lifecycle_history_preserved = 'PASS';
    evidence.delete_recreate_trial_reset_blocked = 'PASS';
  }

  // RLS SELECT: authenticated sellers keep owner-scoped base-table reads,
  // while anonymous buyers use narrow storefront projections only.
  {
    for (const [label, ownQuery, crossQuery] of [
      [
        'shops',
        sellerA.client.from('shops').select('id').eq('id', shopA.id),
        sellerA.client.from('shops').select('id').eq('id', shopB.id),
      ],
      [
        'products',
        sellerA.client.from('products').select('id').eq('id', productA.id),
        sellerA.client.from('products').select('id').eq('id', productB.id),
      ],
      [
        'payment_accounts',
        sellerA.client.from('payment_accounts').select('id').eq('id', paymentAccountA.id),
        sellerA.client.from('payment_accounts').select('id').eq('id', paymentAccountB.id),
      ],
      [
        'shipping_zones',
        sellerA.client.from('shipping_zones').select('id').eq('id', shippingZoneA.id),
        sellerA.client.from('shipping_zones').select('id').eq('id', shippingZoneB.id),
      ],
    ] as const) {
      const own = await ownQuery;
      assert.equal(own.error, null, `${label} owner read: ${errorText(own.error)}`);
      assert.equal(own.data?.length, 1, `${label} owner row missing`);

      const cross = await crossQuery;
      assert.equal(cross.error, null, `${label} cross-tenant read: ${errorText(cross.error)}`);
      assert.deepEqual(cross.data, [], `${label} leaked cross-tenant row`);
    }

    for (const table of ['shops', 'products', 'payment_accounts', 'shipping_zones'] as const) {
      const direct = await anon.from(table).select('*').limit(1);
      assert.ok(direct.error, `${table} remained directly readable by anon`);
      assert.match(errorText(direct.error), /permission denied|42501/i);
    }

    const publicShop = await anon.from('buyer_public_shops')
      .select('id,slug,name,logo_url,default_delivery_fee,delivery_service,origin_region,origin_township,theme')
      .eq('id', shopB.id)
      .single();
    assert.equal(publicShop.error, null, errorText(publicShop.error));
    assert.equal(publicShop.data?.id, shopB.id);

    for (const forbidden of ['owner_id', 'plan', 'phone', 'created_at', 'updated_at']) {
      const leaked = await anon.from('buyer_public_shops').select(forbidden).eq('id', shopB.id);
      assert.ok(leaked.error, `buyer_public_shops unexpectedly exposes ${forbidden}`);
    }

    const publicProduct = await anon.from('buyer_public_products')
      .select('id,shop_id,name,price,stock,status,images')
      .eq('id', productB.id)
      .single();
    assert.equal(publicProduct.error, null, errorText(publicProduct.error));
    assert.equal(publicProduct.data?.id, productB.id);
    for (const forbidden of ['item_code', 'updated_at']) {
      const productInternal = await anon.from('buyer_public_products').select(forbidden).eq('id', productB.id);
      assert.ok(productInternal.error, `buyer_public_products unexpectedly exposes ${forbidden}`);
    }

    const publicPayment = await anon.from('buyer_public_payment_accounts')
      .select('shop_id,provider,account_name,phone')
      .eq('shop_id', shopB.id)
      .single();
    assert.equal(publicPayment.error, null, errorText(publicPayment.error));
    const paymentInternal = await anon.from('buyer_public_payment_accounts').select('id,is_active,created_at').eq('shop_id', shopB.id);
    assert.ok(paymentInternal.error, 'buyer_public_payment_accounts exposes internal columns');

    const publicZone = await anon.from('buyer_public_shipping_zones')
      .select('shop_id,region,township,fee')
      .eq('shop_id', shopB.id)
      .single();
    assert.equal(publicZone.error, null, errorText(publicZone.error));
    const zoneInternal = await anon.from('buyer_public_shipping_zones').select('id,created_at').eq('shop_id', shopB.id);
    assert.ok(zoneInternal.error, 'buyer_public_shipping_zones exposes internal columns');

    evidence.storefront_rls_reads = {
      anon_base_tables: 'BLOCKED',
      buyer_safe_views: 'PASS',
      private_shop_fields: 'BLOCKED',
      owner_rows: 'PASS',
      authenticated_cross_tenant_rows: 'PASS',
    };
  }

  // Cross-tenant INSERT/UPDATE/DELETE on owner-scoped rows.
  {
    await expectBlocked(
      sellerA.client.from('products').insert({
        shop_id: shopB.id,
        name: 'Cross Tenant Insert',
        price: 1000,
        stock: 1,
        status: 'active',
      }).select(),
      'cross-tenant product insert',
    );

    const update = await sellerA.client.from('products').update({ name: 'HACKED' }).eq('id', productB.id).select('id,name');
    assert.equal(update.error, null, errorText(update.error));
    assert.deepEqual(update.data, []);

    const deletion = await sellerA.client.from('products').delete().eq('id', productB.id).select('id');
    assert.equal(deletion.error, null, errorText(deletion.error));
    assert.deepEqual(deletion.data, []);

    const preserved = ok(
      await service.from('products').select('name').eq('id', productB.id).single(),
      'verify cross-tenant target preserved',
    );
    assert.notEqual(preserved.name, 'HACKED');
    evidence.cross_tenant_insert = 'PASS';
    evidence.cross_tenant_update = 'PASS';
    evidence.cross_tenant_delete = 'PASS';
  }

  // Anonymous buyer boundary: public catalog yes; private seller/order tables no direct writes.
  {
    const publicProduct = await anon.from('buyer_public_products').select('id').eq('id', productA.id);
    assert.equal(publicProduct.error, null, errorText(publicProduct.error));
    assert.equal(publicProduct.data?.length, 1);

    const privateOrders = await anon.from('orders').select('id').eq('shop_id', shopA.id);
    assert.equal(privateOrders.error, null, errorText(privateOrders.error));
    assert.deepEqual(privateOrders.data, []);

    await expectBlocked(
      anon.from('orders').insert({
        shop_id: shopA.id,
        order_no: `FORGED-${Date.now()}`,
        customer_name: 'Anon',
        customer_phone: '099999999',
        payment_method: 'cod',
      }).select(),
      'anonymous direct order insert',
    );
    evidence.anonymous_boundary = 'PASS';
  }

  // Authoritative pricing: RPC ignores client pricing because only product_id + qty cross the boundary.
  {
    const pricingProduct = await createProduct(shopA.id, 'pricing', {
      price: 15000,
      promo_price: 9000,
      is_promotion: true,
      stock: 5,
    });
    const result = await callOrder(
      apiClient(anonKey!, '198.51.100.31'),
      orderArgs(shopA.slug, pricingProduct.id, randomUUID(), '0900000031'),
    );
    assert.equal(result.item_total, 9000);
    const order = ok(
      await service.from('orders').select('id').eq('order_no', result.order_no).single(),
      'authoritative pricing order',
    );
    const item = ok(
      await service.from('order_items').select('unit_price,qty').eq('order_id', order.id).single(),
      'authoritative pricing order item',
    );
    assert.equal(item.unit_price, 9000);
    evidence.authoritative_pricing = 'PASS';
  }


  // Task 5 / F3: buyer-visible quote and persisted order share one authoritative
  // pricing source. Cover custom exact/default, Ninja Van available/unavailable,
  // stale quote rejection, and successful confirmation of the refreshed quote.
  {
    const seller = await createSeller('task5-quote');
    const shop = await createShop(seller.id, 'starter', 'task5-quote');
    await setEntitlement(shop.id, 'starter', 60, 0, 0);
    const product = await createProduct(shop.id, 'task5-quote', {price: 7000, stock: 5});
    const buyer = apiClient(anonKey!, '198.51.100.41');

    const zoneSeed = await service.from('shipping_zones').insert({
      shop_id: shop.id,
      region: 'Yangon',
      township: 'Hlaing',
      fee: 1800,
    });
    assert.equal(zoneSeed.error, null, errorText(zoneSeed.error));

    const customExact = await buyer.rpc('quote_order', {
      p_shop_slug: shop.slug,
      p_region: 'Yangon',
      p_township: 'Hlaing',
      p_items: [{product_id: product.id, qty: 1}],
    });
    assert.equal(customExact.error, null, errorText(customExact.error));
    assert.equal((customExact.data as Record<string, unknown>).item_total, 7000);
    assert.equal((customExact.data as Record<string, unknown>).delivery_fee, 1800);
    assert.equal((customExact.data as Record<string, unknown>).grand_total, 8800);

    const customDefault = await buyer.rpc('quote_order', {
      p_shop_slug: shop.slug,
      p_region: 'Yangon',
      p_township: 'Runtime',
      p_items: [{product_id: product.id, qty: 1}],
    });
    assert.equal(customDefault.error, null, errorText(customDefault.error));
    assert.equal((customDefault.data as Record<string, unknown>).delivery_fee, 2500);

    const changedProduct = await service.from('products')
      .update({price: 8000})
      .eq('id', product.id);
    assert.equal(changedProduct.error, null, errorText(changedProduct.error));

    const staleKey = randomUUID();
    const stale = await buyer.rpc('place_order', {
      ...orderArgs(shop.slug, product.id, staleKey, '0900000041'),
      p_region: 'Yangon',
      p_township: 'Hlaing',
      p_expected_item_total: 7000,
      p_expected_delivery_fee: 1800,
    });
    assert.ok(stale.error, 'stale checkout quote unexpectedly created an order');
    assert.match(errorText(stale.error), /quote_stale/);

    const afterStaleProduct = ok(
      await service.from('products').select('stock').eq('id', product.id).single(),
      'task5 stock after stale quote',
    );
    const afterStaleEnt = ok(
      await service.from('shop_entitlements').select('monthly_used').eq('shop_id', shop.id).single(),
      'task5 entitlement after stale quote',
    );
    assert.equal(afterStaleProduct.stock, 5);
    assert.equal(afterStaleEnt.monthly_used, 0);

    const fresh = await buyer.rpc('quote_order', {
      p_shop_slug: shop.slug,
      p_region: 'Yangon',
      p_township: 'Hlaing',
      p_items: [{product_id: product.id, qty: 1}],
    });
    assert.equal(fresh.error, null, errorText(fresh.error));
    const freshQuote = fresh.data as Record<string, number>;
    assert.equal(freshQuote.item_total, 8000);
    assert.equal(freshQuote.delivery_fee, 1800);
    assert.equal(freshQuote.grand_total, 9800);

    const confirmed = await buyer.rpc('place_order', {
      ...orderArgs(shop.slug, product.id, staleKey, '0900000041'),
      p_region: 'Yangon',
      p_township: 'Hlaing',
      p_expected_item_total: freshQuote.item_total,
      p_expected_delivery_fee: freshQuote.delivery_fee,
    });
    assert.equal(confirmed.error, null, errorText(confirmed.error));
    const confirmedOrder = confirmed.data as Record<string, unknown>;
    assert.equal(confirmedOrder.item_total, freshQuote.item_total);
    assert.equal(confirmedOrder.delivery_fee, freshQuote.delivery_fee);
    assert.equal(confirmedOrder.grand_total, freshQuote.grand_total);
    const persisted = ok(
      await service.from('orders')
        .select('item_total,delivery_fee,grand_total')
        .eq('order_no', confirmedOrder.order_no)
        .single(),
      'task5 persisted confirmed order',
    );
    assert.equal(persisted.item_total, freshQuote.item_total);
    assert.equal(persisted.delivery_fee, freshQuote.delivery_fee);
    assert.equal(persisted.grand_total, freshQuote.grand_total);

    const ninjaSeller = await createSeller('task5-ninja');
    const ninjaShop = await createShop(ninjaSeller.id, 'starter', 'task5-ninja');
    await setEntitlement(ninjaShop.id, 'starter', 60, 0, 0);
    const ninjaProduct = await createProduct(ninjaShop.id, 'task5-ninja', {price: 5000, stock: 2});
    const ninjaConfig = await service.from('shops').update({
      delivery_service: 'ninjavan',
      origin_region: 'Yangon',
      origin_township: 'Insein',
    }).eq('id', ninjaShop.id);
    assert.equal(ninjaConfig.error, null, errorText(ninjaConfig.error));
    const ninjaRate = await service.from('ninjavan_rates').insert({
      origin_township: 'Insein',
      destination_region: 'Yangon',
      destination_township: 'Bahan',
      fee: 4000,
      source_label: 'runtime task5',
      is_active: true,
    });
    assert.equal(ninjaRate.error, null, errorText(ninjaRate.error));

    const ninjaQuote = await buyer.rpc('quote_order', {
      p_shop_slug: ninjaShop.slug,
      p_region: 'Yangon',
      p_township: 'Bahan',
      p_items: [{product_id: ninjaProduct.id, qty: 1}],
    });
    assert.equal(ninjaQuote.error, null, errorText(ninjaQuote.error));
    assert.equal((ninjaQuote.data as Record<string, unknown>).delivery_fee, 4000);

    const unavailable = await buyer.rpc('quote_order', {
      p_shop_slug: ninjaShop.slug,
      p_region: 'Yangon',
      p_township: 'Hlaing',
      p_items: [{product_id: ninjaProduct.id, qty: 1}],
    });
    assert.ok(unavailable.error, 'unavailable Ninja Van route returned a misleading quote');
    assert.match(errorText(unavailable.error), /ninjavan_route_unavailable/);

    evidence.authoritative_checkout_quote = {
      custom_zone: 'PASS',
      custom_default: 'PASS',
      ninjavan_route: 'PASS',
      ninjavan_unavailable: 'PASS',
      stale_quote_no_mutation: 'PASS',
      refreshed_quote_persisted_total: 'PASS',
    };
  }

  // Same idempotency key: independent API clients hit PostgREST simultaneously.
  {
    const raceProduct = await createProduct(shopA.id, 'idem-race', { stock: 4 });
    const key = randomUUID();
    const before = ok(await service.from('shop_entitlements').select('monthly_used').eq('shop_id', shopA.id).single(), 'idem before');
    const clients = [apiClient(anonKey!, '198.51.100.41'), apiClient(anonKey!, '198.51.100.42')];
    const results = await race(clients.map((client) => () =>
      callOrder(client, orderArgs(shopA.slug, raceProduct.id, key, '0900000041')),
    ));
    assert.equal(countFulfilled(results), 2, settledResultsText(results));
    const orders = ok(await service.from('orders').select('id').eq('shop_id', shopA.id).eq('idempotency_key', key), 'idem orders');
    assert.equal(orders.length, 1);
    const after = ok(await service.from('shop_entitlements').select('monthly_used').eq('shop_id', shopA.id).single(), 'idem after');
    assert.equal(after.monthly_used, before.monthly_used + 1);
    const conflict = await clients[0].rpc('place_order', orderArgs(shopA.slug, raceProduct.id, key, '0900000042'));
    assert.match(errorText(conflict.error), /idempotency_key_conflict/);
    evidence.connections = { ...(evidence.connections as object), idempotency: 2 };
    evidence.order_idempotency_concurrency = 'PASS';
  }

  // Unknown-result retry: discard first response and retry exact key; result remains single-order/single-consume.
  {
    const retryProduct = await createProduct(shopA.id, 'unknown-retry', { stock: 3 });
    const key = randomUUID();
    const before = ok(await service.from('shop_entitlements').select('monthly_used').eq('shop_id', shopA.id).single(), 'retry before');
    await callOrder(apiClient(anonKey!, '198.51.100.51'), orderArgs(shopA.slug, retryProduct.id, key, '0900000051'));
    const retry = await callOrder(apiClient(anonKey!, '198.51.100.52'), orderArgs(shopA.slug, retryProduct.id, key, '0900000051'));
    assert.ok(retry.order_no);
    const orders = ok(await service.from('orders').select('id').eq('shop_id', shopA.id).eq('idempotency_key', key), 'retry orders');
    assert.equal(orders.length, 1);
    const after = ok(await service.from('shop_entitlements').select('monthly_used').eq('shop_id', shopA.id).single(), 'retry after');
    assert.equal(after.monthly_used, before.monthly_used + 1);
    evidence.unknown_result_retry = 'PASS';
  }

  // Final stock race: stock=1, two different order keys -> exactly one successful order.
  {
    const stockShop = await createShop(sellerA.id, 'starter', 'stock-race').catch(() => null);
    // one-shop-per-owner is enforced; use Seller B's existing shop with isolated fixture reset.
    const targetShop = stockShop ?? shopB;
    await setEntitlement(targetShop.id, 'starter', 60, 0, 0);
    const stockProduct = await createProduct(targetShop.id, 'stock-race', { stock: 1 });
    const clients = [apiClient(anonKey!, '198.51.100.61'), apiClient(anonKey!, '198.51.100.62')];
    const results = await race(clients.map((client, index) => () =>
      callOrder(client, orderArgs(targetShop.slug, stockProduct.id, randomUUID(), `090000006${index}`)),
    ));
    assert.equal(countFulfilled(results), 1, JSON.stringify(results));
    assert.equal(countRejected(results), 1, JSON.stringify(results));
    const product = ok(await service.from('products').select('stock').eq('id', stockProduct.id).single(), 'stock race final');
    assert.equal(product.stock, 0);
    const ent = ok(await service.from('shop_entitlements').select('monthly_used').eq('shop_id', targetShop.id).single(), 'stock race ent');
    assert.equal(ent.monthly_used, 1);
    evidence.connections = { ...(evidence.connections as object), stock_race: 2 };
    evidence.stock_concurrency = 'PASS';
  }

  // Final entitlement race: one remaining quota slot and enough stock -> exactly one success.
  {
    const entSeller = await createSeller('ent-race');
    const entShop = await createShop(entSeller.id, 'starter', 'ent-race');
    await setEntitlement(entShop.id, 'starter', 60, 59, 0);
    const entProduct = await createProduct(entShop.id, 'ent-race', { stock: 4 });
    const clients = [apiClient(anonKey!, '198.51.100.71'), apiClient(anonKey!, '198.51.100.72')];
    const results = await race(clients.map((client, index) => () =>
      callOrder(client, orderArgs(entShop.slug, entProduct.id, randomUUID(), `090000007${index}`)),
    ));
    assert.equal(countFulfilled(results), 1, JSON.stringify(results));
    assert.equal(countRejected(results), 1, JSON.stringify(results));
    const ent = ok(await service.from('shop_entitlements').select('monthly_used').eq('shop_id', entShop.id).single(), 'ent race final');
    assert.equal(ent.monthly_used, 60);
    const product = ok(await service.from('products').select('stock').eq('id', entProduct.id).single(), 'ent race stock');
    assert.equal(product.stock, 3);
    evidence.connections = { ...(evidence.connections as object), entitlement_race: 2 };
    evidence.entitlement_concurrency = 'PASS';
  }

  // RPC transaction rollback: first line would consume stock, second line fails. Nothing persists.
  {
    const rollSeller = await createSeller('rollback');
    const rollShop = await createShop(rollSeller.id, 'starter', 'rollback');
    await setEntitlement(rollShop.id, 'starter', 60, 0, 0);
    const good = await createProduct(rollShop.id, 'rollback-good', { stock: 2 });
    const bad = await createProduct(rollShop.id, 'rollback-bad', { stock: 0 });
    const key = randomUUID();
    const client = apiClient(anonKey!, '198.51.100.81');
    const result = await client.rpc('place_order', {
      ...orderArgs(rollShop.slug, good.id, key, '0900000081'),
      p_items: [
        { product_id: good.id, qty: 1 },
        { product_id: bad.id, qty: 1 },
      ],
    });
    assert.ok(result.error, 'rollback fixture unexpectedly succeeded');
    const orders = ok(await service.from('orders').select('id').eq('shop_id', rollShop.id).eq('idempotency_key', key), 'rollback orders');
    assert.equal(orders.length, 0);
    const goodAfter = ok(await service.from('products').select('stock').eq('id', good.id).single(), 'rollback stock');
    assert.equal(goodAfter.stock, 2);
    const ent = ok(await service.from('shop_entitlements').select('monthly_used').eq('shop_id', rollShop.id).single(), 'rollback entitlement');
    assert.equal(ent.monthly_used, 0);
    evidence.transaction_rollback = 'PASS';
  }

  // I0 normalized variants: both RPC overloads must enforce tenant identity,
  // variant price/stock, and a single successful purchase of the final unit.
  // All fixtures use fresh local-only shops, independent of previous quota tests.
  for (const overload of ['base', 'quote'] as const) {
    const seller = await createSeller(`baseline-variants-${overload}`);
    const shop = await createShop(seller.id, 'starter', `baseline-variants-${overload}`);
    await setEntitlement(shop.id, 'starter', 60);
    const foreignSeller = await createSeller(`baseline-foreign-${overload}`);
    const foreignShop = await createShop(foreignSeller.id, 'starter', `baseline-foreign-${overload}`);
    const product = await createProduct(shop.id, `baseline-variants-${overload}`, {stock: 0, price: 15000, is_promotion: false});
    const foreignProduct = await createProduct(foreignShop.id, `baseline-foreign-${overload}`, {stock: 0});
    const seeded = ok(await service.from('product_variants').insert([
      {shop_id: shop.id, product_id: product.id, name: 'Final variant', sku: `FINAL-${randomUUID()}`, price: 17000, stock: 1, status: 'active'},
      {shop_id: shop.id, product_id: product.id, name: 'Other variant', sku: `OTHER-${randomUUID()}`, price: 18000, stock: 5, status: 'active'},
      {shop_id: shop.id, product_id: product.id, name: 'Hidden variant', sku: `HIDDEN-${randomUUID()}`, stock: 9, status: 'hidden'},
      {shop_id: foreignShop.id, product_id: foreignProduct.id, name: 'Foreign variant', sku: `FOREIGN-${randomUUID()}`, stock: 2, status: 'active'},
    ]).select('id,shop_id,product_id,name,sku,stock,status'), 'I0 seed variants');
    const final = seeded.find(v => v.product_id === product.id && v.stock === 1)!;
    const other = seeded.find(v => v.product_id === product.id && v.stock === 5)!;
    const hidden = seeded.find(v => v.product_id === product.id && v.status === 'hidden')!;
    const foreign = seeded.find(v => v.product_id === foreignProduct.id)!;
    assert.ok(final && other && hidden && foreign);
    const ownerRows = ok(await seller.client.from('product_variants').select('id,shop_id').in('id', seeded.map(v => v.id)), 'I0 owner variant rows');
    assert.deepEqual(ownerRows.map(v => v.id).sort(), [final.id, other.id, hidden.id].sort());
    await expectBlocked(foreignSeller.client.from('product_variants').select('id').eq('id', final.id), 'I0 cross-tenant variant read');
    const buyer = apiClient(anonKey!, '198.51.100.210');
    await expectBlocked(buyer.from('product_variants').select('id').eq('product_id', product.id), 'I0 anonymous base variant read');
    const publicRows = ok(await buyer.from('buyer_public_product_variants').select('id').eq('shop_id', shop.id).eq('product_id', product.id), 'I0 buyer-safe projection');
    assert.deepEqual(publicRows.map(v => v.id).sort(), [final.id, other.id].sort());
    const initialStock = ok(await service.from('products').select('stock').eq('id', product.id).single(), 'I0 initial active stock');
    assert.equal(initialStock.stock, 6);
    const quoteArgs = {p_shop_slug: shop.slug, p_region: 'Yangon', p_township: 'Runtime'};
    const missing = await buyer.rpc('quote_order', {...quoteArgs, p_items: [{product_id: product.id, qty: 1}]});
    assert.match(errorText(missing.error), /variant_required/);
    const foreignQuote = await buyer.rpc('quote_order', {...quoteArgs, p_items: [{product_id: product.id, variant_id: foreign.id, qty: 1}]});
    assert.match(errorText(foreignQuote.error), /variant_unavailable/);
    const items = [{product_id: product.id, variant_id: final.id, qty: 1}];
    const quote = ok(await buyer.rpc('quote_order', {...quoteArgs, p_items: items}), 'I0 authoritative variant quote') as Record<string, number>;
    assert.equal(Number(quote.item_total), 17000);
    const clients = [apiClient(anonKey!, '198.51.100.211'), apiClient(anonKey!, '198.51.100.212')];
    const results = await race(clients.map((client, i) => async () => {
      const args = {...orderArgs(shop.slug, product.id, randomUUID(), `090000021${i}`), p_items: items};
      const accepted = overload === 'quote' ? {p_expected_item_total: quote.item_total, p_expected_delivery_fee: quote.delivery_fee} : {};
      const placed = await client.rpc('place_order', {...args, ...accepted});
      if (placed.error) throw new Error(errorText(placed.error));
      return placed.data as Record<string, unknown>;
    }));
    assert.equal(countFulfilled(results), 1, settledResultsText(results));
    assert.equal(countRejected(results), 1, settledResultsText(results));
    const stocks = ok(await service.from('product_variants').select('id,stock').in('id', [final.id, other.id, hidden.id]), 'I0 stocks after race');
    assert.equal(stocks.find(v => v.id === final.id)?.stock, 0);
    assert.equal(stocks.find(v => v.id === other.id)?.stock, 5);
    assert.equal(stocks.find(v => v.id === hidden.id)?.stock, 9);
    const parentStock = ok(await service.from('products').select('stock').eq('id', product.id).single(), 'I0 parent stock after race');
    assert.equal(parentStock.stock, 5);
    const ent = ok(await service.from('shop_entitlements').select('monthly_used').eq('shop_id', shop.id).single(), 'I0 variant order entitlement');
    assert.equal(ent.monthly_used, 1);
    const lines = ok(await service.from('order_items').select('order_id,variant_id,variant_name,variant_sku,unit_price,qty').eq('variant_id', final.id), 'I0 purchased variant snapshot');
    assert.equal(lines.length, 1);
    assert.equal(lines[0].variant_name, final.name);
    assert.equal(lines[0].variant_sku, final.sku);
    assert.equal(Number(lines[0].unit_price), 17000);
    assert.equal(lines[0].qty, 1);
    const ledger = ok(await service.from('entitlement_ledger').select('id').eq('order_id', lines[0].order_id).eq('event_type', 'consume_order'), 'I0 variant consumption ledger');
    assert.equal(ledger.length, 1);
    const invalid = await seller.client.rpc('save_product_with_variants', {
      p_product_id: product.id, p_product: {price: 16000}, p_variants: [{name: '', stock: 1}],
    });
    assert.match(errorText(invalid.error), /invalid_variant/);
    const afterInvalid = ok(await service.from('products').select('price,stock').eq('id', product.id).single(), 'I0 failed replacement rollback');
    assert.equal(Number(afterInvalid.price), 15000);
    assert.equal(afterInvalid.stock, 5);
    const replaced = ok(await seller.client.rpc('replace_product_variants', {
      p_product_id: product.id,
      p_variants: [{id: other.id, sku: other.sku, name: 'Other updated', price: 18000, stock: 5, status: 'active'}],
    }), 'I0 catalog replacement after purchase');
    assert.equal(replaced.length, 1);
    const snapshot = ok(await service.from('order_items').select('variant_id,variant_name,variant_sku').eq('order_id', lines[0].order_id).single(), 'I0 immutable order snapshot');
    assert.deepEqual(snapshot, {variant_id: final.id, variant_name: final.name, variant_sku: final.sku});
    const order = ok(await service.from('orders').select('order_no,customer_phone').eq('id', lines[0].order_id).single(), 'I0 order lookup fixture');
    const lookup = ok(await service.rpc('lookup_order', {p_shop_slug: shop.slug, p_order_no: order.order_no, p_phone: order.customer_phone}), 'I0 buyer variant lookup') as Record<string, any>;
    assert.equal(lookup.items[0].variantId, final.id);
    assert.equal(lookup.items[0].variantName, final.name);
  }
  evidence.baseline_variant_both_overloads = 'PASS';

  // A seller editing an old stock snapshot must not undo a buyer purchase.
  {
    const seller = await createSeller('baseline-editor-revision');
    const shop = await createShop(seller.id, 'starter', 'baseline-editor-revision');
    await setEntitlement(shop.id, 'starter', 60);
    const product = await createProduct(shop.id, 'baseline-editor-revision', {stock: 0});
    const variant = ok(await service.from('product_variants').insert({
      shop_id: shop.id, product_id: product.id, name: 'Editor variant', stock: 3, status: 'active',
    }).select('id,name,stock').single(), 'seed editor variant');
    const before = ok(await service.from('products').select('updated_at,stock').eq('id', product.id).single(), 'editor opening revision');
    assert.equal(before.stock, 3);
    await callOrder(apiClient(anonKey!, '198.51.100.218'), {
      ...orderArgs(shop.slug, product.id, randomUUID(), '0900000218'),
      p_items: [{product_id: product.id, variant_id: variant.id, qty: 1}],
    });
    const stale = await seller.client.rpc('save_product_with_variants', {
      p_product_id: product.id, p_product: {name: 'Stale edit', expected_updated_at: before.updated_at},
      p_variants: [variant],
    });
    const afterStale = ok(await service.from('products').select('name,updated_at,stock').eq('id', product.id).single(), 'after stale edit');
    const direct = await seller.client.rpc('save_product_with_variants', {
      p_product_id: product.id, p_product: {stock: 99}, p_variants: null,
    });
    const afterDirect = ok(await service.from('products').select('updated_at,stock').eq('id', product.id).single(), 'after parent-only stock write');
    const converted = ok(await seller.client.rpc('save_product_with_variants', {
      p_product_id: product.id, p_product: {stock: 7, expected_updated_at: afterDirect.updated_at}, p_variants: [],
    }), 'convert variant product to simple stock') as Record<string, unknown>;
    const final = ok(await service.from('products').select('stock').eq('id', product.id).single(), 'converted simple stock');
    const remaining = ok(await service.from('product_variants').select('id').eq('product_id', product.id), 'remaining variants');
    assert.match(errorText(stale.error), /product_revision_conflict/);
    assert.equal(afterStale.name, product.name);
    assert.equal(afterStale.stock, 2);
    assert.match(errorText(direct.error), /variant_stock_managed/);
    assert.equal(afterDirect.stock, 2);
    assert.equal(Number(converted.stock), 7);
    assert.equal(final.stock, 7);
    assert.equal(remaining.length, 0);
    evidence.baseline_variant_edit_revision_and_conversion = 'PASS';
  }

  // Task 9: final quota slot with the same key must resolve to one stable order.
  // Repeating the concurrent request exercises the lock-order regression rather
  // than treating a single green race as proof that the path is safe.
  for (let attempt = 1; attempt <= 12; attempt++) {
    const seller = await createSeller(`task9-same-key-final-slot-${attempt}`);
    const shop = await createShop(seller.id, 'starter', `task9-same-key-final-slot-${attempt}`);
    await setEntitlement(shop.id, 'starter', 60, 59, 0);
    const product = await createProduct(shop.id, `task9-same-key-final-slot-${attempt}`, { stock: 4, price: 10000 });
    const buyer = apiClient(anonKey!, '198.51.100.131');
    const quote = await buyer.rpc('quote_order', {
      p_shop_slug: shop.slug,
      p_region: 'Yangon',
      p_township: 'Runtime',
      p_items: [{ product_id: product.id, qty: 1 }],
    });
    assert.equal(quote.error, null, errorText(quote.error));
    const totals = quote.data as Record<string, number>;
    const key = randomUUID();
    const clients = [apiClient(anonKey!, `192.0.2.${attempt * 2}`), apiClient(anonKey!, `192.0.2.${attempt * 2 + 1}`)];
    const results = await race(clients.map((client) => async () => {
      const response = await client.rpc('place_order', {
        ...orderArgs(shop.slug, product.id, key, '0900000131'),
        p_expected_item_total: totals.item_total,
        p_expected_delivery_fee: totals.delivery_fee,
      });
      if (response.error) throw new Error(errorText(response.error));
      return response.data as Record<string, unknown>;
    }));
    assert.equal(countFulfilled(results), 2, JSON.stringify(results));
    const fulfilled = results.filter((r): r is PromiseFulfilledResult<Record<string, unknown>> => r.status === 'fulfilled');
    assert.equal(fulfilled[0].value.order_no, fulfilled[1].value.order_no);
    const ent = ok(await service.from('shop_entitlements').select('monthly_used').eq('shop_id', shop.id).single(), 'task9 same-key entitlement');
    assert.equal(ent.monthly_used, 60);
    const rows = ok(await service.from('orders').select('id').eq('shop_id', shop.id).eq('idempotency_key', key), 'task9 same-key orders');
    assert.equal(rows.length, 1);
    const stock = ok(await service.from('products').select('stock').eq('id', product.id).single(), 'quote-wrapper same-key stock');
    assert.equal(stock.stock, 3);
    const ledger = ok(await service.from('entitlement_ledger').select('id').eq('order_id', rows[0].id).eq('event_type', 'consume_order'), 'quote-wrapper same-key ledger');
    assert.equal(ledger.length, 1);
    const conflict = await clients[0].rpc('place_order', {
      ...orderArgs(shop.slug, product.id, key, '0900000139'),
      p_expected_item_total: totals.item_total,
      p_expected_delivery_fee: totals.delivery_fee,
    });
    assert.match(errorText(conflict.error), /idempotency_key_conflict/);
    evidence.task9_same_key_final_slot = { result: 'PASS', repeated_runs: 12 };
  }

  // Base 10-argument RPC: independently racing same-key retries at the final
  // quota slot must return one order, one stock decrement and one quota event.
  // The existing Task 9 tests above cover the 12-argument quote-check wrapper.
  for (let attempt = 1; attempt <= 12; attempt++) {
    const seller = await createSeller(`baseline-base-retry-${attempt}`);
    const shop = await createShop(seller.id, 'starter', `baseline-base-retry-${attempt}`);
    await setEntitlement(shop.id, 'starter', 60, 59, 0);
    const product = await createProduct(shop.id, `baseline-base-retry-${attempt}`, {stock: 4, price: 10000});
    const key = randomUUID();
    const args = orderArgs(shop.slug, product.id, key, '0900000140');
    const clients = [apiClient(anonKey!, `203.0.113.${attempt * 2}`), apiClient(anonKey!, `203.0.113.${attempt * 2 + 1}`)];
    const results = await race(clients.map(client => () => callOrder(client, args)));
    assert.equal(countFulfilled(results), 2, settledResultsText(results));
    const fulfilled = results.filter((r): r is PromiseFulfilledResult<Record<string, unknown>> => r.status === 'fulfilled');
    assert.equal(fulfilled[0].value.order_no, fulfilled[1].value.order_no);
    const orders = ok(await service.from('orders').select('id').eq('shop_id', shop.id).eq('idempotency_key', key), 'base same-key orders');
    assert.equal(orders.length, 1);
    const ent = ok(await service.from('shop_entitlements').select('monthly_used').eq('shop_id', shop.id).single(), 'base same-key entitlement');
    assert.equal(ent.monthly_used, 60);
    const stock = ok(await service.from('products').select('stock').eq('id', product.id).single(), 'base same-key stock');
    assert.equal(stock.stock, 3);
    const ledger = ok(await service.from('entitlement_ledger').select('id').eq('order_id', orders[0].id).eq('event_type', 'consume_order'), 'base same-key ledger');
    assert.equal(ledger.length, 1);
    const conflict = await clients[0].rpc('place_order', {...args, p_customer_phone: '0900000149'});
    assert.match(errorText(conflict.error), /idempotency_key_conflict/);
  }
  evidence.baseline_base_same_key_final_slot = {result: 'PASS', repeated_runs: 12};

  // Task 9: different keys competing for the final slot must not exceed quota.
  {
    const seller = await createSeller('task9-different-key-final-slot');
    const shop = await createShop(seller.id, 'starter', 'task9-different-key-final-slot');
    await setEntitlement(shop.id, 'starter', 60, 59, 0);
    const product = await createProduct(shop.id, 'task9-different-key-final-slot', { stock: 4, price: 10000 });
    const buyer = apiClient(anonKey!, '198.51.100.134');
    const quote = await buyer.rpc('quote_order', {
      p_shop_slug: shop.slug,
      p_region: 'Yangon',
      p_township: 'Runtime',
      p_items: [{ product_id: product.id, qty: 1 }],
    });
    assert.equal(quote.error, null, errorText(quote.error));
    const totals = quote.data as Record<string, number>;
    const clients = [apiClient(anonKey!, '198.51.100.135'), apiClient(anonKey!, '198.51.100.136')];
    const results = await race(clients.map((client, index) => async () => {
      const response = await client.rpc('place_order', {
        ...orderArgs(shop.slug, product.id, randomUUID(), `090000013${5 + index}`),
        p_expected_item_total: totals.item_total,
        p_expected_delivery_fee: totals.delivery_fee,
      });
      if (response.error) throw new Error(errorText(response.error));
      return response.data;
    }));
    assert.equal(countFulfilled(results), 1, JSON.stringify(results));
    assert.equal(countRejected(results), 1, JSON.stringify(results));
    const ent = ok(await service.from('shop_entitlements').select('monthly_used').eq('shop_id', shop.id).single(), 'task9 different-key entitlement');
    assert.equal(ent.monthly_used, 60);
    evidence.task9_different_key_final_slot = 'PASS';
  }

  // Direct anonymous callers must not be able to bypass the first-party trust boundary.
  // The gateway uses a narrow server-only backend credential and forwards the client
  // identity only after api/_client-ip.ts has normalized it.
  {
    const lookupSeller = await createSeller('lookup-rate-limit');
    const lookupShop = await createShop(lookupSeller.id, 'starter', 'lookup-rate-limit');
    await setEntitlement(lookupShop.id, 'starter', 60, 0, 0);
    const lookupProduct = await createProduct(lookupShop.id, 'lookup-rate-limit', { stock: 3 });
    const placed = await callOrder(
      apiClient(anonKey!, '198.51.100.121'),
      orderArgs(lookupShop.slug, lookupProduct.id, randomUUID(), '0900000121'),
    );

    const directAnon = await apiClient(anonKey!, '198.51.100.122').rpc('lookup_order', {
      p_shop_slug: lookupShop.slug,
      p_order_no: placed.order_no,
      p_phone: '0900000121',
    });
    assert.ok(directAnon.error, 'direct anonymous lookup RPC must be denied');
    assert.match(errorText(directAnon.error), /permission denied|42501/i);

    const validGateway = apiClient(serviceKey!, '198.51.100.123');
    const valid = await validGateway.rpc('lookup_order', {
      p_shop_slug: lookupShop.slug,
      p_order_no: placed.order_no,
      p_phone: '0900000121',
    });
    assert.equal(valid.error, null, errorText(valid.error));
    assert.equal((valid.data as Record<string, unknown>).order_no, placed.order_no);

    const attackerGateway = apiClient(serviceKey!, '198.51.100.125');
    for (let i = 0; i < 5; i += 1) {
      const invalid = await attackerGateway.rpc('lookup_order', {
        p_shop_slug: 'x',
        p_order_no: 'bad',
        p_phone: '1',
      });
      assert.equal(invalid.error, null, errorText(invalid.error));
      assert.equal((invalid.data as Record<string, unknown>)?.error, 'invalid_lookup');
    }

    for (let i = 0; i < 25; i += 1) {
      const miss = await attackerGateway.rpc('lookup_order', {
        p_shop_slug: lookupShop.slug,
        p_order_no: `ORD-INVALID-${String(i).padStart(2, '0')}`,
        p_phone: '0900000121',
      });
      assert.equal(miss.error, null, errorText(miss.error));
      assert.equal((miss.data as Record<string, unknown>)?.error, 'order_not_found');
    }

    const throttled = await attackerGateway.rpc('lookup_order', {
      p_shop_slug: lookupShop.slug,
      p_order_no: 'ORD-INVALID-31',
      p_phone: '0900000121',
    });
    assert.ok(throttled.error, '31st gateway lookup attempt should be throttled by the database');
    assert.match(errorText(throttled.error), /rate_limit_exceeded/);

    const independentGateway = await apiClient(serviceKey!, '198.51.100.124').rpc('lookup_order', {
      p_shop_slug: lookupShop.slug,
      p_order_no: placed.order_no,
      p_phone: '0900000121',
    });
    assert.equal(independentGateway.error, null, errorText(independentGateway.error));
    assert.equal((independentGateway.data as Record<string, unknown>).order_no, placed.order_no);

    evidence.failed_lookup_rate_limit = {
      direct_anon_denied: 'PASS',
      failed_attempts_persist: 'PASS',
      trusted_gateway_throttled: 'PASS',
      valid_lookup: 'PASS',
      caller_isolation: 'PASS',
    };
  }

  // Product-cap concurrency at 10 / 100 / 500. Seed to limit-1 with service role,
  // then let two authenticated seller sessions race through the real trigger/RLS path.
  {
    for (const [plan, limit] of [['free_trial', 10], ['starter', 100], ['business', 500]] as const) {
      const seller = await createSeller(`product-cap-${plan}`);
      const shop = await createShop(seller.id, plan, `product-cap-${plan}`);
      const rows = Array.from({ length: limit - 1 }, (_, i) => ({
        shop_id: shop.id,
        name: `seed-${plan}-${i}`,
        price: 1000,
        stock: 1,
        status: 'active',
      }));
      if (rows.length) {
        const inserted = await service.from('products').insert(rows);
        assert.equal(inserted.error, null, errorText(inserted.error));
      }
      const client2 = apiClient(anonKey!, `203.0.113.${ipCounter++}`);
      const signIn = await client2.auth.signInWithPassword({ email: seller.email, password: seller.password });
      assert.equal(signIn.error, null, errorText(signIn.error));
      const results = await race([seller.client, client2].map((client, index) => async () => {
        const response = await client.from('products').insert({
          shop_id: shop.id,
          name: `race-${plan}-${index}`,
          price: 1000,
          stock: 1,
          status: 'active',
        }).select('id').single();
        if (response.error) throw new Error(errorText(response.error));
        return response.data;
      }));
      assert.equal(countFulfilled(results), 1, `${plan}: ${JSON.stringify(results)}`);
      assert.equal(countRejected(results), 1, `${plan}: ${JSON.stringify(results)}`);
      const counted = ok(await service.from('products').select('id', { count: 'exact', head: false }).eq('shop_id', shop.id), `${plan} product count`);
      assert.equal(counted.length, limit);
    }
    evidence.connections = { ...(evidence.connections as object), product_cap_races: '2 each' };
    evidence.product_cap_concurrency = 'PASS';
  }

  // Product deletion preserves order history snapshot through ON DELETE SET NULL.
  {
    const seller = await createSeller('history');
    const shop = await createShop(seller.id, 'starter', 'history');
    await setEntitlement(shop.id, 'starter', 60);
    const product = await createProduct(shop.id, 'history', { price: 4200, stock: 2 });
    const orderResult = await callOrder(apiClient(anonKey!, '198.51.100.91'), orderArgs(shop.slug, product.id, randomUUID(), '0900000091'));
    const order = ok(await service.from('orders').select('id').eq('order_no', orderResult.order_no).single(), 'history order');
    const before = ok(await service.from('order_items').select('id,product_id,name,unit_price,qty').eq('order_id', order.id).single(), 'history before delete');
    assert.equal(before.product_id, product.id);
    const deleted = await seller.client.from('products').delete().eq('id', product.id).select('id');
    assert.equal(deleted.error, null, errorText(deleted.error));
    assert.equal(deleted.data?.length, 1);
    const after = ok(await service.from('order_items').select('product_id,name,unit_price,qty').eq('id', before.id).single(), 'history after delete');
    assert.equal(after.product_id, null);
    assert.equal(after.name, before.name);
    assert.equal(after.unit_price, before.unit_price);
    assert.equal(after.qty, before.qty);
    evidence.product_deletion_history = 'PASS';
  }

  // Commercial plan boundaries: 20 / 60 / 200 created orders are the hard caps.
  {
    for (const [plan, quota] of [['free_trial', 20], ['starter', 60], ['business', 200]] as const) {
      const seller = await createSeller(`quota-${plan}`);
      const shop = await createShop(seller.id, plan, `quota-${plan}`);
      await setEntitlement(shop.id, plan, quota, quota - 1, 0);
      const product = await createProduct(shop.id, `quota-${plan}`, { stock: 3 });
      await callOrder(apiClient(anonKey!), orderArgs(shop.slug, product.id, randomUUID(), `09${quota}000001`));
      const blocked = await apiClient(anonKey!).rpc('place_order', orderArgs(shop.slug, product.id, randomUUID(), `09${quota}000002`));
      assert.ok(blocked.error, `${plan} quota+1 should fail`);
      assert.match(errorText(blocked.error), /order_quota_exhausted/);
      const ent = ok(await service.from('shop_entitlements').select('monthly_used').eq('shop_id', shop.id).single(), `${plan} final usage`);
      assert.equal(ent.monthly_used, quota);
    }
    evidence.plan_boundaries = { free_trial: 20, starter: 60, business: 200, result: 'PASS' };
  }

  // Cancellation/rejection/RTO/refund do not have restoration hooks. Runtime-proof
  // the represented seller cancellation transition and verify consumption remains.
  {
    const seller = await createSeller('cancel-no-restore');
    const shop = await createShop(seller.id, 'starter', 'cancel-no-restore');
    await setEntitlement(shop.id, 'starter', 60, 0, 0);
    const product = await createProduct(shop.id, 'cancel-no-restore', { stock: 3 });
    const placed = await callOrder(apiClient(anonKey!), orderArgs(shop.slug, product.id, randomUUID(), '0900000101'));
    const order = ok(await service.from('orders').select('id').eq('order_no', placed.order_no).single(), 'cancel order');
    const updated = await seller.client.from('orders').update({ status: 'cancelled' }).eq('id', order.id).select('id,status').single();
    assert.equal(updated.error, null, errorText(updated.error));
    const ent = ok(await service.from('shop_entitlements').select('monthly_used').eq('shop_id', shop.id).single(), 'cancel entitlement');
    assert.equal(ent.monthly_used, 1);
    evidence.cancellation_non_restoration = 'PASS';
    evidence.rejection_rto_refund_non_restoration = 'PARTIAL: domain rule has no distinct persisted order statuses to transition in current schema';
  }

  // Renewal resets paid-plan monthly_used while preserving purchased balance.
  {
    const seller = await createSeller('renewal');
    const shop = await createShop(seller.id, 'starter', 'renewal');
    await setEntitlement(shop.id, 'starter', 60, 37, 9);
    const renewed = await service.rpc('admin_renew_subscription', {
      p_shop_id: shop.id,
      p_payment_identity: `renew-${randomUUID()}`,
      p_idempotency_key: randomUUID(),
    });
    assert.equal(renewed.error, null, errorText(renewed.error));
    const ent = ok(await service.from('shop_entitlements').select('monthly_quota,monthly_used,purchased_balance,active').eq('shop_id', shop.id).single(), 'renewed entitlement');
    assert.equal(ent.monthly_quota, 60);
    assert.equal(ent.monthly_used, 0);
    assert.equal(ent.purchased_balance, 9);
    assert.equal(ent.active, true);
    evidence.renewal_behavior = 'PASS';
  }

  // Task 8: same financial request key is replay-safe under concurrency.
  {
    const seller = await createSeller('billing-race');
    const shop = await createShop(seller.id, 'free_trial', 'billing-race');
    const paymentIdentity = `activation-${randomUUID()}`;
    const idempotencyKey = randomUUID();
    const clients = [apiClient(serviceKey!, '198.51.100.111'), apiClient(serviceKey!, '198.51.100.112')];
    const results = await race(clients.map((client) => async () => {
      const response = await client.rpc('admin_activate_subscription', {
        p_shop_id: shop.id,
        p_plan: 'starter',
        p_payment_identity: paymentIdentity,
        p_idempotency_key: idempotencyKey,
      });
      if (response.error) throw new Error(errorText(response.error));
      return response.data;
    }));
    assert.equal(countFulfilled(results), 2, JSON.stringify(results));
    const ledger = ok(await service.from('entitlement_ledger').select('id').eq('shop_id', shop.id).eq('source_type', 'financial_request').eq('source_id', idempotencyKey), 'activation ledger');
    assert.equal(ledger.length, 1);
    const requests = ok(await service.from('financial_admin_requests').select('idempotency_key').eq('idempotency_key', idempotencyKey), 'activation request');
    assert.equal(requests.length, 1);

    const differentKey = await service.rpc('admin_renew_subscription', {
      p_shop_id: shop.id,
      p_payment_identity: paymentIdentity,
      p_idempotency_key: randomUUID(),
    });
    assert.ok(differentKey.error, 'same payment identity with a different key unexpectedly granted');
    assert.match(errorText(differentKey.error), /duplicate_payment_identity/);

    const conflictKey = randomUUID();
    const first = await service.rpc('admin_renew_subscription', {
      p_shop_id: shop.id,
      p_payment_identity: `renew-${randomUUID()}`,
      p_idempotency_key: conflictKey,
    });
    assert.equal(first.error, null, errorText(first.error));
    const conflict = await service.rpc('admin_upgrade_plan', {
      p_shop_id: shop.id,
      p_payment_identity: `upgrade-${randomUUID()}`,
      p_idempotency_key: conflictKey,
    });
    assert.ok(conflict.error, 'conflicting idempotency-key reuse unexpectedly succeeded');
    assert.match(errorText(conflict.error), /idempotency_conflict/);

    const missing = await service.rpc('admin_renew_subscription', {
      p_shop_id: shop.id,
      p_payment_identity: '',
      p_idempotency_key: randomUUID(),
    });
    assert.ok(missing.error, 'missing payment identity unexpectedly granted');
    assert.match(errorText(missing.error), /payment_identity_required/);
    evidence.connections = { ...(evidence.connections as object), billing_activation_race: 2 };
    evidence.billing_idempotency = 'PASS';
  }

  // Payment-proof activation retry returns the already-approved outcome without a new cycle.
  {
    const seller = await createSeller('activation-retry');
    const shop = await createShop(seller.id, 'free_trial', 'activation-retry');
    const proofId = randomUUID();
    const seeded = await service.from('payment_proofs').insert({
      id: proofId,
      shop_id: shop.id,
      owner_id: seller.id,
      screenshot_url: 'local-test/proof.png',
      status: 'pending',
    });
    assert.equal(seeded.error, null, errorText(seeded.error));
    const transactionId = `TX-${randomUUID()}`;
    const args = {
      p_payment_id: proofId,
      p_transaction_id: transactionId,
      p_amount: 29000,
      p_receiver_name: 'Moe Htet Kyaw',
      p_sender_name: 'Runtime Seller',
      p_paid_at: new Date().toISOString(),
      p_confidence: 0.99,
      p_raw_extraction: {},
    };
    const first = await service.rpc('activate_plan_from_verified_payment', args);
    assert.equal(first.error, null, errorText(first.error));
    const before = ok(await service.from('shop_entitlements').select('cycle_start,monthly_used').eq('shop_id', shop.id).single(), 'activation first state');
    const second = await service.rpc('activate_plan_from_verified_payment', args);
    assert.equal(second.error, null, errorText(second.error));
    assert.equal((second.data as Record<string, unknown>).replayed, true);
    const after = ok(await service.from('shop_entitlements').select('cycle_start,monthly_used').eq('shop_id', shop.id).single(), 'activation retry state');
    assert.equal(after.cycle_start, before.cycle_start);
    assert.equal(after.monthly_used, before.monthly_used);
    evidence.activation_retry = 'PASS';
  }

  // Extra Order: missing transaction identity fails closed without any credit.
  {
    const seller = await createSeller('pack-missing-transaction');
    const shop = await createShop(seller.id, 'starter', 'pack-missing-transaction');
    await setEntitlement(shop.id, 'starter', 60, 0, 0);
    const purchaseId = randomUUID();
    const seeded = await service.from('order_pack_purchases').insert({
      id: purchaseId,
      shop_id: shop.id,
      qty: 5,
      amount: 2500,
      payment_method: 'kpay',
      screenshot_path: 'local-test/missing-transaction.png',
      status: 'pending',
    });
    assert.equal(seeded.error, null, errorText(seeded.error));

    const missing = await service.rpc('admin_credit_order_pack', {
      p_purchase_id: purchaseId,
      p_payment_identity: '',
      p_idempotency_key: randomUUID(),
    });
    assert.ok(missing.error, 'missing transaction id unexpectedly credited purchase');
    assert.match(errorText(missing.error), /payment_identity_required/);
    const purchase = ok(await service.from('order_pack_purchases').select('status,transaction_id').eq('id', purchaseId).single(), 'missing transaction purchase');
    assert.equal(purchase.status, 'pending');
    assert.equal(purchase.transaction_id, null);
    const entitlement = ok(await service.from('shop_entitlements').select('purchased_balance').eq('shop_id', shop.id).single(), 'missing transaction balance');
    assert.equal(entitlement.purchased_balance, 0);
    evidence.extra_order_missing_transaction = 'PASS';
  }

  // Extra Order: same-purchase retry exactly once.
  {
    const seller = await createSeller('pack-retry');
    const shop = await createShop(seller.id, 'starter', 'pack-retry');
    await setEntitlement(shop.id, 'starter', 60, 0, 0);
    const purchaseId = randomUUID();
    const seeded = await service.from('order_pack_purchases').insert({
      id: purchaseId,
      shop_id: shop.id,
      qty: 5,
      amount: 2500,
      payment_method: 'kpay',
      screenshot_path: 'local-test/pack.png',
      status: 'pending',
    });
    assert.equal(seeded.error, null, errorText(seeded.error));
    const tx = `PACK-${randomUUID()}`;
    const packKey = randomUUID();
    for (let i = 0; i < 2; i++) {
      const result = await service.rpc('admin_credit_order_pack', { p_purchase_id: purchaseId, p_payment_identity: tx, p_idempotency_key: packKey });
      assert.equal(result.error, null, errorText(result.error));
    }
    const ent = ok(await service.from('shop_entitlements').select('purchased_balance').eq('shop_id', shop.id).single(), 'pack retry balance');
    assert.equal(ent.purchased_balance, 5);
    const ledger = ok(await service.from('entitlement_ledger').select('id').eq('shop_id', shop.id).eq('source_type', 'financial_request').eq('source_id', packKey), 'pack retry ledger');
    assert.equal(ledger.length, 1);
    evidence.extra_order_same_purchase_retry = 'PASS';
  }

  // Extra Order: two purchase rows race with the same payment transaction -> exactly one credit.
  {
    const seller = await createSeller('pack-payment-race');
    const shop = await createShop(seller.id, 'starter', 'pack-payment-race');
    await setEntitlement(shop.id, 'starter', 60, 0, 0);
    const purchaseIds = [randomUUID(), randomUUID()];
    const seeded = await service.from('order_pack_purchases').insert(purchaseIds.map((id, i) => ({
      id,
      shop_id: shop.id,
      qty: 5,
      amount: 2500,
      payment_method: 'wave',
      screenshot_path: `local-test/pack-${i}.png`,
      status: 'pending',
    })));
    assert.equal(seeded.error, null, errorText(seeded.error));
    const tx = `PACK-RACE-${randomUUID()}`;
    const clients = [apiClient(serviceKey!, '198.51.100.121'), apiClient(serviceKey!, '198.51.100.122')];
    const results = await race(clients.map((client, i) => async () => {
      const response = await client.rpc('admin_credit_order_pack', {
        p_purchase_id: purchaseIds[i],
        p_payment_identity: tx,
        p_idempotency_key: randomUUID(),
      });
      if (response.error) throw new Error(errorText(response.error));
      return response.data;
    }));
    assert.equal(countFulfilled(results), 1, JSON.stringify(results));
    assert.equal(countRejected(results), 1, JSON.stringify(results));
    const ent = ok(await service.from('shop_entitlements').select('purchased_balance').eq('shop_id', shop.id).single(), 'pack payment race balance');
    assert.equal(ent.purchased_balance, 5);
    const approved = ok(await service.from('order_pack_purchases').select('id').eq('shop_id', shop.id).eq('status', 'approved'), 'pack approved rows');
    assert.equal(approved.length, 1);
    evidence.connections = { ...(evidence.connections as object), extra_order_payment_race: 2 };
    evidence.extra_order_duplicate_payment = 'PASS';
  }

  // Seller-forged transaction ID is cleared on INSERT; direct update remains unavailable.
  {
    const seller = await createSeller('pack-forge');
    const shop = await createShop(seller.id, 'starter', 'pack-forge');
    const purchase = await seller.client.from('order_pack_purchases').insert({
      shop_id: shop.id,
      qty: 1,
      amount: 500,
      payment_method: 'kpay',
      screenshot_path: 'local-test/forged.png',
      status: 'pending',
      transaction_id: 'FORGED-BY-SELLER',
    }).select('id,transaction_id').single();
    assert.equal(purchase.error, null, errorText(purchase.error));
    assert.equal(purchase.data!.transaction_id, null);
    await expectBlocked(
      seller.client.from('order_pack_purchases').update({ transaction_id: 'SECOND-FORGE' }).eq('id', purchase.data!.id).select(),
      'seller transaction id update',
    );
    evidence.seller_forged_transaction_id = 'PASS';
  }

  // Task 13: inventory movement history + explicit no-auto-restock policy.
  {
    const seller = await createSeller('task13-inventory');
    const otherSeller = await createSeller('task13-inventory-other');
    const shop = await createShop(seller.id, 'starter', 'task13-inventory');
    await createShop(otherSeller.id, 'starter', 'task13-inventory-other');
    await setEntitlement(shop.id, 'starter', 60, 0, 0);
    const product = await createProduct(shop.id, 'task13-inventory', {price: 12000, stock: 5});
    const buyer = apiClient(anonKey!, '198.51.100.113');

    const created = await callOrder(
      buyer,
      orderArgs(shop.slug, product.id, randomUUID(), '0900000113', 2),
    );
    const createdOrder = ok(
      await service.from('orders').select('id,status').eq('order_no', created.order_no).single(),
      'task13 created order',
    );
    const afterOrder = ok(
      await service.from('products').select('stock').eq('id', product.id).single(),
      'task13 stock after order',
    );
    assert.equal(afterOrder.stock, 3);

    const orderMovement = ok(
      await service.from('inventory_movements')
        .select('movement_type,quantity_delta,stock_before,stock_after,source_type,source_id,product_name_snapshot')
        .eq('product_id', product.id)
        .eq('movement_type', 'order_consume')
        .single(),
      'task13 order movement',
    );
    assert.equal(orderMovement.quantity_delta, -2);
    assert.equal(orderMovement.stock_before, 5);
    assert.equal(orderMovement.stock_after, 3);
    assert.equal(orderMovement.source_type, 'order');
    assert.equal(orderMovement.source_id, createdOrder.id, 'inventory movement did not retain the real order id');
    assert.equal(orderMovement.product_name_snapshot, product.name);

    const beforeFailedCount = ok(
      await service.from('inventory_movements').select('id').eq('product_id', product.id),
      'task13 movement count before failed order',
    ).length;
    const failed = await buyer.rpc(
      'place_order',
      orderArgs(shop.slug, product.id, randomUUID(), '0900000114', 99),
    );
    assert.ok(failed.error, 'task13 insufficient-stock order unexpectedly succeeded');
    assert.match(errorText(failed.error), /insufficient_stock/);
    const afterFailedProduct = ok(
      await service.from('products').select('stock').eq('id', product.id).single(),
      'task13 stock after failed order',
    );
    assert.equal(afterFailedProduct.stock, 3);
    const afterFailedCount = ok(
      await service.from('inventory_movements').select('id').eq('product_id', product.id),
      'task13 movement count after failed order',
    ).length;
    assert.equal(afterFailedCount, beforeFailedCount, 'failed order committed an inventory movement');

    const cancelled = await seller.client.rpc('update_order_status_and_notify', {
      p_order_no: created.order_no,
      p_shop_id: shop.id,
      p_status: 'cancelled',
    });
    assert.equal(cancelled.error, null, errorText(cancelled.error));
    const afterCancel = ok(
      await service.from('products').select('stock').eq('id', product.id).single(),
      'task13 stock after cancellation',
    );
    assert.equal(afterCancel.stock, 3, 'cancellation auto-restocked inventory');
    const afterCancelCount = ok(
      await service.from('inventory_movements').select('id').eq('product_id', product.id),
      'task13 movement count after cancellation',
    ).length;
    assert.equal(afterCancelCount, beforeFailedCount, 'cancellation created an automatic restock movement');

    const adjustment = await seller.client.rpc('adjust_own_product_stock', {
      p_product_id: product.id,
      p_quantity_delta: 2,
      p_reason: 'cancelled before dispatch',
    });
    assert.equal(adjustment.error, null, errorText(adjustment.error));
    const adjustedProduct = ok(
      await service.from('products').select('stock').eq('id', product.id).single(),
      'task13 manually adjusted stock',
    );
    assert.equal(adjustedProduct.stock, 5);
    const manualMovement = ok(
      await service.from('inventory_movements')
        .select('movement_type,quantity_delta,stock_before,stock_after,source_type,reason,actor_user_id')
        .eq('product_id', product.id)
        .eq('movement_type', 'manual_adjustment')
        .eq('reason', 'cancelled before dispatch')
        .single(),
      'task13 explicit manual movement',
    );
    assert.equal(manualMovement.quantity_delta, 2);
    assert.equal(manualMovement.stock_before, 3);
    assert.equal(manualMovement.stock_after, 5);
    assert.equal(manualMovement.source_type, 'manual');
    assert.equal(manualMovement.actor_user_id, seller.id);

    // Mirrors the existing catalog admin path, which updates products.stock
    // directly. It must be audited as a seller-authored manual adjustment, not
    // mislabeled as order consumption.
    const editorUpdate = ok(
      await seller.client.from('products').update({stock: 4}).eq('id', product.id).select('stock').single(),
      'task13 seller product editor stock update',
    );
    assert.equal(editorUpdate.stock, 4);
    const editorMovement = ok(
      await service.from('inventory_movements')
        .select('movement_type,quantity_delta,stock_before,stock_after,source_type,reason,actor_user_id')
        .eq('product_id', product.id)
        .eq('reason', 'seller product editor stock update')
        .single(),
      'task13 product editor movement',
    );
    assert.equal(editorMovement.movement_type, 'manual_adjustment');
    assert.equal(editorMovement.quantity_delta, -1);
    assert.equal(editorMovement.stock_before, 5);
    assert.equal(editorMovement.stock_after, 4);
    assert.equal(editorMovement.source_type, 'manual');
    assert.equal(editorMovement.actor_user_id, seller.id);

    const foreign = await otherSeller.client.rpc('adjust_own_product_stock', {
      p_product_id: product.id,
      p_quantity_delta: 1,
      p_reason: 'cross tenant attempt',
    });
    assert.ok(foreign.error, 'cross-tenant inventory adjustment unexpectedly succeeded');
    assert.match(errorText(foreign.error), /inventory_product_not_found/);

    const foreignDirect = ok(
      await otherSeller.client.from('products').update({stock: 99}).eq('id', product.id).select('id,stock'),
      'task13 cross-tenant direct stock update',
    );
    assert.equal(foreignDirect.length, 0, 'cross-tenant direct stock update returned a foreign product');

    const restore = await seller.client.rpc('adjust_own_product_stock', {
      p_product_id: product.id,
      p_quantity_delta: 1,
      p_reason: 'restore after editor-path runtime check',
    });
    assert.equal(restore.error, null, errorText(restore.error));

    const negative = await seller.client.rpc('adjust_own_product_stock', {
      p_product_id: product.id,
      p_quantity_delta: -999,
      p_reason: 'invalid negative correction',
    });
    assert.ok(negative.error, 'negative inventory adjustment unexpectedly succeeded');
    assert.match(errorText(negative.error), /inventory_adjustment_would_go_negative/);
    const finalProduct = ok(
      await service.from('products').select('stock').eq('id', product.id).single(),
      'task13 final stock',
    );
    assert.equal(finalProduct.stock, 5);

    const beforeDeleteMovements = ok(
      await service.from('inventory_movements').select('id,product_id,product_name_snapshot').eq('product_id', product.id),
      'task13 movements before product deletion',
    );
    assert.ok(beforeDeleteMovements.length >= 4, 'task13 expected inventory history before deletion');

    const deletedProduct = ok(
      await seller.client.from('products').delete().eq('id', product.id).select('id'),
      'task13 product deletion',
    );
    assert.equal(deletedProduct.length, 1, 'task13 seller could not delete own product');

    const afterDeleteMovements = ok(
      await service.from('inventory_movements').select('id,product_id,product_name_snapshot').eq('product_id', product.id),
      'task13 movements after product deletion',
    );
    assert.equal(
      afterDeleteMovements.length,
      beforeDeleteMovements.length,
      'product deletion erased append-only inventory history',
    );
    assert.ok(afterDeleteMovements.every((row) => row.product_id === product.id));
    assert.ok(afterDeleteMovements.every((row) => row.product_name_snapshot === product.name));

    evidence.inventory_movements = {
      order_decrement_audited: 'PASS',
      real_order_provenance: 'PASS',
      failed_order_rollback: 'PASS',
      cancellation_no_auto_restock: 'PASS',
      authorized_manual_adjustment: 'PASS',
      seller_editor_adjustment_audited: 'PASS',
      cross_tenant_adjustment_blocked: 'PASS',
      product_delete_preserves_history: 'PASS',
      negative_stock_blocked: 'PASS',
      refund_restock_policy: 'MANUAL_EXPLICIT_ONLY',
    };
  }

  // SECURITY DEFINER / privileged RPC permissions.
  {
    const seller = await createSeller('rpc-permissions');
    const shop = await createShop(seller.id, 'starter', 'rpc-permissions');
    const unauth = await anon.rpc('admin_renew_subscription', { p_shop_id: shop.id, p_payment_identity: 'forbidden-anon', p_idempotency_key: randomUUID() });
    assert.ok(unauth.error, 'anon privileged RPC unexpectedly succeeded');
    const authenticated = await seller.client.rpc('admin_renew_subscription', { p_shop_id: shop.id, p_payment_identity: 'forbidden-auth', p_idempotency_key: randomUUID() });
    assert.ok(authenticated.error, 'authenticated privileged RPC unexpectedly succeeded');
    evidence.security_definer_rpc_permissions = 'PASS';
  }

  // Storage RLS: logo writes are Core on every plan; cross-tenant paths blocked;
  // payment proof bucket remains private and owner scoped.
  {
    const storageFixtures: Array<{
      seller: Seller;
      shop: { id: string; slug: string; plan: string };
      logoPath: string;
    }> = [];
    for (const plan of ['free_trial', 'starter', 'business'] as const) {
      const seller = await createSeller(`storage-${plan}`);
      const shop = await createShop(seller.id, plan, `storage-${plan}`);
      const logoPath = `${shop.id}/logo-${plan}.png`;
      storageFixtures.push({ seller, shop, logoPath });
      const selfVisible = await seller.client.from('shops').select('id,owner_id,plan').eq('id', shop.id).single();
      assert.equal(selfVisible.error, null, `${plan} owner cannot read own shop: ${errorText(selfVisible.error)}`);
      assert.equal(selfVisible.data?.owner_id, seller.id);
      const session = await seller.client.auth.getSession();
      assert.equal(session.error, null, `${plan} session lookup failed: ${session.error?.message}`);
      assert.ok(session.data.session?.access_token, `${plan} authenticated session missing`);
      const upload = await seller.client.storage.from('shop-logos').upload(
        logoPath,
        new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' }),
        { contentType: 'image/png', upsert: false },
      );
      assert.equal(upload.error, null, `${plan} logo upload: ${upload.error?.message}`);
    }

    const [a, b] = storageFixtures;
    const cross = await a.seller.client.storage.from('shop-logos').upload(
      `${b.shop.id}/cross-tenant.png`,
      new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' }),
      { contentType: 'image/png', upsert: false },
    );
    assert.ok(cross.error, 'cross-tenant logo write unexpectedly succeeded');

    const crossUpdate = await a.seller.client.storage.from('shop-logos').update(
      b.logoPath,
      new Blob([new Uint8Array([137, 80, 78, 71, 1])], { type: 'image/png' }),
      { contentType: 'image/png', upsert: false },
    );
    assert.ok(crossUpdate.error, 'cross-tenant logo update unexpectedly succeeded');

    // Storage may report a successful no-op when RLS hides the target row from
    // DELETE. Verify the protected object still exists through its owner instead
    // of requiring a transport-level error from the cross-tenant request.
    await a.seller.client.storage.from('shop-logos').remove([b.logoPath]);
    const afterCrossDelete = await b.seller.client.storage.from('shop-logos').download(b.logoPath);
    assert.equal(
      afterCrossDelete.error,
      null,
      `cross-tenant logo delete removed owner object: ${afterCrossDelete.error?.message}`,
    );

    const ownerUpdate = await a.seller.client.storage.from('shop-logos').update(
      a.logoPath,
      new Blob([new Uint8Array([137, 80, 78, 71, 2])], { type: 'image/png' }),
      { contentType: 'image/png', upsert: false },
    );
    assert.equal(ownerUpdate.error, null, `owner logo update: ${ownerUpdate.error?.message}`);

    const ownerDelete = await a.seller.client.storage.from('shop-logos').remove([a.logoPath]);
    assert.equal(ownerDelete.error, null, `owner logo delete: ${ownerDelete.error?.message}`);

    const proofPath = `${a.seller.id}/proof-${randomUUID()}.png`;
    const proofUpload = await a.seller.client.storage.from('payment-proofs').upload(
      proofPath,
      new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' }),
      { contentType: 'image/png', upsert: false },
    );
    assert.equal(proofUpload.error, null, proofUpload.error?.message);
    const anonRead = await anon.storage.from('payment-proofs').download(proofPath);
    assert.ok(anonRead.error, 'anonymous payment proof read unexpectedly succeeded');
    const otherRead = await b.seller.client.storage.from('payment-proofs').download(proofPath);
    assert.ok(otherRead.error, 'other seller payment proof read unexpectedly succeeded');
    const ownerRead = await a.seller.client.storage.from('payment-proofs').download(proofPath);
    assert.equal(ownerRead.error, null, ownerRead.error?.message);
    evidence.storage_rls = {
      owner_insert_all_plans: 'PASS',
      owner_update: 'PASS',
      owner_delete: 'PASS',
      cross_tenant_insert_update_delete: 'PASS',
      payment_proof_privacy: 'PASS',
    };
  }

  console.log(JSON.stringify(evidence, null, 2));
  console.log('DATABASE_RUNTIME_EVIDENCE_END');
}

main().catch((error) => {
  console.error('DATABASE_RUNTIME_AUDIT_FAILED');
  console.error(error);
  process.exitCode = 1;
});
