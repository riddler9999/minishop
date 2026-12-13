import {z} from 'zod';
import {validateFreeform,readFreeform,compileFreeform,previewHtml,type FreeformPage,type FreeformProduct} from '../../src/domain/storeDesign/freeform.js';
import {normalizeStoreDesign} from '../../src/domain/storeDesign/normalize.js';
import {mapProductRow} from '../_map.js';
import {McpError} from './errors.js';
import type {ChatGptSeller} from './chatgpt-auth.js';
import {sellerShop} from './chatgpt-operations.js';

const node=z.record(z.string(),z.unknown()).describe('Generic nested element: tag, text OR bind, children, style and mobile (camelCase CSS string values), optional repeat, action, slot, entrance. No HTML or JavaScript.');
const revision=z.number().int().positive();
export const saveFreeformInput=z.strictObject({expectedRevision:revision,design:z.strictObject({version:z.literal(1),pages:z.strictObject({home:node,collection:node,product:node})})});
export const previewFreeformInput=z.strictObject({productId:z.uuid().optional(),category:z.string().trim().min(1).max(200).optional(),expectedRevision:revision.optional()}).refine(input=>!(input.productId&&input.category),'Choose a product or category, not both.');
export const publishFreeformInput=z.strictObject({expectedRevision:revision,confirmed:z.literal(true)});
export const rollbackFreeformInput=z.strictObject({expectedRevision:revision,confirmed:z.literal(true)});
const guide={version:1,tags:'main div section article header footer nav h1 h2 h3 h4 p span strong em small ul ol li figure figcaption img a',fields:['tag','text','bind','children','style','mobile','entrance','repeat','action','slot'],bindings:['shop.name','product.name','product.price','product.stock','product.description','product.category','product.image','category.name'],repeat:['products','categories'],actions:['home','collection','product','category','cart'],requirements:'Create original nested pages home, collection, product. Collection must repeat live products. In product page include exactly one {tag:"div",slot:"commerce"} for trusted purchase controls. Use links with tag a and action. For product images use img and bind product.image. Use camelCase CSS properties and string values. Optional entrance motion uses duration in 80–1200ms plus x/y in ±96px, scale 0.75–1.25, opacity 0–1, and delay 0–400ms. No raw scripts, external resources, or fixed theme selection.'};
function errorFor(error:{message?:string}|null):never {
  if(error?.message?.includes('store_design_conflict')) throw new McpError('STORE_DESIGN_CONFLICT',409,'Design revision changed. Reload the current draft.');
  throw new McpError('INTERNAL_ERROR',500,'Store design operation failed.');
}
export function assertPreviewRevision(actual:number,expected?:number){
  if(expected!==undefined&&actual!==expected)throw new McpError('STORE_DESIGN_CONFLICT',409,'Design revision changed. Reload the current draft.');
}
export function createFreeformOperations(seller:ChatGptSeller,origin:string){
  const shop=sellerShop(seller),client=seller.supabase,basePath='/s/'+encodeURIComponent(shop.slug);
  async function load(){const {data,error}=await client.rpc('load_own_store_design');if(error||!data)errorFor(error);return data as Record<string,unknown>;}
  function activeProducts(){
    return client.from('products').select('id,shop_id,name,description,category,color,size,price,promo_price,is_promotion,stock,status,images,arrival_date,created_at').eq('shop_id',shop.id).eq('status','active');
  }
  async function catalog(category?:string):Promise<FreeformProduct[]>{
    const query=activeProducts();
    const {data,error}=await (category?query.eq('category',category):query).order('created_at',{ascending:false}).order('id').limit(12);
    if(error)errorFor(error);
    return (data||[]).map(mapProductRow);
  }
  function designOf(raw:unknown){return raw&&typeof raw==='object'?readFreeform((raw as Record<string,unknown>).freeform):undefined;}
  async function preview(row:Record<string,unknown>,input:z.infer<typeof previewFreeformInput>){
    const {productId,category,expectedRevision}=input;
    const draftRevision=Number(row.draft_revision);
    assertPreviewRevision(draftRevision,expectedRevision);
    const design=designOf(row.draft_document);if(!design)throw new McpError('INVALID_ARGUMENTS',400,'No freeform draft. Generate a design first.');
    const products=await catalog();
    const collection=category?await catalog(category):products;
    let product=products.find(p=>p.id===productId)??collection[0]??null;
    if(productId&&!products.some(p=>p.id===productId)){
      const {data,error}=await activeProducts().eq('id',productId).maybeSingle();
      if(error)errorFor(error);
      if(!data)throw new McpError('RESOURCE_NOT_FOUND',404,'Product not found.');
      product=mapProductRow(data);
    }
    const context={shopName:shop.name,basePath,origin,products,product,categories:[...new Set(products.flatMap(p=>p.category?[p.category]:[]))]};
    const pages=Object.fromEntries((['home','collection','product'] as FreeformPage[]).map(page=>[page,previewHtml(compileFreeform(design,page,page==='collection'?{...context,products:collection}:context),basePath)]));
    return {draftRevision,publishedRevision:Number(row.published_revision),storefrontUrl:origin+basePath,preview:{pages,productId:product?.id??null,basePath,category:category??null}};
  }
  return {
    async context(){const row=await load();return {shop:{name:shop.name,slug:shop.slug},draftRevision:Number(row.draft_revision),publishedRevision:Number(row.published_revision),design:designOf(row.draft_document)??null,products:await catalog(),guide};},
    async save(input:z.infer<typeof saveFreeformInput>){
      let design;try{design=validateFreeform(input.design);}catch(error){throw new McpError('INVALID_ARGUMENTS',400,error instanceof Error?error.message:'Invalid freeform design.');}
      const row=await load();if(Number(row.draft_revision)!==input.expectedRevision)throw new McpError('STORE_DESIGN_CONFLICT',409,'Design revision changed. Reload the current draft.');
      const document={...normalizeStoreDesign(row.draft_document),freeform:design};
      const {data,error}=await client.rpc('save_store_design_draft',{p_expected_revision:input.expectedRevision,p_document:document});if(error||!data)errorFor(error);
      return {draftRevision:Number(data.revision),publishedRevision:Number(row.published_revision),saved:true,storefrontUrl:origin+basePath,designMode:'freeform'};
    },
    async preview(input:z.infer<typeof previewFreeformInput>){return preview(await load(),input);},
    async publish(input:z.infer<typeof publishFreeformInput>){const row=await load();if(!designOf(row.draft_document))throw new McpError('PUBLISH_VALIDATION_FAILED',422,'No valid freeform draft.');
      const {data,error}=await client.rpc('publish_store_design_draft',{p_expected_draft_revision:input.expectedRevision});if(error||!data)errorFor(error);return {published:true,draftRevision:Number(data.draft_revision),publishedRevision:Number(data.published_revision),storefrontUrl:origin+basePath};},
    async rollback(input:z.infer<typeof rollbackFreeformInput>){const {data,error}=await client.rpc('rollback_store_design_published',{p_expected_published_revision:input.expectedRevision});if(error||!data)errorFor(error);return {rolledBack:true,draftRevision:Number(data.draft_revision),publishedRevision:Number(data.published_revision),storefrontUrl:origin+basePath};},
  };
}
