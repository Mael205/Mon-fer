{
// ---------- outils ----------
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=s=>String(s).normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/œ/g,'oe');
const fmt=x=>(Math.round(x*10)/10).toLocaleString('fr-FR',{minimumFractionDigits:1,maximumFractionDigits:1});
const ymd=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const parse=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const shift=(s,n)=>{const d=parse(s);d.setDate(d.getDate()+n);return ymd(d)};
const today=()=>ymd(new Date());
const svg=(id,cls='')=>`<svg class="${cls}" aria-hidden="true"><use href="#${id}"/></svg>`;

// ---------- état ----------
const TYPES=['Petit-déjeuner','Déjeuner','Collation','Dîner'];
const BREAKFAST=['Porridge flocons d’avoine','Bol de céréales enrichies','Tartine cacahuète banane','Yaourt muesli fruits','Avocado toast à l’œuf','Tartines houmous','Tofu brouillé épinards','Haricots à la tomate, œuf et pain','Omelette aux épinards'];
const SNACK=['Mélange graines et fruits secs','Tartine cacahuète banane','Yaourt muesli fruits','Tartines houmous'];
let meals={},target=16,ferr=0,diet='vege',budget=true,pantry=[];
let view=today(),scr='today',imode='fer',moment='all',hrange=14,col=null,loaded=false;
const LS='mon-fer.v1';
const lsGet=()=>{try{return JSON.parse(localStorage.getItem(LS)||'null')}catch(e){return null}};
const lsPut=()=>{try{localStorage.setItem(LS,JSON.stringify({meals,target,ferr,diet,budget,pantry}))}catch(e){}};

// ---------- calculs ----------
const it=(n,g)=>{const f=byName[n];return{k:f.k,n:f.n,fe:f.fe,h:f.h,t:f.t,g}};
const calc=m=>{let h=0,n=0,c=false,inh=false,meat=false;
  for(const i of m.items){const mg=i.fe*i.g/100;h+=mg*i.h;n+=mg*(1-i.h);if(i.t.includes('c'))c=true;if(i.t.includes('i'))inh=true;if(i.h>0&&i.g>=50)meat=true}
  let f=.05;if(c||meat)f*=2;if(inh)f*=.5;return{h,n,tot:h+n,abs:h*.25+n*f,c,inh}};
const dayMeals=d=>Object.values(meals).filter(m=>m.date===d).sort((a,b)=>a.ts-b.ts);
const sumMeals=list=>list.reduce((s,m)=>{const r=calc(m);s.h+=r.h;s.n+=r.n;s.abs+=r.abs;return s},{h:0,n:0,abs:0});
const dayTot=d=>sumMeals(dayMeals(d));
const MEATRX=/(^|[^a-zà-ÿœ])(b(oe|œ)uf|poulet|porc|jambon|lardons?|veau|agneau|dinde|canard|thon|saumon|poisson|crevettes?|viandes?|saucisses?|saucisson|chorizo|merguez|bacon|anchois|moules?|cabillaud|sardines?|maquereau|gélatine|kebab|carbonara|escargots?|calmar|surimi|foie)([^a-zà-ÿœ]|$)/i;
const VEGOK=/végétal|soja|tofu|seitan|convient aux véganes/i;
const ANIMRX=/fromage|crème|(^|[^a-z])lait(?! de coco)|beurre(?! de cacahu)|oeuf|œuf|miel|yaourt|béchamel|mozzarella|emmental|parmesan|chèvre|brebis/i;
const okDiet=n=>{const f=byName[n];if(!f)return false;if(diet==='omni')return true;if(f.c==='v'||f.c==='p')return false;
  const ext=f.k[0]==='c';if(ext&&MEATRX.test(f.n)&&!VEGOK.test(f.n))return false;
  if(diet==='vegan'){if(f.c==='e'||NONVEGAN.includes(f.n))return false;if(f.c==='d'&&!/végétale/.test(f.n))return false;if(ext&&ANIMRX.test(f.n)&&!/végétal|(?<!pas aux )véganes/i.test(f.n))return false}
  return true};
// table Ciqual complète, chargée à la première recherche
let CQ=null,cqLoad=null;
const loadCQ=()=>cqLoad||(cqLoad=fetch('ciqual.json').then(r=>r.ok?r.json():[]).then(rows=>{CQ=[];
  for(const [code,n,fe,h,c,t,p] of rows){if(byName[n])continue;const f={k:'c'+code,n,fe,h,c,p,t,u:''};byName[n]=f;CQ.push(f)}
  if(scr&&!$('sheet').hidden&&$('q').value.trim())drawRes()}).catch(()=>{CQ=[]}));
const okFood=n=>okDiet(n)&&(!budget||cost(n)<3);
const dishDiet=d=>d.i.every(([n])=>okDiet(n));
const dishOk=d=>dishDiet(d)&&(!budget||d.i.every(([n])=>cost(n)<3));
const dishInfo=d=>{const items=d.i.map(([n,g])=>it(n,g));const r=calc({items});
  return{...r,items,ex:d.x.filter(([n])=>okFood(n)),cost:Math.max(1,Math.round(d.i.reduce((s,[n])=>s+cost(n),0)/d.i.length))}};
