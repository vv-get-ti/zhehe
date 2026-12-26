const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const ext=path.resolve(__dirname,'../extension');
(async()=>{
  const ctx=await chromium.launchPersistentContext('',{headless:true,channel:'chromium',
    args:['--disable-extensions-except='+ext,'--load-extension='+ext],viewport:{width:560,height:400}});
  try{
    const sw=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker');
    const page=ctx.pages()[0],url='https://open.er-api.com/__local_checkout__';
    await page.route(url,r=>r.fulfill({contentType:'text/html; charset=utf-8',body:`<!doctype html>
      <style>
        body{font:14px/1.5 system-ui;margin:32px;color:#151515}
        main{width:435px;padding:22px;border:1px solid #ddd;border-radius:16px}
        footer{display:flex;align-items:center;justify-content:space-between;gap:16px;border-top:1px solid #ddd;padding-top:18px}
        footer span,small{display:block;font-size:11px;color:#555;font-weight:400}
        strong,.pair{display:flex;align-items:baseline;gap:6px;font:600 26px/1.4 system-ui}
        footer button{width:108px;height:36px;border:none;border-radius:22px;color:white;background:#171717}
      </style>
      <main role="dialog"><p>当前余额 6.50 USDT</p>
        <footer><div><span>应付金额</span><strong>3.85<small> USDT</small></strong></div>
        <button>确认余额支付</button></footer>
      </main>
      <div class="pair"><span>7.50</span><small>USD</small></div>
      <div class="pair" style="flex-direction:column"><span>72</span><small>USDT</small></div>
      <div class="pair"><button>55</button><button>USD</button></div>
      <div class="pair" style="gap:90px"><span>90</span><small>USD</small></div>
      <div class="pair">81<small style="visibility:hidden">USD</small></div>`}));
    await page.goto(url);
    const layout=()=>page.locator('main *').evaluateAll(nodes=>nodes.map(e=>e.getBoundingClientRect().toJSON()));
    const before=await layout();
    const id=await sw.evaluate(async url=>{
      const [tab]=await chrome.tabs.query({url});
      await chrome.storage.local.set({attempt:Date.now(),settings:{manual:{USD:7,USDT:6.68}}});
      await chrome.scripting.executeScript({target:{tabId:tab.id},files:['core.js','page.js']});
      return tab.id;
    },url);
    const read=()=>sw.evaluate(async id=>{
      const {hits}=await chrome.tabs.sendMessage(id,{type:'state'});
      const [{result}]=await chrome.scripting.executeScript({target:{tabId:id},func:()=>{
        const root=Array.from(document.documentElement.children).map(e=>chrome.dom.openOrClosedShadowRoot(e)).find(r=>r?.querySelector('#marks'));
        return Array.from(root.querySelectorAll('.tag'),e=>({text:e.textContent,box:e.getBoundingClientRect().toJSON()}));
      }});
      return {hits,tags:result};
    },id);
    async function check(amount,value){
      let state;
      for(let i=0;i<30;i++){
        state=await read();
        if(state.hits.some(x=>x.amount===amount))break;
        await page.waitForTimeout(80);
      }
      assert.deepEqual(state.hits,[{code:'USDT',amount:6.5},{code:'USDT',amount},{code:'USD',amount:7.5}]);
      const matches=state.tags.filter(t=>t.text==='≈ ¥'+value+' *');
      assert.equal(matches.length,1,JSON.stringify(state.tags));
      const b=matches[0].box,price=await page.locator('strong').boundingBox(),pay=await page.locator('footer button').boundingBox();
      assert.ok(b.left>price.x+price.width && b.right<pay.x && b.top>=price.y && b.bottom<=price.y+price.height);
    }
    await check(3.85,'25.72');
    assert.deepEqual(await layout(),before);
    if(process.env.CHECKOUT_SHOT)await page.locator('main').screenshot({path:process.env.CHECKOUT_SHOT});
    await page.locator('strong').evaluate(e=>e.firstChild.data='7.70');
    await check(7.7,'51.44');
    console.log('PASS checkout: separate amounts, unchanged layout, updated total, no cross-row/control/hidden matches');
  }finally{await ctx.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
