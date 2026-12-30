const {chromium}=require('playwright');
const path=require('node:path'),assert=require('node:assert/strict');
const ext=process.env.ZHEHE_VERIFY_DIR||path.resolve(__dirname,'../extension');
const url='https://open.er-api.com/__local_invariants__';
const samples=[
  ['− 0.09 USDT',-0.09],['−0.09 USDT',-0.09],['<span>−</span><span>0.09 USDT</span>',-0.09],
  ['<span>3</span><sup>.94</sup> USDT',3.94],['3.94 USDT',3.94],['<span>$19</span><sup>.99</sup>',19.99],
  ['$19.99',19.99],['USDT 10％'],['USDT 10%'],['12,50 EUR',12.5],['1 USDT',1],['1.000000000000000000 USDT',1],
  ['1.000000000000000001 USDT','1.000000000000000001'],['<span>14.25 USDT</span>',14.25],
  ['<span>3.</span><b>94</b> USDT',3.94],['<b>1</b><span>23</span> USD',123],
  ['<span>1</span> <span>234</span> EUR',1234],['<span>3</span><br>USDT'],['<button>3</button><button>USDT</button>'],
  ['<span>Pro 100</span><span>3.85 USDT</span>',3.85],['<span>Pro 100</span><span>920 USDT</span>',920],
  ['<span>99</span><span style="margin-left:100px">4.53 USDT</span>',4.53]
];
(async()=>{
  const ctx=await chromium.launchPersistentContext('',{headless:true,channel:'chromium',viewport:{width:960,height:900},
    args:['--disable-extensions-except='+ext,'--load-extension='+ext]});
  try{
    const errors=[];
    ctx.on('weberror',e=>errors.push(String(e.error())));
    const sw=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker');
    const page=ctx.pages()[0];
    await page.route(url,r=>r.fulfill({contentType:'text/html; charset=utf-8',body:'<!doctype html><style>div{height:42px;font:14px system-ui}</style>'+
      samples.map(([html],i)=>'<div id="r'+i+'">'+html+'</div>').join('')}));
    await page.goto(url);
    // The extension deliberately filters off-screen prices. Fit the complete
    // fixture before injection, even when a runner uses different font metrics.
    const height=await page.evaluate(()=>document.documentElement.scrollHeight);
    await page.setViewportSize({width:960,height});
    const visibleRows=await page.locator('body > div').evaluateAll(rows=>rows.filter(row=>{
      const b=row.getBoundingClientRect();
      return b.height>0&&b.top>=0&&b.bottom<=innerHeight;
    }).length);
    assert.equal(visibleRows,samples.length,'every price fixture must fit inside the viewport');
    const id=await sw.evaluate(async url=>{
      const [tab]=await chrome.tabs.query({url});
      await chrome.storage.local.set({attempt:Date.now(),settings:{manual:{USDT:6.66,USD:7,EUR:8}}});
      await chrome.scripting.executeScript({target:{tabId:tab.id},files:['core.js','page.js']});
      return tab.id;
    },url);
    const state=()=>sw.evaluate(id=>chrome.tabs.sendMessage(id,{type:'state'}),id);
    const initial=await state();
    assert.deepEqual(initial.hits.map(h=>h.amount),samples.map(s=>s[1]).filter(x=>x!==undefined));
    assert.equal(initial.version,require('../extension/manifest.json').version);
    const marks=await sw.evaluate(async id=>(await chrome.scripting.executeScript({target:{tabId:id},func:()=>{
      const shadow=Array.from(document.documentElement.children).map(e=>chrome.dom.openOrClosedShadowRoot(e)).find(r=>r?.querySelector('#marks'));
      return Array.from(shadow.querySelectorAll('.tag'),el=>el.textContent);
    }}))[0].result,id);
    for(const [text,count] of [['≈ ¥26.24 *',3],['≈ -¥0.60 *',3],['≈ ¥139.93 *',2]])assert.equal(marks.filter(x=>x===text).length,count,JSON.stringify(marks));
    for(const [name,value] of [['contenteditable','true'],['inert',''],['role','textbox'],['aria-hidden','true']]){
      await page.locator('#r13').evaluate((el,[n,v])=>el.setAttribute(n,v),[name,value]);
      assert.ok(!(await state()).hits.some(h=>h.amount===14.25),name);
      await page.locator('#r13').evaluate((el,n)=>el.removeAttribute(n),name);
      assert.ok((await state()).hits.some(h=>h.amount===14.25),name);
    }
    const popup=await ctx.newPage();
    popup.setDefaultTimeout(5000);
    await page.bringToFront();
    await popup.goto(new URL('popup.html',sw.url()).href);
    await popup.waitForSelector('#active:enabled');await popup.bringToFront();
    await popup.locator('#picker').click();
    assert.equal(await popup.locator('#choices button[value="USDT-1"]').count(),1);
    assert.equal(await popup.locator('#choices button[value="USDT-1.000000000000000001"]').count(),1);
    assert.equal(await popup.locator('#choices button').count(),new Set(initial.hits.map(h=>h.code+'-'+h.amount)).size);
    await popup.locator('#choices button[value="EUR-12.5"]').click();
    for(const value of ['12,50','12.50','１２．５０']){
      await popup.locator('#amount').fill(value);
      assert.equal(await popup.locator('#sum').inputValue(),'100.00');
    }
    assert.deepEqual(await popup.evaluate(()=>Promise.all([save({hover:true}),save({target:'JPY'})])),[true,true]);
    const settings=await sw.evaluate(async()=>(await chrome.storage.local.get('settings')).settings);
    assert.equal(settings.target,'JPY');assert.equal(settings.hover,true);assert.equal(settings.manual.USD,7);
    assert.equal(await popup.evaluate(()=>save({target:'BAD'})),false);
    assert.equal(await sw.evaluate(async()=>(await chrome.storage.local.get('settings')).settings.target),'JPY');
    const concurrent=await Promise.all([
      popup.evaluate(()=>save({price:{from:'USD',to:'CNY',rate:7.01}})),
      popup.evaluate(()=>save({price:{from:'USDT',to:'CNY',rate:6.72}})),
      sw.evaluate(async id=>(await chrome.scripting.executeScript({target:{tabId:id},func:()=>
        chrome.runtime.sendMessage({type:'settings',change:{side:'left',dockRatio:.45}})}))[0].result,id)
    ]);
    assert.deepEqual(concurrent,[true,true,true]);
    const merged=await sw.evaluate(async()=>(await chrome.storage.local.get('settings')).settings);
    assert.deepEqual(merged.manual,{USD:7.01,USDT:6.72,EUR:8});
    assert.equal(merged.side,'left');assert.equal(merged.dockRatio,.45);
    assert.equal(await sw.evaluate(async id=>(await chrome.scripting.executeScript({target:{tabId:id},func:()=>
      chrome.runtime.sendMessage({type:'settings',change:{target:'USD'}})}))[0].result,id),false);
    assert.equal(await popup.evaluate(()=>save({price:{from:'USD',to:'CNY',rate:0}})),false);
    assert.deepEqual(await sw.evaluate(async()=>(await chrome.storage.local.get('settings')).settings),merged);
    assert.ok(await popup.locator('#oldPage').isHidden());
    await popup.evaluate(()=>showItems({...cachedState,version:'1.4.5'}));
    assert.ok(await popup.locator('#oldPage').isVisible());
    await sw.evaluate(async()=>{
      const original=chrome.scripting.registerContentScripts;
      chrome.scripting.registerContentScripts=async()=>{throw Error('Simulated failure')};
      try{
        await syncAutoSites({pattern:'https://open.er-api.com/*',on:true}).then(()=>{throw Error('Unexpected success')},()=>{});
      }finally{chrome.scripting.registerContentScripts=original}
    });
    await popup.locator('#settingsBtn').click();
    await popup.locator('#pendingSites button').first().waitFor();
    assert.equal(await popup.locator('#sites button').count(),0);
    await popup.locator('#pendingSites button').first().click();
    await popup.locator('#sites button').waitFor();
    assert.ok(await popup.locator('#pendingGroup').isHidden());
    assert.deepEqual(errors,[]);
    console.log('PASS split prices, signs, editable lifecycle, precision, parallel saves and version mismatch');
  }finally{await ctx.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
