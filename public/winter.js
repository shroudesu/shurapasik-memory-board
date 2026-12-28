(() => {
  const wrap=document.querySelector(".board-wrap");
  if(!wrap)return;
  const ns="http://www.w3.org/2000/svg";
  const svg=document.createElementNS(ns,"svg");
  svg.setAttribute("class","winter-lights");
  svg.setAttribute("aria-hidden","true");
  wrap.append(svg);
  const palette=[
    ["#fff7cf","#ffc85a","#bd641c"],["#ffe4d5","#ff6c54","#a9271d"],
    ["#e6faff","#70d7ff","#2374bb"],["#e2ffdb","#70e5a0","#23845a"]
  ];
  function draw(){
    const w=Math.max(1,wrap.clientWidth*.98), h=78;
    svg.setAttribute("viewBox","0 0 "+w+" "+h);
    let defs='<linearGradient id="socket" x2="1" y2="1"><stop stop-color="#657363"/><stop offset=".45" stop-color="#26392d"/><stop offset="1" stop-color="#101b15"/></linearGradient>';
    palette.forEach((c,i)=>{
      defs+='<radialGradient id="glass'+i+'" cx=".3" cy=".25" r=".8"><stop stop-color="'+c[0]+'"/><stop offset=".38" stop-color="'+c[1]+'"/><stop offset="1" stop-color="'+c[2]+'"/></radialGradient>'+
        '<radialGradient id="halo'+i+'"><stop stop-color="'+c[1]+'" stop-opacity=".68"/><stop offset=".45" stop-color="'+c[1]+'" stop-opacity=".24"/><stop offset="1" stop-color="'+c[1]+'" stop-opacity="0"/></radialGradient>';
    });
    const spans=Math.max(1,Math.round(w/190)), span=w/spans;
    let path="M0 5";
    for(let i=0;i<spans;i++)path+=" Q"+((i+.5)*span)+" 37 "+((i+1)*span)+" 5";
    let lights="", n=Math.max(5,Math.round(w/43));
    for(let i=0;i<n;i++){
      const x=(i+.5)*w/n, t=(x/span)%1, y=5+64*t*(1-t);
      const c=(i*3+Math.floor(i/7))%4, tilt=Math.sin(i*2.7)*9;
      const duration=2.2+(i*0.71%2.1), delay=-(i*.63%3.8);
      if(i%6===2){
        lights+='<g transform="translate('+x+' '+y+') rotate('+tilt+')">'+
          '<g class="light-glow" style="--period:'+duration+'s;--delay:'+delay+'s"><circle cy="17" r="24" fill="url(#halo0)"/></g>'+
          '<path d="M0 0v7" stroke="#ad8950" stroke-width="1.8"/>'+
          '<g class="glass" style="--period:'+duration+'s;--delay:'+delay+'s">'+
          '<path d="M0 6 3.2 13 10.5 14 5.2 19.5 6.5 27 0 23 -6.5 27 -5.2 19.5 -10.5 14 -3.2 13Z" fill="url(#glass0)" stroke="#d99635" stroke-width="1"/>'+
          '<path d="M0 8 0 18 -8 15 M0 18 5 25" fill="none" stroke="#fff4c4" stroke-width=".8" opacity=".8"/></g></g>';
        continue;
      }
      lights+='<g transform="translate('+x+' '+y+') rotate('+tilt+')">'+
        '<g class="light-glow" style="--period:'+duration+'s;--delay:'+delay+'s"><circle cx="0" cy="15" r="20" fill="url(#halo'+c+')"/></g>'+
        '<path d="M-3.5 0 Q0 -2 3.5 0 L3 6 Q0 8 -3 6Z" fill="url(#socket)" stroke="#15231a" stroke-width=".8"/>'+
        '<path d="M-3 2h6 M-3 4h6" stroke="#71806d" stroke-width=".6" opacity=".8"/>'+
        '<g class="glass" style="--period:'+duration+'s;--delay:'+delay+'s">'+
        '<path d="M-3 6 C-6 10 -6 15 -3 19 Q0 23 3 19 C6 15 6 10 3 6Z" fill="url(#glass'+c+')" stroke="'+palette[c][2]+'" stroke-width=".7"/>'+
        '<path d="M-2.6 9 Q-4.1 12 -3 15" fill="none" stroke="#fff" stroke-width="1.1" stroke-linecap="round" opacity=".8"/>'+
        '<ellipse cx="1" cy="17" rx="1.3" ry="2.1" fill="'+palette[c][0]+'" opacity=".65"/></g></g>';
    }
    svg.innerHTML='<defs>'+defs+'</defs>'+
      '<path d="'+path+'" fill="none" stroke="#0c140e" stroke-width="5" stroke-linecap="round" opacity=".65" transform="translate(0 2)"/>'+
      '<path d="'+path+'" fill="none" stroke="#263b2b" stroke-width="3.5" stroke-linecap="round"/>'+
      '<path d="'+path+'" fill="none" stroke="#77866a" stroke-width="1" stroke-dasharray="2 4" opacity=".9"/>'+lights;
  }
  draw();
  new ResizeObserver(draw).observe(wrap);
})();

(() => {
  const canvas=document.getElementById("snowCanvas");
  if(!canvas||matchMedia("(prefers-reduced-motion: reduce)").matches)return;
  const ctx=canvas.getContext("2d");
  let w=innerWidth,h=innerHeight,last=0;
  function resize(){
    w=innerWidth;h=innerHeight;
    const dpr=Math.min(devicePixelRatio||1,1.5);
    canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);
  }
  resize();addEventListener("resize",resize);
  const sprite=document.createElement("canvas");sprite.width=sprite.height=32;
  const sc=sprite.getContext("2d"), glow=sc.createRadialGradient(16,16,0,16,16,16);
  glow.addColorStop(0,"rgba(255,255,255,1)");
  glow.addColorStop(.4,"rgba(232,246,255,.86)");
  glow.addColorStop(1,"rgba(220,240,255,0)");
  sc.fillStyle=glow;sc.fillRect(0,0,32,32);
  const flakes=Array.from({length:Math.min(110,Math.max(28,Math.round(w/17)))},()=>({
    x:Math.random()*w,y:Math.random()*h,r:1+Math.random()*3,
    speed:12+Math.random()*34,phase:Math.random()*Math.PI*2,
    opacity:.25+Math.random()*.55
  }));
  function frame(now){
    const dt=last?Math.min(.04,(now-last)/1000):0;last=now;
    ctx.clearRect(0,0,w,h);
    for(const f of flakes){
      f.phase+=dt*.8;f.x+=Math.sin(f.phase)*dt*13;f.y+=f.speed*dt;
      if(f.y>h+8){f.y=-8;f.x=Math.random()*w}
      if(f.x>w+8)f.x=-8;if(f.x< -8)f.x=w+8;
      ctx.globalAlpha=f.opacity;ctx.drawImage(sprite,f.x-f.r*1.6,f.y-f.r*1.6,f.r*3.2,f.r*3.2);
    }
    ctx.globalAlpha=1;requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();

