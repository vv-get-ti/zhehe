const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const ext=process.env.ZHEHE_VERIFY_DIR||path.resolve(__dirname,'../extension');
const url='https://open.er-api.com/__local_layout__';
const button='<button><strong>3.94 USDT</strong></button>';
const cell=html=>'<table><tr><td class="space">'+html+'</td></tr></table>';
const cases={
  plain:cell('<strong>3.94 USDT</strong>'),
  button:cell(button),
  role:cell('<span role="button"><strong>3.94 USDT</strong></span>'),
  nested:cell('<div><div>'+button+'</div></div>'),
  link:cell('<a href="#edit"><strong>3.94 USDT</strong></a>'),
  gridcell:'<div class="space" role="gridcell">'+button+'</div>',
  flex:'<div class="space flex">'+button+'</div>',
  multiple:cell('<button>编辑</button>'+button),
  shallow:cell(button),
  grid:'<div class="space grid"><div>'+button+'</div></div>',
  card:'<article class="space"><div><label><strong>3.94 USDT</strong></label></div></article>',
  narrow:cell(button),
  blocked:'<div class="space flex">'+button+'<img alt=""></div>',
  clipped:'<div class="space flex"><div style="overflow:hidden">'+button+'</div></div>',
  inline:'<p class="space"><strong>3.94 USDT</strong></p>'
};
const fallback=['multiple','narrow','blocked','clipped'];
const fixture=`<!doctype html><meta charset="utf-8"><style>
  *{box-sizing:border-box}body{margin:16px;font:12.5px/1.5 system-ui;color:#151515}
  section{margin-bottom:5px;position:relative;width:fit-content}table{border-spacing:0}
  .space{width:186px;height:51px;text-align:right;padding:8px 14px;position:relative;background:#fafafa;margin:0}
  button,[role=button],a,label{display:inline-flex;align-items:center;font:inherit;padding:0 8px;
    border:1px solid transparent;margin:-4px -8px;height:34px;background:none;color:inherit}
  .flex{display:flex;align-items:center;justify-content:end}
  .grid{display:grid;place-items:center}
  #card article{padding-top:13px;text-align:center}
  #shallow td,#narrow td,#blocked .space,#clipped .space{height:34px;padding-block:0}
  #narrow td{width:96px}
  #blocked img{position:absolute;inset:0 auto 0 0;width:100px;height:34px;background:#eee}
  #inline p{text-align:left}
</style>`+Object.entries(cases).map(([id,html])=>'<section id="'+id+'">'+html+'</section>').join('');

