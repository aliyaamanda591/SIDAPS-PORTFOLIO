/* Progressive purchase estimator. Original submit handler owns all portfolio writes. */
(async()=>{
 'use strict';
 const modal=document.getElementById('purchaseModal'),form=document.getElementById('purchaseForm');if(!modal||!form)return;
 const [math,catalog]=await Promise.all([import('/purchase-math.mjs?v=1'),fetch('/purchase-fees.json?v=1',{credentials:'omit'}).then(r=>{if(!r.ok)throw Error('Fees unavailable');return r.json();})]);
 const byId=id=>document.getElementById(id),english=document.documentElement.lang==='en',t=(id,en)=>english?en:id;
 const f=Object.fromEntries(['buyQty','buyAmount','buyDate','buyPlatform','buyPlatformCustom','buyCalcMode','buyPrice','buyLots','buyLotsField','buyBudget','buyBudgetField','buyBudgetLabel','buyRoundLots','buyRoundLotsField','buyReferenceNote','buyUseReference','buyFeeMode','buyFeePlan','buyFeePlanField','buyFeeRate','buyMinFee','buyExtraFee','buyFeeTreatment','buyFeeTreatmentField','buyFeeSource','buyFeeNote','buyCalcBreakdown'].map(id=>[id,byId(id)]));
 let state=null,syncing=false;
 const cash=n=>new Intl.NumberFormat(english?'en-US':'id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:2}).format(n);
 const qty=n=>new Intl.NumberFormat(english?'en-US':'id-ID',{maximumFractionDigits:8}).format(n);
 function setSelect(node,value){if(node.value===value)return;syncing=true;node.value=value;node.dispatchEvent(new Event('change',{bubbles:true}));syncing=false;}
 const platform=()=>f.buyPlatform.value.startsWith('__sidaps_')?f.buyPlatformCustom.value:f.buyPlatform.value;
 function reference(force=false){
  if(!state)return;const price=priceFor(state.asset),status=quoteState(state.asset);
  const labels={'HARGA TERAKHIR':'LAST PRICE','HARGA TERTUNDA':'DELAYED PRICE','HARGA TERSIMPAN':'SAVED PRICE','HARGA PASAR':'MARKET REFERENCE','HARGA MANUAL':'MANUAL PRICE','NILAI CATATAN':'RECORDED VALUE','MEMUAT HARGA':'LOADING PRICE','HARGA TOKO':'STORE PRICE','HARGA BELUM TERSEDIA':'PRICE UNAVAILABLE'};
  const meta=quoteMeta[state.asset.symbol],stamp=meta&&(meta.marketAt||meta.fetchedAt),date=stamp?new Date(stamp):null;
  const details=(english?labels[status?.label]||'REFERENCE':status?.label||'')+(meta?.source?' · '+(english?meta.source.replace('dapat tertunda','may be delayed').replace('tertunda 10 menit','delayed 10 minutes').replace('BEI','IDX'):meta.source):'')+(date&&Number.isFinite(date.getTime())?' · '+date.toLocaleString(english?'en-GB':'id-ID',{timeZone:'Asia/Jakarta'})+' WIB':'');
  f.buyReferenceNote.textContent=(state.priceEdited?t('Harga beli diisi sendiri. ','Purchase price entered manually. '):'')+t('Harga referensi dapat tertunda; sesuaikan dengan harga eksekusi di bukti transaksi. ','Reference prices may be delayed; match the execution price on your receipt. ')+details;
  f.buyUseReference.disabled=state.asset.kind.startsWith('gold')||!(Number.isFinite(price)&&price>0);
  if((force||!f.buyPrice.value&&!state.priceEdited)&&Number.isFinite(price)&&price>0&&!state.asset.kind.startsWith('gold'))f.buyPrice.value=new Intl.NumberFormat(english?'en-US':'id-ID',{maximumFractionDigits:20}).format(price);
  if(state.asset.kind.startsWith('gold'))f.buyReferenceNote.textContent=t('Acuan emas dapat berupa spot/buyback, bukan harga beli toko. Masukkan harga beli aktual. ','Gold references may be spot/buyback prices rather than retail purchase prices. Enter the actual purchase price. ')+details;
 }
 function profile(reset=true){
  if(!state)return;state.profile=math.feeProfile(catalog,platform(),state.asset.kind,f.buyDate.value);
  const p=state.profile;f.buyFeeSource.hidden=!p;
  if(p){f.buyFeeSource.href=p.source;f.buyFeeSource.textContent=t('Sumber resmi','Official source')+' ↗';f.buyFeeSource.title=p.label+' · '+catalog.checkedAt;}
  f.buyFeeNote.textContent=p?(english?p.noteEn:p.noteId):t('Tarif akun/platform ini belum terverifikasi. Isi fee gabungan sesuai akun (0 jika memang bebas biaya), atau pilih Manual sesuai bukti transaksi.','This account/platform rate is not verified. Enter your combined account fee (0 only if fee-free), or choose Manual from receipt.');
  f.buyFeePlan.replaceChildren(...(p?.plans||[]).map(plan=>new Option(english?plan.labelEn:plan.labelId,plan.id)));
  f.buyFeeNote.textContent+=' '+t('Acuan diperiksa: ','Reference checked: ')+catalog.checkedAt;
  f.buyFeePlanField.hidden=!p||p.plans.length<2;

  if(reset){setSelect(f.buyFeeMode,p?'auto':'manual');f.buyFeeRate.value=p?String(math.planRate(p.plans[0],0)):'';f.buyMinFee.value=String(p?.plans[0]?.minimum||0);}
  f.buyFeeRate.readOnly=f.buyFeeMode.value==='auto'&&!!p;calculate();
 }
 function fields(){
  if(!state)return;const stock=state.asset.kind==='stock',mode=f.buyCalcMode.value,manual=mode==='manual';
  for(const control of [f.buyFeeMode,f.buyFeePlan,f.buyFeeRate,f.buyMinFee,f.buyExtraFee,f.buyFeeTreatment])control.disabled=manual;
  f.buyLotsField.hidden=!stock||mode!=='lots';f.buyLots.disabled=f.buyLotsField.hidden;
  byId('buyLotMode').hidden=!stock;byId('buyQtyField').hidden=!manual&&mode!=='quantity';byId('buyAmountField').hidden=!manual;byId('buyPriceField').hidden=manual;
  f.buyQty.required=manual||mode==='quantity';f.buyLots.required=mode==='lots';f.buyBudget.required=['gross','total'].includes(mode);f.buyAmount.required=manual;byId('purchasePreview').hidden=true;
  f.buyBudgetField.hidden=!['gross','total'].includes(mode);f.buyBudget.disabled=f.buyBudgetField.hidden;
  f.buyBudgetLabel.textContent=mode==='total'?t('ANGGARAN TERMASUK BIAYA (RP)','BUDGET INCLUDING FEES (IDR)'):t('NOMINAL ASET SEBELUM BIAYA (RP)','ASSET AMOUNT BEFORE FEES (IDR)');
  f.buyRoundLotsField.hidden=!stock||manual||['quantity','lots'].includes(mode);
  f.buyFeeTreatmentField.hidden=state.asset.kind!=='crypto';
  f.buyPrice.required=!manual;f.buyQty.setCustomValidity('');
 }
 function calculate(force=false){
  if(!state||syncing)return;fields();state.result=null;
  const mode=f.buyCalcMode.value==='lots'?'quantity':f.buyCalcMode.value;
  if(mode==='manual'){f.buyCalcBreakdown.textContent=t('Mode manual: jumlah unit dan total mengikuti bukti transaksi. Kalkulator tidak mengganti kedua angka tersebut.','Manual mode: units and total follow your receipt. The calculator does not replace either value.');updatePurchasePreview();return;}
  const price=math.parseRupiah(f.buyPrice.value,english?'en':'id'),q=Number(f.buyQty.value),budget=math.parseRupiah(f.buyBudget.value,english?'en':'id');
  const auto=f.buyFeeMode.value==='auto'&&state.profile,plan=auto?state.profile.plans.find(p=>p.id===f.buyFeePlan.value):null;
  const rate=plan?math.planRate(plan,mode==='quantity'?price*q:budget):f.buyFeeRate.value===''?NaN:Number(f.buyFeeRate.value);
  try{
   if(mode==='quantity'&&!f.buyQty.value||mode!=='quantity'&&!f.buyBudget.value){f.buyCalcBreakdown.textContent=t('Isi jumlah atau nominal. Total dihitung otomatis.','Enter units or an amount. The total is calculated automatically.');if(!state.editingAmount)f.buyAmount.value='';updatePurchasePreview();return;}
   const result=math.calculatePurchase({price,quantity:q,amount:budget,mode,kind:state.asset.kind,wholeLots:f.buyRoundLots.checked,rate,fixed:Number(f.buyExtraFee.value),minimum:Number(f.buyMinFee.value),deductFromAsset:f.buyFeeTreatment.value==='asset',plan});
   state.result=result;f.buyQty.value=String(result.quantity);if(state.asset.kind==='stock'&&document.activeElement!==f.buyLots)f.buyLots.value=String(result.lots);
   if(!state.editingAmount||force)f.buyAmount.value=String(result.total);
   if(plan)f.buyFeeRate.value=String(result.rate);
   f.buyCalcBreakdown.replaceChildren();
   const rows=[[t('Jumlah tercatat','Recorded units'),qty(result.quantity)+' '+(state.asset.kind==='stock'?t('lembar','shares'):state.asset.unit)+(result.lots!==null?' · '+qty(result.lots)+' lot':'')],[t('Nilai aset','Asset value'),cash(result.assetValue)],[t('Estimasi fee gabungan + biaya lain','Estimated combined fee + other costs'),cash(result.fee)],[t('Total yang dicatat','Total to record'),cash(result.total)]];
   if(mode!=='quantity'&&result.leftover>0)rows.push([t('Sisa nominal / anggaran','Unused amount / budget'),cash(result.leftover)]);
   for(const [label,value] of rows){const row=document.createElement('div'),name=document.createElement('span'),amount=document.createElement('strong');name.textContent=label;amount.textContent=value;row.append(name,amount);f.buyCalcBreakdown.append(row);}
   const note=document.createElement('small');note.textContent=t('Estimasi · sesuaikan dengan bukti transaksi.','Estimate · match your receipt.');f.buyCalcBreakdown.append(note);
  }catch(error){
   const messages={PRICE:t('Isi harga beli per unit yang valid.','Enter a valid purchase price per unit.'),FEE:!platform()?t('Pilih platform untuk menghitung biaya.','Choose a platform to estimate fees.'):t('Isi tarif di Rincian biaya, atau pilih Manual sesuai bukti transaksi.','Enter a rate in Fee details, or choose Manual from receipt.'),QUANTITY:t('Saham harus dicatat dalam lembar bulat.','Stock quantities must be whole shares.'),MINIMUM:t('Nominal belum cukup untuk unit/lot minimum. Tambah nominal atau ubah pembulatan lot.','The amount is below the minimum unit/lot. Increase it or adjust lot rounding.'),AMOUNT:t('Isi nominal pembelian yang valid.','Enter a valid purchase amount.')};
   f.buyCalcBreakdown.textContent=messages[error.message]||t('Periksa angka pembelian; nilainya di luar batas kalkulator.','Check the purchase values; they exceed calculator limits.');
   if(error.message==='QUANTITY')f.buyQty.setCustomValidity(messages.QUANTITY);
   if(mode!=='quantity')f.buyQty.value='';if(!state.editingAmount)f.buyAmount.value='';
  }
  updatePurchasePreview();
 }
 function init(){
  if(typeof buying!=='number'||!assets[buying])return;
  const preserveManualEntry=!!(f.buyQty.value||f.buyAmount.value);
  state={asset:assets[buying],priceEdited:false,editingAmount:false,result:null};
  byId('purchaseCalculator').hidden=false;byId('purchaseFeePanel').hidden=false;
  byId('buyFeeDetails').open=false;byId('buyExtraDetails').open=false;form.classList.add('purchase-compact');
  setSelect(f.buyCalcMode,preserveManualEntry?'manual':state.asset.kind==='stock'?'lots':'quantity');f.buyBudget.value='';f.buyPrice.value='';f.buyLots.value='';f.buyRoundLots.checked=true;setSelect(f.buyFeeTreatment,'add');f.buyExtraFee.value='0';reference();profile();
 }
 f.buyQty.addEventListener('input',()=>{if(!state)return;if(f.buyCalcMode.value==='manual'){calculate();return;}setSelect(f.buyCalcMode,'quantity');if(state.asset.kind==='stock')f.buyLots.value=String(Number(f.buyQty.value)/100||'');calculate();});
 f.buyLots.addEventListener('input',()=>{if(!state)return;setSelect(f.buyCalcMode,'lots');f.buyQty.value=f.buyLots.value?String(Number(f.buyLots.value)*100):'';calculate();});
 f.buyAmount.addEventListener('input',()=>{if(!state||f.buyCalcMode.value==='manual')return;state.editingAmount=true;setSelect(f.buyCalcMode,'total');f.buyBudget.value=f.buyAmount.value;calculate();});
 f.buyAmount.addEventListener('blur',()=>{if(!state)return;state.editingAmount=false;if(f.buyCalcMode.value!=='manual')calculate(true);});
 f.buyCalcMode.addEventListener('change',()=>{if(syncing||!state)return;state.editingAmount=false;if(['gross','total'].includes(f.buyCalcMode.value)&&!f.buyBudget.value)f.buyBudget.value=f.buyCalcMode.value==='gross'?String((math.parseRupiah(f.buyPrice.value,english?'en':'id')||0)*Number(f.buyQty.value)||''):f.buyAmount.value;calculate();});
 f.buyPrice.addEventListener('input',()=>{if(!state)return;state.priceEdited=true;reference();calculate();});
 f.buyUseReference.addEventListener('click',()=>{if(state)state.priceEdited=false;reference(true);calculate();});
 f.buyBudget.addEventListener('input',()=>{if(state)state.editingAmount=false;calculate();});
 for(const input of [f.buyFeeRate,f.buyMinFee,f.buyExtraFee,f.buyRoundLots,f.buyFeeTreatment])input.addEventListener(input.tagName==='SELECT'||input.type==='checkbox'?'change':'input',()=>calculate());
 f.buyFeeMode.addEventListener('change',()=>{if(syncing)return;f.buyFeeRate.readOnly=f.buyFeeMode.value==='auto'&&!!state?.profile;calculate();});
 f.buyFeePlan.addEventListener('change',()=>{const plan=state?.profile?.plans.find(p=>p.id===f.buyFeePlan.value);if(plan){f.buyMinFee.value=String(plan.minimum||0);f.buyFeeSource.href=plan.source||state.profile.source;}calculate();});
 f.buyPlatform.addEventListener('change',()=>profile());f.buyPlatformCustom.addEventListener('input',()=>profile());f.buyDate.addEventListener('change',()=>{if(state&&!state.priceEdited&&f.buyDate.value!==localDate()){f.buyPrice.value='';state.priceEdited=true;}reference();profile();});
 form.addEventListener('submit',event=>{if(!state||f.buyCalcMode.value==='manual')return;calculate(true);if(!state.result){event.preventDefault();event.stopImmediatePropagation();if(platform()&&f.buyFeeRate.value==='')byId('buyFeeDetails').open=true;f.buyCalcBreakdown.scrollIntoView({block:'nearest'});}},true);
 form.addEventListener('reset',()=>{state=null;queueMicrotask(()=>{if(modal.classList.contains('show'))init();});});
 new MutationObserver(()=>{if(modal.classList.contains('show')){if(!state||state.asset!==assets[buying])init();}else state=null;}).observe(modal,{attributes:true,attributeFilter:['class']});
 const status=byId('priceStatus');if(status)new MutationObserver(()=>{if(state&&!f.buyPrice.value&&!state.priceEdited){reference();calculate();}}).observe(status,{childList:true,subtree:true,characterData:true});
 if(modal.classList.contains('show'))init();
 window.SidapsPurchaseAssistant={ready:true};
})().catch(error=>console.warn('Purchase calculator unavailable; manual entry remains available.',error));
