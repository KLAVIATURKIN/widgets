(() => {
  'use strict';
  const ns='http://www.w3.org/2000/svg';
  function svg(tag,props={},cls=''){
    const n=document.createElementNS(ns,tag);
    for(const [k,v] of Object.entries(props))n.setAttribute(k,v);
    if(cls)n.setAttribute('class',cls);
    return n;
  }
  const poly=(points,cls)=>svg('polygon',{points},cls);
  const path=(d,cls)=>svg('path',{d},cls);
  const dot=(cx,cy,r,cls)=>svg('circle',{cx,cy,r},cls);
  const cheer={
    1:{edge:'6,28 16,4 26,28',a:'6,28 16,4 16,23',b:'16,4 26,28 16,23',c:'6,28 16,23 26,28',tone:'#bac3d4',sparks:2},
    100:{edge:'16,3 29,16 16,29 3,16',a:'16,3 16,16 3,16',b:'16,3 29,16 16,16',c:'3,16 16,16 16,29 29,16 16,29',tone:'#bc83ff',sparks:3},
    1000:{edge:'16,2 28,9 29,22 16,30 3,22 4,9',a:'16,2 4,9 16,14 28,9',b:'16,14 28,9 29,22 16,30',c:'4,9 3,22 16,30 16,14',tone:'#3ee5bb',sparks:4},
    5000:{edge:'16,2 29,14 25,26 16,31 7,26 3,14',a:'16,2 16,16 3,14',b:'16,2 29,14 16,16',c:'3,14 16,16 29,14 25,26 16,31 7,26',tone:'#6ea7ff',sparks:5},
    10000:{edge:'9,3 23,3 30,11 30,22 23,29 9,29 2,22 2,11',a:'9,3 23,3 30,11 21,12 16,7 11,12 2,11',b:'30,11 30,22 23,29 16,25 21,12',c:'2,11 11,12 16,7 21,12 16,25 9,29 2,22',tone:'#ff547a',sparks:7}
  };
  const twitchBase='https://d3aqoihi2n8ty8.cloudfront.net/actions/cheer/dark/';
  function media(host,tier,mode,source,reduced){
    const show=source==='twitch'&&mode!=='off'&&host.dataset.kind==='cheer';
    const animate=mode==='loop'&&!reduced;
    const canonical=cheer[tier]?tier:1;
    const url=show?twitchBase+(animate?'animated/':'static/')+canonical+(animate?'/3.gif':'/3.png'):'';
    if(host.dataset.media===url)return;
    host.dataset.media=url;host.classList.remove('has-cheermote');
    host.querySelector('.twitch-cheermote')?.remove();
    if(!url)return;
    const img=new Image();img.className='twitch-cheermote';img.alt='';img.decoding='async';img.referrerPolicy='no-referrer';
    img.onload=()=>{if(host.dataset.media===url&&img.parentNode===host)host.classList.add('has-cheermote');};
    img.onerror=()=>{if(img.parentNode===host){host.classList.remove('has-cheermote');img.remove();}};
    host.append(img);img.src=url;
  }
  function render(host,type,tier,cheerMode){
    const art=svg('svg',{viewBox:'0 0 32 32',focusable:'false','aria-hidden':'true'},'alert-icon');
    const main=svg('g',{},'icon-main');
    const effects=svg('g',{},'icon-effects');
    const shard=(points,cls)=>{const a=poly(points,cls);effects.append(a);return a;};
    if(type==='cheer'){
      const c=cheer[tier]||cheer[1];host.dataset.tier=String(tier);host.dataset.chroma=c.tone;
      host.style.setProperty('--icon-tone',cheerMode==='event'?'var(--event)':c.tone);
      for(const [j,k] of ['edge','a','b','c'].entries())main.append(poly(c[k],['cheer-base','cheer-light','cheer-mid','cheer-deep'][j]));
      for(let i=0;i<c.sparks;i++){
        const a=i/c.sparks*2*Math.PI+.17,n=shard('16,13.8 18.2,16 16,18.2 13.8,16','cheer-spark');
        n.style.setProperty('--sx',(Math.cos(a)*(10+i%3*3))+'px');n.style.setProperty('--sy',(Math.sin(a)*(10+i%3*3))+'px');
        n.style.setProperty('--lag',(i*.021)+'s');
      }
    }else{
      delete host.dataset.tier;delete host.dataset.chroma;host.style.setProperty('--icon-tone','var(--event)');
      if(type==='follow'){
        main.append(poly('16,3 19,13 29,16 19,19 16,29 13,19 3,16 13,13','icon-fill'),
          poly('16,3 16,16 3,16 13,13','cheer-light'),
          poly('16,16 29,16 19,19 16,29','cheer-deep'));
        effects.append(dot(16,16,8,'follow-ring'),dot(26,7,1.9,'follow-dot'),dot(6,23,1.45,'follow-dot delay'));
      }else if(type==='raid'){
        for(let i=0;i<3;i++){const n=poly('4,7 8,7 15,14 8,21 4,21 11,14','icon-fill raid-arrow');n.style.setProperty('--lag',(i*.13)+'s');n.setAttribute('transform','translate('+(i*6)+' 3)');main.append(n);}
        effects.append(path('M2 27h19','icon-line raid-trail'));
      }else if(type==='sub'){
        main.append(poly('16,3 26,11 24,23 16,29 8,23 6,11','cheer-deep'),
          poly('16,3 26,11 16,15 6,11','cheer-light'),poly('16,15 26,11 24,23 16,29','cheer-mid'),
          poly('16,8 22,14 16,21 10,14','cheer-base'));
        effects.append(path('M8 24 24 8','icon-line sub-flash'));
      }else if(type==='resub'){
        main.append(dot(16,16,6.1,'cheer-deep'),poly('16,10 22,16 16,22 10,16','cheer-light'),path('M25 14a9.5 9.5 0 1 0-1.6 8.5M25 7v7h-7','icon-line'));
        effects.append(dot(16,16,2.4,'icon-fill resub-heart'));
      }else if(type==='gift'){
        main.append(poly('5,13 28,13 26,28 6,28','cheer-deep'),poly('6,17 16,17 16,28 6,28','cheer-mid'),path('M6 17v11h20V17M4 13h24v4H4zM16 13v15','icon-line'),
          path('M16 13c-7 0-10-2-9-5s5-3 9 5c4-8 8-8 9-5s-2 5-9 5Z','icon-line gift-bow'));
        effects.append(path('M16 1v3m-9-.8 2 3m17-3-2 3','icon-line gift-sparks'));
      }else{
        main.append(poly('16,6 25,11 25,21 16,26 7,21 7,11','cheer-deep'),poly('16,7 24,12 16,17 8,12','cheer-mid'),dot(16,16,3,'icon-fill'),dot(16,16,10,'icon-line'));
        effects.append(dot(16,16,11,'custom-wave'),dot(16,16,11,'custom-wave delay'));
      }
    }
    if(type!=='cheer'){
      const secret={follow:4,raid:4,sub:3,resub:3,gift:5,custom:4}[type]||3;
      for(let i=0;i<secret;i++){
        const a=i/secret*Math.PI*2+.44;
        const dust=shard('16,14 17.8,16 16,18 14.2,16','icon-shard');
        dust.style.setProperty('--sx',(Math.cos(a)*(10+i%2*4))+'px');
        dust.style.setProperty('--sy',(Math.sin(a)*(10+i%2*4))+'px');
        dust.style.setProperty('--lag',(i*.045)+'s');
      }
    }
    art.append(main,effects);host.replaceChildren(art);host.dataset.kind=type;
    delete host.dataset.media;host.classList.remove('has-cheermote');
  }
  window.AIIcon={render,media};
})();