const momentOf=d=>BREAKFAST.includes(d.n)?(SNACK.includes(d.n)?'pd c':'pd'):SNACK.includes(d.n)?'c':'repas';
const typeMoment=t=>t==='Petit-déjeuner'?'pd':t==='Collation'?'c':'repas';
function guessType(){const h=new Date().getHours();return h<11?TYPES[0]:h<15?TYPES[1]:h<18?TYPES[2]:TYPES[3]}
const icons=r=>(r.c?svg('i-c'):'')+(r.inh?svg('i-cup'):'');

// ---------- navigation ----------
const SCREENS=['today','idees','historique','profil'];
function go(s,push=true){scr=SCREENS.includes(s)?s:'today';
  for(const x of SCREENS)$('s-'+x).hidden=x!==scr;
  document.querySelectorAll('[data-go]').forEach(b=>b.classList.toggle('on',b.dataset.go===scr));
  if(push){try{history.replaceState(null,'',scr==='today'?location.pathname+location.search:'#'+scr)}catch(e){}}
  renderScreen();scrollTo(0,0)}
document.querySelector('.nav').addEventListener('click',e=>{const b=e.target.closest('[data-go]');if(b)go(b.dataset.go)});
addEventListener('hashchange',()=>go(location.hash.slice(1),false));
function renderScreen(){if(scr==='today')renderToday();else if(scr==='idees')renderIdeas();else if(scr==='historique')renderHist();else renderProfil()}

// ---------- aujourd'hui ----------
function renderToday(){
  const t0=today(),isToday=view===t0;
  $('dlabel').textContent=isToday?"Aujourd'hui":view===shift(t0,-1)?'Hier':parse(view).toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long'});
  $('next').disabled=view>=t0;
  const first=loaded&&!Object.keys(meals).length;
  const list=dayMeals(view);
  const t=sumMeals(list),tot=t.h+t.n,lv=f=>6+256*(1-Math.min(1,f));
  $('lg').style.transform=`translateY(${lv(tot/target)}px)`;$('lr').style.transform=`translateY(${lv(t.h/target)}px)`;
  $('big').innerHTML=`${fmt(tot)}<small> / ${fmt(target)} mg</small>`;
  $('split').innerHTML=(t.h>.05?`<span><span class="dot" style="background:var(--red)"></span><b>${fmt(t.h)}</b> animal</span>`:'')+`<span><span class="dot" style="background:var(--grn)"></span><b>${fmt(t.n)}</b> végétal</span><span>≈ <b>${fmt(t.abs)}</b> absorbé</span>`;
  $('done').hidden=tot<target;
  $('demo').hidden=!first;
  $('meals').innerHTML=list.length?list.map(m=>{const r=calc(m);
    const th=m.photo&&/^data:image\//.test(m.photo)?`<img src="${esc(m.photo)}" alt="">`:svg('i-ideas');
    return `<button class="meal" data-id="${esc(m.id)}"><span class="th">${th}</span><span><span class="t">${esc(m.name||m.type)}</span><span class="ic">${icons(r)}</span><span class="s" style="display:block">${esc((m.name?m.type+' · ':'')+m.items.map(i=>i.n).join(', '))}</span></span><span class="num">${fmt(r.tot)}</span></button>`}).join('')
    :first?'':`<div class="empty">Rien de noté ce jour-là.</div>`;
  renderNext(isToday?tot:null,list);
}
function renderNext(tot,list){const box=$('nextc');
  if(tot==null||tot>=target){box.hidden=true;return}
  const eaten=new Set(list.map(m=>m.type)),h=new Date().getHours()+new Date().getMinutes()/60;
  const ends={'Petit-déjeuner':10.5,'Déjeuner':15,'Dîner':23.5};
  const up=['Petit-déjeuner','Déjeuner','Dîner'].filter(x=>!eaten.has(x)&&h<ends[x]);
  const type=up[0]||'Collation',gap=target-Math.round(tot*10)/10,per=gap/Math.max(1,up.length);
  const mom=typeMoment(type),done=new Set(list.map(m=>m.name));
  const cand=D.filter(d=>dishOk(d)&&!done.has(d.n)&&(mom==='repas'?momentOf(d)==='repas':momentOf(d).includes(mom)))
    .map(d=>({d,v:dishInfo(d).tot})).map(x=>({...x,s:x.v>=per?x.v-per:(per-x.v)*2})).sort((a,b)=>a.s-b.s).slice(0,3);
  box.hidden=false;
  box.innerHTML=`<div class="row"><h2 class="sp">${esc(type)}</h2><span class="goal">${up.length>1?'≈ ':''}${fmt(per)} mg</span></div>
  <div class="mut small">${up.length>1?`il reste ${fmt(gap)} mg sur ${up.length} repas`:`il reste ${fmt(gap)} mg aujourd’hui`}</div>
  <div class="hs">${cand.map(({d,v})=>`<button class="mini" data-eat="${esc(d.n)}" data-type="${esc(type)}"><span class="n">${esc(d.n)}</span><span class="num">${fmt(v)}<small class="mut" style="font-size:13px"> mg</small></span></button>`).join('')}</div>`;
}
$('prev').onclick=()=>{view=shift(view,-1);renderToday()};
$('next').onclick=()=>{view=shift(view,1);renderToday()};
$('meals').addEventListener('click',e=>{const b=e.target.closest('[data-id]');if(!b)return;const m=meals[b.dataset.id];openSheet(m||null)});
$('nextc').addEventListener('click',e=>{const b=e.target.closest('[data-eat]');if(b)openSheet(null,{dish:b.dataset.eat,type:b.dataset.type})});

