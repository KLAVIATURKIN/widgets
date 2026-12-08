(() => {
  'use strict';
  const HALF=Math.PI*.5, clamp=x=>Math.max(0,Math.min(1,x));
  const ease=x=>{x=clamp(x);return x*x*(3-2*x);};
  class Feather {
    constructor(el){
      this.path=el.querySelector('path');this.gradient=el.querySelector('linearGradient');this.frame=0;this.start=0;
    }
    update(now,pose,cfg){
      const inset=Math.min(pose.w/8,pose.h/8,Math.max(.7,cfg.runnerWidth*.5));
      const w=Math.max(.1,pose.w-inset*2),h=Math.max(.1,pose.h-inset*2);
      const r=Math.max(0,Math.min(w/2,h/2,pose.r-inset)), a=w-2*r,b=h-2*r,c=HALF*r;
      const total=2*a+2*b+4*c;
      function at(distance){
        let s=((distance%total)+total)%total;
        const arc=(cx,cy,start)=>{const u=start+s/Math.max(r,.001);return [inset+cx+Math.cos(u)*r,inset+cy+Math.sin(u)*r,Math.cos(u),Math.sin(u)];};
        if(s<a)return [inset+r+s,inset,0,-1];s-=a;
        if(s<c)return arc(w-r,r,-HALF);s-=c;
        if(s<b)return [inset+w,inset+r+s,1,0];s-=b;
        if(s<c)return arc(w-r,h-r,0);s-=c;
        if(s<a)return [inset+w-r-s,inset+h,0,1];s-=a;
        if(s<c)return arc(r,h-r,HALF);s-=c;
        if(s<b)return [inset,inset+h-r-s,-1,0];s-=b;
        return arc(r,r,Math.PI);
      }
      const head=(now-this.start)/(cfg.runnerSpeed*1000)*total*(cfg.runnerReverse?-1:1);
      const segment=cfg.runnerLength/100*total, n=Math.max(28,Math.min(76,Math.ceil(segment/3)));
      const width=cfg.runnerWidth*.5, taper=.18+cfg.runnerSoft*.0022;
      const outer=[],inner=[];
      const f=x=>x.toFixed(2);
      for(let j=0;j<=n;j++){
        const t=j/n,[x,y,nx,ny]=at(head-segment+segment*t);
        const k=width*ease(t/taper)*ease((1-t)/taper);
        outer.push(f(x+k*nx)+' '+f(y+k*ny));inner.push(f(x-k*nx)+' '+f(y-k*ny));
      }
      const [x0,y0]=at(head-segment),[x1,y1]=at(head);
      for(const [k,v] of Object.entries({x1:x0,y1:y0,x2:x1,y2:y1}))this.gradient.setAttribute(k,f(v));
      this.path.setAttribute('d','M'+outer.join('L')+'L'+inner.reverse().join('L')+'Z');
    }
    follow(read){
      if(this.frame)return;
      this.start=performance.now();
      const frame=now=>{
        this.frame=0;
        const {pose,cfg,reduced}=read();
        if(!pose||!cfg.runner||cfg.runnerStyle!=='feather')return;
        this.update(reduced?this.start:now,pose,cfg);
        if(!reduced)this.frame=requestAnimationFrame(frame);
      };
      this.frame=requestAnimationFrame(frame);
    }
    stop(){cancelAnimationFrame(this.frame);this.frame=0;}
  }
  window.AIFeather=Feather;
})();
