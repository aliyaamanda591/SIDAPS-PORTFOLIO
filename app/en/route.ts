import { landingHtml } from '../../lib/landing-html';
import { decoratePage } from '../../lib/i18n/index';
export function GET(){return new Response(decoratePage(landingHtml,'en','home'),{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'public, max-age=300','Content-Language':'en','X-Content-Type-Options':'nosniff'}});}