// ---------- idées ----------
function dishCard(d,extra=''){const r=dishInfo(d);
  return `<button class="card" data-eat="${esc(d.n)}"><span class="n">${esc(d.n)}<span class="ic">${r.c?svg('i-c'):''}</span></span><span class="num">${fmt(r.tot)}<small>mg · <span class="eur">${'€'.repeat(r.cost)}</span></small></span><span class="s">${extra||esc(d.i.slice(0,4).map(([n])=>n.replace(/ cuit(e|s|es)?$/,'')).join(', ')+(d.i.length>4?'…':''))}</span></button>`}
function renderIdeas(){
  document.querySelectorAll('#imode [data-m]').forEach(b=>b.classList.toggle('on',b.dataset.m===imode));
  $('i-fer').hidden=imode!=='fer';$('i-frigo').hidden=imode!=='frigo';
  $('dietline').innerHTML=`${({omni:'Omnivore',vege:'Végétarien',vegan:'Végétalien'})[diet]}${budget?' · petit budget':''} · <button class="mut" data-go2="profil" style="text-decoration:underline;min-height:32px">modifier</button>`;
  if(imode==='fer'){
    $('moment').innerHTML=[['all','Tout'],['pd','Petit-déj'],['repas','Repas'],['c','En-cas']].map(([v,l])=>`<button class="chip${moment===v?' on':''}" data-mo="${v}">${l}</button>`).join('');
    const list=D.filter(d=>dishOk(d)&&(moment==='all'||momentOf(d).includes(moment))).map(d=>[d,dishInfo(d).tot]).sort((a,b)=>b[1]-a[1]);
    $('dfer').innerHTML=list.length?list.map(([d])=>dishCard(d)).join(''):'<div class="empty">Aucun plat avec ces réglages.</div>';
  }else{
    const q=norm($('pq').value.trim());
    const ing=[...new Set(D.filter(dishDiet).flatMap(d=>d.i.map(([n])=>n)))].filter(n=>!STAPLES.includes(n));
    const groups=[['Protéines','lvpa'],['Féculents','c'],['Fruits et légumes','f'],['Laitiers et autres','dg']];
    $('pan').innerHTML=groups.map(([l,cs])=>{const ns=ing.filter(n=>cs.includes(byName[n].c)&&(!q||norm(n).includes(q))).sort((a,b)=>a.localeCompare(b,'fr'));
      return ns.length?`<div class="lbl">${l}</div><div class="chips">${ns.map(n=>`<button class="chip${pantry.includes(n)?' on':''}" data-pan="${esc(n)}" aria-pressed="${pantry.includes(n)}">${esc(n.replace(/ cuit(e|s|es)?$/,''))}</button>`).join('')}</div>`:''}).join('');
    const have=n=>pantry.includes(n)||EQ.some(g=>g.includes(n)&&g.some(x=>pantry.includes(x)));
    const res=D.filter(dishDiet).map(d=>{const need=d.i.map(([n])=>n).filter(n=>!STAPLES.includes(n));const miss=need.filter(n=>!have(n));return{d,miss,ok:need.length-miss.length,v:dishInfo(d).tot}})
      .filter(r=>r.ok>0&&r.miss.length<=2).sort((a,b)=>a.miss.length-b.miss.length||b.v-a.v);
    $('dfrigo').innerHTML=!pantry.length?'<div class="empty">Coche ce que tu as, plus bas.</div>':res.length?res.map(r=>dishCard(r.d,r.miss.length?`<span class="miss">Manque ${esc(r.miss.map(n=>n.replace(/ cuit(e|s|es)?$/,'')).join(', '))}</span>`:'<span class="ok">Tu as tout</span>')).join(''):'<div class="empty">Coche quelques ingrédients de plus.</div>';
  }
}
$('s-idees').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
  if(b.dataset.m){imode=b.dataset.m;renderIdeas()}
  else if(b.dataset.mo){moment=b.dataset.mo;renderIdeas()}
  else if(b.dataset.pan){const n=b.dataset.pan;pantry=pantry.includes(n)?pantry.filter(x=>x!==n):[...pantry,n];saveSet();renderIdeas()}
  else if(b.dataset.eat){const d=byDish[b.dataset.eat];const t=momentOf(d)==='repas'?(guessType()==='Petit-déjeuner'||guessType()==='Collation'?'Déjeuner':guessType()):momentOf(d).startsWith('pd')?'Petit-déjeuner':'Collation';view=today();openSheet(null,{dish:d.n,type:t})}
  else if(b.dataset.go2)go(b.dataset.go2)});
$('pq').addEventListener('input',renderIdeas);

