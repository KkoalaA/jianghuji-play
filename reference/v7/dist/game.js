// 本机试玩档。购买时锁定结果，每次翻牌一次写回银两、收藏和剩余卡片。
const heroes=[
 ['tang','唐小满','飞花扇'],
 ['lu','陆停舟','一叶孤舟','陆停舟自幼跟船往来南北。旁人把山势画在纸上，他却把险滩、浅湾和暗礁都记成了剑招。一趟船走下来，恰好是三十六式。','他渡人有个规矩，带书的客人念一段给他听，便免收船钱。有一年春天，一个说书人竟在他的船上住了半月。','江湖上都说他一剑能断急流。可他那把剑，磨得最亮的地方却是替人削船桨的那一截。'],
 ['gu','顾松年','松鹤翁','顾松年年轻时爱跟人比快，年过七旬才在山顶搭了间草庐，日日练一套极慢的拳。山中白鹤渐渐认得了他，时常落在他袖边。','陆停舟第一次上山求教时，顾松年只让他提了两桶水下山。等他第二次上来，老人伸手摸了摸他的袖口，笑道：“这回没洒。”','他把一身功夫藏进了提水、扫阶、迎客这些小事里。看出来的人，也算入了门。'],
 ['pei','裴断岳','独眼阎罗','裴断岳守着两山之间的一条铁索桥。他向过桥的商队收钱，来一个拦一个，偏偏每逢大雪封山，就把桥头客栈的柴火和米缸都添得满满的。','他眼罩里缝着一枚旧铜钱。那是守桥第一天，一个过路的孩子付给他的。','桥头很少有人敢叫他的大名。桥那头倒是人人都喊他老裴。'],
 ['qian','钱万春','金算盘','钱万春从一副旧算盘起家，做了二十年茶叶生意。每逢有船远行，他都亲自送到码头，在衣袖里掐算一趟往返的日子。','他有一本从不催收的账簿。谁家添了孩子，哪条船坏了篷，里面记得清清楚楚。','他最爱听的响声有两种。白天是算珠碰木框，夜里是晚归的船在窗下摇铃。'],
 ['wen','温九川','听雨客','温九川替人跑了半辈子山路。走不快以后，他就带着一根木杖，住进了山脚的旧驿亭。每逢落雨，他便敲敲石阶，听山涧里的回声。','他从来不说哪天会下雨。可若见他把草鞋挂到屋梁上，过路人便会在亭中多留一宿。','人走过的路多了，才晓得有些时候，肯陪人停一停就是最大的帮忙。']
];
const tales=[
 [0,1,'旧识','十二桥下那趟水路，是陆停舟悄悄替唐小满引的船。'],
 [0,4,'雇主与镖师','钱万春把当年头一箱明前茶交给了初出茅庐的唐小满。'],
 [2,1,'师徒','陆停舟的第一套剑法，是顾松年用一根松枝教的。'],
 [3,2,'同门','顾松年与裴断岳曾在同一间屋檐下听过三年晨钟。'],
 [3,5,'救命之恩','裴断岳被困雪谷那夜，温九川循着敲石声，背着他走了十里。'],
 [5,4,'故交','钱万春每年送往旧驿亭的一斤茶，换来的是温九川一整年的山路消息。']
];
const scenes=[
 [[0,1,4],'桥下春茶','陆停舟挑亮了桅灯。唐小满把失而复得的春茶递上岸，钱万春当场烧水，三人就着河上的月色，喝了这一年的第一盏。','tea'],
 [[1,2,3,5],'松下归舟','山路被大雨冲断。温九川刚在渡口坐下，陆停舟便撑船来接。远处两道熟悉的身影从松林中走出，多年未见的同门终于又上了同一条船。','boat']
];
const packs=[
 ['river','江湖包',100,5,'江湖偶遇'],
 ['friends','缘分包',200,3,'两段缘分'],
 ['rare','拾遗包',500,5,'至少一位新朋友'],
 ['jade','典藏包',300,5,'必有闪卡或金卡']
];
const storeKey='jianghu.chuncha.v1';
const tones=['普卡','闪卡','金卡'];
const fresh=()=>({cash:1200,at:Date.now(),book:[],pending:null,opened:0,chosen:0});
const seen=(s,id)=>s.book.some(n=>n.id===id);
const met=s=>new Set(s.book.map(n=>n.id)).size;
const linkCount=s=>tales.filter(([a,b])=>seen(s,a)&&seen(s,b)).length;
const complete=(s,scene)=>scene[0].every(id=>seen(s,id));
const sceneCount=s=>scenes.filter(scene=>complete(s,scene)).length;
function hourly(s){
 return Math.round((20+met(s)*.2+s.book.reduce((v,n)=>v+[0,.1,.3][n.t],0)+linkCount(s)*.1+sceneCount(s))*10)/10;
}
function collect(s,now=Date.now()){
 const gap=Math.max(0,Math.min(now-s.at,7*86400000));
 s.cash+=hourly(s)*gap/3600000;s.at=Math.max(s.at,now)
}
const pick=a=>a[Math.floor(Math.random()*a.length)];
function take(a){return a.splice(Math.floor(Math.random()*a.length),1)[0]}
function drawSet(k,known){
 let ids=[],pool=heroes.map((_,i)=>i);
 if(k===2){let extra=pool.filter(i=>!known.has(i));if(!extra.length)throw Error('六位人物都已入册');ids.push(pick(extra))}
 if(k===1){
  const [a,b]=pick(tales);
  ids=[a,b];const c=tales.filter(([x,y])=>ids.includes(x)!==ids.includes(y)).map(([x,y])=>ids.includes(x)?y:x);
  ids.push(pick(c));
 }
 pool=pool.filter(i=>!ids.includes(i));
 while(ids.length<packs[k][3])ids.push(take(pool));
 const list=[];
 while(ids.length){
  let id=take(ids),r=Math.random();known.add(id);list.push({id,t:r<.01?2:r<.10?1:0});
 }
 if(k===3&&!list.some(n=>n.t))pick(list).t=Math.random()<.1?2:1;
 return list
}
function order(s,k,count){
 if(s.pending)throw Error('请先拆完手上的卡包');
 if(!packs[k]||![1,3,5].includes(count)||(k===2&&count!==1))throw Error('请选择有效数量');
 const price=packs[k][2]*count;
 if(s.cash<price)throw Error('银两不足');
 const known=new Set(s.book.map(n=>n.id));
 const items=Array.from({length:count},()=>drawSet(k,known)).flat();
 s.cash-=price;
 s.pending={k,count,items,ripped:false,showing:false,pos:0,before:linkCount(s),scenes:sceneCount(s)};
}
function revealOne(s){
 const p=s.pending;
 if(!p||!p.ripped||p.pos>=p.items.length)return;
 const n=p.items[p.pos++];
 n.dup=s.book.some(q=>q.id===n.id&&q.t===n.t);
 n.first=!seen(s,n.id);
 if(n.dup){n.line=Math.floor(Math.random()*3);n.refund=[2,5,15][n.t];s.cash+=n.refund}
 else s.book.push({id:n.id,t:n.t,date:Date.now()});
 p.showing=true;
 if(p.pos===p.items.length)s.opened+=p.count;
}
