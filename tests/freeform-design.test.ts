import test from 'node:test';
import assert from 'node:assert/strict';
import {validateFreeform, compileFreeform, previewHtml} from '../src/domain/storeDesign/freeform.ts';
const product = {id:'p1',name:'<Real product>',price:15000,promoPrice:12000,isPromotion:true,stock:3,images:['/api/storefront/product-images/shop/p.png'],status:'active'};
const design = {version:1,pages:{home:{tag:'main',children:[{tag:'h1',bind:'shop.name'},{tag:'div',style:{display:'grid',gridTemplateColumns:'repeat(3, 1fr)'},mobile:{gridTemplateColumns:'repeat(2, 1fr)'},children:[{tag:'article',repeat:'products',children:[{tag:'img',bind:'product.image'},{tag:'a',action:'product',bind:'product.name'},{tag:'p',bind:'product.price'}]}]}]},collection:{tag:'main',children:[{tag:'a',repeat:'products',action:'product',bind:'product.name'}]},product:{tag:'main',children:[{tag:'h1',bind:'product.name'},{tag:'div',slot:'commerce'}]}}};
const context = {shopName:'Real store',basePath:'/s/demo',products:[product],product,categories:['Shoes']};
test('arbitrary nested layout compiles real catalog data, mobile styles and trusted links',()=>{
 const d=validateFreeform(design);const page=compileFreeform(d,'home',context);const html=previewHtml(page);
 assert.match(html,/Real store/);assert.match(html,/&lt;Real product&gt;/);assert.match(html,/12,000 MMK/);assert.match(html,/grid-template-columns:repeat\(2, 1fr\)/);assert.match(html,/href="\/s\/demo\/products\/p1"/);assert.doesNotMatch(html,/<Real product>/);
});
test('rejects executable tags, external CSS, duplicate checkout slots and missing commerce controls',()=>{
 for(const node of [{tag:'script',text:'alert(1)'},{tag:'div',style:{background:'url(https://evil.test)'}},{tag:'div',style:{color:'red;position:fixed'}},{tag:'div',style:{display:'none'}}]) assert.throws(()=>validateFreeform({...design,pages:{...design.pages,home:node}}));
 assert.throws(()=>validateFreeform({...design,pages:{...design.pages,product:{tag:'main',children:[]}}}));
 assert.throws(()=>validateFreeform({...design,pages:{...design.pages,product:{tag:'main',children:[{tag:'div',slot:'commerce'},{tag:'div',slot:'commerce'}]}}}));
});
test('hidden products and external image URLs do not enter rendered catalog',()=>{
 const d=validateFreeform(design);const html=previewHtml(compileFreeform(d,'home',{...context,products:[{...product,status:'hidden'},{...product,id:'p2',images:['https://evil.test/p.png']}]}));
 assert.doesNotMatch(html,/evil\.test|products\/p1/);assert.match(html,/products\/p2/);
});
test('preview navigation recognizes category and product links without leaving its sandbox',async()=>{
 const {resolveFreeformPreviewLink}=await import('../src/domain/storeDesign/freeform.ts');
 assert.deepEqual(resolveFreeformPreviewLink('/s/demo','/s/demo/products?category=Tea%20%26%20Coffee'),{page:'collection',category:'Tea & Coffee'});
 assert.deepEqual(resolveFreeformPreviewLink('/s/demo','/s/demo/products/a123'),{page:'product',productId:'a123'});
 assert.deepEqual(resolveFreeformPreviewLink('/s/demo','/s/demo'),{page:'home'});
 for(const href of ['/s/demos/products','https://other.example/s/demo/products','/s/demo/products/%ZZ','/s/demo/products/a/b','/s/demo/cart']) assert.equal(resolveFreeformPreviewLink('/s/demo',href),null);
});
test('preview keeps the current draft revision during interactive reads',async()=>{
 const {previewFreeformInput,assertPreviewRevision}=await import('../api/_mcp/freeform-design.ts');
 assert.equal(previewFreeformInput.parse({category:'Tea',expectedRevision:3}).category,'Tea');
 assert.doesNotThrow(()=>assertPreviewRevision(3,3));
 assert.throws(()=>assertPreviewRevision(4,3),/Design revision changed/);
 assert.throws(()=>previewFreeformInput.parse({category:'Tea',productId:'f56f054d-b679-4e05-b67a-bd27f6dd31f2'}));
});
test('designs can author bounded entrance motion and respect reduced-motion preferences',()=>{
 const designWithMotion=validateFreeform({...design,pages:{...design.pages,home:{...design.pages.home,entrance:{x:18,y:-12,scale:0.92,opacity:0,duration:500,delay:100}}}});
 const {css}=compileFreeform(designWithMotion,'home',context);
 assert.match(css,/@keyframes msf-enter-1\{from\{opacity:0;transform:translate\(18px,-12px\) scale\(0.92\)\}\}/);
 assert.match(css,/animation:msf-enter-1 500ms ease-out 100ms both/);
 assert.match(css,/prefers-reduced-motion:reduce/);
 for(const entrance of [{duration:500,scale:-1},{duration:'5; color:red'},{duration:90000},{duration:500,x:Infinity},{duration:500,script:'alert(1)'}]){
   assert.throws(()=>validateFreeform({...design,pages:{...design.pages,home:{...design.pages.home,entrance}}}));
 }
});
