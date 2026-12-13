import {useEffect,useState} from 'react';
import {Navigate,useSearchParams} from 'react-router-dom';
import {Link2} from 'lucide-react';
import type {OAuthAuthorizationDetails} from '@supabase/supabase-js';
import {getSupabase} from '@/core/supabase/client';
import {useAdminAuth} from '@/features/auth/adminAuth';

const allowedClients = (import.meta.env.VITE_MINISHOP_CHATGPT_CLIENT_IDS || '').split(',').map((id: string) => id.trim()).filter(Boolean);
const unavailable = 'ChatGPT ချိတ်ဆက်မှု မအောင်မြင်ပါ။ ChatGPT ထဲကနေ ပြန်ချိတ်ကြည့်ပါ။';

function redirectToChatGPT(target: string) {
  try {
    const url = new URL(target);
    if (url.origin !== 'https://chatgpt.com' || url.username || url.password) return false;
    if (url.pathname !== '/connector_platform_oauth_redirect' && !/^\/connector\/oauth\/[\w-]+$/.test(url.pathname)) return false;
    window.location.assign(url.href);
    return true;
  } catch {
    return false;
  }
}

export default function OAuthConsent() {
  const {session,loading} = useAdminAuth();
  const [params] = useSearchParams();
  const id = params.get('authorization_id') || '';
  const valid = /^[\w-]{1,128}$/.test(id);
  const [details,setDetails] = useState<OAuthAuthorizationDetails | null>(null);
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);

  useEffect(() => {
    const client = getSupabase();
    if (!valid || !session || !client || !allowedClients.length) return;
    let active = true;
    void client.auth.oauth.getAuthorizationDetails(id).then(({data}) => {
      if (!active) return;
      if (!data) { setError(unavailable); return; }
      if ('authorization_id' in data) {
        if (allowedClients.includes(data.client.id)) setDetails(data);
        else setError(unavailable);
      } else if (!redirectToChatGPT(data.redirect_url)) setError(unavailable);
    }).catch(() => { if (active) setError(unavailable); });
    return () => {active = false;};
  },[id,session,valid]);

  if (!loading && !session && valid && allowedClients.length) {
    const from = '/oauth/consent?' + new URLSearchParams({authorization_id:id});
    return <Navigate replace to={'/admin/login?' + new URLSearchParams({from})} />;
  }

  async function decide(allow: boolean) {
    const client = getSupabase();
    if (!client || details?.authorization_id !== id || busy) return;
    setBusy(true);
    setError('');
    try {
      const verdict = allow
        ? await client.auth.oauth.approveAuthorization(id,{skipBrowserRedirect:true})
        : await client.auth.oauth.denyAuthorization(id,{skipBrowserRedirect:true});
      if (verdict.data?.redirect_url && redirectToChatGPT(verdict.data.redirect_url)) return;
    } catch {
      // Keep the authorization request recoverable in ChatGPT.
    }
    setError(unavailable);
    setBusy(false);
  }

  const issue = (!valid || !allowedClients.length) ? unavailable : error;
  return (
    <main className="platform-shell grid min-h-screen place-items-center bg-[var(--minishop-canvas)] p-5 text-[var(--minishop-ink)]">
      <section className="w-full max-w-md rounded-3xl border border-[var(--minishop-border)] bg-white p-6 shadow-sm sm:p-8">
        <Link2 aria-hidden="true" className="mb-4 h-8 w-8 rounded-lg bg-brand-100 p-1.5 text-brand-700" />
        <h1 className="my text-xl font-bold">MiniShop ကို ChatGPT နဲ့ ချိတ်ဆက်ရန်</h1>
        {issue && <p role="alert" className="my mt-3 text-sm text-red-700">{issue}</p>}
        {!details && !issue && <p role="status" className="my mt-3 text-sm text-slate-600">ချိတ်ဆက်မှုကို စစ်နေပါတယ်…</p>}
        {details && <>
          <p className="my mt-3 text-sm leading-relaxed text-slate-700">ခွင့်ပြုပြီးရင် ChatGPT က သင့် MiniShop ဆိုင်ကို ကြည့်နိုင်ပြီး သင်ခိုင်းတဲ့အခါ ပစ္စည်း၊ အော်ဒါနဲ့ ဆိုင်ဒီဇိုင်းကို စီမံပေးနိုင်ပါတယ်။</p>
          <div className="my mt-6 flex flex-wrap gap-3">
            <button type="button" disabled={busy} onClick={() => void decide(true)} className="rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-60">ခွင့်ပြုမယ်</button>
            <button type="button" disabled={busy} onClick={() => void decide(false)} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold disabled:opacity-60">မချိတ်တော့ဘူး</button>
          </div>
        </>}
      </section>
    </main>
  );
}
