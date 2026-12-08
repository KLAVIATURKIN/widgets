(() => {
  'use strict';
  const A=window.AI, q=new URLSearchParams(location.search), $=id=>document.getElementById(id);
  const body=document.body, preview=q.get('preview')==='1', scope=q.get('layer')||'all';
  const channel=(q.get('channel')||'default').replace(/[^\w-]/g,'').slice(0,40)||'default';
  let inspecting=false, inspectId, rawCfg;
  let input=A.decode(q.get('cfg')), cfg=A.layer(input,scope);
  let carry=null, edgeStop=()=>{}, edgeGone=true, cardGone=true, edgeTimer=null, stopLive=()=>{}, active=null, queue=[], timers=[], raf=0, seq=0, restarting=false, idSeen=new Map();
  const absentPos={center:[50,50,-50,-50],top:[50,7,-50,0],bottom:[50,93,-50,-100],left:[8,50,0,-50],right:[92,50,-100,-50],
    'top-left':[8,7,0,0],'top-right':[92,7,-100,0],'bottom-left':[8,93,0,-100],'bottom-right':[92,93,-100,-100]};
  const motions=new Set(), glowMotions=new Set();
  const curves={silk:'cubic-bezier(.42,0,.26,1)',float:'cubic-bezier(.32,.08,.2,1)',linear:'linear'};
  const ease=()=>curves[cfg.motionEase]||curves.silk;
  const enPhases={identity:'IDENTITY',story:'TRANSMISSION',qr:'PROFILE LINK',prime:'INCOMING SIGNAL',tail:'COMPACT ALERT'};
  const glyphs={follow:'✦',sub:'◆',resub:'⟲',gift:'◇',raid:'↳',cheer:'⬡',custom:'◉'};
  const ru={follow:'Новый фолловер',sub:'Новая подписка',resub:'мес.',gift:'подписок',raid:'зрителей',cheer:'bits',custom:'Событие стрима'};
  const en={follow:'New follower',sub:'New subscription',resub:'months',gift:'gift subs',raid:'viewers',cheer:'bits',custom:'Stream signal'};
  const write=(id,text)=>{$(id).textContent=text??'';};
  const pref=matchMedia('(prefers-reduced-motion: reduce)');
  function css(k,v){body.style.setProperty('--'+k,v);}
  function apply(next,phase=body.dataset.phase){
    if(next||!rawCfg){input=A.clean(next||input);rawCfg=A.layer(input,scope);}
    cfg=A.styleFor(rawCfg,phase);
    const [x,y,tx,ty]=absentPos[cfg.anchor];
    const crop=v=>'calc(var(--unit) * '+(v/19.2).toFixed(4)+')';
    for(const [key,val] of Object.entries({
      count:cfg.countSize,detail:cfg.detailSize,eyebrow:cfg.eyebrowSize,'stat-label':cfg.statLabelSize,'stat-value':cfg.statValueSize,
      'qr-link':cfg.qrLinkSize,'qr-nick':cfg.qrNickSize,'tail-nick':cfg.tailNickSize,'tail-detail':cfg.tailDetailSize,
      kind:cfg.kindSize,handle:cfg.handleSize,serial:cfg.serialSize,brand:cfg.brandSize,phase:cfg.phaseSize,initial:cfg.initialSize
    }))css('type-'+key,val/100);
    Object.entries({x:(x+cfg.offsetX)+'%',y:(y+cfg.offsetY)+'%',tx:tx+'%',ty:ty+'%',origin:(-tx)+'% '+(-ty)+'%',
      dimmer:cfg.dimColor,dim:cfg.dimLevel/100,light:cfg.glowLevel/100,glass:cfg.glass+'%',halo:cfg.halo+'%',
      border:cfg.lineWidth+'px',radius:cfg.radius+'px',surface:cfg.surface,stroke:cfg.lineColor,scale:cfg.scale/100,
      'edge-size':cfg.edgeSpread+'%', 'edge-blur':((cfg.edgeBlur/100)*2.1+.08)+'cqw',
      'edge-inner':(32+cfg.edgeBlur*.19)+'%','edge-mid':(12+cfg.edgeBlur*.17)+'%', 'edge-contour':cfg.edgeContour/100,'edge-near':(.20+(cfg.edgeBlur-86)*.0011),'edge-mid-band':(.46+(cfg.edgeBlur-86)*.0016),'corner-decay':(38+(cfg.edgeBlur-90)*.22)+'%','edge-feather':(0.53+cfg.edgeFeather*.0043),
      'edge-corner':cfg.edgeCorner/100,'edge-dust':cfg.glowDust/100,
      'story-width':cfg.cardWidth+'cqw','qr-width':cfg.qrWidth+'cqw','qr-radius':cfg.qrRadius+'px',
      'tail-radius':cfg.tailRadius+'px','tail-size':cfg.tailSize/100,'tail-offset':cfg.tailOffset+'%',
      'bezel-width':cfg.cardBezel+'px','flow-width':cfg.flowWidth+'deg','flow-soft':cfg.flowSoft/100,
      'hero-size':cfg.heroSize/100,'identity-drop':cfg.lift+'cqh','edge-speed':cfg.edgeSpeed+'s',
      'card-halo-blur':(cfg.haloBlur*.037+.25)+'em','card-halo-spread':(cfg.haloSpread*.013)+'em',
      'halo-speed':cfg.haloSpeed+'s','halo-trail':cfg.haloTrail+'%',
      'nick-power':(cfg.nickGlow?cfg.nickGlowLevel:0)+'%','nick-blur':(cfg.nickGlowBlur*.014+.08)+'em',
      'number':cfg.numberColor,'detail-color':cfg.detailColor,'stat-color':cfg.statsColor,'meta-color':cfg.metaColor,
      'shine-color':cfg.shineColor,'shine-level':cfg.shineLevel/100,'shine-speed':cfg.shineSpeed+'s',
      'qr-trim':cfg.qrTrim,
      'qr-pad-x':crop(cfg.qrPadX),'qr-pad-top':crop(cfg.qrPadTop),'qr-pad-bottom':crop(cfg.qrPadBottom),'qr-gap':crop(cfg.qrGap),
      'corner-level':cfg.cornerGlow?cfg.cornerGlowLevel/100:0,'corner-reach-x':(32+cfg.cornerGlowSize*.68)+'%',
      'corner-reach-y':(28+cfg.cornerGlowSize*.45)+'%',
      'nick-shine-level':cfg.nickShineLevel/100,'nick-shine-speed':cfg.nickShineSpeed+'s',
      'nick-scale':cfg.nickSize/100,'meta-scale':cfg.metaSize/100,'nick-weight':cfg.nickWeight,'value-weight':cfg.valueWeight,'meta-weight':cfg.metaWeight,
      'qr-scale':cfg.qrScale/100,'runner-soft':cfg.runnerSoft/100,'runner-level':cfg.runnerLevel/100,'runner-length':cfg.runnerLength,'runner-width':cfg.runnerWidth,'runner-cycle':cfg.runnerSpeed+'s',
      'nick-cycle':cfg.nickGlowSpeed+'s','icon-scale':cfg.iconScale/100,
      'tail-surface':cfg.tailSurface,'tail-text':cfg.tailText,'tail-border':cfg.tailBorder
    }).forEach(([k,v])=>css(k,v));
    body.dataset.qrFit=cfg.qrFit;body.dataset.qrDensity=cfg.qrDensity;body.dataset.cornerGlowSide=cfg.cornerGlowSide;
    body.classList.toggle('nick-shine-on',cfg.nickShine);
    body.dataset.layout=cfg.layout;body.dataset.qrCenter=cfg.qrCenter;body.dataset.edge=cfg.glowMotion;body.dataset.cardMotion=cfg.cardMotion;body.dataset.enter=cfg.enter;body.dataset.tail=cfg.tailAnchor;body.dataset.qrReveal=rawCfg.cardStyles?.[phase]?.qrReveal??(active?A.recipe(rawCfg,active.type).qrReveal:cfg.qrReveal);body.dataset.skin=cfg.skin;body.dataset.edgeProfile=cfg.edgeProfile;
    body.classList.toggle('has-shine',cfg.shine);body.classList.toggle('bezel-shimmer',cfg.flowShimmer);body.classList.toggle('tail-auto',cfg.tailAuto);
    body.classList.toggle('no-card',!cfg.card);if(!cfg.card||!cfg.tailCarry)dropCarry();$('qr-avatar').hidden=cfg.qrCenter==='none';$('qr-avatar').dataset.mode=cfg.qrCenter;body.classList.toggle('qr-ring',cfg.qrRing);
    $('dimming').hidden=!cfg.dim;$('perimeter').hidden=!cfg.glow;$('dock').hidden=!cfg.card;body.dataset.typography=cfg.typography;
    body.classList.toggle('runner-on',cfg.runner);body.dataset.runnerStyle=cfg.runnerStyle;
    body.classList.toggle('runner-reverse',cfg.runnerReverse);
    body.classList.toggle('nick-pulse',cfg.nickGlow&&cfg.nickGlowMode==='pulse');
    css('local-font',cfg.fontFamily?'"'+cfg.fontFamily.replace(/["\\]/g,'\\$&')+'"':'"Afterimage Sans"');
    const type=active?.type, local=cfg.palette[type]||{}, fallback=type&&A.types[type].color;
    const panel=rawCfg.cardStyles?.[phase]||{};
    const icon=cfg.eventIcons[type]||{};
    body.dataset.iconMode=panel.iconMode||icon.mode||cfg.iconMode;body.dataset.iconStages=cfg.iconStages;
    const fontKey=[cfg.typography,cfg.nickWeight,cfg.valueWeight,cfg.metaWeight].join('/');
    if(document.fonts&&fontKey!==lastFont){
      lastFont=fontKey;
      const family=cfg.typography==='barlow'?'Afterimage Barlow':cfg.typography==='open'?'Afterimage Sans':'';
      if(family)for(const weight of new Set([cfg.nickWeight,cfg.valueWeight,cfg.metaWeight]))document.fonts.load(weight+' 16px "'+family+'"').catch(()=>{});
    }
    css('icon-cycle',(panel.iconCycle||icon.cycle||cfg.iconCycle)+'s');
    const accent=(!Object.hasOwn(panel,'tint')&&!Object.hasOwn(panel,'accent')?local.card:null)||(type&&cfg.tint?fallback:cfg.accent);
    const edge=local.glow||(type&&cfg.edgeTint?fallback:cfg.glowColor);
    const nick=(!Object.hasOwn(panel,'nickMode')&&!Object.hasOwn(panel,'nickColor')?local.nick:null)||(cfg.nickMode==='manual'?cfg.nickColor:cfg.nickMode==='twitch'&&active?.color?active.color:accent);
    css('event',accent);css('edge',edge);css('nick',nick);
    css('corner-light-color',cfg.cornerGlowSource==='manual'?cfg.cornerGlowColor:cfg.cornerGlowSource==='nick'?nick:accent);
    css('nick-shine-color',cfg.nickShineSource==='manual'?cfg.nickShineColor:cfg.nickShineSource==='nick'?nick:accent);
    css('nick-text',mix(nick,'#f3f5ff',cfg.nickLift/100*Math.max(0,1-lum(nick)*1.3)));
    css('runner-tone',cfg.runnerSource==='manual'?cfg.runnerColor:cfg.runnerSource==='nick'?nick:accent);
    css('nick-light-color',cfg.nickGlowSource==='manual'?cfg.nickGlowColor:cfg.nickGlowSource==='event'?accent:nick);
    if(active)document.querySelectorAll('#dock .event-emblem[data-tier]').forEach(icon=>{
      const c=icon.dataset.chroma;if(c)icon.style.setProperty('--icon-tone',cfg.cheerTierMode==='event'?'var(--event)':c);
      AIIcon.media(icon,active.tier,body.dataset.iconMode,cfg.cheerArt,pref.matches);
    });
    css('card-halo',cfg.haloSource==='manual'?cfg.haloColor:cfg.haloSource==='nick'?nick:accent);
    if(active&&cfg.card&&body.dataset.phase==='qr')updateQR(active);
    if(active&&cfg.card&&body.dataset.phase==='story'&&inspecting)renderStory(active);
  }
  function particleLayout(){
    let seed=501;const run=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
    const rays=document.createDocumentFragment();
    for(let i=0;i<35;i++){
      const e=document.createElement('i'), a=(i/35)*Math.PI*2+(run()-.5)*.24,
        radius=6+run()*12, x=50+Math.cos(a)*radius*.84, y=50+Math.sin(a)*radius*1.35;
      Object.entries({bx:x+'%',by:y+'%',bearing:(a*180/Math.PI)+'deg',ray:(1.2+run()*4.6)+'cqw',rayFade:(.25+run()*.65)})
        .forEach(([k,v])=>e.style.setProperty('--'+k,v));
      rays.append(e);
    }
    $('perimeter').querySelector('.radial-sparks').replaceChildren(rays);
  }
  const chan=h=>h.slice(1).match(/../g).map(s=>parseInt(s,16));
  const mix=(a,b,k)=>'#'+chan(a).map((x,i)=>Math.round(x*(1-k)+chan(b)[i]*k).toString(16).padStart(2,'0')).join('');
  const lum=h=>chan(h).map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((a,c,i)=>a+c*[.2126,.7152,.0722][i],0);
  const ratio=(a,b)=>{const aL=lum(a),bL=lum(b);return (Math.max(aL,bL)+.05)/(Math.min(aL,bL)+.05);};
  function qrPalette(){
    const a=body.style.getPropertyValue('--event')||cfg.accent;
    let [ink,paper]=cfg.qrTheme==='manual'?[cfg.qrInk,cfg.qrPaper]:cfg.qrTheme==='dark'?[mix('#eff6ff',a,.23),'#0c1222']:cfg.qrTheme==='light'?['#121826','#fafbff']:[mix('#0c1425',a,.22),mix('#f7f8ff',a,.18)];
    if(ratio(ink,paper)<5.5)ink=ratio('#070b14',paper)>ratio('#ffffff',paper)?'#070b14':'#ffffff';
    if(ratio(ink,paper)<5.5){paper=lum(ink)>.5?'#070b14':'#f9fbff';}
    return [ink,paper];
  }
  let qrKey='',cachedQR=false;
  function drawQR(url) {
    const can=$('qr'), ctx=can.getContext('2d');
    if(!url||typeof qrcode!=='function')return false;
    const [ink,paper]=qrPalette(), useCenter=cfg.qrCenter!=='none';
    const density=cfg.qrDensity, lean=density!=='standard';
    const cache=[url,ink,paper,cfg.qrStyle,useCenter,density].join('|');
    if(cache===qrKey)return cachedQR;
    try {
      const level=useCenter?(lean?'Q':'H'):(density==='minimal'?'L':'M');
      const qr=qrcode(0,level);
      if(lean){
        const login=new URL(url).pathname.slice(1);
        // Keep the profile path untouched. Pick the smaller valid encoding;
        // the scheme and hostname are case-insensitive.
        const lower='https://twitch.tv/'+login;
        const split=qrcode(0,level);split.addData('HTTPS://TWITCH.TV/','Alphanumeric');split.addData(login,'Byte');split.make();
        qr.addData(lower,'Byte');qr.make();
        if(split.getModuleCount()<qr.getModuleCount())return paintMatrix(split);
      }else{qr.addData(url);qr.make();}
      return paintMatrix(qr);
    } catch {qrKey='';cachedQR=false;return false;}
    function paintMatrix(qr){
      const n=qr.getModuleCount(), quiet=4, px=16, size=(n+quiet*2)*px;
      can.dataset.modules=String(n);can.width=can.height=size;ctx.fillStyle=paper;ctx.fillRect(0,0,size,size);
      css('qr-plate',paper);css('qr-ink',ink);
      const classic=cfg.qrStyle==='classic', dots=cfg.qrStyle==='dots';
      const corners=[[0,0],[n-7,0],[0,n-7]];
      function shape(x,y,w,h,r,c) {
        ctx.fillStyle=c;ctx.beginPath();
        if(typeof ctx.roundRect==='function')ctx.roundRect(x,y,w,h,r);
        else ctx.rect(x,y,w,h);
        ctx.fill();
      }
      for(let y=0;y<n;y++)for(let x=0;x<n;x++){
        if(!qr.isDark(y,x))continue;
        if(!classic&&corners.some(([u,v])=>x>=u&&x<u+7&&y>=v&&y<v+7))continue;
        if(useCenter&&Math.hypot((x+.5)-n/2,(y+.5)-n/2)<(n+8)*(lean?.062:.075))continue;
        const u=(quiet+x)*px,v=(quiet+y)*px;
        ctx.fillStyle=ink;
        if(classic||x===6||y===6||(x>=n-9&&x<=n-5&&y>=n-9&&y<=n-5))ctx.fillRect(u,v,px,px);
        else if(dots){ctx.beginPath();ctx.arc(u+px*.5,v+px*.5,px*.46,0,Math.PI*2);ctx.fill();}
        else shape(u+px*.045,v+px*.045,px*.91,px*.91,px*.30,ink);
      }
      if(!classic)for(const [x,y] of corners){
        const u=(x+quiet)*px,v=(y+quiet)*px;
        shape(u,v,7*px,7*px,px*1.50,ink);
        shape(u+px,v+px,5*px,5*px,px*1.01,paper);
        shape(u+2*px,v+2*px,3*px,3*px,px*.75,ink);
      }
      qrKey=cache;cachedQR=true;return true;
    }
  }
  function updateQR(item){
    const center=$('qr-avatar'), logo=$('qr-logo-img'), initials=$('qr-avatar-initials');
    const chars=item.name.trim().split(/\s+/).slice(0,2).map(s=>Array.from(s)[0]??'').join('').toUpperCase();
    initials.textContent=cfg.qrCenter==='symbol'?glyphs[item.type]:chars;
    center.dataset.mode=cfg.qrCenter;
    if(cfg.qrCenter==='logo'&&cfg.qrLogo){
      const url=new URL(cfg.qrLogo,location.href);
      if(logo.src!==url.href){logo.hidden=true;logo.onload=()=>{logo.hidden=false;};logo.onerror=()=>{logo.hidden=true;};logo.src=url.href;}
    } else {logo.hidden=true;logo.onload=null;logo.removeAttribute('src');}
    return drawQR(item.login?'https://www.twitch.tv/'+item.login:'');
  }
  function renderStory(item){
    const rule=A.storyFor(cfg,item.type), {type,value,detail}=item, isEN=cfg.lang==='en';
    const formatted=value!==null?new Intl.NumberFormat(isEN?'en-US':'ru-RU').format(value):'';
    const heading=item.eyebrow||(type==='raid'?'Raiding with':type==='cheer'?'Cheered':type==='resub'?'Resubscribed for':'');
    const desc=item.headline||detail||(isEN?en:ru)[type];
    const icon=$('event-line').querySelector('.event-emblem');
    icon.hidden=!rule.parts.includes('icon')||body.dataset.iconMode==='off';
    $('ref-note').hidden=!rule.parts.includes('eyebrow')||!heading;
    $('count').dataset.final=formatted;
    $('count').hidden=!rule.parts.includes('count')||!formatted;
    $('detail').hidden=!rule.parts.includes('detail')||!desc;
    $('event-line').hidden=icon.hidden&&$('count').hidden&&$('detail').hidden;
    write('ref-note',heading);write('count-content',formatted);write('detail',desc);
    const stats=$('stats');
    stats.dataset.grid=rule.grid;
    stats.replaceChildren(...A.panelRows(item,rule.panels,cfg.lang).map(s=>{
      const el=document.createElement('div'), label=document.createElement('small'), val=document.createElement('b');
      el.className='stat';
      if(s.wide||s.value.length>30)el.classList.add('stat-long');
      label.textContent=s.label;val.textContent=s.value;el.append(label,val);return el;
    }));
    $('story').hidden=$('ref-note').hidden&&$('event-line').hidden&&!stats.childElementCount;
  }
  function render(item){
    const {type,name,login,avatar,value,detail}=item, t=A.types[type];
    body.dataset.event=type;
    const isEN=cfg.lang==='en', displayType=isEN?t.en:t.label;
    write('event-kind',displayType);write('kind-small',login?'@'+login:displayType);write('event-name',name);
    write('signal-no','RX / '+String(seq%10000).padStart(3,'0'));write('glyph',glyphs[type]);write('tail-kind',displayType);write('tail-name',name);
    const initials=name.trim().split(/\s+/).slice(0,2).map(s=>Array.from(s)[0]??'').join('').toUpperCase();
    write('initials',initials);write('tail-initials',initials);
    for(const id of ['avatar-img','tail-img','qr-avatar-img']) {
      const img=$(id);
      img.onload=()=>{img.hidden=false;};img.onerror=()=>{img.hidden=true;};
      img.hidden=true;
      if(avatar||item.demo) img.src=avatar||'assets/avatar-'+(cfg.skin==='reference'&&['raid','cheer','follow','resub'].includes(type)?'reference-':'')+type+'.svg';else img.removeAttribute('src');
    }
    for(const node of document.querySelectorAll('#dock .event-emblem')){
      AIIcon.render(node,type,item.tier,cfg.cheerTierMode);
      AIIcon.media(node,item.tier,body.dataset.iconMode,cfg.cheerArt,pref.matches);
    }
    renderStory(item);
    write('profile-url',login?'twitch.tv/'+login:'');
    if(cfg.skin==='reference'){
      write('tail-kind',name);
      const verb=(isEN?{raid:'is raiding with',cheer:'cheered',resub:'resubscribed for',gift:'gifted'}:
        {raid:'рейд:',cheer:'отправил(а)',resub:'продление:',gift:'дарит'})[type];
      const units=detail||(isEN?en:ru)[type];
      write('tail-name',value!==null?[verb,new Intl.NumberFormat(isEN?'en':'ru').format(value),units].filter(Boolean).join(' '):(item.headline||units));
    }
    for(const id of ['event-name','tail-kind','tail-name']){
      const node=$(id), isNick=id==='event-name'||id===(cfg.skin==='reference'?'tail-kind':'tail-name');
      node.classList.toggle('nick-surface',isNick);
      if(isNick)node.dataset.ink=node.textContent;else delete node.dataset.ink;
    }
    return updateQR(item);
  }
  function animateCount(value,ms){
    cancelAnimationFrame(raf);
    const f=new Intl.NumberFormat(cfg.lang==='ru'?'ru-RU':'en-US');
    if(value===null) return write('count-content','');
    if(pref.matches||ms<250) return write('count-content',f.format(value));
    write('count-content','0');
    const start=performance.now();
    const update=t=>{const p=Math.min(1,(t-start)/ms);write('count-content',f.format(Math.round(value*(1-(1-p)**3))));
      if(p<1)raf=requestAnimationFrame(update);};
    raf=requestAnimationFrame(update);
  }
  const later=(f,ms)=>{
    const t=setTimeout(()=>{timers=timers.filter(v=>v!==t);f();},Math.max(0,ms));
    timers.push(t);return t;
  };
  function animate(set, el, keyframes, opts) {
    if(!el||pref.matches||opts.duration<=0||typeof el.animate!=='function')return null;
    const anim=el.animate(keyframes,opts);
    set.add(anim);
    anim.finished.then(()=>set.delete(anim),()=>set.delete(anim));
    return anim;
  }
  function stopAnimations(set){for(const a of set)a.cancel();set.clear();}
  const cardNodes=new Set(['identity','story','qr','tail']);
  const shell=phase=>!cfg.card||!(cardNodes.has(phase)||phase==='prime'&&cfg.layout==='compact')?null:phase==='tail'?$('tail'):$('card');
  const snapProps=['display','position','inset','width','height','flex','gridTemplateColumns','gridTemplateRows','alignItems','justifyItems','justifyContent','alignContent','rowGap','columnGap',
    'padding','margin','border','borderRadius','outline','outlineOffset','color','backgroundColor','font','fontSize','fontWeight','lineHeight','letterSpacing',
    'textShadow','boxShadow','textAlign','textTransform','whiteSpace','overflow','backgroundImage','objectFit','boxSizing','transform','opacity','textOverflow','alignSelf'];
  function ghost(node,rect,hideAvatar=false){
    const from=getComputedStyle(node), g=document.createElement('div'), content=node.cloneNode(true);
    const scale=rect.width/(parseFloat(from.width)||rect.width);
    g.className='motion-ghost';g.setAttribute('aria-hidden','true');
    Object.assign(g.style,{left:rect.x+'px',top:rect.y+'px',width:rect.width+'px',height:rect.height+'px',
      background:from.backgroundColor,borderColor:'transparent',boxShadow:from.boxShadow,borderRadius:from.borderRadius});
    const old=[node,...node.querySelectorAll('*')], copied=[content,...content.querySelectorAll('*')];
    for(let i=0;i<old.length;i++){
      const orig=old[i], copy=copied[i];
      if(!(orig instanceof HTMLElement)){copy.removeAttribute('id');copy.style.animation='none';continue;}
      const st=getComputedStyle(orig);
      if(st.display==='none'){copy.removeAttribute('id');copy.style.setProperty('display','none','important');continue;}
      for(const k of snapProps)copy.style[k]=st[k];
      if(orig.matches('#avatar,#qr-avatar,#tail-avatar'))copy.dataset.copyAvatar=orig.id;
      copy.removeAttribute('id');copy.style.animation='none';copy.style.transition='none';
      if(hideAvatar&&orig.matches('#avatar,#qr-avatar,#tail-avatar'))copy.style.visibility='hidden';
      if(orig.tagName==='CANVAS'&&orig.width&&orig.height)copy.getContext('2d').drawImage(orig,0,0);
      if(i&&orig.getClientRects().length&&(orig.parentElement===node||orig.matches('.qr-plate,#profile-url'))){
        const r=orig.getBoundingClientRect(), parent=orig.parentElement.getBoundingClientRect();
        Object.assign(copy.style,{position:'absolute',inset:'auto',margin:'0',transform:'none',
          left:(r.x-parent.x)/scale+'px',top:(r.y-parent.y)/scale+'px',
          width:r.width/scale+'px',height:r.height/scale+'px'});
      }
    }
    Object.assign(content.style,{position:'absolute',inset:'0 auto auto 0',width:rect.width/scale+'px',height:rect.height/scale+'px',
      padding:0,margin:0,transform:'scale('+scale+')',transformOrigin:'top left',opacity:1,
      background:'transparent',boxShadow:'none',border:'none',pointerEvents:'none'});
    content.classList.remove('card');content.classList.add('ghost-content');g.append(content);return g;
  }
  const motionOptions=(duration)=>({duration,easing:ease(),fill:'none'});
  function dropCarry(ms=0){
    if(!carry)return;
    const c=carry;carry=null;
    const a=animate(motions,c,[{opacity:1},{opacity:0}],motionOptions(ms));
    if(a)a.finished.finally(()=>c.remove()).catch(()=>{});else c.remove();
  }
  let prepared=null;
  function preparePlate(phase){
    const node=shell(phase);
    if(!node||body.dataset.phase!==phase||motionEnd)return;
    const rect=node.getBoundingClientRect();
    if(rect.width>0)prepared={phase,rect,node:ghost(node,rect)};
  }
  function takePlate(phase,node){
    const r=node.getBoundingClientRect(), deck=prepared;
    prepared=null;
    if(deck?.phase===phase&&Math.abs(deck.rect.width-r.width)<.8&&Math.abs(deck.rect.height-r.height)<.8&&
       Math.abs(deck.rect.x-r.x)<.8&&Math.abs(deck.rect.y-r.y)<.8)return deck.node;
    return ghost(node,r);
  }
  function keepTail(el){
    if(!cfg.card||!cfg.tailCarry||!el||!el.getBoundingClientRect().width)return;
    dropCarry();
    carry=takePlate('tail',el);
    carry.classList.remove('motion-ghost');carry.classList.add('carry-plate');body.append(carry);
    const style=getComputedStyle(housing);
    Object.assign(carry.style,{background:style.backgroundColor,borderColor:style.borderTopColor,boxShadow:style.boxShadow});
  }
  const badge=phase=>phase==='tail'?$('tail-avatar'):phase==='qr'?(cfg.qrCenter==='avatar'?$('qr-avatar'):cfg.layout==='compact'?$('avatar'):null):cardNodes.has(phase)?$('avatar'):null;
  // Geometry, content clipping and optics all use the same pose. The dock
  // is a layout plate only; no text is ever scaled to morph the shell.
  const housing=$('housing'), ink=$('ink'), field=new AIEdgeField($('edge-field'));
  const clamp=x=>Math.max(0,Math.min(1,x)), lerp=(a,b,t)=>a+(b-a)*t;
  function bezier(x,a,b,c,d){
    let lo=0,hi=1,t=x;
    for(let i=0;i<14;i++){t=(lo+hi)/2;const s=1-t, v=3*s*s*t*a+3*s*t*t*c+t*t*t;if(v<x)lo=t;else hi=t;}
    return x<=0?0:x>=1?1:3*(1-t)*t*((1-t)*b+t*d)+t*t*t;
  }
  const timeCurve=p=>cfg.motionEase==='linear'?p:cfg.motionEase==='float'?bezier(p,.32,.08,.2,1):bezier(p,.42,0,.26,1);
  const smooth=p=>{const x=clamp(p);return x*x*(3-2*x);};
  const portion=(p,a,b)=>clamp((p-a)/Math.max(.001,b-a));
  const runner=$('runner').querySelector('rect'), feather=new AIFeather($('runner'));let lastRunner={};
  let pose=null, cardFrame=0, motionEnd=null, lastFont='';
  function fitNickname(el){
    const nick=el===$('tail')?el.querySelector('.nick-surface')||$('tail-kind'):$('event-name');
    if(!nick.getClientRects().length)return;
    nick.style.removeProperty('--nick-fit');
    function fits(){
      const computed=getComputedStyle(nick), line=parseFloat(computed.lineHeight);
      const vertical=parseFloat(computed.paddingTop)+parseFloat(computed.paddingBottom);
      return !line||nick.offsetHeight<=line*2.08+vertical+1;
    }
    if(fits())return;
    let low=.62,high=1;
    for(let i=0;i<6;i++){
      const factor=(low+high)*.5;nick.style.setProperty('--nick-fit',factor);
      if(fits())low=factor;else high=factor;
    }
    nick.style.setProperty('--nick-fit',low);
  }
  function face(el){
    fitNickname(el);
    const r=el.getBoundingClientRect(), st=getComputedStyle(el), factor=r.width/(parseFloat(st.width)||r.width);
    const tail=el===$('tail');
    return {x:r.x,y:r.y,w:r.width,h:r.height,r:(parseFloat(st.borderTopLeftRadius)||0)*factor,
      tail:tail?1:0, qr:body.dataset.phase==='qr'?1:0, opacity:1};
  }
  function paint(p){
    pose=p;
    const {x,y,w,h,opacity,r,tail,qr}=p, radius=Math.min(r,h/2,w/2);
    if(cfg.runner&&cfg.runnerStyle==='feather')feather.follow(()=>({pose,cfg,reduced:pref.matches}));
    else feather.stop();
    if(cfg.runner&&cfg.runnerStyle==='solid'&&(p.w!==lastRunner.w||p.h!==lastRunner.h||radius!==lastRunner.r||cfg.runnerWidth!==lastRunner.line)){
      const inset=Math.min(w/8,h/8,Math.max(.7,cfg.runnerWidth*.5));
      for(const [k,v] of Object.entries({x:inset,y:inset,width:Math.max(0,w-inset*2),height:Math.max(0,h-inset*2),rx:Math.max(0,radius-inset)}))runner.setAttribute(k,v);
      lastRunner={w,h,r:radius,line:cfg.runnerWidth};
    }
    housing.style.transform='translate3d('+x+'px,'+y+'px,0)';
    Object.assign(housing.style,{width:w+'px',height:h+'px',borderRadius:radius+'px',opacity});
    housing.style.setProperty('--tail-mix',(tail*100)+'%');
    const cornerX=cfg.cornerGlowSide==='right'?86:lerp(17,cfg.qrCenter==='avatar'?50:23,qr);
    housing.style.setProperty('--bed-x',cornerX+'%');
    housing.style.setProperty('--bed-y',lerp(14,32,tail)+'%');
    ink.style.opacity=opacity;
    ink.style.clipPath='inset('+y+'px '+(innerWidth-x-w)+'px '+(innerHeight-y-h)+'px '+x+'px round '+radius+'px)';
  }
  function maskParts(node, open, mode){
    const plate=node.querySelector('.qr-plate'), canvas=plate?.querySelector('canvas'), beam=plate?.querySelector('.scanline');
    if(!canvas)return;
    const p=clamp(open);
    const clip=mode==='scan'?'inset(0 0 '+(100-p*100)+'% 0)':mode==='iris'?'circle('+(p*73)+'% at 50% 50%)':'none';
    canvas.style.clipPath=clip;
    canvas.style.opacity=mode==='soft'?smooth(p):1;
    if(beam){
      beam.style.opacity=mode==='scan'?Math.sin(p*Math.PI)*.82:0;
      beam.style.transform='translate3d(0,'+(p*100)+'%,0)';
    }
  }
  function kickParts(el,phase,hold){
    if(!cfg.elementMotion||pref.matches)return;
    const op=duration=>({duration,fill:'none',easing:'cubic-bezier(.19,.62,.26,1)'});
    const cls=(sel)=>[...el.querySelectorAll(sel)].filter(n=>n.getClientRects().length);
    const cascade=(nodes,delta,len,wait,dy)=>{
      for(let i=0;i<nodes.length;i++){
        const d=wait+i*delta;
        // The entire shell is already settled, so none of these entries can outrun it.
        animate(motions,nodes[i],[{opacity:0,translate:'0 '+dy},{opacity:1,translate:'none'}],{...op(len),delay:d,fill:'backwards'});
      }
    };
    const f=Math.min(1.7,100/cfg.elementSpeed,Math.max(.45,hold/650)), part=(ms)=>ms*f, delay=part(cfg.contentDelay*.81);
    if(phase==='tail'){cascade(cls('#tail-kind,#tail-name,.tail-bars'),part(42),part(225),delay,'.23em');return;}
    cascade(cls('.kicker,.signal-number,.kind-small,.name,.glyph,.signature'),part(34),part(245),delay,'.32em');
    if(phase==='qr'){cascade(cls('#profile-url'),0,part(305),delay+part(105),'.32em');return;}
    if(phase!=='story')return;
    cascade(cls('#ref-note,#count,#detail'),part(59),part(295),delay+part(40),'.29em');
    cascade(cls('.stat'),part(82),part(358),delay+part(140),'.48em');
    const icon=el.querySelector('.event-emblem');
    if(!icon||icon.hidden)return;
    const fx={
      cheer:[{opacity:0,transform:'translate(-.48em,-.8em) rotate(-35deg) scale(.5)'},{opacity:1,transform:'translate(.08em,.09em) rotate(12deg) scale(1.15)',offset:.64},{opacity:1,transform:'none'}],
      follow:[{opacity:0,transform:'scale(.33) rotate(-31deg)'},{opacity:1,transform:'scale(1.19) rotate(7deg)',offset:.63},{opacity:1,transform:'none'}],
      resub:[{opacity:0,transform:'rotate(-115deg) scale(.7)'},{opacity:1,transform:'none'}],
      raid:[{opacity:0,transform:'translateX(-1em)'},{opacity:1,transform:'none'}]
    }[active?.type]||[{opacity:0,transform:'scale(.7)'},{opacity:1,transform:'none'}];
    animate(motions,icon,fx,{...op(part(485)),delay:delay+part(60),fill:'backwards'});

  }
  function cancelTransition(){
    cancelAnimationFrame(cardFrame);
    if(motionEnd)motionEnd(false);
    motionEnd=null;
  }
  // These are registered CSS values: interpolate light and glass of the same shell, not a second border.
  function captureOptics(){
    const st=getComputedStyle(housing);
    return Object.fromEntries(['--surface','--stroke','--glass','--halo','--card-halo','--tail-surface','--tail-border','--corner-light-color','--corner-level','--corner-reach-x','--corner-reach-y','--runner-tone','--runner-level'].map(k=>[k,st.getPropertyValue(k).trim()]));
  }
  function switchPhase(phase,ms,hold=1000,done){
    cancelTransition();
    const oldPhase=body.dataset.phase, old=shell(oldPhase), prior=cfg;
    const from=old&&pose?{...pose}:null, oldBadge=old?badge(oldPhase):null, b0=oldBadge?.getBoundingClientRect();
    const originalQR=oldPhase==='qr'?$('qr-plate').getBoundingClientRect():null;
    const snapshot=from?takePlate(oldPhase,old):null;
    const previewOut=snapshot?.firstElementChild;
    const oldMode=cfg.qrExit==='match'?body.dataset.qrReveal:cfg.qrExit;
    const remap=phase!=='idle'&&(rawCfg.cardStyles[phase]||rawCfg.cardStyles[oldPhase]);
    const optics=from&&remap&&ms>0&&!pref.matches?captureOptics():null;
    body.dataset.phase=phase;
    // Keep outgoing optics for the final exit. Take the old face snapshot before applying the next style.
    if(remap)apply(null,phase);
    if(optics){
      const nextOptics=captureOptics();
      const names=Object.keys(optics).filter(k=>optics[k]!==nextOptics[k]);
      if(names.length)animate(motions,housing,[Object.fromEntries(names.map(k=>[k,optics[k]])),Object.fromEntries(names.map(k=>[k,nextOptics[k]]))],motionOptions(ms));
    }
    body.dataset.transition=(oldPhase||'idle')+'-to-'+phase;
    const el=shell(phase);
    if(phase==='tail')dropCarry(Math.min(ms*.78,800));
    if(el){ink.hidden=false;housing.hidden=false;}
    const target=el?face(el):from?{...from,y:from.y-Math.min(11,from.h*.19),opacity:0}:null;
    const toBadge=el?badge(phase):null, b1=toBadge?.getBoundingClientRect();
    if(!ms||pref.matches||!target||!target.w){
      snapshot?.remove();
      if(target&&el){paint(target);$('dock').style.opacity='1';maskParts(el,1,body.dataset.qrReveal);if(!inspecting)kickParts(el,phase,hold);}
      else{ink.hidden=housing.hidden=true;pose=null;}
      done?.();return;
    }
    const opticMode=cfg.transitionStyle;
    const s=cfg.entrySize/100;
    const size=cfg.enter==='zoom'?s:1-(1-s)*.60;
    const start=from||{...target,opacity:0,w:target.w*size,h:target.h*size,
      x:target.x+target.w*(1-size)*.5+(cfg.enter==='slide'?-innerWidth*.038:0),
      y:target.y+target.h*(1-size)*.5+(cfg.enter==='rise'?innerHeight*cfg.lift/100:0)};
    const slide=from&&el&&opticMode==='slide'?Math.min(24,Math.abs(start.x-target.x)*.18+13):0;
    const wake=from&&oldPhase==='qr'&&prior.elementMotion ? prior.qrClosePart/100 : 0;
    const revealMode=body.dataset.qrReveal;
    const durationQR=cfg.qrScanTime?Math.min(cfg.qrScanTime*1000,hold*.97):Math.min(1150,hold*.72);
    const qrIn=el&&phase==='qr'&&cfg.elementMotion;
    const travel=cfg.transitionStyle!=='dissolve'&&snapshot&&el&&b0?.width>1&&b1?.width>1;
    let token=null;
    if(snapshot){
      Object.assign(snapshot.style,{background:'transparent',boxShadow:'none',borderColor:'transparent'});
      ink.append(snapshot);
      if(originalQR&&originalQR.width){
        const plate=previewOut.querySelector('.qr-plate'), projected=plate.getBoundingClientRect();
        const scale=projected.width/(parseFloat(plate.style.width)||projected.width);
        if(scale)plate.style.translate=(originalQR.x-projected.x)/scale+'px '+(originalQR.y-projected.y)/scale+'px';
      }
    }
    if(travel){
      token=oldBadge.cloneNode(true);
      for(const n of [token,...token.querySelectorAll('[id]')])n.removeAttribute('id');
      token.className='avatar motion-badge';token.hidden=false;
      token.style.fontSize=getComputedStyle(oldBadge).fontSize;
      token.style.outline='none';token.style.borderColor=getComputedStyle(oldBadge).borderTopColor;
      const oldCopy=previewOut?.querySelector('[data-copy-avatar="'+oldBadge.id+'"]');
      if(oldCopy)oldCopy.style.visibility='hidden';
      ink.append(token);toBadge.style.opacity='0';
    }
    if(qrIn)maskParts(el,0,revealMode);
    else if(el)maskParts(el,1,revealMode);
    const dock=$('dock');
    dock.style.opacity=el?'0':'';
    const base=performance.now();
    const showAt=from?.79:.69;
    const qrStart=ms*(from?.86:.80);
    const holdBadge=qrIn&&toBadge===$('qr-avatar')&&travel;
    let unlocked=false;
    ink.dataset.moving='1';
    function unlock(){
      if(unlocked)return;
      unlocked=true;kickParts(el,phase,hold);
      if(!qrIn&&!token&&toBadge&&cfg.elementMotion){
        animate(motions,toBadge,[{opacity:0,scale:'.84'},{opacity:1,scale:'1'}],{duration:Math.min(320,hold),easing:'ease-out'});
      }
    }
    function finish(ok){
      snapClean();
      if(!ok)return;
      if(el){paint(target);unlock();dock.style.opacity='1';maskParts(el,1,revealMode);}
      else{ink.hidden=housing.hidden=true;pose=null;}
      done?.();
    }
    function snapClean(){
      snapshot?.remove();token?.remove();if(toBadge)toBadge.style.opacity='';
      delete ink.dataset.moving;
    }
    motionEnd=finish;
    function tick(now){
      const dt=Math.max(0,now-base), p=clamp(dt/ms);
      const curve=opticMode==='morph'&&cfg.motionEase!=='linear'?smooth:timeCurve;
      // The reverse scanner and the shell run on the same timeline; there is no frozen prelude.
      const g=wake?.31*curve(p)+.69*curve(portion(p,wake*.62,1)):curve(p);
      const next={};
      for(const k of ['x','y','w','h','r','tail','qr','opacity'])next[k]=lerp(start[k],target[k],g);
      if(slide)next.x+=Math.sin(Math.PI*g)*slide;
      if(opticMode==='dissolve'&&from&&el)next.opacity=1-.19*Math.sin(Math.PI*g);
      paint(next);
      if(snapshot){
        const shut=wake?portion(p,0,wake*.98):0;
        if(wake)maskParts(previewOut,1-smooth(shut),oldMode);
        const leave=oldPhase==='qr'&&wake?smooth(portion(p,wake*.62,Math.min(.85,wake+.35))):smooth(portion(p,.18,.84));
        snapshot.style.opacity=1-leave;
        const xPin=cfg.anchor.includes('right')?.83:cfg.anchor.includes('left')?.17:.5;
        // The source face rides the shell without stretching the text.
        const sx=next.x-start.x+(next.w-start.w)*xPin;
        const sy=next.y-start.y+(next.h-start.h)*.24;
        snapshot.style.transform='translate3d('+sx+'px,'+sy+'px,0)';
      }
      if(token){
        const q=g, w=lerp(b0.width,b1.width,q), h=lerp(b0.height,b1.height,q);
        const relative=(v,a,span)=>clamp((v-a)/Math.max(1,span));
        const u=lerp(relative(b0.x,start.x,start.w-b0.width),relative(b1.x,target.x,target.w-b1.width),q);
        const v=lerp(relative(b0.y,start.y,start.h-b0.height),relative(b1.y,target.y,target.h-b1.height),q);
        const arc=Math.sin(q*Math.PI)*Math.min(11,Math.abs(b1.x-b0.x)*.07);
        const x=next.x+u*(next.w-w), y=next.y+Math.min(next.h-h,v*(next.h-h)+arc);
        Object.assign(token.style,{width:w+'px',height:h+'px',transform:'translate3d('+x+'px,'+y+'px,0)'});
        if(holdBadge){ // Avatar arrives first, then becomes the center of the printed code.
          const handoff=smooth(portion(dt,ms*.93,ms+125));
          token.style.opacity=1-handoff;toBadge.style.opacity=handoff;
        }else{const handoff=smooth(portion(p,.89,1));toBadge.style.opacity=handoff;token.style.opacity=1-handoff;}
      }
      if(el&&p>=showAt){
        unlock();dock.style.opacity=smooth(portion(p,showAt,1));
      }
      if(qrIn&&dt>=qrStart){
        const printing=smooth(portion(dt,qrStart,qrStart+durationQR));
        maskParts(el,printing,revealMode);
        if(!travel&&cfg.qrCenter!=='none')$("qr-avatar").style.opacity=smooth(portion(printing,.15,.65));
      }
      if(p<1||(qrIn&&dt<Math.max(ms+140,qrStart+durationQR)))cardFrame=requestAnimationFrame(tick);
      else {
        motionEnd=null;$('qr-avatar').style.opacity='';finish(true);
      }
    }
    tick(base);
  }
  function endCard(ms,done) {
    const el=shell(body.dataset.phase);
    const finish=()=>{body.classList.remove('signal');cardGone=true;done();};
    if(body.dataset.phase==='tail'&&cfg.tailCarry&&el){
      keepTail(el);switchPhase('idle',0,0,finish);return;
    }
    switchPhase('idle',ms,0,finish);
  }
  const running=()=>{edgeGone=true;cardGone=true;};
  function showEdge(onDone,recipe) {
    if(!cfg.glow){edgeGone=true;edgeStop=()=>{};return;}
    const el=$('perimeter'), level=cfg.glowLevel/100;
    const ms=recipe.edgeAttack*1000, hold=recipe.edgeHold*1000, out=recipe.edgeRelease*1000;
    edgeGone=false;
    body.classList.add('edge-on');
    if(recipe.edgeSparks&&!pref.matches){
      later(()=>{
        if(edgeGone)return;
        animate(glowMotions,el.querySelector('.radial-sparks'),[
          {opacity:0,transform:'scale(.42) rotate(-17deg)',filter:'blur(1.7px)'},
          {opacity:.72,transform:'scale(.76) rotate(-4deg)',filter:'blur(.22px)',offset:.39},
          {opacity:0,transform:'scale(1.27) rotate(13deg)',filter:'blur(.7px)'}
        ],{duration:860,easing:'cubic-bezier(.27,.23,.33,.92)',fill:'none'});
      },recipe.burstDelay*1000);
    }
    field.start(cfg,body.style.getPropertyValue('--edge').trim()||cfg.glowColor,ms);
    animate(glowMotions,el,[{opacity:0},{opacity:level}],motionOptions(ms));
    let fading=false;
    edgeStop=()=>{
      if(fading||edgeGone)return;
      fading=true;
      const opacity=+getComputedStyle(el).opacity;
      clearTimeout(edgeTimer);stopAnimations(glowMotions);
      animate(glowMotions,el,[{opacity},{opacity:0}],motionOptions(out));
      edgeTimer=later(()=>{
        body.classList.remove('edge-on');field.stop();edgeGone=true;onDone();
      },out);
    };
    edgeTimer=later(edgeStop,ms+hold);
  }
  function clear(){
    timers.forEach(clearTimeout);timers=[];cancelAnimationFrame(raf);
    stopAnimations(motions);stopAnimations(glowMotions);
    cancelTransition();prepared=null;field.stop();feather.stop();pose=null;ink.hidden=housing.hidden=true;
    $('qr-avatar').style.opacity='';$('dock').style.opacity='';
    document.querySelectorAll('.motion-ghost,.motion-badge').forEach(e=>e.remove());
    edgeStop=()=>{};running();
    body.classList.remove('signal','entering','relaxed','edge-on');body.dataset.phase='idle';active=null;restarting=false;
  }
  function next(){
    if(active||restarting||!queue.length)return;
    const item=queue.shift(), ok=cfg.glow||cfg.dim||cfg.card;
    if(!ok){queue.length=0;return;}
    active=item;seq++;apply(null,'idle');
    const qrOk=cfg.card?render(item):!!item.login;
    const timeline=cfg.order.filter(p=>p!=='qr'||qrOk);
    const recipe=A.recipe(cfg,item.type), rate=1000*100/recipe.speed;body.dataset.qrReveal=recipe.qrReveal;
    const finish=()=>{
      if(!edgeGone||!cardGone)return;
      const gap=recipe.queueGap*1000;
      clear();restarting=true;later(()=>{restarting=false;next();},gap);
    };
    running();cardGone=!cfg.card&&!cfg.dim&&!recipe.quietQR;
    if(cfg.dim)body.classList.add('signal');
    showEdge(finish,recipe);
    if(cardGone){finish();return;}
    function playPhase(i){
      if(i>=timeline.length){endCard(recipe.exitTime*rate,finish);return;}
      const phase=timeline[i], move=recipe.moves[phase]*rate, hold=recipe.times[phase]*rate;
      switchPhase(phase,move,hold);
      write('stage-caption',cfg.lang==='en'?enPhases[phase]:A.phases[phase]);
      if(recipe.quietQR&&(phase==='qr'||phase==='tail')&&timeline.some(p=>p!=='qr'&&p!=='tail')&&
         (recipe.card||recipe.dim||recipe.glow))edgeStop();
      if(phase==='story'&&cfg.card){
        if(!$('count').hidden&&cfg.elementMotion&&item.value!==null){
          if(!pref.matches)write('count-content','0');
          later(()=>animateCount(item.value,Math.min(1050,hold*.56)),move*.88+Math.min(150,hold*.16));
        }
      }
      if(cfg.card&&hold>=620)later(()=>preparePlate(phase),move+hold-Math.min(210,hold*.17));
      // Schedule from the phase that actually began: a delayed frame never queues up several cuts.
      later(()=>playPhase(i+1),move+hold);
    }
    const delay=input.card&&timeline.length?(recipe.leadIn+(input.glow?recipe.cardDelay:0)):0;
    if(cfg.dim&&(!input.card||!timeline.length)){
      later(()=>endCard(recipe.exitTime*rate,finish),recipe.dimSolo*1000);
    }else later(()=>playPhase(0),delay*1000);
  }
  function enqueue(raw, replace=false, dedupe=false){
    const item=A.event(raw);if(!item)return;
    if(dedupe&&item.id){
      if(idSeen.has(item.id)&&Date.now()-idSeen.get(item.id)<120000)return;
      idSeen.set(item.id,Date.now());
      if(idSeen.size>100)idSeen.delete(idSeen.keys().next().value);
    }
    if(replace){clear();queue=[];}
    if(queue.length<16)queue.push(item);
    next();
  }
  function connect(){stopLive();stopLive=()=>{};if(!preview&&cfg.live)stopLive=A.live(cfg.ws,e=>enqueue(e,false,true),status=>body.dataset.connection=status,cfg.listenEvents);}
  function reportInspect(){
    if(!inspecting)return;
    const r=pose&&{x:pose.x,y:pose.y,w:pose.w,h:pose.h};
    parent.postMessage({afterimage:1,kind:'card-frame',rect:r,requestId:inspectId},location.origin);
  }
  function applyPreview(msg){
    if(msg.kind==='inspect'){
      const phase=msg.phase,item=A.event(msg.event), same=inspecting&&body.dataset.phase===phase&&JSON.stringify(item)===JSON.stringify(active);
      if(!item||!Object.hasOwn(A.phases,phase))return;
      inspectId=msg.requestId;
      const next={...msg.config,glow:false,dim:false,card:true};
      if(same){
        const language=cfg.lang, layout=cfg.layout, art=cfg.cheerTierMode;
        apply(next);
        if(cfg.lang!==language||cfg.layout!==layout||cfg.cheerTierMode!==art)render(active);
        const el=shell(phase);
        if(el){paint(face(el));maskParts(el,1,body.dataset.qrReveal);}
      }else{
        clear();inspecting=true;active=item;apply(next,'idle');render(item);
        write('stage-caption',cfg.lang==='en'?enPhases[phase]:A.phases[phase]);switchPhase(phase,0,1000);
      }
      reportInspect();return;
    }
    if(msg.kind==='config'){prepared=null;apply(msg.config);const node=shell(body.dataset.phase);if(node&&pose&&!motionEnd)paint(face(node));}
    if(msg.kind==='play'){inspecting=false;apply(msg.config,'idle');enqueue(msg.event,true);}
    if(msg.kind==='stop'){inspecting=false;dropCarry();clear();queue=[];}
  }
  if(preview&&parent!==window) {
    addEventListener('message',e=>{if(e.origin===location.origin&&e.source===parent&&e.data?.afterimage===1)applyPreview(e.data);});
    parent.postMessage({afterimage:1,kind:'ready'},location.origin);
  }
  if(!preview&&q.get('listenDemo')==='1'&&'BroadcastChannel' in window) {
    const bc=new BroadcastChannel('afterimage-'+channel);
    bc.onmessage=e=>{if(e.data?.kind==='test')enqueue(testEvent(e.data.type,e.data.bits),false);};
    pref.addEventListener?.('change',()=>{if(active)apply();});
  addEventListener('pagehide',()=>bc.close());
  }
  particleLayout();apply();clear();connect();
  function testEvent(type,bits){
    const reel=q.get('reel');
    const event=A.previewSample(type,cfg.skin,['reference','night-desk','low-orbit'].includes(reel)?reel:'',q.get('native')==='1'), amount=Number(bits);
    if(type==='cheer'&&event&&Number.isInteger(amount)&&amount>0){event.value=Math.min(999999999,amount);event.tier=A.bitsTier(event.value);}
    return event;
  }
  const demo=q.get('demo');
  if(!preview&&Object.hasOwn(A.types,demo))later(()=>enqueue(testEvent(demo,q.get('bits'))),850);
  addEventListener('resize',()=>{
    if(field.visible){field.resize();field.draw(performance.now());}
    const node=shell(body.dataset.phase);
    if(node&&pose&&!motionEnd)paint(face(node));reportInspect();
  });
  document.fonts?.addEventListener('loadingdone',()=>{const node=shell(body.dataset.phase);if(node&&pose&&!motionEnd)paint(face(node));reportInspect();});
  pref.addEventListener?.('change',()=>{if(active)apply();});
  addEventListener('pagehide',()=>{clear();stopLive();});
})();
