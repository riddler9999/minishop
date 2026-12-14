import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';

const sql = fs.readFileSync(
  'supabase/migrations/0023_database_rls_concurrency_reconciliation.sql',
  'utf8',
);

test('public storefront tenant policies apply only to anon', () => {
  for (const policy of ['shops_public_read', 'payacc_public_read', 'ship_public_read', 'products_public_read']) {
    assert.match(
      sql,
      new RegExp(`create policy ${policy}[\\s\\S]*?for select to anon(?:\\s|\\n)`, 'i'),
      `${policy} must target anon only`,
    );
  }
});

test('shared Ninja Van rates remain readable by anon and authenticated roles', () => {
  assert.match(
    sql,
    /create policy ninjavan_rates_public_read[\s\S]*for select to anon, authenticated/i,
  );
});

test('branding storage write policies remain owner-path scoped without a Business plan gate', () => {
  for (const policy of ['tenant_media_owner_insert', 'tenant_media_owner_update', 'tenant_media_owner_delete']) {
    const start = sql.indexOf(`create policy ${policy}`);
    assert.ok(start >= 0, `${policy} missing`);
    const next = sql.indexOf('create policy ', start + 20);
    const block = sql.slice(start, next < 0 ? sql.length : next);
    assert.match(block, /bucket_id = 'shop-logos'/);
    assert.match(block, /s\.owner_id = \(select auth\.uid\(\)\)/);
    assert.match(block, /s\.id::text = \(storage\.foldername\((?:storage\.objects\.)?name\)\)\[1\]/);
    assert.doesNotMatch(block, /s\.plan\s*=\s*'business'/);
  }
});

test('Extra Order purchases gain normalized full transaction identity with uniqueness', () => {
  assert.match(sql, /alter table public\.order_pack_purchases[\s\S]*add column if not exists transaction_id text/i);
  assert.match(
    sql,
    /create unique index if not exists order_pack_purchases_transaction_id_uidx[\s\S]*btrim\(transaction_id\)[\s\S]*where transaction_id is not null/i,
  );
  assert.match(sql, /order_pack_purchases_approved_transaction_required/);
});

test('pack credit requires payment identity and preserves retry idempotency', () => {
  const start = sql.indexOf('create function public.admin_credit_order_pack');
  assert.ok(start >= 0);
  const block = sql.slice(start);
  assert.match(block, /transaction_id_required/);
  assert.match(block, /duplicate_transaction_id/);
  assert.match(block, /for update/);
  assert.match(block, /on conflict \(shop_id, source_type, source_id\)/);
  assert.match(block, /grant execute on function public\.admin_credit_order_pack\(uuid, text\)[\s\S]*to service_role/);
});

test('migration removes the legacy one-argument pack credit RPC', () => {
  assert.match(sql, /drop function if exists public\.admin_credit_order_pack\(uuid\)/i);
});

test('migration does not apply destructive data operations', () => {
  assert.doesNotMatch(sql, /\btruncate\b/i);
  assert.doesNotMatch(sql, /\bdrop table\b/i);
  assert.doesNotMatch(sql, /\bdelete from\b/i);
});

test('superadmin credit-pack action requires payment identity plus idempotency key', () => {
  const source = fs.readFileSync('api/superadmin.ts', 'utf8');
  assert.match(source, /const paymentIdentity = clean\(body\.paymentIdentity, 160\)/);
  assert.match(source, /const idempotencyKey = clean\(body\.idempotencyKey, 80\)/);
  assert.match(source, /Missing purchase, payment identity, or idempotency key/);
  assert.match(source, /p_payment_identity: packPaymentIdentity/);
  assert.match(source, /p_idempotency_key: idempotencyKey/);
});

test('maintained database types include pack transaction identity and Task 8 RPC signature', () => {
  const source = ts.createSourceFile('database.types.ts', fs.readFileSync('src/core/supabase/database.types.ts', 'utf8'), ts.ScriptTarget.Latest, true);
  const database = source.statements.find((node) => ts.isTypeAliasDeclaration(node) && node.name.text === 'Database');
  assert.ok(database && ts.isTypeAliasDeclaration(database));
  function property(type: ts.TypeNode, name: string) {
    assert.ok(ts.isTypeLiteralNode(type), name);
    const member = type.members.find((node) => ts.isPropertySignature(node) && (ts.isIdentifier(node.name) || ts.isStringLiteral(node.name)) && node.name.text === name);
    assert.ok(member && ts.isPropertySignature(member) && member.type, name);
    return member;
  }
  const schema = property(database.type, 'public').type!;
  const purchase = property(property(schema, 'Tables').type!, 'order_pack_purchases').type!;
  const identity = property(property(purchase, 'Row').type!, 'transaction_id');
  assert.equal(identity.questionToken, undefined);
  assert.ok(ts.isUnionTypeNode(identity.type!));
  assert.deepEqual(identity.type.types.map((node) => node.getText(source)).sort(), ['null', 'string']);
  const rpc = property(property(schema, 'Functions').type!, 'admin_credit_order_pack').type!;
  const args = property(rpc, 'Args').type!;
  assert.ok(ts.isTypeLiteralNode(args));
  assert.equal(args.members.length, 3);
  for (const name of ['p_idempotency_key', 'p_payment_identity', 'p_purchase_id']) {
    const arg = property(args, name);
    assert.equal(arg.questionToken, undefined, name);
    assert.equal(arg.type!.kind, ts.SyntaxKind.StringKeyword, name);
  }
});


test('storage owner policies qualify the outer storage object path', () => {
  assert.match(sql, /storage\.foldername\(storage\.objects\.name\)/);
  assert.doesNotMatch(sql, /storage\.foldername\(name\)/);
});

test('disposable runtime covers every reconciled storefront and payment/storage boundary', () => {
  const runtime = fs.readFileSync('tests/database-runtime-audit.ts', 'utf8');
  for (const table of ['shops', 'products', 'payment_accounts', 'shipping_zones']) {
    assert.match(runtime, new RegExp(`'${table}'`), `${table} runtime coverage missing`);
  }
  assert.match(runtime, /cross-tenant logo update unexpectedly succeeded/);
  assert.match(runtime, /cross-tenant logo delete removed owner object/);
  assert.match(runtime, /owner logo update/);
  assert.match(runtime, /owner logo delete/);
  assert.match(runtime, /missing transaction id unexpectedly credited purchase/);
  assert.match(runtime, /payment_identity_required/);
});
