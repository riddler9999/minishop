import {z} from 'zod';
import {SLUG_RE} from '../../src/domain/slug.js';
import {FONT_PAIRING_IDS} from '../../src/domain/fontPairing.js';
import {ORDER_STATUS} from '../../src/domain/orderStatus.js';
import {getAllowedStageTransitions} from '../../src/features/orders/lib/orderStage.js';
import {regionNames, townshipsOf} from '../../src/shared/data/locations.js';
import {McpError} from './errors.js';
import type {ChatGptSeller} from './chatgpt-auth.js';

const amount = z.number().int().min(0).max(1_000_000_000);
const orderStatus = z.enum(Object.keys(ORDER_STATUS) as (keyof typeof ORDER_STATUS)[]);
export const locationsInput = z.strictObject({region: z.string().trim().max(100).optional()});
export const shopInput = z.strictObject({
  name: z.string().trim().min(1).max(120),
  slug: z.string().trim().toLowerCase().regex(SLUG_RE),
  phone: z.string().trim().max(32).optional(),
  region: z.string().trim().min(1).max(100),
  township: z.string().trim().min(1).max(100),
  deliveryService: z.enum(['custom', 'ninjavan']),
  deliveryFee: amount.default(0),
});
export const draftProductInput = z.strictObject({
  requestId: z.uuid().describe('A new UUID for this product. Reuse it when retrying the same draft.'),
  name: z.string().trim().min(1).max(160),
  price: amount,
  stock: z.number().int().min(0).max(1_000_000).default(0),
  category: z.string().trim().max(100).optional(),
  itemCode: z.string().trim().max(80).optional(),
  description: z.string().trim().max(4000).optional(),
});
export const productVisibilityInput = z.strictObject({id: z.uuid(), visible: z.boolean()});
export const orderUpdateInput = z.strictObject({
  orderNo: z.string().trim().min(1).max(80),
  status: orderStatus,
  sellerVerifiedPayment: z.boolean().optional().describe('True only after the seller confirms actual receipt of the required transfer or deposit.'),
});
export const styleInput = z.strictObject({
  accentColor: z.string().regex(/^#[\da-f]{6}$/i).optional(),
  fontPairing: z.enum(FONT_PAIRING_IDS).optional(),
  buttonLabel: z.string().trim().min(1).max(90).optional(),
  buttonStyle: z.enum(['solid', 'outline']).optional(),
  buttonWidth: z.enum(['full', 'content']).optional(),
});

export function sellerShop(seller: ChatGptSeller) {
  if (!seller.shop) throw new McpError('SHOP_NOT_FOUND', 404, 'Create your MiniShop store first.');
  return seller.shop;
}

function publicShop(shop: NonNullable<ChatGptSeller['shop']>, origin: string) {
  return {name: shop.name, slug: shop.slug, storefrontUrl: origin + '/s/' + encodeURIComponent(shop.slug)};
}

export function getLocations(input: z.infer<typeof locationsInput>) {
  return input.region ? {region: input.region, townships: townshipsOf(input.region).map(({name}) => name)}
    : {regions: regionNames()};
}

function failMutation(error: {code?: string; message?: string} | null, fallback: string): never {
  const message = error?.message ?? '';
  if (error?.code === '23505' || message.includes('minishop_mcp_conflict')) {
    throw new McpError('WRITE_CONFLICT', 409, 'This change conflicts with an existing record. Refresh before retrying.');
  }
  if (message.includes('minishop_mcp_not_found')) throw new McpError('RESOURCE_NOT_FOUND', 404, 'Item not found.');
  if (message.includes('product_limit_reached')) throw new McpError('INSUFFICIENT_SCOPE', 403, 'This store has reached its product capacity.');
  if (message.includes('minishop_application_review_required')) {
    throw new McpError('INSUFFICIENT_SCOPE', 403, 'This account has an application awaiting resolution.');
  }
  throw new McpError('INTERNAL_ERROR', 500, fallback);
}

export function createChatGptOperations(seller: ChatGptSeller, origin: string, requestId: string) {
  const client = seller.supabase;
  return {
    async getStore() {
      return {shop: seller.shop && publicShop(seller.shop, origin)};
    },
    async createStore(input: z.infer<typeof shopInput>) {
      if (seller.shop) return {changed: false, shop: publicShop(seller.shop, origin)};
      if (!townshipsOf(input.region).some(({name}) => name === input.township)) {
        throw new McpError('INVALID_ARGUMENTS', 400, 'Select a matching MiniShop region and township.');
      }
      const {data, error} = await client.rpc('mcp_create_shop', {
        p_name: input.name, p_slug: input.slug, p_phone: input.phone || null,
        p_region: input.region, p_township: input.township, p_delivery_service: input.deliveryService,
        p_delivery_fee: input.deliveryService === 'custom' ? input.deliveryFee : 0, p_request_id: requestId,
      });
      if (error || !data) failMutation(error, 'Unable to create the MiniShop store.');
      return {changed: data.changed, shop: publicShop(data.shop, origin)};
    },
    async getSubscriptionStatus() {
      const {data, error} = await client.from('shop_entitlements').select('active,cycle_end,monthly_quota,monthly_used,purchased_balance')
        .eq('shop_id', sellerShop(seller).id).maybeSingle();
      if (error || !data) throw new McpError('INTERNAL_ERROR', 500, 'Unable to load store entitlements.');
      return {subscription: {...data, active: data.active && (!data.cycle_end || new Date(data.cycle_end).getTime() > Date.now())}};
    },
    async createProduct(input: z.infer<typeof draftProductInput>) {
      const {data, error} = await client.rpc('mcp_create_product_draft', {
        p_id: input.requestId, p_shop_id: sellerShop(seller).id, p_name: input.name, p_price: input.price,
        p_stock: input.stock, p_category: input.category || null, p_item_code: input.itemCode || null,
        p_description: (input.description || '').replace(/<!--VARIANTS:.*?-->/gs, '').trim(), p_request_id: requestId,
      });
      if (error || !data) failMutation(error, 'Unable to create the product draft.');
      return data;
    },
    async setVisibility(input: z.infer<typeof productVisibilityInput>) {
      const {data, error} = await client.rpc('mcp_set_product_visibility', {
        p_shop_id: sellerShop(seller).id, p_id: input.id, p_status: input.visible ? 'active' : 'hidden', p_request_id: requestId,
      });
      if (error || !data) failMutation(error, 'Unable to change product visibility.');
      return data;
    },
    async updateOrder(input: z.infer<typeof orderUpdateInput>) {
      const shopId = sellerShop(seller).id;
      const {data: order, error: readError} = await client.from('orders').select('status,payment_method,updated_at')
        .eq('shop_id', shopId).eq('order_no', input.orderNo).maybeSingle();
      if (readError) throw new McpError('INTERNAL_ERROR', 500, 'Unable to load order status.');
      if (!order) throw new McpError('RESOURCE_NOT_FOUND', 404, 'Order not found.');
      if (order.status === input.status) return {changed: false, orderNo: input.orderNo, status: order.status};
      if (!getAllowedStageTransitions(order, true).some((option) => option.targetStatus === input.status)) {
        throw new McpError('INVALID_ARGUMENTS', 400, 'This order status transition is unavailable.');
      }
      if (order.payment_method !== 'cod' && ['pending_payment', 'partial_checked'].includes(order.status)
        && ['checked', 'partial_checked'].includes(input.status) && !input.sellerVerifiedPayment) {
        throw new McpError('INVALID_ARGUMENTS', 400, 'Confirm the received payment before updating this order.');
      }
      const {data, error} = await client.rpc('mcp_update_order_status', {
        p_shop_id: shopId, p_order_no: input.orderNo, p_expected_updated_at: order.updated_at,
        p_status: input.status, p_verified_payment: input.sellerVerifiedPayment ?? false, p_request_id: requestId,
      });
      if (error || !data) failMutation(error, 'Unable to update the order.');
      return data;
    },
  };
}
