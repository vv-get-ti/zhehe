const $=id=>document.getElementById(id);
const {codes,quote,pairQuote,exchange,targetFor,currencyName,unitRate,normalizeAmount,manualRate,rateLimit}=CnyCore;
const scripts=['core.js','page.js'];
const manualButtons=document.querySelectorAll('[data-code]');
let settings={},book={},tab,site,items=[],hitCount=0,enabled=false,loaded=false,busy=false;
let view='main',editorCode,editorTarget,editorFrom,toastTimer,copyTimer,fetching=false,lastList='';
const checked=(id,on)=>$(id).setAttribute('aria-checked',String(on));
for(const code of CnyCore.dollarCodes){
  $('dollar').add(new Option(currencyName(code)+' '+code,code));
}
for(const svg of document.querySelectorAll('svg')){
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
}
function feedback(text){
  clearTimeout(toastTimer);
  $('feedback').textContent=text;$('feedback').hidden=false;
  toastTimer=setTimeout(()=>$('feedback').hidden=true,2100);
}
function resetCopyVisual(){
  clearTimeout(copyTimer);
  $('copy').classList.remove('copied');
  $('copy').title=$('copy').getAttribute('aria-label');
}
function updatePageStatus(){
  const badge=$('pageStatus');
  if(!badge)return;
  if(enabled){
    badge.textContent=settings.hover?(hitCount?`悬停 · ${hitCount} 处`:'悬停模式'):(hitCount?`${hitCount} 处`:'已开启');
    badge.className='status-tag on';
    badge.hidden=false;
  }else if(loaded){
    badge.textContent='已暂停';
    badge.className='status-tag';
    badge.hidden=false;
  }else{
    badge.hidden=true;
  }
}
const sides=['amount','sum'];
const coinButtons={amount:'currency',sum:'toCurrency',target:'target'};
const selected={amount:'USD',sum:'CNY'};
const other=side=>side==='amount'?'sum':'amount';
let inputSide='amount',pickSlot,highlight=0;
const selectedCode=slot=>slot==='target'?targetFor(settings):selected[slot];
const pair=(from,to)=>pairQuote(from,to,book,settings);
function fitNumbers(){
  for(const id of sides){
    const input=$(id),row=input.parentElement;
    row.classList.remove('wide');
    input.style.fontSize='';
    for(let size=20;input.scrollWidth>input.clientWidth+1&&size>=11;size--)input.style.fontSize=size+'px';
    if(input.scrollWidth>input.clientWidth+1)row.classList.add('wide');
  }
}
const groupAmount=value=>value.replace(/^\-?\d+/,n=>n.replace(/\B(?=(\d{3})+(?!\d))/g,','));
function calculate(){
  const dest=other(inputSide),from=selected[inputSide],to=selected[dest];
  const q=pair(from,to),display=inputSide==='amount'?q:pair(to,from);
  const raw=$(inputSide).value.trim();
  const amount=normalizeAmount(raw);
  const result=exchange(amount,q),invalid=raw&&amount===null;
  const value=result?(result.copy?groupAmount(result.copy):result.text):invalid?'请输入有效金额':raw?'—':'';
  if($(dest).value!==value)$(dest).value=value;
  for(const [slot,codeId,nameId,label] of [
    ['amount','code','fromName','上方'],['sum','toCode','toName','下方'],['target','targetCode','targetName','网页目标']
  ]){
    const code=selectedCode(slot),name=currencyName(code);
    $(codeId).textContent=code;$(nameId).textContent=name;
    $(coinButtons[slot]).setAttribute('aria-label',label+'币种 '+code+' '+name);
    if(slot!=='target'){
      $(slot).setAttribute('aria-label',code+' 金额');
      $(slot).parentElement.classList.toggle('active-side',slot===inputSide);
      $(slot).classList.toggle('message',slot===dest&&!result?.copy);
    }
  }
  $('spoken').textContent=value+' '+to;
  const copy=result?.copy;
  if($('copy').parentElement!==$(dest).parentElement)$(dest).after($('copy'));
  $('copy').setAttribute('aria-label','复制 '+to+' 换算结果');
  $('copy').hidden=!copy;
  resetCopyVisual();
  $('copy').onclick=async()=>{
    if(!copy)return;
    try{
      await navigator.clipboard.writeText(copy);
      $('copy').classList.add('copied');$('copy').title='已复制';
      copyTimer=setTimeout(resetCopyVisual,1600);
      feedback('已复制 '+to+' 金额');
    }catch{feedback('未能复制，请手动选中金额')}
  };
  $('rate').textContent=display?unitRate(selected.amount,display):'暂无汇率';
  const missing=quote(from,book,settings)?to:from;
  const source=$('source');
  source.textContent=q?(q.custom?(q.time?'含自定义 · ':'自定义'):'')+(q.time?q.label:''):
    fetching?'正在更新汇率':missing+(book[missing]?' 汇率已过期':' 暂无汇率');
  source.title=q?.label||source.textContent;
  source.className=q?.stale?'old':q?.custom?'manual':'';
  $('dailyCredit').hidden=!q?.daily;
  $('refresh').hidden=!q?.time||q.stale;
  $('refresh').classList.toggle('spinning',fetching);
  document.body.classList.toggle('loading',fetching);
  $('warning').hidden=!!(q&&!q.stale)||(!q&&fetching);
  $('warningText').textContent=!q?'暂时无法换算':q.failed?'更新失败，暂用上次汇率。':'正在使用上次的汇率。';
  $('retry').textContent=fetching?'更新中':'重试';
  $('retry').disabled=$('refresh').disabled=fetching;
  if(view==='main')fitNumbers();
  if(!$('prices').hidden)updatePriceLabels();
}
function swap(){
  [selected.amount,selected.sum]=[selected.sum,selected.amount];
  $(other(inputSide)).value=$(inputSide).value;
  inputSide=other(inputSide);
  calculate();
}
$('swap').onclick=swap;
for(const id of sides){
  $(id).oninput=()=>{inputSide=id;calculate()};
  $(id).onfocus=()=>{if(id!==inputSide)$(id).select()};
}
// Keep calculator rows in place while one set of controls expands below them.
let trigger=null;
function collapse(restoreFocus=false){
  if(!trigger)return;
  const previous=trigger;
  trigger=null;
  previous.setAttribute('aria-expanded','false');
  $(previous.getAttribute('aria-controls')).hidden=true;
  if(restoreFocus)previous.focus({preventScroll:true});
}
function expand(button){
  const isOpen=button===trigger;
  collapse();
  if(isOpen)return false;
  trigger=button;
  button.setAttribute('aria-expanded','true');
  $(button.getAttribute('aria-controls')).hidden=false;
  $('feedback').hidden=true;
  return true;
}
document.addEventListener('click',e=>{
  if(trigger&&!trigger.contains(e.target)&&!$('inlineTools').contains(e.target))collapse();
},true);
function updatePriceLabels(){
  const target=targetFor(settings);
  $('priceTarget').textContent='折合 '+target;
  for(const [i,row] of Array.from($('choices').children).entries()){
    const item=items[i],q=pair(item.code,target);
    const value=exchange(String(item.amount),q);
    row.lastChild.textContent=value?(value.copy?'≈ ':'')+value.text+(q.stale?' 旧':q.daily?' 日':'')+(q.custom?' *':''):'—';
    row.title=item.code+' '+item.amount+' · '+(q?.label||'暂无汇率')+' · '+row.lastChild.textContent;
  }
}
function renderPrices(){
  const active=document.activeElement;
  const focused=$('choices').contains(active)?active.value:null;
  $('choices').replaceChildren(...items.map(item=>{
    const row=document.createElement('button'),code=document.createElement('b');
    const amount=document.createElement('span'),converted=document.createElement('span');
    row.type='button';row.value=item.code+'-'+item.amount;
    code.textContent=item.code;
    amount.textContent=groupAmount(String(item.amount));
    row.append(code,amount,converted);
    row.onclick=()=>{
      if(item.code===targetFor(settings))return;
      selected.amount=item.code;selected.sum=targetFor(settings);
      inputSide='amount';$('amount').value=item.amount;
      collapse();calculate();$('amount').select();
    };
    return row;
  }));
  if(!$('prices').hidden){
    if(!items.length)collapse();
    else{
      updatePriceLabels();
      if(focused)(Array.from($('choices').children).find(b=>b.value===focused)||$('choices').firstChild).focus();
    }
  }
}
$('picker').onclick=e=>{
  if(!expand($('picker')))return;
  updatePriceLabels();
  $('choices').scrollTop=0;
  if(!e.detail)$('choices').firstChild?.focus();
};
$('choices').onkeydown=e=>{
  if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return;
  e.preventDefault();
  const list=$('choices');
  (e.key==='Home'?list.firstChild:e.key==='End'?list.lastChild:
    e.key==='ArrowDown'?e.target.nextElementSibling:e.target.previousElementSibling)?.focus();
};

