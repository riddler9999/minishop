import type {ProductVariant} from '@/domain/product';

// Read-only shared seam for buyer projection and authenticated seller catalog.
// Accept both generated and untyped Supabase clients without widening DB access.
type VariantReadClient = {from(relation: any): any};
export type VariantRow = {
  id: string; shop_id: string; product_id: string; sku: string | null;
  name: string; size: string | null; color: string | null;
  price: number | null; promo_price: number | null; stock: number; status: string;
};
const PRODUCT_BATCH_SIZE = 50;
const PAGE_SIZE = 100;
const MAX_PAGES_PER_BATCH = 200;
const COLUMNS = 'id,shop_id,product_id,sku,name,size,color,price,promo_price,stock,status';

export async function loadProductVariantRows(client: VariantReadClient, shopId: string, productIds: string[], mode: 'buyer' | 'seller'): Promise<Map<string, VariantRow[]>> {
  const groups = new Map<string, VariantRow[]>();
  const ids = [...new Set(productIds)];
  const relation = mode === 'buyer' ? 'buyer_public_product_variants' : 'product_variants';
  for (let start = 0; start < ids.length; start += PRODUCT_BATCH_SIZE) {
    const batch = ids.slice(start, start + PRODUCT_BATCH_SIZE);
    const allowed = new Set(batch);
    let after: string | null = null;
    let complete = false;
    for (let page = 0; page < MAX_PAGES_PER_BATCH; page++) {
      let query = client.from(relation).select(COLUMNS).eq('shop_id', shopId).in('product_id', batch);
      if (mode === 'buyer') query = query.eq('status', 'active');
      if (after !== null) query = query.gt('id', after);
      const result = await query.order('id', {ascending: true}).limit(PAGE_SIZE);
      // A missing projection, denied request or partial read must not look like an empty catalog.
      if (result.error || !Array.isArray(result.data) || result.data.length > PAGE_SIZE) throw new Error('Catalog variants unavailable');
      if (result.data.length === 0) {complete = true; break;}
      for (const variant of result.data as VariantRow[]) {
        if (!variant || typeof variant.id !== 'string' || !variant.id || (after !== null && variant.id <= after)
            || variant.shop_id !== shopId || !allowed.has(variant.product_id)
            || (mode === 'buyer' && variant.status !== 'active')) throw new Error('Catalog variants unavailable');
        const group = groups.get(variant.product_id) ?? [];
        group.push(variant);
        groups.set(variant.product_id, group);
        after = variant.id;
      }
      // Continue to an empty page, not a short one: PostgREST may cap rows below PAGE_SIZE.
    }
    if (!complete) throw new Error('Catalog variants unavailable');
  }
  return groups;
}

export function mapVariantRow(row: Omit<VariantRow, 'shop_id' | 'product_id'>): ProductVariant {
  return {
    id: String(row.id), name: String(row.name), sku: row.sku ?? null,
    color: row.color ?? null, size: row.size ?? null,
    price: row.price == null ? null : Number(row.price),
    promoPrice: row.promo_price == null ? null : Number(row.promo_price),
    stock: Number(row.stock), status: row.status === 'hidden' ? 'hidden' : 'active',
  };
}
