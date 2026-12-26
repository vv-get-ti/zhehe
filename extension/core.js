(() => {
  const codes = 'USDT USDC USD EUR GBP HKD JPY MXN CLP EGP PHP SEK CAD AUD SGD NZD TWD TRY INR KRW BRL IDR THB VND MYR ZAR AED ARS COP PLN NOK DKK CHF ILS SAR PKR BDT PEN CZK HUF RON KZT UAH RUB NGN MAD QAR CNY'.split(' ');
  const symbols = {'US$':'USD','HK$':'HKD','NT$':'TWD','CA$':'CAD','A$':'AUD','NZ$':'NZD','S$':'SGD','R$':'BRL','MX$':'MXN','CN¥':'CNY','€':'EUR','£':'GBP','₹':'INR','₱':'PHP','₩':'KRW','₺':'TRY','₫':'VND','₽':'RUB','฿':'THB','美元':'USD','美金':'USD','欧元':'EUR','英镑':'GBP','日元':'JPY','日圆':'JPY','港币':'HKD','港元':'HKD','韩元':'KRW','新台币':'TWD','加元':'CAD','澳元':'AUD','新加坡元':'SGD','泰铢':'THB','卢比':'INR','人民币':'CNY','RMB':'CNY','U':'USDT'};
  Object.assign(symbols,{'E£':'EGP','RP':'IDR','埃及镑':'EGP','瑞典克朗':'SEK','墨西哥比索':'MXN','泰达币':'USDT'});
  const num = String.raw`(?:\d{1,3}(?:,\d{3})+(?:\.\d{1,18})?|\d{1,3}(?:[\u00a0\u202f\u2009 ]\d{3})+(?:\.\d{1,18}|,\d{1,2})?|\d{1,3}(?:\.\d{3})+,\d{1,18}|\d+,\d{1,2}|\d+(?:\.\d{1,18})?|\.\d{1,18})`;
  const unit = [...codes,...Object.keys(symbols).filter(x=>x!=='U'),'$', '＄'].sort((a,b)=>b.length-a.length).map(x=>x.replaceAll('$','\\$')).join('|');
  const prefix = new RegExp('(?<![a-z0-9_])([+−-]?)('+unit+')\\s*([−-]?)('+num+')(?![\\da-z_]|[.,]\\d|\\s*%)','gi');
  const suffix = new RegExp('(?<![a-z0-9_.,])([+−-]?)('+num+')\\s*('+unit+'|U)(?![a-z0-9_])','gi');
  function parseNumber(raw) {
    let s=raw.replace(/[\s]/g,'');
    if (/\.\d{3},/.test(s)) s=s.replaceAll('.','').replace(',','.');
    else if (/^\d+,\d{1,2}$/.test(s)) s=s.replace(',','.');
    return s.replaceAll(',','');
  }
  function scan(text, dollar='USD') {
    const out=[];
    function insert(m,unit,raw,sign,offset=0) {
      const start=m.index+offset, end=m.index+m[0].length;
      if(out.some(a=>start<a.end && end>a.start)) return;
      if (/^U$/i.test(unit) && (unit!=='U'||text[end]==='盘')) return;
      if (/^(TRY|MAD|PEN|COP|ALL)$/i.test(unit)&&unit!==unit.toUpperCase()) return;
      if(/^rp$/i.test(unit)&&unit!=='Rp')return;
      const code=/^[$＄]$/.test(unit)?dollar:symbols[unit.toUpperCase()]||unit.toUpperCase();
      const decimal=(/[−-]/.test(sign)?'-':'')+parseNumber(raw);
      const amount=Number(decimal);
      if (!codes.includes(code)||!Number.isFinite(amount)||!validAmount(decimal)) return;
      if (/^\s*(?:万|亿|千|百|[kmb]\b|%)/i.test(text.slice(end))) return;
      out.push({code,amount,decimal,start,end,raw:m[0].slice(offset)});
    }
    const trailing=Array.from(text.matchAll(suffix));
    for(const m of text.matchAll(prefix)) {
      // "20 USD 19.80 USDT" contains a spurious middle prefix "USD 19.80".
      if(trailing.some((s,i)=>s.index<m.index&&s.index+s[0].length===m.index+m[1].length+m[2].length
        &&trailing[i+1]?.index===m.index+m[0].length-m[4].length))continue;
      const explicit=/^[$＄]$/.test(m[2]) && /^\s*(USD[TC]?|CAD|AUD|NZD|HKD|TWD|MXN|SGD|CLP|ARS|COP|BRL)\b/i.exec(text.slice(m.index+m[0].length));
      if(explicit) m[0]+=explicit[0];
      insert(m,explicit?explicit[1]:m[2],m[4],m[1]+m[3]);
    }
    for(const m of trailing){
      // A plan number before a price ("Pro 100 920 USDT") is not a thousands group.
      if(/^\d{1,3} /.test(m[2])&&/\b(?:pro|plus|max|ultra|plan|model)\s+$/i.test(text.slice(0,m.index))){
        const offset=m[2].indexOf(' ')+1;
        insert(m,m[3],m[2].slice(offset),'',m[1].length+offset);
        continue;
      }
      insert(m,m[3],m[2],m[1]);
    }
    return out.sort((a,b)=>a.start-b.start).filter(a=>a.code!=='CNY');
  }
  function quote(code,book,settings) {
    if (code==='CNY') return {rate:1,label:'人民币'};
    const manual=Number(settings?.manual?.[code]);
    if (manual>0&&manual<10000) return {rate:manual,label:'我的买入价'};
    const q=book?.[code];
    if (!q || !Number.isFinite(q.rate)||q.rate<=0||!Number.isFinite(q.time)||Date.now()-q.time>(q.daily?72*3600000:86400000)) return null;
    const stale=!!q.failed||Date.now()-q.time>(q.daily?36*3600000:600000);
    return {...q,stale,label:(stale?'上次更新 ':'')+q.source+' '+new Date(q.time).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})};
  }
  function total(rows,percent,book,settings) {
    if(!rows.length || !Number.isFinite(percent)||percent<0||percent>100) return null;
    let sum=0;
    for(const [i,r] of rows.entries()) {
      const q=quote(r.code,book,settings);
      if(!q||!Number.isFinite(r.amount)) return null;
      sum+=r.amount*q.rate*(i===0?1+percent/100:1);
    }
    return sum;
  }
  function validAmount(value){
    return /^[-+]?(?:\d{1,12}(?:\.\d{0,18})?|\.\d{1,18})$/.test(value);
  }
  // Keep the original decimal digits through multiplication. Only round the final CNY amount.
  function decimalParts(value){
    const [mantissa,exp='0']=String(value).toLowerCase().split('e');
    const [whole,fraction='']=mantissa.split('.');
    return [BigInt(whole+fraction),fraction.length-Number(exp)];
  }
  function convert(amount,rate){
    if(!validAmount(amount)||!Number.isFinite(rate)||rate<=0)return null;
    const [a,ap]=decimalParts(amount),[r,rp]=decimalParts(rate);
    const p=a*r,abs=p<0n?-p:p,scale=10n**BigInt(Math.max(0,ap+rp));
    const units=abs*10n**BigInt(Math.max(0,-ap-rp))*100n;
    if(units>0n&&units<scale)return {text:p<0n?'> -¥0.01':'< ¥0.01',copy:''};
    const cents=(units+scale/2n)/scale;
    const major=String(cents/100n),minor=String(cents%100n).padStart(2,'0');
    const sign=p<0n?'-':'';
    return {text:sign+'¥'+major.replace(/\B(?=(\d{3})+(?!\d))/g,',')+'.'+minor,copy:sign+major+'.'+minor};
  }
  function yuan(n){return convert(String(n),1)?.text||'—'}
  const names=new Intl.DisplayNames('zh-CN',{type:'currency'});
  const currencyName=c=>({USDT:'泰达币',USDC:'美元稳定币'}[c]||names.of(c));
  const unitRate=(code,q)=>'1 '+code+' ≈ ¥'+(q.time?Number(q.rate.toPrecision(8)):q.rate);
  globalThis.CnyCore={codes,scan,quote,total,yuan,currencyName,unitRate,validAmount,convert};
})();