// One local, keyboard-accessible list for all three currency controls.
const aliases={USD:'美国 美金 US$ $',USDT:'U 泰达币',USDC:'USD Coin',CNY:'中国 人民币 RMB ¥ ￥',JPY:'日本 日圆 JP¥ ¥ ￥',
  HKD:'香港 港币 HK$',GBP:'英国 £',EUR:'欧洲 欧盟 €',CLP:'智利 CL$',TZS:'坦桑尼亚 TSh',TWD:'台湾 台币 NT$',
  MXN:'墨西哥 MX$',SGD:'新加坡 S$',PHP:'菲律宾 ₱',EGP:'埃及 E£',KRW:'韩国 ₩',CAD:'加拿大 CA$',AUD:'澳大利亚 澳洲 A$'};
const symbolNames=Object.entries(CnyCore.symbols);
const currencies=codes.map(code=>({
  code,name:currencyName(code),symbol:CnyCore.mark(code).trim(),
  search:[code,currencyName(code),aliases[code],...symbolNames.filter(([,c])=>c===code).map(([s])=>s)].join(' ').toLowerCase()
}));
function button(code,text){
  const el=document.createElement('button');
  el.type='button';el.value=code;el.textContent=text;
  el.setAttribute('aria-pressed',String(code===selectedCode(pickSlot)));
  el.onclick=()=>choose(code);
  return el;
}
function renderCoins(){
  const query=$('search').value.trim().toLowerCase(),current=selectedCode(pickSlot);
  $('pins').hidden=!!query;
  $('pins').replaceChildren(...['CNY','USD','USDT','JPY'].map(c=>button(c,c)));
  const filtered=currencies.filter(c=>c.search.includes(query));
  const score=c=>c.code.toLowerCase()===query||c.name===query?0:
    c.code.toLowerCase().startsWith(query)||c.symbol.toLowerCase()===query?1:2;
  if(query)filtered.sort((a,b)=>score(a)-score(b));
  $('noCoins').hidden=filtered.length>0;
  $('coins').replaceChildren(...filtered.map(({code,name,symbol})=>{
    const row=button(code,'');
    row.id='opt-'+code;row.tabIndex=-1;row.setAttribute('role','option');
    row.removeAttribute('aria-pressed');row.setAttribute('aria-selected',String(code===current));
    const badge=document.createElement('b'),sign=document.createElement('span');
    badge.textContent=code;sign.textContent=code===current?'✓':symbol===code?'':symbol;
    row.append(badge,name,sign);return row;
  }));
  $('coins').scrollTop=0;highlight=-1;
  if(query)focusCoin(0,false);
  else $('search').removeAttribute('aria-activedescendant');
}
function focusCoin(i,scroll=true){
  const rows=$('coins').children;
  rows[highlight]?.classList.remove('highlight');
  highlight=Math.max(0,Math.min(i,rows.length-1));
  const row=rows[highlight];
  if(!row){$('search').removeAttribute('aria-activedescendant');return}
  $('search').setAttribute('aria-activedescendant',row.id);
  row.classList.add('highlight');
  if(scroll)row.scrollIntoView({block:'nearest'});
}
for(const [slot,id] of Object.entries(coinButtons))$(id).onclick=()=>{
  if(!expand($(id)))return;
  pickSlot=slot;
  $('currencies').setAttribute('aria-label',{target:'网页目标币种',amount:'上方币种',sum:'下方币种'}[slot]);
  $('search').value='';renderCoins();$('search').focus({preventScroll:true});
};
async function choose(code){
  const slot=pickSlot;
  collapse(true);
  if(slot==='target'){
    if(code!==targetFor(settings)&&await save({target:code})){
      calculate();
      feedback('网页目标已设为 '+code);
      if(loaded&&!busy){
        const state=await message({type:'state'}).catch(()=>null);
        if(state&&!busy)showItems(state);
      }
    }
  }else if(selected[other(slot)]===code)swap();
  else{selected[slot]=code;calculate()}
}
$('closePick').onclick=()=>collapse(true);
$('search').oninput=renderCoins;
$('search').onkeydown=e=>{
  if(e.isComposing)return;
  if(['ArrowDown','ArrowUp'].includes(e.key)){
    e.preventDefault();focusCoin(highlight+(e.key==='ArrowDown'?1:-1));
  }else if(e.key==='Enter'){
    e.preventDefault();$('coins').children[highlight]?.click();
  }
};
async function rates(force=false){
  if(fetching)return;
  fetching=true;calculate();
  try{
    await chrome.runtime.sendMessage({type:'rates',force});
    book=(await chrome.storage.local.get('book')).book||{};
  }catch{feedback('汇率更新失败')}
  finally{fetching=false;calculate();if(view==='prefs')renderSettings();if(!$('edit').hidden)renderRefInfo(editorCode)}
}
$('retry').onclick=$('refresh').onclick=()=>rates(true);
function pane(next){
  collapse();view=next;
  for(const name of ['main','prefs','edit'])$(name).hidden=name!==next;
  $('title').textContent={main:'折合',prefs:'设置',edit:'改汇率'}[next];
  $('back').hidden=next==='main';
  $('brandIcon').hidden=next!=='main';
  $('hostWrap').hidden=next!=='main'||!site;
  $('settingsBtn').hidden=next!=='main';
  $('picker').hidden=next!=='main'||!items.length;
  $('feedback').hidden=true;
  if(next==='prefs'){renderSettings();$('back').focus()}
  if(next==='main'){calculate();updatePageStatus();$(inputSide).select()}
}
function back(){
  if(trigger)collapse(true);
  else if(view==='edit')pane(editorFrom);
  else if(view==='prefs')pane('main');
  else window.close();
}
$('back').onclick=$('cancel').onclick=back;
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!e.isComposing){e.preventDefault();back()}});
$('settingsBtn').onclick=()=>pane('prefs');
function renderRefInfo(code){
  const ref=pairQuote(code,editorTarget,book,{}),info=$('refInfo');
  info.replaceChildren();
  if(ref){
    const val=document.createElement('strong'),meta=document.createElement('div');
    val.textContent=unitRate(code,ref);meta.textContent=ref.label;
    info.append('参考价 ',val,meta);
  }else info.textContent='当前暂无有效参考价，可手动填写汇率。';
}
function clearEditError(){
  $('customRate').removeAttribute('aria-invalid');
  $('customRate').closest('.edit-field').classList.remove('invalid');
  $('scope').classList.remove('error');
  $('scope').textContent=editorTarget==='CNY'?
    '该买入价用于所有网站和手算的 '+editorCode+' 换算，不加手续费。':
    '仅用于 '+editorCode+' 与 '+editorTarget+' 的双向换算，所有网站和手算生效。';
}
function edit(code,to='CNY'){
  if(code==='CNY')[code,to]=[to,code];
  if(settings.pairs?.[to+'/'+code])[code,to]=[to,code];
  if(view==='main'){
    $('inlineTools').append($('edit'));
    if(!expand($('adjust')))return;
  }else{
    $('prefs').after($('edit'));
    pane('edit');
  }
  editorCode=code;editorTarget=to;editorFrom=view==='main'?'main':'prefs';
  $('rateTitle').textContent=code+' → '+to;
  $('base').textContent='1 '+code+' = '+(to==='CNY'?'¥':to);
  renderRefInfo(code);clearEditError();
  const input=$('customRate'),value=to==='CNY'?settings.manual?.[code]:settings.pairs?.[code+'/'+to];
  input.setAttribute('aria-label',to+' 单价');
  input.value=value?Number(value).toFixed(8).replace(/\.?0+$/,''):'';
  input.placeholder=String(pairQuote(code,to,book,{})?.rate.toPrecision(7)||'输入汇率');
  $('revert').hidden=!value;input.select();
}
$('customRate').oninput=clearEditError;
$('adjust').onclick=()=>edit(selected.amount,selected.sum);
for(const row of manualButtons)row.onclick=()=>edit(row.dataset.code);
async function save(change){
  try{
    const next=await chrome.runtime.sendMessage({type:'settings',change});
    if(!next)throw Error('Settings not saved');
    updateSettings(next);
    return true;
  }catch{feedback('设置未保存，请重试');renderSettings();return false}
}
async function applyPrice(value){
  const from=editorCode,to=editorTarget;
  const ok=await save({price:{from,to,rate:value}});
  if(ok){
    if(view==='edit'||trigger===$('adjust'))back();
    calculate();
    feedback(value!==null?'已保存汇率':pair(from,to)?'已恢复参考汇率':'已清除，暂无参考汇率');
  }
}
$('edit').onsubmit=e=>{
  e.preventDefault();
  const raw=$('customRate').value.trim();
  const limit=rateLimit(editorTarget),rate=manualRate(raw,editorTarget);
  if(rate===null){
    $('customRate').setAttribute('aria-invalid','true');
    $('customRate').closest('.edit-field').classList.add('invalid');
    $('scope').classList.add('error');
    $('scope').textContent='汇率须大于 0、小于 '+limit+'，最多 8 位小数。';
    $('customRate').focus();return;
  }
  applyPrice(rate);
};
$('revert').onclick=()=>applyPrice(null);
$('hover').onchange=()=>save({hover:$('hover').value==='hover'});
$('dollar').onchange=()=>save({dollar:$('dollar').value});
$('side').onchange=()=>save({side:$('side').value});
function renderSettings(){
  $('hover').value=settings.hover?'hover':'auto';
  $('dollar').value=settings.dollar||'USD';
  $('side').value=settings.side||'right';
  for(const row of manualButtons){
    const code=row.dataset.code;
    const price=settings.manual?.[code];
    const stateEl=row.querySelector('.rate-state');
    const ref=quote(code,book,{});
    stateEl.textContent=price?'¥'+price:ref?'参考 ¥'+Number(ref.rate.toPrecision(5)):'参考价';
    stateEl.classList.toggle('is-manual',!!price);
  }
  const extra=[];
  for(const key of [...Object.keys(settings.manual||{}),...Object.keys(settings.pairs||{})]){
    if(['USD','USDT'].includes(key))continue;
    const [from,to='CNY']=key.split('/');
    if(!codes.includes(from)||!codes.includes(to)||from===to)continue;
    const row=document.createElement('button');
    row.type='button';row.className='pref-row rate-row';
    row.textContent=from+' → '+to+' · '+(settings.manual?.[key]??settings.pairs?.[key]);
    row.onclick=()=>edit(from,to);extra.push(row);
  }
  $('customList').replaceChildren(...extra);
  syncSites();
}

