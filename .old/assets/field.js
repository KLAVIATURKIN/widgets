/* One sampled, rounded distance field. All controls change this one alpha
   value; no side layers, seams, additive corners or clamped blur passes. */
(() => {
  const TAU=Math.PI*2, clamp=(n)=>Math.min(1,Math.max(0,n)), smooth=n=>{n=clamp(n);return n*n*(3-2*n);};
  class EdgeField {
    constructor(canvas){this.canvas=canvas;this.ctx=canvas.getContext('2d',{alpha:true});this.visible=false;this.frame=0;}
    start(cfg,hex,attack){
      this.stop();this.cfg=cfg;this.color=hex.slice(1).match(/../g).map(x=>parseInt(x,16));
      this.resize();this.visible=true;this.started=performance.now();this.attack=attack;
      this.static=matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.draw(this.started+(this.static?attack:0));
      if(!this.static&&(cfg.glowMotion!=='still'||cfg.edgeEnter!=='fade'&&attack)){
        let last=0;
        const tick=t=>{if(!this.visible)return;if(t-last>29){this.draw(t);last=t;}
          if(cfg.glowMotion!=='still'||t-this.started<attack+40)this.frame=requestAnimationFrame(tick);
        };this.frame=requestAnimationFrame(tick);
      }
    }
    resize(){
      if(!this.cfg)return;
      const w=Math.max(2,Math.round(Math.min(384,384*innerWidth/innerHeight))),
            h=Math.max(2,Math.round(w*innerHeight/innerWidth)), ratio=innerWidth/innerHeight;
      this.canvas.width=w;this.canvas.height=h;
      const N=w*h;this.img=this.ctx.createImageData(w,h);
      this.dist=new Float32Array(N);this.a=new Float32Array(N);this.b=new Float32Array(N);this.sparks=new Float32Array(N);
      const r=.041, halfX=ratio*.5+.013, halfY=.5+.013;
      for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++){
        const X=((x+.5)/w-.5)*ratio,Y=(y+.5)/h-.5;
        const dx=Math.abs(X)-halfX+r,dy=Math.abs(Y)-halfY+r;
        const d=Math.hypot(Math.max(dx,0),Math.max(dy,0))+Math.min(Math.max(dx,dy),0)-r;
        const m=Math.hypot(X/ratio,Y)||.001, a=X/ratio/m,b=Y/m;
        const near=Math.max(0,-d), u=halfX-Math.abs(X), v=halfY-Math.abs(Y);
        const ratioUV=Math.min(u,v)/Math.max(u,v), roundedMean=(1+ratioUV**3.15)**(-1/3.15);
        this.a[i]=a;this.b[i]=b;
        this.dist[i]=near*(1-smooth((near-.016)/.043)*(1-roundedMean));
        // Faint pinpoints remain part of the one field, never an outlined second frame.
        const angle=Math.atan2(b,a), n=Math.sin(angle*64+1)*Math.cos(angle*21);
        this.sparks[i]=n>.82?smooth((n-.82)/.12):0;
      }
    }
    draw(now){
      const c=this.cfg, p=this.static||!this.attack?1:clamp((now-this.started)/this.attack);
      const t=(now-this.started)/(1000*c.edgeSpeed), angle=t*TAU;
      const ca=Math.cos(angle),sa=Math.sin(angle), sweep=c.glowMotion==='sweep'&&!this.static, pulse=c.glowMotion==='pulse'&&!this.static;
      const bloom=c.edgeEnter==='bloom'?.6+.4*smooth(p):1, ribbon=c.edgeEnter==='ribbon'&&p<1, opening=c.edgeEnter==='corners'&&p<1;
      const spread=c.edgeSpread*.01*bloom*(.82+c.edgeFeather*.0042), falloff=4.4-c.edgeBlur*.019-c.edgeFeather*.008;
      const filament=c.edgeContour*.0025, corner=c.edgeCorner*.0036, [r,g,b]=this.color, data=this.img.data;
      const pulsation=pulse?.90+.10*Math.cos(angle):1;
      for(let i=0,k=0;i<this.dist.length;i++,k+=4){
        const d=this.dist[i], a=this.a[i], b1=this.b[i], diag=(a-b1)*.7071;
        const u=Math.max(0,1-d/spread);
        let gain=1;
        if(c.edgeProfile==='corners')gain=.34+(c.edgeCorner*.004+.26)*Math.pow(Math.abs(diag),3.7);
        else if(c.edgeProfile==='diagonal')gain=.43+(c.edgeCorner*.003+.29)*Math.pow(Math.abs((a+b1)*.7071),2.6);
        else gain=.88+corner*(2*a*b1)**2;
        if(sweep)gain*=.84+.16*((a*ca+b1*sa)*.5+.5);
        if(ribbon)gain*=.22+.78*smooth((p-.27*(1-a))/.46);
        if(opening)gain*=.3+.7*smooth((p-.38*(1-Math.abs(diag)))/.4);
        const core=Math.max(0,1-Math.abs(d-.014)/.05)**3;
        const dust=c.particles?this.sparks[i]*c.glowDust*.0032*core:0;
        const light=core*(.11+filament*.79)+dust;
        const alpha=clamp((.88*u**falloff+light)*gain*pulsation), white=clamp(light*1.1+core*.08);
        data[k]=r+(238-r)*white;data[k+1]=g+(242-g)*white;data[k+2]=b+(255-b)*white;data[k+3]=255*alpha;
      }
      this.ctx.putImageData(this.img,0,0);
    }
    stop(){cancelAnimationFrame(this.frame);this.visible=false;}
  }
  window.AIEdgeField=EdgeField;
})();
