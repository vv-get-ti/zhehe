const $=id=>document.getElementById(id);
const {codes,quote,convert,currencyName,unitRate,validAmount}=CnyCore;
const scripts=['core.js','page.js'];
const manualButtons=document.querySelectorAll('[data-code]');
let settings={},book={},tab,site,items=[],hitCount=0,enabled=false,loaded=false,busy=false;
let view='main',editorCode,editorFrom,toastTimer,copyTimer,fetching=false,lastList='',lastSum='';
const getQ=code=>quote(code,book,settings);
const checked=(id,on)=>$(id).setAttribute('aria-checked',String(on));
for(const code of codes.filter(c=>c!=='CNY'))$('currency').add(new Option(code+'  '+currencyName(code),code));
for(const code of ['USD','CAD','AUD','HKD','TWD','MXN','SGD','NZD','CLP','BRL','ARS','COP']){
  $('dollar').add(new Option(currencyName(code)+' '+code,code));
}
$('currency').value='USD';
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
  $('copy').title='复制人民币金额';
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
function fitNumbers(){
  const bar=document.querySelector('.calc-bar'),sum=$('sum'),input=$('amount');
  const clipped=el=>el.scrollWidth>el.clientWidth+1;
  const fit=(el,min)=>{
    el.style.fontSize='';
    for(let n=parseFloat(getComputedStyle(el).fontSize);clipped(el)&&n>min;){
      n=Math.max(min,n-.5);
      el.style.fontSize=n+'px';
    }
  };
  bar.classList.remove('stacked','long-input','long-result');
  input.style.fontSize='';
  fit(sum,11.5);fit(input,11);
  if(!clipped(input)&&!clipped(sum))return;
  bar.classList.add('stacked');
  fit(input,11);fit(sum,11.5);
  if(clipped(input)){bar.classList.add('long-input');fit(input,11)}
  if(clipped(sum)){bar.classList.add('long-result');fit(sum,11.5)}
}
function calculate(){
  const code=$('currency').value,q=getQ(code),raw=$('amount').value.trim();
  const amount=/^[+-]?\d{1,3}([, \u00a0\u202f\u2009])\d{3}(?:\1\d{3})*(?:\.\d*)?$/.test(raw)?raw.replace(/[,\s]/g,''):raw;
  const result=q&&convert(amount,q.rate),manual=q&&!q.time;
  $('code').textContent=code;
  $('unit').title=currencyName(code)+' ('+code+')';
  const sumText=result?(result.copy?'≈ ':'')+result.text:raw&&!validAmount(amount)?'请输入有效金额':'—';
  const sumEl=$('sum');
  if(sumEl.textContent!==sumText){
    sumEl.textContent=sumText;
    if(lastSum&&sumText!=='—'){
      sumEl.classList.remove('pulse');
      void sumEl.offsetWidth;
      sumEl.classList.add('pulse');
    }
    lastSum=sumText;
  }
  sumEl.classList.toggle('empty',!result);
  $('copy').hidden=!result?.copy;
  resetCopyVisual();
  $('copy').onclick=async()=>{
    if(!result?.copy)return;
    try{
      await navigator.clipboard.writeText(result.copy);
      $('copy').classList.add('copied');
      $('copy').title='已复制';
      clearTimeout(copyTimer);
      copyTimer=setTimeout(resetCopyVisual,1600);
      feedback('已复制人民币金额');
    }catch{feedback('未能复制，请手动选中金额')}
  };
  $('rate').textContent=q?unitRate(code,q):'';
  $('source').textContent=manual?'自定义':q?q.label:fetching?'正在更新汇率':book[code]?code+' 汇率已过期':code+' 暂无汇率';
  $('source').className=manual?'manual':q?.stale?'old':'';
  $('dailyCredit').hidden=!q?.daily;
  $('refresh').hidden=manual||!q||q.stale;
  $('refresh').classList.toggle('spinning',fetching);
  document.body.classList.toggle('loading',fetching);
  $('adjust').hidden=!['USD','USDT'].includes(code);
  $('warning').hidden=!!(q&&!q.stale)||(!q&&fetching);
  $('warningText').textContent=!q?'暂时无法换算':q.failed?'更新失败，暂用上次汇率。':'正在使用上次的汇率。';
  $('retry').textContent=fetching?'更新中':'重试';
  $('retry').disabled=$('refresh').disabled=fetching;
  if(view==='main')fitNumbers();
}
async function rates(force=false){
  if(fetching)return;
  fetching=true;calculate();
  try{
    await chrome.runtime.sendMessage({type:'rates',force});
    book=(await chrome.storage.local.get('book')).book||{};
  }catch{feedback('汇率更新失败')}
  finally{fetching=false;calculate();if(view==='prefs')renderSettings();if(view==='edit')renderRefInfo(editorCode)}
}
$('retry').onclick=$('refresh').onclick=()=>rates(true);
$('amount').oninput=$('currency').onchange=calculate;
$('choices').onchange=()=>{
  const item=items[$('choices').selectedIndex-1];
  if(!item)return;
  $('amount').value=item.amount;$('currency').value=item.code;
  $('choices').selectedIndex=0;calculate();$('amount').select();
};
function pane(next){
  view=next;
  for(const name of ['main','prefs','edit'])$(name).hidden=name!==next;
  $('title').textContent={main:'折合',prefs:'设置',edit:'改汇率'}[next];
  $('back').hidden=next==='main';
  $('brandIcon').hidden=next!=='main';
  $('hostWrap').hidden=next!=='main'||!site;
  $('settingsBtn').hidden=next!=='main';
  $('picker').hidden=next!=='main'||!items.length;
  $('feedback').hidden=true;
  if(next==='prefs'){renderSettings();$('back').focus()}
  if(next==='main'){calculate();updatePageStatus();$('amount').select()}
}
function back(){
  if(view==='edit')pane(editorFrom);
  else if(view==='prefs')pane('main');
  else window.close();
}
$('back').onclick=$('cancel').onclick=back;
document.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();back()}});
$('settingsBtn').onclick=()=>pane('prefs');
function renderRefInfo(code){
  const ref=quote(code,book,{}),info=$('refInfo');
  info.replaceChildren();
  if(ref){
    const label=document.createElement('span');
    label.textContent='参考价 ';
    const val=document.createElement('strong');
    val.textContent=unitRate(code,ref);
    const meta=document.createElement('div');
    meta.textContent=ref.label;
    info.append(label,val,meta);
  }else{
    info.textContent=book[code]?`当前 ${code} 参考价已过期，手动填写后即可换算。`:`当前暂无 ${code} 参考价，手动填写后即可换算。`;
  }
}
function clearEditError(){
  $('customRate').removeAttribute('aria-invalid');
  $('customRate').closest('.edit-field').classList.remove('invalid');
  $('scope').classList.remove('error');
  if(editorCode)$('scope').textContent='所有网站的 '+editorCode+' 均按此换算，不加手续费。';
}
function edit(code){
  editorCode=code;editorFrom=view;pane('edit');
  $('rateTitle').textContent=code+' 汇率';
  $('base').textContent='1 '+code+' = ¥';
  renderRefInfo(code);
  clearEditError();
  const input=$('customRate'),value=settings.manual?.[code];
  input.value=value?Number(value).toFixed(8).replace(/\.?0+$/,''):'';
  input.placeholder=String(quote(code,book,{})?.rate.toPrecision(7)||'输入汇率');
  $('revert').hidden=!value;input.select();
}
$('customRate').oninput=clearEditError;
$('adjust').onclick=()=>edit($('currency').value);
for(const row of manualButtons)row.onclick=()=>edit(row.dataset.code);
async function save(change){
  try{
    const current=(await chrome.storage.local.get('settings')).settings||{};
    const next={...current,...change};
    await chrome.storage.local.set({settings:next});settings=next;
    return true;
  }catch{feedback('设置未保存，请重试');renderSettings();return false}
}
async function applyPrice(value){
  const manual={...settings.manual};
  if(value===null)delete manual[editorCode];else manual[editorCode]=value;
  if(await save({manual})){
    back();
    feedback(value!==null?'已保存汇率':getQ(editorCode)?'已恢复参考汇率':'已清除，暂无参考汇率');
  }
}
$('edit').onsubmit=e=>{
  e.preventDefault();
  const raw=$('customRate').value.trim();
  if(!/^(?:\d+(?:\.\d{0,8})?|\.\d{1,8})$/.test(raw)||!(+raw>0&&+raw<10000)){
    $('customRate').setAttribute('aria-invalid','true');
    $('customRate').closest('.edit-field').classList.add('invalid');
    $('scope').classList.add('error');
    $('scope').textContent='汇率须大于 0、小于 10000，最多 8 位小数。';
    $('customRate').focus();return;
  }
  applyPrice(Number(raw));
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
  syncSites();
}

