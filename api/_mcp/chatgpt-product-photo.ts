import {createHash, randomUUID} from 'node:crypto';
import {z} from 'zod';
import {MAX_IMAGE_BYTES} from '../../src/core/storage/imageUpload.js';
import {PRODUCT_IMAGES_BUCKET} from '../../src/core/storage/buckets.js';
import {McpError} from './errors.js';
import {sellerShop} from './chatgpt-operations.js';
import type {ChatGptSeller} from './chatgpt-auth.js';

export const productPhotoInput = z.strictObject({
  id: z.uuid(),
  photo: z.strictObject({
    download_url: z.string().url().max(6000),
    file_id: z.string().min(1).max(200),
    mime_type: z.string().optional(),
    file_name: z.string().optional(),
  }),
});

export function isAllowedPhotoUrl(url: URL, hosts: ReadonlySet<string>) {
  return url.protocol === 'https:' && !url.username && !url.password && !url.port && !url.hash && hosts.has(url.hostname);
}

async function downloadPhoto(value: string) {
  const hosts = new Set((process.env.MINISHOP_CHATGPT_FILE_HOSTS || '').split(',').map((host) => host.trim().toLowerCase()).filter(Boolean));
  if (!hosts.size) throw new McpError('INTERNAL_ERROR', 503, 'ChatGPT photo uploads are unavailable.');
  const url = new URL(value);
  if (!isAllowedPhotoUrl(url, hosts)) throw new McpError('INVALID_ARGUMENTS', 400, 'Choose an image attached to this chat.');
  const response = await fetch(url, {redirect: 'error', signal: AbortSignal.timeout(10_000)});
  if (!response.ok || !response.body) throw new McpError('INVALID_ARGUMENTS', 400, 'Attach the photo again.');
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.length;
      if (size > MAX_IMAGE_BYTES) throw new McpError('INVALID_ARGUMENTS', 400, 'Choose an image no larger than 5 MB.');
      chunks.push(chunk.value);
    }
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
  const image = Buffer.concat(chunks);
  const png = image.length >= 33 && image.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))
    && image.toString('ascii',12,16) === 'IHDR';
  const webp = image.length >= 20 && image.toString('ascii',0,4) === 'RIFF'
    && image.toString('ascii',8,12) === 'WEBP' && image.readUInt32LE(4) === image.length - 8;
  if (!png && !webp) throw new McpError('INVALID_ARGUMENTS', 400, 'Choose a PNG or WebP image.');
  return {image, extension: png ? 'png' : 'webp'};
}

export async function attachProductPhoto(seller: ChatGptSeller, input: z.infer<typeof productPhotoInput>, requestId: string) {
  const shopId = sellerShop(seller).id;
  const client = seller.supabase;
  const {data: product, error} = await client.from('products').select('id,images').eq('shop_id',shopId).eq('id',input.id).maybeSingle();
  if (error) throw new McpError('INTERNAL_ERROR',500,'Unable to load the product.');
  if (!product) throw new McpError('RESOURCE_NOT_FOUND',404,'Product not found.');
  const {image, extension} = await downloadPhoto(input.photo.download_url);
  const fingerprint = createHash('sha256').update(image).digest('hex') + '.' + extension;
  if ((product.images as string[]).some((url) => url.endsWith('-' + fingerprint))) return {changed:false,id:input.id};
  const path = [shopId,input.id,'chatgpt-' + randomUUID() + '-' + fingerprint].join('/');
  const storage = client.storage.from(PRODUCT_IMAGES_BUCKET);
  const {error: uploadError} = await storage.upload(path,image,{contentType:'image/' + extension,upsert:false});
  if (uploadError) throw new McpError('INTERNAL_ERROR',500,'Unable to store the product photo.');
  const {data, error: attachError} = await client.rpc('mcp_attach_product_photo',{
    p_shop_id: shopId,p_id:input.id,p_url:storage.getPublicUrl(path).data.publicUrl,
    p_fingerprint:fingerprint,p_request_id:requestId,
  });
  if (!attachError && data?.changed === true) return {changed:true,id:input.id};
  // A unique object path permits cleanup on a confirmed rollback. Keep the
  // object when a connection failure leaves the database outcome ambiguous.
  if (attachError?.message?.startsWith('minishop_mcp_') || (!attachError && data?.changed === false)) {
    await storage.remove([path]);
  }
  if (attachError?.message === 'minishop_mcp_photo_limit') throw new McpError('INVALID_ARGUMENTS',400,'The product photo limit was reached.');
  if (attachError?.message === 'minishop_mcp_not_found') throw new McpError('RESOURCE_NOT_FOUND',404,'Product not found.');
  if (attachError || !data) throw new McpError('INTERNAL_ERROR',500,'Photo attachment could not be confirmed. Refresh the product before retrying.');
  return {changed:false,id:input.id};
}
