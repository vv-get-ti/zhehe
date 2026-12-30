const {chromium}=require('playwright');
const path=require('node:path'),assert=require('node:assert/strict');
const ext=path.resolve(__dirname,'../extension');
(async()=>{
  const ctx=await chromium.launchPersistentContext('',{channel:'chromium',headless:true,viewport:{width:1060,height:840},
    args:['--disable-extensions-except='+ext,'--load-extension='+ext]});
  try{
    const sw=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker');
    const page=ctx.pages()[0],url='https://open.er-api.com/__local_volume__';
    await page.route(url,r=>r.fulfill({contentType:'text/html',body:'<!doctype html><style>body{display:grid;grid-template-columns:repeat(5,1fr);font:12px/16px system-ui}div{height:20px}</style>'+
      Array.from({length:2000},(_,i)=>'<div>'+(i<200?(i+1)+' USDT':'Item '+i)+'</div>').join('')}));
    await page.goto(url);
    const id=await sw.evaluate(async url=>{
      const [tab]=await chrome.tabs.query({url});
      await chrome.storage.local.set({attempt:Date.now(),settings:{manual:{USDT:7}}});
      await chrome.scripting.executeScript({target:{tabId:tab.id},files:['core.js','page.js']});
      return tab.id;
    },url);
    const state=()=>sw.evaluate(id=>chrome.tabs.sendMessage(id,{type:'state',layout:true}),id);
    const initial=await state();
    const visible=await page.locator('body div').evaluateAll(els=>els.filter(e=>e.textContent.endsWith('USDT')&&e.getBoundingClientRect().bottom<=innerHeight).length);
    assert.equal(visible,200);
    const cdp=await ctx.newCDPSession(page);
    await cdp.send('Performance.enable');
    const metrics=async()=>Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m=>[m.name,m.value]));
    const before=await metrics(),times=[];
    for(let i=0;i<9;i++){
      const start=performance.now();
      await page.evaluate(i=>document.body.children[4].firstChild.data=(300+i)+' USDT',i);
      const snapshot=await state();
      times.push(performance.now()-start);
      assert.equal(snapshot.count,initial.count);
      const hits=await sw.evaluate(async id=>(await chrome.tabs.sendMessage(id,{type:'list'})).hits,id);
      assert.equal(hits[4].amount,300+i);
      assert.equal(new Set(hits.map(h=>h.amount)).size,hits.length);
    }
    const after=await metrics(),last=await state();
    console.log('200 prices / 2000 rows, 9 single-price edits',JSON.stringify({version:await sw.evaluate(()=>chrome.runtime.getManifest().version),
      visible,detected:initial.count,shown:initial.layout.shown,medianMs:Math.round(times.sort((a,b)=>a-b)[4]),
      taskMs:Math.round(1000*(after.TaskDuration-before.TaskDuration)),heapMiB:Math.round(after.JSHeapUsedSize/1048576),lastScan:last.layout.scan}));
    assert.equal(initial.count,visible);
    assert.equal(initial.layout.shown,visible);
    assert.equal(last.layout.scan,'partial');
    assert.equal(last.layout.eligible,200);
    assert.equal(last.layout.scheduled,200);
    assert.equal(last.layout.deferred,0);
    await page.evaluate(()=>{
      document.body.style.gridTemplateColumns='repeat(15, 1fr)';
      for(let i=0;i<600;i++)document.body.children[i].textContent=i+1+' USD';
    });
    await sw.evaluate(()=>chrome.storage.local.set({settings:{manual:{USD:7}}}));
    const dense=await state();
    assert.equal(dense.count,600);
    assert.equal(dense.layout.eligible,600);
    assert.equal(dense.layout.deferred,88);
    assert.equal(dense.layout.scheduled,512);
    assert.equal(dense.layout.reasons.limit,88);
    assert.equal(dense.layout.coverage,dense.layout.shown/600);
  }finally{await ctx.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
