import { ENGLISH_ARTICLES, ENGLISH_TITLES, ENGLISH_DESCRIPTIONS } from './public-content';
import english from '../../public/locales/en.json';
import { createTranslator } from '../../public/i18n-core.mjs';
const translate=createTranslator(english);
export type Language = 'id' | 'en';
export type PublicPage = 'home' | 'about' | 'guide';
const origin='https://sidaps.online';
export const LANGUAGE_PATHS = {
  home: {id:'/',en:'/en'},
  about: {id:'/tentang-sidaps',en:'/en/about'},
  guide: {id:'/blog/cara-mencatat-portofolio-investasi',en:'/en/blog/how-to-track-investment-portfolio'},
};
export function languageFromUrl(url: URL): Language {return url.pathname==='/en'||url.pathname.startsWith('/en/')||url.searchParams.get('lang')==='en'?'en':'id';}
const decode=(s:string)=>s.replaceAll('&amp;','&').replaceAll('&nbsp;',' ').replaceAll('&quot;','"').replaceAll('&#39;',"'");
const escape=(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
export function translateMarkup(html:string):string {
  return html.replace(/<!--[\s\S]*?-->|<(script|style|textarea)\b[^>]*>[\s\S]*?<\/\1\s*>|<[^>]+>|[^<]+/gi,(token)=>{
    if(token.startsWith('<!--')||/^<(script|style|textarea)\b/i.test(token))return token;
    if(token[0]==='<')return token.replace(/\b(placeholder|aria-label|title|alt)="([^"]*)"/g,(_m,key,value)=>key+'="'+escape(translate(decode(value)))+'"');
    return escape(translate(decode(token)));
  });
}