// ---------- historique ----------
function renderHist(){
  document.querySelectorAll('#hrange [data-r]').forEach(b=>b.classList.toggle('on',Number(b.dataset.r)===hrange));
  const end=today(),days=Array.from({length:hrange},(_,i)=>shift(end,i-hrange+1)),vals=days.map(d=>({d,...dayTot(d)}));
  const max=Math.max(target*1.25,...vals.map(v=>v.h+v.n)),every=hrange>14||$('bars').clientWidth<360?3:1;
  $('bars').innerHTML=vals.map((v,i)=>`<button class="bar${v.d===view?' sel':''}" data-day="${v.d}" aria-label="${esc(parse(v.d).toLocaleDateString('fr-FR',{day:'numeric',month:'long'}))} : ${fmt(v.h+v.n)} mg"><i style="height:${v.n/max*100}%;background:var(--grn)"></i><i style="height:${v.h/max*100}%;background:var(--red)"></i><span class="lb">${(hrange-1-i)%every?'':parse(v.d).getDate()}</span></button>`).join('')+`<div class="gl" style="bottom:calc(24px + ${target/max}*(100% - 24px))"><span>${fmt(target)}</span></div>`;
  const logged=vals.filter(v=>v.h+v.n>0),avg=logged.length?logged.reduce((s,v)=>s+v.h+v.n,0)/logged.length:0,abs=logged.length?logged.reduce((s,v)=>s+v.abs,0)/logged.length:0;
  $('stats').innerHTML=`<div class="stat"><div class="num">${fmt(avg)}</div><div class="mut small">mg par jour</div></div><div class="stat"><div class="num">${vals.filter(v=>v.h+v.n>=target).length}/${hrange}</div><div class="mut small">jours à l’objectif</div></div><div class="stat"><div class="num">≈ ${fmt(abs)}</div><div class="mut small">mg absorbés</div></div>`;
}
$('bars').addEventListener('click',e=>{const b=e.target.closest('[data-day]');if(b){view=b.dataset.day;go('today')}});
$('hrange').addEventListener('click',e=>{const b=e.target.closest('[data-r]');if(b){hrange=Number(b.dataset.r);renderHist()}});
const ro=new ResizeObserver(()=>{if(scr==='historique')renderHist()});ro.observe($('bars'));

// ---------- profil ----------
function renderProfil(){
  if(document.activeElement!==$('target'))$('target').value=target;
  if(document.activeElement!==$('ferr'))$('ferr').value=ferr||'';
  $('ferrTxt').textContent=!ferr?'':ferr<50?`Environ ${Math.round((50-ferr)*8/10)*10} mg de fer à reconstituer pour atteindre 50 µg/L : compte plusieurs mois.`:'Réserves correctes.';
  $('ferrTxt').hidden=!ferr;
  $('diet').innerHTML=[['omni','Omnivore'],['vege','Végétarien'],['vegan','Végétalien']].map(([v,l])=>`<button class="${diet===v?'on':''}" data-diet="${v}">${l}</button>`).join('');
  $('bud').setAttribute('aria-checked',String(budget));
}
const setTarget=v=>{if(v>=5&&v<=60){target=v;saveSet();renderProfil()}};
$('tminus').onclick=()=>setTarget(target-1);$('tplus').onclick=()=>setTarget(target+1);
$('target').addEventListener('change',e=>setTarget(Math.round(Number(e.target.value))));
$('ferr').addEventListener('change',e=>{const v=Number(e.target.value);ferr=v>0&&v<=1000?v:0;saveSet();renderProfil()});
$('diet').addEventListener('click',e=>{const b=e.target.closest('[data-diet]');if(b){diet=b.dataset.diet;saveSet();renderProfil()}});
$('bud').onclick=()=>{budget=!budget;saveSet();renderProfil()};

