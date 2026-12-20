import { decoratePage, languageFromUrl } from '../lib/i18n/index';
import { renderDemoPortfolio } from '@/lib/demo-portfolio';
import { canonicalPortfolioRedirect } from '@/lib/canonical-url';
import { resolveIdentity } from '@/lib/identity';
import { isOwner, readState } from "@/lib/account-store";
import { portfolioHtml } from "@/lib/portfolio-html";
import { landingHtml } from '@/lib/landing-html';
import { loginHtml } from '@/lib/login-html';
export const dynamic="force-dynamic";
export async function GET(request:Request){
  const canonical=canonicalPortfolioRedirect(request);
  if(canonical)return canonical;
  const url=new URL(request.url);
  let language=languageFromUrl(url);
  if(!url.searchParams.has('lang')&&/(?:^|;\s*)sidaps_language=en(?:;|$)/.test(request.headers.get('Cookie')||''))language='en';
  const ui=(html:string)=>decoratePage(html,language);
  if(url.searchParams.get('view')==='landing')return landingResponse(languageFromUrl(url));
  if(url.searchParams.get('demo')==='1')return new Response(ui(renderDemoPortfolio(portfolioHtml,url.searchParams.get('embed')==='phone')),{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','X-Robots-Tag':'noindex, follow','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin'}});
  const isPasswordReset =
    url.searchParams.has('oobCode') ||
    url.searchParams.has('token') ||
    url.searchParams.get('mode') === 'resetPassword';
  if (isPasswordReset) {
    return new Response(ui(loginHtml), {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'private, no-store',
        'X-Robots-Tag': 'noindex, follow',
        Vary: 'Cookie,oai-authenticated-user-id',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'same-origin',
      },
    });
  }
  const user=await resolveIdentity();let bootstrap:unknown=null;
  if(!user&&!url.searchParams.has('login'))return landingResponse(languageFromUrl(url));
  if(!user)return new Response(ui(loginHtml),{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','X-Robots-Tag':'noindex, follow','Vary':'Cookie,oai-authenticated-user-id','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin'}});
  if(user){try{const stored=await readState(user);bootstrap={user:{id:user.userId,username:user.fullName||user.email,email:user.email,authMethod:user.authMethod,hasPassword:user.hasPassword,roles:isOwner(user)?["admin","developer"]:["member"]},...stored};}catch{return new Response("Database belum siap. Silakan coba beberapa saat lagi.",{status:503,headers:{"Content-Type":"text/plain; charset=utf-8","Cache-Control":"no-store"}});}}
  const serialized=JSON.stringify(bootstrap).replaceAll("<","\\u003c").replaceAll("\u2028","\\u2028").replaceAll("\u2029","\\u2029");
  return new Response(ui(portfolioHtml.replace("/*__CLOUD_BOOTSTRAP__*/null",serialized)),{headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"private, no-store","X-Robots-Tag":"noindex, follow","Vary":"Cookie,oai-authenticated-user-id","X-Content-Type-Options":"nosniff","Referrer-Policy":"same-origin"}});
}
function landingResponse(language:'id'|'en'){return new Response(decoratePage(landingHtml,language,'home'),{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','Vary':'Cookie,oai-authenticated-user-id','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin'}});}
