
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {

  "public": {
          Tables: {
            "ai_provider_credentials": {
                  Row: {
                    "created_at": string,"credential_metadata": NonNullable<Json>,"encrypted_credential": string,"id": string,"key_masked": string,"last_test_ok": boolean | null,"last_tested_at": string | null,"provider": string,"shop_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"credential_metadata"?: NonNullable<Json>,"encrypted_credential": string,"id"?: string,"key_masked": string,"last_test_ok"?: boolean | null,"last_tested_at"?: string | null,"provider": string,"shop_id": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"credential_metadata"?: NonNullable<Json>,"encrypted_credential"?: string,"id"?: string,"key_masked"?: string,"last_test_ok"?: boolean | null,"last_tested_at"?: string | null,"provider"?: string,"shop_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_provider_credentials_shop_id_fkey"
      columns: ["shop_id"]
isOneToOne: false
      referencedRelation: "buyer_public_shops"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ai_provider_credentials_shop_id_fkey"
      columns: ["shop_id"]
isOneToOne: false
      referencedRelation: "shops"
      referencedColumns: ["id"]
    }
                  ]
                },"entitlement_ledger": {
                  Row: {
                    "created_at": string,"event_type": string,"id": number,"monthly_delta": number,"note": string | null,"order_id": string | null,"purchased_delta": number,"shop_id": string,"source_id": string | null,"source_type": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"event_type": string,"id"?: never,"monthly_delta"?: number,"note"?: string | null,"order_id"?: string | null,"purchased_delta"?: number,"shop_id": string,"source_id"?: string | null,"source_type"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"event_type"?: string,"id"?: never,"monthly_delta"?: number,"note"?: string | null,"order_id"?: string | null,"purchased_delta"?: number,"shop_id"?: string,"source_id"?: string | null,"source_type"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "entitlement_ledger_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "entitlement_ledger_shop_id_fkey"
      columns: ["shop_id"]
isOneToOne: false
      referencedRelation: "buyer_public_shops"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "entitlement_ledger_shop_id_fkey"
      columns: ["shop_id"]
isOneToOne: false
      referencedRelation: "shops"
      referencedColumns: ["id"]
    }
                  ]
                },"financial_admin_requests": {
                  Row: {
                    "action": string,"created_at": string,"idempotency_key": string,"payment_identity": string,"purchase_id": string | null,"request_fingerprint": string,"result": NonNullable<Json>,"shop_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"created_at"?: string,"idempotency_key": string,"payment_identity": string,"purchase_id"?: string | null,"request_fingerprint": string,"result"?: NonNullable<Json>,"shop_id": string
                  }
                  Update: {
                    "action"?: string,"created_at"?: string,"idempotency_key"?: string,"payment_identity"?: string,"purchase_id"?: string | null,"request_fingerprint"?: string,"result"?: NonNullable<Json>,"shop_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "financial_admin_requests_purchase_id_fkey"
      columns: ["purchase_id"]
isOneToOne: false
      referencedRelation: "order_pack_purchases"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "financial_admin_requests_shop_id_fkey"
      columns: ["shop_id"]
isOneToOne: false
      referencedRelation: "buyer_public_shops"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "financial_admin_requests_shop_id_fkey"
      columns: ["shop_id"]
isOneToOne: false
      referencedRelation: "shops"
      referencedColumns: ["id"]
    }
                  ]
                },"inventory_movements": {
                  Row: {
                    "actor_user_id": string | null,"created_at": string,"id": number,"movement_type": string,"product_id": string,"product_name_snapshot": string,"quantity_delta": number,"reason": string | null,"shop_id": string,"source_id": string | null,"source_type": string,"stock_after": number,"stock_before": number
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_user_id"?: string | null,"created_at"?: string,"id"?: never,"movement_type": string,"product_id": string,"product_name_snapshot": string,"quantity_delta": number,"reason"?: string | null,"shop_id": string,"source_id"?: string | null,"source_type": string,"stock_after": number,"stock_before": number
                  }
                  Update: {
                    "actor_user_id"?: string | null,"created_at"?: string,"id"?: never,"movement_type"?: string,"product_id"?: string,"product_name_snapshot"?: string,"quantity_delta"?: number,"reason"?: string | null,"shop_id"?: string,"source_id"?: string | null,"source_type"?: string,"stock_after"?: number,"stock_before"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "inventory_movements_shop_id_fkey"
      columns: ["shop_id"]
isOneToOne: false
      referencedRelation: "buyer_public_shops"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inventory_movements_shop_id_fkey"
      columns: ["shop_id"]
isOneToOne: false
      referencedRelation: "shops"
      referencedColumns: ["id"]
    }
                  ]
                },"mcp_audit_log": {
                  Row: {
                    "action": string,"actor_user_id": string,"after_revision": number | null,"before_revision": number | null,"created_at": string,"id": number,"mcp_tool": string,"request_id": string,"shop_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_user_id": string,"after_revision"?: number | null,"before_revision"?: number | null,"created_at"?: string,"id"?: never,"mcp_tool": string,"request_id": string,"shop_id": string
                  }
                  Update: {
                    "action"?: string,"actor_user_id"?: string,"after_revision"?: number | null,"before_revision"?: number | null,"created_at"?: string,"id"?: never,"mcp_tool"?: string,"request_id"?: string,"shop_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "mcp_audit_log_shop_id_fkey"
      columns: ["shop_id"]
isOneToOne: false
      referencedRelation: "buyer_public_shops"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "mcp_audit_log_shop_id_fkey"
      columns: ["shop_id"]
isOneToOne: false
      referencedRelation: "shops"
      referencedColumns: ["id"]
    }
                  ]
                },"ninjavan_rates": {
                  Row: {
                    "created_at": string,"destination_region": string,"destination_township": string,"fee": number,"id": string,"is_active": boolean,"origin_township": string,"source_label": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"destination_region": string,"destination_township": string,"fee": number,"id"?: string,"is_active"?: boolean,"origin_township": string,"source_label"?: string
                  }
                  Update: {
                    "created_at"?: string,"destination_region"?: string,"destination_township"?: string,"fee"?: number,"id"?: string,"is_active"?: boolean,"origin_township"?: string,"source_label"?: string
                  }
                  Relationships: [

                  ]
                },"notification_outbox": {
                  Row: {
                    "attempt_count": number,"channel": string,"created_at": string,"delivered_at": string | null,"event_key": string,"event_type": string,"id": string,"last_error": string | null,"lease_until": string | null,"next_attempt_at": string,"payload": NonNullable<Json>,"recipient": string | null,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempt_count"?: number,"channel": string,"created_at"?: string,"delivered_at"?: string | null,"event_key": string,"event_type": string,"id"?: string,"last_error"?: string | null,"lease_until"?: string | null,"next_attempt_at"?: string,"payload"?: NonNullable<Json>,"recipient"?: string | null,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "attempt_count"?: number,"channel"?: string,"created_at"?: string,"delivered_at"?: string | null,"event_key"?: string,"event_type"?: string,"id"?: string,"last_error"?: string | null,"lease_until"?: string | null,"next_attempt_at"?: string,"payload"?: NonNullable<Json>,"recipient"?: string | null,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [

                  ]
                },"order_items": {
                  Row: {
                    "id": string,"name": string,"order_id": string,"product_id": string | null,"qty": number,"unit_price": number,"variant_id": string | null,"variant_name": string | null,"variant_sku": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"name": string,"order_id": string,"product_id"?: string | null,"qty": number,"unit_price": number,"variant_id"?: string | null,"variant_name"?: string | null,"variant_sku"?: string | null
                  }
                  Update: {
                    "id"?: string,"name"?: string,"order_id"?: string,"product_id"?: string | null,"qty"?: number,"unit_price"?: number,"variant_id"?: string | null,"variant_name"?: string | null,"variant_sku"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_items_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "buyer_public_products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    }
                  ]
                },"order_pack_purchases": {
                  Row: {
                    "amount": number,"created_at": string,"id": string,"payment_method": string,"payment_ref_tail": string | null,"qty": number,"review_note": string | null,"reviewed_at": string | null,"screenshot_path": string,"shop_id": string,"status": string,"transaction_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"id"?: string,"payment_method": string,"payment_ref_tail"?: string | null,"qty": number,"review_note"?: string | null,"reviewed_at"?: string | null,"screenshot_path": string,"shop_id": string,"status"?: string,"transaction_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"id"?: string,"payment_method"?: string,"payment_ref_tail"?: string | null,"qty"?: number,"review_note"?: string | null,"reviewed_at"?: string | null,"screenshot_path"?: string,"shop_id"?: string,"status"?: string,"transaction_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_pack_purchases_shop_id_fkey"
      columns: ["shop_id"]
isOneToOne: false
      referencedRelation: "buyer_public_shops"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_pack_purchases_shop_id_fkey"
      columns: ["shop_id"]
isOneToOne: false
      referencedRelation: "shops"
      referencedColumns: ["id"]
    }
                  ]
                },"orders": {
                  Row: {
                    "checkout_request_fingerprint": string | null,"created_at": string,"customer_address": string | null,"customer_name": string,"customer_phone": string,"delivery_fee": number,"delivery_service": string | null,"grand_total": number,"id": string,"idempotency_key": string | null,"is_billable": boolean | null,"is_duplicate": boolean,"is_test": boolean,"item_total": number,"order_no": string,"origin_township": string | null,"payment_method": string,"payment_ref_tail": string | null,"region": string | null,"shop_id": string,"status": string,"township": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "checkout_request_fingerprint"?: string | null,"created_at"?: string,"customer_address"?: string | null,"customer_name": string,"customer_phone": string,"delivery_fee"?: number,"delivery_service"?: string | null,"grand_total"?: number,"id"?: string,"idempotency_key"?: string | null,"is_billable"?: never,"is_duplicate"?: boolean,"is_test"?: boolean,"item_total"?: number,"order_no": string,"origin_township"?: string | null,"payment_method": string,"payment_ref_tail"?: string | null,"region"?: string | null,"shop_id": string,"status"?: string,"township"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "checkout_request_fingerprint"?: string | null,"created_at"?: string,"customer_address"?: string | null,"customer_name"?: string,"customer_phone"?: string,"delivery_fee"?: number,"delivery_service"?: string | null,"grand_total"?: number,"id"?: string,"idempotency_key"?: string | null,"is_billable"?: never,"is_duplicate"?: boolean,"is_test"?: boolean,"item_total"?: number,"order_no"?: string,"origin_township"?: string | null,"payment_method"?: string,"payment_ref_tail"?: string | null,"region"?: string | null,"shop_id"?: string,"status"?: string,"township"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "orders_shop_id_fkey"
      columns: ["shop_id"]
isOneToOne: false
      referencedRelation: "buyer_public_shops"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_shop_id_fkey"
      columns: ["shop_id"]
isOneToOne: false
      referencedRelation: "shops"
      referencedColumns: ["id"]
    }
                  ]
                },"payment_accounts": {
                  Row: {
                    "account_name": string,"created_at": string,"id": string,"is_active": boolean,"phone": string,"provider": string,"shop_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_name": string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"phone": string,"provider": string,"shop_id": string
                  }
                  Update: {
                    "account_name"?: string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"phone"?: string,"provider"?: string,"shop_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "payment_accounts_shop_id_fkey"
      columns: ["shop_id"]
isOneToOne: false
      referencedRelation: "buyer_public_shops"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payment_accounts_shop_id_fkey"
      columns: ["shop_id"]
isOneToOne: false
      referencedRelation: "shops"
      referencedColumns: ["id"]
    }
                  ]
                },"payment_proofs": {
                  Row: {
                    "amount": number | null,"confidence": number | null,"created_at": string,"detected_plan": string | null,"id": string,"owner_id": string,"paid_at": string | null,"raw_extraction": Json | null,"receiver_name": string | null,"rejection_reason": string | null,"screenshot_url": string,"sender_name": string | null,"shop_id": string,"status": string,"transaction_id": string | null,"verified_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount"?: number | null,"confidence"?: number | null,"created_at"?: string,"detected_plan"?: string | null,"id"?: string,"owner_id": string,"paid_at"?: string | null,"raw_extraction"?: Json | null,"receiver_name"?: string | null,"rejection_reason"?: string | null,"screenshot_url": string,"sender_name"?: string | null,"shop_id": string,"status"?: string,"transaction_id"?: string | null,"verified_at"?: string | null
                  }
                  Update: {
                    "amount"?: number | null,"confidence"?: number | null,"created_at"?: string,"detected_plan"?: string | null,"id"?: string,"owner_id"?: string,"paid_at"?: string | null,"raw_extraction"?: Json | null,"receiver_name"?: string | null,"rejection_reason"?: string | null,"screenshot_url"?: string,"sender_name"?: string | null,"shop_id"?: string,"status"?: string,"transaction_id"?: string | null,"verified_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "payment_proofs_shop_id_fkey"
      columns: ["shop_id"]
isOneToOne: false
      referencedRelation: "buyer_public_shops"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payment_proofs_shop_id_fkey"
      columns: ["shop_id"]
isOneToOne: false
      referencedRelation: "shops"
      referencedColumns: ["id"]
    }
                  ]
                },"product_variants": {
                  Row: {
                    "color": string | null,"created_at": string,"id": string,"legacy_key": string | null,"name": string,"price": number | null,"product_id": string,"promo_price": number | null,"shop_id": string,"size": string | null,"sku": string | null,"status": string,"stock": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "color"?: string | null,"created_at"?: string,"id"?: string,"legacy_key"?: string | null,"name": string,"price"?: number | null,"product_id": string,"promo_price"?: number | null,"shop_id": string,"size"?: string | null,"sku"?: string | null,"status"?: string,"stock"?: number,"updated_at"?: string
                  }
                  Update: {
                    "color"?: string | null,"created_at"?: string,"id"?: string,"legacy_key"?: string | null,"name"?: string,"price"?: number | null,"product_id"?: string,"promo_price"?: number | null,"shop_id"?: string,"size"?: string | null,"sku"?: string | null,"status"?: string,"stock"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_variants_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "buyer_public_products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_variants_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_variants_shop_id_fkey"
      columns: ["shop_id"]
isOneToOne: false
      referencedRelation: "buyer_public_shops"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_variants_shop_id_fkey"
      columns: ["shop_id"]
isOneToOne: false
      referencedRelation: "shops"
      referencedColumns: ["id"]
    }
                  ]
                },"products": {
                  Row: {
                    "arrival_date": string | null,"category": string | null,"color": string | null,"created_at": string,"description": string,"id": string,"images": (string)[],"is_promotion": boolean,"item_code": string | null,"name": string,"price": number,"promo_price": number | null,"shop_id": string,"size": string | null,"status": string,"stock": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "arrival_date"?: string | null,"category"?: string | null,"color"?: string | null,"created_at"?: string,"description"?: string,"id"?: string,"images"?: (string)[],"is_promotion"?: boolean,"item_code"?: string | null,"name": string,"price": number,"promo_price"?: number | null,"shop_id": string,"size"?: string | null,"status"?: string,"stock"?: number,"updated_at"?: string
                  }
                  Update: {
                    "arrival_date"?: string | null,"category"?: string | null,"color"?: string | null,"created_at"?: string,"description"?: string,"id"?: string,"images"?: (string)[],"is_promotion"?: boolean,"item_code"?: string | null,"name"?: string,"price"?: number,"promo_price"?: number | null,"shop_id"?: string,"size"?: string | null,"status"?: string,"stock"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "products_shop_id_fkey"
      columns: ["shop_id"]
isOneToOne: false
      referencedRelation: "buyer_public_shops"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "products_shop_id_fkey"
      columns: ["shop_id"]
isOneToOne: false
      referencedRelation: "shops"
      referencedColumns: ["id"]
    }
                  ]
                },"shipping_zones": {
                  Row: {
                    "created_at": string,"fee": number,"id": string,"region": string,"shop_id": string,"township": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"fee"?: number,"id"?: string,"region": string,"shop_id": string,"township": string
                  }
                  Update: {
                    "created_at"?: string,"fee"?: number,"id"?: string,"region"?: string,"shop_id"?: string,"township"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "shipping_zones_shop_id_fkey"
      columns: ["shop_id"]
isOneToOne: false
      referencedRelation: "buyer_public_shops"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "shipping_zones_shop_id_fkey"
      columns: ["shop_id"]
isOneToOne: false
      referencedRelation: "shops"
      referencedColumns: ["id"]
    }
                  ]
                },"shop_applications": {
                  Row: {
                    "amount": number,"created_at": string,"owner_id": string,"payment_method": string,"payment_ref_tail": string | null,"plan": string,"review_note": string | null,"reviewed_at": string | null,"screenshot_path": string | null,"status": string,"transaction_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"owner_id": string,"payment_method": string,"payment_ref_tail"?: string | null,"plan": string,"review_note"?: string | null,"reviewed_at"?: string | null,"screenshot_path"?: string | null,"status"?: string,"transaction_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"owner_id"?: string,"payment_method"?: string,"payment_ref_tail"?: string | null,"plan"?: string,"review_note"?: string | null,"reviewed_at"?: string | null,"screenshot_path"?: string | null,"status"?: string,"transaction_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [

                  ]
                },"shop_entitlements": {
                  Row: {
                    "active": boolean,"cycle_end": string | null,"cycle_start": string | null,"monthly_quota": number,"monthly_used": number,"pending_plan": string | null,"plan": string,"purchased_balance": number,"shop_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"cycle_end"?: string | null,"cycle_start"?: string | null,"monthly_quota"?: number,"monthly_used"?: number,"pending_plan"?: string | null,"plan": string,"purchased_balance"?: number,"shop_id": string,"updated_at"?: string
                  }
                  Update: {
                    "active"?: boolean,"cycle_end"?: string | null,"cycle_start"?: string | null,"monthly_quota"?: number,"monthly_used"?: number,"pending_plan"?: string | null,"plan"?: string,"purchased_balance"?: number,"shop_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "shop_entitlements_shop_id_fkey"
      columns: ["shop_id"]
isOneToOne: true
      referencedRelation: "buyer_public_shops"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "shop_entitlements_shop_id_fkey"
      columns: ["shop_id"]
isOneToOne: true
      referencedRelation: "shops"
      referencedColumns: ["id"]
    }
                  ]
                },"shops": {
                  Row: {
                    "created_at": string,"default_delivery_fee": number,"delivery_service": string,"id": string,"is_active": boolean,"logo_url": string | null,"name": string,"origin_region": string | null,"origin_township": string | null,"owner_id": string,"phone": string | null,"plan": string,"platform_suspended": boolean,"seller_is_active": boolean,"slug": string,"theme": NonNullable<Json>,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"default_delivery_fee"?: number,"delivery_service"?: string,"id"?: string,"is_active"?: boolean,"logo_url"?: string | null,"name": string,"origin_region"?: string | null,"origin_township"?: string | null,"owner_id": string,"phone"?: string | null,"plan"?: string,"platform_suspended"?: boolean,"seller_is_active"?: boolean,"slug": string,"theme"?: NonNullable<Json>,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"default_delivery_fee"?: number,"delivery_service"?: string,"id"?: string,"is_active"?: boolean,"logo_url"?: string | null,"name"?: string,"origin_region"?: string | null,"origin_township"?: string | null,"owner_id"?: string,"phone"?: string | null,"plan"?: string,"platform_suspended"?: boolean,"seller_is_active"?: boolean,"slug"?: string,"theme"?: NonNullable<Json>,"updated_at"?: string
                  }
                  Relationships: [

                  ]
                },"store_designs": {
                  Row: {
                    "draft_document": NonNullable<Json>,"draft_revision": number,"previous_published_document": Json | null,"published_at": string | null,"published_document": NonNullable<Json>,"published_revision": number,"shop_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "draft_document": NonNullable<Json>,"draft_revision"?: number,"previous_published_document"?: Json | null,"published_at"?: string | null,"published_document": NonNullable<Json>,"published_revision"?: number,"shop_id": string,"updated_at"?: string
                  }
                  Update: {
                    "draft_document"?: NonNullable<Json>,"draft_revision"?: number,"previous_published_document"?: Json | null,"published_at"?: string | null,"published_document"?: NonNullable<Json>,"published_revision"?: number,"shop_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "store_designs_shop_id_fkey"
      columns: ["shop_id"]
isOneToOne: true
      referencedRelation: "buyer_public_shops"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "store_designs_shop_id_fkey"
      columns: ["shop_id"]
isOneToOne: true
      referencedRelation: "shops"
      referencedColumns: ["id"]
    }
                  ]
                },"store_media": {
                  Row: {
                    "byte_size": number,"checksum": string | null,"created_at": string,"id": string,"mime_type": string,"shop_id": string,"storage_path": string,"storefront_authorized": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "byte_size": number,"checksum"?: string | null,"created_at"?: string,"id"?: string,"mime_type": string,"shop_id": string,"storage_path": string,"storefront_authorized"?: boolean
                  }
                  Update: {
                    "byte_size"?: number,"checksum"?: string | null,"created_at"?: string,"id"?: string,"mime_type"?: string,"shop_id"?: string,"storage_path"?: string,"storefront_authorized"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "store_media_shop_id_fkey"
      columns: ["shop_id"]
isOneToOne: false
      referencedRelation: "buyer_public_shops"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "store_media_shop_id_fkey"
      columns: ["shop_id"]
isOneToOne: false
      referencedRelation: "shops"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "buyer_public_payment_accounts": {
                  Row: {
                    "account_name": string,"phone": string,"provider": string,"shop_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "payment_accounts_shop_id_fkey"
      columns: ["shop_id"]
isOneToOne: false
      referencedRelation: "buyer_public_shops"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payment_accounts_shop_id_fkey"
      columns: ["shop_id"]
isOneToOne: false
      referencedRelation: "shops"
      referencedColumns: ["id"]
    }
                  ]
                },"buyer_public_product_variants": {
                  Row: {
                    "color": string | null,"created_at": string,"id": string,"name": string,"price": number | null,"product_id": string,"promo_price": number | null,"shop_id": string,"size": string | null,"sku": string | null,"status": string,"stock": number
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "product_variants_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "buyer_public_products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_variants_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_variants_shop_id_fkey"
      columns: ["shop_id"]
isOneToOne: false
      referencedRelation: "buyer_public_shops"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_variants_shop_id_fkey"
      columns: ["shop_id"]
isOneToOne: false
      referencedRelation: "shops"
      referencedColumns: ["id"]
    }
                  ]
                },"buyer_public_products": {
                  Row: {
                    "arrival_date": string | null,"category": string | null,"color": string | null,"created_at": string,"description": string,"id": string,"images": (string)[],"is_promotion": boolean,"name": string,"price": number,"promo_price": number | null,"shop_id": string,"size": string | null,"status": string,"stock": number
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "products_shop_id_fkey"
      columns: ["shop_id"]
isOneToOne: false
      referencedRelation: "buyer_public_shops"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "products_shop_id_fkey"
      columns: ["shop_id"]
isOneToOne: false
      referencedRelation: "shops"
      referencedColumns: ["id"]
    }
                  ]
                },"buyer_public_shipping_zones": {
                  Row: {
                    "fee": number,"region": string,"shop_id": string,"township": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "shipping_zones_shop_id_fkey"
      columns: ["shop_id"]
isOneToOne: false
      referencedRelation: "buyer_public_shops"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "shipping_zones_shop_id_fkey"
      columns: ["shop_id"]
isOneToOne: false
      referencedRelation: "shops"
      referencedColumns: ["id"]
    }
                  ]
                },"buyer_public_shops": {
                  Row: {
                    "default_delivery_fee": number,"delivery_service": string,"id": string,"logo_url": string | null,"name": string,"origin_region": string | null,"origin_township": string | null,"slug": string,"theme": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                           "default_delivery_fee"?: number | null,"delivery_service"?: string | null,"id"?: string | null,"logo_url"?: string | null,"name"?: string | null,"origin_region"?: string | null,"origin_township"?: string | null,"slug"?: string | null,"theme"?: Json | null
                         }
                        Update: {
                           "default_delivery_fee"?: number | null,"delivery_service"?: string | null,"id"?: string | null,"logo_url"?: string | null,"name"?: string | null,"origin_region"?: string | null,"origin_township"?: string | null,"slug"?: string | null,"theme"?: Json | null
                         }
                        Relationships: [

                  ]
                },"shop_monthly_usage": {
                  Row: {
                    "billable_orders": number | null,"month": string | null,"shop_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "orders_shop_id_fkey"
      columns: ["shop_id"]
isOneToOne: false
      referencedRelation: "buyer_public_shops"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_shop_id_fkey"
      columns: ["shop_id"]
isOneToOne: false
      referencedRelation: "shops"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Functions: {
            "activate_plan_from_verified_payment":
{ Args: { "p_amount": number,"p_confidence": number,"p_paid_at": string,"p_payment_id": string,"p_raw_extraction"?: Json,"p_receiver_name": string,"p_sender_name": string,"p_transaction_id": string }; Returns: Json
                           },
"adjust_own_product_stock":
{ Args: { "p_product_id": string,"p_quantity_delta": number,"p_reason": string }; Returns: Json
                           },
"admin_activate_subscription":
{ Args: { "p_idempotency_key": string,"p_payment_identity": string,"p_plan": string,"p_shop_id": string }; Returns: Json
                           },
"admin_adjust_entitlement":
{ Args: { "p_monthly_delta": number,"p_note"?: string,"p_purchased_delta": number,"p_shop_id": string }; Returns: undefined
                           },
"admin_cancel_subscription":
{ Args: { "p_shop_id": string }; Returns: undefined
                           },
"admin_credit_order_pack":
{ Args: { "p_idempotency_key": string,"p_payment_identity": string,"p_purchase_id": string }; Returns: Json
                           },
"admin_renew_subscription":
{ Args: { "p_idempotency_key": string,"p_payment_identity": string,"p_shop_id": string }; Returns: Json
                           },
"admin_schedule_downgrade":
{ Args: { "p_shop_id": string,"p_target_plan": string }; Returns: undefined
                           },
"admin_upgrade_plan":
{ Args: { "p_idempotency_key": string,"p_payment_identity": string,"p_shop_id": string }; Returns: Json
                           },
"claim_financial_admin_request":
{ Args: { "p_action": string,"p_idempotency_key": string,"p_payment_identity": string,"p_purchase_id": string,"p_request_fingerprint": string,"p_shop_id": string }; Returns: Json
                           },
"current_shop_entitlement":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"current_shop_usage":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"enforce_own_mcp_rate_limit":
{ Args: { "p_action": string }; Returns: undefined
                           },
"enqueue_notification":
{ Args: { "p_event_key": string,"p_event_type": string,"p_payload"?: Json,"p_recipient": string }; Returns: string
                           },
"finish_financial_admin_request":
{ Args: { "p_idempotency_key": string,"p_result": Json }; Returns: Json
                           },
"load_best_selling_product_ids":
{ Args: { "p_limit"?: number,"p_shop_slug": string }; Returns: {
              "product_id": string,"quantity": number
            }[]
                           },
"load_own_store_design":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"load_published_store_design":
{ Args: { "p_shop_slug": string }; Returns: Json
                           },
"lookup_order":
{ Args: { "p_order_no": string,"p_phone": string,"p_shop_slug": string }; Returns: Json
                           },
"mcp_attach_product_photo":
{ Args: { "p_fingerprint": string,"p_id": string,"p_request_id": string,"p_shop_id": string,"p_url": string }; Returns: Json
                           },
"mcp_create_product_draft":
{ Args: { "p_category": string,"p_description": string,"p_id": string,"p_item_code": string,"p_name": string,"p_price": number,"p_request_id": string,"p_shop_id": string,"p_stock": number }; Returns: Json
                           },
"mcp_create_shop":
{ Args: { "p_delivery_fee": number,"p_delivery_service": string,"p_name": string,"p_phone": string,"p_region": string,"p_request_id": string,"p_slug": string,"p_township": string }; Returns: Json
                           },
"mcp_set_product_visibility":
{ Args: { "p_id": string,"p_request_id": string,"p_shop_id": string,"p_status": string }; Returns: Json
                           },
"mcp_update_order_status":
{ Args: { "p_expected_updated_at": string,"p_order_no": string,"p_request_id": string,"p_shop_id": string,"p_status": string,"p_verified_payment": boolean }; Returns: Json
                           },
"minishop_chatgpt_token_hook":
{ Args: { "event": Json }; Returns: Json
                           },
"place_order":
{ Args: { "p_customer_name": string,"p_customer_phone": string,"p_expected_delivery_fee": number,"p_expected_item_total": number,"p_idempotency_key"?: string,"p_items": Json,"p_payment_method": string,"p_payment_ref_tail": string,"p_region": string,"p_shop_slug": string,"p_street": string,"p_township": string }; Returns: Json
                           } |
{ Args: { "p_customer_name": string,"p_customer_phone": string,"p_idempotency_key"?: string,"p_items": Json,"p_payment_method": string,"p_payment_ref_tail": string,"p_region": string,"p_shop_slug": string,"p_street": string,"p_township": string }; Returns: Json
                           },
"publish_store_design_draft":
{ Args: { "p_expected_draft_revision": number }; Returns: Json
                           },
"quote_order":
{ Args: { "p_items": Json,"p_region": string,"p_shop_slug": string,"p_township": string }; Returns: Json
                           },
"replace_product_variants":
{ Args: { "p_product_id": string,"p_variants": Json }; Returns: {
              "color": string | null,
"created_at": string,
"id": string,
"legacy_key": string | null,
"name": string,
"price": number | null,
"product_id": string,
"promo_price": number | null,
"shop_id": string,
"size": string | null,
"sku": string | null,
"status": string,
"stock": number,
"updated_at": string
            }[]
                          SetofOptions: {
        from: "*"
        to: "product_variants"
        isOneToOne: false
        isSetofReturn: true
      } },
"resolve_delivery_fee":
{ Args: { "p_region": string,"p_shop_id": string,"p_township": string }; Returns: number
                           },
"review_application_and_notify":
{ Args: { "p_owner_id": string,"p_review_note"?: string,"p_status": string }; Returns: Json
                           },
"rollback_store_design_published":
{ Args: { "p_expected_published_revision": number }; Returns: Json
                           },
"save_product_with_variants":
{ Args: { "p_product": Json,"p_product_id": string,"p_variants"?: Json }; Returns: Json
                           },
"save_store_design_draft":
{ Args: { "p_document": Json,"p_expected_revision": number }; Returns: Json
                           },
"superadmin_platform_metrics":
{ Args: Record<PropertyKey, never>; Returns: {
              "active_shops": number,"pending_applications": number,"pending_order_packs": number,"recorded_revenue": number,"shops": number
            }[]
                           },
"update_order_status_and_notify":
{ Args: { "p_order_no": string,"p_shop_id": string,"p_status": string }; Returns: string
                           },
"usage_tier":
{ Args: { "p_count": number }; Returns: string
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {

          }
        }
} as const