// Display only registrations the browser actually has, even after a failed repair.
let syncGeneration=0;
async function syncSites(){
  const generation=++syncGeneration;
  const [registered,{origins=[]},{autoSites=[]}]=await Promise.all([
    chrome.scripting.getRegisteredContentScripts(),chrome.permissions.getAll(),chrome.storage.local.get('autoSites')
  ]);
  if(generation!==syncGeneration)return;
  const rows=registered.filter(r=>r.id.startsWith('page-')&&r.matches?.length===1&&origins.includes(r.matches[0]));
  const pending=Array.isArray(autoSites)?autoSites.filter(p=>origins.includes(p)&&!rows.some(r=>r.matches[0]===p)):[];
  const auto=rows.some(r=>r.id===site?.id);
  checked('auto',auto);
  // A local reload can clear a registration without revoking the site grant.
  if(site){
    siteGranted=origins.includes(site.matches[0]);
    $('auto').title=auto?'下次访问本站时自动换算':pending.includes(site.matches[0])?'自动脚本未生效，点击重试':siteGranted?
      '本站已授权，开启后下次访问自动换算':'开启时需授权本站，下次访问自动换算';
  }
  const list=$('sites');list.replaceChildren();
  if(!rows.length){
    const empty=document.createElement('div');
    empty.className='sites-empty';
    empty.textContent='还没有设置';
    list.append(empty);
  }
  function siteLine(row,on){
    const line=document.createElement('div'),origin=document.createElement('span'),action=document.createElement('button');
    line.className='site-item';
    const hostText=row.matches[0].replace(/\/\*$/,'');
    origin.className='site-origin';
    origin.textContent=hostText;
    origin.title=hostText;
    action.type='button';
    action.textContent=on?'开启':'移除';
    action.setAttribute('aria-label',action.textContent+' '+hostText);
    action.onclick=()=>{action.disabled=true;setAuto(row,on)};
    line.append(origin,action);return line;
  }
  for(const row of rows)list.append(siteLine(row,false));
  $('pendingSites').replaceChildren(...pending.map(p=>{
    const row={matches:[p]},line=siteLine(row,false);
    const retry=document.createElement('button');
    retry.type='button';retry.textContent='重试';
    retry.onclick=()=>{retry.disabled=true;setAuto(row,true)};
    line.insertBefore(retry,line.lastChild);
    return line;
  }));
  $('pendingGroup').hidden=!pending.length;
  const fixed=chrome.runtime.getManifest().host_permissions;
  const available=origins.filter(p=>/^https?:\/\/[^/*]+\/\*$/.test(p)&&!fixed.includes(p)&&!rows.some(r=>r.matches.includes(p)));
  $('grantedSites').replaceChildren(...available.filter(p=>!pending.includes(p)).map(p=>siteLine({matches:[p]},true)));
  $('grantedGroup').hidden=!$('grantedSites').childElementCount;
}
let siteGranted=false;
async function setAuto(row,on){
  $('auto').disabled=true;
  try{
    if(on){
      const permission={origins:row.matches};
      if(!await (row!==site||siteGranted?chrome.permissions.contains(permission):chrome.permissions.request(permission))){
        $('notice').textContent='未开启自动，不影响手动开关。';return;
      }
    }
    const ok=await chrome.runtime.sendMessage({type:'autoSites',change:{pattern:row.matches[0],on}});
    if(!ok)throw Error('Site registration failed');
    if(row.matches[0]===site?.matches[0])$('notice').textContent='';
    feedback(on?'下次访问该网站将自动开启':'已取消该网站自动开启');
  }catch{feedback('未能更改自动开启，请检查本站权限')}
  finally{
    try{await syncSites()}catch{feedback('无法核对自动开启状态，请重新打开折合')}
    $('auto').disabled=false;
  }
}
$('auto').onclick=()=>setAuto(site,$('auto').getAttribute('aria-checked')!=='true');
const message=m=>chrome.tabs.sendMessage(tab.id,m);
let cachedState;
function updateSettings(next){
  const previous=targetFor(settings);
  settings=next;
  if(cachedState&&previous!==targetFor(next))showItems(cachedState);
}
function showItems(state){
  cachedState=state;
  loaded=true;enabled=!!state.active;checked('active',enabled);
  $('restore').hidden=!state.hiddenBall;
  const target=targetFor(settings);
  const key=JSON.stringify([enabled,state.version,state.supportsTarget,state.blockedBall,state.hits,!!settings.hover,target]);
  if(key===lastList)return;
  lastList=key;
  const hits=state.hits.filter(item=>item.code!==target);
  hitCount=hits.length;
  const seen=new Set();
  items=[];
  for(const hit of hits){
    const amount=normalizeAmount(hit.amount);
    const id=hit.code+'-'+amount;
    if(amount===null||seen.has(id))continue;
    seen.add(id);items.push({code:hit.code,amount});
  }
  renderPrices();
  $('priceCount').textContent=items.length;
  $('oldPage').hidden=!enabled||state.version===chrome.runtime.getManifest().version;
  $('picker').hidden=view!=='main'||!items.length;
  updatePageStatus();
  $('notice').textContent=state.blockedBall?'边缘无空位，可在这里开关。':
    enabled&&!items.length?'当前可见区域没有需要换算的价格。':'';
}
async function changePage(request){
  busy=true;$('active').disabled=true;
  try{
    let state=await message(request).catch(()=>null);
    if(!state&&request.on){
      await chrome.scripting.executeScript({target:{tabId:tab.id},files:scripts});
      state=await message(request);
    }
    if(!state)throw Error('Page unavailable');
    showItems(state);
  }catch{$('notice').textContent='此页不支持自动换算，可直接手算。'}
  finally{busy=false;$('active').disabled=false}
}
$('active').onclick=()=>changePage({type:'set',on:!enabled});
$('restore').onclick=()=>changePage({type:'restore'});
// An unpacked popup can read new files while Chrome still runs the previous
// manifest, service worker and registered page scripts. Never reload a form.
async function rememberSites(version){
  const rows=await chrome.scripting.getRegisteredContentScripts();
  const sites=rows.filter(r=>r.id.startsWith('page-')&&r.matches?.length===1).map(r=>r.matches[0]);
  await chrome.storage.local.set({reloadSites:{version,sites,time:Date.now()}});
}
async function checkLocalUpdate(){
  const running=chrome.runtime.getManifest().version;
  const bundled=await (await fetch('manifest.json',{cache:'no-store'})).json();
  const worker=await chrome.runtime.sendMessage({type:'version'}).catch(()=>null);
  if(bundled.version===running&&worker===running&&CnyCore.release===running)return;
  $('versionNote').textContent=running+' → '+bundled.version+'，重新加载后请刷新需要换算的网页。';
  if(bundled.version===running)$('versionNote').textContent='后台版本未同步，重新加载后请刷新需要换算的网页。';
  $('reloadExtension').onclick=async()=>{
    $('reloadExtension').disabled=true;
    try{
      await rememberSites(bundled.version);
      chrome.runtime.reload();
    }catch{
      $('versionNote').textContent='无法保留自动启用设置，请稍后重试。';
      $('reloadExtension').disabled=false;
    }
  };
  $('update').hidden=false;
}
async function startup(){
  const data=await chrome.storage.local.get(['settings','book']);
  settings=data.settings||{};book=data.book||{};
  rates();
  [tab]=await chrome.tabs.query({active:true,currentWindow:true});
  if(!/^https?:\/\//.test(tab?.url||'')||/^https:\/\/(chromewebstore\.google\.com\/|chrome\.google\.com\/webstore)/.test(tab.url)){
    $('notice').textContent='此页不支持自动换算，可直接手算。';return;
  }
  const u=new URL(tab.url);
  site={id:'page-'+u.protocol.slice(0,-1)+'-'+u.hostname,matches:[u.protocol+'//'+u.hostname+'/*']};
  $('host').textContent=u.hostname;
  $('host').title=u.origin;
  $('hostWrap').hidden=false;
  $('website').hidden=false;
  updatePageStatus();
  // The popup may already have been updated while an unpacked worker is still old.
  await chrome.runtime.sendMessage({type:'autoSites'}).catch(()=>{});
  await syncSites();$('auto').disabled=false;
  const state=await message({type:'state'}).catch(()=>null);
  if(state)showItems(state);
  else if($('auto').getAttribute('aria-checked')==='true')$('notice').textContent='本站已设为自动。当前页可打开「网页换算」或刷新后生效。';
  else if(siteGranted&&!chrome.runtime.getManifest().host_permissions.includes(site.matches[0])){
    $('notice').textContent='本站已有访问权限，但未自动开启。需要时请打开「本站自动启用」。';
  }
  $('active').disabled=false;
  // Poll only the cached list in a document already running the extension.
  setInterval(async()=>{
    if(busy||!loaded||document.hidden)return;
    const next=await message({type:'list'}).catch(()=>null);
    if(next&&!busy)showItems(next);
  },750);
}
chrome.storage.onChanged.addListener((c,area)=>{
  if(area!=='local')return;
  if(c.book)book=c.book.newValue||{};
  if(c.settings){updateSettings(c.settings.newValue||{});if(view==='prefs')renderSettings();updatePageStatus()}
  if(c.book||c.settings)calculate();
  if(c.book&&!$('edit').hidden)renderRefInfo(editorCode);
});
checkLocalUpdate().catch(()=>{}); // An unavailable version hint must not block manual conversion.
startup().catch(()=>{$('notice').textContent='无法读取网页状态，可直接手算。'});
setInterval(()=>rates(),60000);
