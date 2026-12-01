const fs=require('fs');
const path=require('path');
const vm=require('vm');
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const m=html.match(/<script>([\s\S]*)<\/script>/);
if(!m)throw new Error('未找到游戏脚本');
function makeElement(){
  const e={
    children:[],style:{cssText:''},dataset:{},innerHTML:'',textContent:'',value:'',
    classList:{add(){},remove(){},toggle(){return false},contains(){return false}},
    appendChild(){},removeChild(){},remove(){},addEventListener(){},removeEventListener(){},
    setAttribute(){},select(){},focus(){},closest(){return null},querySelector(){return makeElement()},
    getBoundingClientRect(){return {width:960,height:600,left:0,top:0}},
    getContext(){return ctx},parentNode:{className:''}
  };
  return e;
}
const gradient={addColorStop(){}};
const ctx=new Proxy({},{
  get(t,k){
    if(k in t)return t[k];
    if(k==='createLinearGradient'||k==='createRadialGradient')return ()=>gradient;
    if(k==='measureText')return ()=>({width:10});
    return ()=>{};
  },
  set(t,k,v){t[k]=v;return true;}
});
const store={};
const sandbox={
  console,Math,Date,JSON,Object,Array,String,Number,Boolean,RegExp,Error,Promise,Set,Map,
  Float32Array,Uint8Array,Uint16Array,isFinite,parseInt,parseFloat,
  performance:{now:()=>Date.now()},
  setTimeout:()=>0,clearTimeout(){},setInterval(){},requestAnimationFrame(){return 0},
  localStorage:{getItem:k=>store[k]||null,setItem:(k,v)=>{store[k]=v;},removeItem:k=>{delete store[k];}},
  navigator:{maxTouchPoints:0,userAgent:'node'},
  document:{
    getElementById:id=>store['el_'+id]||(store['el_'+id]=makeElement()),
    createElement:()=>makeElement(),querySelectorAll:()=>[],addEventListener(){},
    body:makeElement(),documentElement:makeElement(),hidden:false,fullscreenElement:null
  },
  screen:{orientation:{lock:async()=>false,unlock:async()=>{}}}
};
sandbox.addEventListener=()=>{};
sandbox.matchMedia=()=>({matches:false,addEventListener(){}});
sandbox.window=sandbox;
sandbox.globalThis=sandbox;
vm.createContext(sandbox);
new vm.Script(m[1]).runInContext(sandbox);
const fails=[];
function check(ok,msg){if(!ok)fails.push(msg);}
setImmediate(()=>{
  const xz=sandbox.window.__xz;
  check(!!xz,'window.__xz 未暴露');
  if(!xz)return finish();
  const S=xz.S,D=xz.D;
  for(const k of ['coin','fame','soil','water','cert'])S[k]=1000;
  S.orders=[];
  for(let i=0;i<300;i++){
    xz.genOrder(true);
    for(const o of S.orders)check(['coin','fame','soil','water','cert'].indexOf(o.res)<0,'订单仍包含特殊资源：'+o.res);
  }
  for(const k of ['coin','fame','soil','water','cert'])check(!xz.hasProduced(k),'hasProduced 未排除特殊资源：'+k);
  const i=xz.b2i(14,11);
  S.tiles[i]={b:'home',lv:2,prog:0,build:0,pendLv:0,h:{},hc:0,paused:false,fallow:false,variety:null,
    anchor:true,ax:14,ay:11,w:1,ftH:1,floors:1,pendingFloor:0};
  xz.recalc();
  const cap=D.popCap;S.pop=cap;
  S.tiles[i].build=5;S.tiles[i].pendLv=3;
  xz.recalc();
  check(D.popCap===cap,'升级期间人口容量被移除');
  check(S.pop===cap,'升级期间人口被压缩');
  function tile(b,x,y){
    return {b:b,lv:1,prog:0,build:0,pendLv:0,h:{},hc:0,paused:false,fallow:false,variety:null,
      anchor:true,ax:x,ay:y,w:1,ftH:1,floors:1,pendingFloor:0};
  }
  const near=xz.b2i(17,11),far=xz.b2i(17,12),other=xz.b2i(18,12);
  S.tiles[near]=tile('wheat',17,11);
  S.tiles[far]=tile('wheat',17,12);
  S.tiles[other]=tile('rice',18,12);
  xz.recalc();
  check(D.roadDist[far]===1,'同类连片建筑未共享临路距离');
  check(D.roadFactor[far]===1,'同类连片建筑未获得满效率');
  check(Math.abs(D.roadFactor[other]-.9)<1e-6,'不同类建筑不应共享临路距离');
  S.sel=near;
  const detail=xz.renderInfo();
  check(detail.indexOf('施有机肥')>=0,'已建农田详情缺少施肥按钮');
  check(detail.indexOf('种绿肥')>=0,'已建农田详情缺少种绿肥按钮');
  xz.setTab('custom');
  check(xz.S.sideTab==='custom','切换到自定义页后被重置');
  check(sandbox.document.getElementById('sideBody').innerHTML.indexOf('pickEmoji')>=0,'自定义页缺少 emoji 选择器');
  check(sandbox.document.getElementById('sideBody').innerHTML.indexOf('cuCat')>=0,'自定义页缺少建造分类选择器');
  const canvas=sandbox.document.getElementById('game');
  const origRect=canvas.getBoundingClientRect;
  canvas.getBoundingClientRect=()=>({width:844,height:390,left:0,top:0});
  xz.resize();
  check(xz.view.VW===960,'画布虚拟宽度未保持 960');
  check(Math.abs(xz.view.VH-444)<2,'画布虚拟高度未按宽高比自适应');
  check(xz.view.ox===0&&xz.view.oy===0,'画布仍有居中黑边偏移');
  canvas.getBoundingClientRect=origRect;
  xz.resize();
  S.tech.automotive=1;
  check(Math.abs(xz.techMul('ind','autoPlant')-1.15)<.001,'汽车科技加成未生效');
  const day=S.day;
  S.lastSave=Date.now()-3600000;
  try{xz.offlineGain(1);}catch(e){fails.push('离线结算异常：'+e.message);}
  check(S.day>day,'离线未推进日期');

  S.yearTheme='drought';
  check(xz.themeProdMul()<1,'旱年未降低产量');
  check(xz.themePriceMul()>1,'旱年未提高价格');
  S.yearTheme='normal';
  check(xz.themeProdMul()===1,'平常年产量乘子不为 1');
  xz.rollYearTheme(true);
  check(typeof xz.yearTheme().id==='string','年度主题滚动后无效');

  xz.META.points=20;
  const prodLv=xz.metaLevel('prod');
  xz.buyMetaUpgrade('prod');
  check(xz.metaLevel('prod')===prodLv+1,'传承升级未提升等级');
  check(xz.metaProdMul()>1,'传承生产加成未生效');

  S.villagers=[];
  xz.spawnVillagerRequest(true);
  check(S.villagers.length===1,'村民诉求未生成');
  if(S.villagers.length){
    const v=S.villagers[0];
    S[v.res]=(S[v.res]||0)+v.amt;
    const coinBefore=S.coin;
    xz.fulfillVillager(0);
    check(S.villagers.length===0,'村民诉求完成后未移除');
    check(S.coin>=coinBefore,'村民诉求未给予金币奖励');
  }

  const code=xz.shareVillage();
  check(/^XZ1-/.test(code),'分享码格式不正确');
  check(xz.BOARD.length>0,'村庄榜未记录');
  check(S.lastShareCode===code,'分享码未写入存档状态');

  const coinBefore=S.coin;
  for(let k=0;k<30;k++)xz.dayAdvance(true);
  check(isFinite(S.coin)&&S.coin>=0,'30 日经济模拟后金币异常');
  check(S.day>1,'30 日经济模拟未推进日期');

  const land=S.land;S.land=31;const c31=xz.expandCost(0);S.land=32;const c32=xz.expandCost(0);S.land=land;
  check(c32>c31*1.12,'拓荒成本在 30 次后未继续加速');

  S.fame=130;S.famePaid=1;S.coin=1000;
  check(xz.fameLevel()===1,'晋升捐纳未锁定等级');
  const donation=xz.fameDonation(2);
  check(donation>0,'晋升捐纳金额为 0');
  xz.payPromotion();
  check(xz.fameLevel()===2,'缴纳捐纳后未晋升');
  check(Math.abs(S.coin-(1000-donation))<1,'晋升捐纳未扣款');

  const tileIdx=xz.b2i(17,11);
  S.arrears=0;const policy0=xz.rateParts(tileIdx).policy;
  S.arrears=3;const policy1=xz.rateParts(tileIdx).policy;
  check(policy1<policy0,'维护欠费未降低生产');
  S.arrears=0;

  check(xz.festivalCost()>200,'节庆成本未随村庄规模增长');
  S.pop=10;S.coin=1000;S.dividendBonus=0;
  xz.payDividend();
  check(S.dividendBonus===4,'村民分红未提升幸福加成');
  check(S.coin<1000,'村民分红未扣款');

  S.coin=10000;xz.ensureMarket();S.market.prices.rice=xz.marketDef('rice').base;
  xz.buyShares('rice',2);
  check(Math.floor(S.market.shares.rice)===2,'买入股票未到账');
  check(S.coin<10000,'买入股票未扣手续费');
  xz.marketTick();
  check(S.market.prices.rice>=xz.marketDef('rice').base*.5-1&&S.market.prices.rice<=xz.marketDef('rice').base*2+1,'股价越过上下限');
  const beforeDiv=S.coin;
  xz.marketDividend();
  check(S.coin>=beforeDiv,'证券分红异常');
  const beforeSell=S.coin;
  xz.sellShares('rice',1);
  check(Math.floor(S.market.shares.rice)===1,'卖出股票未减少持股');
  check(S.coin>beforeSell,'卖出股票未回款');

  S.fame=100000;S.famePaid=9;S.coin=1000000;S.mat=1000;S.stone=1000;
  xz.buildVillageProject('archway');
  check(!!S.projects.archway,'装饰工程未建成');
  check(xz.fameLevel()>=6,'装饰工程等级门槛异常');

  S.coin=5000;S.fame=100000;S.famePaid=9;
  xz.activateSkin('bamboo',1);
  check(!!xz.activeSkin()&&xz.activeSkin().id==='bamboo','皮肤未启用');
  const cvStyle=sandbox.document.getElementById('game').style;
  check(/hue-rotate|saturate|sepia|brightness/.test(cvStyle.filter||''),'皮肤未应用到画布滤镜');
  check(/solid/.test(cvStyle.outline||''),'皮肤未应用到画布边框');
  check(/青竹庭院/.test(sandbox.document.getElementById('skinBadge').textContent||''),'皮肤徽章未显示');
  check(S.coin<5000,'皮肤购买未扣款');
  const skinned=xz.skinCat('farm')[0];
  xz.removeSkin();
  check(!xz.activeSkin(),'卸下皮肤后仍然生效');
  check(xz.skinCat('farm')[0]!==skinned,'皮肤未改变建筑配色');
  S.skin={id:'bamboo',expires:S.day-1};
  check(!xz.activeSkin(),'过期皮肤仍然展示');
  xz.applySkinFx();
  check(!cvStyle.filter,'过期后画布滤镜未清除');
  check(/到期/.test(sandbox.document.getElementById('skinBadge').textContent||''),'过期提示未显示');
  const renewCoin=S.coin;
  xz.activateSkin('bamboo',1);
  check(!!xz.activeSkin(),'续费后皮肤未恢复');
  check(S.coin<renewCoin,'续费未扣款');
  S.fame=0;S.famePaid=1;S.coin=1000000;
  xz.activateSkin('ink',1);
  check(!xz.activeSkin()||xz.activeSkin().id!=='ink','稀有皮肤等级门槛失效');

  S.qi=999;
  check(xz.prestigeInfo().eligible,'主线完成后未获得迁村资格');
  const villagesBefore=xz.META.villages||0,pointsBefore=xz.META.points||0,prestigeCoin=xz.S.coin;
  xz.performPrestige(5);
  const S2=xz.S;
  check(S2.qi===0,'迁村后主线进度未重置');
  check(S2.tiles.every(t=>!t),'迁村后地块未清空');
  check((xz.META.villages||0)===villagesBefore+1,'迁村次数未累计');
  const expected=5+Math.min(20,Math.floor(prestigeCoin/10000));
  check((xz.META.points||0)===pointsBefore+expected,'迁村未获得政绩点');

  // 回归：城建街区加成曾经调用未定义的 adj4，导致读档 recalc 抛错 → 误判无存档 → 覆盖旧档
  const SX=xz.S;
  SX.tiles=new Array(xz.dims.N).fill(null);
  function cityTile(b,x,y){return {b:b,lv:1,prog:0,build:0,pendLv:0,h:{},hc:0,paused:false,fallow:false,variety:null,anchor:true,ax:x,ay:y,w:1,ftH:1,floors:1,pendingFloor:0};}
  SX.tiles[xz.b2i(20,20)]=cityTile('townHouse',20,20);
  SX.tiles[xz.b2i(21,20)]=cityTile('townShop',21,20);
  SX.tiles[xz.b2i(20,21)]=cityTile('townHouse',20,21);
  let recalcThrew=false,recalcErr=null;
  try{xz.recalc();}catch(e){recalcThrew=true;recalcErr=e;}
  check(!recalcThrew,'城市建筑簇 recalc 抛错（adj4 回归）：'+(recalcErr&&recalcErr.message));
  check((xz.D.districtBonus||0)>0,'街区主题加成未生效');

  // 回归：市场深度、行情均值回归、余额调节税、后期维护费
  const SY=xz.S;
  SY.coin=200000;SY.grain=5000;SY.prices.grain=1;
  xz.sellRes('grain',800);
  check(SY.prices.grain<.95,'大额出售未压低价：'+SY.prices.grain);
  check(SY.stats.sold>0,'出售未累计 sold 统计');
  const lowPrice=SY.prices.grain;
  for(let i=0;i<40;i++)xz.dayAdvance(true);
  check(SY.prices.grain>lowPrice,'行情未向均值恢复');
  SY.coin=200000;
  xz.dayAdvance(true);
  check((SY.lastMintTax||0)>0,'超额金币未收取余额调节税');
  SY.tiles[xz.b2i(22,20)]=cityTile('rice',22,20);
  SY.tiles[xz.b2i(23,20)]=cityTile('rice',23,20);
  SY.tiles[xz.b2i(24,20)]=cityTile('rice',24,20);
  SY.year=1;xz.recalc();const upkeep1=xz.D.upkeep;
  SY.year=20;xz.recalc();const upkeep20=xz.D.upkeep;
  check(upkeep1>0&&upkeep20>upkeep1,'后期维护费未随年份上涨：'+upkeep1+'→'+upkeep20);

  // 回归：品质特性按品种 traits 判定，而非仅看认证数量
  SY.seedVarieties={q:{name:'优质测试',traits:['quality']}};
  const tierQ=xz.qualityTier('grain');
  SY.seedVarieties={};
  const tierN=xz.qualityTier('grain');
  check(tierQ>tierN,'优质品种未提升品质等级');

  // 回归：基础品种的固定效果（VARIETY_EFFECT）必须生效，且不与同名性状重复相乘
  const vi=xz.b2i(30,30);
  SY.tiles[vi]={b:'rice',lv:1,prog:0,build:0,pendLv:0,h:{},hc:0,paused:false,fallow:false,variety:'highYield',
    anchor:true,ax:30,ay:30,w:1,ftH:1,floors:1,pendingFloor:0};
  SY.seedVarieties={highYield:{id:'highYield',name:'高产稻',trait:'产量+20%',traits:['highYield']}};
  xz.recalc();
  const rateHigh=xz.rateOf(vi);
  SY.seedVarieties={plain:{id:'plain',name:'普通稻',trait:'产量+10%',traits:[]}};
  SY.tiles[vi].variety='plain';
  xz.recalc();
  const ratePlain=xz.rateOf(vi);
  check(rateHigh>ratePlain,'高产品种未带来产量提升：'+ratePlain+'→'+rateHigh);
  check(rateHigh/ratePlain<1.35,'品种效果与性状被重复相乘：'+ratePlain+'→'+rateHigh);
  SY.tiles[vi]=null;
  SY.seedVarieties={};

  // 回归：挑战模式主题合法、写入 theme、结束后恢复原村庄
  const CH_SNAP='tiaoqi-xiangzhang-challenge-snapshot';
  const keepTile={b:'home',lv:1,prog:0,build:0,pendLv:0,h:{},hc:0,paused:false,fallow:false,variety:null,
    anchor:true,ax:26,ay:20,w:1,ftH:1,floors:1,pendingFloor:0};
  SY.tiles[xz.b2i(26,20)]=keepTile;
  xz.recalc();
  const beforeTiles=SY.tiles.filter(Boolean).length;
  xz.startChallenge();
  const CZ=xz.S;
  check(CZ.challenge&&CZ.challenge.active,'挑战模式未开启');
  check(['bumper','drought','cold','plague','boom'].indexOf(CZ.yearTheme)>=0,'挑战主题非法：'+CZ.yearTheme);
  check(CZ.challenge.theme===CZ.yearTheme,'挑战主题未写入 challenge');
  check(CZ.year===1&&CZ.day===1,'挑战未重置年份');
  check(!!sandbox.localStorage.getItem(CH_SNAP),'挑战快照未写入');
  // 挑战存档必须与主存档分离，不能覆盖原村庄
  check(!!sandbox.localStorage.getItem(CH_SNAP),'挑战快照键缺失');
  xz.endChallenge(false);
  check(!xz.S.challenge.active,'挑战结束后仍处于激活状态');
  check(xz.S.tiles.filter(Boolean).length>=beforeTiles,'挑战结束后未恢复原村庄');
  check(!!xz.S.tiles[xz.b2i(26,20)],'挑战结束后原建筑未恢复');
  check(!sandbox.localStorage.getItem(CH_SNAP),'挑战结束后快照未清理');

  // 回归：恶意/损坏存档的限流、非法键清理、占地补全、速度钳制
  const dm=xz.dims;
  const mkDef=()=>({n:'测试作物',ic:'🌱',cat:'farm',cost:10,mat:0,build:1,time:1,out:{grain:1},pop:0,upkeep:0,need:0});
  const badTiles=new Array(dm.N).fill(null);
  badTiles[xz.b2i(26,22)]={b:'home',lv:1,prog:0,build:0,pendLv:0,h:{},hc:0,paused:false,fallow:false,variety:null,
    anchor:true,ax:26,ay:22,w:2,ftH:2,floors:1,pendingFloor:0};
  const bad={v:8,cw:dm.CW,ch:dm.CH,offX:dm.offX,offY:dm.offY,worldStyle:5,
    coin:123,speed:0,year:3,day:5,pop:6,
    customBuilds:Array.from({length:20},(_,i)=>({id:'cb'+i,def:mkDef()})),
    customSeeds:Array.from({length:20},(_,i)=>({id:'cs'+i,name:'品种'+i,trait:'产量+1%'})),
    contracts:Array.from({length:10},(_,i)=>({id:i,res:'grain',amt:1,coin:1,fame:0,deadline:999})),
    annuals:Array.from({length:20},(_,i)=>({y:i})),
    soils:{[dm.N+5]:{fertility:999},bad:{},[10]:{fertility:999}},
    surfaceWater:{[dm.N+5]:100,bad:5,[10]:99999},
    eventChain:{fake:'x',locust:'bad'},
    tiles:badTiles,terrain:[],fog:[]};
  let badOk=false,badErr=null;
  try{badOk=xz.applySave(bad);}catch(e){badErr=e;}
  check(badOk===true,'含非法字段的存档 applySave 失败：'+(badErr&&badErr.message));
  const SA=xz.S;
  check(SA.speed>=0.1,'读档速度未钳制到 0.1');
  check(SA.customBuilds.length<=12,'自定义建筑未限流：'+SA.customBuilds.length);
  check(SA.customSeeds.length<=12,'自定义种子未限流：'+SA.customSeeds.length);
  check(SA.contracts.length<=3,'长期合约未限流：'+SA.contracts.length);
  check(SA.annuals.length<=10,'年报未限流：'+SA.annuals.length);
  check(!((dm.N+5) in SA.soils)&&!('bad' in SA.soils),'非法土壤键未清理');
  check(!((dm.N+5) in SA.surfaceWater)&&!('bad' in SA.surfaceWater),'非法水面键未清理');
  check(SA.surfaceWater[10]<=200,'水面数值未钳制');
  check(!SA.eventChain.fake&&!SA.eventChain.locust,'非法事件链未清理');
  check(!!SA.tiles[xz.b2i(27,22)]&&SA.tiles[xz.b2i(27,22)].anchor===false,'建筑缺失占地未补全');
  check(!!SA.tiles[xz.b2i(26,23)]&&!!SA.tiles[xz.b2i(27,23)],'建筑缺失占地未补全（纵向）');

  // 回归：旧存档缺少任何新字段时，applySave 必须成功且补全默认值
  const legacy={v:6,coin:1234,fame:50,year:5,pop:20,day:40,
    tiles:[],terrain:[],fog:[],stats:{built:1,harvest:2},prices:{grain:1}};
  let legacyOk=false,legacyErr=null;
  try{legacyOk=xz.applySave(legacy);}catch(e){legacyErr=e;}
  check(legacyOk===true,'旧存档缺新字段时 applySave 未返回 true：'+(legacyErr&&legacyErr.message));
  check(xz.S.coin===1234,'旧存档金币未恢复');
  check(Array.isArray(xz.S.runCards)&&Array.isArray(xz.S.contracts)&&Array.isArray(xz.S.annuals),'旧存档新字段未补默认值');
  finish();
});
function finish(){
  if(fails.length){console.error('✗ '+fails.join('\n✗ '));process.exitCode=1;}
  else console.log('✓ xiangzhang 回归检查通过');
}
