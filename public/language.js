/* UI language only: no financial state mutation, account credentials or third-party translation. */
(async()=>{
 'use strict';
 const root=document.documentElement,language=root.dataset.sidapsLanguage==='en'?'en':'id',control=document.querySelector('.sidaps-language');
 if(!control)return;
 const paths={ '/en':'/', '/en/about':'/tentang-sidaps', '/en/blog/how-to-track-investment-portfolio':'/blog/cara-mencatat-portofolio-investasi' };
 const current=new URL(location.href);
 if(current.searchParams.has('lang')){try{document.cookie='sidaps_language='+language+'; Path=/; Max-Age=31536000; SameSite=Lax'+(location.protocol==='https:'?'; Secure':'');}catch{}}
 for(const link of control.querySelectorAll('[data-language]')){
   const target=link.dataset.language,url=new URL(location.href);
   const explicit=target==='en'?control.dataset.enPath:control.dataset.idPath;
   url.pathname=explicit||(paths[url.pathname]||url.pathname);
   if(!explicit)url.searchParams.set('lang',target);else url.searchParams.delete('lang');
   if(control.closest('#settingsLanguageControl'))url.searchParams.set('settings','1');
   // A public-page switch retains navigation intent; account/reset parameters are never discarded.
   if(explicit&&!url.searchParams.has('login')&&!url.searchParams.has('demo'))url.searchParams.delete('view');
   link.href=url.pathname+url.search+url.hash;
   link.addEventListener('click',()=>{try{localStorage.setItem('sidaps-ui-language',target);document.cookie='sidaps_language='+target+'; Path=/; Max-Age=31536000; SameSite=Lax'+(location.protocol==='https:'?'; Secure':'');}catch{}});
 }
 if(language!=='en')return;
 const [{createTranslator},dictionary]=await Promise.all([import('/i18n-core.mjs?v=1'),fetch('/locales/en.json?v=2',{credentials:'omit',cache:'force-cache'}).then(r=>{if(!r.ok)throw Error('Language file unavailable');return r.json();})]);
 const translate=createTranslator(dictionary);
 const skip='.sidaps-language,script,style,textarea,[contenteditable],pre,code,[translate="no"],[data-no-translate],#profileDisplayName,#profileEmail,#profileLoginNote,.account-chip-name,.account-name,.user-name,#recentRows td:nth-child(3),#txRows td:nth-child(3)';
 function textNode(node){
   const parent=node.parentElement;if(!parent||parent.closest(skip))return;
   const value=node.nodeValue,translated=translate(value);
   if(value!==translated){
     if(parent.tagName==='OPTION'&&!parent.hasAttribute('value'))parent.setAttribute('value',parent.value);
     node.nodeValue=translated;
   }
 }
 function element(node){
   if(node.matches(skip))return;
   for(const attribute of ['placeholder','aria-label','title','alt'])if(node.hasAttribute(attribute)){
     const old=node.getAttribute(attribute),next=translate(old);if(old!==next)node.setAttribute(attribute,next);
   }
   for(const attribute of ['href','src'])if(node.hasAttribute(attribute)){
     const raw=node.getAttribute(attribute);if(!raw||raw.startsWith('#')||raw.startsWith('javascript:'))continue;
     let url;try{url=new URL(raw,location.href);}catch{continue;}
     if(url.origin!==location.origin)continue;
     if(url.pathname==='/'&&(url.searchParams.has('login')||url.searchParams.has('demo')||url.searchParams.get('view')==='landing')){
       url.searchParams.set('lang','en');const next=url.pathname+url.search+url.hash;if(raw!==next)node.setAttribute(attribute,next);
     }
   }
 }
 function walk(node){
   if(node.nodeType===3){textNode(node);return;}
   if(node.nodeType!==1||node.matches(skip))return;
   element(node);for(const child of node.childNodes)walk(child);
 }
 walk(document.documentElement);
 const pending=new Set();let scheduled=false;
 const flush=()=>{scheduled=false;for(const node of pending)if(node.isConnected)walk(node);pending.clear();};
 const observer=new MutationObserver(records=>{
   for(const record of records){if(record.type==='childList')for(const child of record.addedNodes)pending.add(child);else pending.add(record.target);}
   if(!scheduled){scheduled=true;queueMicrotask(flush);}
 });
 observer.observe(document.documentElement,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['placeholder','aria-label','title','alt','href','src']});
 // Native confirmation dialogs keep the original callback and result, translating only known UI messages.
 for(const key of ['alert','confirm','prompt']){const native=window[key].bind(window);window[key]=function(message,...rest){return native(translate(String(message)),...rest);};}
 window.addEventListener('pagehide',()=>observer.disconnect(),{once:true});
 window.sidapsLanguage={language,translate};
})().catch(()=>{ /* The Indonesian source UI remains usable if the dictionary cannot be loaded. */ });
