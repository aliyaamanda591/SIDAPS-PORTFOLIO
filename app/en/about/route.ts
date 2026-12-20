import { aboutHtml } from '../../../lib/about-html';
import { decoratePage } from '../../../lib/i18n/index';
export function GET(){return new Response(decoratePage(aboutHtml,'en','about'),{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'public, max-age=300','Content-Language':'en','X-Content-Type-Options':'nosniff'}});}
