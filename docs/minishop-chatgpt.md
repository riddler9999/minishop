# MiniShop ChatGPT seller workspace

The seller connects an existing MiniShop account in ChatGPT and manages the same store, catalog, orders and design used by the website. Buyers use each store's shareable storefront URL.

Seller workflows include first-store creation, draft products and PNG/WebP photos, product visibility, order reads and status updates, design customization and publishing, and current entitlement status. The in-chat design card summarizes the draft. The existing Store Builder provides the complete storefront preview. Paid signup, payment proof and subscription changes are handled by the MiniShop website.

## Preview setup

1. Use an isolated Supabase project with the existing schema and migrations 0039–0040. Ensure the Vercel preview uses that project's Supabase configuration.
2. Enable Supabase OAuth 2.1 with authorization path /oauth/consent. Register the exact redirect URI supplied by the ChatGPT connection. Review the production sign-in configuration before any rollout.
3. Register or capture the intended ChatGPT OAuth client ID. As a database administrator, insert the client ID and HTTPS endpoint URL into private.minishop_chatgpt_oauth_clients. Enable public.minishop_chatgpt_token_hook as the Custom Access Token Hook. If the project already has a hook, integrate the resource-binding rule into it.
4. Set MINISHOP_CHATGPT_RESOURCE to the deployed /api/chatgpt endpoint and MINISHOP_STOREFRONT_ORIGIN to the storefront origin. Set MINISHOP_CHATGPT_CLIENT_IDS and VITE_MINISHOP_CHATGPT_CLIENT_IDS to the registered client IDs, then rebuild. Set MINISHOP_CHATGPT_FILE_HOSTS to the exact ChatGPT file download hostnames verified in the preview.
5. Test the standard MCP handshake, consent, refresh, two independent sellers, first store, product image and order changes, website checkout and live design publishing in preview. Confirm buyer visibility and absence of cross-tenant access.
6. The package source under plugins/minishop contains draft production URLs. Confirm the hosted OAuth metadata and tool scan before packaging and submission. Use the registered OAuth client type and verified URLs for the environment being reviewed.
