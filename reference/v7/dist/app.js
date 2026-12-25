'use strict';
const $=s=>document.querySelector(s),stage=$('#stage'),compareBtn=$('#compareBtn'),sensorBtn=$('#gyro'),autoBtn=$('#auto'),flipBtn=$('#flipBtn');
const types=['paper','silver','gold'],names=['普卡','闪卡','金卡'];
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
let selected=2, compare=false, back=false, auto=!reduce,sensor=false,base=null,drag=null;
let x=0,y=.06,tx=0,ty=.06,phase=.42,busy=0,hold=0;
const clamp=(n,l=-1,h=1)=>Math.max(l,Math.min(h,n));
function label(button,txt,icon){
 button.querySelector('span').textContent=txt;
 if(icon)button.querySelector('use').setAttribute('href','#'+icon);
}
let bookmark=0;
function readingProgress(card,restore=false){
 if(!back||!card.h.classList.contains('active'))return;
 const page=card.page,range=Math.max(page.scrollHeight-page.clientHeight,0);
 if(restore)page.scrollTop=range*bookmark;
 if(range>0)bookmark=clamp(page.scrollTop/range,0,1);
 card.bar.style.transform='scaleX('+(range?bookmark:1)+')';
}
window.addEventListener('resize',()=>{if(back)requestAnimationFrame(()=>readingProgress(cards[selected],true))});
const cards=types.map((type,i)=>{
 let h=$('#card').content.firstElementChild.cloneNode(true);
 h.classList.add(type);
 const target=h.querySelector('.target'),pivot=h.querySelector('.pivot');
 h.querySelector('.caption').textContent=names[i];
 const page=h.querySelector('.reading'),bar=h.querySelector('.readbar i'),title=h.querySelector('.booktitle');
 page.addEventListener('scroll',()=>readingProgress(cards[i]),{passive:true});
 title.onclick=()=>{if(back)flip()};
 if(i)h.querySelector('.metal').innerHTML=frameMarkup(i===2);
 const stars=[];
 if(type==='silver'){
  const coords=[[.13,.50],[.17,.26],[.32,.21],[.67,.40],[.80,.21],[.91,.54],[.65,.69],[.2,.63],[.76,.75],[.54,.31],[.61,.53],[.29,.77],[.9,.13],[.11,.38],[.75,.9],[.3,.9],[.68,.09],[.47,.45],[.48,.90],[.87,.64],[.12,.73],[.46,.74],[.78,.32]];
  for(const [u,v] of coords){
   const b=document.createElement('b');
   b.style.cssText='left:'+100*u+'%;top:'+100*v+'%;width:'+(1.7+(stars.length*7%13)*.2)+'%';
   h.querySelector('.stars').append(b);stars.push({u,v,b});
  }
 }
 target.addEventListener('pointerdown',e=>{
   if(back||e.button!==0||drag)return;
   target.setPointerCapture(e.pointerId);drag={id:e.pointerId,sx:e.clientX,sy:e.clientY,x,y,moved:false};
 });
 target.addEventListener('pointermove',e=>{
   if(back)return;
   if(drag&&drag.id===e.pointerId){
    const dx=e.clientX-drag.sx,dy=e.clientY-drag.sy;
    if(!drag.moved&&Math.hypot(dx,dy)<6)return;
    drag.moved=true;
    tx=clamp(drag.x+dx/(target.offsetWidth*.42));ty=clamp(drag.y+dy/(target.offsetHeight*.4));
   }else if(!drag&&!sensor&&e.pointerType==='mouse'){
    let r=target.getBoundingClientRect();
    hold=performance.now()+700;tx=clamp(2*(e.clientX-r.left)/r.width-1);ty=clamp(2*(e.clientY-r.top)/r.height-1);
   }
 });
 target.addEventListener('pointerup',e=>{
   if(back||drag?.id!==e.pointerId)return;
   let moved=drag.moved;drag=null;hold=performance.now()+900;
   if(!moved){if(compare){selected=i;compare=false;update()}else flip()}
 });
 target.addEventListener('lostpointercapture',e=>{if(drag?.id===e.pointerId)drag=null});
 target.addEventListener('keydown',e=>{if(back)return;if(e.key==='Enter'||e.key===' '){e.preventDefault();if(compare){selected=i;compare=false;update()}else flip()}});
 stage.append(h);return {h,target,pivot,stars,page,bar,title};
});
const buttons=[...document.querySelectorAll('#finishes button')];
buttons.forEach((button,i)=>button.onclick=()=>{selected=i;compare=false;back=false;phase=.42;hold=0;update()});
function flip(){if(performance.now()<busy)return;busy=performance.now()+(reduce?100:570);if(back)readingProgress(cards[selected]);back=!back;drag=null;update();if(back)cards[selected].page.focus({preventScroll:true});else cards[selected].target.focus({preventScroll:true})}
flipBtn.onclick=flip;
compareBtn.onclick=()=>{compare=!compare;back=false;update()};
function update(){
 document.body.classList.toggle('reading-mode',back);document.body.classList.toggle('multi',compare);stage.classList.toggle('reversed',back);
 compareBtn.setAttribute('aria-pressed',String(compare));
 label(compareBtn,compare?'单卡赏鉴':'三卡对照',compare?'one':'compare');
 cards.forEach(({h,target,page,title},i)=>{
   h.classList.toggle('active',i===selected);
   buttons[i].setAttribute('aria-pressed',String(!compare&&i===selected));
   target.setAttribute('role',back?'group':'button');
   target.tabIndex=back?-1:0;
   page.tabIndex=title.tabIndex=back&&i===selected?0:-1;
   target.setAttribute('aria-label',title.querySelector('span').textContent+names[i]+(compare?'，展开查看':back?'，人物档案':'，读小传'));
   h.querySelector('.back').setAttribute('aria-hidden',String(!back));
   h.querySelector('.front').setAttribute('aria-hidden',String(back));
 });
 if(back)readingProgress(cards[selected],true);
 document.dispatchEvent(new Event('cardchange'));
 autoBtn.hidden=!compare&&selected===0;
 sensorBtn.hidden=autoBtn.hidden||!canTilt;
 flipBtn.hidden=compare;label(flipBtn,back?'看正面':'读小传');
 label(autoBtn,auto?'暂停流光':'自动流光',auto?'pause':'play');
 autoBtn.setAttribute('aria-pressed',String(auto));
 sensorBtn.setAttribute('aria-pressed',String(sensor));label(sensorBtn,sensor?'关闭感应':'重力感应');
}
let timeout;
function toast(msg){let n=$('#notice');n.textContent=msg;n.hidden=false;clearTimeout(timeout);timeout=setTimeout(()=>n.hidden=true,3000)}
function disableSensor(){sensor=false;base=null;window.removeEventListener('deviceorientation',orientationChange)}
autoBtn.onclick=()=>{if(sensor)disableSensor();auto=!auto;if(!auto){tx=x;ty=y}hold=0;update()};
function orientationChange(e){
 if(e.beta==null||e.gamma==null||!sensor)return;
 if(!base)base=[e.gamma,e.beta];
 if(drag||back||(!compare&&selected===0)||performance.now()<hold)return;
 let a=(screen.orientation?.angle??window.orientation??0)*Math.PI/180;
 let dx=e.gamma-base[0],dy=e.beta-base[1];
 tx=clamp((dx*Math.cos(a)+dy*Math.sin(a))/22);ty=clamp((dy*Math.cos(a)-dx*Math.sin(a))/24)
}
const canTilt='DeviceOrientationEvent' in window&&navigator.maxTouchPoints>0&&isSecureContext;
sensorBtn.onclick=async()=>{
 if(sensor){disableSensor();update();return}
 try{
  if(typeof DeviceOrientationEvent.requestPermission==='function'&&(await DeviceOrientationEvent.requestPermission())!=='granted')throw Error();
  sensor=true;auto=false;hold=0;update();window.addEventListener('deviceorientation',orientationChange);
  setTimeout(()=>{if(sensor&&!base){disableSensor();update();toast('未收到倾斜数据，可以拖动卡片赏光')}},2200)
 }catch{toast('暂时无法开启感应，可以拖动卡片赏光')}
};
document.addEventListener('keydown',e=>{
 if($('#viewer').hidden)return;
 if(e.key==='Escape'){if(back)flip();else if(compare){compare=false;update()}}
 if(!back&&(e.key==='ArrowRight'||e.key==='ArrowLeft')){e.preventDefault();const live=buttons.filter(b=>!b.hidden);live[(live.indexOf(buttons[selected])+(e.key==='ArrowLeft'?live.length-1:1))%live.length]?.click()}
});
// Reuse the printed brush lettering as an alpha stencil, retaining one shared art file.
function materialMasks(img){
 const c=document.createElement('canvas');
 c.width=Math.round(img.naturalWidth*.64); c.height=Math.round(img.naturalHeight*.1026);
 const ctx=c.getContext('2d');
 ctx.drawImage(img,img.naturalWidth*.18,img.naturalHeight*.8428,img.naturalWidth*.64,img.naturalHeight*.1026,0,0,c.width,c.height);
 const raster=ctx.getImageData(0,0,c.width,c.height),p=raster.data;
 for(let i=0;i<p.length;i+=4){
   const brightness=.299*p[i]+.587*p[i+1]+.114*p[i+2];
   p[i+3]=clamp((175-brightness)*2,0,255);
 }
 ctx.putImageData(raster,0,0);
 stage.style.setProperty('--calligraphy','url("'+c.toDataURL()+'")');
 stage.classList.add('ready')
}
const art=stage.querySelector('img');
function initMasks(){
 try{materialMasks(art)}catch(e){console.error(e);toast('请刷新页面以加载卡面工艺')}
}
art.addEventListener('load',initMasks);
let last=0,prev='';
function draw(t){
 requestAnimationFrame(draw);
 if(document.hidden||$('#viewer').hidden||t-last<(drag?14:31))return;
 let elapsed=clamp(t-last,0,65);last=t;
 if(back&&prev==="reading")return;
 if(auto&&!drag&&t>hold&&!back&& (compare||selected!==0)){
  phase+=elapsed*.00092;
  tx=.67*Math.sin(phase);ty=.45*Math.cos(phase*.82);
 }
 let inertia=1-Math.exp(-elapsed/(drag?41:95));x+=(tx-x)*inertia;y+=(ty-y)*inertia;
 let key=[x.toFixed(3),y.toFixed(3),compare,selected,back,!!drag].join();
 if(key===prev)return;prev=back?'reading':key;
 let sweep=clamp(.5+.55*x+.18*y,.015,.985);
 let rx=back?0:-y*(compare?7:10),ry=back?0:x*(compare?9:13);
 for(const [i,{pivot,stars}] of cards.entries()){
  if(!compare&&i!==selected)continue;
  pivot.style.transform=back||(!compare&&i===0&&!drag)?'none':'rotateX('+rx.toFixed(2)+'deg) rotateY('+ry.toFixed(2)+'deg)';
  pivot.style.setProperty('--shine',(100*sweep).toFixed(2)+'%');
  pivot.style.setProperty('--alt',(50+36*y).toFixed(2)+'%');
  for(const {u,v,b} of stars){
   let d=Math.abs((u+.68*(v-.5))-(1.84*sweep-.42));
   let s=clamp(1-d*4.4,0,1)**2;
   b.style.setProperty('--s',s.toFixed(2))
  }
 }
}
update();requestAnimationFrame(draw);
