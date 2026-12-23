/* Läuft zusammen mit dem Spielcode im Server. Nur was hier steht, darf ein Spieler auslösen. */
const EV=[];
toast=m=>{EV.push(["t",String(m)]);};dialog=h=>{EV.push(["d",h]);};
show=bars=hud=decoBar=visitBox=friendBar=foods=sandBar=()=>{};snd=()=>{};pop=()=>{};save=()=>{};adminBar=()=>{};
thumb=(f,c="")=>`<canvas class="${esc(c)}" data-fj="${esc(JSON.stringify({sp:f.sp,id:f.id,a:f.a,b:f.b,c:f.c,pat:f.pat,mut:f.mut,born:f.born||0}))}"></canvas>`;
act.close=()=>{EV.push(["c"]);};act.tool=act.open=act.shut=act.home=()=>{};
/* Kataloge ohne geerbte Schlüssel wie "constructor" */
for(const o of[SP,DECO,BG,SAND,LIGHT,FOOD,MED,MUT,XP,WALL])Object.setPrototypeOf(o,null);
const has=(o,k)=>typeof k==="string"&&Object.prototype.hasOwnProperty.call(o,k),ID=v=>typeof v==="string"&&/^\w{4,16}$/.test(v);
const TYPES={sp:v=>has(SP,v),deco:v=>has(DECO,v),bg:v=>has(BG,v),light:v=>has(LIGHT,v),sand:v=>has(SAND,v),food:v=>has(FOOD,v),med:v=>has(MED,v),fest:v=>{const f=festNow();return!!f&&typeof v==="string"&&(v===FEST[f.k].f||has(FEST[f.k].l,v));},erf:v=>has(ERF,v),id:ID,none:v=>v===undefined||v===null,tank:v=>Number.isInteger(v)&&v>=0&&v<S.tanks.length,idx:v=>/^\d{1,2}$/.test(String(v)),move:v=>typeof v==="string"&&/^\w{4,16}:\d$/.test(v)};
const ACTS={buyFish:"sp",buyDeco:"deco",place:"deco",bg:"bg",light:"light",sand:"sand",sandall:"sand",buyTank:"none",sel:"id",breed:"none",hatch:"id",sell:"id",move:"move",fsel:"food",buyFood:"food",buyMed:"med",ph:"med",bury:"id",mute:"none",frfold:"none",tank:"tank",mkbuy:"idx",festbuy:"fest",erf:"erf",guest:"none",urlaub:"none",gbseen:"none"};
const QUIET=new Set(["sel","move","bg","light","sandall","tank","fsel","mute","frfold","ph","gbseen"]);
const BADW=/(hitler|nazi|heil|fotze|hure|nutte|wichs|fick|schlampe|neger|nigg|kanak|missgeburt|bastard|arschl|schwuchtel|spast|behindert|fuck|cunt|bitch|rape|porn|penis|vagina|muschi|titten|1488)/i;
const flat=s=>s.toLowerCase().replace(/0/g,"o").replace(/[1!|]/g,"i").replace(/3/g,"e").replace(/4|@/g,"a").replace(/5|\$/g,"s").replace(/7/g,"t").replace(/[^a-zäöüß]/g,"");
const rude=s=>BADW.test(s)||BADW.test(flat(s));
const label=(v,n,d)=>{const s=String(v??"").normalize("NFC").replace(/[^\p{L}\p{N} _.!?'\-]/gu,"").replace(/\s+/g," ").trim().slice(0,n);return s&&!rude(s)?s:d;};
/* Computer-Nachbarn: gut erkennbar am Namen, haben ein eigenes Becken und freuen sich über Hilfe */
const BOTS=["Blubber_Bot","Korallen_Bot","Flossen_Bot","Tiefsee_Bot","Muschel_Bot","Seegras_Bot"].map((n,i)=>["b07b07b00000000"+(i+1),n]);
const OPS={
  act(o){if(!has(ACTS,o.n)||!TYPES[ACTS[o.n]](o.v))return false;const n=EV.length;act[o.n](o.n==="tank"?+o.v:o.v);if(QUIET.has(o.n))EV.length=n;},
  drop(o){if(!has(FOOD,o.k)||!(S.food[o.k]>0))return false;S.food[o.k]--;S.fl=S.fl||[];S.fl.push([o.k,now(),o.n?1:0]);if(S.fl.length>60)S.fl.shift();},
  eat(o){
    if(!has(FOOD,o.k)||!ID(o.f))return false;const i=(S.fl||[]).findIndex(q=>q[0]===o.k);if(i<0)return false;let f;
    f=findFish(o.f)[0];
    if(!f||!wants(f,o.k)){visit=null;return false;}S.fl.splice(i,1);eat(f,{x:0,y:0},o.k);visit=null;
  },
  clean(o){
    if(!ID(o.a))return false;
    const t=visit?visit.tank:S.tanks.find(t=>t.algae.some(a=>a.id===o.a)),i=t?t.algae.findIndex(a=>a.id===o.a):-1;if(i<0){visit=null;return false;}
    t.algae.splice(i,1);if(visit)helped(CFG.payHelp,0,0);else{S.coins+=CFG.payClean;gain("clean");hit("clean");careCheck();}visit=null;
  },
  take(o){if(!Array.isArray(o.ids)||o.ids.length>60)return false;for(const id of o.ids)for(const t of S.tanks){const i=(t.drops||[]).findIndex(c=>c.id===id);if(i>=0){S.coins+=t.drops[i].v;t.drops.splice(i,1);gain("coin");break;}}},
  box(o){const[f,t]=ID(o.f)?findFish(o.f):[];if(!f||isBaby(f))return false;if(o.in===true)intoBox(f,t);else outOfBox(f,t);},
  deco(o){const t=S.tanks.find(t=>t.id===o.t);if(!t||!Array.isArray(o.d)||o.d.length>400)return false;for(const q of o.d){if(!Array.isArray(q))continue;const d=t.deco.find(d=>d.id===q[0]);if(!d||![q[1],q[2],q[3]].every(Number.isFinite))continue;d.s=clamp(q[3],.5,1.9);d.flip=!!q[4];if(isWand(d)){d.x=q[1];d.y=q[2];wandFit(d);continue;}d.x=clamp(q[1],60,1540);d.y=clamp(q[2],725,890);}},
  cut(o){const t=S.tanks.find(t=>t.id===o.t),d=t&&ID(o.d)?t.deco.find(d=>d.id===o.d):null;if(!d||cutPlant(d,15000)<0)return false;gain("cut");},
  dstore(o){const t=S.tanks.find(t=>t.id===o.t),i=t?t.deco.findIndex(d=>d.id===o.id):-1;if(i<0)return false;const d=t.deco.splice(i,1)[0];if(isWand(d))return;S.store[d.k]=(S.store[d.k]||0)+1;},
  sand(o){const t=S.tanks.find(t=>t.id===o.t);if(!t||typeof o.sp!=="string"||(o.sp&&o.sp.length!==GW*GH))return false;for(let i=0;i<o.sp.length;i++){const c=o.sp.charCodeAt(i)-48;if(c<0||c>SK.length||(c&&!S.sands[SK[c-1]]))return false;}if(o.sh!==undefined&&(typeof o.sh!=="string"||(o.sh&&o.sh.length!==HW*HH)))return false;const sh=o.sh===undefined?t.sh||"":o.sh;for(let i=0;i<sh.length;i++){const c=sh.charCodeAt(i)-48;if(c<0||c>HMAX/4)return false;}
    if((t.sp||"")===o.sp&&(t.sh||"")===sh)return;if(o.sp)t.sp=o.sp;else delete t.sp;if(sh)t.sh=sh;else delete t.sh;GRID.delete(t);HILL.delete(t);gain("sand");},
  fname(o){const[f]=ID(o.f)?findFish(o.f):[];if(!f)return false;f.name=label(o.v,16,"Fisch");},
  tname(o){if(!TYPES.tank(o.i))return false;S.tanks[o.i].name=label(o.v,18,"Becken");},
  wert(o){const[f]=ID(o.f)?findFish(o.f):[];if(!f)return false;f.wert=intIn(o.v,999999999);},
  lv(){S.lvQ=null;}
};
function begin(json){S=JSON.parse(json);S.off=0;if(S.ur)thaw();visit=null;held=null;panel=null;tool="hand";flakes=[];run.clear();EV.length=0;TR={tab:"buy",who:null,mine:[],his:[],plus:0,want:0,wish:"",price:{}};}
function clock(){
  /* Computer-Nachbarn gibt es online nicht mehr, neue Zeiten übernehmen */
  if(S.nb.length)S.nb=[];S.fr=(S.fr||[]).filter(x=>/^[0-9a-f]{16}$/.test(x)).slice(0,FR_MAX);newTimes();
  /* In der Leiste stehen nur echte Freunde, Bots werden immer entfernt */
  S.bt=2;S.fr=S.fr.filter(x=>!BOTS.some(b=>b[0]===x));
  if(Array.isArray(S.vis)&&S.vis.length){for(const v of S.vis.slice(0,4))toast(`${v.n} hat dir geholfen: ${[v.e?v.e+"-mal gefüttert":"",v.c?v.c+(v.c===1?" Alge":" Algen")+" geputzt":""].filter(Boolean).join(", ")}`);}delete S.vis;
  const away=now()-S.seen;if(away<0)S.seen=now();lastEarn=Date.now();
  if(away>GAP){greet();lastEarn=Date.now();}else earn();
  for(const t of[...S.tanks,...S.nb.map(n=>n.tank)]){growAlgae(t);if(t.algae.length>CFG.algaeMax)t.algae.length=CFG.algaeMax;}
  for(const t of S.tanks)for(const f of t.dead||[])if(!f.told){f.told=1;toast(`${f.name} ist am schlechten Wasser gestorben`);}
  if(S.fl){const old=S.fl.filter(q=>now()-q[1]>32000);if(old.length){const w=old.filter(q=>!q[2]).reduce((a,q)=>a+FOOD[q[0]].w,0),k=S.tanks[S.cur];if(w)setPh(k,-CFG.phWaste*w*(k.fish.some(f=>SP[f.sp].bot&&SP[f.sp].bot.waste)?.25:1));S.fl=S.fl.filter(q=>now()-q[1]<=32000);}}
  if(!S.tanks.some(t=>t.fish.length)&&!S.nests.length&&S.coins<50)S.coins=50;
  /* Tagesaufgaben, Gäste und Feste */
  daily();guestInit();xmas();if(Array.isArray(S.gv)&&S.gv.length)toast(`Neues Geschenk von ${S.gv.slice(0,3).join(", ")}! Schau im Menü unter Geschenke.`);delete S.gv;
  stockMarket();S.seen=now();
}
/* Letzte Prüfung: unmögliche Werte werden nie gespeichert */
function sane(){
  const N=v=>Number.isSafeInteger(v)&&v>=0;if(!N(S.coins)||!Number.isFinite(S.xp)||S.xp<0||!valid(S))return false;
  for(const k in S.food)if(!N(S.food[k]))return false;for(const k in S.med)if(!N(S.med[k]))return false;for(const k in S.store)if(!has(DECO,k)||!N(S.store[k]))return false;
  if(S.tanks.length>4)return false;const ids=new Set();for(const t of S.tanks)for(const f of t.fish){if(ids.has(f.id))return false;ids.add(f.id);}return true;
}
const err=m=>({err:m});
globalThis.__game={
  create(){S=null;S=newGame();S.dropV=1;stockUp(S);fillNb();ready();S.off=0;stockMarket();return JSON.stringify(S);},
  /* fn arbeitet auf S; Rückgabe: neuer Stand oder Fehler. Der alte Stand bleibt bei Fehlern unberührt */
  run(json,ops,fn){
    begin(json);clock();let r=null;
    try{if(ops)for(const o of ops){visit=null;if(!o||typeof o!=="object"||!has(OPS,o.o)||S.ur&&!(o.o==="act"&&(o.n==="urlaub"||o.n==="mute")))continue;OPS[o.o](o);visit=null;}if(fn)r=fn();}catch(e){visit=null;return{err:"Das geht gerade nicht",bug:String(e&&e.stack||e)};}
    if(r&&r.err)return{err:r.err};if(!sane())return{err:"Das geht gerade nicht"};
    const out={};for(const k of Object.keys(S))if(k!=="off"&&S[k]!==undefined)out[k]=JSON.stringify(S[k]);return{keys:out,ev:EV.slice(0,12),r};
  },
  bots:()=>BOTS.map(b=>b.slice()),
  /* Neues Becken für einen Computer-Nachbarn oder Pflege: füttern, putzen, ein wenig Erfahrung */
  bot(json){
    const n=now();if(!json){S=null;S=newGame();S.nb=[];S.fr=[];S.bt=2;const t=randomTank();S.tanks=[t];S.xp=xpFor(Math.floor(rnd(4,23)));ready();S.off=0;}
    else{begin(json);S.xp+=Math.round(clamp((n-S.seen)/864e5,0,3)*rnd(60,120));}
    for(const t of S.tanks){for(const f of t.fish){f.food=rnd(35,100);f.ft=n;f.ill=0;}t.dead=[];t.drops=[];t.algae.length=Math.min(t.algae.length,Math.floor(rnd(0,4)));for(let i=Math.floor(rnd(0,5));i--;)t.algae.push(mkAlgae());t.ph=7.2;t.pt=t.at=n;}
    S.vis=[];S.seen=n;return JSON.stringify(S);
  },
  /* Nachbarn: nur ansehen, der Besitzer gilt dadurch nicht als anwesend */
  peek(json){begin(json);if(S.nb.length)S.nb=[];newTimes();S.tanks.forEach(growAlgae);const t=S.tanks[S.cur],h=t.fish.filter(f=>foodOf(f)<50).length,a=t.algae.length,top=t.fish.slice().sort((a,b)=>SP[b.sp].r-SP[a.sp].r||fishLv(b)-fishLv(a))[0];
    const F=f=>({id:f.id,sp:f.sp,name:f.name,a:f.a,b:f.b,c:f.c,pat:f.pat,mut:f.mut,born:f.born,food:f.food,ft:f.ft,ill:f.ill||0,baby:f.baby,wert:f.wert,par:f.par});
    return{lv:level(),h,a,on:h>0||a>=4,fish:top?F(top):null,tank:{id:t.id,name:t.name,bg:t.bg,sand:t.sand,light:t.light,sp:t.sp,sh:t.sh,ph:t.ph,box:t.box||[],fish:t.fish.map(F),deco:t.deco,algae:t.algae}};},
  /* Hilfe im Becken eines anderen: e = [[Tier, Futter]], c = [Algen] */
  help(json,e,c,by){begin(json);if(S.ur)return{used:[],n:0,all:false,keys:null};if(S.nb.length)S.nb=[];newTimes();S.tanks.forEach(growAlgae);const t=S.tanks[S.cur],used=[];let n=0;
    for(const q of e){if(!Array.isArray(q)||!ID(q[0])||!has(FOOD,q[1]))continue;const f=t.fish.find(f=>f.id===q[0]);if(!f||!wants(f,q[1]))continue;digest(f,q[1]);used.push(q[1]);}
    for(const a of c){const i=ID(a)?t.algae.findIndex(x=>x.id===a):-1;if(i>=0){t.algae.splice(i,1);n++;}}
    if(!used.length&&!n)return{used,n,all:false,keys:null};
    S.vis=Array.isArray(S.vis)?S.vis.slice(-20):[];let v=S.vis.find(v=>v.n===by);if(!v)S.vis.push(v={n:by,e:0,c:0});v.e+=used.length;v.c+=n;if(!sane())return{used:[],n:0,all:false,keys:null};
    const out={};for(const k of Object.keys(S))if(k!=="off"&&S[k]!==undefined)out[k]=JSON.stringify(S[k]);return{used,n,all:!t.algae.length&&t.fish.every(f=>foodOf(f)>75),keys:out};},
  thanks(used,n,all,tid,name){
    for(const k of used){const i=(S.fl||[]).findIndex(q=>q[0]===k);if(i>=0)S.fl.splice(i,1);}
    if(S.hd!==today()){S.hd=today();S.hc=0;}for(let i=0;i<used.length+n;i++){if(S.hc>=CFG.helpPerDay){if(S.hc===CFG.helpPerDay){S.hc++;toast("Für heute hast du genug geholfen. Morgen gibt es wieder Münzen.");}break;}S.hc++;S.coins+=CFG.payHelp;gain("help");}
    S.hv=S.hv&&typeof S.hv==="object"?S.hv:{};const h=S.hv[tid]||{l:0,n:0};if(all&&now()-h.l>20*HOUR){h.l=now();h.n++;gain("helpAll");S.hv[tid]=h;const ks=Object.keys(S.hv);if(ks.length>40)delete S.hv[ks.sort((a,b)=>S.hv[a].l-S.hv[b].l)[0]];
      if(h.n%3===0){const k=giftDeco();S.store[k]=(S.store[k]||0)+1;toast(`Geschenk von ${name}: ${DECO[k].n}. Liegt im Shop unter Deko.`);}else toast(`Becken von ${name} ist komplett versorgt! Noch ${3-h.n%3} Mal bis zum Geschenk`);}
    return{ok:1};},
  /* Geschenk verschicken: einmal am Tag je Freund, Deko kommt aus dem eigenen Lager */
  send(id,k){if(!S.fr.includes(id))return err("Geschenke gehen nur an Freunde");if(!S.gs||S.gs.d!==today())S.gs={d:today(),l:[]};if(S.gs.l.includes(id))return err("Heute hast du diesem Freund schon etwas geschickt");if(k!=="futter"){if(!has(DECO,k)||/^pokal/.test(k)||!(S.store[k]>0))return err("Das liegt nicht in deinem Lager");S.store[k]--;}S.gs.l.push(id);gain("gift");return{ok:1};},
  recv(json,by,g,k){begin(json);if(k==="futter")S.food.fein=(S.food.fein||0)+10;else S.store[k]=(S.store[k]||0)+1;S.gb=[{n:by,g,k,t:now()},...(Array.isArray(S.gb)?S.gb:[])].slice(0,30);S.gn=Math.min(99,(S.gn||0)+1);S.gv=[...new Set([...(Array.isArray(S.gv)?S.gv:[]),by])].slice(-10);if(!sane())return null;const out={};for(const q of Object.keys(S))if(q!=="off"&&S[q]!==undefined)out[q]=JSON.stringify(S[q]);return out;},
  isGift:k=>k==="futter"||has(DECO,k)&&!/^pokal/.test(k),greets:()=>GRUSS.length,
  prize(k){if(has(DECO,k))S.store[k]=(S.store[k]||0)+1;},
  friend(id,on){if(on&&BOTS.some(b=>b[0]===id))return err("Computer-Nachbarn kannst du nur besuchen, nicht als Freund hinzufügen");S.fr=S.fr.filter(x=>x!==id);if(on){if(S.fr.length>=FR_MAX)return err("Deine Freundesliste ist voll (8 Plätze)");S.fr.push(id);}return{ok:1};},
  /* Für Markt und Tausch */
  give(ids,coins){
    const l=[...new Set((Array.isArray(ids)?ids:[]).filter(ID))];if(l.length>3)return err("Höchstens 3 Tiere auf einmal");const f=l.map(id=>findFish(id));if(f.some(q=>!q[0]))return err("Dieses Tier ist nicht mehr da");
    for(const[a,t]of f){const no=canGo(a,t);if(no)return err(`${a.name} ist ${no}`);}const c=intIn(coins);if(c>S.coins)return err("So viele Münzen hast du nicht");
    const out=f.map(q=>slim(q[0]));f.forEach(q=>takeFish(q[0]));S.coins-=c;return{fish:out,coins:c};
  },
  get(list,coins,check=true){
    const f=(list||[]).map(cleanFish);if(f.includes(null))return err("Dieses Tier ist ungültig");if(check&&f.some(x=>!unlocked(x.sp)))return err("Diese Art hast du noch nicht freigeschaltet");
    if(f.some(x=>findFish(x.id)[0]))return err("Dieses Tier hast du schon");if(!roomFor(f))return err("In deinen Becken ist kein Platz");f.forEach(x=>placeFish(x));S.coins+=intIn(coins);return{ok:1};
  },
  keeps(){return S.tanks.some(t=>t.fish.length)?null:err("Ein Tier musst du behalten");},
  xp(){gain("trade");},say(m){toast(m);},lvOf:xp=>{S={xp:Number(xp)||0};return level();},level:()=>level(),coins:()=>S.coins,mask:()=>KS.map(k=>unlocked(k)?"1":"0").join(""),species:()=>KS.slice(),hasSp:k=>has(SP,k),nameOf:k=>SP[k].n,can:k=>unlocked(k),
  rude:s=>rude(s),welcome(){EV.length=0;WELCOME();return EV[0][1];}
};
