const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs');
const root=path.resolve(__dirname,'..'),ext=path.join(root,'extension');
const out=path.join(root,'verification',require('../extension/manifest.json').version);
fs.mkdirSync(out,{recursive:true});
(async()=>{
  const ctx=await chromium.launchPersistentContext('',{headless:true,channel:'chromium',args:['--disable-extensions-except='+ext,'--load-extension='+ext],viewport:{width:960,height:1020},...(process.env.TEST_PROXY?{proxy:{server:process.env.TEST_PROXY}}:{})});
  try{
    const sw=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker',{timeout:12000});
    const page=ctx.pages()[0];
    const errors=[];
    ctx.on('weberror',e=>errors.push(String(e.error())));
    await sw.evaluate(async()=>{
      const rates={USD:6.68508,JPY:.05,USDT:6.6785,CLP:.0066,PHP:.10427,EGP:.12113,SEK:.63628,MXN:.3345484,EUR:7.01};
      const book=Object.fromEntries(Object.entries(rates).map(([code,rate])=>[code,{source:'测试报价',rate,time:Date.now()}]));
      await chrome.storage.local.set({book,attempt:Date.now()});
    });
    // Fulfil this route locally under an already granted origin. No test data leaves the browser.
    const url='https://open.er-api.com/__local_cny_test__';
    await page.route(url,r=>r.fulfill({path:path.join(__dirname,'fixture.html'),contentType:'text/html; charset=utf-8'}));
    await page.goto(url);
    const positions=()=>page.evaluate(()=>Array.from(document.querySelectorAll('main *'),e=>[e.textContent,...['x','y','width','height'].map(k=>e.getBoundingClientRect()[k])]));
    const before=await positions();
    const tabId=await sw.evaluate(async url=>(await chrome.tabs.query({url}))[0].id,url);
    const popupURL='chrome-extension://'+new URL(sw.url()).host+'/popup.html';
    async function openPanel(){
      const panel=await ctx.newPage();
      panel.setDefaultTimeout(4500);
      await page.bringToFront();await panel.goto(popupURL);
      await panel.waitForSelector('#active:enabled');
      return panel;
    }
    const firstOpen=await openPanel();
    assert.equal(await firstOpen.locator('#active').getAttribute('aria-checked'),'false');
    await firstOpen.locator('#amount').fill('100');
    await firstOpen.waitForFunction(()=>document.querySelector('#sum').value==='668.51');
    assert.equal(await sw.evaluate(id=>chrome.tabs.sendMessage(id,{type:'state'}).catch(()=>null),tabId),null);
    // Simulate declining a native request without granting any extra origin in the test profile.
    await firstOpen.evaluate(()=>{
      chrome.permissions.getAll=async()=>({origins:[]});
      return syncSites();
    });
    await firstOpen.evaluate(()=>{
      const request=chrome.permissions.request;
      chrome.permissions.request=async opts=>{
        globalThis.requested=opts;chrome.permissions.request=request;return false;
      };
    });
    await firstOpen.locator('#auto').click();
    await firstOpen.waitForSelector('#notice:not(:empty)');
    assert.deepEqual(await firstOpen.evaluate(()=>globalThis.requested),{origins:['https://open.er-api.com/*']});
    assert.equal(await firstOpen.locator('#auto').getAttribute('aria-checked'),'false');
    assert.equal(await sw.evaluate(async()=> (await chrome.scripting.getRegisteredContentScripts()).length),0);
    await firstOpen.locator('#active').click();
    await firstOpen.waitForSelector('#active[aria-checked=true]');
    await firstOpen.close();
    console.log('PASS first open does not inject, explicit switch enables');
    const send=msg=>sw.evaluate(([id,m])=>chrome.tabs.sendMessage(id,m),[tabId,msg]);
    const sleep=ms=>new Promise(r=>setTimeout(r,ms));
    async function until(check){
      for(let i=0;i<60;i++){
        const state=await send({type:'state'});
        if(check(state))return state;
        await sleep(100);
      }
      throw Error('State did not settle '+JSON.stringify(await send({type:'state'})));
    }
    const state=await until(s=>s.hits.length===17);
    assert.deepEqual(state.hits.slice(0,2),[{code:'CLP',amount:86365},{code:'USD',amount:84.94}]);
    const inspect=()=>sw.evaluate(async id=>(await chrome.scripting.executeScript({target:{tabId:id},func:()=>{
      const root=Array.from(document.documentElement.children).map(e=>chrome.dom.openOrClosedShadowRoot(e)).find(r=>r?.querySelector('#marks'));
      if(!root)return null;
      return {tags:Array.from(root.querySelectorAll('.tag'),e=>[e.textContent,e.style.color,e.style.fontFamily]),bars:root.querySelectorAll('.bar').length,tip:root.querySelector('.tip:not([hidden])')?.textContent};
    }}))[0].result,tabId);
    const data=await sw.evaluate(async()=>{
      const book=await (pending||update(false));
      return Object.fromEntries(['USD','USDT','CLP','PHP','EGP','SEK','MXN'].map(c=>[c,book[c]]));
    });
    console.log('Fixture quotes',Object.keys(data).filter(k=>data[k]));
    assert.ok(data.USD&&data.USDT,'Missing quotes');
    await sleep(400);
    assert.deepEqual(await positions(),before,'Source layout and content must be unchanged');
    const first=await inspect();
    assert.equal(first.tags.length,17,'Each quote should fit a separate conversion');
    console.log('Visible values',first.tags.map(t=>t[0]));
    assert.ok(first.tags.every(([v])=>/^≈ ¥[\d,]+\.\d{2}$/.test(v)));
    await page.screenshot({path:path.join(out,'page.png')});
    assert.equal(state.hits.length,17);
    const part=sel=>sw.evaluate(async ([id,selector])=>(await chrome.scripting.executeScript({target:{tabId:id},func:s=>{
      const root=Array.from(document.documentElement.children).map(e=>chrome.dom.openOrClosedShadowRoot(e)).find(r=>r?.querySelector('#marks'));
      const el=root.querySelector(s),r=el.getBoundingClientRect();
      return {x:r.x+r.width/2,y:r.y+r.height/2,w:r.width,h:r.height,pressed:el.getAttribute('aria-pressed'),visible:!!r.width,icon:el.naturalWidth};
    },args:[selector]}))[0].result,[tabId,sel]);
    const point=async (sel,click=false)=>{
      const v=await part(sel);assert(v.visible,sel+' missing');
      if(click)await page.mouse.click(v.x,v.y);
      else await page.mouse.move(v.x,v.y);
    };
    const hoverBall=async()=>{
      await page.mouse.move(420,3);await sleep(240);
      await point('#ball');await sleep(600);
      assert((await part('#rail')).visible);
      assert.equal((await part('#move')).x,(await part('#hide')).x);
    };
    assert.equal((await part('#ball img')).icon,64);
    assert.equal((await part('#ball img')).w,26);
    assert.equal((await part('#ball')).w,36);
    await hoverBall();
    await page.screenshot({path:path.join(out,'rail.png'),clip:{x:300,y:105,width:660,height:485}});
    await point('#ball',true);await sleep(120);
    assert.equal((await part('#ball')).pressed,'false');
    assert.equal((await inspect()).tags.length,0);
    const paused=await openPanel();
    assert.equal(await paused.locator('#active').getAttribute('aria-checked'),'false');
    assert.equal((await send({type:'state'})).active,false);
    await paused.close();
    await point('#ball',true);await until(s=>s.active&&s.hits.length===17);
    await hoverBall();await point('#hide',true);await sleep(110);
    assert((await send({type:'state'})).hiddenBall);
    assert.equal((await inspect()).tags.length,17);
    await point('#undo button',true);
    await hoverBall();await point('#move',true);await sleep(225);
    assert((await part('#ball')).x<50);
    await point('#ball');await page.mouse.down();await page.mouse.move(930,320,{steps:14});await page.mouse.up();await sleep(260);
    const moved=await part('#ball');
    assert(moved.x>900);assert.equal(moved.pressed,'true');
    await page.evaluate(y=>{
      const blocker=document.createElement('button');
      blocker.id='blocker';blocker.textContent='$84.94';
      blocker.style='position:fixed;right:0;top:'+Math.floor(y-23)+'px;width:120px;height:50px';
      document.body.append(blocker);
    },moved.y);
    await sleep(500);
    assert.deepEqual(await part('#ball'),moved,'late price and button must not displace the pinned icon');
    assert.equal((await send({type:'state'})).hits.length,18);
    await page.evaluate(()=>document.getElementById('blocker').remove());
    await sleep(400);
    await hoverBall();await point('#hide',true);
    const hidden=await openPanel();await hidden.locator('#restore').click();await hidden.close();
    assert((await part('#ball')).visible);
    console.log('PASS floating controls, pause, undo, move, drag, pinning and restore');
    await page.evaluate(()=>{
      const slot=document.createElement('div');
      slot.id='clip';slot.style='position:fixed;left:10px;top:10px;width:30px;overflow:hidden;height:20px';
      slot.innerHTML='<span style="margin-left:100px">$800</span>';document.body.append(slot);
    });
    await sleep(400);
    assert.equal((await send({type:'state'})).hits.length,17,'clipped quote leaked');
    await page.evaluate(()=>document.getElementById('clip').remove());
    await sleep(300);
    assert.ok(state.hits.some(v=>v.amount===40&&v.code==='USDT'));
    assert.equal(state.hits.filter(v=>v.amount===84.94).length,2);
    await page.mouse.move(2,2);
    await page.locator('#money').hover();
    await sleep(250);
    assert.match((await inspect()).tip,/^美元\n1 USD ≈ ¥[\d.]+\n.+$/);
    const hover=await page.screenshot();
    assert.ok(!hover.equals(fs.readFileSync(path.join(out,'page.png'))),'No visible hover changes');
    await page.screenshot({path:path.join(out,'hover.png')});
    await page.locator('#buy').click();await sleep(400);
    assert.ok((await send({type:'state'})).hits.some(v=>v.amount===96.7));
    assert.equal((await send({type:'toggle'})).active,false);
    assert.equal((await send({type:'toggle'})).active,true);
    await until(s=>s.hits.length===17);
    await page.evaluate(()=>{
      document.body.innerHTML=`<main style="display:flex;gap:10px;background:white">
       ${['192.98 EGP · $3.59','982.14 PHP · $15.32','86365.00 CLP · $85.18','696.80 SEK · $66.42'].map(v=>
         '<label style="width:188px;height:80px;display:flex;align-items:center;border:1px solid #999;border-radius:10px;padding-left:9px;gap:6px"><input type="radio" name="offer"><div><b style="margin:0;font-size:15px;line-height:20px">Pro 100</b><span style="display:block;font:12px/18px system-ui">'+v+'</span><small style="margin:0;font:11px/17px system-ui">地区参考价</small></div></label>').join('')}
      </main>`;
    });
    await until(s=>s.hits.length===8);
    const tight=await inspect();
    await page.screenshot({path:path.join(out,'tight.png'),clip:{x:0,y:0,width:870,height:130}});
    assert.equal(tight.tags.length,8,JSON.stringify(tight));
    await page.locator('label').nth(2).click();
    assert.ok(await page.locator('input').nth(2).isChecked());
    await page.evaluate(()=>{
      document.body.innerHTML=`<main>
        <div style="display:flex;gap:12px;font:12px/18px system-ui"><span>余额 <strong>0.00</strong> USDT</span><button>充值 / 明细</button></div>
        <div>Price <span><em>1,700.00</em> MXN</span></div>
        <div><button><strong>125</strong></button><button>USD</button></div>
        <div><span style="display:block">192</span><span style="display:block">EGP</span></div>
      </main>`;
    });
    const nested=await until(s=>s.hits.length===2);
    assert.deepEqual(nested.hits,[{code:'USDT',amount:0},{code:'MXN',amount:1700}]);
    await page.locator('strong').first().hover();
    await sleep(150);
    assert.match((await inspect()).tip,/1 USDT ≈/);
    // An opaque dialog scrolls over unrelated text. Its stable prices must
    // stay attached in motion, at rest, and when returning to the start.
    await page.evaluate(()=>{
      document.body.innerHTML=`
      <style>
        #cart{position:fixed;top:90px;left:150px;background:white;width:500px;overflow:hidden;font:13px/1.5 system-ui;border:1px solid #ddd;border-radius:14px}
        #scroll{height:491px;padding:24px;overflow:auto;scrollbar-width:none}
        #cards{display:grid;grid-template-columns:1fr 1fr;gap:8px}
        #cart label{height:67px;display:grid;grid-template-columns:24px 1fr;grid-template-rows:20px 17px;gap:5px 0;border:1px solid #ddd;border-radius:9px;padding:12px}
        #cart input{grid-row:1/3;align-self:start}#cart small{font-size:11px;margin:0}
        #regions{display:flex;gap:6px}#regions button{width:82px;height:48px;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:2px;font:12px/18px system-ui;padding:0}
      </style>
      <div style="position:fixed;top:44px;left:0;font:16px/34px sans-serif">${'Background text '.repeat(500)}</div>
      <div id="cart" role="dialog"><h2 style="padding:16px;margin:0;border-bottom:1px solid #ddd">购买 CDK</h2>
       <div id="scroll"><div style="height:115px"></div>
       <div id="cards">${Array.from({length:6},(_,i)=>'<label><input type="radio" name="item"><span>产品 '+(i+1)+'</span><small>菲律宾 · '+(i+12)+'.24 USDT / 张</small></label>').join('')}</div>
       <div style="padding:8px 11px"><span>选择地区</span>
       <div id="regions">${['智利','瑞典','墨西哥','菲律宾'].map((country,i)=>'<button>'+country+'<small>'+(85+i)+'.50 USDT</small></button>').join('')}</div></div>
       <div style="height:360px"></div></div></div>`;
    });
    await until(s=>s.hits.length===10);
    await sleep(200);
    await page.screenshot({path:path.join(out,'scroll.png'),clip:{x:130,y:80,width:540,height:580}});
    const scrollTest=await sw.evaluate(async id=>(await chrome.scripting.executeScript({target:{tabId:id},func:async()=>{
      const root=Array.from(document.documentElement.children).map(e=>chrome.dom.openOrClosedShadowRoot(e)).find(r=>r?.querySelector('#marks'));
      const scroller=document.getElementById('scroll'),result=[];
      function read(){
        return Array.from(root.querySelectorAll('.tag'),e=>{
          const b=e.getBoundingClientRect();
          return [e.textContent,Math.round(b.x),Math.round(b.y+scroller.scrollTop),getComputedStyle(e).visibility];
        });
      }
      result.push(read());
      for(const y of [15,39,67,91,54,0]){
        scroller.scrollTop=y;
        await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
        result.push(read());
        await new Promise(done=>setTimeout(done,140));
        result.push(read());
      }
      return result;
    }}))[0].result,tabId);
    assert.equal(scrollTest[0].length,10,JSON.stringify(scrollTest[0]));
    for(const current of scrollTest.slice(1))assert.deepEqual(current,scrollTest[0]);
    console.log('PASS 10 dialog amounts at 6 scroll positions, during and after scrolling');
    // Unrelated layouts. There is no website-specific metadata in these examples.
    await page.evaluate(()=>{
      document.body.innerHTML=`<main style="padding:36px;font-family:Georgia,serif">
       <article style="background:#242538;color:#fff;padding:24px;border-radius:12px">
        <h1>Weekend stay</h1><div style="height:38px">€125.50</div>
        <div style="height:38px">E£ 192.98</div>
       </article>
       <table style="width:100%;background:white;margin:16px 0"><tr>
        <td>Monthly plan</td><td style="width:250px;padding:12px">USD 24.99</td><td style="width:250px">200 SEK</td>
       </tr></table>
       <button style="padding:0;width:54px;height:24px;text-align:center;font:12px Arial" id="tiny">$3.50</button>
       <button style="margin-left:12px;width:162px;padding:0;height:38px;text-align:center">20.00 USDT</button>
       <div style="padding:15px;margin-top:18px;background:#fff">￥999.00　2026-12-01　15%　200 points　<span aria-hidden="true">$333</span></div>
      </main>`;
    });
    await until(s=>s.hits.length===6);
    const foreignBefore=await positions();
    const foreign=await inspect();
    console.log('Adaptive',foreign);
    assert.equal(foreign.tags.length,5);
    assert.equal(foreign.bars,1);
    for(const rate of [6.6789,6.6798]){
      await sw.evaluate(async rate=>{
        const {book}=await chrome.storage.local.get('book');
        book.USDT={...book.USDT,rate};
        await chrome.storage.local.set({book});
      },rate);
      await sleep(200);
      const changed=await inspect();
      assert.ok(changed.tags.some(([t])=>t==='≈ ¥'+(rate===6.6789?'133.58':'133.60')),JSON.stringify(changed));
    }
    assert.ok(foreign.tags[0][2].includes('Georgia'));
    assert.notEqual(foreign.tags[0][1],foreign.tags[2][1]);
    await page.locator('#tiny').hover();
    await sleep(150);
    assert.match((await inspect()).tip,/^美元  ≈ ¥\d+\.\d{2}\n1 USD/);
    await page.screenshot({path:path.join(out,'adaptive.png'),clip:{x:0,y:0,width:960,height:430}});
    await page.keyboard.press('Escape');
    assert.ok(!(await inspect()).tip);
    await send({type:'set',on:false});
    assert.deepEqual(await positions(),foreignBefore);
    assert.deepEqual((await inspect()).tags,[]);
    await send({type:'set',on:true});
    await until(s=>s.hits.length===6);
    await page.setViewportSize({width:380,height:800});
    await sleep(250);
    const narrow=await positions();
    await send({type:'set',on:false});
    assert.deepEqual(await positions(),narrow);
    await send({type:'set',on:true});
    const popup=await openPanel();
    const loc=selector=>popup.locator(selector);
    await popup.waitForFunction(()=>document.querySelectorAll('#choices button').length>1);
    assert.equal(await loc('#active').getAttribute('aria-checked'),'true');
    await loc('#active').click();
    await popup.waitForSelector('#active[aria-checked=false]');
    assert.equal((await send({type:'state'})).active,false);
    await loc('#active').click();
    await popup.waitForSelector('#active[aria-checked=true]');
    assert.equal((await send({type:'list'})).active,true);
    await popup.bringToFront();
    const choose=async(id,query)=>{
      await loc(id).click();
      await loc('#search').fill(query);
      await loc('#search').press('Enter');
      await loc('#currencies').waitFor({state:'hidden'});
    };
    assert.ok((await loc('#website').boundingBox()).y<(await loc('#amount').boundingBox()).y);
    await page.bringToFront();
    await page.evaluate(()=>document.querySelector('main').insertAdjacentHTML('beforeend',
      '<section id="mixed"><p>CNY ¥120</p><p>JPY ¥1,230</p></section>'));
    await until(s=>s.hits.length===7&&s.hits.some(h=>h.code==='JPY'));
    await popup.bringToFront();
    await popup.waitForFunction(()=>document.querySelector('#choices button[value="JPY-1230"]'));
    await choose('#target','日本');
    assert.equal(await loc('#targetCode').innerText(),'JPY');
    assert.equal(await loc('#toCode').innerText(),'CNY');
    assert.equal(await loc('#choices button[value="JPY-1230"]').count(),0);
    assert.equal(await sw.evaluate(async()=>(await chrome.storage.local.get('settings')).settings.target),'JPY');
    await page.bringToFront();
    await until(s=>s.hits.length===7&&s.hits.some(h=>h.code==='CNY')&&!s.hits.some(h=>h.code==='JPY'));
    assert((await inspect()).tags.some(([t])=>t==='≈ JP¥3,341'));
    assert.equal((await inspect()).tags.filter(([t])=>t==='≈ JP¥2,400').length,1);
    await popup.bringToFront();
    await popup.waitForFunction(()=>document.querySelector('#choices button[value="CNY-120"]'));
    await loc('#picker').click();
    await loc('#choices button[value="CNY-120"]').click();
    assert.equal(await loc('#sum').inputValue(),'2,400');
    await page.bringToFront();
    await page.evaluate(()=>document.querySelector('#mixed').remove());
    await until(s=>s.hits.length===6);
    await popup.bringToFront();
    await choose('#toCurrency','人民币');
    await choose('#currency','EUR');
    await loc('#amount').fill('10');
    assert.equal(await loc('#sum').inputValue(),'70.10');
    await loc('#sum').fill('140.20');
    assert.equal(await loc('#amount').inputValue(),'20.00');
    // Keep both copy directions isolated from the system clipboard.
    await popup.evaluate(()=>Object.defineProperty(navigator,'clipboard',{
      value:{writeText:async value=>{window.copiedValue=value}}
    }));
    await loc('#copy').click();
    assert.equal(await popup.evaluate(()=>window.copiedValue),'20.00');
    await loc('#swap').click();
    assert.equal(await loc('#amount').inputValue(),'140.20');
    assert.equal(await loc('#code').innerText(),'CNY');
    assert.equal(await loc('#targetCode').innerText(),'JPY');
    await choose('#currency','美元');
    assert.equal(await loc('#code').innerText(),'USD');
    await loc('#amount').fill('100');
    await loc('#adjust').click();await loc('#customRate').fill('0.8');await loc('#apply').click();
    await loc('#edit').waitFor({state:'hidden'});
    assert.equal(await loc('#sum').inputValue(),'80.00');
    await loc('#swap').click();await loc('#amount').fill('8');
    assert.equal(await loc('#sum').inputValue(),'10.00');
    await loc('#adjust').click();await loc('#revert').click();
    await loc('#edit').waitFor({state:'hidden'});
    await loc('#swap').click();
    await choose('#toCurrency','CNY');
    await choose('#target','人民币');
    assert.equal(await loc('#targetCode').innerText(),'CNY');
    await loc('#amount').fill('85.46');
    await loc('#settingsBtn').click();
    for(const [code,price] of [['USD','7'],['USDT','7.2']]){
      await loc('[data-code='+code+']').click();
      await loc('#customRate').fill(price);await loc('#apply').click();
      await popup.waitForSelector('#prefs:not([hidden])');
    }
    await loc('#back').click();
    assert.equal(await loc('#sum').inputValue(),'598.22');
    await choose('#currency','USDT');
    assert.equal(await loc('#sum').inputValue(),'615.31');
    assert.match(await loc('#rate').innerText(),/1 USDT ≈ ¥7.2/);
    await choose('#currency','MXN');
    await loc('#amount').fill('1700');
    const shot=async name=>{
      await sleep(240);
      await loc('body').screenshot({path:path.join(out,name+'.png')});
    };
    await shot('popup');
    await choose('#currency','USD');
    await loc('#amount').fill('100');
    await shot('manual');
    await loc('#copy').click();
    await popup.waitForSelector('#copy .check-ico:visible');
    assert.equal(await popup.evaluate(()=>window.copiedValue),'700.00');
    assert(!await loc('#copy .copy-ico').isVisible());
    await popup.waitForSelector('#copy .copy-ico:visible');
    assert(!await loc('#copy .check-ico').isVisible());
    await choose('#currency','USDT');
    await loc('#adjust').click();await loc('#customRate').fill('7.32');await loc('#apply').click();
    await loc('#edit').waitFor({state:'hidden'});
    for(const [input,result] of [['1234567.89','9,037,036.95'],['100000','732,000.00'],
      ['999999999999.999999999999999999','7,320,000,000,000.00'],['1 920','14,054.40'],['3.85','28.18']]){
      await loc('#amount').fill(input);
      assert.equal(await loc('#sum').inputValue(),result);
      for(const id of ['#sum','#amount','.calc-bar']){
        const sizes=await loc(id).evaluate(el=>[el.scrollWidth,el.clientWidth]);
        assert(sizes[0]<=sizes[1]+1,input+' clipped in '+id+' '+sizes);
      }
      if(input==='1234567.89'){
        await shot('large');
        await loc('#copy').click();
        assert.equal(await popup.evaluate(()=>window.copiedValue),'9037036.95');
      }
      if(input==='3.85')assert.equal(await loc('.money-row').first().evaluate(e=>e.offsetHeight),49);
    }
    await loc('#amount').fill('1 92');
    assert(!await loc('#copy').isVisible());
    await sw.evaluate(async()=>{
      const {book}=await chrome.storage.local.get('book');
      book.PHP={rate:.124,source:'ExchangeRate-API 日价',daily:true,time:Date.now()};
      await chrome.storage.local.set({book});
    });
    await choose('#currency','PHP');
    await loc('#dailyCredit').waitFor({state:'visible'});
    assert.equal(await loc('#dailyCredit').getAttribute('href'),'https://www.exchangerate-api.com');
    await choose('#currency','USDT');
    assert(!await loc('#dailyCredit').isVisible());
    await loc('#adjust').click();await loc('#customRate').fill('7.2');await loc('#apply').click();
    await loc('#edit').waitFor({state:'hidden'});
    await choose('#currency','MXN');
    await loc('#amount').fill('1700');
    await loc('#settingsBtn').click();await shot('settings');
    await popup.emulateMedia({colorScheme:'dark'});await shot('dark');
    await loc('#back').click();
    assert.equal(await loc('#amount').inputValue(),'1700');
    await popup.emulateMedia({colorScheme:'light'});
    await choose('#currency','USDT');
    await loc('#amount').fill('0.000000000000000001');
    assert.equal(await loc('#sum').inputValue(),'< ¥0.01');assert(!await loc('#copy').isVisible());
    await loc('#amount').fill('0');assert.equal(await loc('#sum').inputValue(),'0.00');
    await loc('#amount').fill('12.24');
    await loc('#adjust').click();await loc('#customRate').fill('0');await loc('#apply').click();
    assert(await loc('#edit').isVisible());
    await loc('#revert').click();await loc('#edit').waitFor({state:'hidden'});
    const changeUSDT=async mode=>sw.evaluate(async mode=>{
      const {book}=await chrome.storage.local.get('book');
      book.USDT={rate:6.6785,source:'测试报价',time:Date.now()-(mode==='expired'?86400001:0),failed:mode==='failure'};
      await chrome.storage.local.set({book});
    },mode);
    await changeUSDT('failure');await popup.waitForSelector('#source.old');await shot('stale');
    assert.equal(await loc('#sum').inputValue(),'81.74');
    await changeUSDT('expired');await popup.waitForSelector('#copy[hidden]',{state:'attached'});
    assert.equal(await loc('#sum').inputValue(),'—');assert(await loc('#retry').isVisible());await shot('expired');
    await loc('#adjust').click();await loc('#customRate').fill('7.2');await loc('#apply').click();
    await loc('#edit').waitFor({state:'hidden'});
    assert.equal(await loc('#sum').inputValue(),'88.13');
    await changeUSDT('good');await sleep(220);
    assert.equal(await loc('#sum').inputValue(),'88.13');
    await loc('#settingsBtn').click();
    await loc('#hover').selectOption('hover');await sleep(250);
    await loc('#dollar').selectOption('CAD');await sleep(250);
    await loc('#side').selectOption('left');await sleep(250);
    await loc('#back').click();await page.bringToFront();await sleep(350);
    assert((await part('#ball')).x<50);
    assert.equal((await inspect()).tags.length,0);
    assert((await send({type:'state'})).hits.some(h=>h.code==='CAD'&&h.amount===3.5));
    await page.setViewportSize({width:960,height:1020});
    await page.evaluate(()=>document.body.innerHTML='<button style="height:90px;width:270px">0.000000000000000001 USDT</button>');
    await until(s=>s.hits.length===1);
    assert.equal((await send({type:'state'})).hits[0].amount,'0.000000000000000001');
    await page.locator('button').hover();await sleep(180);
    assert.match((await inspect()).tip,/< ¥0.01/);
    await send({type:'set',on:false});
    await popup.evaluate(()=>{chrome.permissions.request=async()=>{throw Error('already authorized')}});
    await loc('#auto').click();await popup.waitForSelector('#auto[aria-checked=true]');
    assert.equal((await send({type:'state'})).active,false);
    const snapshot=await popup.evaluate(async()=>{
      const version=chrome.runtime.getManifest().version;
      await rememberSites(version);
      return (await chrome.storage.local.get('reloadSites')).reloadSites;
    });
    assert.deepEqual(snapshot.sites,['https://open.er-api.com/*']);
    assert.deepEqual(await sw.evaluate(()=>chrome.storage.local.get('autoSites')),{autoSites:snapshot.sites});
    // An ordinary update can lose scripts without a popup reload snapshot.
    const repaired=await sw.evaluate(async()=>{
      await chrome.storage.local.remove('reloadSites');
      await chrome.scripting.unregisterContentScripts();
      await chrome.storage.local.set({autoSites:['https://open.er-api.com/*','https://no-grant.invalid/*','https://*/*','https://[bad/*']});
      await Promise.all([syncAutoSites(),syncAutoSites()]);
      return [(await chrome.scripting.getRegisteredContentScripts()).map(r=>r.matches),await chrome.storage.local.get('autoSites')];
    });
    assert.deepEqual(repaired,[[snapshot.sites],{autoSites:snapshot.sites}]);
    const revoked=await sw.evaluate(async sites=>{
      await syncAutoSites(null,sites);
      await syncAutoSites(); // a retained grant alone must never undo revocation
      return [await chrome.scripting.getRegisteredContentScripts(),await chrome.storage.local.get('autoSites')];
    },snapshot.sites);
    assert.deepEqual(revoked,[[],{autoSites:[]}]);
    const restored=await sw.evaluate(async record=>{
      await chrome.scripting.unregisterContentScripts();
      await chrome.storage.local.remove('autoSites');
      record.sites.push('https://no-grant.invalid/*','https://*/*');
      await chrome.storage.local.set({reloadSites:record});
      await syncAutoSites();
      await syncAutoSites();
      return [(await chrome.scripting.getRegisteredContentScripts()).map(row=>row.matches),
        await chrome.storage.local.get('reloadSites')];
    },snapshot);
    assert.deepEqual(restored,[[['https://open.er-api.com/*']],{}]);
    console.log('PASS local reload restores only previous sites with retained exact grants');
    await popup.close();await page.reload();await sleep(500);
    assert((await send({type:'state'})).active);
    const autoPanel=await openPanel();
    await autoPanel.bringToFront();
    await autoPanel.locator('#settingsBtn').click();
    await autoPanel.locator('#prefs').evaluate(async el=>{await Promise.all(el.getAnimations().map(a=>a.finished))});
    await autoPanel.locator('#sites button').click();
    await autoPanel.waitForFunction(()=>document.getElementById('auto').getAttribute('aria-checked')==='false');
    await sw.evaluate(()=>syncAutoSites());
    assert.deepEqual(await sw.evaluate(()=>chrome.storage.local.get('autoSites')),{autoSites:[]});
    assert.equal(await sw.evaluate(async()=> (await chrome.scripting.getRegisteredContentScripts()).length),0);
    assert((await send({type:'state'})).active);
    assert(!await autoPanel.locator('#grantedGroup').isVisible(),'ignore fixed rate hosts');
    // Present the fixture grant as optional in the UI only. The worker still
    // validates the actual grant, and the test requests no new site access.
    await autoPanel.evaluate(async()=>{
      const manifest=chrome.runtime.getManifest();
      chrome.runtime.getManifest=()=>({...manifest,host_permissions:manifest.host_permissions.filter(p=>p!=='https://open.er-api.com/*')});
      chrome.permissions.request=async()=>{throw Error('must not request a new grant')};
      await syncSites();
    });
    assert.equal(await autoPanel.locator('#grantedSites .site-origin').innerText(),'https://open.er-api.com');
    assert.equal(await sw.evaluate(async()=> (await chrome.scripting.getRegisteredContentScripts()).length),0);
    await autoPanel.locator('#grantedSites button').click();
    await autoPanel.waitForSelector('#auto[aria-checked=true]',{state:'attached'});
    assert(!await autoPanel.locator('#grantedGroup').isVisible());
    await autoPanel.locator('#sites button').click();
    await autoPanel.waitForSelector('#auto[aria-checked=false]',{state:'attached'});
    await autoPanel.close();await page.reload();await sleep(500);
    assert.equal(await sw.evaluate(id=>chrome.tabs.sendMessage(id,{type:'state'}).catch(()=>null),tabId),null);
    const restricted=await ctx.newPage();await restricted.goto(popupURL);
    await restricted.waitForSelector('#notice:not(:empty)');
    assert(!await restricted.locator('#website').isVisible());
    await restricted.locator('#amount').fill('15');assert.equal(await restricted.locator('#sum').inputValue(),'105.00');
    console.log('PASS stale/expired, manual override, 18 decimals, preferences, registered origin lifecycle and restricted page');
    assert.deepEqual(errors,[]);
    console.log('PASS original page, independent quotes, visible only, dynamic, toggle, manual and calculator');
  }finally{await ctx.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
