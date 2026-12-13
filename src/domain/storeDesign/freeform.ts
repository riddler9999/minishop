export type FreeformPage = 'home'|'collection'|'product';
type EntranceMotion={x:number;y:number;scale:number;opacity:number;duration:number;delay:number};
export type FreeformNode = {tag:string;text?:string;bind?:string;repeat?:string;action?:string;slot?:string;style?:Record<string,string>;mobile?:Record<string,string>;entrance?:EntranceMotion;children?:FreeformNode[]};
export type FreeformDesign = {version:1;pages:Record<FreeformPage,FreeformNode>};
export type FreeformProduct = {id:string;name:string;price:number;promoPrice?:number|null;isPromotion?:boolean;stock:number;images?:string[];description?:string;category?:string|null;status:string};
export type FreeformContext = {shopName:string;basePath:string;origin?:string;products:FreeformProduct[];product?:FreeformProduct|null;categories?:string[]};
export type RenderNode = {tag:string;className:string;text?:string;href?:string;src?:string;alt?:string;commerce?:boolean;children:RenderNode[]};
export type CompiledPage = {nodes:RenderNode[];css:string};
const tags = new Set('main div section article header footer nav h1 h2 h3 h4 p span strong em small ul ol li figure figcaption img a'.split(' '));
const fields = new Set(['tag','text','bind','repeat','action','slot','style','mobile','entrance','children']);
const binds = new Set(['shop.name','product.name','product.price','product.stock','product.description','product.category','product.image','category.name']);
const actions = new Set(['home','collection','product','category','cart']);
const cssProps = new Set('display flex flexDirection flexWrap flexGrow flexShrink flexBasis gridTemplateColumns gridTemplateRows gridColumn gridRow alignItems alignContent alignSelf justifyContent justifyItems justifySelf gap rowGap columnGap padding paddingTop paddingRight paddingBottom paddingLeft margin marginTop marginRight marginBottom marginLeft width minWidth maxWidth height minHeight maxHeight aspectRatio boxSizing background backgroundColor color border borderColor borderWidth borderStyle borderRadius borderTop borderBottom boxShadow fontFamily fontSize fontWeight fontStyle lineHeight letterSpacing textAlign textDecoration textTransform whiteSpace overflowWrap objectFit objectPosition listStyle transition transform'.split(' '));
const pages:FreeformPage[]=['home','collection','product'];
function fail(message:string):never {throw new Error(message);}
function object(value:unknown):Record<string,unknown>{if(!value||typeof value!=='object'||Array.isArray(value))fail('Expected an object');return value as Record<string,unknown>;}
function style(value:unknown):Record<string,string>{const o=object(value);const result:Record<string,string>={};for(const [k,v] of Object.entries(o)){if(!cssProps.has(k)||typeof v!=='string'||v.length>200||!/^[-a-zA-Z0-9#(),.% /+!"']+$/.test(v)||/url\s*\(|expression\s*\(|!important/i.test(v)||(k==='display'&&v==='none'))fail('Unsupported CSS: '+k);result[k]=v;}return result;}
function entranceMotion(value:unknown):EntranceMotion {
  const input=object(value);
  if(Object.keys(input).some(key=>!['x','y','scale','opacity','duration','delay'].includes(key)))fail('Invalid entrance motion');
  function number(key:string,min:number,max:number,fallback?:number):number {
    const v=input[key]===undefined?fallback:input[key];
    if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max)fail('Invalid entrance motion: '+key);
    return v;
  }
  return {x:number('x',-96,96,0),y:number('y',-96,96,0),scale:number('scale',0.75,1.25,1),opacity:number('opacity',0,1,0),duration:number('duration',80,1200),delay:number('delay',0,400,0)};
}
export function validateFreeform(value:unknown):FreeformDesign{
 const d=object(value);if(d.version!==1||Object.keys(d).some(k=>k!=='version'&&k!=='pages'))fail('Unsupported freeform version');const input=object(d.pages);if(Object.keys(input).length!==3)fail('Three pages required');let count=0;const out={} as FreeformDesign['pages'];
 for(const page of pages){let slots=0, catalog=0;function node(raw:unknown,depth:number,scope:string,insideLink:boolean):FreeformNode{const n=object(raw);if(++count>180||depth>12||Object.keys(n).some(k=>!fields.has(k))||typeof n.tag!=='string'||!tags.has(n.tag))fail('Invalid element or design complexity');const v:FreeformNode={tag:n.tag};
 if(n.repeat!==undefined){if(scope||!['products','categories'].includes(String(n.repeat)))fail('Invalid nested repeat');v.repeat=String(n.repeat);scope=v.repeat;if(scope==='products')catalog++;}
 if(n.slot!==undefined){if(page!=='product'||scope||insideLink||n.tag!=='div'||n.slot!=='commerce'||n.children!==undefined||n.text!==undefined||n.bind!==undefined||n.style!==undefined||n.mobile!==undefined||n.entrance!==undefined)fail('Invalid commerce slot');v.slot='commerce';slots++;}
 if(n.text!==undefined){if(typeof n.text!=='string'||n.text.length>4000)fail('Invalid text');v.text=n.text;}
 if(n.bind!==undefined){if(typeof n.bind!=='string'||!binds.has(n.bind)||n.text!==undefined||(n.bind.startsWith('product.')&&scope!=='products'&&(page!=='product'||scope))||(n.bind==='category.name'&&scope!=='categories'))fail('Invalid data binding');v.bind=n.bind;}
 if(n.action!==undefined){if(n.tag!=='a'||insideLink||typeof n.action!=='string'||!actions.has(n.action)||(n.action==='product'&&scope!=='products'&&(page!=='product'||scope))||(n.action==='category'&&scope!=='categories'))fail('Invalid navigation');v.action=n.action;}else if(n.tag==='a')fail('Link action required');
 if(n.tag==='img'&&(v.bind!=='product.image'||n.children!==undefined||n.text!==undefined))fail('Image requires a product image binding');if(v.bind==='product.image'&&n.tag!=='img')fail('Image binding requires img');
 if(n.style!==undefined)v.style=style(n.style);if(n.mobile!==undefined)v.mobile=style(n.mobile);if(n.entrance!==undefined)v.entrance=entranceMotion(n.entrance);
 if(n.children!==undefined){if(!Array.isArray(n.children)||v.text!==undefined||v.bind!==undefined||v.slot)fail('Invalid children');v.children=n.children.map(child=>node(child,depth+1,scope,insideLink||n.tag==='a'));}return v;}
 out[page]=node(input[page],0,'',false);if((page==='product'&&slots!==1)||(page!=='product'&&slots!==0))fail('Product page requires exactly one commerce slot');if(page==='collection'&&!catalog)fail('Collection requires a live product list');}
 const result:FreeformDesign={version:1,pages:out};if(JSON.stringify(result).length>100000)fail('Design too large');return result;
}
export function readFreeform(value:unknown):FreeformDesign|undefined{if(value===undefined)return undefined;try{return validateFreeform(value);}catch{return undefined;}}
const money=(value:number)=>new Intl.NumberFormat('en-US',{maximumFractionDigits:0}).format(value)+' MMK';
function imagePath(url:string|undefined,origin?:string):string|undefined{if(!url)return undefined;try{const parsed=new URL(url,origin||'https://local.invalid');if(parsed.origin!==(origin||'https://local.invalid')||!/^\/api\/storefront\/(product-images|shop-logos)\//.test(parsed.pathname)||parsed.search||parsed.hash)return undefined;return origin?parsed.href:parsed.pathname;}catch{return undefined;}}
function declarations(o?:Record<string,string>){return Object.entries(o||{}).map(([key,value])=>key.replace(/[A-Z]/g,m=>'-'+m.toLowerCase())+':'+value).join(';');}
export function compileFreeform(input:FreeformDesign,page:FreeformPage,ctx:FreeformContext):CompiledPage{
 const design=validateFreeform(input);if(!/^\/s\/[a-zA-Z0-9_-]+$/.test(ctx.basePath))fail('Invalid storefront path');let index=0;const css:string[]=[];const mobile:string[]=[];
 function render(n:FreeformNode,p?:FreeformProduct|null,category?:string,expanded=false):RenderNode[]{if(n.repeat&&!expanded)return n.repeat==='products'?ctx.products.filter(x=>x.status==='active').slice(0,100).flatMap(x=>render(n,x,undefined,true)):(ctx.categories||[]).slice(0,100).flatMap(x=>render(n,undefined,x,true));const className='msf-'+(++index);if(n.style)css.push('.msf-root .'+className+'{'+declarations(n.style)+'}');if(n.entrance){const {x,y,scale,opacity,duration,delay}=n.entrance;const name='msf-enter-'+index;css.push('@keyframes '+name+'{from{opacity:'+opacity+';transform:translate('+x+'px,'+y+'px) scale('+scale+')}}.msf-root .'+className+'{animation:'+name+' '+duration+'ms ease-out '+delay+'ms both}');}if(n.mobile)mobile.push('.msf-root .'+className+'{'+declarations(n.mobile)+'}');const data:Record<string,string|undefined>={'shop.name':ctx.shopName,'product.name':p?.name,'product.price':p?money(p.isPromotion&&p.promoPrice!=null?p.promoPrice:p.price):undefined,'product.stock':p?String(p.stock):undefined,'product.description':p?.description,'product.category':p?.category??undefined,'category.name':category};const base=ctx.basePath;const links:Record<string,string|undefined>={home:base,collection:base+'/products',product:p?base+'/products/'+encodeURIComponent(p.id):undefined,category:category?base+'/products?category='+encodeURIComponent(category):undefined,cart:base+'/cart'};
 const output:RenderNode={tag:n.tag,className,children:(n.children||[]).flatMap(child=>render(child,p,category))};if(n.slot){output.commerce=true;output.text=p?p.name+' — '+money(p.isPromotion&&p.promoPrice!=null?p.promoPrice:p.price):'ပစ္စည်းရွေးချယ်ရန်';}else if(n.tag==='img'){output.src=imagePath(p?.images?.[0],ctx.origin);output.alt=p?.name||'';}else{output.text=n.bind?data[n.bind]:n.text;if(n.action)output.href=links[n.action];}return [output];}
 const nodes=render(design.pages[page],ctx.product);return {nodes,css:'.msf-root{container-type:inline-size;overflow-wrap:anywhere}.msf-root *{box-sizing:border-box;min-width:0}.msf-root img{max-width:100%;height:auto}.msf-root a:focus-visible{outline:2px solid currentColor;outline-offset:3px}'+css.join('')+'@container (max-width:640px){'+mobile.join('')+'}@media (prefers-reduced-motion:reduce){.msf-root *{transition:none!important;animation:none!important}}'};
}
function escape(s:string){return s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));}
export function resolveFreeformPreviewLink(basePath:string,href:string):{page:FreeformPage;productId?:string;category?:string}|null {
  if (href===basePath) return {page:'home'};
  if (href===basePath+'/products') return {page:'collection'};
  if (href.startsWith(basePath+'/products?category=')) {
    const category=new URLSearchParams(href.slice(href.indexOf('?')+1)).get('category');
    return category ? {page:'collection',category} : null;
  }
  if (!href.startsWith(basePath+'/products/')) return null;
  try {
    const productId=decodeURIComponent(href.slice((basePath+'/products/').length));
    return /^[a-zA-Z0-9_-]+$/.test(productId) ? {page:'product',productId} : null;
  } catch { return null; }
}
export function previewHtml(page:CompiledPage,basePath?:string):string {
  function html(n:RenderNode):string {
    const cls=' class="'+escape(n.className)+'"';
    if(n.tag==='img')return n.src?'<img'+cls+' src="'+escape(n.src)+'" alt="'+escape(n.alt||'')+'">':'';
    const href=n.href?' href="'+escape(n.href)+'"':'';
    const target=basePath&&n.href?resolveFreeformPreviewLink(basePath,n.href):null;
    const navigation=target?' data-preview-page="'+target.page+'"'+
      (target.productId?' data-preview-product="'+escape(target.productId)+'"':'')+
      (target.category?' data-preview-category="'+escape(target.category)+'"':''):'';
    return '<'+n.tag+cls+href+navigation+'>'+escape(n.text||'')+(n.commerce?'<p><button type="button" disabled>Buy now — preview only</button></p>':'')+n.children.map(html).join('')+'</'+n.tag+'>';
  }
  return '<style>'+page.css+'</style><div class="msf-root">'+page.nodes.map(html).join('')+'</div>';
}
