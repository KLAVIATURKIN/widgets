(() => {
  'use strict';
  const btn=document.getElementById('replay'),frame=document.getElementById('overlay');
  const key=['reference','low-orbit','night-desk'].includes(document.documentElement.dataset.reel)?document.documentElement.dataset.reel:'reference';
  const ref=key==='reference', night=key==='night-desk', duration=ref?85.2:night?29.9:42.8;
  const schedule=ref?[[5.9,'raid'],[25.9,'cheer'],[44.7,'follow'],[65.5,'resub']]:night?[[1.25,'raid'],[15.15,'cheer']]:[[1.2,'raid'],[22.1,'cheer']];
  const q=new URLSearchParams(location.search);
  let jobs=[], ready=false, settings, busy=false, loading=false;
  if(q.get('clean')==='1')document.body.classList.add('clean');
  function emit(msg){frame.contentWindow?.postMessage({afterimage:1,...msg},location.origin);}
  function stop(){
    for(const job of jobs)clearTimeout(job);jobs=[];
    emit({kind:'stop'});busy=false;document.body.classList.remove('running');btn.textContent='▶ Play demo';
  }
  async function play(){
    if(!ready||busy||loading)return;
    loading=true;
    try{
      if(!settings){const req=await fetch('../presets/'+key+'.json',{cache:'no-cache'});if(!req.ok)throw Error();settings=await req.json();}
      emit({kind:'stop'});busy=true;document.body.classList.add('running');btn.textContent='■ Stop demo';
      for(const [t,type] of schedule){
        const event=AI.demoSample(type,key);
        jobs.push(setTimeout(()=>emit({kind:'play',config:settings,event}),t*1000));
      }
      jobs.push(setTimeout(()=>{busy=false;document.body.classList.remove('running');btn.textContent='↻ Replay demo';},duration*1000));
    }catch{btn.textContent='Preset unavailable';}finally{loading=false;}
  }
  function markReady(){if(ready)return;ready=true;if(q.get('autoplay')==='1')play();}
  addEventListener('message',e=>{if(e.origin===location.origin&&e.source===frame.contentWindow&&e.data?.afterimage===1&&e.data.kind==='ready')markReady();});
  frame.addEventListener('load',markReady);
  /* A cached iframe can finish before the defer script subscribes. */
  try {if(frame.contentDocument?.readyState==='complete'&&frame.contentDocument?.body?.dataset.phase)markReady();}catch{}
  btn.onclick=()=>{if(busy)stop();else play();};
})();
