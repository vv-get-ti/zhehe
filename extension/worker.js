importScripts('core.js');
const {codes}=CnyCore;
const api='https://api.coinbase.com/v2/exchange-rates?currency=USD';
const daily='https://open.er-api.com/v6/latest/USD';
const coins='https://api.coingecko.com/api/v3/simple/price?ids=tether,usd-coin&vs_currencies=cny&include_last_updated_at=true';
async function json(url) {
  const res=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(6000)});
  if(!res.ok) throw Error('HTTP '+res.status);
  return res.json();
}
function cross(rates,source,time,isDaily=false) {
  const r={};
  if(!(rates?.CNY>0) || !(time>0) || time>Date.now()+300000) throw Error('Invalid rate data');
  for(const code of codes) {
    if(isDaily&&(code==='USDT'||code==='USDC'))continue;
    const rate=+rates.CNY/(code==='USD'?1:+rates[code]);
    if(Number.isFinite(rate)&&rate>0) r[code]={rate,time,source,daily:isDaily};
  }
  return r;
}
// A user refresh can retry spot prices but must not bypass the daily feed's
// independent cooldown. Persist it across service worker restarts.
async function dailyRates(){
  const {dailyCache={}}=await chrome.storage.local.get('dailyCache');
  const now=Date.now(),hour=3600000;
  if(dailyCache.next>now&&dailyCache.next<=now+24*hour)return dailyCache.rates||{};
  try{
    const data=await json(daily);
    if(data.result!=='success'||data.base_code!=='USD')throw Error('Invalid base');
    const time=data.time_last_update_unix*1000;
    const rates=cross(data.rates,'ExchangeRate-API 日价',time,true);
    if(!rates.USD||now-time>72*hour)throw Error('Invalid daily quote');
    const next=Math.max(now+hour,Math.min(now+24*hour,time+24*hour));
    await chrome.storage.local.set({dailyCache:{next,rates}});
    return rates;
  }catch{
    await chrome.storage.local.set({dailyCache:{next:now+hour}});
    return {};
  }
}
async function update(force){
  const {book={},attempt=0}=await chrome.storage.local.get(['book','attempt']);
  if(!force&&Date.now()-attempt<60000) return book;
  let fresh={};
  try{
    const {data}=await json(api);
    if(data.currency==='USD') fresh=cross(data.rates,'Coinbase',Date.now());
  }catch{}
  const tasks=[];
  if(!fresh.USD) tasks.push(dailyRates().then(rates=>Object.assign(fresh,rates)));
  if(!fresh.USDT||!fresh.USDC) tasks.push(json(coins).then(data=>{
    for(const [code,id] of [['USDT','tether'],['USDC','usd-coin']]){
      const v=data[id],time=v?.last_updated_at*1000;
      if(!fresh[code]&&Number.isFinite(v?.cny)&&v.cny>0&&time>0&&time<=Date.now()+300000) fresh[code]={rate:v.cny,source:'CoinGecko',time};
    }
  }));
  await Promise.allSettled(tasks);
  for(const [code,q] of Object.entries(book)){
    q.failed=!fresh[code]||(!q.daily&&fresh[code].daily===true);
  }
  for (const [code,q] of Object.entries(fresh)) {
    if(!book[code]||!q.daily||book[code].daily||Date.now()-book[code].time>600000) book[code]=q;
  }
  await chrome.storage.local.set({book,attempt:Date.now(),failed:!fresh.USD||!fresh.USDT});
  return book;
}
let pending,icon;
chrome.runtime.onMessage.addListener((msg,sender,send)=>{
  // Keep the dock artwork private to the extension, without web-accessible resources.
  if(msg?.type==='icon'&&sender.id===chrome.runtime.id){
    icon??=fetch(chrome.runtime.getURL('64.png')).then(r=>r.arrayBuffer())
      .then(bytes=>'data:image/png;base64,'+btoa(String.fromCharCode(...new Uint8Array(bytes))));
    icon.then(send,()=>{icon=null;send(null)});
    return true;
  }
  if(msg?.type!=='rates'||sender.id!==chrome.runtime.id) return;
  pending??=update(!!msg.force).finally(()=>pending=null);
  pending.then(send,()=>send({}));
  return true;
});
chrome.commands.onCommand.addListener(async (name,tab)=>{
  if(name!=='convert'||!tab?.id)return;
  try{
    const state=await chrome.tabs.sendMessage(tab.id,{type:'toggle'}).catch(()=>null);
    if(!state) await chrome.scripting.executeScript({target:{tabId:tab.id},files:['core.js','page.js']});
  }catch{}
});
chrome.permissions.onRemoved.addListener(async ()=>{
  for (const s of await chrome.scripting.getRegisteredContentScripts()){
    if(!await chrome.permissions.contains({origins:s.matches})) await chrome.scripting.unregisterContentScripts({ids:[s.id]});
  }
});
// Local reloads may discard dynamic registrations. Only restore the explicit,
// one-time selection from the popup, never infer opt-in from permissions.
async function restoreSites(){
  const {reloadSites}=await chrome.storage.local.get('reloadSites');
  if(!reloadSites)return;
  await chrome.storage.local.remove('reloadSites');
  const {version,sites,time}=reloadSites;
  if(version!==chrome.runtime.getManifest().version||!Array.isArray(sites)||
     !Number.isFinite(time)||time>Date.now()||Date.now()-time>300000)return;
  const {origins=[]}=await chrome.permissions.getAll();
  const registered=new Set((await chrome.scripting.getRegisteredContentScripts()).map(r=>r.id));
  for(const pattern of new Set(sites)){
    if(!origins.includes(pattern)||!/^https?:\/\/[^/*]+\/\*$/.test(pattern))continue;
    const u=new URL(pattern);
    if(pattern!==u.protocol+'//'+u.hostname+'/*')continue;
    const id='page-'+u.protocol.slice(0,-1)+'-'+u.hostname;
    if(registered.has(id))continue;
    await chrome.scripting.registerContentScripts([{id,matches:[pattern],js:['core.js','page.js'],runAt:'document_idle'}]);
  }
}
chrome.runtime.onInstalled.addListener(restoreSites);
