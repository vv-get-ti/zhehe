const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const hour=3600000;
let now=Date.now(),online=false,limit=false,requests=0,coinAge=0;
const db={},urls=[];
const event={addListener(){}};
const scope=vm.createContext({
  Date:class extends Date{static now(){return now}},
  AbortSignal,importScripts(){},
  chrome:{storage:{local:{
    async get(keys){return structuredClone(Object.fromEntries([].concat(keys).map(k=>[k,db[k]])))},
    async set(data){Object.assign(db,structuredClone(data))}
  }},runtime:{onMessage:event,onInstalled:event,onStartup:event},permissions:{onRemoved:event},commands:{onCommand:event}},
  async fetch(url,opts){
    urls.push(url);
    assert.equal(opts.credentials,'omit');assert.equal(opts.referrerPolicy,'no-referrer');
    if(url.includes('coinbase')){
      if(!online)throw Error('offline');
      return {ok:true,json:async()=>({data:{currency:'USD',rates:{CNY:'7.25',USDT:'1',USDC:'1'}}})};
    }
    if(url.includes('open.er-api')){
      requests++;
      if(limit)return {ok:false,status:429};
      return {ok:true,json:async()=>({result:'success',base_code:'USD',time_last_update_unix:Math.floor(now/1000),
        rates:{USD:1,CNY:7,EUR:0.9,USDT:1}})};
    }
    if(url.includes('coingecko'))return {ok:true,json:async()=>({tether:{cny:7.1,last_updated_at:Math.floor((now-coinAge)/1000)}})};
    throw Error('unexpected URL');
  }
});
for(const file of ['core.js','worker.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../extension',file),'utf8'),scope);
(async()=>{
  const update=force=>scope.update(force);
  const initial=await update(false);
  assert.equal(initial.USD.rate,7);
  assert.equal(initial.USDT.source,'CoinGecko');
  assert.equal(initial.USDT.rate,7.1);
  assert.equal(initial.USD.daily,true);
  const calls=urls.length;
  await update(false);assert.equal(urls.length,calls);
  now+=61000;
  assert.equal((await update(false)).USD.time,initial.USD.time);
  await update(true);
  assert.equal(requests,1,'daily endpoint should not be polled at minute intervals');
  online=true;
  assert.equal((await update(true)).USD.rate,7.25);
  online=false;
  now+=11000;
  const recent=await update(true);
  assert.equal(recent.USD.rate,7.25);
  assert(scope.CnyCore.quote('USD',recent,{}).stale);
  now+=11*60000;
  assert.equal((await update(false)).USD.rate,7);
  now+=24*hour;limit=true;
  await update(false);assert.equal(requests,2);
  now+=61000;
  const cached=await update(true);assert.equal(requests,2);
  assert.equal(cached.USD.rate,7);
  now+=hour;limit=false;
  const fresh=await update(false);assert.equal(requests,3);
  assert(fresh.USD.time>initial.USD.time);
  now+=73*hour;limit=true;
  const expired=await update(false);
  assert.equal(scope.CnyCore.quote('USD',expired,{}),null);
  assert.equal(scope.CnyCore.quote('USD',expired,{manual:{USD:7.5}}).rate,7.5);
  db.book.USDT={rate:6.66,source:'Coinbase',time:now-120000};
  for(coinAge of [25*hour,3*hour,-hour]){
    const kept=await update(true);
    assert.equal(kept.USDT.rate,6.66,'reject expired, older or future backup');
    assert.equal(scope.CnyCore.quote('USDT',kept,{}).stale,true);
  }
  coinAge=0;
  assert.equal((await update(true)).USDT.rate,7.1);
  assert.equal(scope.CnyCore.quote('USDT',db.book,{}).stale,false);
  db.book.USDT.time=now+24*hour;
  assert.equal((await update(true)).USDT.time,Math.floor(now/1000)*1000);
  assert.equal(scope.CnyCore.pairQuote('USDT','USD',db.book,{}),null);
  console.log('PASS daily cache, throttling, stablecoin separation, recovery and expiry');
})().catch(e=>{console.error(e);process.exitCode=1});
