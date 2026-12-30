// Pure purchase estimates. No storage, network, portfolio mutations or provider credentials.
const money=n=>Math.round((n+Number.EPSILON)*100)/100;
export function parseRupiah(value,locale='id'){
 if(typeof value==='number')return Number.isFinite(value)?value:NaN;
 const text=String(value??'').trim().replace(/^Rp\s*/i,'').replace(/\s/g,'');
 if(!text||!/^\d*[\d.,]*$/.test(text))return NaN;
 const dot=text.includes('.'),comma=text.includes(','),english=locale==='en';let normalized=text;
 const grouped=(part,separator)=>separator==='.'?/^\d{1,3}(\.\d{3})+$/.test(part):/^\d{1,3}(,\d{3})+$/.test(part);
 if(dot&&comma){
  const decimal=text.lastIndexOf('.')>text.lastIndexOf(',')?'.':',',separator=decimal==='.'?',':'.',split=text.lastIndexOf(decimal),whole=text.slice(0,split),fraction=text.slice(split+1);
  if(!/^\d+$/.test(fraction)||!(whole.includes(separator)?grouped(whole,separator):/^\d+$/.test(whole)))return NaN;
  normalized=whole.replaceAll(separator,'')+'.'+fraction;
 }else if(dot){
  const count=(text.match(/\./g)||[]).length;
  if((!english||count>1)&&!text.startsWith('0.')&&grouped(text,'.'))normalized=text.replaceAll('.','');
  else if(count>1)return NaN;
 }else if(comma){
  const count=(text.match(/,/g)||[]).length;
  if((english||count>1)&&!text.startsWith('0,')&&grouped(text,','))normalized=text.replaceAll(',','');
  else if(count===1)normalized=text.replace(',','.');else return NaN;
 }
 const n=Number(normalized);return Number.isFinite(n)?n:NaN;
}
export function feeProfile(catalog,platform,kind,date){
 const name=String(platform||'').trim().toUpperCase();
 const profile=catalog.profiles.find(p=>p.kind===kind&&p.aliases.includes(name));
 if(!profile||profile.effectiveFrom&&date&&date<profile.effectiveFrom)return null;
 return profile;
}
export function planRate(plan,gross){return plan.tiers?(gross<150000000?plan.tiers[0]:gross<=1500000000?plan.tiers[1]:plan.tiers[2])+(plan.surcharge||0):plan.rate;}
export function calculatePurchase({price,quantity,amount,mode='quantity',kind='stock',wholeLots=true,rate=0,fixed=0,minimum=0,deductFromAsset=false,plan=null}){
 if(!Number.isFinite(price)||price<=0)throw Error('PRICE');
 if(!['stock','crypto','gold24','gold15','goldRetail'].includes(kind)||!['quantity','gross','total'].includes(mode))throw Error('MODE');
 if(![fixed,minimum,rate].every(n=>Number.isFinite(n)&&n>=0)||rate>=100||fixed>1e13||minimum>1e13)throw Error('FEE');
 const deducted=deductFromAsset&&kind==='crypto',step=kind==='stock'?(wholeLots&&mode!=='quantity'?100:1):1e-8;
 const normalize=n=>kind==='stock'?n:Number(n.toFixed(8));
 const down=n=>normalize(Math.floor((n/step)+Math.min(1e-8,Math.abs(n/step)*Number.EPSILON*2))*step);
 const numbers=q=>{
  if(!Number.isFinite(q)||q<0||kind==='stock'&&!Number.isSafeInteger(q))throw Error('QUANTITY');
  const value=price*q,percent=plan?planRate(plan,value):rate;
  if(!Number.isFinite(percent)||percent<0||percent>=100)throw Error('FEE');
  const gross=deducted?value/(1-percent/100):value;
  const variable=deducted?gross-value:gross*percent/100;
  const fee=money(Math.max(variable,minimum)+fixed),total=money(value+fee);
  if(![value,fee,total].every(Number.isFinite)||total>1e13)throw Error('OVERFLOW');
  return {quantity:q,lots:kind==='stock'?q/100:null,gross:money(gross),assetValue:money(value),fee,total,rate:percent};
 };
 let result;
 if(mode==='quantity')result=numbers(quantity);
 else{
  if(!Number.isFinite(amount)||amount<=0||amount>1e13)throw Error('AMOUNT');
  if(mode==='gross'){
   const percent=plan?planRate(plan,amount):rate;
   result=numbers(down(amount/price*(deducted?(1-percent/100):1)));
  }else{
   const rates=plan?.tiers?plan.tiers.map(r=>r+(plan.surcharge||0)):[plan?planRate(plan,amount):rate];
   const candidates=[];
   for(const percent of rates){
    const budget=Math.max(0,amount-fixed),r=percent/100;
    candidates.push(down(Math.max(0,Math.min(deducted?budget*(1-r)/price:budget/(price*(1+r)),(budget-minimum)/price))));
   }
   if(plan?.tiers)for(const edge of [150000000,1500000000])for(const delta of [-1,0,1])candidates.push(Math.max(0,down(edge/price)+delta*step));
   for(let q of candidates){
    let candidate=numbers(q);
    if(candidate.total>amount+0.000001&&q>=step)candidate=numbers(normalize(Math.max(0,q-step)));
    if(candidate.total<=amount+0.000001&&(!result||candidate.quantity>result.quantity))result=candidate;
   }
   if(!result)result=numbers(0);
  }
 }
 if(result.quantity<=0)throw Error('MINIMUM');
 return {...result,leftover:mode==='total'?money(Math.max(0,amount-result.total)):mode==='gross'?money(Math.max(0,amount-result.gross)):0};
}
