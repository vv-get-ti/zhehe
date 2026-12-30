const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const ext=path.resolve(__dirname,'../extension');
(async()=>{
  const ctx=await chromium.launchPersistentContext('',{headless:true,channel:'chromium',deviceScaleFactor:process.env.PANEL_DIR?2:1,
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
    async function until(ready){
      let state;
      for(let i=0;i<30;i++){
        state=await read();
        if(ready(state))return state;
        await page.waitForTimeout(80);
      }
      assert.fail('Checkout did not settle: '+JSON.stringify(state));
    }
    async function check(amount,value){
      const state=await until(s=>s.hits.some(x=>x.amount===amount));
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
    await sw.evaluate(()=>chrome.storage.local.set({book:{USD:{rate:6.67773,time:Date.now(),source:'Fixture'}},settings:{}}));
    await page.evaluate(()=>{
      document.body.innerHTML=`<style>
        main{box-sizing:border-box;width:432px;padding:0;border:0;font:20px Arial}
        .fee{height:46px;display:flex;align-items:center;justify-content:space-between;box-sizing:border-box}
        .fee:first-child{border-bottom:1px solid #ccc}
        .fee:last-child{height:34px;padding-top:12px}
        .fee b{display:flex;gap:4px;align-items:baseline}
        .fee small{font-size:15px}
      </style><main role="button">
        <div class="fee"><span>开卡费</span><b>0.30<small>USD</small></b></div>
        <div class="fee"><span>最低开卡金额</span><b>5.00<small>USD</small></b></div>
      </main>`;
    });
    const original=await layout();
    const fees=await read();
    assert.deepEqual(fees.hits,[{code:'USD',amount:.3},{code:'USD',amount:5}]);
    assert.deepEqual(fees.tags.map(t=>t.text),['≈ ¥2.00','≈ ¥33.39']);
    assert.equal(fees.tags.length,2);
    const [first,second]=fees.tags.map(t=>t.box);
    const prices=await page.locator('.fee b').evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().toJSON()));
    for(const [i,box] of [first,second].entries()){
      assert.ok(box.right<=prices[i].left-4,'reference must precede the original amount');
      assert.ok(Math.abs(box.top+box.height/2-prices[i].top-prices[i].height/2)<3,'reference must stay on its row');
    }
    assert.ok(Math.abs(first.right-second.right)<1,'reference prices must share a right edge');
    assert.deepEqual(await layout(),original);
    if(process.env.FEES_SHOT)await page.screenshot({path:process.env.FEES_SHOT,clip:{x:8,y:8,width:485,height:136}});
    await page.locator('.fee b').last().evaluate(el=>el.firstChild.data='15.00');
    const changed=await read();
    assert.equal(changed.tags.length,2);
    assert.equal(changed.tags[0].box.right,changed.tags[1].box.right);
    await page.locator('main').evaluate(el=>el.style.width='230px');
    assert.equal((await read()).tags.length,0,'no mixed placement when the column cannot fit');
    console.log('PASS grouped fee alignment, no change to page layout, narrow fallback');
    await page.setViewportSize({width:1220,height:440});
    await sw.evaluate(async()=>{
      const rates={PHP:.10386,EGP:.12397,CLP:.006566,USD:6.67773,JPY:.041036,SGD:5.14,GBP:8.53,SEK:.63594,MXN:.3361,TZS:.002376};
      const book=Object.fromEntries(Object.entries(rates).map(([code,rate])=>[code,{rate,time:Date.now(),source:'测试报价'}]));
      await chrome.storage.local.set({book,settings:{}});
    });
    await page.evaluate(()=>{
      const entries=[
        ['菲律宾 PH','PHP ₱5,794.64'],['埃及 EG','EGP E£4,736.84'],['智利 CL','CLP CL$86,365'],
        ['美国 US','USD $100.00'],['日本 JP','<span>JPY</span><span>¥15,273</span>'],
        ['新加坡 SG','SGD S$126.61'],['英国 GB','GBP £74.17'],['瑞典 SE','SEK 896.00'],
        ['墨西哥 MX','MXN MX$1,700.00'],['坦桑尼亚 TZ','TZS 258,389.83']
      ];
      document.body.innerHTML=`<style>
        main{border:0;padding:0;width:auto;display:grid;grid-template-columns:repeat(5,210px);gap:16px}
        button{background:#f1f5f9;color:#1b2a43;border:1px solid #d4deef;border-radius:12px;height:85px;
          padding:10px 18px;font:16px/24px system-ui;text-align:left}
        button div{display:flex;gap:4px;color:#566883}
        button:focus{outline:2px solid #0766ff}
      </style><main>`+entries.map(([name,price])=>'<button><b>'+name+'</b><div>'+price+'</div></button>').join('')+'</main>';
    });
    const regions=await read();
    assert.deepEqual(regions.hits.map(h=>h.code),['PHP','EGP','CLP','USD','JPY','SGD','GBP','SEK','MXN','TZS']);
    assert.deepEqual(regions.hits.map(h=>h.amount),[5794.64,4736.84,86365,100,15273,126.61,74.17,896,1700,258389.83]);
    assert.equal(regions.tags.length,10);
    for(const button of await page.locator('button').all()){
      const b=await button.boundingBox();
      const labels=regions.tags.filter(({box})=>box.left>=b.x&&box.right<=b.x+b.width&&
        box.top>=b.y&&box.bottom<=b.y+b.height+2);
      assert.equal(labels.length,1);
      const line=await button.locator('div').boundingBox();
      assert.ok(Math.abs(labels[0].box.left-line.x)<2,'reference should align with the full price line: '+await button.innerText());
    }
    await page.locator('button').nth(2).click();
    assert.equal(await page.locator('button:focus').count(),1);
    await page.mouse.move(0,0);
    if(process.env.REGIONS_SHOT)await page.screenshot({path:process.env.REGIONS_SHOT,clip:{x:12,y:12,width:1150,height:226}});
    console.log('PASS 10 country prices, each with one visible conversion inside its own button');
    const panel=await ctx.newPage();
    panel.setDefaultTimeout(4500);
    await panel.setViewportSize({width:308,height:600});
    const openPopup=async()=>{
      await page.bringToFront();
      await panel.goto(new URL('popup.html',sw.url()).href);
      await panel.waitForSelector('#active:enabled');
      await panel.bringToFront();
    };
    await openPopup();
    const loc=s=>panel.locator(s);
    const top=await loc('#amount').boundingBox();
    const shot=async name=>{
      await panel.mouse.move(1,1);
      if(process.env.PANEL_DIR)await loc('body').screenshot({path:path.join(process.env.PANEL_DIR,name+'.png'),animations:'disabled'});
    };
    const checkInline=async()=>{
      for(const selector of ['#amount','#sum','#active','#rate']){
        assert.ok(await loc(selector).evaluate(e=>{
          const b=e.getBoundingClientRect();
          return b.width>0&&b.bottom<=innerHeight&&e.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));
        }),selector+' must stay visible and usable');
      }
      assert.ok(await panel.evaluate(()=>document.body.scrollWidth<=308&&document.body.scrollHeight<=600));
    };
    for(const colorScheme of ['light','dark']){
      await panel.emulateMedia({colorScheme});
      await loc('#amount').blur();
      await shot('home-'+colorScheme);
      await loc('#currency').click();await checkInline();
      assert.equal(await loc('#currency').getAttribute('aria-expanded'),'true');
      await shot('coins-'+colorScheme);
      await loc('#search').fill('日本');await loc('#search').press('Escape');
      assert.equal(await loc('#code').innerText(),'USD');
      await loc('#picker').click();await checkInline();
      assert.equal(await loc('#choices button').count(),10);
      assert.deepEqual(await loc('#amount').boundingBox(),top);
      await shot('prices-'+colorScheme);
      await loc('#picker').click();
      await loc('#adjust').click();await checkInline();await shot('edit-'+colorScheme);
      await loc('#cancel').click();
    }
    await loc('#picker').click();
    await loc('#choices button[value="JPY-15273"]').click();
    assert.equal(await loc('#amount').inputValue(),'15273');
    assert.equal(await loc('#sum').inputValue(),'626.74');
    await loc('#toCurrency').click();await checkInline();
    await loc('#pins button[value="USD"]').click();
    assert.equal(await loc('#toCode').innerText(),'USD');
    assert.equal(await loc('#amount').inputValue(),'15273');
    await panel.close();await page.bringToFront();
    console.log('PASS inline currency, price and rate controls with both amounts accessible');
    await sw.evaluate(()=>chrome.storage.local.set({settings:{manual:{JPY:0.05,USD:7}}}));
    await page.evaluate(()=>{
      document.body.innerHTML=`<style>
        .row{display:flex;align-items:center;justify-content:space-between;width:276px;height:45px;padding:0 12px}
        .row small{font-size:13px}
      </style>
      <div class="row" role="link">ETH → JPY <small>¥15,273</small></div>
      <div class="row"><span>JPY</span><small>￥2,000</small></div>
      <div class="row">USD → CNY <small>¥500</small></div>
      <div class="row">JPY → USD <small>¥800</small></div>
      <div class="row">From Japan <small>¥120</small></div>
      <div class="row"><span style="visibility:hidden">JPY</span><small>¥900</small></div>
      <div class="row"><span>JPY</span><button>¥320</button></div>
      <div class="row" style="flex-direction:column"><span>JPY</span><small>¥750</small></div>`;
    });
    const routed=await read();
    assert.deepEqual(routed.hits,[{code:'JPY',amount:15273},{code:'JPY',amount:2000}]);
    assert.deepEqual(routed.tags.map(t=>t.text),['≈ ¥763.65 *','≈ ¥100.00 *']);
    await sw.evaluate(()=>chrome.storage.local.set({settings:{target:'JPY',manual:{JPY:0.05,USD:7}}}));
    assert.deepEqual((await until(s=>s.hits.some(h=>h.code==='CNY'))).hits,[{code:'CNY',amount:500}]);
    console.log('PASS labelled yen and yuan, no guessing across controls or ambiguous symbols');
    await sw.evaluate(()=>chrome.storage.local.set({settings:{manual:{USD:7}}}));
    await page.evaluate(()=>{
      document.body.innerHTML=`<style>
        main{padding:0;border:0;width:100%;display:grid;grid-template-columns:2fr 1fr 1fr;gap:12px}
        article{display:grid;justify-items:center;align-content:center;height:190px;position:relative}
        .price{width:131px;padding:18px 0 0;text-align:center;font:17px/22px Arial}
        aside{position:absolute;top:50%;height:32px;width:80px;background:#ddd}
      </style><main>
      <article><div class="price"><span>$129.00</span></div></article>
      <article><div style="width:100%" class="price"><span>$79.00</span></div></article>
      <article><div class="price"><span>$149.00</span></div>
        <aside style="right:0"></aside><aside style="left:0"></aside></article>
      </main>`;
    });
    const gridBefore=await layout();
    const grid=await read();
    assert.deepEqual(grid.hits.map(h=>h.amount),[129,79,149]);
    assert.deepEqual(grid.tags.map(t=>t.text),['≈ ¥903.00 *','≈ ¥553.00 *']);
    const gridPrices=await page.locator('.price span').evaluateAll(nodes=>nodes.map(e=>e.getBoundingClientRect().toJSON()));
    for(const [i,t] of grid.tags.entries()){
      assert.ok(t.box.left>=gridPrices[i].right+4);
      assert.ok(Math.abs(t.box.top+t.box.height/2-gridPrices[i].top-gridPrices[i].height/2)<2);
    }
    assert.deepEqual(await layout(),gridBefore);
    console.log('PASS centered grid prices use empty space, never cover siblings');
    // A compact edit button occupies only part of a right-aligned price cell.
    await sw.evaluate(()=>chrome.storage.local.set({settings:{},book:{
      USDT:{rate:6.6600264,time:Date.now(),source:'Fixture'}
    }}));
    await page.evaluate(()=>{
      document.body.innerHTML=`<style>
        main{padding:0;width:fit-content;overflow:hidden}
        table{border-spacing:0;font:12.5px/1.5 system-ui;font-variant-numeric:tabular-nums}
        td,th{box-sizing:border-box;padding:8px 14px;text-align:right;border-bottom:1px solid #ddd}
        th{background:#fafafa;font-weight:400}
        td{height:51px}
        td button{display:inline-flex;align-items:center;font:inherit;font-weight:500;height:34px;
          padding:0 8px;margin:-4px -8px;border:1px solid transparent;background:none}
        td strong{display:block;font:inherit;font-weight:700}
        td span{color:#006d2c}
      </style><main><table>
        <tr><th style="width:176px">我的进货价</th><th style="width:186px">下级售价</th><th style="width:170px">单张差价</th></tr>
        <tr><td>3.85 USDT</td><td><button><strong>3.94 USDT</strong></button></td><td><button><span>+0.09 USDT</span></button></td></tr>
        <tr><td>86.26 USDT</td><td><button><strong>88.08 USDT</strong></button></td><td><button><span>+1.82 USDT</span></button></td></tr>
      </table></main>`;
    });
    const tableBefore=await layout();
    const table=await read();
    if(process.env.TABLE_SHOT)await page.locator('main').screenshot({path:process.env.TABLE_SHOT});
    assert.deepEqual(table.hits.map(h=>h.amount),[3.85,3.94,.09,86.26,88.08,1.82]);
    assert.deepEqual(table.tags.map(t=>t.text),['25.64','26.24','0.60','574.49','586.62','12.12'].map(v=>'≈ ¥'+v));
    const cells=await page.locator('td').evaluateAll(nodes=>nodes.map(el=>{
      const range=new Range();
      range.selectNodeContents(el.querySelector('strong,span')||el);
      return {cell:el.getBoundingClientRect().toJSON(),text:range.getBoundingClientRect().toJSON()};
    }));
    for(const [i,{box}] of table.tags.entries()){
      const {cell,text}=cells[i];
      assert.ok(box.left>=cell.left&&box.right<=cell.right&&box.top>=text.bottom&&box.bottom<=cell.bottom);
      assert.ok(Math.abs(box.top-table.tags[i-i%3].box.top)<2,'align references under each row of prices');
    }
    assert.deepEqual(await layout(),tableBefore);
    await page.locator('td button').first().click();
    assert.equal(await page.locator('td button:focus').count(),1);
    await page.locator('td strong').first().evaluate(el=>el.textContent='8.30 USDT');
    const edited=await read();
    assert.equal(edited.tags[1].text,'≈ ¥55.28');
    assert.equal(edited.tags.length,6);
    // A storage write can finish before the content script paints the next frame.
    await sw.evaluate(()=>chrome.storage.local.set({settings:{hover:true}}));
    const hover=await until(s=>s.tags.length===0);
    assert.deepEqual(hover.hits,edited.hits);
    assert.deepEqual(hover.tags,[]);
    await sw.evaluate(()=>chrome.storage.local.set({settings:{}}));
    const restored=await until(s=>s.tags.length===edited.tags.length);
    assert.deepEqual(restored,edited);
    await page.evaluate(()=>{
      document.querySelector('main').innerHTML=`
        <table><tr><td style="width:190px"><button><strong>3.94 USDT</strong></button><button>编辑</button></td></tr></table>
        <table><tr><td style="height:28px;padding:0"><button style="height:24px;margin:0"><span>+0.09 USDT</span></button></td></tr></table>`;
    });
    const tight=await read();
    assert.deepEqual(tight.hits.map(h=>h.amount),[3.94,.09]);
    assert.deepEqual(tight.tags,[],'do not borrow space from a second action or outside the cell');
    console.log('PASS editable prices and signed differences, layout, focus, price update, hover-only and tight cells');
  }finally{await ctx.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
