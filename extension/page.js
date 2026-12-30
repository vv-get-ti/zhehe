(() => {
  if(globalThis.__zhehe){globalThis.__zhehe(true);return}
  const {scan,quote,pairQuote,exchange,targetFor,currencyName,unitRate}=CnyCore;
  const host=document.createElement('div');
  host.style.cssText='all:initial!important;position:fixed!important;inset:0!important;pointer-events:none!important;z-index:2147483646!important;contain:strict!important';
  const shadow=host.attachShadow({mode:'closed'});
  shadow.innerHTML=`<style>
  *{box-sizing:border-box;pointer-events:none}
  .tag,.tip,.bar{position:absolute;white-space:nowrap}
  .bar{height:0;border-bottom:1px dotted currentColor;opacity:.68}
  .tip{max-width:calc(100vw - 12px);white-space:pre-line;overflow-wrap:anywhere;border:1px solid #17243a1f;box-shadow:0 3px 12px #1520361a;border-radius:8px;padding:6px 10px;background:white;color:#444d5b;font:12px/17px system-ui,sans-serif}
  .tip::first-line{font-weight:600;color:#222834}
  .tip.dark{background:#272a30;color:#d9dee8;border-color:#ffffff26}
  .tip.dark::first-line{color:white}
  @media print{.tag,.bar,.tip{display:none}}
  </style><div id="marks"></div><div class="tip" role="tooltip" hidden></div>`;
  const marks=shadow.querySelector('#marks'),tip=shadow.querySelector('.tip');
  let book={},settings={},active=false,hover=false,lines=[],hits=[],dirty=true,frame=0,timer,refreshTimer,shown;
  const ignore='script,style,noscript,textarea,input,select,option,pre,code,kbd,samp,template,svg,canvas,[hidden],[inert],[contenteditable]:not([contenteditable=false]),[role=textbox],[aria-hidden=true]';
  // Flex turns a small inline currency suffix into a block, even when it
  // shares the number's baseline. Only join a complete, two-part price.
  function flexPrice(a,b){
    if(a.parts.length!==1||b.parts.length!==1||a.text.length+b.text.length>80)return;
    const left=a.text.trim(),right=b.text.trim();
    const splitYen=/^[¥￥]/.test(right)&&/^(?:[a-z]{2,6}\s*→\s*)?(JPY|CNY|RMB|人民币|日元|日圆)$/i.exec(left);
    if(!splitYen&&!/^[-+−]?[\d.,]+$/.test(left)&&!/^[-+−]?[\d.,]+$/.test(right))return;
    const x=a.parts[0].node,y=b.parts[0].node;
    const first=x.parentElement,last=y.parentElement;
    const row=first===last.parentElement?first:last===first.parentElement?last:
      first.parentElement===last.parentElement?first.parentElement:null;
    if(!row||row===document.body||row.childNodes.length>5)return;
    const children=Array.from(row.childNodes).filter(n=>n.nodeType===1||n.nodeType===3&&n.data.trim());
    if(children.length!==2||!children[0].contains(x)||!children[1].contains(y))return;
    if(children.some(n=>n.nodeType===1&&(!n.matches('span,strong,b,small,em,i')||n.childElementCount||n.matches('[role],[tabindex]'))))return;
    const style=getComputedStyle(row);
    if(!['flex','inline-flex'].includes(style.display)||style.flexDirection!=='row')return;
    const text=(splitYen?splitYen[1]:left)+' '+right;
    const [price]=scan(text,settings.dollar||'USD',targetFor(settings));
    if(!price||price.raw!==text)return;
    const range=new Range();
    range.setStart(x,a.text.length-a.text.trimStart().length);
    if(splitYen){
      // An explicit currency label can sit across the row from its price.
      // Recheck the gap and the label's visibility at paint time.
      range.setEnd(x,a.text.trimEnd().length);
      const amount=new Range();
      amount.setStart(y,b.text.length-b.text.trimStart().length);
      amount.setEnd(y,b.text.trimEnd().length);
      const joined=left===splitYen[1]?range.cloneRange():null;
      joined?.setEnd(y,b.text.trimEnd().length);
      return {...price,range:amount,owner:last,flexRow:row,labelRange:range,labelOwner:first,joined};
    }
    range.setEnd(y,b.text.trimEnd().length);
    return {...price,range,owner:first,flexRow:row,second:last};
  }
  // Keep page-owned nodes, selection offsets and event handlers intact.
  function collect(){
    const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
    const groups=[];
    let n,last;
    while(n=walker.nextNode()){
      const p=n.parentElement,s=n.data;
      if(!p||!s.trim()||p.closest(ignore)){if(s.trim())last=null;continue}
      // A currency may sit just outside a nested bold number. Keep one run
      // across inline formatting but stop at controls and layout boundaries.
      let key=p;
      while(key.matches('span,b,strong,em,i,small,sup,sub,u,mark')&&key.parentElement&&
            !key.matches('[role=button],[role=radio],[role=option]')&&key.parentElement.childNodes.length<=18){
        if(!['inline','contents'].includes(getComputedStyle(key).display))break;
        key=key.parentElement;
      }
      if(!last||last.key!==key||last.text.length+s.length>300){
        last={key,text:'',parts:[],prices:[]};groups.push(last);
      }
      if(last.text&&!(last.parts.at(-1).node.nextSibling===n) && !/\s$/.test(last.text)&&!/^\s/.test(s))last.text+=' ';
      last.parts.push({node:n,at:last.text.length});
      last.text+=s;
    }
    for(let i=1;i<groups.length;i++){
      const price=flexPrice(groups[i-1],groups[i]);
      if(price)groups[i].prices.push(price);
    }
    for(const g of groups){
      if(!/\d/.test(g.text)||g.text.length>12000)continue;
      const prices=scan(g.text,settings.dollar||'USD',targetFor(settings));
      for(const a of prices){
        const first=g.parts.find(t=>t.at+t.node.length>a.start),end=g.parts.find(t=>t.at+t.node.length>=a.end);
        if(!first||!end)continue;
        const range=new Range();
        range.setStart(first.node,a.start-first.at);range.setEnd(end.node,a.end-end.at);
        g.prices.push({...a,range,owner:first.node.parentElement});
      }
      g.text='';g.parts=null;
    }
    return groups;
  }
  function pageElement(x,y){
    const element=document.elementFromPoint(x,y);
    return element===host?document.elementsFromPoint(x,y).find(e=>e!==host):element;
  }
  function visible(r){return r.width>0&&r.height>0&&r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth}
  function clipped(el,rects){
    for(let p=el;p&&p!==document.body;p=p.parentElement){
      const style=getComputedStyle(p);
      if(style.overflowX==='visible'&&style.overflowY==='visible')continue;
      const b=p.getBoundingClientRect();
      if(rects.some(r=>r.left<b.left-2||r.right>b.right+2||r.top<b.top-3||r.bottom>b.bottom+3))return true;
    }
    return false;
  }
  function intersects(a,b){return a.left<b.right+2&&a.right>b.left-2&&a.top<b.bottom&&a.bottom>b.top}
  const canvas=document.createElement('canvas').getContext('2d');
  // Ranges include font leading. Only trim it when measured glyphs agree with
  // the range metrics. Keep the full box for transforms and wrapped text.
  function inkBox(rect,metrics){
    const {fontBoundingBoxAscent:a,fontBoundingBoxDescent:d,actualBoundingBoxAscent:up,actualBoundingBoxDescent:down}=metrics;
    if(!Number.isFinite(a+d+up+down)||Math.abs(a+d-rect.height)>4||up+down<=0)return rect;
    const baseline=rect.top+(rect.height+a-d)/2;
    return {left:rect.left,right:rect.right,top:Math.min(rect.top+3,baseline-up),bottom:Math.max(rect.bottom-3,baseline+down)};
  }
  // Match the surrounding text without applying any styles to the site's elements.
  function appearance(owner){
    const s=getComputedStyle(owner);
    let bg='',secondary='';
    for(let p=owner;p&&p!==document.documentElement;p=p.parentElement){
      const style=getComputedStyle(p);
      if(!bg && style.backgroundColor.startsWith('rgb('))bg=style.backgroundColor;
      if(!secondary && p!==owner && p.childElementCount<=12){
        const note=p.querySelector(':scope > small, :scope > figcaption');
        if(note&&note!==owner&&note.offsetHeight)secondary=getComputedStyle(note).color;
      }
      if(bg)break;
    }
    const rgb=str=>str.match(/[\d.]+/g)?.slice(0,3).map(Number);
    function light(str){
      const [r,g,b]=rgb(str).map(v=>v<11?v/3294.6:((v/255+.055)/1.055)**2.4);
      return .2126*r+.7152*g+.0722*b;
    }
    const ink=s.color;
    const dark=bg&&bg.startsWith('rgb(')?light(bg)<.25:ink.startsWith('rgb(')&&light(ink)>.55;
    // Do not borrow colored status text or low contrast captions.
    let color=ink;
    if(secondary.startsWith('rgb(')&&bg){
      const components=rgb(secondary);
      const a=light(secondary)+.05,b=light(bg)+.05;
      if(Math.max(...components)-Math.min(...components)<40&&Math.max(a/b,b/a)>=4.5)color=secondary;
    }
    if(color===ink&&bg&&ink.startsWith('rgb(')){
      const fg=rgb(ink),back=rgb(bg);
      const soft='rgb('+fg.map((v,i)=>Math.round(v*.78+back[i]*.22)).join(',')+')';
      const a=light(soft)+.05,b=light(bg)+.05;
      if(Math.max(a/b,b/a)>=4.5)color=soft;
    }
    return {family:s.fontFamily,color,dark,size:Math.min(16,Math.max(11,Math.floor(parseFloat(s.fontSize)*.9))),weight:Math.min(500,Number(s.fontWeight)||400),font:s.fontWeight+' '+s.fontSize+' '+s.fontFamily};
  }
  const control='button,label,td,th,a,[role=radio],[role=button],[role=option],li';
  function frameFor(t){
    const card=t.owner.closest(control);
    if(card)return card;
    for(let p=t.flexRow||t.owner;p&&p!==document.body;p=p.parentElement){
      const b=p.getBoundingClientRect();
      if(b.width>=t.r.width+24||(!t.flexRow&&b.height>=t.r.height+15))return p;
    }
    return t.owner;
  }
  function amountLabel(t){
    const value=exchange(t.decimal,t.q);
    return (value.copy?'≈ ':'')+value.text;
  }
  const labelFor=t=>amountLabel(t)+(t.q.stale?' 旧':t.q.daily?' 日':'')+(t.q.custom?' *':'');
  function safeSlot(t,b,ink,occupied,area=t.area){
    const box=area.getBoundingClientRect();
    if(b.left<2||b.top<0||b.right>document.documentElement.clientWidth-2||b.bottom>innerHeight)return false;
    if(b.right>box.right-1||b.left<box.left+1||ink.top<box.top+1||ink.bottom>box.bottom-1)return false;
    if(occupied.some(o=>intersects(o,ink)&&(!o.owner||area.contains(o.owner))))return false;
    return [b.left+1,b.left+b.width/2,b.right-1].every(px=>{
      const e=pageElement(px,b.top+b.height/2);
      return e&&area.contains(e)&&(area===t.area?e.closest(control)===t.owner.closest(control):!e.closest(control));
    });
  }
  // Fit both amounts to one baseline. A caption sometimes occupies the entire
  // space directly under the prices, leaving only the card's bottom padding.
  function placePair(a,b,occupied,mark){
    const box=a.area.getBoundingClientRect();
    if(!a.q||!b.q||box.height>145||box.width>540)return false;
    for(let size=Math.min(12,a.skin.size,b.skin.size);size>=11;size--){
      const h=size+2;
      const items=[a,b].map(t=>{
        const label=labelFor(t),font=t.skin.weight+' '+size+'px/'+h+'px '+t.skin.family;
        canvas.font=font;
        const metrics=canvas.measureText(label);
        return {t,label,font,metrics,w:Math.ceil(metrics.width)+1};
      });
      const [l,r]=items;
      const left=Math.max(box.left+3,Math.min(a.r.left,box.right-4-l.w-r.w-6));
      const right=Math.max(left+l.w+5,Math.min(b.r.left,box.right-r.w-4));
      const start=Math.ceil(Math.max(a.r.bottom,b.r.bottom))-2;
      const end=Math.min(Math.floor(box.bottom-h+1),start+24);
      for(let y=start;y<=end;y++){
        const slots=items.map(({t,w,metrics},i)=>{
          const x=i?right:left;
          const slot={left:x,top:y,right:x+w,bottom:y+h,height:h,width:w};
          const ink=inkBox(slot,metrics);
          ink.top-=1;
          return safeSlot(t,slot,ink,occupied)?slot:null;
        });
        if(!slots.every(Boolean))continue;
        items.forEach(({t,label,font},i)=>{
          t.badge=slots[i];occupied.push(t.badge);
          mark('tag',t.badge,label,{font,color:t.skin.color});
        });
        return true;
      }
    }
    return false;
  }
  // Repeated label/value rows need a shared column. Keep the site's layout
  // intact and fall back to hover for the group if even one row has no room.
  function placeColumns(targets,occupied,mark){
    const groups=new Map();
    for(const t of targets){
      for(let row=t.flexRow||t.owner;row&&row!==document.body;row=row.parentElement){
        const box=row.getBoundingClientRect();
        if(box.height>72)break;
        if(row.childElementCount>=2&&box.right-t.r.right<32&&t.r.left-box.left>60&&
           row.firstElementChild.getBoundingClientRect().right<t.r.left-4){
          const parent=row.parentElement;
          if(!groups.has(parent))groups.set(parent,[]);
          groups.get(parent).push({t,row,box});
          break;
        }
        if(row===t.area)break;
      }
    }
    for(const rows of groups.values()){
      const first=rows[0];
      if(rows.length<2||rows.some(({t,box},i)=>!t.q||Math.abs(t.r.right-first.t.r.right)>5||
         (i&&box.top<rows[i-1].box.bottom-1)))continue;
      const edge=Math.min(...rows.map(({t})=>t.r.left))-9;
      for(const {t} of rows)t.column=true;
      for(let size=Math.min(14,...rows.map(({t})=>t.skin.size));size>=11;size--){
        const h=size+2;
        const slots=rows.map(({t,box})=>{
          const label=labelFor(t),font=t.skin.weight+' '+size+'px/'+h+'px '+t.skin.family;
          canvas.font=font;
          const w=Math.ceil(canvas.measureText(label).width)+2,y=t.r.top+(t.r.height-h)/2;
          const slot={left:edge-w,right:edge,top:y,bottom:y+h,height:h,width:w};
          if(y<box.top+2||slot.bottom>box.bottom-2||!safeSlot(t,slot,slot,occupied))return null;
          return {t,slot,label,font};
        });
        if(!slots.every(Boolean))continue;
        for(const {t,slot,label,font} of slots){
          mark('tag',slot,label,{font,color:t.skin.color,textAlign:'right',fontVariantNumeric:'tabular-nums'});
          occupied.push(slot);t.badge=slot;
        }
        break;
      }
    }
  }
  function place(t,occupied,mark){
    const {r,q,skin}=t;
    const label=labelFor(t);
    const area=t.area,box=area.getBoundingClientRect();
    const paired=t.paired;
    const card=area.matches('button,[role=button],label,[role=radio],[role=option]')&&box.height<=145;
    const compact=card&&box.height<66;
    // A centered grid item may wrap just the price, with the card's padding
    // outside it. Allow same-line labels only in the parent grid's own space.
    const parent=area.parentElement;
    const grid=!paired&&!area.closest(control)&&parent&&parent!==document.body&&
      parent.childElementCount<=16&&Math.abs(box.left+box.right-r.left-r.right)<4&&
      getComputedStyle(parent).display==='grid'?parent:null;
    canvas.font=skin.font;
    const original=inkBox(r,canvas.measureText(t.raw));
    for(let size=skin.size;size>=Math.max(compact?10:11,skin.size-3);size--){
      const font=skin.weight+' '+size+'px/'+(size+2)+'px '+skin.family;
      canvas.font=font;
      const metrics=canvas.measureText(label);
      const w=Math.ceil(metrics.width)+2,h=size+2;
      const inset=inkBox({top:0,height:h,bottom:h},metrics).top;
      const mid=r.top+(r.height-h)/2;
      const right=[r.right+6,mid],left=[r.left-w-6,mid];
      // A short trailer such as "/ 张" belongs to the original price.
      // Anchor after the complete line instead of painting over that trailer.
      const end=occupied.reduce((edge,o)=>o.owner&&area.contains(o.owner)&&o.top<r.bottom&&o.bottom>r.top&&
        o.right>=r.right&&o.right-r.right<38?Math.max(edge,o.right):edge,r.right);
      const after=[end+4,mid];
      const below=paired?[]:[[r.left,r.bottom+1],[r.right-w,r.bottom+1],[(r.left+r.right-w)/2,r.bottom+1]];
      if(paired||card){
        const xs=compact?[(r.left+r.right-w)/2,r.left,r.right-w]:[r.left,(r.left+r.right-w)/2,r.right-w];
        for(const gap of compact?[2,1]:[2])for(const x of xs)below.push([x,Math.ceil(original.bottom+gap-inset)]);
      }
      const choices=paired||card?[...below,right,after,left]:[right,after,...below,left];
      for(let [x,y] of choices){
        if(paired&&y===mid)continue;
        const b={left:x,top:y,width:w,height:h,right:x+w,bottom:y+h};
        const ink=inkBox(b,metrics);
        // Two-line buttons need a real gutter between the last line and the result.
        if(compact&&t.owner!==area&&y>mid&&(ink.top<original.bottom+3||ink.bottom>box.bottom-3))continue;
        if(!safeSlot(t,b,ink,occupied)){
          if(!grid||y!==mid||!safeSlot(t,b,ink,occupied,grid))continue;
          if(Array.from(grid.children).some(el=>el!==area&&intersects(b,el.getBoundingClientRect())))continue;
          b.scope=grid;
        }
        mark('tag',b,label,{font,color:skin.color});
        occupied.push(b);t.badge=b;return;
      }
      // In a row of tiny buttons use the free strip below each button, never
      // borrow the inside of a sibling or change any button's click target.
      if(compact&&size<=11&&box.width>=w+4&&box.height>=32&&box.width<145){
        const row=area.parentElement,group=row?.parentElement;
        if(!group||row.children.length<2||row.getBoundingClientRect().height>box.height+6)continue;
        const x=box.left+(box.width-w)/2,y=box.bottom+1;
        const slot={left:x,top:y,right:x+w,bottom:y+h,width:w,height:h};
        const ink=inkBox(slot,metrics);
        let scope=group;
        for(let i=0;i<2&&scope&&scope.getBoundingClientRect().bottom<ink.bottom+1;i++)scope=scope.parentElement;
        if(!scope||scope===document.body||!safeSlot(t,slot,ink,occupied,scope))continue;
        slot.scope=scope;
        mark('tag',slot,label,{font,color:skin.color});
        occupied.push(slot);t.badge=slot;return;
      }
    }
  }
  function paint(){
    frame=0;if(!active||!document.body||document.hidden)return;
    if(dirty){lines=collect().filter(g=>g.prices.length);dirty=false}
    const occupied=[],targets=[],nodes=new DocumentFragment();
    for(const g of lines){
      if(!g.key.isConnected)continue;
      if(!g.prices.length)continue;
      for(let price of g.prices){
        const rects=Array.from(price.range.getClientRects()).filter(visible);
        if(!rects.length||clipped(price.owner,price.flexRow?[rects[0]]:rects))continue;
        if(price.labelRange){
          const labels=Array.from(price.labelRange.getClientRects());
          const [a]=labels,[b]=rects;
          if(labels.length!==1||rects.length!==1||!visible(a)||a.bottom<=b.top||b.bottom<=a.top||b.left<a.right-1)continue;
          if(!price.labelOwner.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})||clipped(price.labelOwner,labels))continue;
          if(!price.labelOwner.contains(pageElement(a.left+a.width/2,a.top+a.height/2)))continue;
          // Adjacent code and amount are one price. A distant label, or a
          // conversion direction such as ETH → JPY, stays out of the anchor.
          if(price.joined&&b.left-a.right<=12){
            price={...price,range:price.joined};
            rects.unshift(a);
          }
        }else if(price.flexRow){
          const [a,b]=rects;
          if(rects.length!==2||a.bottom<=b.top||b.bottom<=a.top||b.left<a.right-1||b.left-a.right>12)continue;
          if(!price.second.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})||clipped(price.second,[b]))continue;
        }
        const last=rects.at(-1);
        const r=rects.length>1&&rects.every(b=>b.top<last.bottom&&b.bottom>last.top)
          ?price.range.getBoundingClientRect():last;
        const x=(r.left+r.right)/2,y=(r.top+r.bottom)/2;
        const top=pageElement(x,y);
        if(!top||(!(price.flexRow||g.key).contains(top)&&!top.contains(price.owner)))continue;
        if(!price.owner.checkVisibility?.({checkOpacity:true,checkVisibilityCSS:true})&&typeof price.owner.checkVisibility==='function')continue;
        const t={...price,rects,r,origin:price.range.getBoundingClientRect(),q:pairQuote(price.code,targetFor(settings),book,settings),skin:appearance(price.owner)};
        t.area=frameFor(t);
        targets.push(t);
        if(targets.length>=180)break;
      }
      if(targets.length>=180)break;
    }
    // Only occupy empty space. Test text glyphs and controls before placing a conversion.
    if(!hover&&targets.length) {
      const range=new Range(),walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
      let n;
      while(n=walker.nextNode()){
        if(!n.data.trim()||!n.parentElement||n.parentElement.matches('script,style,noscript'))continue;
        range.selectNodeContents(n);
        const rects=range.getClientRects();
        for(const rect of rects)if(visible(rect)){
          if(rects.length===1&&n.length<120){
            const s=getComputedStyle(n.parentElement);
            canvas.font=s.fontWeight+' '+s.fontSize+' '+s.fontFamily;
            const ink=inkBox(rect,canvas.measureText(n.data));
            occupied.push({left:ink.left,right:ink.right,top:ink.top,bottom:ink.bottom,owner:n.parentElement});
          }else occupied.push({left:rect.left,right:rect.right,top:rect.top,bottom:rect.bottom,owner:n.parentElement});
        }
      }
      for(const e of document.querySelectorAll('input,select,textarea,img,svg,canvas,video,iframe,[role=checkbox],[role=switch]')){
        const rect=e.getBoundingClientRect();
        if(visible(rect))occupied.push({left:rect.left,right:rect.right,top:rect.top,bottom:rect.bottom,owner:e});
      }
    }
    function mark(cls,r,label,style){
      const el=document.createElement('span');el.className=cls;el.textContent=label;
      Object.assign(el.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px',...style});
      nodes.append(el);r.mark=el;
    }
    if(!hover&&targets.length>1)placeColumns(targets,occupied,mark);
    for(const t of targets){
      if(t.badge)continue;
      const other=targets.find(o=>o!==t&&o.area===t.area&&Math.abs(o.r.top-t.r.top)<5&&
        Math.max(o.r.left-t.r.right,t.r.left-o.r.right)<32);
      t.paired=!!other;
      if(!hover&&other&&!other.badge&&t.r.left<other.r.left&&placePair(t,other,occupied,mark))continue;
      if(t.paired)t.skin.size=Math.min(12,t.skin.size);
      if(!hover&&t.q&&!t.column)place(t,occupied,mark);
      if(!t.badge)for(const b of t.rects){
        const bar={left:b.left,top:b.bottom-1,width:b.width};
        mark('bar',bar,'',{color:t.skin.color});b.mark=bar.mark;
      }
    }
    hits=targets;marks.replaceChildren(nodes);
    dock.position();
    hideTip();if(mouse)pointer(mouse);
  }
  function hideTip(){tip.hidden=true;shown=null}
  let mouse;
  function pointer(e){
    mouse={clientX:e.clientX,clientY:e.clientY};
    if(!active||scrollTimer)return;
    const x=e.clientX,y=e.clientY;
    const h=hits.find(t=>[...t.rects,t.badge].some(b=>b&&x>=b.left-2&&x<=b.right+2&&y>=b.top-2&&y<=b.bottom+2));
    if(!h){hideTip();return}
    if(shown===h)return;
    shown=h;
    const {q,amount,code,r,skin,badge}=h;
    const lines=[currencyName(code)+(!badge&&q?'  '+amountLabel(h):'')];
    if(q){
      lines.push(unitRate(code,q));
      lines.push(q.label);
    }else{
      const missing=quote(code,book,settings)?targetFor(settings):code;
      lines.push(missing+(book[missing]?' 汇率已过期':' 暂无汇率'));
    }
    tip.textContent=lines.join('\n');
    tip.style.fontFamily=skin.family;
    tip.classList.toggle('dark',skin.dark);
    tip.hidden=false;
    const w=tip.offsetWidth,height=tip.offsetHeight;
    const top=Math.min(r.top,badge?.top??r.top),bottom=Math.max(r.bottom,badge?.bottom??r.bottom);
    const left=Math.max(5,Math.min(innerWidth-w-5,r.left+(r.width-w)/2));
    const middle=Math.max(3,Math.min(innerHeight-height-3,(top+bottom-height)/2));
    const candidates=[
      [Math.max(r.right,badge?.right??0)+8,middle],
      [Math.min(r.left,badge?.left??r.left)-w-8,middle],
      [r.right+8,top-height-6],[r.left-w-8,top-height-6],
      [left,top-height-6],[left,bottom+6]
    ];
    const [tx,ty]=candidates.find(([x,y])=>{
      const box={left:x,right:x+w,top:y,bottom:y+height};
      return x>=4&&y>=3&&box.right<=innerWidth-4&&box.bottom<=innerHeight-3&&
        !hits.some(t=>intersects(box,t.r)||t.badge&&intersects(box,t.badge))&&
        !intersects(box,shadow.querySelector('#dock').getBoundingClientRect());
    })||[left,Math.max(3,top>=height+8?top-height-6:Math.min(innerHeight-height-3,bottom+6))];
    tip.style.left=tx+'px';tip.style.top=ty+'px';
  }
  function schedule(){if(active&&!frame)frame=requestAnimationFrame(paint)}
  function refresh(){if(!chrome.runtime?.id){toggle(false);watch.disconnect();host.remove();return}if(active&&!document.hidden)chrome.runtime.sendMessage({type:'rates'}).then(schedule,()=>{})}
  const watch=new MutationObserver(()=>{
    dirty=true;
    if(!host.isConnected)document.documentElement.append(host);
    if(!timer)timer=setTimeout(()=>{timer=0;if(active)schedule();else dock.position()},130);
  });
  let scrollTimer,followFrame;
  function follow(){
    followFrame=0;
    if(!active)return;
    // Follow the range rather than window.scrollY. Nested scroll containers,
    // sticky headers and fixed dialogs can move independently.
    for(const t of hits){
      const now=t.range.getBoundingClientRect(),dx=now.left-t.origin.left,dy=now.top-t.origin.top;
      const x=t.r.left+t.r.width/2+dx,y=t.r.top+t.r.height/2+dy;
      const top=pageElement(x,y);
      const visible=top&&(top.contains(t.owner)||t.area.contains(top));
      for(const b of t.badge?[t.badge]:t.rects){
        const under=t.badge?pageElement(b.left+dx+b.width/2,b.top+dy+b.height/2):top;
        b.mark.hidden=!visible||!under||!(b.scope||t.area).contains(under);
        b.mark.style.transform='translate('+dx+'px,'+dy+'px)';
      }
    }
  }
  function scroll(){
    if(!active)return;
    dock.close();
    mouse=null;hideTip();
    if(!followFrame)followFrame=requestAnimationFrame(follow);
    clearTimeout(scrollTimer);
    scrollTimer=setTimeout(()=>{scrollTimer=0;schedule()},65);
  }
  const events={scroll,resize:schedule,keydown:e=>{if(e.key==='Escape'){mouse=null;hideTip()}},pointermove:pointer,pointerout:e=>{if(!e.relatedTarget){mouse=null;hideTip()}},visibilitychange:()=>{refresh();schedule()}};
  function toggle(on){
    if(active===on)return;
    active=on;
    if(on){
      if(!host.isConnected)document.documentElement.append(host);
      dirty=true;hover=settings.hover||false;
      watch.observe(document.documentElement,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['hidden','aria-hidden','aria-selected','aria-pressed','aria-checked','open','class','style','data-theme']});
      refresh();refreshTimer=setInterval(refresh,60000);schedule();
    }else{
      watch.disconnect();clearInterval(refreshTimer);clearTimeout(scrollTimer);scrollTimer=0;cancelAnimationFrame(followFrame);followFrame=0;mouse=null;hits=[];lines=[];marks.replaceChildren();hideTip();
      // Pausing stops price scans. Keep the entry available if the page replaces its contents.
      watch.observe(document.documentElement,{childList:true,subtree:true});
    }
    dock.render();
    for(const [event,fn] of Object.entries(events))window[on?'addEventListener':'removeEventListener'](event,fn,true);
  }
  chrome.storage.onChanged.addListener((c,area)=>{
    if(area!=='local')return;
    if(c.book)book=c.book.newValue||{};
    if(c.settings){settings=c.settings.newValue||{};hover=!!settings.hover;dirty=true;dock.position()}
    schedule();
  });
  function createDock(){
    const panel=document.createElement('div');
    panel.innerHTML=`<style>
      #dock,#undo{--paper:#fff;--ink:#23304a;--border:#1927451a;font:13px/1.45 system-ui,"Microsoft YaHei",sans-serif;direction:ltr;position:absolute;user-select:none}
      @media(prefers-color-scheme:dark){#dock,#undo{--paper:#272b34;--ink:#ecf2ff;--border:#ffffff2b}}
      #dock{width:36px;height:36px;top:29%;color:var(--ink)}
      #dock button,#undo button{background:none;color:inherit;cursor:pointer;border:0;padding:0;pointer-events:auto;font:inherit}
      #dock button:focus-visible,#undo button:focus-visible{outline:2px solid #4389ff;outline-offset:-2px}
      #rail,#undo{box-shadow:0 3px 12px #16274b18,0 0 0 1px var(--border);background:var(--paper);border-radius:22px}
      #dock #ball{position:relative;display:grid;place-items:center;width:100%;height:100%;touch-action:none;border-radius:50%}
      #ball img{width:26px;height:26px;border-radius:50%;background:var(--paper);box-shadow:0 0 0 2px var(--paper),0 2px 5px #1b345526,0 4px 10px #1b34551f;transition:transform .16s ease}
      #ball:hover img{transform:scale(1.055)}
      #ball:active img{transform:scale(.93)}
      #dock.dragging #ball{cursor:grabbing}
      #dock.dragging #ball img{transform:scale(1.06);box-shadow:0 0 0 2px var(--paper),0 5px 16px #142d5740}
      #dock svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
      #ball svg{display:none;position:absolute;width:11px;height:11px;left:2px;bottom:2px;box-shadow:0 0 0 1.5px var(--paper),0 2px 4px #173b5329;background:#009e74;stroke:white;border-radius:50%;stroke-width:2;padding:1px}
      #ball[aria-pressed=true] svg{display:block}
      #rail{position:absolute;top:calc(100% + 5px);left:2px;width:32px;padding:2px;display:flex;flex-direction:column;pointer-events:auto}
      #rail:before{content:"";position:absolute;inset:-6px 0 auto;height:7px;pointer-events:auto}
      .up #rail{bottom:calc(100% + 5px);top:auto;flex-direction:column-reverse}
      .up #rail:before{inset:auto 0 -6px}
      #rail button{width:28px;height:28px;display:grid;place-items:center;border-radius:50%}
      #rail button:hover{color:#448bff;background:#658fff14}
      .left #move svg{transform:scaleX(-1)}
      #hint{position:absolute;top:50%;transform:translateY(-50%);right:calc(100% + 7px);padding:6px 10px;border-radius:9px;background:var(--ink);color:var(--paper);white-space:nowrap;font-size:12px}
      .left #hint{right:auto;left:calc(100% + 7px)}
      #undo{bottom:18px;left:50%;transform:translateX(-50%);padding:7px 14px;white-space:nowrap;background:var(--ink);color:var(--paper)}
      #undo button{margin-left:14px;padding:4px;text-decoration:underline;text-underline-offset:3px}
      #dock[hidden],#rail[hidden],#undo[hidden]{display:none}
      @media(prefers-reduced-motion:no-preference){
        #rail,#ball[aria-pressed=true] svg{animation:appear .16s ease-out}
        @keyframes appear{from{transform:scale(.9);opacity:0}}
      }
      @media(prefers-reduced-motion:reduce){#ball img{transition:none}}
      @media print{#dock,#undo{display:none}}
    </style>
    <div id="dock" hidden>
      <button id="ball" aria-label="本页价格换算" aria-pressed="false" aria-expanded="false" aria-controls="rail" aria-keyshortcuts="Alt+Shift+Y">
        <img alt="折合" draggable="false"><svg viewBox="0 0 12 12"><path d="M2 6l2.8 2.8L10 3"/></svg>
      </button>
      <div id="rail" role="group" aria-label="浮球操作" hidden>
        <button id="move"><svg viewBox="0 0 24 24"><path d="M4 4v16M18 6l-6 6 6 6M12 12h10"/></svg></button>
        <button id="hide" aria-label="隐藏浮球"><svg viewBox="0 0 24 24"><path d="M3 3l18 18M10 5q8-1 12 7l-3 4M6 6l-4 6q6 10 15 6M10 10a3 3 0 0 0 4 4"/></svg></button>
      </div>
      <div id="hint" hidden></div>
    </div>
    <div id="undo" role="status" hidden>已隐藏浮球<button>撤销</button></div>`;
    shadow.append(panel);
    const el=id=>panel.querySelector('#'+id);
    const root=el('dock'),ball=el('ball'),rail=el('rail'),hint=el('hint'),undo=el('undo');
    let hidden=false,delay,undoTimer,drag,moved=false;
    chrome.runtime.sendMessage({type:'icon'}).then(url=>{
      if(url)ball.querySelector('img').src=url;
    }).catch(()=>{});

    // Layout containers (including table cells and list items) aren't necessarily controls.
    const interactive='button,label,a[href],input,select,textarea,iframe,summary,video,[onclick],[contenteditable=true],[role=button],[role=link],[role=option],[role=switch],[role=radio],[role=checkbox],[role=slider]';
    const gap=4;
    function obstacle(x,y,w,h){
      const rect={left:x,right:x+w,top:y,bottom:y+h};
      for(const t of hits){
        if(intersects(rect,t.r))return t.r;
        if(t.badge&&intersects(rect,t.badge))return t.badge;
      }
      const checked=new Set();
      for(const dx of [1,w/2,w-1])for(const dy of [1,h/2,h-1]){
        const e=pageElement(x+dx,y+dy);
        if(!e||e===document.body||e===document.documentElement)continue;
        // Reserve a compact floating toolbar as a whole, including gaps between icons.
        for(let p=e;p&&p!==document.body&&!checked.has(p);p=p.parentElement){
          checked.add(p);
          const pos=getComputedStyle(p).position;
          if(pos!=='fixed'&&pos!=='sticky')continue;
          const b=p.getBoundingClientRect();
          if(b.width>=150||!intersects(rect,b))continue;
          if(b.height<160||b.height<=Math.min(360,host.clientHeight*.6)&&p.querySelector(interactive))return b;
        }
        const button=e.closest(interactive);
        if(button)return button.getBoundingClientRect();
        if(getComputedStyle(e).cursor==='pointer')return e.getBoundingClientRect();
      }
      return null;
    }
    function bounds(){
      const css=getComputedStyle(root);
      const w=parseFloat(css.width),h=parseFloat(css.height);
      return {w,h,maxX:host.clientWidth-w-gap,maxY:host.clientHeight-h-gap};
    }
    // Move past the actual obstruction in each direction. A fixed stride misses narrow gaps.
    function nearest(x,y,{w,h,maxY}){
      const first=obstacle(x,y,w,h);
      if(!first)return y;
      function seek(down){
        let block=first,top=y;
        while(block){
          const next=down?Math.ceil(block.bottom+gap):Math.floor(block.top-gap-h);
          if(next<gap||next>maxY||(down?next<=top:next>=top))return null;
          top=next;block=obstacle(x,top,w,h);
        }
        return top;
      }
      const above=seek(false),below=seek(true);
      if(above===null)return below;
      if(below===null)return above;
      return y-above<=below-y?above:below;
    }
    let parked,returnTimer;
    function resetParking(){
      clearTimeout(returnTimer);returnTimer=0;parked=null;
    }
    function position(returnReady=false){
      if(hidden||drag||!host.isConnected)return;
      const box=bounds(),{maxX,maxY}=box;
      // Older installations saved the top offset as a fraction of the full viewport.
      const start=settings.dockRatio==null?(settings.dockY??.29)*host.clientHeight:gap+settings.dockRatio*(maxY-gap);
      const y=Math.max(gap,Math.min(maxY,Math.round(start)));
      const preferred=settings.side==='left';
      // Keep a safe temporary position through toolbar animations and DOM replacement.
      // Only return after continuous clearance. Dragging and resizing take priority.
      const anchor=[preferred,y,maxX,maxY].join('/');
      if(parked?.anchor===anchor&&!obstacle(parked.x,parked.top,box.w,box.h)){
        const x=preferred?gap:maxX;
        const blocked=parked.x===x?obstacle(x,y,box.w,box.h):nearest(x,y,box)===null;
        if(blocked||root.matches(':hover')||root.querySelector(':focus-visible')){
          clearTimeout(returnTimer);returnTimer=0;
          return;
        }
        if(!returnReady){
          if(!returnTimer)returnTimer=setTimeout(()=>{returnTimer=0;position(true)},700);
          return;
        }
      }
      resetParking();
      if(maxX>=gap&&maxY>=gap)for(const left of [preferred,!preferred]){
        const x=left?gap:maxX,top=nearest(x,y,box);
        if(top===null)continue;
        if(root.style.top!==top+'px'||root.style.left!==x+'px')close();
        root.classList.toggle('left',left);
        el('move').setAttribute('aria-label',left?'移到右侧':'移到左侧');
        root.style.left=x+'px';root.style.top=top+'px';root.hidden=false;
        if(left!==preferred||top!==y)parked={anchor,x,top};
        return;
      }
      // Both edges contain real controls. Do not steal a click or persist a hidden preference.
      close();root.hidden=true;
    }
    function render(){
      ball.setAttribute('aria-pressed',String(active));
      if(!rail.hidden)showHint(ball);
      position();
    }
    function close(){
      clearTimeout(delay);rail.hidden=hint.hidden=true;
      ball.setAttribute('aria-expanded','false');
    }
    function showHint(button){
      const b=button.getBoundingClientRect(),d=root.getBoundingClientRect();
      hint.textContent=button===ball?(active?'隐藏':'显示')+targetFor(settings)+' 参考价':button.getAttribute('aria-label');
      hint.style.top=b.top+b.height/2-d.top+'px';
      hint.hidden=false;
      const r=hint.getBoundingClientRect();
      if(r.left<0||r.right>innerWidth||hits.some(t=>intersects(r,t.r)||t.badge&&intersects(r,t.badge)))hint.hidden=true;
    }
    function open(){
      clearTimeout(delay);
      if(hidden||drag||root.hidden)return;
      const b=root.getBoundingClientRect();
      rail.hidden=false;
      const w=rail.offsetWidth,h=rail.offsetHeight,x=b.left+rail.offsetLeft;
      const fits=y=>y>=gap&&y+h<=host.clientHeight-gap&&!obstacle(x,y,w,h);
      const below=fits(b.bottom+5);
      rail.hidden=!below&&!fits(b.top-h-5);
      root.classList.toggle('up',!below);
      ball.setAttribute('aria-expanded',String(!rail.hidden));
      showHint(ball);
    }
    root.onpointerenter=e=>{clearTimeout(delay);if(e.pointerType!=='touch')delay=setTimeout(open,360)};
    root.onpointerleave=()=>{clearTimeout(delay);delay=setTimeout(()=>{close();if(parked)position()},180)};
    root.onfocusout=e=>{if(!root.contains(e.relatedTarget)){close();if(parked)position()}};
    for(const button of root.querySelectorAll('button')){
      button.onfocus=()=>{if(button.matches(':focus-visible')){open();showHint(button)}};
      button.onpointerenter=()=>{if(!rail.hidden)showHint(button)};
    }
    window.addEventListener('keydown',e=>{if(e.key==='Escape')close()},true);
    new ResizeObserver(()=>{close();position()}).observe(host);
    let pausedTimer;
    window.addEventListener('scroll',()=>{
      if(active)return;
      close();clearTimeout(pausedTimer);pausedTimer=setTimeout(position,80);
    },true);
    function move(left,ratio=settings.dockRatio){
      close();resetParking();
      settings={...settings,side:left?'left':'right'};
      if(ratio!=null)settings.dockRatio=ratio;
      position();
      chrome.storage.local.set({settings});
    }
    el('move').onclick=()=>move(!root.classList.contains('left'));
    ball.onpointerdown=e=>{
      if(e.button!==0||drag)return;
      const b=root.getBoundingClientRect();
      drag={id:e.pointerId,x:e.clientX,y:e.clientY,dx:e.clientX-b.left,dy:e.clientY-b.top};
      moved=false;ball.setPointerCapture(e.pointerId);
    };
    ball.onpointermove=e=>{
      if(!drag||drag.id!==e.pointerId)return;
      if(!moved&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<5)return;
      close();resetParking();moved=true;root.classList.add('dragging');
      const {maxX,maxY}=bounds();
      root.style.left=Math.max(gap,Math.min(maxX,e.clientX-drag.dx))+'px';
      root.style.top=Math.max(gap,Math.min(maxY,e.clientY-drag.dy))+'px';
    };
    ball.onpointerup=ball.onpointercancel=ball.onlostpointercapture=e=>{
      if(!drag||drag.id!==e.pointerId)return;
      const {maxY}=bounds(),top=e.clientY-drag.dy;
      drag=null;root.classList.remove('dragging');
      if(moved&&e.type==='pointerup'){
        const ratio=Math.max(0,Math.min(1,(top-gap)/Math.max(1,maxY-gap)));
        move(e.clientX<host.clientWidth/2,ratio);
      }else if(moved)position();
    };
    ball.onclick=e=>{if(moved&&e.detail){moved=false;return}toggle(!active)};
    function restore(){
      hidden=false;clearTimeout(undoTimer);undo.hidden=true;position();
    }
    el('hide').onclick=()=>{
      close();resetParking();hidden=root.hidden=true;undo.hidden=false;
      undoTimer=setTimeout(()=>undo.hidden=true,4500);
    };
    undo.querySelector('button').onclick=restore;
    for(const type of ['click','pointerdown','pointerup','mousedown','mouseup']){
      panel.addEventListener(type,e=>e.stopPropagation());
    }
    return {position,render,close,restore,get hidden(){return hidden},get blocked(){return !hidden&&root.hidden}};
  }
  globalThis.__zhehe=toggle;
  const dock=createDock();
  const ready=chrome.storage.local.get(['book','settings']).then(s=>{book=s.book||{};settings=s.settings||{};toggle(true)});
  chrome.runtime.onMessage.addListener((m,sender,send)=>{
    if(sender.id!==chrome.runtime.id||!['toggle','set','list','state','restore'].includes(m.type))return;
    ready.then(()=>{
      if(m.type==='toggle')toggle(!active);
      if(m.type==='set')toggle(!!m.on);
      if(m.type==='restore')dock.restore();
      if(m.type!=='list'&&active&&dirty&&!document.hidden){cancelAnimationFrame(frame);paint()}
      send({active,supportsTarget:true,hiddenBall:dock.hidden,blockedBall:dock.blocked,hits:hits.map(({code,amount,decimal})=>({
        code,amount:decimal.replace(/\D/g,'').length>15||String(amount).includes('e')?decimal:amount
      }))});
    });
    return true;
  });
})();