// Registered scripts are the single source of truth, including existing 1.1.x entries.
async function syncSites(){
  const rows=(await chrome.scripting.getRegisteredContentScripts()).filter(r=>r.id.startsWith('page-'));
  checked('auto',rows.some(r=>r.id===site?.id));
  const list=$('sites');list.replaceChildren();
  if(!rows.length){
    const empty=document.createElement('div');
    empty.className='sites-empty';
    empty.textContent='还没有设置';
    list.append(empty);
  }
  for(const row of rows){
    const line=document.createElement('div'),origin=document.createElement('span'),cancel=document.createElement('button');
    line.className='site-item';
    const hostText=row.matches[0].replace(/\/\*$/,'');
    origin.className='site-origin';
    origin.textContent=hostText;
    origin.title=hostText;
    cancel.type='button';
    cancel.textContent='移除';
    cancel.onclick=()=>setAuto(row,false);
    line.append(origin,cancel);list.append(line);
  }
}
async function setAuto(row,on){
  $('auto').disabled=true;
  try{
    if(on){
      if(!await chrome.permissions.request({origins:row.matches})){
        $('notice').textContent='未开启自动，不影响手动开关。';return;
      }
      await chrome.scripting.registerContentScripts([{...row,js:scripts,runAt:'document_idle'}]);
    }else{
      await chrome.scripting.unregisterContentScripts({ids:[row.id]});
      const origins=row.matches.filter(p=>!chrome.runtime.getManifest().host_permissions.includes(p));
      if(origins.length)await chrome.permissions.remove({origins});
    }
    if(row.id===site?.id)$('notice').textContent='';
    feedback(on?'下次访问本站将自动开启':'已取消本站自动开启');
  }catch{feedback('未能更改自动开启，请检查本站权限')}
  finally{await syncSites();$('auto').disabled=false}
}
$('auto').onclick=()=>setAuto(site,$('auto').getAttribute('aria-checked')!=='true');
const message=m=>chrome.tabs.sendMessage(tab.id,m);
function showItems(state){
  loaded=true;enabled=!!state.active;checked('active',enabled);
  $('restore').hidden=!state.hiddenBall;
  const key=JSON.stringify([enabled,state.blockedBall,state.hits,!!settings.hover]);
  if(key===lastList)return;
  lastList=key;
  hitCount=state.hits.length;
  items=state.hits.filter((v,i,a)=>a.findIndex(w=>v.code===w.code&&v.amount===w.amount)===i);
  $('choices').length=1;
  for(const item of items)$('choices').add(new Option(item.amount+' '+item.code,item.code+'-'+item.amount));
  $('pickerLabel').textContent=items.length?`选价格(${items.length})`:'选价格';
  $('picker').hidden=view!=='main'||!items.length;
  updatePageStatus();
  $('notice').textContent=state.blockedBall?'边缘无空位，可在这里开关。':
    enabled&&!items.length?'当前可见区域未发现外币价格。':'';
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
  await syncSites();$('auto').disabled=false;
  const state=await message({type:'state'}).catch(()=>null);
  if(state)showItems(state);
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
  if(c.settings){settings=c.settings.newValue||{};if(view==='prefs')renderSettings();updatePageStatus()}
  if(c.book||c.settings)calculate();
  if(c.book&&view==='edit')renderRefInfo(editorCode);
});
$('amount').select();
startup().catch(()=>{$('notice').textContent='无法读取网页状态，可直接使用上方换算。'});
setInterval(()=>rates(),60000);
