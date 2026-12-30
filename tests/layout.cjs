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
  }finally{await ctx.close()}
}
(async()=>{
  await check(960,1);
  await check(360,1.25);
})().catch(e=>{console.error(e);process.exitCode=1});
