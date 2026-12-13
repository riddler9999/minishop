export const FREEFORM_WIDGET = String.raw`<!doctype html><html lang="my"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>MiniShop design preview</title>
<style>body{margin:0;font:14px system-ui;color:light-dark(#171717,#eee);color-scheme:light dark}main{padding:10px}header{display:flex;gap:6px;align-items:center;flex-wrap:wrap}button{padding:8px 10px;border:1px solid currentColor;border-radius:6px;background:transparent;color:inherit;cursor:pointer}button[aria-pressed=true]{background:#176a50;color:white}#canvas{width:100%;max-width:1200px;margin:12px auto;min-height:240px;background:white;color:#171717;border:1px solid #ccc;overflow:auto}#canvas.mobile{max-width:390px}#status{font-size:12px}</style>
<main><header><strong>MiniShop · Design preview</strong><button data-page="home" aria-pressed="true">Home</button><button data-page="collection" aria-pressed="false">Products</button><button data-page="product" aria-pressed="false">Product detail</button><button id="mobile" aria-pressed="false">Mobile</button><button id="desktop" aria-pressed="true">Desktop</button></header><p id="status" role="status">Loading draft…</p><div id="canvas"></div><p>Draft preview — purchases are disabled. Publish through ChatGPT after reviewing.</p></main>
<script>
const canvas=document.getElementById('canvas'),shadow=canvas.attachShadow({mode:'open'}),status=document.getElementById('status');
let preview=null,page='home',revision=0,seq=0,pending=null;
function show(){if(!preview)return;shadow.innerHTML=preview.pages[page]||'';document.querySelectorAll('[data-page]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.page===page)));status.textContent='Draft revision '+revision+' · '+page+(page==='collection'&&preview.category?' · '+preview.category:'');}
function accept(result){if(!result||result.isError){status.textContent='Preview unavailable. Ask ChatGPT to reload the draft.';return;}const d=result.structuredContent;if(d?.preview?.pages){preview=d.preview;revision=d.draftRevision;show();}}
function navigate(next,args={}){
  if(!preview)return;
  page=next; pending=null;
  if((args.productId&&args.productId!==preview.productId)||(next==='collection'&&(args.category||null)!==preview.category)){
    pending='preview-'+(++seq);
    status.textContent='Loading preview…';
    window.parent.postMessage({jsonrpc:'2.0',id:pending,method:'tools/call',params:{name:'preview_store_design',arguments:{...args,expectedRevision:revision}}},'*');
  }else show();
}
document.querySelectorAll('[data-page]').forEach(b=>b.addEventListener('click',()=>navigate(b.dataset.page)));
document.getElementById('mobile').addEventListener('click',()=>{canvas.classList.add('mobile');document.getElementById('mobile').setAttribute('aria-pressed','true');document.getElementById('desktop').setAttribute('aria-pressed','false');});
document.getElementById('desktop').addEventListener('click',()=>{canvas.classList.remove('mobile');document.getElementById('mobile').setAttribute('aria-pressed','false');document.getElementById('desktop').setAttribute('aria-pressed','true');});
shadow.addEventListener('click',event=>{
  const a=event.target.closest?.('a');if(!a)return;event.preventDefault();
  const {previewPage,previewProduct,previewCategory}=a.dataset;
  if(!previewPage){status.textContent='This link works on the published storefront.';return;}
  navigate(previewPage,{...(previewProduct?{productId:previewProduct}:{}),...(previewCategory?{category:previewCategory}:{})});
});
window.addEventListener('message',event=>{
  if(event.source!==window.parent||event.data?.jsonrpc!=='2.0')return;
  const msg=event.data;
  if(msg.id==='init'&&msg.result){window.parent.postMessage({jsonrpc:'2.0',method:'ui/notifications/initialized'},'*');new ResizeObserver(()=>window.parent.postMessage({jsonrpc:'2.0',method:'ui/notifications/size-changed',params:{height:document.body.scrollHeight}},'*')).observe(document.body);}
  if(msg.method==='ui/notifications/tool-result'){if(!preview)accept(msg.params);return;}
  if(pending&&msg.id===pending){pending=null;if(msg.error)status.textContent='Preview unavailable. Ask ChatGPT to reload the draft.';else accept(msg.result);}
});
window.parent.postMessage({jsonrpc:'2.0',id:'init',method:'ui/initialize',params:{protocolVersion:'2026-01-26',appInfo:{name:'MiniShop design preview',version:'0.1.0'},appCapabilities:{}}},'*');
</script></html>`;