export function decoratePage(html:string,language:Language,page?:PublicPage):string {
  if(language==='en'&&page){
    if(page!=='home')html=html.replace(/<article>[\s\S]*?<\/article>/, '<article>'+ENGLISH_ARTICLES[page]+'</article>');
    html=html.replace(/<title>[\s\S]*?<\/title>/,'<title>'+escape(ENGLISH_TITLES[page])+'</title>');
    html=html.replace(/(<meta (?:name|property)="(?:description|og:description|twitter:description)" content=")[^"]*/g,'$1'+escape(ENGLISH_DESCRIPTIONS[page]));
    html=html.replace(/(<meta (?:name|property)="(?:og:title|twitter:title)" content=")[^"]*/g,'$1'+escape(ENGLISH_TITLES[page]));
  }
  // Explicit value preserves select behavior when a translated option has no value attribute.
  if(language==='en')html=html.replace(/<(script|style|textarea)\b[^>]*>[\s\S]*?<\/\1\s*>|<!--[\s\S]*?-->|<option(\s[^>]*)?>([^<]*)<\/option>/gi,(whole,_opaque,attributes='',label)=>label===undefined||/\bvalue\s*=/.test(attributes)?whole:'<option'+attributes+' value="'+escape(decode(label))+'">'+label+'</option>');
  if(language==='en')html=translateMarkup(html);
  html=html.replace(/<html\b([^>]*)>/,(_m,attributes)=>'<html'+attributes.replace(/\blang="[^"]*"/,'lang="'+language+'"')+' data-sidaps-language="'+language+'">');
  if(language==='en'){
    html=html.replace(/<!--[\s\S]*?-->|<(script|style|textarea)\b[^>]*>[\s\S]*?<\/\1\s*>|<[^>]+>/gi,tag=>{
      if(tag.startsWith('<!--')||/^<(script|style|textarea)\b/i.test(tag))return tag;
      return tag.replace(/(href|src)="([^"#]+)"/g,(whole,key,raw)=>{
      const decoded=raw.replaceAll('&amp;','&');
      if(!(decoded.startsWith('/')||decoded===origin||decoded.startsWith('https://sidaps.online/')))return whole;
      const url=new URL(decoded,origin);
      if(url.origin!==origin||url.pathname.startsWith('/api/')||/\.[a-z0-9]+$/i.test(url.pathname))return whole;
      for(const paths of Object.values(LANGUAGE_PATHS))if(url.pathname===paths.id){url.pathname=paths.en;break;}
      if(url.searchParams.has('login')||url.searchParams.has('demo')||url.searchParams.has('oobCode')||url.pathname==='/reset-password'){
        if(url.pathname==='/en')url.pathname='/';url.searchParams.set('lang','en');
      }
      return key+'="'+escape(decoded.startsWith('https:')?url.href:url.pathname+url.search+url.hash)+'"';
      });
    });
  }
  if(page){
    const paths=LANGUAGE_PATHS[page],canonical=origin+paths[language];
    html=html.replace(/<link rel="canonical" href="[^"]*"\s*\/?>/,'<link rel="canonical" href="'+canonical+'">').replace(/(<meta property="og:url" content=")[^"]*/,'$1'+canonical);
    if(language==='en')html=html.replace('content="id_ID"','content="en_US"');
    html=html.replace('</head>','<link rel="alternate" hreflang="id" href="'+origin+paths.id+'"><link rel="alternate" hreflang="en" href="'+origin+paths.en+'"><link rel="alternate" hreflang="x-default" href="'+origin+paths.en+'"></head>');
    if(language==='en'){
      html=html.replace(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g,(_tag,raw)=>{
        const localize=(value:any):any=>{
          if(Array.isArray(value))return value.map(localize);
          if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([key,item])=>{
            if(key==='inLanguage')return [key,'en'];
            if(key==='description')return [key,ENGLISH_DESCRIPTIONS[page]];
            if(key==='headline')return [key,'How to Record and Track Stocks, Crypto, and Gold Without Losing Sight of Your Money'];
            if(key==='name')return [key,typeof item==='string'&&!['Sidaps','Sidaps Portfolio'].includes(item)?translate(item):item];
            if(key==='@id'&&typeof item==='string'){
              for(const pair of [LANGUAGE_PATHS.about,LANGUAGE_PATHS.guide])if(item===origin+pair.id||item.startsWith(origin+pair.id+'#'))return [key,item.replace(origin+pair.id,origin+pair.en)];
            }
            if(['alternateName','@id'].includes(key))return [key,item];
            if(['url','mainEntityOfPage'].includes(key)&&typeof item==='string'){
              for(const pair of Object.values(LANGUAGE_PATHS))if(item===origin+pair.id||item===origin&&page==='home')return [key,origin+pair.en];
            }
            return [key,localize(item)];
          }));
          return typeof value==='string'?translate(value):value;
        };
        return '<script type="application/ld+json">'+JSON.stringify(localize(JSON.parse(raw))).replaceAll('<','\\u003c')+'</script>';
      });
    }
  }
  const idUrl=page?LANGUAGE_PATHS[page].id:'',enUrl=page?LANGUAGE_PATHS[page].en:'';
  const globe='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a17 17 0 0 1 0 18 17 17 0 0 1 0-18Z"/></svg>';
  const control='<nav class="sidaps-language" aria-label="'+(language==='en'?'Language':'Bahasa')+'" data-id-path="'+idUrl+'" data-en-path="'+enUrl+'"><div class="sidaps-language-inner"><span class="sidaps-language-label">'+globe+'<span>'+(language==='en'?'Language':'Bahasa')+'</span></span><div class="sidaps-language-options"><a data-language="id" lang="id" hreflang="id" href="'+(idUrl||'?lang=id')+'"'+(language==='id'?' aria-current="true"':'')+'><span class="language-code" aria-hidden="true">ID</span><span class="language-name">Indonesia</span></a><a data-language="en" lang="en" hreflang="en" href="'+(enUrl||'?lang=en')+'"'+(language==='en'?' aria-current="true"':'')+'><span class="language-code" aria-hidden="true">EN</span><span class="language-name">English</span></a></div></div></nav>';
  html=html.replace('</head>','<link rel="stylesheet" href="/language.css?v=4"><link rel="stylesheet" href="/controls.css?v=1"></head>');
  const dashboardHeader=/<header class="app-header">/.test(html)&&/<div class="header-actions"[^>]*>/.test(html);
  if(dashboardHeader&&html.includes('id="settingsLanguageControl"')){
    html=html.replace(/<div id="settingsLanguageControl"[^>]*>/,tag=>tag+control);
    html=html.replace('</head>','<link rel="stylesheet" href="/settings-center.css?v=1"></head>').replace('</body>','<script src="/settings-center.js?v=1" defer></script></body>');
  }else if(dashboardHeader){
    const settings='<details class="account-language-settings"><summary><span aria-hidden="true">⚙</span><span>'+(language==='en'?'Settings':'Pengaturan')+'</span><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="m5 8 5 5 5-5"/></svg></summary>'+control+'</details>';
    html=html.replace(/<div class="header-actions"[^>]*>/,tag=>tag+settings);
  }else html=html.replace(/<body([^>]*)>/,'<body$1>'+control);
  return html.replace('</body>','<script src="/language.js?v=2" defer></script></body>');
}