// ---------- ajout / édition d'un repas ----------
let draft=null,comp=null,ai=null;
function openSheet(m,opt={}){
  draft=m?{...m,items:m.items.map(i=>({...i}))}:{id:'m'+Date.now(),date:view,type:opt.type||guessType(),name:'',items:[],photo:'',ts:0};
  comp=opt.dish?newComp(opt.dish):null;ai=null;
  $('shT').textContent=m?(m.name||m.type):'Nouveau repas';$('del').hidden=!m;$('q').value='';
  $('sheet').hidden=false;document.body.style.overflow='hidden';drawSheet();
}
function closeSheet(){$('sheet').hidden=true;document.body.style.overflow='';draft=null;comp=null;ai=null}
const newComp=n=>({d:byDish[n],on:byDish[n].i.map(()=>true),ex:[]});
function drawSheet(){
  $('types').innerHTML=TYPES.map(t=>`<button class="chip${t===draft.type?' on':''}" data-type="${t}">${t}</button>`).join('');
  redraw();
}
function redraw(){drawPhoto();drawItems();drawRes();drawProj()}
const compTot=()=>{if(!comp)return 0;const d=comp.d,r=dishInfo(d);return d.i.reduce((s,[n,g],x)=>s+(comp.on[x]?byName[n].fe*g/100:0),0)+r.ex.reduce((s,[n,g])=>s+(comp.ex.includes(n)?byName[n].fe*g/100:0),0)};
const stepOf=i=>{const f=byName[i.n];const p=f?f.p:100;return p<=20?5:p<=60?10:p<=150?25:50};
function drawItems(){
  $('sel').innerHTML=comp?'':draft.items.map((i,x)=>`<div class="item"><span class="n">${esc(i.n)}<span class="ic">${i.t.includes('c')?svg('i-c'):''}${i.t.includes('i')?svg('i-cup'):''}</span></span>
    <span class="step"><button data-dec="${x}" aria-label="Moins">−</button><input type="number" min="0" inputmode="numeric" data-g="${x}" value="${i.g}" aria-label="Grammes de ${esc(i.n)}"><span class="mut small">g</span><button data-inc="${x}" aria-label="Plus">+</button></span><span class="num" id="v${x}">${fmt(i.fe*i.g/100)}</span></div>`).join('');
}
function drawProj(){
  const others=dayMeals(draft.date).filter(m=>m.id!==draft.id);
  const base=sumMeals(others),cur=calc(draft),after=base.h+base.n+cur.tot+compTot();
  $('proj').innerHTML=`Après ce repas<b>${fmt(after)} / ${fmt(target)} mg</b>`;
  const can=draft.items.length||(comp&&compTot()>0);$('save').disabled=!can;$('save').style.opacity=can?1:.4;
}
const rowFood=f=>`<button class="r" data-pick="${esc(f.n)}"><span class="n">${esc(f.n)}<small>${esc(f.u||f.p+' g')}</small></span><span class="num">${fmt(f.fe*f.p/100)}</span></button>`;
const rowDish=d=>`<button class="r" data-dish="${esc(d.n)}"><span class="n">${esc(d.n)}<small>${esc(d.i.map(([n])=>n.replace(/ cuit(e|s|es)?$/,'')).join(', '))}</small></span><span class="num d">${fmt(dishInfo(d).tot)}</span></button>`;
function recents(){const seen=new Set(),out=[];
  for(const m of Object.values(meals).sort((a,b)=>b.ts-a.ts)){const key=m.name||m.items.map(i=>i.n).join(', ');if(seen.has(key))continue;seen.add(key);out.push(m);if(out.length>=5)break}return out}
