const icon=(path:string)=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+path+'</svg>';
const eye=icon('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/><path d="m3 3 18 18"/>');
const globe=icon('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a17 17 0 0 1 0 18 17 17 0 0 1 0-18Z"/>');
const arrow=icon('<path d="m9 5 7 7-7 7"/>');
export const settingsPreferencesHtml=`<div class="dev-view active settings-preferences" id="dev-preferences">
<div class="dev-view-heading"><h3>Preferensi</h3><p>Sesuaikan ruang portofoliomu agar nyaman digunakan setiap hari.</p></div>
<section class="settings-section" aria-labelledby="settingsPreferencesHeading"><h4 id="settingsPreferencesHeading">Preferensi tampilan</h4><div class="settings-card">
<div class="settings-row"><span class="settings-row-icon">${eye}</span><div class="settings-row-copy"><b>Sembunyikan saldo</b><small>Jaga nominal tetap privat saat membuka aplikasi.</small></div><div id="settingsBalanceControl" class="settings-row-control"></div></div>
<div class="settings-row settings-language-row"><span class="settings-row-icon">${globe}</span><div class="settings-row-copy"><b>Bahasa aplikasi</b><small>Pilih bahasa yang paling nyaman untukmu.</small></div><div id="settingsLanguageControl" class="settings-language-control"></div></div>
<div class="settings-row"><span class="settings-row-icon">${icon('<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 9h18m-12 6h3"/>')}</span><div class="settings-row-copy"><b>Mata uang portofolio</b><small>Harga dan perhitungan tetap menggunakan rupiah.</small></div><span class="settings-currency">IDR</span></div>
</div></section>
<section class="settings-section" aria-labelledby="settingsThemeHeading"><h4 id="settingsThemeHeading">Tema SIDAPS</h4><p class="settings-section-copy">Pilih tampilan terang, Black Emerald, atau ikuti tema perangkat.</p><div id="settingsThemeControls" class="settings-theme-controls"><div id="settingsThemeSystem"></div><div id="settingsThemeCards" class="settings-theme-grid"></div></div></section>
<section class="settings-section" aria-labelledby="settingsAccountHeading"><h4 id="settingsAccountHeading">Akun &amp; data</h4><div class="settings-card">
<button type="button" class="settings-row settings-action" data-settings-view="security"><span class="settings-row-icon">${icon('<path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3Z"/><path d="m8 12 3 3 5-6"/>')}</span><span class="settings-row-copy"><b>Keamanan akun</b><small>Kelola sandi dan pengaturan masuk akunmu.</small></span>${arrow}</button>
<button type="button" class="settings-row settings-action" data-settings-view="overview"><span class="settings-row-icon">${icon('<path d="M4 16v4h16v-4M12 3v12m-5-5 5 5 5-5"/>')}</span><span class="settings-row-copy"><b>Backup &amp; pemulihan</b><small>Unduh atau impor salinan portofolio dalam format JSON.</small></span>${arrow}</button>
<button type="button" class="settings-row settings-action" data-settings-view="activity"><span class="settings-row-icon">${icon('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>')}</span><span class="settings-row-copy"><b>Riwayat aktivitas</b><small>Tinjau aktivitas yang tercatat pada akun ini.</small></span>${arrow}</button>
</div></section>
<section class="settings-section" aria-labelledby="settingsHelpHeading"><h4 id="settingsHelpHeading">Bantuan &amp; aplikasi</h4><div class="settings-card">
<div class="settings-row"><span class="settings-row-icon">${icon('<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 0 1 5 0c0 2-2.5 2-2.5 4m0 4h.01"/>')}</span><div class="settings-row-copy"><b>Panduan penggunaan</b><small>Lihat cara menambah aset dan mencatat transaksi.</small></div><div id="settingsHelpControl" class="settings-row-control"></div></div>
<a class="settings-row settings-action" href="/tentang-sidaps"><span class="settings-row-icon">${icon('<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10h.01"/>')}</span><span class="settings-row-copy"><b>Tentang Sidaps Portfolio</b><small>Kenali aplikasi dan cara kerja pencatatan investasi.</small></span>${arrow}</a>
</div></section>
<button type="button" class="settings-logout" data-settings-logout>${icon('<path d="M9 4H4v16h5m5-12 4 4-4 4m-6-4h10"/>')}<span>Keluar dari akun</span></button>
<p class="settings-footnote">SIDAPS Portfolio · Catat. Pantau. Bertumbuh.</p>
</div>`;
