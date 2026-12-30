importScripts('core.js');
const {codes,usable}=CnyCore;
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
  if(!force&&attempt<=Date.now()&&Date.now()-attempt<60000) return book;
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
  const now=Date.now();
  for(const code of codes){
    const old=book[code],next=fresh[code];
    // A dated fallback cannot roll spot prices back. Daily fiat prices have
    // their own cadence and only take over after the spot grace period.
    const replace=usable(next,now)&&!(next.daily&&['USDT','USDC'].includes(code))&&
      (!usable(old,now)||(!!old.daily===!!next.daily?next.time>=old.time:
        !next.daily||now-old.time>600000));
    if(replace)book[code]=next;
    else if(old&&typeof old==='object')old.failed=true;
  }
  await chrome.storage.local.set({book,attempt:now,failed:!usable(fresh.USD,now)||!usable(fresh.USDT,now)});
  return book;
}
let pending,icon;
const workerVersion=CnyCore.release;
// All extension contexts share one read/merge/write queue. A page may only
// move the dock. Rate edits affect one direction and clear the reciprocal.
let settingsQueue=Promise.resolve();
async function patchSettings(change,popup){
  const {settings={}}=await chrome.storage.local.get('settings');
  const next={...settings};
  for(const [key,value] of Object.entries(change)){
    if(key==='side'&&['left','right'].includes(value))next.side=value;
    else if(key==='dockRatio'&&Number.isFinite(value)&&value>=0&&value<=1)next.dockRatio=value;
    else if(popup&&key==='hover'&&typeof value==='boolean')next.hover=value;
    else if(popup&&key==='target'&&codes.includes(value))next.target=value;
    else if(popup&&key==='dollar'&&CnyCore.dollarCodes.includes(value))next.dollar=value;
    else if(popup&&key==='price'){
      const {from,to,rate}=value;
      if(!codes.includes(from)||!codes.includes(to)||from===to||from==='CNY')throw Error('Invalid pair');
      const field=to==='CNY'?'manual':'pairs',id=to==='CNY'?from:from+'/'+to;
      const prices={...next[field]};
      if(field==='pairs')delete prices[to+'/'+from];
      if(rate===null)delete prices[id];
      else{
        const valid=CnyCore.manualRate(rate,to);
        if(valid===null)throw Error('Invalid rate');
        prices[id]=valid;
      }
      next[field]=prices;
    }else throw Error('Invalid preference');
  }
  await chrome.storage.local.set({settings:next});
  const saved=(await chrome.storage.local.get('settings')).settings;
  const equal=(a,b)=>a===b||!!a&&!!b&&typeof a==='object'&&typeof b==='object'&&
    Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>equal(a[k],b[k]));
  if(!equal(saved,next))throw Error('Write conflict');
  return saved;
}
chrome.runtime.onMessage.addListener((msg,sender,send)=>{
  if(sender.id!==chrome.runtime.id)return;
  if(msg?.type==='version'){send(workerVersion);return}
  if(msg?.type!=='settings')return;
  const popup=sender.url===chrome.runtime.getURL('popup.html');
  const task=settingsQueue.then(()=>patchSettings(msg.change,popup));
  settingsQueue=task.catch(()=>{});
  task.then(saved=>send(popup?saved:true),()=>send(false));
  return true;
});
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
// A browser update can drop dynamic registrations while retaining host grants.
// Save explicit choices independently. A grant alone is never an opt-in.
function siteId(pattern){
  if(typeof pattern!=='string'||!/^https?:\/\/[^/*]+\/\*$/.test(pattern))return;
  try{
    const u=new URL(pattern);
    if(pattern===u.protocol+'//'+u.hostname+'/*')return 'page-'+u.protocol.slice(0,-1)+'-'+u.hostname;
  }catch{}
}
async function reconcileSites(change,removed=[]){
  const [{autoSites,reloadSites},{origins=[]},scripts]=await Promise.all([
    chrome.storage.local.get(['autoSites','reloadSites']),chrome.permissions.getAll(),
    chrome.scripting.getRegisteredContentScripts()
  ]);
  const granted=p=>siteId(p)&&origins.includes(p)&&!removed.includes(p);
  const registered=new Set();
  for(const row of scripts){
    const p=row.matches?.[0];
    if(row.matches?.length!==1||row.id!==siteId(p))continue;
    if(!granted(p)||change?.pattern===p&&!change.on){
      await chrome.scripting.unregisterContentScripts({ids:[row.id]});
    }else registered.add(p);
  }
  const wanted=new Set(Array.isArray(autoSites)?autoSites.filter(granted):[]);
  for(const p of registered)wanted.add(p); // migrate pre-1.4.3 registrations
  if(reloadSites){
    const {version,sites,time}=reloadSites,age=Date.now()-time;
    if(version===chrome.runtime.getManifest().version&&Array.isArray(sites)&&
       Number.isFinite(time)&&age>=0&&age<=300000){
      for(const p of sites)if(granted(p))wanted.add(p);
    }
  }
  if(change){
    if(change.on){
      if(!granted(change.pattern))throw Error('Missing exact site grant');
      wanted.add(change.pattern);
    }else wanted.delete(change.pattern);
  }
  let registrationFailed=false;
  for(const p of wanted){
    if(registered.has(p))continue;
    try{
      await chrome.scripting.registerContentScripts([{id:siteId(p),matches:[p],js:['core.js','page.js'],runAt:'document_idle',persistAcrossSessions:true}]);
    }catch(error){
      if(change?.pattern===p)registrationFailed=true;
      // Keep the prior choice for retry without interrupting other sites.
      console.warn('Could not restore an automatic site');
    }
  }
  if(JSON.stringify(autoSites)!==JSON.stringify([...wanted]))await chrome.storage.local.set({autoSites:[...wanted]});
  if(reloadSites)await chrome.storage.local.remove('reloadSites');
  if(registrationFailed)throw Error('Site registration failed');
  if(change){
    const rows=await chrome.scripting.getRegisteredContentScripts();
    const actual=rows.some(row=>row.id===siteId(change.pattern)&&row.matches?.length===1&&row.matches[0]===change.pattern);
    if(actual!==change.on)throw Error('Site registration not applied');
  }
  if(change&&!change.on&&!chrome.runtime.getManifest().host_permissions.includes(change.pattern)){
    const permission={origins:[change.pattern]};
    await chrome.permissions.remove(permission);
    if(await chrome.permissions.contains(permission))throw Error('Site still granted');
  }
}
// Serialize popup edits, startup and permission revocations across async API calls.
let siteQueue=Promise.resolve();
function syncAutoSites(change,removed){
  const task=siteQueue.then(()=>reconcileSites(change,removed));
  siteQueue=task.catch(()=>console.warn('Could not synchronize automatic sites'));
  return task;
}
chrome.runtime.onInstalled.addListener(()=>syncAutoSites());
chrome.runtime.onStartup.addListener(()=>syncAutoSites());
chrome.permissions.onRemoved.addListener(({origins})=>syncAutoSites(null,origins));
chrome.runtime.onMessage.addListener((msg,sender,send)=>{
  if(msg?.type!=='autoSites'||sender.url!==chrome.runtime.getURL('popup.html'))return;
  const change=msg.change;
  if(change&&(!siteId(change.pattern)||typeof change.on!=='boolean'))return;
  syncAutoSites(change).then(()=>send(true),()=>send(false));
  return true;
});
