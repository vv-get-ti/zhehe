const assert=require('node:assert/strict');
require('../extension/core.js');
const {scan,total,quote,yuan}=CnyCore;
const fixtures=[
  ['zł 356.91 / 439,00 zł','PLN:356.91 PLN:439'],
  ['lei 429.75 / 520,00 lei','RON:429.75 RON:520'],
  ['PLN zł 356.91 / RON lei 429.75','PLN:356.91 RON:429.75'],
  ['−1 234,50 zł / 1 200 Kč','PLN:-1234.5 CZK:1200'],
  ['lei 25% / LEI 123456789 / kr 20 / 10 ft / 12 złoty',''],
  ['1 92 USD',''],['USD +1','USD:1'],['USDT 0.001 ‰',''],
  ['10 USD - $20','USD:10 USD:20'],['USD 1 − 2 USDT','USD:1 USDT:-2'],
  ['− 0.09 USDT','USDT:-0.09'],['- $100','USD:-100'],['USD - 3.94','USD:-3.94'],
  ['－０.０９ USDT','USDT:-0.09'],['+ 3.94 USDT','USDT:3.94'],
  ['10 USD -20 USD','USD:10 USD:-20'],['10 USD − 20 USD','USD:10 USD:-20'],
  ['$10 - $20','USD:10 USD:20'],['10 USD - 20 USD','USD:10 USD:20'],
  ['$10-$20','USD:10 USD:20'],['USD 10 – USD 20','USD:10 USD:20'],
  ['USDT 10％ / USD 10 % / 25 EUR％ / USD 5‰',''],
  ['1 200,50 EUR','EUR:1200.5'],['12,50 EUR','EUR:12.5'],
  ['CLP CL$86,365','CLP:86365'],['CL$86,365','CLP:86365'],
  ['CLPCL$86,365','CLP:86365'],['CL$86.365','CLP:86365'],['CL$1.234.567','CLP:1234567'],
  ['CLP 86.365 / USD 86.365','CLP:86.365 USD:86.365'],
  ['20 USD $10','USD:20 USD:10'],['Pro 100 JPY ¥15,273','JPY:15273'],
  ['USD $100.00 JPY ¥15,273 CLP CL$86,365','USD:100 JPY:15273 CLP:86365'],
  ['GBP £74.17 SEK 896.00 MXN MX$1,700.00','GBP:74.17 SEK:896 MXN:1700'],
  ['CNY ¥100 JPY ¥500','JPY:500'],
  ['JPY ¥15,273','JPY:15273'],['JPY\u00a0￥ 15,273','JPY:15273'],['JP¥15,273','JPY:15273'],
  ['TZS 258,389.83','TZS:258389.83'],['258,389.83 TZS','TZS:258389.83'],
  ['¥15,273 ￥199 CNY ¥50 RMB ￥80',''],['JPY ¥20% CL$30% PRO 100',''],
  ['JPY ¥15,273 / CLP CL$86,365 / TZS 258,389.83','JPY:15273 CLP:86365 TZS:258389.83'],
  ['1 920 USDT','USDT:1920'],['USDT 1 920','USDT:1920'],['$1 920','USD:1920'],
  ['1 920 KZT','KZT:1920'],['1 920 000.50 PHP','PHP:1920000.5'],
  ['1\u2009920 USD','USD:1920'],['1\u00a0920 USD','USD:1920'],['1\u202f920 USDT','USDT:1920'],
  ['Pro 100 920 USDT','USDT:920'],['Pro 100 3.85 USDT','USDT:3.85'],
  ['20 USD 19.80 USDT','USD:20 USDT:19.8'],
  ['1 920,50 USDT','USDT:1920.5'],['1,920.50 USD','USD:1920.5'],
  ['USD 20 USDT 3.85','USD:20 USDT:3.85'],
  ['E£ 192.98 US$ 3.58050441','EGP:192.98 USD:3.58050441'],
  ['Rp 67,567.57','IDR:67567.57'],['RP 345',''],
  ['15.20 瑞典克朗 / 10 埃及镑','SEK:15.2 EGP:10'],
  ['192.98 EGP ≈ $3.59','EGP:192.98 USD:3.59'],
  ['192.98 EGP · $3.59','EGP:192.98 USD:3.59'],
  ['Pro 100 86365.00 CLP · $84.94','CLP:86365 USD:84.94'],
  ['85.17 USD','USD:85.17'],['余额 0.00 USDT','USDT:0'],
  ['40U以下小额手续费0.6','USDT:40'],['¥50 ￥60 50人民币 20 CNY',''],
  ['Plus 5x Pro 100 2026/12/24 0.15% 100 points',''],
  ['≈ MXN 1,700.00 服务费 $0.15','MXN:1700 USD:0.15'],
  ['0.15 USDT','USDT:0.15'],['HK$59.00','HKD:59'],['₱50','PHP:50'],
  ['1.250,45 €','EUR:1250.45'],['-12.50 美元','USD:-12.5'],['US$19.99/月','USD:19.99'],
  ['USD 12.50% 40GB try 100 abc100USD 10USDxyz',''],
  ['U盘 128GB 空间 4u 4U盘',''],['$5.00 时低于 $0.30','USD:5 USD:0.3'],
  ['低于 0.30 USDT 或 5.00 USDC','USDT:0.3 USDC:5'],
  ['£1,250.55','GBP:1250.55'],['10万日元 1万 USD',''],
  ['€1.50 $5.00','EUR:1.5 USD:5'],
  ['¥100 USD 20','USD:20'],['$20 CAD','CAD:20'],['0.15 USDT 余额','USDT:0.15']
];
for(const [text,expected] of fixtures)assert.equal(scan(text).map(t=>t.code+':'+t.amount).join(' '),expected,text);
for(const [text] of fixtures) for(const hit of scan(text))assert.equal(text.slice(hit.start,hit.end),hit.raw);
assert.equal(scan('Pro 100 920 USDT')[0].raw,'920 USDT');
const s='86365.00 CLP · $84.94';
for(const [local,raw,expected] of [
  ['CLP','$ 86,365 / US$ 84.36815996','CLP:86365 USD:84.36815996'],
  ['MXN','$ 1,700.00 / $20 USD / CA$5','MXN:1700 USD:20 CAD:5'],
  ['SEK','kr 896 / 20 kr','SEK:896 SEK:20'],['NOK','kr 20','NOK:20'],
  ['JPY','¥ 15,273','JPY:15273'],['MDL','lei 500',''],
  ['ZAR','R 1,599.13','ZAR:1599.13'],['HUF','Ft 31,881.89','HUF:31881.89'],
  ['TZS','TSh 258,389.83','TZS:258389.83'],['MYR','RM 388.89','MYR:388.89'],
  ['PEN','S/. 334.75','PEN:334.75'],['SAR','ر.س 373.91','SAR:373.91'],
  ['AED','د.إ 366.67','AED:366.67'],['PKR','₨ 27,999.00','PKR:27999'],
  ['ILS','₪ 310.00','ILS:310'],['QAR','﷼ 365.00','QAR:365'],
  [undefined,'R 10 / 12 ft / ₨ 30 / TSH 2.5 / ¥ 100 / kr 20 / RM 40',''],
  ['PEN','S/x 123',''],['AED','دXإ 24',''],
  ['CLP','20 USD $10 USD','USD:20 USD:10'],
  ['CLP','20 USD $10 USD.','USD:20 USD:10'],
  ['MXN','20 USD $10 CAD','USD:20 CAD:10'],
  ['CLP','20 USD $10 USD 40','USD:20 CLP:10 USD:40'],
  ['SEK','kr 30 USD','USD:30'],['JPY','¥120 USD','USD:120'],
  ['ZAR','R 30 USD','USD:30'],['RON','lei 200 USD','USD:200'],
  ['PLN','zł 10 USD 20','PLN:10 USD:20'],
  ['EUR','$20 / € 10 / kr 50','CAD:20 EUR:10']
])assert.equal(scan(raw,'CAD','CNY',local).map(t=>t.code+':'+t.amount).join(' '),expected,raw);
assert.deepEqual(scan('$ 86,365 / US$ 84','USD','CLP','CLP').map(t=>t.raw),['US$ 84']);
// Neither the user's $ default nor a row hint can override a written code.
for(const local of CnyCore.dollarCodes)for(const code of ['USDT','USDC',...CnyCore.dollarCodes]){
  const prices=scan('20 USD $10 '+code,'CAD','CNY',local);
  assert.deepEqual(prices.map(h=>[h.code,h.raw]),[['USD','20 USD'],[code,'$10 '+code]]);
}
assert.deepEqual(scan('USD $100.00 / CLP CL$86,365 / $20','CAD').map(x=>[x.code,x.raw]),
  [['USD','USD $100.00'],['CLP','CLP CL$86,365'],['CAD','$20']]);
