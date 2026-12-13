import {createClient, type SupabaseClient} from '@supabase/supabase-js';
import {McpError} from './errors.js';

export interface ChatGptConfig {
  resource: string;
  issuer: string;
  storefrontOrigin: string;
  publicKey: string;
  clientIds: string[];
}

export interface ChatGptSeller {
  userId: string;
  shop: {id: string; name: string; slug: string} | null;
  supabase: SupabaseClient;
}

export function readChatGptConfig(): ChatGptConfig | null {
  const resource = process.env.MINISHOP_CHATGPT_RESOURCE;
  const key = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  const project = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const storefront = process.env.MINISHOP_STOREFRONT_ORIGIN;
  if (!resource || !project || !storefront || !key) return null;
  try {
    const urls = [new URL(resource), new URL(project), new URL(storefront)] as const;
    if (urls.some((url) => url.protocol !== 'https:' || url.username || url.password || url.search || url.hash)) return null;
    const [endpoint, backend, site] = urls;
    if (endpoint.pathname !== '/api/chatgpt' || backend.pathname !== '/' || site.pathname !== '/') return null;
    return {
      resource: endpoint.href,
      issuer: backend.origin + '/auth/v1',
      storefrontOrigin: site.origin,
      publicKey: key,
      clientIds: (process.env.MINISHOP_CHATGPT_CLIENT_IDS || '').split(',').map((id) => id.trim()).filter(Boolean),
    };
  } catch {
    return null;
  }
}

export function resourceMetadataUrl(config: ChatGptConfig) {
  return new URL('/.well-known/oauth-protected-resource/api/chatgpt', config.resource).href;
}

/** Run only after Supabase has verified the token signature. */
export function isChatGptToken(claims: Record<string, unknown>, config: ChatGptConfig, now = Date.now() / 1000) {
  const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  const matches = audiences.includes(config.resource) ||
    (audiences.includes('authenticated') && claims.resource === config.resource);
  return claims.iss === config.issuer && matches
    && typeof claims.sub === 'string' && claims.sub.length > 0 && claims.role === 'authenticated'
    && typeof claims.client_id === 'string' && config.clientIds.includes(claims.client_id)
    && typeof claims.exp === 'number' && claims.exp > now
    && (claims.nbf === undefined || (typeof claims.nbf === 'number' && claims.nbf <= now));
}

export async function authenticateChatGptSeller(header: string | undefined, config: ChatGptConfig): Promise<ChatGptSeller> {
  const token = header?.match(/^Bearer ([^\s]+)$/i)?.[1];
  if (!token) throw new McpError('AUTH_REQUIRED', 401, 'Connect your MiniShop seller account.');
  const supabase = createClient(new URL(config.issuer).origin, config.publicKey, {
    auth: {persistSession: false, autoRefreshToken: false, detectSessionInUrl: false},
    global: {headers: {Authorization: 'Bearer ' + token}},
  });
  const {data, error} = await supabase.auth.getClaims(token);
  const claims = data?.claims;
  if (error || !claims || !isChatGptToken(claims as Record<string, unknown>, config)) {
    throw new McpError('TOKEN_EXPIRED', 401, 'Reconnect your MiniShop seller account.');
  }
  const {data: shop, error: shopError} = await supabase.from('shops').select('id,name,slug').eq('owner_id', claims.sub).maybeSingle();
  if (shopError) throw new McpError('INTERNAL_ERROR', 500, 'Unable to load the MiniShop account.');
  return {userId: claims.sub, shop, supabase};
}