async function check(width,deviceScaleFactor){
  const ctx=await chromium.launchPersistentContext('',{headless:true,channel:'chromium',deviceScaleFactor,
    args:['--disable-extensions-except='+ext,'--load-extension='+ext],viewport:{width,height:1040}});
  try{
    const sw=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker');
    const page=ctx.pages()[0];
    await page.route(url,r=>r.fulfill({body:fixture,contentType:'text/html; charset=utf-8'}));
    await page.goto(url);
    const layout=()=>page.locator('section *').evaluateAll(els=>els.map(el=>[el.textContent,el.getBoundingClientRect().toJSON()]));
    const before=await layout();
    const id=await sw.evaluate(async url=>{
      const [tab]=await chrome.tabs.query({url});
      await chrome.storage.local.set({attempt:Date.now(),settings:{},book:{USDT:{rate:6.6600264,time:Date.now(),source:'Test'}}});
      await chrome.scripting.executeScript({target:{tabId:tab.id},files:['core.js','page.js']});
      return tab.id;
    },url);
    const read=()=>sw.evaluate(async id=>{
      const state=await chrome.tabs.sendMessage(id,{type:'state',layout:true});
      const [{result}]=await chrome.scripting.executeScript({target:{tabId:id},func:()=>{
        const root=Array.from(document.documentElement.children).map(e=>chrome.dom.openOrClosedShadowRoot(e)).find(r=>r?.querySelector('#marks'));
        const marks=Array.from(root.querySelectorAll('.tag,.bar'),el=>({
          type:el.className,text:el.textContent,box:el.getBoundingClientRect().toJSON()
        })).filter(m=>m.box.width);
        const rows=Array.from(document.querySelectorAll('section'),row=>{
          const area=(row.matches('.space')?row:row.querySelector('.space')).getBoundingClientRect().toJSON();
          const range=new Range();
          range.selectNodeContents(row.querySelector('strong'));
          const price=range.getBoundingClientRect().toJSON();
          return {id:row.id,area,price,marks:marks.filter(({box:b})=>b.top>=area.top&&b.top<area.bottom)};
        });
        return {rows,marks:marks.length};
      }});
      return {...state,...result};
    },id);
    const sample=await read();
    const direct=sample.rows.filter(r=>r.marks.some(m=>m.type==='tag')).map(r=>r.id);
    console.log(width,deviceScaleFactor,direct.length+'/'+sample.count,direct.join(', '),sample.layout);
    assert.equal(sample.count,Object.keys(cases).length);
    assert.equal(sample.marks,sample.count);
    assert.deepEqual(direct,Object.keys(cases).filter(k=>!fallback.includes(k)));
    for(const {id,area,price,marks} of sample.rows){
      assert.equal(marks.length,1,id);
      const [{type,text,box:b}]=marks;
      if(fallback.includes(id)){assert.equal(type,'bar',id);continue}
      assert.equal(text,'≈ ¥26.24',id);
      assert.ok(b.left>=area.left&&b.right<=area.right&&b.top>=area.top&&b.bottom<=area.bottom,id);
      if(id==='shallow')assert.ok(b.right<price.left,id);
      else if(id==='inline')assert.ok(b.left>price.right,id);
      else assert.ok(b.top>=price.bottom&&Math.abs(b.left-price.left)<2,id);
    }
    const {eligible,shown,reasons}=sample.layout;
    assert.equal(eligible,sample.count);
    assert.equal(sample.layout.coverage,shown/eligible);
    assert.equal(shown,direct.length);
    assert.equal(Object.values(reasons).reduce((a,b)=>a+b,0),fallback.length);
    assert.ok(reasons.occupied&&reasons.clipped&&reasons.boundary&&reasons.space);
    assert.deepEqual(await layout(),before);
    await page.locator('#link a').click();
    assert.ok(page.url().endsWith('#edit'));
    await page.locator('#nested button').click();
    assert.equal(await page.locator('#nested button:focus').count(),1);
    await page.mouse.move(0,0);
    await page.evaluate(()=>{
      document.querySelector('#nested strong').textContent='8.30 USDT';
      document.querySelector('#link').insertAdjacentHTML('beforeend','<div role="dialog" style="position:absolute;inset:0;background:white"></div>');
      document.querySelector('#plain strong').textContent='3.94 EUR';
    });
    const changed=await read();
    assert.equal(changed.count,sample.count-1);
    assert.equal(changed.rows.find(r=>r.id==='nested').marks[0].text,'≈ ¥55.28');
    assert.deepEqual(changed.rows.find(r=>r.id==='link').marks,[]);
    assert.equal(changed.layout.eligible,eligible-2);
    assert.equal(changed.layout.reasons.noRate,1);
    await sw.evaluate(()=>chrome.storage.local.set({settings:{hover:true}}));
    const hover=await read();
    assert.equal(hover.layout.eligible,0);
    assert.equal(hover.layout.shown,0);
    assert.equal(hover.layout.coverage,null);
    assert.equal(hover.layout.reasons.hover,eligible-2);
    assert.ok(hover.rows.every(r=>r.marks.every(m=>m.type==='bar')));
    await sw.evaluate(()=>chrome.storage.local.set({settings:{}}));
    await page.evaluate(()=>{
      document.body.innerHTML=`<style>
        #bill{width:310px;height:134px;overflow:auto;scrollbar-width:none;padding-top:16px}
        #bill section{width:300px;justify-content:space-between}
      </style><div id="bill">
        <section class="space flex"><span>服务费</span><a href="#fee"><strong>0.09 USDT</strong></a></section>
        <section class="space flex"><span>月费</span><div><a href="#plan"><strong>125.00 USDT</strong></a></div></section>
        <div style="height:120px"></div>
      </div>`;
    });
    const bill=await read();
    assert.deepEqual(bill.rows.map(r=>r.marks[0]?.text),['≈ ¥0.60','≈ ¥832.50']);
    const [a,b]=bill.rows.map(r=>r.marks[0].box);
    assert.equal(a.right,b.right);
    for(const row of bill.rows)assert.ok(row.marks[0].box.right<row.price.left);
    await page.locator('#bill').evaluate(el=>new Promise(done=>{
      el.scrollTop=10;
      requestAnimationFrame(()=>requestAnimationFrame(()=>done()));
    }));
    const moved=await read();
    assert.equal(moved.rows[0].marks[0].box.top,a.top-10);
    assert.equal(moved.rows[1].marks[0].box.top,b.top-10);
    await page.evaluate(()=>document.querySelectorAll('#bill section').forEach(e=>e.style.width='172px'));
    const narrow=await read();
    assert.equal(narrow.layout.shown,0);
    assert.equal(narrow.layout.reasons.column,2);
    console.log('PASS fee links share one column, follow nested scrolling and fall back together');
    await page.evaluate(()=>{
      document.body.innerHTML=`<section><p class="space" style="width:280px;text-align:left">
        Price <a href="#details"><strong>3.94 USDT</strong></a>
      </p></section>`;
    });
    const [line]=(await read()).rows;
    assert.equal(line.marks[0].text,'≈ ¥26.24');
    assert.ok(line.marks[0].box.left>line.price.right,'keep a price link on the text baseline');
    await page.locator('p').evaluate(el=>Object.assign(el.style,{width:'146px',height:'32px',paddingBlock:'0'}));
    const tight=await read();
    assert.equal(tight.count,1);
    assert.equal(tight.layout.shown,0,'do not escape a tight paragraph');
    if(width===960)await checkMarkets(page,sw,id);
  }finally{await ctx.close()}
}
async function checkMarkets(page,sw,id){
  await sw.evaluate(async()=>{
    const rates={CLP:.0065,MXN:.33,USD:6.6677,PLN:1.59,RON:1.32,SEK:.63,CAD:4.9};
    const book=Object.fromEntries(Object.entries(rates).map(([code,rate])=>[code,{rate,time:Date.now(),source:'Test'}]));
    await chrome.storage.local.set({book,settings:{dollar:'CAD'}});
  });
  await page.evaluate(()=>{
    document.body.innerHTML=`<style>
      body{margin:0;font:16px/1.6 system-ui}
      header{position:sticky;top:0;z-index:2;height:54px;background:white}
      table{width:900px;table-layout:fixed}td{height:102px;text-align:center}
      td b,td small{display:block}article{display:grid;grid-template-columns:200px 300px;height:48px}
    </style><header>Prices</header><main><table>
      <tr><td>CL · CLP</td><td><b>$ 86,365</b><small>$ 102,990</small></td><td>US$ 84.36815996</td></tr>
      <tr><td><span>MX</span> · <span>MXN</span></td><td><b>$ 1,700.00</b><small>$ 1,972.00</small></td><td>US$ 84.90952042</td></tr>
      <tr><td>PL · PLN</td><td><b id="pl">zł 356.91</b><small>439,00 zł</small></td><td><b id="us">US$ 85.02381625</b><small>US$ 104.57946074</small></td></tr>
      <tr><td>RO · RON</td><td><b>lei 429.75</b><small>lei 520.00</small></td><td>US$ 85.12002865</td></tr>
      <tr><td><span style="display:none">CL · CLP</span></td><td>$ 20</td><td>$15 USD</td></tr>
      <tr><td>CL · CLP / MX · MXN</td><td>$30</td><td>kr 50</td></tr>
      </table><button id="float" style="position:fixed;right:69px;top:231px;width:60px;height:40px">↑</button>
      <article><div>SE · SEK</div><div><b>kr</b> 896</div></article>
      <article><div id="country">CL · CLP</div><div style="display:flex"><span>$</span><span>300</span></div></article>
      <div style="height:560px"></div><div id="later">US$ 321</div><div style="height:800px"></div></main>`;
  });
  const read=()=>sw.evaluate(id=>chrome.tabs.sendMessage(id,{type:'state'}),id);
  const initial=(await read()).hits;
  assert.deepEqual(initial.map(h=>h.code),['CLP','CLP','USD','MXN','MXN','USD','PLN','PLN','USD','USD','RON','RON','USD','CAD','USD','CAD','SEK','CLP']);
  assert.deepEqual(initial.slice(0,13).map(h=>h.amount),[86365,102990,84.36815996,1700,1972,84.90952042,356.91,439,85.02381625,104.57946074,429.75,520,85.12002865]);
  await page.locator('#country').evaluate(el=>el.firstChild.data='MX · MXN');
  assert.equal((await read()).hits.at(-1).code,'MXN','refresh siblings when the country changes');
  for(const nested of [false,true]){
    if(nested)await page.locator('main').evaluate(el=>el.style='height:810px;overflow:auto');
    await read();
    const result=await sw.evaluate(async ([id,nested])=>(await chrome.scripting.executeScript({target:{tabId:id},args:[nested],func:async nested=>{
      const root=Array.from(document.documentElement.children).map(e=>chrome.dom.openOrClosedShadowRoot(e)).find(r=>r?.querySelector('#marks'));
      const source=document.querySelector('#pl'),scroll=nested?document.querySelector('main'):document.scrollingElement;
      const tags=()=>Array.from(root.querySelectorAll('.tag:not([hidden])'));
      const frame=()=>new Promise(requestAnimationFrame);
      const offset=()=>{
        const tag=tags().find(e=>e.textContent==='≈ ¥567.49');
        if(!tag)return null;
        const b=tag.getBoundingClientRect(),r=source.getBoundingClientRect();
        const us=tags().find(e=>e.textContent==='≈ ¥566.91')?.getBoundingClientRect();
        const price=document.querySelector('#us').getBoundingClientRect();
        if(!us||us.right>price.left+price.width/2)return null;
        return [b.x-r.x,b.y-r.y,us.x-price.x,us.y-price.y];
      };
      await frame();
      const labels=tags().map(e=>e.textContent),samples=[offset()];
      for(const y of [15,36,79,105,70,43,0]){
        scroll.scrollTop=y;
        if(nested)await frame();
        samples.push(offset());
        if(!nested)await frame();
      }
      const start=performance.now();
      do{
        scroll.scrollTop=900+Math.round((performance.now()-start)/3);
        await frame();
      }while(performance.now()-start<230);
      const entered=tags().some(e=>e.textContent==='≈ ¥2,140.33');
      const orphan=tags().some(e=>e.textContent==='≈ ¥567.49');
      scroll.scrollTop=0;
      await frame();
      return {samples,labels,entered,orphan};
    }}))[0].result,[id,nested]);
    for(const value of ['561.37','561.00','567.49','698.01','567.27','686.40','562.54']){
      assert.ok(result.labels.includes('≈ ¥'+value),JSON.stringify(result));
    }
    for(const sample of result.samples)assert.ok(sample&&sample.every((v,i)=>Math.abs(v-result.samples[0][i])<.5),JSON.stringify(result));
    assert.ok(result.entered&&!result.orphan,JSON.stringify(result));
    await page.waitForFunction(()=>scrollY===0&&document.querySelector('main').scrollTop===0);
  }
  console.log('PASS local currency rows, explicit US$, dynamic changes and continuous page/pane scrolling');
}
(async()=>{
  await check(960,1);
  await check(360,1.25);
})().catch(e=>{console.error(e);process.exitCode=1});
