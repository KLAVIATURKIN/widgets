(() => {
  'use strict';
  const types = {
    follow: { label:'Новый фолловер', en:'NEW FOLLOWER', color:'#65f5be', sample:['Hera','Новый фолловер'] },
    sub: { label:'Подписка', en:'NEW SUBSCRIBER', color:'#f1ba6b', sample:['OrbitDawn','Уровень 1'] },
    resub: { label:'Продление', en:'RESUBSCRIPTION', color:'#65f5be', sample:['german','мес.',9] },
    gift: { label:'Подарочные подписки', en:'GIFT SUBS', color:'#ff86b3', sample:['Moonrelay','подписок',5] },
    raid: { label:'Рейд', en:'INCOMING RAID', color:'#859cff', sample:['wukong','зрителей',150] },
    cheer: { label:'Bits', en:'CHEER / BITS', color:'#bc83ff', sample:['TannykK','bits',10000] },
    custom: { label:'Своё событие', en:'CUSTOM SIGNAL', color:'#6ae4ff', sample:['Afterimage','Цель стрима достигнута'] }
  };
  const phases = { prime:'Метка события', identity:'Портрет зрителя', story:'Детали события', qr:'QR на Twitch', tail:'Мини-плашка' };
  const storyParts=['eyebrow','icon','count','detail'];
  const panelKeys=['stats','value','login','plan','streak','text'];
  const storyDefault={parts:storyParts,panels:['stats'],grid:'auto',byEvent:{}};
  const fieldKey=v=>typeof v==='string'&&/^[a-z][a-z0-9_]{0,31}$/.test(v)&&v!=='constructor';
  function panelID(v){return typeof v==='string'&&(panelKeys.includes(v)||v.startsWith('field:')&&fieldKey(v.slice(6)));}
  function cleanStory(raw){
    const read=o=>{
      const r={};
      if(Array.isArray(o?.parts))r.parts=[...new Set(o.parts.filter(x=>storyParts.includes(x)))];
      if(Array.isArray(o?.panels))r.panels=[...new Set(o.panels.filter(panelID))].slice(0,8);
      if(['auto','one','two'].includes(o?.grid))r.grid=o.grid;
      return r;
    };
    const byEvent={};
    for(const k of Object.keys(types)){
      const r=read(raw?.byEvent?.[k]);
      if(Object.keys(r).length)byEvent[k]=r;
    }
    return {parts:[...storyParts],panels:['stats'],grid:'auto',...read(raw),byEvent};
  }
  const storyFor=(cfg,type)=>({...cfg.story,...(cfg.story.byEvent[type]||{})});
  const defaults = {
    v:1, story:storyDefault, listenEvents:Object.keys(types), cardStyles:{}, cardDelay:0, leadIn:0, dimSolo:4, skin:'studio',layout:'full',qrDensity:'standard',qrScale:100,qrFit:'content',qrPadX:18,qrPadTop:11,qrPadBottom:12,qrGap:6,
    countSize:100,detailSize:100,eyebrowSize:126,statLabelSize:106,statValueSize:104,qrLinkSize:107,
    qrNickSize:100,tailNickSize:100,tailDetailSize:100,kindSize:112,handleSize:109,serialSize:100,brandSize:100,phaseSize:100,initialSize:100,
    cornerGlow:true,cornerGlowSource:'event',cornerGlowColor:'#87aaff',cornerGlowLevel:28,cornerGlowSize:64,cornerGlowSide:'left',
    nickShine:true,nickShineSource:'manual',nickShineColor:'#f6f7ff',nickShineLevel:76,nickShineSpeed:5.25,runnerSoft:45, runnerStyle:'solid',cheerArt:'twitch', typography:'open', fontFamily:'', fontFaces:[], fontVariable:[], nickWeight:700, valueWeight:600, metaWeight:600, nickSize:100, metaSize:100,
    runner:true, runnerSource:'event', runnerColor:'#9fb0ff', runnerLevel:78, runnerWidth:2, runnerLength:19, runnerSpeed:4.8, runnerReverse:false,
    nickGlowMode:'steady', nickGlowSource:'nick', nickGlowColor:'#b9a2ff', nickGlowSpeed:3.3,
    iconMode:'loop', iconStages:'cards', iconScale:106, iconCycle:2.9, cheerTierMode:'twitch', eventIcons:{}, elementMotion:true, elementSpeed:100, nickLift:36, qrExit:'match', qrScanTime:0, qrClosePart:37, edgeProfile:'field', edgeFeather:76, edgeCorner:20, glowDust:20, edgeSparks:false, burstDelay:1.07,
    cardWidth:31.5, qrWidth:21.5, qrRadius:24, tailRadius:25, tailSize:100, tailOffset:5,
    cardBezel:1.5, flowWidth:29, flowSoft:75, flowShimmer:true, lift:5.5, heroSize:100,
    tailCarry:false, motionEase:'silk', contentDelay:62, entrySize:62, eventTiming:{},
    glow:true, dim:true, card:true, accent:'#859cff', tint:true, edgeTint:true,
    glowColor:'#7b8cff', glowLevel:70, glowMotion:'sweep', dimColor:'#070a19', dimLevel:36,
    edgeEnter:'ribbon', edgeAttack:1.55, edgeHold:8.7, edgeRelease:1.25, edgeSpread:15, edgeBlur:68, edgeContour:25, edgeSpeed:5.8,
    surface:'#101626', glass:88, lineColor:'#b9c9ff', lineWidth:1, radius:25,
    halo:63, haloBlur:62, haloSpread:55, haloColor:'#9fb0ff', haloSource:'accent', haloSpeed:5.2, haloTrail:70,
    nickMode:'twitch', nickColor:'#aabcff', nickGlow:true, nickGlowLevel:49, nickGlowBlur:55,
    numberColor:'#f6f7ff', detailColor:'#e4e9f7', statsColor:'#e5ecfb', metaColor:'#c0cce3',
    tailSurface:'#131a2d', tailText:'#edf1ff', tailBorder:'#92a7eb', tailAuto:true, palette:{},
    transitionStyle:'silk', qrStyle:'dots', qrReveal:'scan', qrTheme:'tinted', qrCenter:'avatar', qrInk:'#11172d', qrPaper:'#eef0ff', qrTrim:'#8ca6ff', qrLogo:'', qrRing:true, shineColor:'#e6edff', shineLevel:49, shineSpeed:5.7, exitTime:.75, queueGap:.4, shine:true, particles:true, cardMotion:'orbit', anchor:'center', offsetX:0, offsetY:0,
    scale:100, speed:100, enter:'rise', lang:'ru', ws:'ws://127.0.0.1:8080/', live:true,
    tailAnchor:'top', quietQR:true, order:['prime','identity','story','qr','tail'], times:{prime:3.5,identity:1.05,story:3.85,qr:3.35,tail:1.85}, moves:{prime:.62,identity:.88,story:.82,qr:.9,tail:1.05}
  };
  const enums = {qrFit:['content','manual'],cornerGlowSource:['event','nick','manual'],cornerGlowSide:['left','right'],
    nickShineSource:['event','nick','manual'],runnerStyle:['solid','feather'],cheerArt:['twitch','vector'],layout:['full','compact'],qrDensity:['standard','compact','minimal'],typography:['open','barlow','system','compact','local'], runnerSource:['event','nick','manual'],
    nickGlowMode:['steady','pulse'],nickGlowSource:['nick','event','manual'],
    iconMode:['loop','still','off'],iconStages:['cards','story'],cheerTierMode:['twitch','event'],qrExit:['match','scan','iris','soft'],skin:['studio','reference','orbit'],edgeProfile:['field','corners','diagonal'],motionEase:['silk','float','linear'],qrReveal:['scan','iris','soft'],qrStyle:['dots','rounded','classic'],qrTheme:['tinted','light','dark','manual'],qrCenter:['avatar','initials','symbol','logo','none'],edgeEnter:['fade','ribbon','corners','bloom'], haloSource:['accent','nick','manual'], nickMode:['twitch','accent','manual'], transitionStyle:['silk','morph','dissolve','slide'], glowMotion:['sweep','pulse','still'], cardMotion:['orbit','pulse','still'], anchor:['top-left','top','top-right','left','center','right','bottom-left','bottom','bottom-right'], enter:['rise','slide','zoom'], tailAnchor:['top','top-left','top-right','same','bottom'], lang:['ru','en'] };
  const bounds = {cardDelay:[0,30],leadIn:[0,61],dimSolo:[.25,45],qrPadX:[3,64],qrPadTop:[2,46],qrPadBottom:[3,54],qrGap:[0,28],
    countSize:[55,165],detailSize:[55,165],eyebrowSize:[65,200],statLabelSize:[60,180],statValueSize:[60,180],qrLinkSize:[55,180],
    qrNickSize:[60,150],tailNickSize:[60,150],tailDetailSize:[60,155],kindSize:[65,175],handleSize:[60,180],
    serialSize:[60,170],brandSize:[60,170],phaseSize:[60,170],initialSize:[60,150],
    cornerGlowLevel:[0,100],cornerGlowSize:[20,100],nickShineLevel:[0,100],nickShineSpeed:[1,18],qrScale:[67,130],runnerSoft:[0,100],nickWeight:[100,900],valueWeight:[100,900],metaWeight:[100,900],nickSize:[55,155],metaSize:[65,150],
    runnerLevel:[0,100],runnerWidth:[.5,6],runnerLength:[5,55],runnerSpeed:[1,18],nickGlowSpeed:[.8,12],
    iconScale:[65,165],iconCycle:[1.3,9],  elementSpeed:[50,200],qrScanTime:[0,8],qrClosePart:[18,72],nickLift:[0,100],burstDelay:[0,8],edgeFeather:[0,100],edgeCorner:[0,100],glowDust:[0,100],cardWidth:[12,49],qrWidth:[11,36],qrRadius:[0,52],tailRadius:[0,64],tailSize:[55,140],tailOffset:[2,16],
    cardBezel:[.5,5],flowWidth:[8,64],flowSoft:[0,100],lift:[0,25],heroSize:[60,140],contentDelay:[15,92],entrySize:[25,100],edgeAttack:[0,8],edgeHold:[.25,30],edgeRelease:[0,10],edgeSpread:[3,35],edgeBlur:[0,100],edgeContour:[0,100],edgeSpeed:[.7,18],
    shineLevel:[0,100],shineSpeed:[1,20],haloBlur:[0,100],haloSpread:[0,100],haloSpeed:[.7,18],haloTrail:[0,100],nickGlowLevel:[0,100],nickGlowBlur:[0,100],exitTime:[0,6],queueGap:[0,5],glowLevel:[0,100],dimLevel:[0,90],glass:[20,100],lineWidth:[0,5],radius:[0,50],halo:[0,100],offsetX:[-35,35],offsetY:[-35,35],scale:[50,145],speed:[50,200] };
  // Stage overrides only affect cards. Event routing, timing and screen layers stay global.
  const cardFields = new Set(('tint accent surface glass lineColor lineWidth radius cardWidth qrWidth qrRadius tailRadius tailSize tailOffset scale anchor offsetX offsetY tailAnchor tailAuto tailSurface tailText tailBorder numberColor detailColor statsColor metaColor halo haloSource haloColor haloSpread haloBlur cardMotion haloSpeed haloTrail cardBezel flowWidth flowSoft flowShimmer shine shineColor shineLevel shineSpeed nickMode nickColor nickLift nickGlow nickGlowMode nickGlowSource nickGlowColor nickGlowSpeed nickGlowLevel nickGlowBlur cornerGlow cornerGlowSide cornerGlowSource cornerGlowColor cornerGlowLevel cornerGlowSize nickShine nickShineSource nickShineColor nickShineLevel nickShineSpeed runner runnerStyle runnerSource runnerColor runnerLevel runnerWidth runnerLength runnerSoft runnerSpeed runnerReverse iconMode iconStages iconScale iconCycle cheerArt cheerTierMode nickSize heroSize metaSize qrNickSize tailNickSize eyebrowSize countSize detailSize statLabelSize statValueSize qrLinkSize tailDetailSize kindSize handleSize serialSize brandSize phaseSize initialSize qrDensity qrScale qrFit qrPadX qrPadTop qrPadBottom qrGap qrStyle qrReveal qrExit qrScanTime qrClosePart qrTheme qrInk qrPaper qrRing qrTrim qrCenter qrLogo elementMotion elementSpeed contentDelay').split(' '));
  const styleFor=(base,phase)=>base.cardStyles?.[phase]?{...base,...base.cardStyles[phase]}:base;
  const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
  const color=/^#[0-9a-f]{6}$/i;
  function colorHex(raw) {
    if(typeof raw!=='string')return '';
    let s=raw.trim(); if(/^[0-9a-f]{6}$/i.test(s))s='#'+s;
    if(/^#[0-9a-f]{3}$/i.test(s))s='#'+[...s.slice(1)].map(c=>c+c).join('');
    return color.test(s)?s.toLowerCase():'';
  }
  const faceWeights=(typography,detected)=>typography==='barlow'?Array.from({length:9},(_,i)=>(i+1)*100):
    typography==='open'||typography==='compact'?[400,600,700]:
    typography==='local'&&detected.length?detected:Array.from({length:9},(_,i)=>(i+1)*100);
  const text=(x, max=90)=>typeof x==='string'?x.trim().slice(0,max):'';
  function socket(x) {
    try {const u=new URL(x); if (!['ws:','wss:'].includes(u.protocol)||u.username||u.password||u.search||u.hash||!u.hostname) return ''; return u.href;} catch { return ''; }
  }
  function clean(raw) {
    const o={...defaults,story:cleanStory(raw?.story),order:[...defaults.order],times:{...defaults.times},moves:{...defaults.moves},palette:{},eventTiming:{},fontFaces:[],fontVariable:[],eventIcons:{},cardStyles:{},listenEvents:[...defaults.listenEvents]};
    if (!raw || typeof raw!=='object' || Array.isArray(raw)) return o;
    for (const [k,v] of Object.entries(defaults)) {
      if(typeof v==='boolean' && typeof raw[k]==='boolean') o[k]=raw[k];
      if(enums[k] && enums[k].includes(raw[k])) o[k]=raw[k];
      if(typeof v==='string' && color.test(v) && typeof raw[k]==='string' && color.test(raw[k])) o[k]=raw[k];
      if(bounds[k] && typeof raw[k]==='number' && Number.isFinite(raw[k])) o[k]=clamp(raw[k],...bounds[k]);
    }
    if(typeof raw.fontFamily==='string')o.fontFamily=raw.fontFamily.replace(/[\x00-\x1f\x7f]/g,'').trim().slice(0,100);
    if(Array.isArray(raw.fontFaces))o.fontFaces=[...new Set(raw.fontFaces.filter(v=>Number.isInteger(v)&&v>=100&&v<=900))].sort((a,b)=>a-b).slice(0,36);
    if(Array.isArray(raw.fontVariable)&&raw.fontVariable.length===2&&raw.fontVariable.every(v=>Number.isInteger(v)&&v>=100&&v<=900)&&raw.fontVariable[0]<raw.fontVariable[1])o.fontVariable=[...raw.fontVariable];
    if(o.typography==='local'&&o.fontVariable.length){
      for(const field of ['nickWeight','valueWeight','metaWeight'])o[field]=clamp(Math.round(o[field]),...o.fontVariable);
    }else if(o.typography==='barlow'||o.typography==='open'||o.typography==='compact'||o.typography==='local'&&o.fontFaces.length){
      const weights=faceWeights(o.typography,o.fontFaces);
      for(const field of ['nickWeight','valueWeight','metaWeight'])o[field]=weights.reduce((a,b)=>Math.abs(b-o[field])<Math.abs(a-o[field])?b:a);
    }
    if(typeof raw.qrLogo==='string'&&/^assets\/[a-z0-9._-]{1,110}\.(?:png|webp|jpe?g|svg)$/i.test(raw.qrLogo))o.qrLogo=raw.qrLogo;
    if(raw.qrAvatar===false&&!raw.qrCenter)o.qrCenter='none';
    if(typeof raw.ws==='string') o.ws=socket(raw.ws.slice(0,200))||defaults.ws;
    if(Array.isArray(raw.listenEvents))o.listenEvents=Object.keys(types).filter(k=>raw.listenEvents.includes(k));
    if(Array.isArray(raw.order)) {
      const accepted=[...new Set(raw.order.filter(k=>typeof k==='string'&&Object.hasOwn(phases,k)))];
      if(accepted.length||!raw.order.length)o.order=accepted;
    }
    for(const phase of Object.keys(phases)){
      const style=raw.cardStyles?.[phase];
      if(!style||typeof style!=='object'||Array.isArray(style))continue;
      const partial=Object.fromEntries(Object.entries(style).filter(([k])=>cardFields.has(k)));
      const valid=clean(partial);
      const row={};
      for(const [k,v] of Object.entries(partial)){
        if(typeof defaults[k]==='boolean'&&typeof v==='boolean'||enums[k]?.includes(v)||
           bounds[k]&&Number.isFinite(v)||typeof defaults[k]==='string'&&color.test(defaults[k])&&!!colorHex(v)&&color.test(v)||
           k==='qrLogo'&&(v===''||valid.qrLogo))row[k]=valid[k];
      }
      if(Object.keys(row).length)o.cardStyles[phase]=row;
    }
    for(const k of Object.keys(phases)) {
      if(typeof raw.times?.[k]==='number'&&Number.isFinite(raw.times[k])) o.times[k]=clamp(raw.times[k],.25,25);
      if(typeof raw.moves?.[k]==='number'&&Number.isFinite(raw.moves[k])) o.moves[k]=clamp(raw.moves[k],0,6);
    }
    for(const type of Object.keys(types)) {
      const icons=raw.eventIcons?.[type];
      if(icons&&typeof icons==='object'){
        const icon={};
        if(enums.iconMode.includes(icons.mode))icon.mode=icons.mode;
        if(Number.isFinite(icons.cycle))icon.cycle=clamp(icons.cycle,...bounds.iconCycle);
        if(Object.keys(icon).length)o.eventIcons[type]=icon;
      }
      const row={};
      for(const field of ['card','glow','nick']) {
        const c=colorHex(raw.palette?.[type]?.[field]);
        if(c)row[field]=c;
      }
      if(Object.keys(row).length)o.palette[type]=row;
      const custom=raw.eventTiming?.[type];
      if(custom&&typeof custom==='object'){
        const t={times:{},moves:{}};
        for(const k of Object.keys(phases)){
          if(Number.isFinite(custom.times?.[k]))t.times[k]=clamp(custom.times[k],.25,25);
          if(Number.isFinite(custom.moves?.[k]))t.moves[k]=clamp(custom.moves[k],0,6);
        }
        for(const k of ['edgeAttack','edgeHold','edgeRelease','burstDelay','leadIn'])if(Number.isFinite(custom[k]))t[k]=clamp(custom[k],...bounds[k]);
        if(typeof custom.quietQR==='boolean')t.quietQR=custom.quietQR;
        if(typeof custom.edgeSparks==='boolean')t.edgeSparks=custom.edgeSparks;
        if(enums.qrReveal.includes(custom.qrReveal))t.qrReveal=custom.qrReveal;
        if(Object.keys(t.moves).length||Object.keys(t.times).length||Object.keys(t).length>2)o.eventTiming[type]=t;
      }
    }
    return o;
  }
  function encode(config) {
    const d=clean(config), out={};
    for (const [k,v] of Object.entries(d)) if(JSON.stringify(v)!==JSON.stringify(defaults[k])) out[k]=v;
    return Object.keys(out).length?btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(out)))).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_'):'';
  }
  function recipe(base,kind) {
    const t=base.eventTiming[kind];
    return t?{...base,...t,times:{...base.times,...t.times},moves:{...base.moves,...t.moves}}:base;
  }
  function decode(value) {
    try {if (!value||value.length>48000||!/^[a-zA-Z0-9_-]+$/.test(value)) return clean(); return clean(JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))))); } catch {return clean();}
  }
  function layer(config, which) {
    const o=clean(config);
    if(['glow','dim','card'].includes(which)) for(const k of ['glow','dim','card']) o[k]=k===which&&o[k];
    return o;
  }
  const int=x=>(typeof x==='number'||typeof x==='string')&&x!==''&&x!==null&&x!==undefined&&Number.isFinite(+x)?Math.round(clamp(+x,0,999999999)):null;
  function profile(x) {const s=text(x,40).toLowerCase();return /^[a-z0-9_]{1,25}$/.test(s)?s:'';}
  function avatar(x) {
    try { const u=new URL(x); const h=u.hostname; return u.protocol==='https:'&&['static-cdn.jtvnw.net','cdn.discordapp.com','media.discordapp.net'].includes(h)&&!u.username&&!u.password?u.href:''; }
    catch {return '';}
  }
  const cheerTiers=[1,100,1000,5000,10000];
  function bitsTier(n){return [...cheerTiers].reverse().find(x=>n>=x)||1;}
  const dataText=(v,max=84)=>typeof v==='number'&&Number.isFinite(v)?String(v):text(v,max);
  function cleanFields(raw){
    const out={};
    if(raw&&typeof raw==='object'&&!Array.isArray(raw)){
      for(const [k,v] of Object.entries(raw).slice(0,32)){
        if(!fieldKey(k))continue;
        const obj=v&&typeof v==='object', value=dataText(obj?v.value:v);
        if(value)out[k]={label:text(obj?v.label:'',32)||k.replace(/_/g,' '),value};
      }
    }
    return out;
  }
  function panelRows(item,ids,lang){
    const isEN=lang==='en';
    const counts=isEN?{raid:'Viewers',cheer:'Bits',resub:'Months subscribed',gift:'Gifts'}:{raid:'Зрителей',cheer:'Bits',resub:'Месяцев подписки',gift:'Подарков'};
    const fmt=n=>n===null||n===undefined?'':new Intl.NumberFormat(isEN?'en-US':'ru-RU').format(n);
    const rows={
      value:{label:counts[item.type]||(isEN?'Total':'Количество'),value:fmt(item.value)},
      login:{label:isEN?'Twitch login':'Логин Twitch',value:item.login?'@'+item.login:''},
      plan:{label:isEN?'Subscription tier':'Уровень подписки',value:item.plan},
      streak:{label:isEN?'Subscription streak (months)':'Подряд, месяцев',value:fmt(item.streak)},
      text:{label:isEN?'Message':'Сообщение',value:item.message,wide:true}
    };
    const chosen=[],seen=new Set();
    for(const id of ids){
      const incoming=id==='stats'?item.stats:id.startsWith('field:')?[item.fields[id.slice(6)]]:[rows[id]];
      for(const r of incoming){
        if(!r?.value)continue;
        const signature=r.label+'\0'+r.value;
        if(!seen.has(signature)){seen.add(signature);chosen.push(r);}
      }
    }
    return chosen.slice(0,4);
  }
  function event(raw) {
    if(!raw||typeof raw!=='object'||!Object.hasOwn(types,raw.type)) return null;
    return { type:raw.type, name:text(raw.name,56)||'Anonymous', login:profile(raw.login), avatar:avatar(raw.avatar),
      demo:raw.demo===true, color:colorHex(raw.color??raw.nickColor??raw.userColor), value:int(raw.value), headline:text(raw.headline,70), eyebrow:text(raw.eyebrow,55), detail:text(raw.detail,84), id:text(raw.id,120),
      tier:raw.type==='cheer'?bitsTier(int(raw.tier)??int(raw.value)):null,
      plan:text(raw.plan,28),streak:int(raw.streak),message:text(raw.message,96),fields:cleanFields(raw.fields),
      stats:Array.isArray(raw.stats)?raw.stats.slice(0,4).map(s=>({label:text(s?.label,32),value:dataText(s?.value)})).filter(s=>s.label&&s.value):[] };
  }
  function sample(type,skin) {
    if(!Object.hasOwn(types,type)) return null;
    if(skin==='reference'){
      const d={
        raid:['wukong','viewers',150,'Raiding with','#846af3',[['On Twitch for','17y']]],
        cheer:['TannykK','bits',10000,'Cheered','#b9acff',[['Clips made','11'],['Last seen','3 days ago']]],
        follow:['Hera','New follower',null,'','#63c95f',[['On Twitch for','11y']]],
        resub:['german','month',1,'Resubscribed for','#78d367',[['On Twitch for','19y']]]
      }[type];
      if(d){const [name,detail,value,eyebrow,color,stats]=d;return event({type,name,login:name,detail,value,eyebrow,color,stats:stats.map(([label,value])=>({label,value})),demo:true});}
    }
    const [name,detail,value]=types[type].sample;
    const stats=({raid:[{label:'ON TWITCH FOR',value:'17 years'}],cheer:[{label:'CLIPS MADE',value:'11'},{label:'LAST SEEN',value:'3 days ago'}],follow:[{label:'SIGNAL',value:'NEW FOLLOWER'}],resub:[{label:'FOLLOWING FOR',value:'1 year'}]})[type]||[];
    return event({type,name,detail,value,login:type==='custom'?'':name,stats,color:({raid:'#91ccff',follow:'#5ee8a8',resub:'#e3c66c',cheer:'#ff93d6'})[type],demo:true});
  }
  function demoSample(type,reel){
    const ref=reel==='reference', night=reel==='night-desk', e=sample(type,ref?'reference':'studio');
    if(!e)return null;
    if(!ref&&type==='raid')Object.assign(e,{name:'Northstar',login:'afterimage_demo_north',value:240,detail:'viewers',stats:[{label:'RELAY',value:'RAID INBOUND'},{label:'SECTOR',value:'LYRA-09'}]});
    if(!ref&&type==='cheer')Object.assign(e,{name:'LumaRelay',login:'afterimage_demo_relay',value:3200,detail:'bits',stats:[{label:'RELAY',value:'CHEER / BITS'},{label:'SECTOR',value:'APHELION'}]});
    if(night&&type==='raid')Object.assign(e,{name:'Northstar',login:'northstar',eyebrow:'Crew inbound',stats:[{label:'Relay',value:'LYRA-09'}]});
    if(night&&type==='cheer')Object.assign(e,{name:'Luma',login:'luma',value:1000,tier:1000,eyebrow:'Signal boosted',stats:[{label:'Sector',value:'APHELION'}]});
    return e;
  }
  const customExample={
    type:'custom',name:'Northstar',login:'northstar',detail:'Цель эфира достигнута',
    stats:[{label:'Режим',value:'Тест из Streamer.bot'}],
    fields:{watch_time:{label:'Время просмотра',value:'12 ч 40 мин'},clips:{label:'Клипы',value:7}}
  };
  function previewSample(type,skin,reel='',nativeOnly=false){
    const it=reel?demoSample(type,reel):sample(type,skin);
    if(!it)return null;
    const enrich={
      sub:{plan:'Tier 1'},resub:{plan:'Prime',streak:3,message:'Отличного стрима!'},
      gift:{plan:'Tier 1'},cheer:{message:'Держи немного Bits!'}
    };
    Object.assign(it,enrich[type]);
    if(type==='custom'&&!nativeOnly)Object.assign(it,customExample);
    if(nativeOnly){it.stats=[];it.fields={};if(type==='custom')it.detail='Своё событие';}
    return event(it);
  }
  const twitchNames={follow:['Follow'],sub:['Sub'],resub:['ReSub'],gift:['GiftSub','GiftBomb'],raid:['Raid'],cheer:['Cheer']};
  function subscriptions(selected=defaults.listenEvents){
    const Twitch=Object.entries(twitchNames).flatMap(([key,names])=>selected.includes(key)?names:[]);
    return {...(Twitch.length?{Twitch}:{}),...(selected.includes('custom')?{General:['Custom']}:{})};
  }
  const subscribe=subscriptions();
  function studioConfig(raw){
    const o=clean(raw);
    const oldDelay=o.glow?o.cardDelay:0;
    const hadDelay=o.cardDelay;
    o.cardDelay=0;
    const silent=o.layout==='full'&&o.order[0]==='prime';
    if(silent)o.order.shift();
    if(!silent&&!hadDelay)return o;
    const effectiveDelay=(r)=>+Math.min(61,r.leadIn+oldDelay+(silent?(r.moves.prime+r.times.prime)*100/r.speed:0)).toFixed(3);
    const oldBase=effectiveDelay(o);
    for(const type of Object.keys(o.eventTiming)){
      const t=o.eventTiming[type], value=effectiveDelay(recipe(o,type));
      if(value!==oldBase)t.leadIn=value;
      else delete t.leadIn;
    }
    o.leadIn=oldBase;
    return clean(o);
  }
  function websocketKind(msg){
    return text(msg?.event?.source).toLowerCase()==='general'&&msg.event.type==='Custom'?'custom':null;
  }
  function subPlan(raw,prime){
    if(prime===true||String(raw).toLowerCase()==='prime')return 'Prime';
    const match=/^([123])(?:000)?$/.exec(String(raw));
    return match?'Tier '+match[1]:'';
  }
  function fromWS(msg) {
    if(!msg||!msg.event||!msg.data||typeof msg.data!=='object') return null;
    const source=text(msg.event.source).toLowerCase(), type=msg.event.type, d=msg.data;
    if (source==='general'&&type==='Custom') {
      let x=d.data??d.args?.afterimage??d.afterimage??(d.eventName==='afterimage'?d.args:null);
      if(typeof x==='string') try{x=JSON.parse(x);}catch{return null;}
      return event(x);
    }
    if(source!=='twitch') return null;
    const map={Follow:'follow',Sub:'sub',ReSub:'resub',GiftSub:'gift',GiftBomb:'gift',Raid:'raid',Cheer:'cheer'};
    if(!Object.hasOwn(map,type)) return null;
    if(type==='GiftSub'&&(d.fromGiftBomb||d.isFromGiftBomb||d.isCommunityGift||d.fromCommunitySubGift||d.communityGiftId)) return null;
    const u=d.targetUser??d.user??d.from_broadcaster??d.raider??d.giftedBy??{};
    const anonymous=d.anonymous===true||d.isAnonymous===true;
    const login=anonymous?'':u.login??u.userLogin??u.username??d.userLogin??d.from_broadcaster_user_login??d.user_name??d.userName??d.giftedByLogin;
    const name=anonymous?'Anonymous':u.displayName??u.display_name??u.name??d.displayName??d.userDisplayName??d.from_broadcaster_user_name??d.user_name??d.userName??login??(d.isAnonymous?'Anonymous':undefined);
    let value=null, detail='';
    if(type==='Raid') value=d.viewers??d.viewerCount??d.viewer_count??d.viewersCount;
    if(type==='Cheer') value=d.bits??d.amount;
    if(type==='ReSub') value=d.cumulativeMonths??d.cumulative_months??d.months;
    if(type==='GiftBomb') value=d.gifts??d.giftCount??d.totalGifts??d.count??d.total??d.amount;
    if(type==='GiftSub') value=1;
    const plan=['Sub','ReSub','GiftSub','GiftBomb'].includes(type)?subPlan(d.subTier??d.tier??u.subscriptionTier,d.isPrime):'';
    if(type==='Sub')detail=plan;
    const message=type==='Cheer'||type==='ReSub'?d.text??(typeof d.message==='string'?d.message:d.message?.text):'';
    const streak=type==='ReSub'&&Number(d.streakMonths)>0?d.streakMonths:null;
    const portrait=anonymous?'':[u.profileImageUrl,u.profileImageURL,u.profile_image_url,u.avatarUrl,u.avatar,d.targetUserProfileImageUrl,d.userProfileImageUrl,d.userProfilePicture,d.profileImageUrl,d.profileImageURL,d.profile_image_url,d.avatarUrl,d.avatar].map(avatar).find(Boolean);
    const nick=anonymous?'':[u.color,u.colorHex,u.chatColor,u.userColor,u.colour,d.userColor,d.userColorHex,d.color,d.colorHex,d.chatColor,d.colorCode,d.userColour].map(colorHex).find(Boolean);
    return event({tier:d.cheermote?.tier??d.cheerTier,type:map[type],name,login,value,detail,plan,streak,message,avatar:portrait,color:nick,id:d.messageId??d.id??d.event_id});
  }
  function live(url, onEvent, status=()=>{}, selected=defaults.listenEvents) {
    const allowed=new Set(selected), events=subscriptions(selected);
    if(!Object.keys(events).length){status('disabled');return ()=>{};}
    let ws,timer,closed=false,retry=1;
    function open() {
      if(closed)return;
      status('connecting');
      try{ws=new WebSocket(url);}catch{status('offline');return;}
      ws.onopen=()=>{retry=1;status('connected');ws.send(JSON.stringify({request:'Subscribe',id:'afterimage-subscribe',events}));};
      ws.onmessage=e=>{try {const msg=JSON.parse(e.data);if(msg.id==='afterimage-subscribe'&&msg.status==='error')status('subscription-error'); const item=fromWS(msg);if(item&&allowed.has(websocketKind(msg)||item.type))onEvent(item);}catch{}};
      ws.onerror=()=>status('offline');
      ws.onclose=()=>{if(closed)return;status('offline');timer=setTimeout(open,Math.min(30,retry)*1000);retry*=2;};
    }
    open();return ()=>{closed=true;clearTimeout(timer);if(ws){ws.onclose=null;ws.close();}};
  }
  window.AI={faceWeights,bitsTier,types,phases,defaults,enums,bounds,clean,encode,decode,layer,sample,event,fromWS,subscribe,live,socket,clamp,colorHex,recipe,cardFields,styleFor,demoSample,subscriptions,studioConfig,storyParts,panelKeys,panelID,fieldKey,storyFor,panelRows,previewSample,customExample};
})();
