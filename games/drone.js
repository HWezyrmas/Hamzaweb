/* Drone delivery run: hold to climb, release to drop. Fly through the signal rings, keep clear of the rooftops */
(()=>{const cv=document.getElementById("drCv");if(!cv)return;const cx=cv.getContext("2d");
const I=n=>{const i=new Image();i.src="games/sprites/"+n+".webp";return i};
const S={drone:I("drone-side"),sky:I("sky"),rb:I("ring-back"),rf:I("ring-front"),burst:I("burst"),b:[1,2,3,4,5,6,7,8].map(k=>I("bld"+k))};
const ok=i=>i&&i.complete&&i.naturalWidth>0;
let best=0;try{best=+localStorage.getItem("hsDroneBest")||0}catch(e){}
let W=0,H=0,dpr=1,state="idle",y=0,vy=0,hold=false,t=0,speed=0,score=0,blds=[],rings=[],sparks=[],raf=0,last=0,vis=false,dist=0,skyX=0,boom=null,gameN=0,lastB=-1;
const GR=()=>Math.round(H*.035);
const DW=()=>Math.min(96,W*.23),DH=()=>DW()*218/560;
const fit=()=>{const r=cv.getBoundingClientRect();if(!r.width)return;dpr=Math.min(2,devicePixelRatio||1);W=r.width;H=r.height;cv.width=Math.round(W*dpr);cv.height=Math.round(H*dpr);cx.setTransform(dpr,0,0,dpr,0,0);if(state!=="playing")reset(false);draw()};
function reset(start){y=H*.4;vy=0;score=0;dist=0;blds=[];rings=[];sparks=[];boom=null;speed=W*.00022;
 let x=W*.95;while(x<W*2.6){addB(x);x+=nextGap()}state=start?"playing":"idle";if(start)gameN++;upd()}
const nextGap=()=>W*(.36+Math.random()*.16);
function addB(x){let k;do{k=Math.floor(Math.random()*8)}while(k===lastB);lastB=k;const im=S.b[k];const iw=ok(im)?im.naturalWidth:230,ih=ok(im)?im.naturalHeight:640;
 const vh=H*(.2+Math.random()*.34);const dh=Math.max(vh*1.15,0),dw=dh*iw/ih;const w=Math.max(W*.13,Math.min(W*.24,dw));const h=w*ih/iw;
 const top=H-GR()-Math.min(h,vh+H*.12);blds.push({x,w,h,top,k,solid:top+h*.09});
 const rr=Math.max(30,DH()*1.45);const lo=H*.08+rr,hi=top-rr-DH()*.6;const ry=hi>lo?lo+Math.random()*(hi-lo):lo;rings.push({x:x+w/2,y:ry,r:rr,got:false})}
const upd=()=>{const n=document.getElementById("twNow"),b=document.getElementById("twBest");if(n)n.textContent=score;if(b)b.textContent=best};
function over(){state="over";boom={x:W*.26,y,t:0};if(score>best){best=score;try{localStorage.setItem("hsDroneBest",best)}catch(e){}}upd();
 try{window.posthog&&posthog.capture("drone_game_over",{deliveries:score,best,game:gameN})}catch(e){}}
function step(dt){t+=dt;skyX+=speed*.12*dt;
 if(state==="playing"){vy+=(hold?-.0016:.0013)*dt;vy=Math.max(-.42,Math.min(.5,vy));y+=vy*dt;speed=W*(.00022+Math.min(.00016,dist/2e6));
  const dx=speed*dt;dist+=dx;blds.forEach(b=>b.x-=dx);rings.forEach(r=>r.x-=dx);
  if(blds.length&&blds[0].x+blds[0].w<-20){blds.shift();rings.shift()}
  const lb=blds[blds.length-1];if(lb.x<W*1.7)addB(lb.x+nextGap());
  const px=W*.26,hw=DW()*.34,hh=DH()*.36;
  if(y-hh<0||y+hh>H-GR()){over();return}
  for(const b of blds){const inset=b.w*.16;if(px+hw>b.x+inset&&px-hw<b.x+b.w-inset&&y+hh>b.solid){over();return}}
  for(const r of rings){if(!r.got&&Math.abs(r.x-px)<12&&Math.abs(r.y-y)<r.r*.8){r.got=true;score++;upd();for(let i=0;i<14;i++)sparks.push({x:r.x,y:r.y+(Math.random()-.5)*r.r,vx:(Math.random()-.3)*.35,vy:(Math.random()-.5)*.3,l:1})}}
 }else if(state==="idle"){y=H*.4+Math.sin(t/500)*8}
 if(boom)boom.t+=dt;
 sparks.forEach(s=>{s.x+=s.vx*dt;s.y+=s.vy*dt;s.l-=dt*.0018});sparks=sparks.filter(s=>s.l>0)}
function ring(r,img,front){if(!ok(img))return;const h=r.r*2.15,w=h*img.naturalWidth/img.naturalHeight;cx.globalAlpha=r.got?.35:1;cx.drawImage(img,front?r.x-w*.08:r.x-w*.92,r.y-h/2,w,h);cx.globalAlpha=1}
function draw(){
 if(ok(S.sky)){const sh=H,sw=sh*S.sky.naturalWidth/S.sky.naturalHeight;let x0=-(skyX%sw);for(let x=x0;x<W;x+=sw-1)cx.drawImage(S.sky,x,0,sw,sh)}else{cx.fillStyle="#120a3a";cx.fillRect(0,0,W,H)}
 blds.forEach(b=>{if(b.x>W+10||b.x+b.w<-10)return;const im=S.b[b.k];if(ok(im))cx.drawImage(im,b.x,b.top,b.w,b.h);else{cx.fillStyle="#2a1a6e";cx.fillRect(b.x,b.top,b.w,H)}});
 cx.fillStyle="#0b0626";cx.fillRect(0,H-GR(),W,GR());cx.fillStyle="rgba(60,255,208,.35)";cx.fillRect(0,H-GR(),W,1);
 rings.forEach(r=>{if(r.x>-60&&r.x<W+60)ring(r,S.rb,false)});
 const px=W*.26,dw=DW(),dh=DH();
 if(!boom||boom.t<120){cx.save();cx.translate(px,y);cx.rotate(Math.max(-.3,Math.min(.3,vy*.8)));if(ok(S.drone))cx.drawImage(S.drone,-dw/2,-dh/2,dw,dh);cx.restore()}
 rings.forEach(r=>{if(r.x>-60&&r.x<W+60)ring(r,S.rf,true)});
 sparks.forEach(s=>{cx.fillStyle=`rgba(60,255,208,${s.l})`;cx.fillRect(s.x,s.y,2.5,2.5)});
 if(boom&&ok(S.burst)){const f=Math.floor(boom.t/85);if(f<6){const z=dw*1.9;cx.drawImage(S.burst,f*160,0,160,160,boom.x-z/2,boom.y-z/2,z,z)}}
 cx.textAlign="center";
 if(state==="playing"){cx.font=`700 ${Math.round(H*.11)}px "Bricolage Grotesque",sans-serif`;cx.fillStyle="rgba(244,244,242,.18)";cx.fillText(score,W/2,H*.2)}
 if(state==="idle"){shade();tx("Still here?",H*.18,26,"#f4f4f2");tx("You scrolled all the way down. Respect.",H*.18+28,12,"#c9c2f5");tx("Hold to climb. Fly through the rings.",H*.18+48,12,"#c9c2f5");if(Math.floor(performance.now()/550)%2===0)tx("HOLD TO FLY",H*.18+80,13,"#ffd67a")}
 if(state==="over"&&boom&&boom.t>560){shade();tx(score+(score===1?" delivery":" deliveries"),H*.24,26,"#f4f4f2");tx(score>=best&&score>0?"New best":"Best: "+best,H*.24+30,13,score>=best&&score>0?"#3cffd0":"#c9c2f5");tx("Tap to fly again",H*.24+56,13,"#c9c2f5")}}
function shade(){const g=cx.createLinearGradient(0,0,0,H*.48);g.addColorStop(0,"rgba(7,4,26,.75)");g.addColorStop(1,"rgba(7,4,26,0)");cx.fillStyle=g;cx.fillRect(0,0,W,H*.48)}
function tx(s,yy,z,c){const f=q=>`${z>16?700:500} ${q}px ${z>16?'"Bricolage Grotesque",sans-serif':'"IBM Plex Mono",monospace'}`;let q=z;cx.font=f(q);while(q>8&&cx.measureText(s).width>W-28){q-=.5;cx.font=f(q)}cx.fillStyle=c;cx.fillText(s,W/2,yy)}
function loop(){if(raf)return;last=performance.now();const tick=n=>{const dt=Math.min(34,n-last);last=n;step(dt);draw();raf=vis?requestAnimationFrame(tick):0};raf=requestAnimationFrame(tick)}
const down=e=>{e.preventDefault();cv.focus({preventScroll:true});if(state!=="playing"){if(state==="over"&&(!boom||boom.t<560))return;reset(true)}hold=true;loop()};
const up=()=>{hold=false};
cv.addEventListener("pointerdown",down);addEventListener("pointerup",up);addEventListener("pointercancel",up);
cv.addEventListener("keydown",e=>{if(e.code==="Space"||e.key==="ArrowUp"){if(!e.repeat)down(e);else e.preventDefault()}});cv.addEventListener("keyup",e=>{if(e.code==="Space"||e.key==="ArrowUp")up()});
new IntersectionObserver(es=>{vis=es[0].isIntersecting&&cv.offsetParent!==null;if(vis)loop()},{threshold:.15}).observe(cv);
cv.__show=()=>{fit();vis=true;loop()};cv.__hide=()=>{vis=false;if(state==="playing")over();upd()};
let rt;addEventListener("resize",()=>{clearTimeout(rt);rt=setTimeout(fit,150)});if(window.ResizeObserver)new ResizeObserver(()=>{clearTimeout(rt);rt=setTimeout(fit,60)}).observe(cv);
(document.fonts?document.fonts.ready:Promise.resolve()).then(fit);fit();
})();