function drawRes(){const box=$('res');
  if(comp){const d=comp.d,r=dishInfo(d);
    const row=(n,g,on,attr)=>{const f=byName[n];return `<label class="ck"><input type="checkbox" ${attr}${on?' checked':''}><span>${esc(n)} <small>${g} g</small><span class="ic">${f.t.includes('c')?svg('i-c'):''}${f.t.includes('i')?svg('i-cup'):''}</span></span><span class="num">${fmt(f.fe*g/100)}</span></label>`};
    const tot=compTot();
    box.innerHTML=`<button class="back" id="cback">${svg('i-l')}Retour</button><h2 style="margin:6px 0 4px">${esc(d.n)}</h2>
      ${d.i.map(([n,g],x)=>row(n,g,comp.on[x],`data-ci="${x}"`)).join('')}
      ${r.ex.length?`<div class="lbl">En plus</div>${r.ex.map(([n,g])=>row(n,g,comp.ex.includes(n),`data-ce="${esc(n)}"`)).join('')}`:''}
      <button class="cta" id="cadd" style="width:100%;margin-top:18px">Ajouter · ${fmt(tot)} mg</button>`;return}
  const q=norm($('q').value.trim());
  if(q){const ds=D.filter(d=>dishDiet(d)&&norm(d.n).includes(q)).slice(0,4);
    const ws=q.split(/[\s,']+/).filter(w=>w&&!['de','du','des','la','le','les','l','d','a','au','aux','et','en'].includes(w)),hit=f=>{const x=norm(f.n);return ws.every(w=>x.includes(w))},pos=f=>norm(f.n).indexOf(ws[0]);
    const fs=F.filter(f=>okDiet(f.n)&&hit(f)).sort((a,b)=>pos(a)-pos(b)).slice(0,10);
    if(!CQ)loadCQ();
    const xs=(CQ||[]).filter(f=>okDiet(f.n)&&hit(f)).sort((a,b)=>(pos(a)>0)-(pos(b)>0)||a.n.length-b.n.length).slice(0,15);
    box.innerHTML=ds.length+fs.length+xs.length?`<div class="res">${ds.map(rowDish).join('')}${fs.map(rowFood).join('')}</div>`
      +(xs.length?`<div class="lbl">Table Ciqual</div><div class="res">${xs.map(rowFood).join('')}</div>`:'')
      :(CQ?'<div class="empty">Rien trouvé.</div>':'');return}
  if(draft.items.length||(draft.photo&&ai&&ai.st!=='off'&&ai.st!=='err')){box.innerHTML='';return}
  const rec=recents(),mom=typeMoment(draft.type);
  const ds=D.filter(d=>dishOk(d)&&(mom==='repas'?momentOf(d)==='repas':momentOf(d).includes(mom))).map(d=>[d,dishInfo(d).tot]).sort((a,b)=>b[1]-a[1]).slice(0,5).map(x=>x[0]);
  box.innerHTML=(rec.length?`<div class="lbl">Récents</div><div class="res">${rec.map(m=>`<button class="r" data-rec="${esc(m.id)}"><span class="n">${esc(m.name||m.items.map(i=>i.n).slice(0,3).join(', '))}<small>${esc(m.type)}</small></span><span class="num">${fmt(calc(m).tot)}</span></button>`).join('')}</div>`:'')
    +`<div class="lbl">Riches en fer</div><div class="res">${ds.map(rowDish).join('')}</div>`;
}
function addComp(){const d=comp.d,r=dishInfo(d);
  d.i.forEach(([n,g],x)=>{if(comp.on[x])draft.items.push(it(n,g))});
  r.ex.forEach(([n,g])=>{if(comp.ex.includes(n))draft.items.push(it(n,g))});
  draft.name=draft.name&&draft.name!==d.n?draft.name+' + '+d.n:d.n;comp=null;$('q').value='';drawSheet()}
$('types').addEventListener('click',e=>{const b=e.target.closest('[data-type]');if(b){draft.type=b.dataset.type;drawSheet()}});
$('q').addEventListener('input',()=>{comp=null;redraw()});
$('res').addEventListener('click',e=>{
  if(e.target.closest('#cback')){comp=null;redraw();return}
  if(e.target.closest('#cadd')){addComp();return}
  const d=e.target.closest('[data-dish]');if(d){comp=newComp(d.dataset.dish);redraw();$('shb').scrollTo({top:0});return}
  const p=e.target.closest('[data-pick]');if(p){draft.items.push(it(p.dataset.pick,byName[p.dataset.pick].p));$('q').value='';drawSheet();return}
  const rc=e.target.closest('[data-rec]');if(rc){const m=meals[rc.dataset.rec];if(m){draft.items=m.items.map(i=>({...i}));draft.name=m.name||'';drawSheet()}}});
$('res').addEventListener('change',e=>{if(!comp)return;const t=e.target;
  if(t.dataset.ci!=null)comp.on[t.dataset.ci]=t.checked;else if(t.dataset.ce!=null){comp.ex=comp.ex.filter(n=>n!==t.dataset.ce);if(t.checked)comp.ex.push(t.dataset.ce)}
  const y=$('shb').scrollTop;drawRes();drawProj();$('shb').scrollTop=y});
$('sel').addEventListener('click',e=>{const b=e.target.closest('[data-dec],[data-inc]');if(!b)return;
  const x=Number(b.dataset.dec??b.dataset.inc),i=draft.items[x],st=stepOf(i);
  i.g=Math.max(0,b.dataset.dec!=null?(i.g%st?i.g-i.g%st:i.g-st):i.g-i.g%st+st);
  if(!i.g)draft.items.splice(x,1);if(draft.items.length){drawItems();drawProj()}else redraw()});
$('sel').addEventListener('change',e=>{const x=e.target.dataset.g;if(x==null)return;const g=Math.max(0,Math.round(Number(e.target.value)||0));
  if(g)draft.items[x].g=g;else draft.items.splice(x,1);drawItems();drawProj()});
$('sel').addEventListener('input',e=>{const x=e.target.dataset.g;if(x==null)return;const i=draft.items[x];const g=Math.max(0,Number(e.target.value)||0);$('v'+x).textContent=fmt(i.fe*g/100)});
$('close').onclick=closeSheet;
$('sheet').addEventListener('click',e=>{if(e.target.id==='sheet')closeSheet()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&draft)closeSheet()});
$('save').onclick=async()=>{if(comp)addComp();if(!draft.items.length)return;const m={...draft,ts:draft.ts||Date.now()};closeSheet();if(scr!=='today')go('today');view=m.date;await put(m);toast('Enregistré')};
$('del').onclick=async()=>{const m=meals[draft.id];if(!m)return;closeSheet();await remove(m.id);toast('Supprimé',()=>put(m))};
$('add').onclick=()=>{if(scr!=='today')view=today();openSheet(null)};

// ---------- photo et reconnaissance (CLIP, gratuit, sur l'appareil) ----------
const AI_OK=!window.claude;
const MODEL='Xenova/clip-vit-base-patch32';
let aiP=null;
function loadAI(onp){if(aiP)return aiP;
  aiP=(async()=>{
    const [T,emb]=await Promise.all([import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js'),fetch('emb.json').then(r=>{if(!r.ok)throw new Error('emb');return r.json()})]);
    const tc=window.MONFER_TEST;if(tc){T.env.remoteHost=tc.model;T.env.backends.onnx.wasm.wasmPaths=tc.wasm} // tests hors ligne uniquement
    const files={};const pc=p=>{if(p.status==='progress'&&p.total){files[p.file]=[p.loaded,p.total];let l=0,t=0;for(const[a,b]of Object.values(files)){l+=a;t+=b}onp(l/t)}};
    const [proc,vis]=await Promise.all([T.AutoProcessor.from_pretrained(MODEL),T.CLIPVisionModelWithProjection.from_pretrained(MODEL,{dtype:emb.dtype||'q8',progress_callback:pc})]);
    const dec=([b,k])=>{const s=atob(b),a=new Float32Array(s.length);for(let i=0;i<s.length;i++){let v=s.charCodeAt(i);if(v>127)v-=256;a[i]=v*k}return a};
    const E={dishes:Object.entries(emb.dishes).map(([n,v])=>[n,dec(v)]),foods:Object.entries(emb.foods).map(([n,v])=>[n,dec(v)])};
    return async url=>{const img=await T.RawImage.fromURL(url);const {image_embeds}=await vis(await proc(img));
      const v=image_embeds.data,nv=Math.hypot(...v);
      const rank=(list,keep)=>{const s=list.filter(([n])=>keep(n)).map(([n,e])=>{let d=0;for(let i=0;i<e.length;i++)d+=e[i]*v[i];return[n,d/nv]});
        const mx=Math.max(...s.map(x=>x[1]));const ex=s.map(([n,d])=>[n,Math.exp(100*(d-mx))]);const Z=ex.reduce((a,x)=>a+x[1],0);return ex.map(([n,e])=>[n,e/Z]).sort((a,b)=>b[1]-a[1])};
      return{dishes:rank(E.dishes,n=>byDish[n]&&dishDiet(byDish[n])).slice(0,3),foods:rank(E.foods,okDiet).slice(0,4)}}})();
  aiP.catch(()=>{aiP=null});return aiP}
async function analyse(photo){
  if(!AI_OK){ai={st:'off'};redraw();return}
  ai={st:'load',p:0};redraw();
  try{const run=await loadAI(p=>{if(ai&&ai.st==='load'){ai.p=p;drawPhoto()}});
    if(!draft||draft.photo!==photo)return;ai={st:'run'};drawPhoto();
    const res=await run(photo);if(!draft||draft.photo!==photo)return;ai={st:'done',res};
  }catch(e){if(draft&&draft.photo===photo)ai={st:'err'}}
  redraw()}
function drawPhoto(){const box=$('photo');
  if(!draft||!draft.photo){box.innerHTML='';return}
  let side='';
  if(comp||draft.items.length){box.innerHTML=`<div class="ph"><img src="${esc(draft.photo)}" alt="Photo du repas"><div><button class="chip" id="prm">Retirer la photo</button></div></div>`;return}
  if(!ai||ai.st==='off')side='<span class="mut small">La reconnaissance marche dans l’appli installée.</span>';
  else if(ai.st==='load')side=`<span class="small">Préparation de la reconnaissance</span><div class="bar2"><i style="width:${Math.round(ai.p*100)}%"></i></div><span class="mut small">${ai.p?Math.round(ai.p*100)+' %':''} · une seule fois</span>`;
  else if(ai.st==='run')side='<span class="small">Analyse…</span><div class="bar2"><i style="width:60%"></i></div>';
  else if(ai.st==='err')side='<span class="mut small">Reconnaissance indisponible. Cherche le plat.</span>';
  else{const [best,...alt]=ai.res.dishes,sure=best&&best[1]>=.25;
    side=sure?`<button class="yes" data-dish="${esc(best[0])}"><span><span class="mut small">C’est</span><br><span class="n">${esc(best[0])}</span></span><span class="cta" style="min-height:40px;padding:0 16px">Oui</span></button>`:'<span class="mut small">Je ne suis pas sûr. C’est l’un d’eux ?</span>';
    const chips=(sure?alt.filter(a=>a[1]>=.05):ai.res.dishes).map(([n])=>`<button class="chip" data-dish="${esc(n)}">${esc(n)}</button>`).join('')+(sure?'':ai.res.foods.map(([n])=>`<button class="chip" data-pick="${esc(n)}">+ ${esc(n.replace(/ cuit(e|s|es)?$/,''))}</button>`).join(''));
    side+=chips?`<div class="chips" style="margin-top:8px">${chips}</div>`:''}
  box.innerHTML=`<div class="ph"><img src="${esc(draft.photo)}" alt="Photo du repas"><div>${side}</div></div>`;
}
$('photo').addEventListener('click',e=>{if(e.target.closest('#prm')){draft.photo='';ai=null;redraw();return}
  const d=e.target.closest('[data-dish]');if(d){comp=newComp(d.dataset.dish);redraw();return}
  const p=e.target.closest('[data-pick]');if(p){draft.items.push(it(p.dataset.pick,byName[p.dataset.pick].p));drawSheet()}});
$('file').addEventListener('change',e=>{const f=e.target.files[0];e.target.value='';if(!f||!draft)return;const img=new Image(),url=URL.createObjectURL(f);
  img.onload=()=>{const s=Math.min(1,448/Math.max(img.width,img.height)),c=document.createElement('canvas');c.width=Math.round(img.width*s);c.height=Math.round(img.height*s);c.getContext('2d').drawImage(img,0,0,c.width,c.height);URL.revokeObjectURL(url);
    draft.photo=c.toDataURL('image/jpeg',.72);comp=null;analyse(draft.photo)};img.src=url});

// ---------- message ----------
let undoFn=null,tt=0;
function toast(msg,undo){$('tmsg').textContent=msg;undoFn=undo||null;$('tundo').hidden=!undo;$('toast').hidden=false;clearTimeout(tt);tt=setTimeout(()=>{$('toast').hidden=true},undo?6000:2200)}
$('tundo').onclick=()=>{undoFn&&undoFn();$('toast').hidden=true};

// ---------- stockage ----------
function setStatus(t){$('status').textContent=t}
async function put(m){meals[m.id]=m;renderScreen();if(col){try{await col.doc(m.id).set(m)}catch(e){setStatus('Échec de l’enregistrement en ligne.')}}else lsPut()}
async function remove(id){delete meals[id];renderScreen();if(col){try{await col.doc(id).delete()}catch(e){setStatus('Échec de la suppression en ligne.')}}else lsPut()}
async function saveSet(){if(col){try{await col.doc('settings').set({target,ferr,diet,budget,pantry})}catch(e){}}else lsPut()}
function readSet(v){if(!v)return;if(v.target>0)target=v.target;ferr=v.ferr||0;if(['omni','vege','vegan'].includes(v.diet))diet=v.diet;if(typeof v.budget==='boolean')budget=v.budget;if(Array.isArray(v.pantry))pantry=v.pantry.filter(n=>byName[n])}
function local(msg){loaded=true;const s=lsGet();if(s){meals=s.meals||{};readSet(s)}setStatus(msg);renderScreen()}

// ---------- sauvegarde ----------
const backup=()=>JSON.stringify({app:'mon-fer',v:3,target,ferr,diet,budget,pantry,meals});
const bmsg=t=>{$('bmsg').textContent=t};
$('bcopy').onclick=async()=>{try{await navigator.clipboard.writeText(backup());bmsg('Copié.')}catch(e){$('bpaste').value=backup();$('bpaste').select();bmsg('Copie-la à la main.')}};
$('bdl').onclick=()=>{try{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([backup()],{type:'application/json'}));a.download='mon-fer-'+today()+'.json';document.body.appendChild(a);a.click();a.remove();bmsg('Fichier enregistré.')}catch(e){bmsg('Utilise « Copier ».')}};
if(window.claude)$('bdl').hidden=true;
async function restore(txt){let d;try{d=JSON.parse(txt)}catch(e){bmsg('Sauvegarde illisible.');return}
  if(!d||d.app!=='mon-fer'||typeof d.meals!=='object'){bmsg('Ce n’est pas une sauvegarde de Mon fer.');return}
  let n=0;for(const [k,m] of Object.entries(d.meals)){if(!m||!Array.isArray(m.items)||typeof m.date!=='string')continue;
    const clean={id:String(k),name:typeof m.name==='string'?m.name.slice(0,120):'',date:m.date.slice(0,10),type:TYPES.includes(m.type)?m.type:'Collation',ts:Number(m.ts)||Date.now(),
      photo:typeof m.photo==='string'&&/^data:image\/(jpeg|png|webp);base64,/.test(m.photo)?m.photo:'',
      items:m.items.filter(i=>i&&typeof i.n==='string').map(i=>({k:String(i.k||''),n:i.n.slice(0,80),fe:Number(i.fe)||0,h:Math.min(1,Math.max(0,Number(i.h)||0)),t:String(i.t||'').replace(/[^ci]/g,''),g:Math.max(0,Number(i.g)||0)}))};
    meals[clean.id]=clean;n++;if(col){try{await col.doc(clean.id).set(clean)}catch(e){}}}
  readSet({...d,target:Number(d.target),ferr:Number(d.ferr)});saveSet();if(!col)lsPut();loaded=true;renderScreen();
  bmsg(n+(n>1?' repas importés.':' repas importé.'));$('bpaste').value=''}
$('bimp').onclick=()=>restore($('bpaste').value.trim());
$('bfile').addEventListener('change',e=>{const f=e.target.files[0];if(f)f.text().then(restore);e.target.value=''});

// ---------- démarrage ----------
if(!window.claude&&'serviceWorker' in navigator&&location.protocol==='https:'){try{navigator.serviceWorker.register('sw.js').catch(()=>{})}catch(e){}}
go(location.hash.slice(1),false);
(async()=>{
  const timer=setTimeout(()=>{if(!loaded)local('Connexion lente : journal gardé sur cet appareil.')},10000);
  try{
    const db=await window.claude?.use?.('db');const user=await window.claude?.use?.('user');
    if(!db||!user){clearTimeout(timer);local(window.claude?'Journal gardé sur cet appareil.':'Journal enregistré sur cet appareil, utilisable hors ligne.');return}
    const id=await user.id();col=db.collection('data/users/'+id);
    col.onSnapshot(snap=>{clearTimeout(timer);const m={};for(const d of snap.docs){const v=d.data();if(d.id==='settings')readSet(v);else if(v&&Array.isArray(v.items))m[d.id]={...v,id:d.id}}
      if(snap.metadata?.fromCache&&!snap.docs.length&&!loaded)return;
      meals=m;loaded=true;setStatus('Journal synchronisé sur tes appareils.');renderScreen()},
      ()=>{clearTimeout(timer);col=null;local('Journal gardé sur cet appareil.')});
  }catch(e){clearTimeout(timer);col=null;local('Journal gardé sur cet appareil.')}
})();
}
