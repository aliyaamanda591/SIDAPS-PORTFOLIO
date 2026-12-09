/// <reference types="vite/client" />
import demoHtml from '../../lib/cek-rekening-demo.html?raw';

export function GET() {
  return new Response(demoHtml, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex',
    },
  });
}
