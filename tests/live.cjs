// Opt-in, real network checks in an empty profile. No account or merchant tab.
const {chromium}=require('playwright');
const path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
  const ext=path.resolve(__dirname,'../extension');
  const ctx=await chromium.launchPersistentContext('',{
    channel:'chromium',headless:true,args:['--disable-extensions-except='+ext,'--load-extension='+ext],
    ...(process.env.TEST_PROXY?{proxy:{server:process.env.TEST_PROXY}}:{})
  });
  try{
    const sw=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker',{timeout:12000});
    const results=await sw.evaluate(async()=>{
      const log={};
      const original=globalThis.fetch;
      globalThis.fetch=async(url,opts)=>{
        const host=new URL(url).hostname;
        try{
          const res=await original(url,opts);
          log[host]=res.status;return res;
        }catch(e){log[host]=e.message;throw e}
      };
      const rates=await update(true);
      const entries=Object.fromEntries(['USD','USDT','USDC'].map(code=>{
        const q=CnyCore.quote(code,rates,{});
        return [code,q&&{source:q.source,time:new Date(q.time).toISOString(),rate:q.rate,stale:q.stale}];
      }));
      const backup={};
      if(!log[new URL(daily).hostname])backup.daily=!!(await dailyRates()).USD;
      if(!log[new URL(coins).hostname]){
        try{
          const data=await json(coins);
          backup.stablecoins=['tether','usd-coin'].every(id=>data[id]?.cny>0&&data[id]?.last_updated_at>0);
        }catch{backup.stablecoins=false}
      }
      return {log,entries,backup};
    });
    console.log(results);
    assert(Object.values(results.entries).every(q=>q&&!q.stale&&q.rate>0),'Missing or stale primary results');
    assert(Object.values(results.backup).every(Boolean)&&Object.values(results.log).every(v=>v===200),'One or more providers unavailable');
  }finally{await ctx.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
