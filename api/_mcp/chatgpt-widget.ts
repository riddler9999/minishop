export const CHATGPT_WIDGET = [
  '<!doctype html><html lang="my"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>MiniShop</title>',
  '<style>:root{color-scheme:light dark;font-family:system-ui,"Noto Sans Myanmar",sans-serif;--ink:light-dark(#15342b,#e4f7ee);--muted:light-dark(#455950,#b9cdc3);--line:light-dark(#e6ede9,#394541);--action:light-dark(#096449,#9ceac5)}*{box-sizing:border-box}body{margin:0;color:var(--ink)}main{min-height:126px;padding:18px}header{font-size:13px;font-weight:700}header span{display:inline-block;width:10px;height:10px;margin-right:8px;border-radius:3px;background:var(--action)}h1{margin:12px 0 8px;font-size:21px;overflow-wrap:anywhere}p{color:var(--muted);font-size:14px}ul{margin:0;padding:0;list-style:none}li{display:flex;justify-content:space-between;gap:12px;padding:10px 0;border-top:1px solid var(--line);font-size:14px;overflow-wrap:anywhere}li span:last-child{color:var(--muted);text-align:end}a{color:var(--action);font-size:14px}</style>',
  '<main><header><span aria-hidden="true"></span>MiniShop</header><h1 id="title">ဆိုင် အချက်အလက်</h1><div id="content" aria-live="polite"></div></main>',
  String.raw`<script>
const title = document.getElementById('title');
const content = document.getElementById('content');
const money = new Intl.NumberFormat('en',{style:'currency',currency:'MMK',maximumFractionDigits:0});
const statuses = {cod_pending:'COD စောင့်ဆဲ',pending_payment:'ငွေစစ်ဆဲ',partial_checked:'စရံ ရပြီး',checked:'အတည်ပြုပြီး',shipped:'ပို့နေပြီ',completed:'ပြီးစီး',cancelled:'ပယ်ဖျက်ပြီး'};
function rows(data) {
  const list = document.createElement('ul');
  for (const [label,value] of data) {
    const item = document.createElement('li');
    for (const text of [label,value]) { const span = document.createElement('span'); span.textContent=String(text); item.append(span); }
    list.append(item);
  }
  content.append(list);
}
function note(text) { const element = document.createElement('p'); element.textContent=text; content.append(element); }
function render(result) {
  if (!result || result.isError || !result.structuredContent) return;
  const data = result.structuredContent; content.replaceChildren();
  if (data.shop) {
    title.textContent=data.shop.name;
    const url = new URL(data.shop.storefrontUrl);
    if (url.protocol === 'https:') {
      const link=document.createElement('a'); link.href=url.href; link.textContent='ဆိုင်ကို ဖွင့်ကြည့်ရန်'; link.target='_blank'; link.rel='noopener noreferrer';
      link.addEventListener('click', event => {
        if (window.parent === window) return;
        event.preventDefault();
        window.parent.postMessage({jsonrpc:'2.0',id:'open-link',method:'ui/open-link',params:{url:url.href}},'*');
      });
      content.append(link);
    }
  } else if (data.shop === null) {
    title.textContent='ဆိုင် ဖွင့်ရန်'; note('ဆိုင်နာမည်၊ ဆိုင်လင့်ခ်နဲ့ တည်နေရာကို ChatGPT မှာ ပြောပေးပါ။');
  } else if (data.orders) {
    title.textContent='အော်ဒါများ';
    if (!data.orders.length) note('ဒီစာမျက်နှာမှာ အော်ဒါ မရှိသေးပါ။');
    rows(data.orders.slice(0,15).map(order => [order.orderNo,(statuses[order.status]||order.status)+' · '+money.format(order.grandTotal)]));
  } else if (data.products) {
    title.textContent='ပစ္စည်းများ';
    if (!data.products.length) note('ဒီစာမျက်နှာမှာ ပစ္စည်း မရှိသေးပါ။');
    rows(data.products.slice(0,15).map(product => [product.name,money.format(product.price)+' · '+product.stock+' ခု']));
  } else if (data.subscription) {
    title.textContent='လက်ရှိ အသုံးပြုခွင့်';
    const s = data.subscription;
    rows([['အခြေအနေ',s.active?'အသုံးပြုနိုင်':'ရပ်ထား'],['အော်ဒါ အသုံးပြုထားမှု',s.monthly_used+' / '+s.monthly_quota],
      ['အပိုအော်ဒါ လက်ကျန်',s.purchased_balance],['သက်တမ်းကုန်ရက်',s.cycle_end?new Date(s.cycle_end).toLocaleDateString('en-GB',{timeZone:'Asia/Yangon'}):'—']]);
  } else if (data.draft || data.document) {
    title.textContent='ဆိုင်ဒီဇိုင်း မူကြမ်း';const draft=data.draft||data.document;
    rows([['Theme',draft.themeId],['Accent',draft.globalSettings.accentColor],['Home sections',draft.templates.home.sections.filter(section=>section.enabled).length],['Draft revision',data.draftRevision]]);
  }
}
window.addEventListener('message',event => {
  if (event.source !== window.parent || event.data?.jsonrpc !== '2.0') return;
  if (event.data.id === 'init' && event.data.result) {
    window.parent.postMessage({jsonrpc:'2.0',method:'ui/notifications/initialized'},'*');
    new ResizeObserver(() => window.parent.postMessage({jsonrpc:'2.0',method:'ui/notifications/size-changed',params:{height:document.body.scrollHeight}},'*')).observe(document.body);
  }
  if (event.data.method === 'ui/notifications/tool-result') render(event.data.params);
});
window.parent.postMessage({jsonrpc:'2.0',id:'init',method:'ui/initialize',params:{protocolVersion:'2026-01-26',appInfo:{name:'MiniShop',version:'0.1.0'},appCapabilities:{}}},'*');
</script></html>`,
].join('\n');
