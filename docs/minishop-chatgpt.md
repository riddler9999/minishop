# MiniShop ChatGPT seller workspace

The seller connects an existing MiniShop account in ChatGPT and manages the same store, catalog, orders and design used by the website. Buyers use each store's shareable storefront URL.

Seller workflows include first-store creation, draft products and PNG/WebP photos, product visibility, order reads and status updates, design customization and publishing, and current entitlement status. The interactive design widget renders the saved freeform draft for Home, Products and Product Detail, using the same renderer contract as the storefront. It uses current catalog data, does not place orders, and rejects interactive navigation when its draft revision has been replaced. Paid signup, payment proof and subscription changes are handled by the MiniShop website.

## Preview setup

1. Use an isolated Supabase project with the existing schema and the reconciled migration history including seller migrations 0044–0045. Ensure the Vercel preview uses that project's Supabase configuration.
2. Enable Supabase OAuth 2.1 with authorization path /oauth/consent. Register the exact redirect URI supplied by the ChatGPT connection. Review the production sign-in configuration before any rollout.
3. Verify the connector callback and register the intended ChatGPT OAuth client ID before consent. The package template is not deployable with an unapproved dynamic ID; match its client mode to the actual registered connector. Do not remove the client allowlist to make OAuth work. As a database administrator, insert the client ID and HTTPS endpoint URL into private.minishop_chatgpt_oauth_clients. Enable public.minishop_chatgpt_token_hook as the Custom Access Token Hook. If the project already has a hook, integrate the resource-binding rule into it.
4. Set MINISHOP_CHATGPT_RESOURCE to the deployed /api/chatgpt endpoint and MINISHOP_STOREFRONT_ORIGIN to the storefront origin. Set MINISHOP_CHATGPT_CLIENT_IDS and VITE_MINISHOP_CHATGPT_CLIENT_IDS to the registered client IDs, then rebuild. Set MINISHOP_CHATGPT_FILE_HOSTS to the exact ChatGPT file download hostnames verified in the preview.
5. Test the standard MCP handshake, consent, refresh, two independent sellers, first store, product image and order changes, website checkout and live design publishing in preview. Confirm buyer visibility and absence of cross-tenant access.
6. The package source under plugins/minishop contains draft production URLs. Confirm the hosted OAuth metadata and tool scan before packaging and submission. Use the registered OAuth client type and verified URLs for the environment being reviewed.

## Ordering and release verification

- Production already lists the variant and media migrations represented by local files 0039–0042. Preserve them as history; do not replay them over Production. The integration candidate includes the reserved 0043 checkout recheck from PR #194, for isolated validation only; it has not been applied to Production. Issue #200 records that 0044–0045 already exist on Production by name and catalog evidence. Do not replay them; reconcile the complete remote timestamp history and verify the Auth hook configuration. Production application of 0043 requires separate owner authorization and runtime evidence. A rollback must restore only the previous 10-argument function definition from 0040 after reviewing grants and active callers, never replay all of 0040.
- The production app must not be replaced until an isolated hosted Preview validates seller OAuth (including refresh and a second seller), design publish/rollback, MCP widgets, and checkout. GitHub Actions is not a release gate for this release; do not trigger it.