assert.deepEqual(scan(s).map(t=>s.slice(t.start,t.end)),['86365.00 CLP','$84.94']);
assert.equal(yuan(0),'¥0.00');
assert.equal(yuan(0.0038),'< ¥0.01');
const {convert}=CnyCore;
const {normalizeAmount,manualRate}=CnyCore;
for(const [v,expected] of [['1.000000000000000000','1'],['-0.00','0'],['− 12,50','-12.5'],
  ['1,234.56','1234.56'],['1.234,56','1234.56'],['1 234,56','1234.56'],['+001.2','1.2'],
  ['.99','0.99'],['1.000000000000000001','1.000000000000000001'],['1,234','1234']]){
  assert.equal(normalizeAmount(v),expected,v);
  assert.equal(normalizeAmount(expected),expected,v);
}
for(const v of ['','1 92','1,23,456','0.0000000000000000001','1e3','3.4.5','--1','+-1','10％'])assert.equal(normalizeAmount(v),null,v);
for(const v of [0,-1,10000,1e-9,'1.123456789',Infinity])assert.equal(manualRate(v,'CNY'),null);
assert.equal(manualRate('0.00000001','CNY'),1e-8);
assert.equal(manualRate('10000','JPY'),10000);
assert.equal(manualRate('10000000000','JPY'),null);
assert.equal(quote('USD',{USD:{rate:7,time:Date.now()+86400000}},{}),null);
const {pairQuote,exchange,targetFor}=CnyCore;
const snapshot={USD:{rate:7,time:Date.now()},JPY:{rate:.05,time:Date.now()},EUR:{rate:8,time:Date.now()}};
assert.equal(targetFor({target:'???'}),'CNY');
assert.deepEqual(scan('CNY ¥100 和 15 USD 和 25 人民币 和 ¥50','USD','USD').map(p=>[p.code,p.amount]),[['CNY',100],['CNY',25]]);
assert.deepEqual(scan('RMB ￥80 / 人民币 ¥100 / 日元 ￥500 / ¥60','USD','EUR').map(p=>[p.code,p.raw]),
  [['CNY','RMB ￥80'],['CNY','人民币 ¥100'],['JPY','日元 ￥500']]);
