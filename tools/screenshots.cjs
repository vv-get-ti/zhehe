// Render real extension labels on an offline, fictional price list.
const {chromium}=require('playwright');
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const ext=path.resolve(__dirname,'../extension'),out=path.resolve(__dirname,'../docs/images');
fs.mkdirSync(out,{recursive:true});
(async()=>{
  const ctx=await chromium.launchPersistentContext('',{headless:true,channel:'chromium',
    args:['--disable-extensions-except='+ext,'--load-extension='+ext],viewport:{width:906,height:306},deviceScaleFactor:1.5});
  try{
    const sw=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker',{timeout:12000});
    const page=ctx.pages()[0],url='https://open.er-api.com/__local_zhehe_demo__';
    await page.route('**/*',route=>route.request().url()===url?route.fulfill({contentType:'text/html; charset=utf-8',body:`<!doctype html>
    <meta charset="utf-8"><style>
    *{box-sizing:border-box}body{margin:0;padding:32px 54px;font:15px 'Microsoft YaHei',system-ui;color:#142747;background:linear-gradient(112deg,#edf3ff,#f5faf9)}
    header,footer{display:flex;align-items:center;justify-content:space-between}
    header{font-size:22px;font-weight:650;letter-spacing:.3px}small{color:#235fa6;font:600 14px system-ui}
    main{display:flex;gap:12px;margin:19px 0 20px}
    article{flex:1;background:#fff;border-radius:14px;padding:20px 16px;height:142px;border:1px solid #dce5f2}
    div{font-size:14px;color:#526987;margin-bottom:13px}strong{font:600 22px/32px 'Segoe UI',sans-serif;display:block}
    footer{font-size:13px;color:#4a6383}
    </style><header>同一款月度订阅，哪家更便宜？<small>折合　/　模拟报价</small></header>
    <main><article><div>渠道 A · 美元</div><strong>$20</strong></article>
    <article><div>渠道 B · 泰达币</div><strong>19.8 USDT</strong></article>
    <article><div>渠道 C · 菲律宾比索</div><strong>1,155 PHP</strong></article></main>
    <footer><span>* 美元买入价 7.20　·　泰达币买入价 7.32　·　菲律宾比索使用参考价</span><span>未计额外费用</span></footer>`}):route.abort());
    await page.goto(url);
    const tabId=await sw.evaluate(async url=>{
      const [tab]=await chrome.tabs.query({url});
      const book=Object.fromEntries(Object.entries({USD:7.1,USDT:7.1,PHP:.124}).map(([k,rate])=>[k,{rate,time:Date.now(),source:'示例报价'}]));
      await chrome.storage.local.set({book,attempt:Date.now(),settings:{manual:{USD:7.2,USDT:7.32}}});
      await chrome.scripting.executeScript({target:{tabId:tab.id},files:['core.js','page.js']});
      return tab.id;
    },url);
    let tags=[];
    for(let i=0;i<40&&tags.length<3;i++){
      await page.waitForTimeout(100);
      tags=await sw.evaluate(async id=>(await chrome.scripting.executeScript({target:{tabId:id},func:()=>{
        const marks=Array.from(document.documentElement.children).map(e=>chrome.dom.openOrClosedShadowRoot(e)?.querySelector('#marks')).find(Boolean);
        return Array.from(marks.querySelectorAll('.tag'),e=>e.textContent);
      }}))[0].result,tabId);
    }
    assert.deepEqual(tags,['≈ ¥144.00 *','≈ ¥144.94 *','≈ ¥143.22']);
    await page.screenshot({path:path.join(out,'prices.png')});
    const popup=await ctx.newPage();
    popup.setDefaultTimeout(6000);
    await popup.setViewportSize({width:308,height:600});
    await page.bringToFront();
    await popup.goto('chrome-extension://'+new URL(sw.url()).host+'/popup.html');
    await popup.waitForSelector('#active[aria-checked=true]');
    await popup.bringToFront();
    await popup.locator('#picker').click();
    await popup.locator('#choices button').nth(1).click();
    assert.equal(await popup.locator('#sum').inputValue(),'144.94');
    await popup.locator('#amount').blur();
    const shot=async name=>{
      await popup.waitForTimeout(350);
      await popup.locator('body').screenshot({path:path.join(out,name+'.png')});
    };
    await shot('popup');
    await popup.locator('#settingsBtn').click();
    await popup.locator('#back').blur();
    await shot('settings');
    console.log('PASS synthetic prices, page picker and settings');
  }finally{await ctx.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
