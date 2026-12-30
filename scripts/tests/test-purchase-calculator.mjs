import assert from 'node:assert/strict';import fs from 'node:fs';
import {calculatePurchase as calc,parseRupiah,feeProfile,planRate} from '../../public/purchase-math.mjs';
const catalog=JSON.parse(fs.readFileSync('public/purchase-fees.json','utf8'));
for(const [raw,value] of [['3.060',3060],['918.000',918000],['3.060,50',3060.5],['0.001',.001],['Rp 918.000',918000]])assert.equal(parseRupiah(raw),value);
for(const [raw,value] of [['3,060',3060],['918,000',918000],['919,652.40',919652.4],['3.060',3.06],['0.001',.001]])assert.equal(parseRupiah(raw,'en'),value);
for(const input of ['',null,'-3','1.2.3',Infinity])assert.ok(Number.isNaN(parseRupiah(input)));
let result=calc({price:3060,quantity:300,rate:.18});assert.equal(result.gross,918000);assert.equal(result.fee,1652.4);assert.equal(result.total,919652.4);assert.equal(result.lots,3);
result=calc({price:3060,quantity:300,rate:.18,minimum:5000});assert.equal(result.total,923000);
assert.equal(calc({price:3060,mode:'gross',amount:918000,rate:.18}).quantity,300);
assert.equal(calc({price:3060,mode:'total',amount:919652.4,rate:.18}).quantity,300);
result=calc({price:3060,mode:'total',amount:918000,rate:.18});assert.equal(result.quantity,200);assert.equal(result.leftover,304898.4);
assert.equal(calc({price:3060,mode:'total',amount:923000,rate:.18,minimum:5000}).quantity,300);
assert.equal(calc({price:3060,mode:'gross',amount:9180,rate:0,wholeLots:false}).quantity,3);
assert.throws(()=>calc({price:3060,mode:'total',amount:1000,rate:0}),/MINIMUM/);
assert.throws(()=>calc({price:3060,quantity:3.5,rate:0}),/QUANTITY/);
for(const input of [{price:0,quantity:3},{price:NaN,quantity:3},{price:1,quantity:3,rate:NaN},{price:1,quantity:3,rate:-1},{price:1,quantity:3,rate:100},{price:1,quantity:3,fixed:-1}])assert.throws(()=>calc(input));
assert.equal(calc({price:1000000,quantity:.5,kind:'gold24',rate:0,fixed:10000}).total,510000);
assert.equal(calc({price:1000,mode:'total',amount:1000,kind:'crypto',rate:10,deductFromAsset:true}).quantity,.9);
assert.equal(calc({price:1000,mode:'gross',amount:1000,kind:'crypto',rate:10,deductFromAsset:true}).total,1000);
assert.equal(calc({price:1000,mode:'total',amount:1000,kind:'crypto',rate:10,fixed:10,deductFromAsset:true}).quantity,.891);
const ajaib=feeProfile(catalog,'AJAIB','stock','2026-12-31').plans[0];assert.equal(planRate(ajaib,149999999),.1513);assert.equal(planRate(ajaib,150000000),.1412);assert.equal(planRate(ajaib,1500000000),.1412);assert.equal(planRate(ajaib,1500000001),.1311);
for(const amount of [149990000,150200000,150211800,150220000,1502118000,1503000000]){const r=calc({price:1,mode:'total',amount,plan:ajaib,wholeLots:false});assert.ok(r.total<=amount);assert.ok(calc({price:1,quantity:r.quantity+1,plan:ajaib}).total>amount);}
assert.equal(feeProfile(catalog,'AJAIB','crypto','2026-12-31'),null);assert.equal(feeProfile(catalog,'UNKNOWN','stock','2026-12-31'),null);assert.equal(feeProfile(catalog,'INDODAX','crypto','2026-11-24'),null);
const indodax=feeProfile(catalog,'INDODAX','crypto','2026-12-31');assert.deepEqual(indodax.plans.map(p=>p.rate),[.1222,.0111,.2222]);
for(let i=1;i<=200;i++){const price=100+i*13,amount=price*100*(i+1)+i*17;const r=calc({price,amount,mode:'total',rate:.18,minimum:i%2?5000:0,fixed:100});assert.ok(r.total<=amount);assert.equal(r.quantity%100,0);assert.ok(calc({price,quantity:r.quantity+100,rate:.18,minimum:i%2?5000:0,fixed:100}).total>amount);}
for(const deduct of [false,true]){const r=calc({price:1000000000,amount:1000000,mode:'total',kind:'crypto',rate:.1222,deductFromAsset:deduct});assert.ok(r.quantity>0&&r.quantity<.001);assert.ok(r.total<=1000000);}
console.log('PASS: two-way price/units/lots/budget, combined fees, daily minimum, fee deduction, safe rounding, tiers, unknown/historical fee guards and localized rupiah input.');