assert.equal(exchange('200',pairQuote('JPY','EUR',snapshot,{})).text,'€1.25');
assert.equal(exchange('100',pairQuote('USD','JPY',snapshot,{})).text,'JP¥14,000');
assert.equal(exchange('700',pairQuote('CNY','USD',snapshot,{})).copy,'100.00');
assert.equal(exchange('700',pairQuote('CNY','USD',snapshot,{})).text,'US$100.00');
assert.deepEqual(convert('-0.0000001',1,'USDT'),{text:'> -USDT 0.000001',copy:''});
assert.equal(convert('1.2345675',1,'USDC').copy,'1.234568');
assert.equal(pairQuote('JPY','JPY',snapshot,{}),null);
for(const code of ['USD','EUR']){
  const expired={...snapshot,[code]:{rate:1,time:Date.now()-86401000}};
  assert.equal(pairQuote('USD','EUR',expired,{}),null);
  assert.equal(pairQuote('EUR','USD',expired,{}),null);
  assert.equal(exchange('8',pairQuote('EUR','USD',expired,{pairs:{'USD/EUR':.8}})).copy,'10.00');
}
assert.equal(exchange('0.025',pairQuote('CNY','JPY',snapshot,{})).copy,'');
assert.equal(exchange('999999999999.999999999999999999',pairQuote('CNY','JPY',snapshot,{})).copy,'20000000000000');
assert.equal(exchange('1.005',pairQuote('USD','EUR',{...snapshot,USD:{rate:8,time:Date.now()}},{})).copy,'1.01');
assert.equal(exchange('0.001',pairQuote('EUR','JPY',snapshot,{})).text,'< JP¥1');
assert.equal(exchange('10',pairQuote('USD','EUR',snapshot,{manual:{USD:7.2}})).copy,'9.00');
assert.equal(pairQuote('EUR','USD',snapshot,{pairs:{'USD/EUR':.8}}).rate,1.25);
assert.equal(pairQuote('USD','HKD',snapshot,{}),null);
assert.equal(pairQuote('USD','EUR',{...snapshot,EUR:{rate:8,time:0}},{}),null);
assert.ok(pairQuote('USD','JPY',{...snapshot,JPY:{...snapshot.JPY,failed:true}},{}).stale);
assert.equal(convert('12.24',6.6785).text,'¥81.74');
assert.equal(convert('1.005',1).copy,'1.01');
assert.equal(convert('-1.005',1).copy,'-1.01');
assert.equal(convert('999999999999.994999999999999999',1).copy,'999999999999.99');
assert.equal(convert('1',1e-8).copy,'');
assert.equal(convert('1000000000000',1),null);
assert.equal(convert('0.0000000000000000001',1),null);
assert.equal(scan('0.000000000000000001 USDT')[0].decimal,'0.000000000000000001');
assert.deepEqual(scan('0.0000000000000000001 USDT'),[]);
assert.equal(convert('0.000000000000000001',7).text,'< ¥0.01');
assert.equal(quote('USD',{USD:{time:Date.now(),rate:7,failed:true}}).stale,true);
assert.equal(quote('USD',{USD:{time:Date.now(),rate:0}}),null);
assert.equal(scan('$45','CAD')[0].code,'CAD');
const config={manual:{USD:7,USDT:7.2}};
const a=[{amount:85.46,code:'USD'},{amount:.15,code:'USDT'}];
assert.equal(yuan(total(a,2,{},config)),'¥611.26');
assert.equal(total(a,2,{},{}),null);
assert.equal(total(a,-5,{},config),null);
assert.equal(quote('USD',{USD:{rate:7,time:Date.now()-86400001}}),null);
assert.equal(quote('USD',{USD:{rate:7,time:Date.now()-610000}}).stale,true);
console.log(fixtures.length+' parsing cases + quote, total and cache checks passed');
