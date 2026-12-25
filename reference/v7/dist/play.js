(()=>{
const screenEl=$('#screen'),modal=$('#modal'),nav=$('nav'),game=$('#game'),viewer=$('#viewer');
const paths={
 pack:'M5 3h14v18H5z M5 6h14M5 18h14M12 8l3 4-3 4-3-4Z',
 album:'M2 5q5-2 10 1 5-3 10-1v15q-5-2-10 1-5-3-10-1zM12 6v15M5 8l4 1M5 12l4 1',
 links:'M12 3a3 3 0 1 0 .1 0M5 15a3 3 0 1 0 .1 0M19 15a3 3 0 1 0 .1 0M8 18h8M6 12l2-4m10 4-2-4',
 landscape:'M4 5h16v14H4zM2 2v20m20-20v20M4 16l6-7 4 5 2-2 4 5M16 8h.2',
 right:'M9 5l7 7-7 7',left:'M15 5l-7 7 7 7',close:'M5 5l14 14M19 5 5 19',
 menu:'M12 2 15 4l3-.1 1 3L22 10v4l-3 3-1 3-3-.1-3 2-3-2-3 .1-1-3L2 14v-4l3-3 1-3 3 .1Z M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0'
};
const svg=key=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[key]+'"/></svg>';
const fan='<svg aria-hidden="true"><use href="#fan"/></svg>';
const coin='<svg class="coin" viewBox="0 0 36 24" aria-hidden="true"><path d="M2 5Q6 20 12 21H24Q31 18 34 5Q18 15 2 5" fill="#bac7cc" stroke="#fcf9e5"/><path d="M9 10Q10 -2 18 2Q25 3 27 10Q19 14 9 10Z" fill="#fffbed" stroke="#d6dcd8"/><path d="M2 5Q18 19 34 5" stroke="white" stroke-width="2"/></svg>';
const button=(a,label,cls='',attr='')=>'<button data-act="'+a+'" class="'+cls+'" '+attr+'>'+label+'</button>';
const fmt=n=>Math.floor(n).toLocaleString('en-US');
const url=id=>heroes[id][0]+(id?'.webp':'.png');
const cover=i=>'<span class="wrapper w'+i+'"><img alt="'+packs[i][1]+'" src="'+packs[i][0]+'.webp" draggable="false"><i></i><b></b></span>';
const title=t=>'<h2 class="orn">'+t+'</h2>';
const backArt='<span class="pattern">'+fan+'</span>';
const coords=['开包','卡册','关系','画卷'];
$('#menu').innerHTML=svg('menu');$('#coin').innerHTML=coin;
nav.innerHTML=['pack','album','links','landscape'].map((v,i)=>button('nav:'+i,svg(v)+coords[i])).join('');
let s=fresh(),tabIndex=0,quantity=1,locked=false,unavailable=false,previousFocus,starter,heroNow;
try{let raw=localStorage.getItem(storeKey);if(raw)s=JSON.parse(raw)}catch{unavailable=true}
function save(write=true){
 $('#balance').textContent=fmt(s.cash);
 if(!write)return;
 try{localStorage.setItem(storeKey,JSON.stringify(s))}catch{if(!unavailable)toast('浏览器未能保存本次进度');unavailable=true}
}
function sync(){
 if(unavailable)return;
 try{const current=localStorage.getItem(storeKey); if(!current)return;
  const remote=JSON.parse(current);
  const diff=JSON.stringify(remote.display)!==JSON.stringify(s.display)||remote.chosen!==s.chosen||JSON.stringify(remote.pending)!==JSON.stringify(s.pending)||JSON.stringify(remote.book)!==JSON.stringify(s.book);
  s=remote;save(false);
  if(diff){modal.close();if(!viewer.hidden)leave();render(false);return true}
 }catch{}
}
function money(){if(sync())return;collect(s);save()}
money();if(unavailable)toast('浏览器未开放本地存储，进度仅在当前页面有效');
setInterval(()=>{if(!document.hidden)money()},30000);
window.addEventListener('storage',e=>{if(e.key===storeKey)sync()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)money()});
function popup(t,body){
 modal.innerHTML=button('close',svg('close'),'close','aria-label="关闭"')+title(t)+body;
 if(!modal.open)modal.showModal()
}
modal.onclick=e=>{if(e.target===modal){let r=modal.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)modal.close()}};
function home(){
 const k=s.chosen,pack=packs[k],full=k===2&&met(s)===heroes.length;
 const wing=(step,style)=>button('pick:'+step,cover((k+step+4)%4),'packet '+style);
 return '<div class="showcase"><div class="carousel">'+wing(-1,'west')+wing(1,'east')+button('buy',cover(k),'packet mainpack')+
 button('pick:-1',svg('left'),'arrow prev','aria-label="上一包"')+button('pick:1',svg('right'),'arrow next','aria-label="下一包"')+
 '</div><div class="pips">'+packs.map((p,i)=>button('jump:'+i,'<i></i>',k===i?'on':'','aria-label="'+p[1]+'"')).join('')+'</div>'+
 title(pack[1])+'<div class="desc">'+pack[3]+' 张　·　'+pack[4]+'</div>'+
 button('buy',full?'人物已集齐':'开一包 <em></em>'+coin+pack[2]+' 两','primary',full?'disabled':'')+'</div>'
}
function buy(){
 const k=s.chosen,p=packs[k],cost=p[2]*quantity;
 if(k===2&&met(s)===heroes.length)return toast('这卷人物已集齐');
 popup(p[1],(k===2?'':'<div class="amount">'+[1,3,5].map(v=>button('qty:'+v,v+' 包',quantity===v?'chosen':'')).join('')+'</div>')+
 '<p class="count">'+p[3]*quantity+' 张'+(cost>s.cash?'　·　还差 '+Math.ceil(cost-s.cash)+' 两':'')+'</p>'+
 (cost>s.cash?button('bank','看看钱袋','secondary'):button('pay','买下'+(quantity===1?'这包':'这 '+quantity+' 包')+' <em></em>'+coin+fmt(cost)+' 两','primary')))
}
function mini({id,t}){
 return '<span class="mini '+types[t]+'"><span class="front face"><img alt="'+heroes[id][1]+'" src="'+url(id)+'" draggable="false">'+(t?'<span class="film"></span><span class="gleam"></span><span class="metal">'+frameMarkup(t===2)+'</span>':'')+'</span></span>'
}
const sayings=[
 ['茶我请，你可要讲个故事。','拿着，路上买包桂花糖。','又见面啦！请你喝新茶。'],
 ['这趟船钱，退你了。','风顺，省下的船钱归你。','上岸替我买一壶酒吧。'],
 ['山路还长，买双好鞋。','来得巧，带点茶钱下山。','留着，给山下的孩子买糖。'],
 ['老熟人了，过桥免钱。','拿着。别说是我给的。','今儿过桥，我倒贴。'],
 ['老主顾，给你抹个零。','算盘一响，分你一份。','这一趟的红利，有你一份。'],
 ['雨要来了，先去买把伞。','天凉，喝碗热汤再走。','拿去，添一盏夜路的灯。']
];
function status(n){return n.first?'初遇':n.dup?'重逢 +'+n.refund+' 两':'新藏'}
function reveal(){
 const p=s.pending,[,name]=packs[p.k],len=p.items.length,n=p.items[p.pos-1],last=p.pos===len;
 if(p.finished)return results(p);
 let body,controls;
 if(!p.ripped){
  body=button('tear',cover(p.k)+'<span class="ripline"></span><span class="seam"></span>','sealed','aria-label="撕开封口"');
  controls=button('tear','撕开封口','primary')
 }else{
  const deck=(len-p.pos>1?'<span class="shadowcard far">'+backArt+'</span>':'')+(len>p.pos?'<span class="shadowcard near">'+backArt+'</span>':'');
  body=button('next',deck+'<span class="turning"><span class="under">'+backArt+'</span>'+(n?mini(n):'')+'</span>','single '+(n?'up':'down'),'aria-label="'+(n?heroes[n.id][1]+'，'+tones[n.t]+'，'+(last?'摊开看看':'下一张'):'翻牌')+'"');
  let message=!n?'':n.dup?'<span class="quote">“'+sayings[n.id][n.line??0]+'”</span><span class="reward">'+coin+'+'+n.refund+' 两</span>':'<span class="novelty">'+(n.first?'初遇':'新入册')+'</span>';
  controls='<div class="greeting" aria-live="polite">'+(n?'<small>'+tones[n.t]+'<i></i>'+(n.dup?'重逢':'')+'</small>'+message:'')+'</div>'+
  button('next',last?'摊开看看':p.showing?'下一张':'翻开','primary')+
  (!last?button('skip','一起翻开','subaction'):'<div class="subaction"></div>')
 }
 return '<div class="showcase unpack">'+title(name+(p.ripped?'　'+Math.max(1,p.pos)+' / '+len:p.count>1?' × '+p.count:''))+'<div class="carousel">'+body+'</div><div class="steps">'+controls+'</div></div>'
}
let resultPage=0;
function spread(p){
 const size=packs[p.k][3],offset=resultPage*size;
 const slice=p.items.slice(offset,offset+size);
 return '<div class="grid loot '+(size===5?'five':'three')+'">'+slice.map((n,i)=>
  button('read:'+n.id+':'+n.t,mini(n)+'<span class="detail"><span>'+tones[n.t]+'</span><span>'+(n.dup?'+'+n.refund+' 两':status(n))+'</span></span>','','style="--i:'+i+'"')
 ).join('')+'</div>'
}
function pager(p){
 if(p.count<=1)return '';
 return '<div class="spread-pager">'+button('page:-1',svg('left'),'','aria-label="上一包" '+(resultPage===0?'disabled':''))+
 '<span role="status">第 '+(resultPage+1)+' / '+p.count+' 包</span>'+
 button('page:1',svg('right'),'','aria-label="下一包" '+(resultPage===p.count-1?'disabled':''))+'</div>'
}
function changePage(step){
 const p=s.pending,region=$('.spread-area');
 if(!region||!p?.finished||p.count<2)return;
 const index=resultPage+step;
 if(index<0||index>=p.count)return;
 resultPage=index;
 const focusPager=document.activeElement.closest('.spread-pager');
 region.innerHTML=spread(p);
 $('.spread-pager').outerHTML=pager(p);
 if(focusPager)($('.spread-pager [data-act="page:'+step+'"]:enabled')||$('.spread-pager button:enabled'))?.focus({preventScroll:true});
 region.firstElementChild.classList.add('paging');
 motion(region,[{opacity:.2,transform:'translateX('+step*8+'%)'},{opacity:1,transform:'none'}],260)
}
function results(p){
 resultPage=0;
 const add=p.items.filter(n=>n.first).length,other=p.items.filter(n=>!n.dup&&!n.first).length,cash=p.items.reduce((v,n)=>v+(n.refund||0),0);
 const tags=[add?'初遇 '+add+' 人':'',other?'新藏 '+other+' 张':'',cash?'重逢 +'+cash+' 两':''].filter(Boolean);
 const extra=(linkCount(s)>p.before?button('done:2','新结缘 '+(linkCount(s)-p.before)+' 段 '+svg('right')):'')+(sceneCount(s)>p.scenes?button('done:3','新画卷 '+(sceneCount(s)-p.scenes)+' 幅 '+svg('right')):'');
 return '<section class="summary">'+title(add?(cash?'新朋旧友':'初相逢'):other?'旧友新颜':'故人来')+
 '<p>'+tags.join(' · ')+'</p><div class="spread-area">'+spread(p)+'</div>'+pager(p)+
 (extra?'<div class="unlocks">'+extra+'</div>':'')+'<div class="endactions">'+button('done:0','再挑一包','secondary')+button('done:1','翻翻卡册','primary')+'</div></section>'
}
function preferred(id){
 const list=s.book.filter(n=>n.id===id);
 return list.find(n=>n.t===s.display?.[id])||list[0]
}
function album(){
 return '<div class="scroll album">'+title('春茶渡')+'<p>人物 '+met(s)+' / 6　·　卡片 '+s.book.length+' / 18</p><div class="grid">'+heroes.map((h,id)=>{
 const list=s.book.filter(n=>n.id===id),show=preferred(id);
 return show?button('read:'+id,mini(show)+'<span class="editions">'+list.map(n=>n.t).sort().map(t=>'<span class="'+(show.t===t?'featured':'')+'">'+tones[t]+'</span>').join('')+'</span>','','data-person="'+id+'"'):'<div>'+backArt+'<span>待相逢</span></div>'
 }).join('')+'</div>'+(met(s)?'':button('nav:0','开一包','secondary'))+'</div>'
}
function displayControl(){
 const pin=$('#pin');
 pin.hidden=viewer.hidden||!compareBtn.hidden||back||s.book.filter(n=>n.id===heroNow).length<2;
 if(pin.hidden)return;
 const on=preferred(heroNow)?.t===selected;
 pin.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4Z" fill="'+(on?'currentColor':'none')+'"/></svg>'+(on?'卡册展示中':'设为卡册展示');
 pin.setAttribute('aria-pressed',String(on));pin.disabled=on
}
function pinEdition(){
 if(!s.book.some(n=>n.id===heroNow&&n.t===selected)||!compareBtn.hidden||viewer.hidden)return;
 (s.display??={})[heroNow]=selected;save();displayControl();
 const btn=screenEl.querySelector('[data-person="'+heroNow+'"]');
 if(btn){
  btn.querySelector('.mini').outerHTML=mini(preferred(heroNow));
  btn.querySelectorAll('.editions span').forEach(e=>e.classList.toggle('featured',e.textContent===tones[selected]));
 }
}
document.addEventListener('cardchange',displayControl);
// The portraits follow the six links around the water, so the paths never intersect.
const circle=[0,1,2,3,5,4],orderOfTales=[0,2,3,4,5,1];
const portraits=[[54,15],[43,14],[54,15],[50,14],[43,14],[63,15]];
const encounters=[
 ['十二桥下','十二座桥，你怎么偏在最后一座等我？','前十一座，我都在你船后头。'],
 ['头一趟镖','那年我才十七，你就敢把一箱春茶交给我？','我看你一路护着那碗茶，连一滴都没洒。'],
 ['一枝松','当年教你的那柄剑，还在么？','早生了根。师父，明春来船头看松吧。'],
 ['三年晨钟','师兄，当年晨钟一响，你总比我先到。','你替我敲了三年的钟，我总得替你把早饭留着。'],
 ['雪谷夜话','那年雪那么大，你怎么听见我的？','你敲了三下石头。山里的石头，哪会自己敲三下？'],
 ['驿亭春茶','今年山路好走，茶就不必送了。','路好走，我亲自来。多备只杯子。']
];
let bond=-1;
const connected=i=>!!tales[i]&&tales[i].slice(0,2).every(id=>seen(s,id));
function chooseBond(){
 const found=orderOfTales.filter(connected);
 if(!found.includes(bond))bond=found[0]??-1;
 return found
}
function face(id){
 const [x,y]=portraits[id];
 return '<span class="portrait" style="--x:'+x+'%;--y:'+y+'%"><img src="'+url(id)+'" alt=""></span>'
}
function links(){
 const found=chooseBond();
 if(!met(s))return '<div class="emptylinks">'+fan+title('江湖初见')+'<p>等你遇见第一位朋友。</p>'+button('nav:0','去江湖走走','secondary')+'</div>';
 const pos=(i,r=142)=>{const theta=(i-1.5)*Math.PI/3;return [180+Math.cos(theta)*r,187+Math.sin(theta)*r]};
 const point=([x,y])=>'style="left:'+x/3.6+'%;top:'+y/3.74+'%"';
 let wires='',nodes='';
 circle.forEach((id,i)=>{
  const t=orderOfTales[i],here=pos(i),there=pos(i+1),active=connected(t),pair=tales[t],known=seen(s,id);
  wires+='<path data-wire="'+t+'" class="'+(active?'woven':'')+'" d="M'+here+' A142 142 0 0 1 '+there+'"/>';
  if(active)nodes+=button('bond:'+t,'<i></i>','knot',point(pos(i+.5))+' aria-label="'+heroes[pair[0]][1]+'与'+heroes[pair[1]][1]+'的故事" data-thread="'+t+'"');
  nodes+=known?button('person:'+id,face(id)+'<span>'+heroes[id][1]+'</span>','node',point(here)+' data-node="'+id+'"'):'<span class="node unknown" '+point(here)+'><span class="portrait">'+fan+'</span></span>'
 });
 return '<section class="social"><div class="orbit-slot"><div class="orbit"><svg class="threads" viewBox="0 0 360 374"><circle cx="180" cy="187" r="132"/><circle cx="180" cy="187" r="152"/>'+wires+'</svg>'+nodes+'<div class="heart"></div></div></div><div class="story" aria-live="polite"></div></section>'
}
function story(){
 const root=$('.social');if(!root)return;
 const found=chooseBond(),pair=tales[bond];
 root.querySelectorAll('[data-node]').forEach(el=>el.classList.toggle('paired',!!pair&&pair.slice(0,2).includes(+el.dataset.node)));
 root.querySelectorAll('[data-wire]').forEach(el=>el.classList.toggle('lit',+el.dataset.wire===bond));
 root.querySelectorAll('[data-thread]').forEach(el=>el.setAttribute('aria-pressed',String(+el.dataset.thread===bond)));
 if(!pair){
  $('.heart').innerHTML=fan+'<strong>待相逢</strong>';
  $('.story').innerHTML='<p>相识的两人都入册，就能听他们叙旧。</p>'+button('nav:0','再去逛逛','secondary');
  return
 }
 const [a,b,t]=pair,[heading,q,r]=encounters[bond];
 const speech=(id,line)=>'<div class="speech">'+button('read:'+id,heroes[id][1]+svg('right'))+'<p>'+line+'</p></div>';
 const arrow=step=>found.length>1?button('move:'+step,svg(step===1?'right':'left'),'switch','aria-label="'+(step===1?'下一段':'上一段')+'"'):'';
 $('.heart').innerHTML=fan+'<strong>'+t+'</strong><small>'+found.length+' / '+tales.length+' 段缘分</small>';
 $('.story').innerHTML='<div class="words"><div class="storyheading">'+arrow(-1)+title(heading)+arrow(1)+'</div>'+speech(a,q)+speech(b,r)+'</div>'
}
function moveBond(step,id){
 let list=chooseBond();
 if(id!==undefined)list=list.filter(i=>tales[i].slice(0,2).includes(id));
 if(!list.length){if(id!==undefined)return read(id);return}
 const idx=list.indexOf(bond);
 bond=idx<0?list[0]:list[(idx+step+list.length)%list.length];story()
}
// Animate only locally performed moves. Restoring a save always shows its resting state.
const ease='cubic-bezier(.2,.72,.22,1)';
const motion=(el,frames,duration,delay=0,curve=ease)=>{
 if(!el||reduce||!el.animate)return;
 const run=el.animate(frames,{duration,delay,easing:curve,fill:'backwards'});
 return run
};
function snapshot(selector){
 const el=$(selector);if(!el||reduce)return;
 const r=el.getBoundingClientRect();
 const angle=Number(el.parentElement.dataset.lean)||0;
 if(angle){
  const width=el.offsetWidth,height=el.offsetHeight;
  return {el,r:{width,height,left:r.left+(r.width-width)/2,top:r.top+(r.height-height)/2},angle}
 }
 return {el,r}
}
function floatOld({el,r},frames,duration,delay=0){
 const layer=document.createElement('div');
 layer.className='moving';
 layer.style.cssText='left:'+r.left+'px;top:'+r.top+'px;width:'+r.width+'px;height:'+r.height+'px';
 layer.append(el);document.body.append(layer);
 const run=motion(layer,frames,duration,delay,'cubic-bezier(.42,0,.45,1)');
 if(!run)layer.remove();else run.onfinish=run.oncancel=()=>layer.remove();
}
function burst(parent,amount=10){
 if(!parent||reduce)return;
 for(let i=0;i<amount;i++){
  const dot=document.createElement('i'),angle=i*2*Math.PI/amount;
  dot.className='fleck';parent.append(dot);
  const x=Math.cos(angle),y=Math.sin(angle);
  dot.style.cssText='left:'+(50+x*46)+'%;top:'+(50+y*47)+'%';
  const run=motion(dot,[{opacity:0,transform:'scale(.3)'},{opacity:1,offset:.22},{opacity:0,transform:'translate('+x*39+'px,'+y*52+'px) scale(.6) rotate(95deg)'}],650,i%4*45);
  if(run)run.onfinish=()=>dot.remove();else dot.remove()
 }
}
function reward(amount,delay){
 if(!amount||reduce)return;
 const source=$('.reward')||$('.summary>p'),end=$('.money');
 if(!source||!end)return;
 // The save is already settled. Match the visible increment to the flying silver.
 const balance=$('#balance');
 balance.textContent=fmt(s.cash-amount);
 setTimeout(()=>{if(source.isConnected)balance.textContent=fmt(s.cash)},delay+605);
 const r=source.getBoundingClientRect(),dest=end.getBoundingClientRect();
 const x=r.left+r.width*.5,y=r.top+r.height*.5,dx=dest.left+23-x,dy=dest.top+dest.height/2-y;
 for(let i=0;i<3;i++){
  const item=document.createElement('div');
  item.className='flying';item.style.left=x-13+'px';item.style.top=y-10+'px';item.innerHTML=coin;
  document.body.append(item);
  const run=motion(item,[{transform:'scale(.5)',opacity:0},{offset:.25,transform:'translate('+(dx*.3+35+i*12)+'px,'+(dy*.13)+'px) scale(1.05) rotate(18deg)',opacity:1},{offset:.88,opacity:1},{transform:'translate('+dx+'px,'+dy+'px) scale(.52) rotate(-24deg)',opacity:0}],670,delay+i*85,'cubic-bezier(.35,0,.4,1)');
  if(run)run.onfinish=()=>item.remove();else item.remove()
 }
 motion(end,[{transform:'scale(1)'},{transform:'scale(1.1)',boxShadow:'0 0 24px #eacf7f88'},{transform:'scale(1)'}],420,delay+625);
}
function playMove(action,old,dir=1,refund=0){
 if(reduce||!Element.prototype.animate)return;
 if(action==='pay'){
  let n=$('.sealed'),to=n.getBoundingClientRect();
  if(old){const r=old.r;motion(n,[{transform:'translateY('+(r.top+r.height/2-to.top-to.height/2)+'px) scale('+r.width/to.width+')'},{transform:'none'}],480)}
  motion($('.ripline'),[{opacity:0},{opacity:1}],400,300);return
 }
 const opening=action==='tear',skip=action==='skip',end=s.pending.finished;
 if(opening&&old){
  const seam=old.el.querySelector('.seam'),line=old.el.querySelector('.ripline');
  if(line)line.remove();
  if(seam){
   const r=old.r;
   floatOld({el:seam,r:{...r,left:r.left,top:r.top,width:r.width,height:r.height*.043}},[
    {opacity:1},{transform:'translate('+dir*17+'%,-125%) rotate('+dir*8+'deg)',opacity:1,offset:.52},
    {transform:'translate('+dir*64+'%,-540%) rotate('+dir*34+'deg)',opacity:0}],510)
  }
  floatOld(old,[{transform:'none'},{transform:'translateY(5%) rotate('+dir*2+'deg)',offset:.3},{transform:'translateY(100%) rotate('+dir*8+'deg)',opacity:0}],690,90)
 }else if(old){
  const target=skip?0:-dir*95;
  floatOld(old,[{transform:'rotate('+(old.angle||0)+'deg)'},{transform:'translate('+target*.4+'%,-7%) rotate('+-dir*9+'deg)',opacity:.89,offset:.55},{transform:'translate('+target+'%,-22%) rotate('+-dir*17+'deg) scale(.78)',opacity:0}],380)
 }
 if(end){reward(refund,260);return}
 const card=$('.single'),turning=$('.turning'),n=s.pending.items[s.pending.pos-1];
 const hold=opening?650:old?185:0;
 if(opening){
   const k=old?old.r.width/card.offsetWidth*.94:.79;
   motion(card,[{transform:'translateY(7%) scale('+k+')',opacity:0},{transform:'translateY(3%) scale('+k+')',offset:.21,opacity:1},{transform:'translateY(-5%) scale(.98)',offset:.7},{transform:'none'}],730)
 }else if(old){
   motion(card,[{transform:'translate(3%,1%) scale(.97) rotate(3deg)'},{transform:'none'}],420)
 }
 motion(turning,[{transform:'rotateY(180deg)'},{transform:'rotateY(92deg) scale(1.05)',offset:.43},{transform:'rotateY(-6deg) scale(1.01)',offset:.82},{transform:'rotateY(0deg)'}],620,hold,'cubic-bezier(.25,.62,.3,1)');
 motion($('.greeting'),[{opacity:0,transform:'translateY(9px)'},{opacity:1,transform:'none'}],340,hold+365);
 if(!n.dup&&n.t)setTimeout(()=>{if(card.isConnected)burst(card,15)},hold+370);
 if(n.dup)reward(n.refund,hold+565);
 locked=true;
 setTimeout(()=>{locked=false},hold+440)
}
function turnPack(v){
 const prevPack=$('.mainpack'),nextPack=$(v>0?'.east':'.west');
 if(!prevPack||!nextPack)return;
 const x=nextPack.getBoundingClientRect().left+nextPack.offsetWidth*.41-window.innerWidth/2;
 const tilt='translateX('+x+'px) rotate('+v*10+'deg) scale(.81)';
 s.chosen=(s.chosen+v+4)%4;render();
 motion($('.mainpack'),[{transform:tilt,filter:'brightness(.68)'},{transform:'none',filter:'brightness(1)'}],490);
 const trail=$(v>0?'.west':'.east');
 motion(trail,[{transform:'none',filter:'brightness(.94)'},{transform:getComputedStyle(trail).transform,filter:getComputedStyle(trail).filter}],480);
 motion($(v>0?'.east':'.west'),[{opacity:0},{opacity:1}],480);
 motion($('.showcase .orn'),[{opacity:0,transform:'translateX('+v*20+'px)'},{opacity:1,transform:'none'}],380)
}
let sceneIndex=null;
function landscape(){
 if(sceneIndex===null)sceneIndex=Math.max(0,scenes.findIndex(v=>complete(s,v)));
 const i=sceneIndex,v=scenes[i],[ids,t,content,asset]=v,done=complete(s,v);
 const art=done?button('zoom:'+i,'<img alt="'+t+'" src="'+asset+'.webp">','painting','aria-label="放大'+t+'"'):'<div class="unseen">'+fan+'</div>';
 return '<section class="scroll landscapes">'+title('江湖画卷')+'<p>已展卷 '+sceneCount(s)+' / '+scenes.length+'</p>'+
 '<div class="row"><div class="paper">'+art+'</div><h3>'+(done?t:'待展卷')+'</h3><p>'+(done?content:'卷中人 '+ids.filter(id=>seen(s,id)).length+' / '+ids.length)+'</p></div>'+
 '<div class="spread-pager">'+button('scene:-1',svg('left'),'','aria-label="上一幅"')+'<span role="status">第 '+(i+1)+' / '+scenes.length+' 幅</span>'+button('scene:1',svg('right'),'','aria-label="下一幅"')+'</div></section>'
}
function render(write=true){
 const pending=!!s.pending&&tabIndex===0;
 game.classList.toggle('recap',pending&&s.pending.finished);
 nav.hidden=pending&&!s.pending.finished;
 $('#menu').innerHTML=nav.hidden?'暂离':svg('menu');
 $('#menu').setAttribute('aria-label',nav.hidden?'暂离':'设置与说明');
 nav.querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-current',String(i===tabIndex)));
 screenEl.scrollTop=0;screenEl.innerHTML=pending?reveal():[home,album,links,landscape][tabIndex]();
 if(tabIndex===2)story();
 if(s.pending&&tabIndex!==0)nav.children[0].lastChild.textContent='继续';
 else nav.children[0].lastChild.textContent=coords[0];
 save(write)
}
function read(id,t,demo=false){
 const h=heroes[id],owned=s.book.filter(n=>n.id===id);
 if(!demo&&!owned.length)return;
 previousFocus=document.activeElement;heroNow=id;
 back=false;compare=demo;selected=t??preferred(id)?.t??2;drag=null;bookmark=0;busy=0;prev='';
 buttons.forEach((b,i)=>b.hidden=!demo&&!owned.some(n=>n.t===i));
 compareBtn.hidden=!demo;
 $('#turns').hidden=demo;
 $('#turns').innerHTML=button('turn:-1',svg('left'),'','aria-label="上一位"')+h[1]+button('turn:1',svg('right'),'','aria-label="下一位"');
 $('#turns').querySelectorAll('button').forEach(b=>b.hidden=met(s)<2);
 $('#viewer h1').hidden=!demo;
 stage.setAttribute('aria-label',h[1]+'收藏卡');
 stage.classList.remove('ready');
 cards.forEach(({h:holder,page,title})=>{
  let pic=holder.querySelector('img');
  pic.src=url(id);pic.alt=h[2]+h[1];
  title.querySelector('span').textContent=h[1];title.querySelector('small').textContent=h[2];
  title.setAttribute('aria-label',h[1]+'，返回卡面');
  page.setAttribute('aria-label',h[1]+'的人物小传、江湖逸闻与人物评说');
  page.innerHTML=$('#card').content.querySelector('.reading').innerHTML;
  if(id)page.querySelectorAll('.chapter').forEach((section,i)=>section.innerHTML='<h3>'+section.querySelector('h3').textContent+'</h3><p>'+h[i+3]+'</p>');
  page.scrollTop=0
 });
 game.hidden=true;viewer.hidden=false;
 update();if(art.complete&&art.naturalWidth)initMasks();$('#leave').focus({preventScroll:true})
}
function leave(){
 disableSensor();back=false;compare=false;drag=null;update();viewer.hidden=true;game.hidden=false;previousFocus?.focus({preventScroll:true})
}
$('#leave').onclick=leave;
function go(a,dir=1){
 if(locked||sync())return;
 const [what,arg,param]=a.split(':'),v=Number(arg),p=s.pending;
 switch(what){
  case 'menu':
   if(nav.hidden){tabIndex=1;render();return}
   return popup('江湖小记','<div class="options">'+button('sample','唐小满 · 三种工艺对照')+button('bank','钱袋')+button('rules','开包规则')+button('reset','重新开始')+'</div><small>进度仅保存在当前浏览器</small>');
  case 'rules':return popup('开包规则','<p>同一包里，人物各不相同。普卡 90%，闪卡 9%，金卡 1%。</p><p>典藏包若全是普卡，其中一张会换成闪卡或金卡，比例为 9 比 1。</p><p>同一人物、同一工艺再次相逢，普卡得 2 两，闪卡 5 两，金卡 15 两。</p>');
  case 'close':return modal.close();
  case 'bank':money();return popup('钱袋','<div class="bankvalue">'+coin+fmt(s.cash)+' 两</div><p>每小时 +'+hourly(s)+' 两，离线最多攒 7 天。</p><details><summary>收入明细</summary><p>每小时基础 20 两。每位人物加 0.2 两，闪卡加 0.1 两，金卡加 0.3 两。每段缘分加 0.1 两，每幅画卷加 1 两。</p></details>');
  case 'reset':return popup('重置试玩进度','<p>本机的试玩收藏、未拆完的卡包和银两都会清空，并重新发放 1,200 两。</p>'+button('close','取消','secondary')+button('clear','确认重置','secondary'));
  case 'clear':modal.close();s=fresh();sceneIndex=null;bond=-1;tabIndex=0;break;
  case 'sample':modal.close();return read(0,2,true);
  case 'nav':if(p?.finished)s.pending=null;tabIndex=v;break;
  case 'pick':return turnPack(v);
  case 'pin':return pinEdition();
  case 'person':return moveBond(1,v);
  case 'move':return moveBond(v);
  case 'bond':if(connected(v)){bond=v;story()}return;
  case 'jump':s.chosen=v;break;
  case 'buy':quantity=1;money();return buy();
  case 'qty':quantity=v;return buy();
  case 'pay':{
   modal.close();collect(s);
   const old=snapshot('.mainpack');
   try{order(s,s.chosen,quantity)}catch(e){return toast(e.message)}
   for(const item of s.pending.items.slice(0,5)){let pre=new Image();pre.src=url(item.id)}
   render();playMove('pay',old);return
  }
  case 'tear':case 'next':case 'skip':{
   if(!p||p.finished||((what==='tear')===p.ripped))return;
   const old=snapshot(!p.ripped?'.sealed':p.pos?'.turning .mini':'.no-card');
   const prior=new Set(orderOfTales.filter(connected));
   const oldScenes=scenes.map(v=>complete(s,v));
   collect(s);const before=s.cash;
   p.ripped=true;
   if(what==='skip'){while(p.pos<p.items.length)revealOne(s);p.finished=true}
   else if(p.pos===p.items.length)p.finished=true;
   else revealOne(s);
   const unlocked=orderOfTales.find(i=>connected(i)&&!prior.has(i));
   if(unlocked!==undefined)bond=unlocked;
   const opened=scenes.findIndex((v,i)=>!oldScenes[i]&&complete(s,v));
   if(opened>=0)sceneIndex=opened;
   render();playMove(what,old,dir,s.cash-before);return
  }
  case 'page':return changePage(v);
  case 'done':s.pending=null;tabIndex=v;break;
  case 'read':return read(v,param===undefined?undefined:Number(param));
  case 'turn':{
   let list=heroes.map((_,i)=>i).filter(i=>seen(s,i));
   let focus=previousFocus;read(list[(list.indexOf(heroNow)+v+list.length)%list.length]);previousFocus=focus;return
  }
  case 'scene':sceneIndex=(sceneIndex+v+scenes.length)%scenes.length;break;
  case 'zoom':{
   if(!complete(s,scenes[v]))return;
   modal.classList.add('wide');
   return popup(scenes[v][1],'<div class="panorama"><img src="'+scenes[v][3]+'.webp" alt="'+scenes[v][1]+'"></div>'+button('close','收起画卷','secondary'))
  }
 }
 render()
}
modal.addEventListener('close',()=>modal.classList.remove('wide'));
let swiped=0;
document.addEventListener('pointerdown',e=>{
 if(e.isPrimary)swiped=0;
 else if(starter){resetRip();swiped=Infinity}
},true);
document.addEventListener('click',e=>{let btn=e.target.closest('[data-act]');if(btn&&(!e.detail||performance.now()>swiped))go(btn.dataset.act)});
screenEl.addEventListener('pointerdown',e=>{
 if(locked||!e.target.closest('.carousel,.social,.spread-area,.landscapes')||e.isPrimary===false)return;
 starter=[e.clientX,e.clientY,e.pointerId]
});
function resetRip(){
 starter=null;
 const top=$('.turning');
 if(top){
  top.style.removeProperty('translate');top.style.removeProperty('rotate');delete top.dataset.lean
 }
 const packet=$('.sealed');
 if(packet){packet.style.removeProperty('--pull');packet.style.removeProperty('--lift');packet.style.removeProperty('--tilt')}
}
window.addEventListener('pointermove',e=>{
 if(!starter||starter[2]!==e.pointerId)return;
 const dx=e.clientX-starter[0];
 if(Math.hypot(dx,e.clientY-starter[1])>9)starter.moved=true;
 if(reduce||tabIndex!==0)return;
 const top=$('.up .turning');
 if(top&&Math.abs(dx)>5){
  const amount=clamp(dx/top.offsetWidth);
  top.style.translate=amount*47+'% '+(-Math.abs(amount)*3)+'%';
  top.dataset.lean=amount*10;top.style.rotate=amount*10+'deg';return
 }
 const packet=$('.sealed');if(!packet)return;
 const ratio=clamp(dx/packet.offsetWidth);
 packet.style.setProperty('--pull',ratio*18+'%');packet.style.setProperty('--lift',-100*Math.abs(ratio)+'%');
 packet.style.setProperty('--tilt',ratio*8+'deg')
});
window.addEventListener('pointercancel',resetRip);
window.addEventListener('pointerup',e=>{
 if(!starter||starter[2]!==e.pointerId)return;
 const dx=e.clientX-starter[0],dy=e.clientY-starter[1];
 // Ignore the click generated on release, even if a drag returned to its origin.
 if(starter.moved||Math.hypot(dx,dy)>9)swiped=performance.now()+500;
 starter=null;
 if(Math.abs(dx)>36&&Math.abs(dx)>Math.abs(dy)*1.3){
  if(tabIndex===3)return go('scene:'+(dx<0?1:-1));
  if(tabIndex===0&&s.pending?.finished)return changePage(dx<0?1:-1);
  if(tabIndex===2)return moveBond(dx<0?1:-1);
  go(s.pending?s.pending.ripped?'next':'tear':dx<0?'pick:1':'pick:-1',s.pending?.ripped?(dx<0?1:-1):Math.sign(dx))
 }else resetRip()
});
document.addEventListener('keydown',e=>{
 if(modal.open)return;
 if(!viewer.hidden){if(e.key==='Escape'&&!back&&!compare&&performance.now()>=busy&&compareBtn.hidden)leave();return}
 if(tabIndex===0&&['ArrowRight','ArrowLeft'].includes(e.key)){
  const step=e.key==='ArrowRight'?1:-1;
  if(s.pending?.finished)changePage(step);else if(!s.pending)go('pick:'+step)
 }
});
render(false)
})();
