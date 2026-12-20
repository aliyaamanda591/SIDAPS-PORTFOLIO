import { decoratePage } from '../../../lib/i18n/index';
import { blogHtml } from '../../../lib/blog-html';

// Public editorial route: independent of authentication, accounts and market APIs.
export function GET() {
  return new Response(decoratePage(blogHtml,'id','guide'), {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=300',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'same-origin',
    },
  });
}
