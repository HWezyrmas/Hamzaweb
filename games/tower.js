/* Stack the tower: one-tap stacking game with sprite floors. Draws only while playing or settling, pauses off screen */
(()=>{const cv=document.getElementById("twCv");if(!cv)return;const cx=cv.getContext("2d");
const I=n=>{const i=new Image();i.src="games/sprites/"+n+".webp";return i};
const S={l:I("floor-l"),m:I("floor-m"),r:I("floor-r"),base:I("base"),crown:I("crown"),bg:I("bg-tower")};
const ok=i=>i.complete&&i.naturalWidth>0;
const nowEl=document.getElementById("twNow"),bestEl=document.getElementById("twBest");
let best=0;try{best=+localStorage.getItem("hsTowerBest")||0}catch(e){}bestEl.textContent=best;
let W=0,H=0,dpr=1,FH=30,STEP=27,GROUND=0,state="idle",floors=[],cur=null,dir=1,speed=0,camY=0,camT=0,falls=[],flash=0,perfect=0,raf=0,last=0,vis=false,score=0,gameN=0,crown=null;
const W0=()=>Math.min(W*.5,230);
const fit=()=>{const r=cv.getBoundingClientRect();if(!r.width)return;dpr=Math.min(2,devicePixelRatio||1);W=r.width;H=r.height;cv.width=Math.round(W*dpr);cv.height=Math.round(H*dpr);cx.setTransform(dpr,0,0,dpr,0,0);
 FH=Math.max(24,Math.round(H/13));STEP=Math.round(FH*.86);GROUND=Math.round(H*.1);if(state!=="playing")reset(false);draw();vis=cv.offsetParent!==null;if(vis)loop()};
function reset(start){floors=[];const w0=W0();floors.push({x:(W-w0)/2,w:w0,i:0});score=0;nowEl.textContent=0;falls=[];camY=camT=0;perfect=0;crown=null;
 if(start){state="playing";spawn();gameN++}else{state="idle";cur=null}}
function spawn(){const top=floors[floors.length-1];const i=floors.length;dir=i%2?1:-1;speed=Math.min(W*0.0009*(1+i*.05),W*0.0026);cur={x:dir>0?-top.w:W,w:top.w,i}}
const yOf=i=>H-GROUND-FH-i*STEP+camY;
function drop(){if(state==="idle"||state==="over"){if(state==="over"&&crown&&crown.t<1)return;reset(true);loop();return}
 const top=floors[floors.length-1];let x=cur.x,w=cur.w;const d=x-top.x;
 if(Math.abs(d)<=Math.max(4,top.w*.035)){perfect=1;flash=1;w=Math.min(top.w+4,W0());x=top.x-(w-top.w)/2}
 else{const l=Math.max(x,top.x),r=Math.min(x+w,top.x+top.w);if(r<=l){falls.push({x,w,y:yOf(cur.i),vy:0,rot:0});cur=null;over();return}
  if(x<l)falls.push({x,w:l-x,y:yOf(cur.i),vy:0,rot:0});if(x+w>r)falls.push({x:r,w:x+w-r,y:yOf(cur.i),vy:0,rot:0});x=l;w=r-l;perfect=0}
 floors.push({x,w,i:cur.i});score=floors.length-1;nowEl.textContent=score;
 const nv=Math.floor((H*.45)/STEP);camT=Math.max(0,(floors.length-nv))*STEP;spawn()}
function over(){state="over";const top=floors[floors.length-1];crown={t:0,x:top.x+top.w/2,i:top.i};camT+=H*.22;
 if(score>best){best=score;bestEl.textContent=best;try{localStorage.setItem("hsTowerBest",best)}catch(e){}}
 try{window.posthog&&posthog.capture("tower_game_over",{floors:score,best,game:gameN})}catch(e){}}
function floor(x,y,w,a){if(w<1)return;cx.globalAlpha=a;
 if(!ok(S.m)){cx.fillStyle="#3b1f8a";cx.fillRect(x,y,w,FH);cx.globalAlpha=1;return}
 const cw=FH*65/150,tw=FH*301/150;cx.save();cx.beginPath();cx.rect(x,y-1,w,FH+2);cx.clip();
 const caps=w>=cw*2.2;const mx=caps?x+cw*.6:x,mw=caps?w-cw*1.2:w;
 for(let tx=mx;tx<mx+mw;tx+=tw-1)cx.drawImage(S.m,tx,y,tw,FH);
 if(caps){cx.drawImage(S.l,x,y,cw,FH);cx.drawImage(S.r,x+w-cw,y,cw,FH)}
 cx.restore();cx.globalAlpha=1}
function draw(){cx.clearRect(0,0,W,H);
 if(ok(S.bg)){const s=Math.max(W/S.bg.naturalWidth,(H*1.25)/S.bg.naturalHeight),bw=S.bg.naturalWidth*s,bh=S.bg.naturalHeight*s;const oy=Math.min(bh-H,(bh-H)*.82+camY*.12);cx.drawImage(S.bg,(W-bw)/2,-oy+0,bw,bh)}else{cx.fillStyle="#0a0628";cx.fillRect(0,0,W,H)}
 const gy=H-GROUND+camY;
 if(gy<H+40){cx.fillStyle="#0b0626";cx.fillRect(0,gy,W,H-gy+40);
  if(ok(S.base)){const f0=floors[0]||{x:W/2-W0()/2,w:W0()};const bw=f0.w*1.5,bh=bw*170/900;cx.drawImage(S.base,f0.x+f0.w/2-bw/2,gy-bh*.62,bw,bh)}
  cx.fillStyle="rgba(60,255,208,.35)";cx.fillRect(0,gy,W,1)}
 floors.forEach(f=>{const y=yOf(f.i);if(y>-FH&&y<H)floor(f.x,y,f.w,1)});
 if(crown){const top=floors[floors.length-1];const ty=yOf(top.i);const cw=Math.max(FH*2.2,Math.min(FH*3.6,top.w*1.1)),ch=cw*520/322;const e=1-Math.pow(1-Math.min(1,crown.t),3);const y=(ty-ch+FH*.18)-(1-e)*H*.6;if(ok(S.crown))cx.drawImage(S.crown,crown.x-cw/2,y,cw,ch)}
 if(cur)floor(cur.x,yOf(cur.i),cur.w,1);
 falls.forEach(f=>{cx.save();cx.translate(f.x+f.w/2,f.y+FH/2);cx.rotate(f.rot);cx.translate(-(f.x+f.w/2),-(f.y+FH/2));floor(f.x,f.y,f.w,Math.max(0,1-f.vy/22));cx.restore()});
 if(flash>0){cx.fillStyle=`rgba(60,255,208,${flash*.16})`;cx.fillRect(0,0,W,H);if(perfect&&floors.length>1){const top=floors[floors.length-1];cx.font=`700 ${Math.round(FH*.55)}px "IBM Plex Mono",monospace`;cx.textAlign="center";cx.fillStyle=`rgba(60,255,208,${flash})`;cx.fillText("PERFECT",W/2,yOf(top.i)-12)}}
 cx.textAlign="center";
 if(state==="idle"){shade();txt("Still here?",H*.2,26,"#f4f4f2");txt("You scrolled all the way down. Respect.",H*.2+28,12,"#c9c2f5");txt("Line up each floor as you build.",H*.2+48,12,"#c9c2f5");if(Math.floor(performance.now()/550)%2===0)txt("TAP TO START",H*.2+80,13,"#ffd67a")}
 if(state==="playing"){cx.font=`700 ${Math.round(H*.11)}px "Bricolage Grotesque",sans-serif`;cx.fillStyle="rgba(244,244,242,.16)";cx.fillText(score,W/2,H*.2)}
 if(state==="over"&&!falls.length&&(!crown||crown.t>=1)){shade();txt(score+(score===1?" floor":" floors"),H*.26,26,"#f4f4f2");txt(score>=best&&score>0?"New best":"Best: "+best,H*.26+30,13,score>=best&&score>0?"#3cffd0":"#c9c2f5");txt("Tap to build again",H*.26+56,13,"#c9c2f5")}}
function shade(){const g=cx.createLinearGradient(0,0,0,H*.5);g.addColorStop(0,"rgba(7,4,26,.75)");g.addColorStop(1,"rgba(7,4,26,0)");cx.fillStyle=g;cx.fillRect(0,0,W,H*.5)}
function txt(t,y,s,c){const f=z=>`${s>16?700:500} ${z}px ${s>16?'"Bricolage Grotesque",sans-serif':'"IBM Plex Mono",monospace'}`;let z=s;cx.font=f(z);while(z>8&&cx.measureText(t).width>W-28){z-=.5;cx.font=f(z)}cx.fillStyle=c;cx.fillText(t,W/2,y)}
function step(dt){if(cur&&state==="playing"){cur.x+=dir*speed*dt;if(cur.x+cur.w>W+cur.w*.15&&dir>0)dir=-1;if(cur.x<-cur.w*.15&&dir<0)dir=1}
 camY+=(camT-camY)*Math.min(1,dt*.008);falls.forEach(f=>{f.vy+=dt*.03;f.y+=f.vy*dt*.06;f.rot+=dt*.002*(f.x>W/2?1:-1)});falls=falls.filter(f=>f.y<H+80);
 if(crown&&crown.t<1&&!falls.length)crown.t=Math.min(1,crown.t+dt/650);
 flash=Math.max(0,flash-dt*.003)}
function loop(){if(raf)return;last=performance.now();const tick=t=>{const dt=Math.min(40,t-last);last=t;step(dt);draw();
 const busy=state==="playing"||state==="idle"||falls.length||flash>0||Math.abs(camT-camY)>.5||(crown&&crown.t<1);raf=(busy&&vis)?requestAnimationFrame(tick):0};raf=requestAnimationFrame(tick)}
const act=e=>{e.preventDefault();drop();cv.focus({preventScroll:true})};
cv.addEventListener("pointerdown",act);cv.addEventListener("keydown",e=>{if(e.code==="Space"||e.key==="Enter")act(e)});
new IntersectionObserver(es=>{vis=es[0].isIntersecting&&cv.offsetParent!==null;if(vis&&(state==="playing"||state==="idle"))loop()},{threshold:.15}).observe(cv);
let rt;addEventListener("resize",()=>{clearTimeout(rt);rt=setTimeout(fit,150)});if(window.ResizeObserver)new ResizeObserver(()=>{clearTimeout(rt);rt=setTimeout(fit,60)}).observe(cv);cv.__show=()=>fit();
Object.values(S).forEach(i=>i.addEventListener("load",()=>{if(state!=="playing")draw()}));
(document.fonts?document.fonts.ready:Promise.resolve()).then(fit);fit();
})();
