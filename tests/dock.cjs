const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const ext=path.resolve(__dirname,'../extension'),out=path.resolve(__dirname,'../verification',require('../extension/manifest.json').version);
require('node:fs').mkdirSync(out,{recursive:true});
(async()=>{
  const ctx=await chromium.launchPersistentContext('',{headless:true,channel:'chromium',
    args:['--disable-extensions-except='+ext,'--load-extension='+ext],viewport:{width:840,height:600}});
  try{
    const sw=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker');
    const page=ctx.pages()[0],errors=[];
    ctx.on('weberror',e=>errors.push(String(e.error())));
    const url='https://open.er-api.com/__dock_fixture__';
    await page.route(url,r=>r.fulfill({contentType:'text/html; charset=utf-8',body:`<!doctype html>
      <style>body{margin:0;color:#243047;background:#f7f8fb;font:15px system-ui}
      main{padding:32px}section{padding:20px;border-radius:14px;background:white}
      button{border:0;background:#dbe9ff}aside{position:fixed;right:0;bottom:0;width:140px}
      ul{margin:0;padding:0;list-style:none}li{height:60px;background:white;border-bottom:1px solid #eee;box-sizing:border-box}</style>
      <main><h2>购买 CDK</h2><section>USD 12.24</section></main><div id="extra"></div>`}));
    await page.goto(url);
    const id=await sw.evaluate(async url=>{
      const [tab]=await chrome.tabs.query({url});
      await chrome.storage.local.set({attempt:Date.now(),book:{USD:{time:Date.now(),source:'测试报价',rate:7}}});
      await chrome.scripting.executeScript({target:{tabId:tab.id},files:['core.js','page.js']});
      return tab.id;
    },url);
    const wait=ms=>page.waitForTimeout(ms);
    const part=(selector='#ball')=>sw.evaluate(async ([tabId,selector])=>(await chrome.scripting.executeScript({target:{tabId},func:selector=>{
      const shadow=Array.from(document.documentElement.children).map(n=>chrome.dom.openOrClosedShadowRoot(n)).find(s=>s?.querySelector('#dock'));
      const el=shadow?.querySelector(selector),r=el?.getBoundingClientRect();
      if(!r?.width)return null;
      return {x:r.x+r.width/2,y:r.y+r.height/2,bottom:r.bottom,pressed:el.getAttribute('aria-pressed')};
    },args:[selector]}))[0].result,[id,selector]);
    const fixture=async html=>{
      await page.evaluate(html=>document.getElementById('extra').innerHTML=html,html);
      await wait(330);
    };
    const drag=async (x,y)=>{
      const b=await part();assert(b);
      await page.mouse.move(b.x,b.y);await page.mouse.down();
      await page.mouse.move(x,y,{steps:12});await page.mouse.up();await wait(260);
    };
    const shot=(name,clip)=>page.screenshot({path:path.join(out,name+'.png'),clip});
    const state=()=>sw.evaluate(id=>chrome.tabs.sendMessage(id,{type:'state'}),id);
    await wait(400);
    const home=await part();
    // A floating toolbar may re-render its icons or collapse briefly during loading.
    const toolbar=top=>'<aside style="right:0;top:'+top+'px;bottom:auto;width:54px;height:120px;background:white"><button style="width:54px;height:60px">客服</button><div style="height:60px">帮助</div></aside>';
    await fixture(toolbar(150));
    const safe=await part();
    await fixture(toolbar(165));
    const shifted=await part();
    await shot('floating-toolbar',{x:560,y:50,width:280,height:270});
    console.log('floating toolbar',{home,safe,shifted});
    assert(safe.bottom<=150||safe.y-(safe.bottom-safe.y)>=270,'clear the entire fixed toolbar');
    assert.equal(shifted.y,safe.y,'keep a safe perch when the toolbar moves away');
    // Measure the actual move inside the tab. A delayed automation round trip
    // could otherwise sample after the clearance timer has already expired.
    const elapsed=await sw.evaluate(async tabId=>(await chrome.scripting.executeScript({target:{tabId},func:()=>{
      const shadow=Array.from(document.documentElement.children).map(n=>chrome.dom.openOrClosedShadowRoot(n)).find(s=>s?.querySelector('#dock'));
      const dock=shadow.querySelector('#dock'),initial=dock.style.top;
      return new Promise(resolve=>{
        const start=performance.now();
        const watch=new MutationObserver(()=>{
          if(dock.style.top===initial)return;
          watch.disconnect();clearTimeout(timeout);resolve(performance.now()-start);
        });
        const timeout=setTimeout(()=>{watch.disconnect();resolve(null)},4000);
        watch.observe(dock,{attributes:true,attributeFilter:['style']});
        document.getElementById('extra').replaceChildren();
      });
    }}))[0].result,id);
    assert(elapsed>=700,'do not bounce back during a brief collapse, elapsed ms: '+elapsed);
    assert.equal((await part()).y,home.y);
    await fixture(toolbar(150));
    await page.mouse.move(safe.x,safe.y);await wait(550);
    await fixture('');await wait(800);
    assert.equal((await part()).y,safe.y,'do not move away from the pointer');
    assert(await part('#rail'),'the open menu remains usable during recovery');
    await page.mouse.move(300,100);await wait(1100);
    assert.equal((await part()).y,home.y,'return when the preferred position stays clear');
    await fixture('<aside style="height:100%"><ul>'+('<li></li>'.repeat(10))+'</ul></aside>');
    const list=await part();
    await fixture('');
    await drag(817,552);
    await fixture('<aside style="height:44%"><ul>'+('<li></li>'.repeat(6))+'</ul></aside>');
    const lower=await part();
    await fixture('<button style="position:fixed;right:0;top:0;width:90px;height:100%">操作</button>');
    const opposite=await part();
    await fixture('<button style="position:fixed;inset:0;width:100%;height:100%">确认</button>');
    assert.equal(await part(),null);
    const blocked=await state();
    assert(blocked.blockedBall&&!blocked.hiddenBall&&blocked.active);
    await fixture('');
    const returned=await part();
    await fixture('<button style="position:fixed;right:0;bottom:0;height:39px;width:100px">购买</button>');
    const nearest=await part();
    await fixture('');
    await drag(823,599);
    const bottom=await part();
    console.log({list,lower,opposite,returned,nearest,bottom});
    assert(list&&list.x>780,'plain list must not hide the dock');
    assert(lower&&Math.abs(lower.y-552)<3,'plain list must not reject a lower drop');
    assert(opposite&&opposite.x<55,'use the other edge if fully blocked');
    assert(returned.x>780&&Math.abs(returned.y-552)<3,'temporary move must not overwrite preferences');
    assert(nearest.bottom<=561&&nearest.bottom>=550,'snap to the nearest free spot above the button');
    assert(bottom.bottom<=600&&bottom.bottom>=588&&bottom.pressed==='true');
    await page.mouse.move(300,100);await wait(220);await page.mouse.move(bottom.x,bottom.y);await wait(620);
    assert((await part('#rail')).bottom<bottom.y,'expand upward at the bottom');
    await shot('bottom');
    await shot('up',{x:588,y:416,width:252,height:184});
    await page.mouse.move(300,100);await wait(250);
    await page.setViewportSize({width:700,height:380});await wait(320);
    const resized=await part();assert(resized.bottom>365&&resized.bottom<=380);
    await page.mouse.click(resized.x,resized.y);await wait(200);
    assert.equal((await part()).pressed,'false');
    await page.evaluate(()=>Array.from(document.documentElement.children).find(n=>n.tagName==='DIV').remove());
    await wait(240);
    assert.equal((await part())?.pressed,'false','paused dock survives a removed host');
    await page.setViewportSize({width:840,height:600});await wait(240);
    const restored=await part();assert(restored.bottom>=588);
    await page.mouse.click(restored.x,restored.y);await wait(200);
    await drag(14,501);
    const left=await part();
    assert(left.x<55&&Math.abs(left.y-501)<3&&left.pressed==='true');
    await page.reload();
    await sw.evaluate(id=>chrome.scripting.executeScript({target:{tabId:id},files:['core.js','page.js']}),id);
    await wait(330);
    const reloaded=await part();
    assert(reloaded.x===left.x&&reloaded.y===left.y);
    await page.emulateMedia({colorScheme:'dark',reducedMotion:'reduce'});
    await fixture('<style>body{background:#222831;color:#edf2ff}section{background:#2d3542}</style>');
    await page.mouse.move(450,250);await wait(260);
    await shot('dark-dock',{x:0,y:448,width:150,height:110});
    assert.deepEqual(errors,[]);
    console.log('PASS edge placement, direction, resize, pause and drag');
  }finally{await ctx.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
