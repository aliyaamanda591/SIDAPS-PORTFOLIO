import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import { decoratePage, translateMarkup, languageFromUrl, LANGUAGE_PATHS } from '../../lib/i18n/index.ts';
import { createTranslator } from '../../public/i18n-core.mjs';
import { landingHtml, loginHtml, portfolioHtml } from './helpers/templates.mjs';
import { GET as home } from '../../app/en/route.ts';
import { GET as about } from '../../app/en/about/route.ts';
import { GET as guide } from '../../app/en/blog/how-to-track-investment-portfolio/route.ts';
const dictionary=JSON.parse(fs.readFileSync('public/locales/en.json','utf8')),t=createTranslator(dictionary);
for(const [input,expected] of [['100 lembar','100 shares'],['  Selamat pagi, Alya.  ','  Good morning, Alya.  '],['Rp11.770.000','Rp11.770.000'],['BBCA','BBCA'],['Solana','Solana'],['123@gmail.com','123@gmail.com']])assert.equal(t(input),expected);
assert.match(fs.readFileSync('public/language.js','utf8'),/skip='\.sidaps-language,/,'Language chooser must be excluded from rewriting links');
assert.equal(languageFromUrl(new URL('https://sidaps.online/en/about')),'en');
assert.equal(languageFromUrl(new URL('https://sidaps.online/?demo=1&lang=en')),'en');
assert.equal(languageFromUrl(new URL('https://sidaps.online/?lang=xyz')),'id');
assert.equal(t('Kepemilikan setelah pembelian: 100 lembar · Total modal: Rp500.000'),'Holdings after purchase: 100 shares · Total invested capital: Rp500.000');
assert.equal(t('Tersedia 100 lembar · Sisa setelah penjualan 50 lembar · Modal dilepas Rp250.000'),'Available 100 shares · Remaining after sale 50 shares · Released capital Rp250.000');
// Opaque JS/styles/textarea must remain byte-identical, including less-than expressions.
const opaque='<script>if(a<b){x="Masuk";}/*__CLOUD_BOOTSTRAP__*/{"description":"Emas < saham","amount":100}</script><style>.x::before{content:"Masuk"}</style><textarea>Masuk</textarea>';
assert.equal(translateMarkup(opaque),opaque);
assert.equal(translateMarkup('<button>Masuk</button><input placeholder="Kata sandi">'),'<button>Sign in</button><input placeholder="Password">');
const scripts=html=>[...html.matchAll(/<script\b[^>]*>[\s\S]*?<\/script>/g)].map(m=>m[0]);
for(const source of [loginHtml,portfolioHtml]){
 const translated=decoratePage(source,'en');
 assert.deepEqual(scripts(translated).filter(tag=>!/^<script src="\/(language|settings-center)\.js\?v=\d+" defer><\/script>$/.test(tag)),scripts(source),'UI translation must not alter auth, financial, bootstrap or other scripts');
 assert.match(translated,/<html[^>]*lang="en"/);
 assert.equal((translated.match(/class="sidaps-language"/g)||[]).length,1);
 assert.deepEqual([...translated.matchAll(/\bid="([^"]*)"/g)].map(m=>m[1]),[...source.matchAll(/\bid="([^"]*)"/g)].map(m=>m[1]),'Keep all behavior hooks');
}
for(const language of ['id','en']){
 const dashboard=decoratePage(portfolioHtml,language);
 assert.match(dashboard,/<div id="settingsLanguageControl"[^>]*><nav class="sidaps-language"/);
 assert.doesNotMatch(dashboard,/<body[^>]*><nav class="sidaps-language"/,'No dashboard language bar');
 assert.ok(dashboard.includes('id="dev-preferences"'));
 for(const id of ['balanceVisibilityButton','cloudPasswordForm','devImport','profileForm'])assert.equal((dashboard.match(new RegExp('id="'+id+'"','g'))||[]).length,1,'Keep a single original control: '+id);
 assert.match(decoratePage(landingHtml,language,'home'),/<body[^>]*><nav class="sidaps-language"/);
 assert.match(decoratePage(loginHtml,language),/<body[^>]*><nav class="sidaps-language"/);
}
const scriptOption=`<script>const example='<option>MASUK</option><a href="/?login=1">Masuk</a>';</script>`;
assert.ok(decoratePage('<html lang="id"><head></head><body>'+scriptOption+'</body></html>','en').includes(scriptOption));
const option=decoratePage('<html lang="id"><head></head><body><select><option>MASUK</option><option value="KELUAR">Keluar</option></select></body></html>','en');
assert.match(option,/<option value="MASUK">/);assert.match(option,/<option value="KELUAR">/);
for(const [page,handler] of [['home',home],['about',about],['guide',guide]]){
 const response=handler();assert.equal(response.status,200);assert.equal(response.headers.get('content-language'),'en');
 const html=await response.text(),pair=LANGUAGE_PATHS[page];
 assert.match(html,new RegExp('rel="canonical" href="https://sidaps.online'+pair.en+'"'));
 for(const [lang,path] of [['id',pair.id],['en',pair.en],['x-default',pair.en]])assert.ok(html.includes('hreflang="'+lang+'" href="https://sidaps.online'+path+'"'));
 assert.doesNotMatch(html,/<meta[^>]+noindex/);
 for(const raw of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)){
   const schema=JSON.parse(raw[1]);assert.equal(schema['@context'],'https://schema.org');
   if(page==='home'){assert.deepEqual(schema['@graph'].map(n=>n.name),['Sidaps Portfolio','Sidaps Portfolio']);assert.ok(schema['@graph'].every(n=>n.inLanguage==='en'));}
 }
 assert.doesNotMatch(html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,''),/Sidaps Portfolio membantu pengguna di Indonesia|Tentang Sidaps Portfolio — Aplikasi/);
}
const en=decoratePage(landingHtml,'en','home');
assert.match(en,/href="\/\?login=1&amp;lang=en"/);
assert.match(en,/src="\/\?demo=1&amp;embed=phone&amp;lang=en"/);
assert.match(en,/href="https:\/\/sidaps.online\/en"/);
for(const file of ['public/language.js','public/i18n-core.mjs'])assert.equal(ts.createSourceFile(file,fs.readFileSync(file,'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.JS).parseDiagnostics.length,0);
console.log('PASS: public English routes, reciprocal hreflang, metadata/schema, static and dynamic translation, immutable scripts/data/hooks and select values.');
