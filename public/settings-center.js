/* Settings presentation: moves original controls, retaining their handlers and state. */
(()=>{
 'use strict';
 const page=document.getElementById('developer'),balance=document.getElementById('balanceVisibilityButton'),theme=document.querySelector('.header-actions .theme-choice'),help=document.querySelector('.header-help-button');
 if(!page||!document.getElementById('dev-preferences'))return;
 const byId=id=>document.getElementById(id),place=(node,id)=>{if(node&&byId(id))byId(id).append(node);};
 place(balance,'settingsBalanceControl');place(help,'settingsHelpControl');
 const preview=mode=>'<div class="settings-theme-preview '+mode+'" aria-hidden="true"><div class="settings-preview-head"><img src="/sidaps-mark.svg" alt="" width="16" height="16"><span>SIDAPS</span><i></i></div><div class="settings-preview-title">'+(document.documentElement.lang==='en'?'Investment overview':'Ringkasan investasi')+'</div><div class="settings-preview-metrics"><i></i><i></i><i></i><i></i></div><div class="settings-preview-chart"><span></span><svg viewBox="0 0 180 65" fill="none"><path d="M4 55 25 48 44 51 65 34 84 39 105 21 125 27 146 12 176 5" stroke="currentColor" stroke-width="2.5"/></svg></div><div class="settings-preview-lines"><i></i><i></i></div></div>';
 if(theme){
  for(const button of [...theme.querySelectorAll('[data-theme-option]')]){
   const mode=button.dataset.themeOption;button.classList.remove('theme-option');
   if(mode==='system'){
    button.classList.add('settings-system-button');button.innerHTML='<span class="settings-system-icon" aria-hidden="true">☷</span><span><b>Ikuti tema perangkat</b><small>Otomatis menyesuaikan tampilan perangkatmu.</small></span><span class="settings-theme-check" aria-hidden="true">✓</span>';place(button,'settingsThemeSystem');
   }else{
    button.classList.add('settings-theme-card');button.innerHTML=preview(mode)+'<span class="settings-theme-caption"><span><b>'+(mode==='light'?'SIDAPS Terang':'Black Emerald')+'</b><small>'+(mode==='light'?'Bersih dan nyaman di siang hari.':'Tenang dengan aksen emas.')+'</small></span><span class="settings-theme-check" aria-hidden="true">✓</span></span>';place(button,'settingsThemeCards');
   }
  }
  theme.remove();
 }
 const stats=byId('devStats'),overview=byId('dev-overview');if(stats&&overview)overview.querySelector('.dev-view-heading')?.after(stats);
 document.querySelector('.account-menu-label')?.setAttribute('hidden','');
 const devTab=byId('devTab');if(devTab)devTab.textContent='⚙ Pengaturan';
 page.querySelectorAll('[data-settings-view]').forEach(button=>button.addEventListener('click',()=>{window.showDevView?.(button.dataset.settingsView);page.querySelector('.settings-page-header')?.scrollIntoView({block:'start',behavior:'instant'});}));
 page.querySelector('[data-settings-back]')?.addEventListener('click',()=>{if(page.querySelector('.dev-view.active')?.id!=='dev-preferences')window.showDevView?.('preferences');else {const url=new URL(location.href);url.searchParams.delete('settings');history.replaceState(null,'',url.pathname+url.search+url.hash);window.showTab?.('dashboard');}});
 page.querySelector('[data-settings-logout]')?.addEventListener('click',()=>document.querySelector('.account-menu-footer .header-logout,#userChip .header-logout')?.click());
 if(new URL(location.href).searchParams.get('demo')==='1'){const label=page.querySelector('[data-settings-logout] span');if(label)label.textContent='Keluar dari demo';}
 function identity(){const email=window.getAuth?.()?.email||'',target=byId('settingsAccountEmail');if(target&&target.textContent!==email)target.textContent=email;}
 identity();const chip=byId('userChip');if(chip)new MutationObserver(identity).observe(chip,{childList:true,subtree:true});
 const meta=page.querySelector('.admin-meta');if(meta)byId('dev-security')?.append(meta);
 const actions=document.querySelector('.header-actions');if(actions&&!actions.children.length)actions.hidden=true;
 document.querySelectorAll('.tab[data-tab]').forEach(tab=>tab.addEventListener('click',()=>{const url=new URL(location.href);if(tab.dataset.tab==='developer')url.searchParams.set('settings','1');else url.searchParams.delete('settings');history.replaceState(null,'',url.pathname+url.search+url.hash);}));
 if(new URL(location.href).searchParams.get('settings')==='1')devTab?.click();
 const back=page.querySelector('[data-settings-back]');
 const backLabel=()=>{const preferences=page.querySelector('.dev-view.active')?.id==='dev-preferences',english=document.documentElement.lang==='en';back?.setAttribute('aria-label',english?(preferences?'Back to dashboard':'Back to settings'):(preferences?'Kembali ke dashboard':'Kembali ke pengaturan'));};
 page.querySelectorAll('.dev-view').forEach(view=>new MutationObserver(backLabel).observe(view,{attributes:true,attributeFilter:['class']}));backLabel();
 page.classList.add('settings-ready');
})();
