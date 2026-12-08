(() => {
  'use strict';
  const A=window.AI,$=id=>document.getElementById(id), base=new URL('../index.html',location.href);
  const K='afterimage/studio/v2/'+base.pathname, oldK='afterimage/studio/v1/'+base.pathname;
  const full=$('full-frame'), close=$('close-frame'), W=1280,H=720;
  const types={
    follow:['Новый фолловер','Кто-то подписался на канал через Follow'],
    sub:['Новая подписка','Первая платная или Prime-подписка'],
    resub:['Продление подписки','Зритель продлил подписку'],
    gift:['Подарочные подписки','Одиночные и массовые подарки'],
    raid:['Входящий рейд','Другой канал привёл зрителей'],
    cheer:['Bits / Cheer','Зритель отправил Bits'],
    custom:['Мои события Streamer.bot','События, которые отправляет твой Action']
  };
  const names={
    prime:['Метка события','Короткая надпись с типом события'],
    identity:['Портрет зрителя','Аватар и имя пользователя'],
    story:['Детали события','Счётчик, подпись и выбранные панели данных'],
    qr:['QR на Twitch','Ссылка на Twitch-канал зрителя'],
    tail:['Мини-плашка','Имя и событие в одну строку']
  };
  const {groups,motion}=window.AFFields, byID=new Map(groups.flatMap(g=>g[3]).concat(motion).map(d=>[d.id,d]));
  const state={tab:'events',sample:'raid',selected:'story',target:'story',bg:'demo',reel:'',scoped:false,bits:null,dataMode:'demo',storyScope:'all',glowScope:'all'};
  const fresh=()=>A.clean({order:['identity','story','qr','tail']});
  let cfg=fresh(), pending=0, notice, rect=null, req=0, wsCheck, wsTimer, importSeq=0;
  let writers=[], fields={}, dragKey='', over;
  try{
    const previous=JSON.parse(localStorage.getItem(K)||localStorage.getItem(oldK)||'null');
    if(previous?.cfg){
      cfg=adapt(previous.cfg);
      for(const k of ['tab','selected','target','bg','reel','dataMode','storyScope','glowScope'])if(typeof previous[k]==='string')state[k]=previous[k];
      const event=previous.sample||previous.last;if(types[event])state.sample=event;
      state.scoped=!!previous.scoped;
      if(Number.isInteger(previous.bits)&&previous.bits>0)state.bits=A.clamp(previous.bits,1,999999999);
    }
    const query=new URLSearchParams(location.search);
    if(query.has('cfg'))cfg=adapt(A.decode(query.get('cfg')));
  }catch{}
  function adapt(raw){
    const c=A.studioConfig(raw);
    if(!c.card)c.order=[];
    return {...c,card:true};
  }
  function elem(tag,cls='',str=''){const e=document.createElement(tag);e.className=cls;if(str)e.textContent=str;return e;}
  function btn(label,fn,cls='',aria=''){
    const e=elem('button',cls,label);e.type='button';e.onclick=fn;
    if(aria){e.setAttribute('aria-label',aria);e.title=aria;}return e;
  }
  function options(select,map){
    select.replaceChildren();
    for(const [k,v] of Object.entries(map)){const e=elem('option','',v);e.value=k;select.append(e);}
  }
  const eventLabels=Object.fromEntries(Object.entries(types).map(([k,v])=>[k,v[0]]));
  const seconds=n=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2}).format(n);
  function number(value,min,max,aria,change,disabled=false){
    const x=elem('input');x.type='number';x.step='any';x.min=min;x.max=max;x.value=value;x.disabled=disabled;
    x.setAttribute('aria-label',aria);
    x.onchange=()=>{x.value=Number.isFinite(x.valueAsNumber)?change(A.clamp(x.valueAsNumber,min,max)):value;};return x;
  }
  function toast(msg){$('message').textContent=msg;clearTimeout(notice);notice=setTimeout(()=>$('message').textContent='',2900);}
  function save(){try{localStorage.setItem(K,JSON.stringify({...state,cfg}));}catch{}}
  function obsURL(test=false){
    const u=new URL(base), packed=A.encode(cfg);
    if(packed)u.searchParams.set('cfg',packed);
    if(test){u.searchParams.set('demo',state.sample);if(state.reel)u.searchParams.set('reel',state.reel);if(state.dataMode==='native')u.searchParams.set('native','1');if(state.sample==='cheer')u.searchParams.set('bits',sample().value);}
    return u.href;
  }
  function update(){
    $('obs-url').value=obsURL();save();updateDuration();
    writers.forEach(w=>w());fields.fontPanel?.write();
    if(!pending)pending=requestAnimationFrame(()=>{pending=0;inspect();});
  }
  function set(k,v){cfg=A.clean({...cfg,[k]:v});update();}
  function openTab(k){
    if(!['events','show','look'].includes(k))k='events';
    state.tab=k;
    for(const t of document.querySelectorAll('.tabs [data-tab]')){
      if(t.dataset.tab===k)t.setAttribute('aria-current','page');else t.removeAttribute('aria-current');
      $(t.dataset.tab).hidden=t.dataset.tab!==k;
    }
    $('editor-pane').scrollTop=0;save();
  }
  function eventCheck(k){
    const l=elem('label','event-choice'), x=elem('input');x.type='checkbox';x.dataset.event=k;x.checked=cfg.listenEvents.includes(k);
    const caption=elem('span');caption.append(elem('strong','',types[k][0]),elem('small','',types[k][1]));
    l.append(x,caption);x.onchange=()=>{
      set('listenEvents',x.checked?[...cfg.listenEvents,k]:cfg.listenEvents.filter(t=>t!==k));syncEvents();
    };return l;
  }
  function syncEvents(){
    const n=cfg.listenEvents.filter(t=>t!=='custom').length;
    $('event-count').textContent=n+' из 6';
    $('all-twitch').disabled=n===6;$('clear-twitch').disabled=n===0;
    for(const x of document.querySelectorAll('[data-event]'))x.checked=cfg.listenEvents.includes(x.dataset.event);
    $('custom-badge').textContent=cfg.listenEvents.includes('custom')?'Включены':'Выключены';
    $('live').checked=cfg.live;$('live-badge').textContent=cfg.live?'Включено':'Выключено';
    $('frame-state').textContent=!cfg.live||!cfg.listenEvents.includes(state.sample)?'ТОЛЬКО ТЕСТ':'16:9 · ТЕСТ';
  }
  function cleanClip(){
    if(!names[state.selected])state.selected='story';
    if(state.selected==='prime'&&cfg.layout!=='compact')state.selected='story';
  }
  const phases=()=>Object.keys(names).filter(k=>k!=='prime'||cfg.layout==='compact'||cfg.order.includes('prime'));
  const name=k=>k==='prime'&&cfg.layout!=='compact'?'Пауза между карточками':names[k][0];
  const recipe=()=>state.scoped?A.recipe(cfg,state.sample):cfg;
  const hasTiming=t=>t&&(Object.keys(t.times).length||Object.keys(t.moves).length||Object.hasOwn(t,'leadIn'));
  function timeEdit(field,key,value){
    if(state.scoped){
      const o={...cfg.eventTiming[state.sample]};
      if(key)o[field]={...o[field],[key]:value};else o[field]=value;
      set('eventTiming',{...cfg.eventTiming,[state.sample]:o});scopeStatus();
    }else if(key)set(field,{...cfg[field],[key]:value});else set(field,value);
    return key?recipe()[field][key]:recipe()[field];
  }
  function updateDuration(){
    if(!$('duration'))return;
    const r=recipe(), dur=cfg.order.reduce((s,k)=>s+r.times[k]+r.moves[k],0)+r.exitTime;
    $('duration').textContent=cfg.order.length?'≈ '+seconds(r.leadIn+dur*100/r.speed)+' с':'Без карточек';
  }
  function trackOrder(k,position){
    const old=cfg.order, others=old.filter(x=>x!==k), at=old.indexOf(k);
    if(position!==null)others.splice(position-(at>=0&&at<position?1:0),0,k);
    set('order',others);
    drawShow();drawLook();
  }
  function drag(node,k){
    node.draggable=true;
    node.ondragstart=e=>{dragKey=k;e.dataTransfer.setData('text/plain',k);e.dataTransfer.effectAllowed='move';node.closest('.track-item').classList.add('dragging');};
    node.ondragend=()=>{dragKey='';node.closest('.track-item').classList.remove('dragging');over?.classList.remove('over');over=null;};
  }
  function droppable(node,idx){
    node.ondragover=e=>{if(!dragKey)return;e.preventDefault();e.stopPropagation();e.dataTransfer.dropEffect='move';if(over!==node){over?.classList.remove('over');over=node;node.classList.add('over');}};
    node.ondragleave=e=>{if(!node.contains(e.relatedTarget)){node.classList.remove('over');if(over===node)over=null;}};
    node.ondrop=e=>{if(!dragKey)return;e.preventDefault();e.stopPropagation();const k=dragKey;dragKey='';over?.classList.remove('over');over=null;trackOrder(k,idx(e));};
  }
  function selectCard(k,edit=false){
    if(k==='prime'&&cfg.layout!=='compact')return;
    state.selected=k;state.target=k;
    document.querySelectorAll('[data-phase]').forEach(x=>x.toggleAttribute('data-current',x.dataset.phase===k));
    drawLook();inspect();save();
    if(edit)openTab('look');
  }
  function controlCheck(k,label){
    const l=elem('label','inline');const x=elem('input');x.type='checkbox';x.checked=cfg[k];x.dataset.action=k;
    x.onchange=()=>{set(k,x.checked);drawShow();drawLook();$('ambient').querySelector('[data-action="'+k+'"]')?.focus();};
    l.append(x,elem('span','',label));return l;
  }
  function scopeStatus(){
    const note=$('timing-note'), reset=$('timing-reset');
    if(!note||!reset)return;
    const own=hasTiming(cfg.eventTiming[state.sample]);
    note.textContent=own?'Свой тайминг. Порядок карточек одинаков для всех событий.':'Пока как у всех. Измени любое время, чтобы задать своё.';
    reset.hidden=!own;
  }
  function drawShow(){
    const track=$('track'), delay=$('delay'), scope=$('script-scope');
    $('ambient').replaceChildren(controlCheck('glow','Свечение по краям'),controlCheck('dim','Затемнение фона'));
    delay.replaceChildren();
    if(cfg.order.length){
      const l=elem('label','delay-line','Начать карточки через');
      const [min,max]=A.bounds.leadIn;
      l.append(number(recipe().leadIn,min,max,'Задержка до первой карточки',v=>timeEdit('leadIn',null,v)),elem('span','','с'));
      delay.append(l,elem('p','note',cfg.glow?'Отсчёт начинается вместе со свечением. 0 = сразу.':'Отсчёт начинается при получении события. 0 = сразу.'));
    } else if(cfg.dim){
      const l=elem('label','delay-line','Затемнять фон на');
      l.append(number(cfg.dimSolo,...A.bounds.dimSolo,'Сколько секунд затемнять без карточек',v=>{set('dimSolo',v);return cfg.dimSolo;}),elem('span','','с'));delay.append(l);
    }
    scope.replaceChildren();
    if(cfg.order.length){
      const row=elem('div','scope-row'), line=elem('label','','Длительность для:');
      const pick=elem('select');pick.id='timing-scope';pick.setAttribute('aria-label','Длительность для');options(pick,{all:'Всех событий',...eventLabels});
      pick.value=state.scoped?state.sample:'all';
      pick.onchange=()=>{
        state.scoped=pick.value!=='all';
        const changed=state.scoped&&state.sample!==pick.value;
        if(state.scoped)state.sample=pick.value;
        drawShow();syncPreview();update();if(changed)play();$('timing-scope').focus();
      };
      line.append(pick);row.append(line);
      const old=cfg.eventTiming[state.sample];
      if(state.scoped){
        const note=elem('p','note');note.id='timing-note';
        const reset=btn('Вернуть общую длительность',()=>{
          const {leadIn,times,moves,...rest}=cfg.eventTiming[state.sample]||{};
          set('eventTiming',{...cfg.eventTiming,[state.sample]:rest});drawShow();
        },'bare');reset.id='timing-reset';row.append(note,reset);
      }else if(hasTiming(old)){
        row.append(elem('p','note','У выбранного тестового события свой тайминг.'),btn('Редактировать время этого события',()=>{state.scoped=true;drawShow();update();},'bare'));
      }
      scope.append(row);scopeStatus();
    }
    const addArea=$('add-area');addArea.replaceChildren();track.replaceChildren();
    const slot=i=>{const el=elem('li','track-slot');el.setAttribute('aria-hidden','true');droppable(el,()=>i);return el;};
    track.append(slot(0));droppable(track,()=>cfg.order.length);
    if(!cfg.order.length)track.append(elem('li','track-empty',cfg.glow||cfg.dim?'Карточек нет. Показывается только включённый фон.':'Ничего не показывается. Добавь карточку или включи фон.'));
    cfg.order.forEach((k,i)=>{
      const row=elem('li','track-item');row.dataset.phase=k;row.toggleAttribute('data-current',k===state.selected);
      const grip=btn('⠿',()=>{},'handle',name(k)+': перетащить; также есть кнопки вверх и вниз');grip.tabIndex=-1;drag(grip,k);
      const label=btn('',()=>selectCard(k),'track-text','Показать крупным планом: '+name(k));
      label.append(elem('strong','',(i+1)+'. '+name(k)),elem('small','',k==='prime'&&cfg.layout!=='compact'?'Пауза, сохранённая из старых настроек':names[k][1]));
      const controls=elem('div','track-actions');
      for(const [icon,desc,at,disabled] of [['↑','выше',i-1,i===0],['↓','ниже',i+2,i===cfg.order.length-1],['×','убрать',null,false]]){
        const b=btn(icon,()=>{trackOrder(k,at);if(at!==null)track.querySelector('[data-phase="'+k+'"] .track-text')?.focus();else $('add-card')?.focus();},'icon',name(k)+': '+desc);b.disabled=disabled;controls.append(b);
      }
      const last=i===cfg.order.length-1;
      const hold=elem('label','hold',last?'Скрыть через':'До следующей карточки');
      const t=number(recipe().times[k],.25,25,name(k)+': '+(last?'Скрыть через':'До следующей карточки'),v=>timeEdit('times',k,v));t.dataset.hold=k;
      hold.append(t,elem('span','suffix','с после появления'));
      row.append(grip,label,controls,hold);
      droppable(row,e=>e.clientY>row.getBoundingClientRect().top+row.offsetHeight*.5?i+1:i);
      track.append(row,slot(i+1));
    });
    const choices=phases().filter(k=>!cfg.order.includes(k)&&!(k==='prime'&&cfg.layout!=='compact'));
    if(choices.length){
      const pick=elem('select');pick.id='add-pick';pick.setAttribute('aria-label','Какую карточку добавить');
      options(pick,Object.fromEntries(choices.map(k=>[k,name(k)])));
      const add=btn('＋ Добавить карточку',()=>{const k=pick.value;trackOrder(k,cfg.order.length);track.querySelector('[data-phase="'+k+'"] .track-text')?.focus();});
      add.id='add-card';addArea.append(pick,add);
    }
    const list=$('transition-list');list.replaceChildren();
    if(cfg.order.length){
      list.append(elem('p','note','Здесь задаётся время самого движения. Отсчёт «До следующей карточки» начинается только после него.'));
      cfg.order.forEach((k,i)=>{
        const l=elem('label','control'), right=elem('span','right');
        const legend=i===0?'Появление первой карточки':'Переход к «'+name(k)+'»';
        right.append(number(recipe().moves[k],0,6,legend,v=>timeEdit('moves',k,v)),elem('span','','с'));
        l.append(elem('span','',legend),right);list.append(l);
      });
    }else list.append(elem('p','note','Добавь карточку, чтобы задать её переход.'));
    updateDuration();reflectPlaying();
  }
  const manualSources={glowColor:['edgeTint',false],accent:['tint',false],nickColor:['nickMode','manual'],haloColor:['haloSource','manual'],cornerGlowColor:['cornerGlowSource','manual'],
    runnerColor:['runnerSource','manual'],nickGlowColor:['nickGlowSource','manual'],nickShineColor:['nickShineSource','manual'],
    qrInk:['qrTheme','manual'],qrPaper:['qrTheme','manual'],tailSurface:['tailAuto',false],tailBorder:['tailAuto',false]};
  const fractional=new Set('edgeAttack edgeHold edgeRelease edgeSpeed haloSpeed shineSpeed exitTime queueGap cardWidth qrWidth tailOffset cardBezel lift burstDelay qrScanTime runnerWidth runnerSpeed nickGlowSpeed iconCycle nickShineSpeed dimSolo'.split(' '));
  function styleSet(phase,id,value,reset=false){
    if(!phase){
      const o={...cfg,[id]:value};
      if(manualSources[id])o[manualSources[id][0]]=manualSources[id][1];
      cfg=A.clean(o);update();
      if(id==='layout'){
        if(cfg.layout==='full'&&cfg.order.includes('prime')){
          cfg=A.studioConfig(cfg);update();toast('В полноразмерном режиме плашка убрана; её вступительная пауза сохранена.');
        }
        cleanClip();drawShow();drawLook();
      }
      return;
    }
    const o={...cfg.cardStyles[phase]};
    if(reset)delete o[id];
    else{
      o[id]=value;
      if(manualSources[id])o[manualSources[id][0]]=manualSources[id][1];
    }
    set('cardStyles',{...cfg.cardStyles,[phase]:o});
  }
  function field(d,phase,watch=writers){
    const row=elem('div','control-line'), l=elem('label','control '+d.type), right=elem('span','right');
    const x=elem(d.type==='select'?'select':'input');x.id='cfg-'+d.id+'-'+(phase||'base');
    l.htmlFor=x.id;l.append(elem('span','',d.name),right);right.append(x);row.append(l);
    if(d.type==='select')options(x,Object.fromEntries(d.options.map(o=>[o.value,o.name])));
    else x.type=d.type==='check'?'checkbox':d.type;
    const reset=phase?btn('↶',()=>styleSet(phase,d.id,null,true),'reset','Вернуть общее значение: '+d.name):null;
    if(reset)row.append(reset);
    let out;
    if(d.type==='range'){
      [x.min,x.max]=A.bounds[d.id];
      x.step=fractional.has(d.id)?.05:1;
      out=elem('output');out.htmlFor=x.id;right.append(out);
    }
    if(d.type==='text'){x.spellcheck=false;x.maxLength=120;x.placeholder='assets/my-logo.png';}
    function write(){
      const override=phase&&Object.hasOwn(cfg.cardStyles[phase]||{},d.id);
      const effective=override?cfg.cardStyles[phase][d.id]:d.id==='qrReveal'&&phase?A.recipe(cfg,state.sample).qrReveal:cfg[d.id];
      if(d.type==='check')x.checked=effective;else if(document.activeElement!==x||d.type!=='text')x.value=effective;
      if(out)out.value=seconds(effective);
      if(reset){reset.disabled=!override;row.classList.toggle('edited',override);}
    }
    const setLocal=()=>{
      let v=d.type==='check'?x.checked:d.type==='range'?x.valueAsNumber:x.value;
      if(d.type==='text'){
        v=v.trim();if(v&&!A.clean({[d.id]:v})[d.id]){toast('Укажи путь внутри assets/, например assets/my-logo.png.');x.value=cfg[d.id];return;}
      }
      styleSet(phase,d.id,v);
    };
    x.addEventListener(d.type==='text'?'change':'input',setLocal);
    watch.push(write);write();return row;
  }
  const commonMap=[
    ['Компоновка','layout skin anchor offsetX offsetY scale lang'],
    ['Цвет и стекло','tint accent surface glass lineColor lineWidth radius cardWidth numberColor detailColor statsColor metaColor'],
    ['Текст и шрифт','typography nickSize heroSize metaSize nickMode nickColor nickLift kindSize handleSize initialSize serialSize brandSize phaseSize countSize detailSize eyebrowSize statLabelSize statValueSize'],
    ['Подсветка под аватаром и ником','cornerGlow cornerGlowSide cornerGlowSource cornerGlowColor cornerGlowLevel cornerGlowSize nickGlow nickGlowMode nickGlowSource nickGlowColor nickGlowLevel nickGlowBlur nickGlowSpeed nickShine nickShineSource nickShineColor nickShineLevel nickShineSpeed'],
    ['Свечение стекла, кант, блик','haloSource haloColor halo haloSpread haloBlur cardMotion haloSpeed haloTrail cardBezel flowWidth flowSoft flowShimmer runner runnerStyle runnerSource runnerColor runnerLevel runnerWidth runnerLength runnerSoft runnerSpeed runnerReverse shine shineColor shineLevel shineSpeed'],
    ['Иконки событий','iconMode iconStages iconScale iconCycle cheerArt cheerTierMode'],
    ['QR по умолчанию','qrFit qrWidth qrRadius qrScale qrPadX qrPadTop qrPadBottom qrGap qrNickSize qrLinkSize qrDensity qrStyle qrTheme qrInk qrPaper qrRing qrTrim qrCenter qrLogo qrReveal qrExit qrScanTime qrClosePart'],
    ['Мини-плашка по умолчанию','tailAnchor tailOffset tailSize tailRadius tailCarry tailAuto tailSurface tailBorder tailText tailNickSize tailDetailSize']
  ];
  const specific={
    prime:'cardWidth radius kindSize anchor offsetX offsetY',
    identity:'cardWidth radius kindSize handleSize initialSize serialSize brandSize phaseSize anchor offsetX offsetY',
    story:'cardWidth radius kindSize handleSize initialSize serialSize brandSize phaseSize heroSize numberColor detailColor statsColor countSize detailSize eyebrowSize statLabelSize statValueSize anchor offsetX offsetY',
    qr:'qrWidth qrRadius qrFit qrScale qrPadX qrPadTop qrPadBottom qrGap qrNickSize qrLinkSize kindSize initialSize serialSize brandSize phaseSize qrDensity qrStyle qrTheme qrInk qrPaper qrRing qrTrim qrCenter qrLogo qrReveal qrExit qrScanTime qrClosePart anchor offsetX offsetY',
    tail:'tailSize tailRadius tailAuto tailSurface tailBorder tailText tailNickSize tailDetailSize initialSize tailAnchor tailOffset anchor offsetX offsetY'
  };
  const relevant=new Set(Object.values(specific).join(' ').split(' '));
  function groupOf(title,ids,phase,open=false,extra){
    const d=elem('details','fold');d.dataset.settingGroup=title;d.open=open;
    const summary=elem('summary','',title), body=elem('div','detail-body');
    for(const id of ids.split(' ').filter(Boolean))if(byID.has(id))body.append(field(byID.get(id),phase));
    extra?.(body);d.append(summary,body);return d;
  }
  function palette(host){
    const p=elem('select');options(p,eventLabels);p.value=state.sample;
    const l=elem('label','stack','Для события');l.append(p);host.append(l);
    const rows=[];
    for(const [k,label] of [['glow','Свечение экрана'],['card','Акцент карточки'],['nick','Никнейм']]){
      const row=elem('div','control'), a=elem('label','',label), w=elem('span','right'), x=elem('input');
      x.type='color';x.id='event-color-'+k;a.htmlFor=x.id;
      const change=value=>{
        const local={...cfg.palette[p.value]};if(value)local[k]=value;else delete local[k];
        set('palette',{...cfg.palette,[p.value]:local});refresh();
      };
      x.oninput=()=>change(x.value);
      const reset=btn('Авто',()=>change(null));
      w.append(x,reset);row.append(a,w);host.append(row);rows.push([k,x,reset]);
    }
    function refresh(){
      for(const [k,x,r] of rows){
        const v=cfg.palette[p.value]?.[k];x.value=v||A.types[p.value].color;r.disabled=!v;
      }
    }
    p.oninput=refresh;writers.push(refresh);refresh();
  }
  function iconOverrides(host){
    const p=elem('select');options(p,eventLabels);p.value=state.sample;
    const m=elem('select');options(m,{default:'Как у всех',loop:'Плавный цикл',still:'Статичная',off:'Скрыть'});
    const period=number(cfg.iconCycle,...A.bounds.iconCycle,'Период для выбранного события',v=>{edit('cycle',v);return cfg.eventIcons[p.value]?.cycle||cfg.iconCycle;});
    for(const [text,x] of [['Для события',p],['Движение иконки',m],['Период цикла, с',period]]){
      const l=elem('label','control',text);l.append(x);host.append(l);
    }
    const reset=btn('Вернуть общий период',()=>edit('cycle',null),'bare');host.append(reset);
    function refresh(){
      const o=cfg.eventIcons[p.value]||{};m.value=o.mode||'default';period.value=o.cycle||cfg.iconCycle;reset.disabled=!o.cycle;
    }
    function edit(k,v){const o={...cfg.eventIcons[p.value]};if(v===null)delete o[k];else o[k]=v;set('eventIcons',{...cfg.eventIcons,[p.value]:o});}
    p.oninput=refresh;m.oninput=()=>edit('mode',m.value==='default'?null:m.value);writers.push(refresh);refresh();
  }
  function eventOptics(host,kind){
    const p=elem('select');options(p,eventLabels);p.value=state.sample;
    const l=elem('label','stack','Для события');l.append(p);host.append(l);
    const body=elem('div','detail-body');host.append(body);
    const patch=(k,v)=>{
      const o={...cfg.eventTiming[p.value]};if(v===null)delete o[k];else o[k]=v;
      set('eventTiming',{...cfg.eventTiming,[p.value]:o});
    };
    function build(){
      body.replaceChildren();
      const specs=kind==='glow'?['edgeAttack','edgeHold','edgeRelease','edgeSparks','burstDelay','quietQR']:['qrReveal'];
      for(const k of specs){
        const d=byID.get(k), own=cfg.eventTiming[p.value]?.[k], value=A.recipe(cfg,p.value)[k];
        const line=elem('div','control-line'), label=elem('label','control',d.name);
        let x;
        if(d.type==='check'){
          x=elem('input');x.type='checkbox';x.checked=value;x.oninput=()=>{patch(k,x.checked);reset.disabled=false;};
        }else if(d.type==='select'){
          x=elem('select');options(x,Object.fromEntries(d.options.map(o=>[o.value,o.name])));
          x.value=value;x.oninput=()=>{patch(k,x.value);reset.disabled=false;};
        }else x=number(value,...A.bounds[k],d.name,v=>{patch(k,v);reset.disabled=false;return A.recipe(cfg,p.value)[k];});
        label.append(x);const reset=btn('↶',()=>{patch(k,null);build();},'reset','Вернуть общее значение: '+d.name);reset.disabled=own===undefined;
        line.append(label,reset);body.append(line);
      }
    }
    p.oninput=build;build();
  }
  const mainCaptions={eyebrow:'Надпись над событием',icon:'Иконка события',count:'Число',detail:'Подпись события'};
  const panelInfo={
    stats:['Поля из Action','Любые пары «подпись + значение», переданные в stats.'],
    value:['Количество','Зрители рейда, Bits, месяцы подписки или число подарков.'],
    login:['Логин Twitch','Показывает @логин, когда Streamer.bot его передал.'],
    plan:['Уровень подписки','Tier 1–3 или Prime, если есть в событии подписки.'],
    streak:['Серия подписки','Месяцы подряд, если пришли с продлением.'],
    text:['Сообщение зрителя','Текст из Bits или продления. Выводится в эфир только по твоему выбору.']
  };
  const samplePayload=A.customExample;
  function contentEditor(){
    const block=elem('div','group content-editor');
    let addOpen=false;
    function write(patch){
      const o=cfg.story;
      if(state.storyScope==='event')set('story',{...o,byEvent:{...o.byEvent,[state.sample]:{...o.byEvent[state.sample],...patch}}});
      else set('story',{...o,...patch});
    }
    function draw(){
      const rule=state.storyScope==='event'?A.storyFor(cfg,state.sample):cfg.story;
      const actual=sample();
      const previouslyOpen=block.querySelector('.data-help')?.open;
      block.replaceChildren();
      const head=elem('div','group-head'), title=elem('h3','','Что показывать в карточке');
      head.append(title,elem('span','pill','ДАННЫЕ'));block.append(head);
      const scopes=elem('div','button-row data-scopes');scopes.setAttribute('role','group');scopes.setAttribute('aria-label','Для каких событий применять эти поля');
      for(const [k,l] of [['all','Для всех'],['event','Только: '+types[state.sample][0]]]){
        const b=btn(l,()=>{state.storyScope=k;draw();save();b2focus(k);});b.dataset.storyScope=k;b.setAttribute('aria-pressed',String(state.storyScope===k));scopes.append(b);
      }
      function b2focus(k){block.querySelector('[data-story-scope="'+k+'"]')?.focus();}
      block.append(scopes);
      if(state.storyScope==='all'&&cfg.story.byEvent[state.sample]){
        block.append(elem('p','note','У выбранного тестового события есть свои поля. Чтобы изменить их, нажми «Только: …».'));
      }
      if(state.storyScope==='event'&&cfg.story.byEvent[state.sample]){
        const b=btn('Вернуть поля «Для всех»',()=>{
          const byEvent={...cfg.story.byEvent};delete byEvent[state.sample];set('story',{...cfg.story,byEvent});draw();b2focus('event');
        },'bare');block.append(b);
      }
      const top=elem('div','main-parts');top.append(elem('h4','','Основная строка'));
      const opts=elem('div','part-options');
      for(const k of A.storyParts){
        const l=elem('label','inline');const x=elem('input');x.type='checkbox';x.checked=rule.parts.includes(k);x.dataset.part=k;
        l.append(x,elem('span','',mainCaptions[k]));opts.append(l);
        x.onchange=()=>{
          write({parts:x.checked?[...rule.parts,k]:rule.parts.filter(id=>id!==k)});
          draw();block.querySelector('[data-part="'+k+'"]')?.focus();
        };
      }
      top.append(opts);block.append(top);
      const bhead=elem('div','group-head panel-head');bhead.append(elem('h4','','Панели ниже основной строки'));
      const layout=elem('select');options(layout,{auto:'Колонки: авто',one:'Один столбец',two:'Два столбца'});
      layout.value=rule.grid;layout.setAttribute('aria-label','Расположение панелей');layout.onchange=()=>write({grid:layout.value});
      bhead.append(layout);block.append(bhead);
      const list=elem('ol','panel-list');
      for(const [pos,id] of rule.panels.entries()){
        const row=elem('li','panel-item'), content=elem('div','panel-copy');
        const rows=A.panelRows(actual,[id],cfg.lang);
        const label=id.startsWith('field:')?'Моё поле: '+id.slice(6):panelInfo[id][0];
        content.append(elem('strong','',label),elem('span',rows.length?'example-value':'muted',rows.length?rows.map(r=>r.label+' · '+r.value).join(' / '):'Нет данных в этом примере'));
        const actions=elem('div','track-actions');
        for(const [action,icon,labelSuffix] of [['up','↑','выше'],['down','↓','ниже'],['remove','×','убрать']]){
          const x=btn(icon,()=>{
            const order=[...rule.panels];
            if(action==='remove')order.splice(pos,1);else{const other=pos+(action==='up'?-1:1);[order[pos],order[other]]=[order[other],order[pos]];}
            write({panels:order});draw();
            (block.querySelector('[data-panel-index="'+Math.min(pos,order.length-1)+'"] button:not(:disabled)')||block.querySelector('.panel-add'))?.focus();
          },'icon',label+': '+labelSuffix);
          x.disabled=action==='up'&&pos===0||action==='down'&&pos===rule.panels.length-1;actions.append(x);
        }
        row.dataset.panelIndex=pos;row.append(content,actions);list.append(row);
      }
      if(!rule.panels.length)list.append(elem('li','note','Панелей нет. Добавь только нужные поля.'));
      block.append(list);
      const hint=elem('p','note','Пустые поля пропускаются. В карточку попадают до четырёх панелей с данными, сверху вниз по списку.');
      if(rule.panels.includes('text'))hint.textContent+=' Сообщение зрителя может содержать любой текст.';
      block.append(hint);
      const add=btn(addOpen?'Закрыть список':'＋ Добавить панель',()=>{addOpen=!addOpen;draw();(block.querySelector('.panel-menu button:not(:disabled)')||block.querySelector('.panel-add'))?.focus();},'panel-add');
      add.setAttribute('aria-expanded',String(addOpen));add.disabled=rule.panels.length>=8&&!addOpen;block.append(add);
      if(addOpen){
        const menu=elem('div','panel-menu');
        const selectPanel=id=>{
          if(rule.panels.includes(id)){toast('Эта панель уже есть в списке.');return;}
          if(rule.panels.length>=8){toast('Убери лишнюю панель, чтобы добавить другую.');return;}
          write({panels:[...rule.panels,id]});addOpen=false;draw();block.querySelector('.panel-add')?.focus();
        };
        for(const [id,[label,desc]] of Object.entries(panelInfo)){
          const b=btn('',()=>selectPanel(id),'panel-choice');b.append(elem('strong','',label),elem('span','',desc));
          b.disabled=rule.panels.includes(id)||rule.panels.length>=8;menu.append(b);
        }
        const line=elem('form','panel-key'), l=elem('label','','Ключ своего поля'), key=elem('input');
        key.id='panel-key';key.type='text';key.placeholder='watch_time';key.maxLength=32;key.spellcheck=false;l.htmlFor=key.id;
        const enable=btn('Добавить ключ',()=>{},'');enable.type='submit';enable.disabled=rule.panels.length>=8;
        line.onsubmit=e=>{
          e.preventDefault();const k=key.value.trim();
          if(!A.fieldKey(k)){toast('Используй латиницу в нижнем регистре, цифры и подчёркивание. Начни с буквы.');return;}
          selectPanel('field:'+k);
        };
        line.append(l,key,enable);menu.append(line);block.append(menu);
      }
      const d=elem('details','fold data-help'), summary=elem('summary','','Откуда берутся данные?');
      d.open=!!previouslyOpen;
      const body=elem('div','detail-body');
      body.append(elem('p','note','Streamer.bot присылает имя и данные события: у рейда это зрители, у Cheer — Bits, у продления — месяцы, у подарков — количество. Аватар, цвет и сообщение доступны, только если они есть в событии. Стаж на Twitch, клипы и время просмотра виджет сам не собирает.'));
      const kind=elem('label','inline'), x=elem('input');x.type='checkbox';x.checked=state.dataMode==='native';
      x.onchange=()=>{state.dataMode=x.checked?'native':'demo';save();draw();block.querySelector('[data-demo-toggle]')?.focus();inspect();};
      x.dataset.demoToggle='1';kind.append(x,elem('span','','В превью показывать только типичные данные Twitch'));
      body.append(kind,elem('p','note','Это режим предпросмотра, а не настройка эфира. Дополнительные поля из роликов — демонстрационные.'));
      body.append(elem('p','note','Свои данные: включи «События из своих Actions». Передай stats, чтобы вывести готовые пары, или fields, чтобы выбирать поля по ключу. Например, добавь панель с ключом watch_time:'));
      const pre=elem('pre','data-code',JSON.stringify(samplePayload,null,2));body.append(pre);
      const copyCode=btn('Копировать пример JSON',()=>copy(JSON.stringify(samplePayload,null,2),'Пример JSON скопирован.'),'bare');
      const cs=elem('a','','Скачать тестовый Action (.cs)');cs.href='../StreamerBot-ManualTest.cs';cs.download='StreamerBot-ManualTest.cs';
      const link=elem('a','','Документация Streamer.bot ↗︎');link.href='https://docs.streamer.bot/api/websocket/events/general/custom';link.target='_blank';link.rel='noopener';
      const row=elem('div','button-row data-links');row.append(copyCode,cs,link);body.append(row);
      body.append(elem('p','note','В Streamer.bot создай Action с Execute C# Code, вставь код из файла и запусти вручную. Чтобы подставить реальные данные, замени тестовые значения на аргументы своего Action. Если один и тот же рейд отправляешь своим Action, отключи его прямой Twitch-алерт в этом виджете, иначе сработают оба.'));
      d.append(summary,body);block.insertBefore(d,top);
    }
    draw();return block;
  }
  function drawLook(){
    const target=$('look-picks'), host=$('look-panel');
    const catalog={cards:'Общий стиль',...Object.fromEntries(phases().filter(k=>k!=='prime'||cfg.layout==='compact').map(k=>[k,name(k)])),glow:'Свечение по краям экрана',dim:'Затемнение фона'};
    if(!Object.hasOwn(catalog,state.target))state.target=state.selected in catalog?state.selected:'cards';
    target.replaceChildren();
    const marks={cards:'Aa',prime:'◆',identity:'◉',story:'▤',qr:'▦',tail:'━',glow:'✧',dim:'◐'};
    for(const [key,label] of Object.entries(catalog)){
      const b=btn('',()=>{state.target=key;if(names[key])state.selected=key;drawLook();inspect();save();target.querySelector('[data-look="'+key+'"]')?.focus();},'look-pick');
      b.dataset.look=key;b.setAttribute('aria-pressed',String(state.target===key));
      b.append(elem('span','look-symbol',marks[key]),elem('span','',label));
      target.append(b);
    }
    const prev=host.dataset.target===state.target?Object.fromEntries([...host.querySelectorAll('details')].map(d=>[d.dataset.settingGroup,d.open])):{};
    host.dataset.target=state.target;
    host.replaceChildren();writers=[];fields={};
    const t=state.target;
    if(t==='glow'||t==='dim'){
      const note=elem('div','group');
      note.append(elem('h3','form-heading',cfg[t]?'Включено в сценарии':'Выключено в сценарии'),
        elem('p','note','Включение и выключение находится в «Порядок показа». Там видно, что появится в эфире.'),
        btn('К порядку показа →',()=>openTab('show'),'bare'));
      host.append(note);
      if(t==='glow'){
        const scopes=elem('div','button-row data-scopes');scopes.setAttribute('role','group');scopes.setAttribute('aria-label','Общие или индивидуальные настройки свечения');
        for(const [k,l] of [['all','Для всех'],['event','По типу события']]){
          const b=btn(l,()=>{state.glowScope=k;drawLook();save();host.querySelector('[data-glow-scope="'+k+'"]')?.focus();});
          b.dataset.glowScope=k;b.setAttribute('aria-pressed',String(state.glowScope===k));scopes.append(b);
        }
        host.append(scopes);
        if(state.glowScope==='event'){
          host.append(groupOf('Свечение для выбранного события','',null,true,b=>eventOptics(b,'glow')));
        }else{
          host.append(groupOf('Как появляется и гаснет свет','edgeEnter edgeAttack edgeHold edgeRelease quietQR',null,prev['Как появляется и гаснет свет']??true));
          host.append(groupOf('Цвет и мягкость','edgeTint glowColor glowLevel edgeProfile edgeSpread edgeFeather edgeCorner glowDust edgeBlur edgeContour',null,prev['Цвет и мягкость']??false));
          host.append(groupOf('Движение света','glowMotion edgeSpeed particles edgeSparks burstDelay',null,prev['Движение света']??false));
        }
      }else host.append(groupOf('Цвет и плотность','dimColor dimLevel',null,true));
    }else if(t==='cards'){
      host.append(groupOf('Компоновка и язык','layout skin anchor offsetX offsetY lang',null,prev['Компоновка и язык']??true));
      host.append(groupOf('Семейство и начертание шрифта','typography',null,prev['Семейство и начертание шрифта']??false,typographyFields));
      host.append(groupOf('Иконки по типу события','iconStages',null,prev['Иконки по типу события']??false,iconOverrides));
      host.append(groupOf('Цвета по типу события','',null,prev['Цвета по типу события']??false,palette));
    }else{
      const active=cfg.order.includes(t);
      const note=elem('p','note card-context',active?'Правки действуют только на эту карточку.':'Карточки пока нет в порядке показа.');
      host.append(note);
      if(t==='story')host.append(contentEditor());
      const parts=[
        ['Размер и углы','scale cardWidth radius qrWidth qrRadius qrFit qrScale qrPadX qrPadTop qrPadBottom qrGap tailSize tailRadius'],
        ['Цвета и стекло',commonMap[1][1]+' tailAuto tailSurface tailBorder tailText'],
        ['Текст и ник','nickSize heroSize metaSize nickMode nickColor nickLift kindSize handleSize initialSize serialSize brandSize phaseSize countSize detailSize eyebrowSize statLabelSize statValueSize qrNickSize qrLinkSize tailNickSize tailDetailSize'],
        commonMap[3],commonMap[4],
        ['Рисунок и появление QR','qrDensity qrStyle qrTheme qrInk qrPaper qrRing qrTrim qrCenter qrLogo qrReveal qrExit qrScanTime qrClosePart'],
        ['Иконки и появление деталей','iconMode iconScale iconCycle cheerArt cheerTierMode elementMotion elementSpeed contentDelay'],
        ['Положение','anchor offsetX offsetY tailAnchor tailOffset']
      ];
      for(const [i,[title,ids]] of parts.entries()){
        const kept=[...new Set(ids.split(' '))].filter(k=>!relevant.has(k)||specific[t].split(' ').includes(k)).filter(k=>A.cardFields.has(k));
        if(t!=='qr'&&title==='Рисунок и появление QR')continue;
        if(kept.length)host.append(groupOf(title,kept.join(' '),t,prev[title]??(t!=='story'&&i===0)));
      }
      if(t==='tail')host.append(groupOf('Удержание мини-плашки','tailCarry',null,prev['Удержание мини-плашки']??false));
      const reset=btn('Сбросить внешний вид этой карточки',()=>{
        const o={...cfg.cardStyles};delete o[t];set('cardStyles',o);
      },'bare');
      host.append(reset);
      const status=()=>{reset.disabled=!cfg.cardStyles[t];};writers.push(status);status();
    }
  }
  function typographyFields(host){
    const row=elem('div','font-row'), local=elem('input'), list=elem('datalist'), scan=elem('button','ghost','Показать шрифты Windows / системы');
    const label=elem('label','control'), right=elem('span','right'), info=elem('small','font-help');
    let byFamily=new Map(), requested=0;
    local.id='font-family';local.maxLength=100;local.placeholder='Например: Barlow или Aptos';local.setAttribute('list','local-families');
    local.autocomplete='off';local.spellcheck=false;list.id='local-families';
    label.htmlFor=local.id;label.append(elem('span','','Название установленного шрифта'),right);right.append(local);scan.type='button';
    info.textContent='Можно ввести семейство вручную. Показ списка работает в Chrome или Edge с разрешением; в OBS разрешение не нужно. Шрифт должен быть установлен на компьютере с OBS.';
    row.append(label,list,scan,info);host.append(row);
    const weights=[];
    for(const [key,title] of [['nickWeight','Жирность ника'],['valueWeight','Жирность числа и основного текста'],['metaWeight','Жирность подписей']]){
      const line=elem('label','control'), select=elem('select'), numeric=elem('input'), right=elem('span','right');
      select.id='cfg-'+key;numeric.id='variable-'+key;numeric.type='number';numeric.step='1';
      line.htmlFor=select.id;numeric.setAttribute('aria-label',title);
      right.append(select,numeric);line.append(elem('span','',title),right);host.append(line);
      select.oninput=()=>set(key,+select.value);numeric.onchange=()=>set(key,Number.isFinite(numeric.valueAsNumber)?numeric.valueAsNumber:cfg[key]);
      weights.push([key,select,numeric]);fields[key]={control:select,write:()=>{select.value=cfg[key];}};
    }
    function reconcile(){
      row.hidden=cfg.typography!=='local';
      if(document.activeElement!==local)local.value=cfg.fontFamily;
      const available=A.faceWeights(cfg.typography,cfg.fontFaces), signature=available.join(',');
      for(const [k,sel,numeric] of weights){
        const variable=cfg.typography==='local'&&cfg.fontVariable.length;
        sel.hidden=!!variable;numeric.hidden=!variable;
        if(variable){[numeric.min,numeric.max]=cfg.fontVariable;numeric.value=cfg[k];}
        if(sel.dataset.weights!==signature){
          sel.dataset.weights=signature;sel.replaceChildren(...available.map(v=>{
            const names={100:'Thin',200:'ExtraLight',300:'Light',400:'Regular',500:'Medium',600:'SemiBold',700:'Bold',800:'ExtraBold',900:'Black'};
            const o=elem('option','',v+(names[v]?' · '+names[v]:''));o.value=v;return o;
          }));
        }
        sel.value=available.includes(cfg[k])?cfg[k]:available.reduce((a,b)=>Math.abs(a-cfg[k])<Math.abs(b-cfg[k])?a:b);
      }
    }
    async function readWeights(f){
      // Read only the chosen family's font headers. The panel never uploads font bytes.
      try{
        const data=new DataView(await (await f.blob()).arrayBuffer());
        let os=0,fvar=0;
        const tableCount=Math.min(512,data.getUint16(4));
        for(let i=0;i<tableCount;i++){
          const p=12+i*16;if(p+16>data.byteLength)break;
          const name=data.getUint32(p), off=data.getUint32(p+8);
          if(name===0x4f532f32)os=off;if(name===0x66766172)fvar=off;
        }
        if(fvar&&fvar+16<data.byteLength){
          const d=fvar+data.getUint16(fvar+4), count=Math.min(32,data.getUint16(fvar+8)), size=data.getUint16(fvar+10);
          for(let i=0;i<count&&size>=20;i++){
            const p=d+i*size;if(p+20>data.byteLength)break;
            if(data.getUint32(p)===0x77676874){
              const a=Math.round(data.getInt32(p+4)/65536), b=Math.round(data.getInt32(p+12)/65536);
              return {range:[a,b],weights:[]};
            }
          }
        }
        if(os&&os+8<data.byteLength){const w=data.getUint16(os+4);if(w>=100&&w<=900)return {weights:[w]};}
      }catch{}
      const name=(f.style||'').toLowerCase().replace(/[-_ ]/g,'');
      for(const [word,n] of [['extrablack',900],['black',900],['heavy',900],['extrabold',800],['ultrabold',800],['semibold',600],['demibold',600],['bold',700],['medium',500],['extralight',200],['ultralight',200],['light',300],['thin',100]])if(name.includes(word))return {weights:[n]};
      return {weights:[400]};
    }
    async function chosen(){
      const seq=++requested, value=local.value.trim(), faces=byFamily.get(value.toLocaleLowerCase());
      if(value===cfg.fontFamily&&(!faces||cfg.fontFaces.length||cfg.fontVariable.length))return;
      cfg=A.clean({...cfg,fontFamily:value,fontFaces:[],fontVariable:[]});update();
      if(faces){
        const fs=await Promise.all(faces.filter(x=>!/italic|oblique/i.test(x.style)).slice(0,40).map(readWeights));
        const weights=fs.flatMap(x=>x.weights), variable=fs.find(x=>x.range)?.range||[];
        if(seq===requested&&cfg.fontFamily===value){cfg=A.clean({...cfg,fontFaces:weights,fontVariable:variable});update();}
      }
    }
    local.onchange=chosen;
    scan.onclick=async()=>{
      if(!window.queryLocalFonts){toast('Этот браузер не умеет показать список. Введи название вручную.');return;}
      try{
        const fonts=await window.queryLocalFonts();byFamily=new Map();
        for(const f of fonts){const key=f.family.toLocaleLowerCase();if(!byFamily.has(key))byFamily.set(key,[]);byFamily.get(key).push(f);}
        list.replaceChildren(...[...byFamily.values()].map(g=>g[0].family).sort((a,b)=>a.localeCompare(b)).map(name=>{const el=elem('option');el.value=name;return el;}));
        info.textContent=byFamily.size+' семейств. Выбери название из подсказок. Доступные начертания появятся ниже.';
        if(local.value)await chosen();else local.focus();
      }catch{toast('Не удалось получить список. Название всё равно можно ввести вручную.');}
    };
    fields.fontPanel={write:reconcile};reconcile();
  }
  function sample(type=state.sample){
    const it=A.previewSample(type,cfg.skin,state.reel,state.dataMode==='native');
    if(type==='cheer'&&state.bits!==null){it.value=state.bits;it.tier=A.bitsTier(state.bits);}
    return it;
  }
  function post(f,kind,extra={}){
    f.contentWindow?.postMessage({afterimage:1,kind,config:cfg,...extra},location.origin);
  }
  function syncPreview(){
    $('sample').value=state.sample;
    $('bg').value=state.bg;
    $('viewport').dataset.bg=state.bg;$('viewport').dataset.reel=state.reel;
    $('bits-label').hidden=state.sample!=='cheer';$('bits').value=sample('cheer').value;
    syncEvents();
  }
  function inspect(){
    cleanClip();
    const event=sample();if(!event.login&&event.demo)event.login='afterimage_demo';
    $('close-title').textContent=name(state.selected);
    post(close,'inspect',{event,phase:state.selected,requestId:++req});
  }
  function place(){
    const view=$('viewport'), w=view.clientWidth,h=view.clientHeight,s=Math.min(w/W,h/H);
    const x=(w-W*s)/2,y=(h-H*s)/2;
    const move=(node,x,y,s)=>{
      node.style.transform='translate('+x+'px,'+y+'px) scale('+s+')';node.dataset.ready='1';
    };
    for(const [k,v] of Object.entries({vx:x,vy:y,vw:W*s,vh:H*s}))view.style.setProperty('--'+k,v+'px');
    move(full,x,y,s);
    const v=$('close-viewport'), sw=v.clientWidth,sh=v.clientHeight;
    $('no-card').hidden=!!rect;
    if(!rect){$('no-card').textContent='Подготавливаю карточку…';delete close.dataset.ready;return;}
    const zoom=Math.min(sw*.86/rect.w,sh*.82/rect.h,1.8);
    move(close,(sw-rect.w*zoom)/2-rect.x*zoom,(sh-rect.h*zoom)/2-rect.y*zoom,zoom);
  }
  function play(){
    if(!cfg.glow&&!cfg.dim&&!cfg.order.length){toast('На вкладке «Порядок показа» добавь карточку или включи фон.');return;}
    $('preview-tip').hidden=true;post(full,'play',{event:sample()});
  }
  async function copy(value,success='Ссылка скопирована.'){
    try{await navigator.clipboard.writeText(value);}catch{
      const tmp=elem('textarea');tmp.value=value;tmp.style.position='fixed';tmp.style.left='-9999px';document.body.append(tmp);tmp.select();
      let done=false;try{done=document.execCommand('copy');}catch{}finally{tmp.remove();}
      if(!done){$('obs-url').focus();$('obs-url').select();toast('Скопируй выделенную ссылку вручную.');return;}
    }
    toast(success);
  }
  const motionWriters=[], motionHost=$('motion');
  for(const d of motion.filter(d=>!['dimSolo','elementMotion','elementSpeed','contentDelay'].includes(d.id)))motionHost.append(field(d,null,motionWriters));
  function refresh(){
    cleanClip();$('ws').value=cfg.ws;
    drawShow();drawLook();syncPreview();update();
    motionWriters.forEach(w=>w());
  }
  const size=new ResizeObserver(place);size.observe($('viewport'));size.observe($('close-viewport'));
  close.addEventListener('load',inspect);
  function reflectPlaying(){
    const mark=full.contentDocument?.body?.dataset.phase;
    for(const row of $('track').querySelectorAll('[data-phase]'))row.toggleAttribute('data-playing',mark===row.dataset.phase);
  }
  let phaseWatch;
  function observeFull(){
    const doc=full.contentDocument;
    if(doc?.body){phaseWatch?.disconnect();phaseWatch=new MutationObserver(reflectPlaying);phaseWatch.observe(doc.body,{attributes:true,attributeFilter:['data-phase']});}
  }
  full.addEventListener('load',observeFull);
  addEventListener('message',e=>{
    if(e.origin!==location.origin||e.data?.afterimage!==1)return;
    if(e.source===full.contentWindow&&e.data.kind==='ready')observeFull();
    if(e.source!==close.contentWindow)return;
    if(e.data.kind==='ready')inspect();
    if(e.data.kind==='card-frame'&&e.data.requestId===req){const r=e.data.rect;rect=r&&r.w>0&&r.h>0?r:null;place();}
  });
  options($('sample'),eventLabels);
  for(const k of Object.keys(types).filter(k=>k!=='custom'))$('event-list').append(eventCheck(k));
  $('custom-event').append(eventCheck('custom'));
  $('all-twitch').onclick=()=>{set('listenEvents',[...Object.keys(types).filter(t=>t!=='custom'),...cfg.listenEvents]);syncEvents();};
  $('clear-twitch').onclick=()=>{set('listenEvents',cfg.listenEvents.filter(t=>t==='custom'));syncEvents();};
  $('live').oninput=e=>{set('live',e.target.checked);syncEvents();};
  $('ws').onchange=e=>{
    const v=A.socket(e.target.value.trim());
    if(!v){e.target.value=cfg.ws;toast('Укажи адрес ws:// или wss:// без логина и параметров.');return;}
    set('ws',v);e.target.value=cfg.ws;
  };
  $('test-ws').onclick=()=>{
    try{
      wsCheck?.close();clearTimeout(wsTimer);
      const ws=wsCheck=new WebSocket(cfg.ws), status=$('ws-state');
      status.textContent='Подключаюсь…';
      ws.onopen=()=>{if(ws===wsCheck)ws.send(JSON.stringify({request:'GetEvents',id:'afterimage-test'}));};
      ws.onmessage=e=>{if(ws!==wsCheck)return;try{
        const r=JSON.parse(e.data);if(r.id!=='afterimage-test')return;
        status.textContent=r.status==='ok'?'Streamer.bot отвечает.':'Сервер отклонил запрос. Проверь доступ.';
        clearTimeout(wsTimer);ws.close();
      }catch{}};
      ws.onerror=()=>{if(ws===wsCheck){clearTimeout(wsTimer);status.textContent='Нет связи. Проверь адрес и запуск сервера.';}};
      wsTimer=setTimeout(()=>{if(ws===wsCheck){status.textContent='Сервер не ответил.';ws.close();}},3500);
    }catch{toast('Не удалось открыть WebSocket.');}
  };
  for(const b of document.querySelectorAll('[data-tab],[data-go]'))b.onclick=()=>openTab(b.dataset.tab||b.dataset.go);
  $('edit-card').onclick=()=>{selectCard(state.selected,true);if(matchMedia('(max-width:860px)').matches)$('look').scrollIntoView({block:'start'});};
  $('sample').onchange=e=>{state.sample=e.target.value;syncPreview();drawShow();drawLook();update();play();};
  $('bits').onchange=e=>{state.bits=Math.round(A.clamp(e.target.valueAsNumber||10000,1,999999999));syncPreview();save();if(state.target==='story')drawLook();inspect();play();};
  $('bg').onchange=e=>{state.bg=e.target.value;syncPreview();save();};
  $('play').onclick=play;$('stop').onclick=()=>{$('preview-tip').hidden=false;post(full,'stop');};
  $('copy').onclick=()=>copy(obsURL());
  $('test-url').onclick=()=>copy(obsURL(true));
  $('export-json').onclick=()=>{
    const data={...cfg,...(state.reel?{demoProfile:state.reel}:{})};
    const objectURL=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)+'\n'],{type:'application/json'}));
    const a=elem('a');a.href=objectURL;a.download='afterimage-settings.json';a.click();setTimeout(()=>URL.revokeObjectURL(objectURL),1000);
  };
  $('import-json').onclick=()=>$('import-file').click();
  $('import-file').onchange=async e=>{
    const f=e.target.files[0], seq=++importSeq;e.target.value='';
    if(!f)return;
    try{
      if(f.size>100000)throw Error();
      const raw=JSON.parse((await f.text()).replace(/^\uFEFF/,''));
      if(seq!==importSeq)return;
      if(!raw||Array.isArray(raw)||typeof raw!=='object'||!Object.keys(raw).some(k=>Object.hasOwn(A.defaults,k)&&k!=='v'))throw Error();
      cfg=adapt(raw);
      state.reel=['reference','night-desk','low-orbit'].includes(raw.demoProfile)?raw.demoProfile:cfg.skin==='reference'?(cfg.layout==='compact'?'night-desk':'reference'):'';
      state.dataMode='demo';state.storyScope=state.glowScope='all';
      state.scoped=!!hasTiming(cfg.eventTiming[state.sample]);post(full,'stop');$('preview-tip').hidden=false;refresh();
      toast('Настройки загружены из '+f.name+'. Скопируй новую ссылку в OBS.');
    }catch{if(seq===importSeq)toast('Не удалось открыть файл настроек Afterimage. Нужен JSON из экспорта.');}
  };
  openTab(state.tab);refresh();place();observeFull();
})();
