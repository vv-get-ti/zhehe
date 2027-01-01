(() => {
  const codes = 'USDT USDC USD EUR GBP HKD JPY MXN CLP EGP PHP SEK CAD AUD SGD NZD TWD TRY INR KRW BRL IDR THB VND MYR ZAR AED ARS COP PLN NOK DKK CHF ILS SAR PKR BDT PEN CZK HUF RON KZT UAH RUB NGN MAD QAR TZS CNY'.split(' ');
  const symbols = {'US$':'USD','HK$':'HKD','NT$':'TWD','CA$':'CAD','A$':'AUD','NZ$':'NZD','S$':'SGD','R$':'BRL','MX$':'MXN','CN¥':'CNY','€':'EUR','£':'GBP','₹':'INR','₱':'PHP','₩':'KRW','₺':'TRY','₫':'VND','₽':'RUB','฿':'THB','美元':'USD','美金':'USD','欧元':'EUR','英镑':'GBP','日元':'JPY','日圆':'JPY','港币':'HKD','港元':'HKD','韩元':'KRW','新台币':'TWD','加元':'CAD','澳元':'AUD','新加坡元':'SGD','泰铢':'THB','卢比':'INR','人民币':'CNY','RMB':'CNY','U':'USDT'};
  Object.assign(symbols,{'E£':'EGP','RP':'IDR','CL$':'CLP','JP¥':'JPY','JP￥':'JPY','埃及镑':'EGP','瑞典克朗':'SEK','墨西哥比索':'MXN','泰达币':'USDT'});
  const regionalSymbols={'ZŁ':'PLN',LEI:'RON','KČ':'CZK','₴':'UAH','₦':'NGN','₸':'KZT','₪':'ILS',TSH:'TZS'};
  Object.assign(symbols,regionalSymbols);
  const num = String.raw`(?:\d{1,3}(?:,\d{3})+(?:\.\d{1,18})?|\d{1,3}(?:[\u00a0\u202f\u2009 ]\d{3})+(?:\.\d{1,18}|,\d{1,2})?|\d{1,3}(?:\.\d{3})+,\d{1,18}|\d+,\d{1,2}|\d+(?:\.\d{1,18})?|\.\d{1,18})`;
  // Short or shared signs (including feet, rupees and yen) only participate
  // in matching when a local currency is known. Otherwise "12 ft" is a length.
  const localSigns={SEK:['kr'],NOK:['kr'],DKK:['kr'],JPY:['¥','￥'],CNY:['¥','￥'],
    ZAR:['R'],HUF:['Ft'],MYR:['RM'],PEN:['S/.','S/'],SAR:['ر.س'],AED:['د.إ'],PKR:['₨'],QAR:['﷼']};
  const escapeSign=s=>s.replace(/[.$]/g,'\\$&');
  const units=[...codes,...Object.keys(symbols).filter(x=>x!=='U'),'$', '＄'];
  // Keep an explicit code and its compatible symbol in one price range.
  // Bare yen signs remain ambiguous. A site's dollar preference applies only to bare $.
  const dollarCodes=['USD','CAD','AUD','HKD','TWD','MXN','SGD','NZD','CLP','BRL','ARS','COP'];
  const dollars=['USDT','USDC',...dollarCodes].join('|');
  const qualified=[
    ...Object.entries(symbols).filter(([s])=>/\p{Sc}/u.test(s)||Object.hasOwn(regionalSymbols,s)).map(([s,c])=>c+'\\s*'+escapeSign(s)),
    '(?:SEK|NOK|DKK)\\s*kr',
    '(?:JPY|CNY|RMB|人民币|日元|日圆)\\s*[¥￥]','(?:'+dollars+')\\s*[$＄]'
  ].join('|');
  const sign='([+−-][^\\S\\r\\n]*|)';
  const dollarSuffix=new RegExp('^\\s*('+dollars+')\\b','i');
  const explicitSuffix=new RegExp('^\\s*('+codes.join('|')+')\\b(?!\\s*[+−-]?\\s*\\.?\\d)');
  const patterns=new Map();
  function pricePatterns(signs){
    if(!patterns.has(signs)){
      const unit=units.concat(signs||[]).sort((a,b)=>b.length-a.length).map(escapeSign).join('|');
      const prefix=new RegExp('(?<![a-z0-9_])'+sign+'('+qualified+'|'+unit+')\\s*'+sign+'('+num+')(?![\\da-z_]|[.,]\\d|\\s*[%％‰])','gi');
      const suffix=new RegExp('(?<![a-z0-9_.,])'+sign+'('+num+')\\s*('+unit+'|U)(?![a-z0-9_])','gi');
      patterns.set(signs,{prefix,suffix});
    }
    return patterns.get(signs);
  }
  // Only fold one-to-one characters so source offsets still address the DOM.
  const fold=s=>s.replace(/[０-９＋－，．]/g,c=>String.fromCharCode(c.charCodeAt(0)-0xfee0));
  const numeric=new RegExp('^(?:'+num+'|\\d+\\.)$');
  function normalizeAmount(value){
    const raw=fold(String(value).trim());
    const n=raw.replace(/^[+−-][^\S\r\n]*/,'');
    if(!numeric.test(n))return null;
    const decimal=parseNumber(n);
    if(!validAmount(decimal))return null;
    const [integer,fraction='']=decimal.split('.');
    const whole=integer.replace(/^0+/,'')||'0',part=fraction.replace(/0+$/,'');
    return (/^[−-]/.test(raw)&&(whole!=='0'||part)?'-':'')+whole+(part?'.'+part:'');
  }
  function parseNumber(raw) {
    let s=raw.replace(/[\s]/g,'');
    if (/\.\d{3},/.test(s)) s=s.replaceAll('.','').replace(',','.');
    else if (/^\d+,\d{1,2}$/.test(s)) s=s.replace(',','.');
    return s.replaceAll(',','');
  }
  const targetFor=settings=>codes.includes(settings?.target)?settings.target:'CNY';
  function scan(text, dollar='USD', target='CNY', local) {
    const signs=Object.hasOwn(localSigns,local)?localSigns[local]:undefined;
    const localSign=unit=>signs?.some(s=>s.toUpperCase()===unit.toUpperCase());
    const {prefix,suffix}=pricePatterns(signs);
    const out=[];
    function insert(m,unit,raw,sign,offset=0) {
      // A spaced ASCII dash after another amount separates range endpoints.
      const before=end=>end<=m.index&&!text.slice(end,m.index).trim();
      if(!offset&&/^-\s/.test(m[1])&&(out.some(a=>before(a.end))||
         trailing.some(s=>before(s.index+s[0].length)))){
        offset=m[1].length;sign=sign.slice(offset);
      }
      const start=m.index+offset, end=m.index+m[0].length;
      if(out.some(a=>start<a.end && end>a.start)) return;
      if (/^U$/i.test(unit) && (unit!=='U'||text[end]==='盘')) return;
      if (/^(TRY|MAD|PEN|COP|ALL)$/i.test(unit)&&unit!==unit.toUpperCase()) return;
      if(/^rp$/i.test(unit)&&unit!=='Rp')return;
      if(/^tsh$/i.test(unit)&&local!=='TZS'&&unit!=='TSh')return;
      if(/^lei$/i.test(unit)&&(local?local!=='RON':unit!=='lei'))return;
      const code=/^[$＄]$/.test(unit)?(dollarCodes.includes(local)?local:dollar):
        localSign(unit)?local:symbols[unit.toUpperCase()]||unit.toUpperCase();
      const decimal=normalizeAmount(sign+raw);
      if(decimal===null)return;
      const amount=Number(decimal);
      if (!codes.includes(code)||!Number.isFinite(amount)||!validAmount(decimal)) return;
      if (/^\s*(?:万|亿|千|百|[kmb]\b|[%％‰])/i.test(text.slice(end))) return;
      out.push({code,amount,decimal,start,end,raw:text.slice(start,end)});
    }
    // Chilean local prices group thousands with dots. Preserve source offsets
    // and leave decimal points alone in generic ISO amounts and other currencies.
    const normalized=fold(text).replace(/(?<![a-z0-9_])(?:CLP\s*)?CL\$\s*[1-9]\d{0,2}(?:\.\d{3})+(?!\d|[.,]\d)/gi,
      s=>s.replaceAll('.',','));
    const trailing=Array.from(normalized.matchAll(suffix));
    for(const m of normalized.matchAll(prefix)) {
      // A number already consumed by a prefix cannot also own the next code.
      const previousEnd=out.at(-1)?.end??0;
      // "20 USD 19.80 USDT" contains a spurious middle prefix "USD 19.80".
      if(trailing.some((s,i)=>s.index>=previousEnd&&s.index<m.index&&s.index+s[0].length===m.index+m[1].length+m[2].length
        &&trailing[i+1]?.index===m.index+m[0].length-m[4].length-m[3].length))continue;
      const tail=normalized.slice(m.index+m[0].length);
      // A new local alias must not steal an existing ISO suffix ("kr 30 USD").
      // A code followed by another number can start the next price instead.
      if((localSign(m[2])||Object.hasOwn(regionalSymbols,m[2].toUpperCase()))&&explicitSuffix.test(tail))continue;
      const explicit=/^[$＄]$/.test(m[2]) && dollarSuffix.exec(tail);
      if(explicit) m[0]+=explicit[0];
      const pair=/^(USD[TC]|[a-z]{3}|人民币|日元|日圆)\s*([a-z]{0,2}\p{Sc}|zł|lei|Kč|kr)$/iu.exec(m[2]);
      // In "20 USD $10" the code already belongs to the preceding amount.
      if(pair&&trailing.some(s=>s.index>=previousEnd&&s.index<m.index&&s.index+s[0].length===m.index+pair[1].length&&
          !/\b(?:pro|plus|max|ultra|plan|model)\s+$/i.test(text.slice(0,s.index)))){
        const suffix=/^[$＄]$/.test(pair[2])&&explicitSuffix.exec(tail);
        if(suffix)m[0]+=suffix[0];
        insert(m,suffix?.[1]||pair[2],m[4],m[3],m[2].length-pair[2].length);
      }else insert(m,explicit?.[1]||pair?.[1]||m[2],m[4],m[1]+m[3]);
    }
    for(const m of trailing){
      // Do not silently take only the tail of a broken thousands group.
      if(!m[1]&&/^\s*\d[\d., ]*\s+$/.test(normalized.slice(0,m.index)))continue;
      // A plan number before a price ("Pro 100 920 USDT") is not a thousands group.
      if(/^\d{1,3} /.test(m[2])&&/\b(?:pro|plus|max|ultra|plan|model)\s+$/i.test(text.slice(0,m.index))){
        const offset=m[2].indexOf(' ')+1;
        insert(m,m[3],m[2].slice(offset),'',m[1].length+offset);
        continue;
      }
      insert(m,m[3],m[2],m[1]);
    }
    return out.sort((a,b)=>a.start-b.start).filter(a=>a.code!==target);
  }
  const rateLimit=to=>to==='CNY'?10000:1e10;
  function manualRate(value,to){
    const raw=typeof value==='number'?value.toFixed(8):String(value).trim();
    if(!/^(?:\d+(?:\.\d{0,8})?|\.\d{1,8})$/.test(raw))return null;
    const n=Number(raw);
    if(!(n>0&&n<rateLimit(to))||n!==Number(value))return null;
    return normalizeAmount(n.toFixed(8))===normalizeAmount(raw)?n:null;
  }
  function usable(q,now=Date.now()){
    return !!q&&Number.isFinite(q.rate)&&q.rate>0&&Number.isFinite(q.time)&&q.time>0&&
      q.time<=now+300000&&now-q.time<=(q.daily?72*3600000:86400000);
  }
  function quote(code,book,settings) {
    if (code==='CNY') return {rate:1,label:'人民币'};
    const manual=manualRate(settings?.manual?.[code],'CNY');
    if (manual) return {rate:manual,label:'我的买入价'};
    const q=book?.[code];
    if (!usable(q)) return null;
    const stale=!!q.failed||Date.now()-q.time>(q.daily?36*3600000:600000);
    return {...q,stale,label:(stale?'上次更新 ':'')+q.source+' '+new Date(q.time).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})};
  }
  // Keep the two legs separate until final rounding. Manual CNY buy prices
  // remain the common basis unless this exact cross pair has its own rate.
  function pairQuote(from,to,book,settings={}){
    if(!codes.includes(from)||!codes.includes(to)||from===to)return null;
    const direct=manualRate(settings.pairs?.[from+'/'+to],to),inverse=manualRate(settings.pairs?.[to+'/'+from],from);
    if(![from,to].includes('CNY')&&(direct||inverse)){
      const numerator=direct||1,denominator=direct?1:inverse;
      return {from,to,numerator,denominator,rate:numerator/denominator,custom:true,label:'自定义汇率'};
    }
    const a=quote(from,book,settings),b=quote(to,book,settings);
    if(!a||!b||!Number.isFinite(a.rate/b.rate)||a.rate/b.rate<=0)return null;
    const legs=[a,b].filter((_,i)=>[from,to][i]!=='CNY');
    const times=legs.filter(q=>q.time).map(q=>q.time);
    return {from,to,numerator:a.rate,denominator:b.rate,rate:a.rate/b.rate,
      custom:legs.some(q=>!q.time),daily:legs.some(q=>q.daily),stale:legs.some(q=>q.stale),
      failed:legs.some(q=>q.failed),time:times.length?Math.min(...times):undefined,
      label:[...new Set(legs.map(q=>q.label))].join(' · ')};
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
  // Preserve original digits through multiplication and division.
  function decimalParts(value){
    const [mantissa,exp='0']=String(value).toLowerCase().split('e');
    const [whole,fraction='']=mantissa.split('.');
    return [BigInt(whole+fraction),fraction.length-Number(exp)];
  }
  const marks={CNY:'¥',JPY:'JP¥',USD:'US$',EUR:'€',GBP:'£',HKD:'HK$',KRW:'₩',TWD:'NT$',CLP:'CL$',MXN:'MX$',SGD:'S$',INR:'₹'};
  const mark=code=>marks[code]||code+' ';
  function convert(amount,rate,to='CNY',divisor=1){
    if(!validAmount(amount)||!Number.isFinite(rate)||rate<=0||!Number.isFinite(divisor)||divisor<=0)return null;
    const [a,ap]=decimalParts(amount),[r,rp]=decimalParts(rate),[d,dp]=decimalParts(divisor);
    const digits=['JPY','KRW','CLP','VND'].includes(to)?0:['USDT','USDC'].includes(to)?6:2;
    const p=a*r,abs=p<0n?-p:p,places=ap+rp-dp-digits;
    const scale=d*10n**BigInt(Math.max(0,places)),units=abs*10n**BigInt(Math.max(0,-places));
    if(units>0n&&units<scale)return {text:(p<0n?'> -':'< ')+mark(to)+(10**-digits).toFixed(digits),copy:''};
    const raw=String((units*2n+scale)/(2n*scale)).padStart(digits+1,'0');
    const major=digits?raw.slice(0,-digits):raw;
    let minor=digits?'.'+raw.slice(-digits):'';
    if(digits===6)minor=minor.replace(/(\.\d{2,}?)0+$/,'$1');
    const sign=p<0n?'-':'';
    return {text:sign+mark(to)+major.replace(/\B(?=(\d{3})+(?!\d))/g,',')+minor,copy:sign+major+minor};
  }
  const exchange=(amount,q)=>q?convert(amount,q.numerator,q.to,q.denominator):null;
  function yuan(n){return convert(String(n),1)?.text||'—'}
  const names=new Intl.DisplayNames('zh-CN',{type:'currency'});
  const currencyName=c=>({USDT:'泰达币',USDC:'美元稳定币'}[c]||names.of(c));
  const unitRate=(code,q)=>'1 '+code+' ≈ '+mark(q.to||'CNY')+Number(q.rate.toPrecision(8));
  globalThis.CnyCore={release:'1.4.7',codes,dollarCodes,symbols,mark,scan,quote,total,yuan,currencyName,unitRate,validAmount,normalizeAmount,rateLimit,manualRate,usable,convert,targetFor,pairQuote,exchange};
})();
