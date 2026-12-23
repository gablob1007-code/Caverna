'use strict';
const KEY='caverna-v1';
const VERSION=CavernaCore.SCHEMA_VERSION;
const STATS=[['strength','Força'],['endurance','Resistência'],['agility','Agilidade'],['dexterity','Destreza'],['intellect','Intelecto'],['discipline','Disciplina']];
const SECTIONS=[
 ['finance','Finanças','R$','Entradas, gastos e investimentos'],
 ['books','Biblioteca','▤','Livros e mangás'],
 ['media','Filmes e séries','▶','Sua lista para assistir'],
 ['health','Treinos e saúde','♡','Registros pessoais'],
 ['food','Alimentação','◉','Refeições e observações'],
 ['study','Estudos','✎','Aprendizado e cursos'],
 ['projects','Projetos pessoais','⌘','Ideias e próximos passos'],
 ['goals','Metas','◎','Objetivos de longo prazo'],
 ['hobbies','Hobbies','◇','Explore novos interesses'],
 ['habits','Hábitos','✓','Hábitos recorrentes'],
 ['routine','Rotina','▦','Calendário e planejamento']
];
const CHECKABLE=new Set(['tasks','goals','books','media','study','projects','habits']);
const LISTS=['tasks','notes','goals','finance','books','media','habits','study','projects','health','food','progress','xpLog','hobbies','investments','investmentMoves','accounts','transfers','wealthHistory','routinePlans','cardPayments','creditCards'];
const main=document.getElementById('main');
const escapeHTML=(s='')=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=(x)=>Number.isFinite(Number(x))?Number(x):0;
const DIFFICULTIES=[['10','Fácil',10,10],['20','Média',20,20],['40','Difícil',40,40]];
const statRound=v=>Math.round((num(v)+Number.EPSILON)*100)/100;
const clamp=v=>Math.max(0,Math.min(200,statRound(v)));
const statText=v=>statRound(v).toLocaleString('pt-BR',{maximumFractionDigits:2});
const ranks=['F','E','D','C','B','A','S'];
function rankOf(v){v=clamp(v);return ranks[v<100?0:Math.min(6,1+Math.floor((v-100)/20))];}
function nextRank(v){v=clamp(v);return v<100?100:Math.min(200,100+20*(Math.floor((v-100)/20)+1));}
function validTags(tags){return [...new Set(Array.isArray(tags)?tags:[])].filter(k=>STATS.some(([s])=>s===k));}
function splitPoints(tags,hundredths){
 const keys=validTags(tags);if(!keys.length)return {};
 const q=Math.floor(hundredths/keys.length),r=hundredths%keys.length;
 return Object.fromEntries(keys.map((k,i)=>[k,(q+(i<r?1:0))/100]));
}
function taskReward(t){
 const diff=DIFFICULTIES.find(d=>d[2]===num(t.xpReward||10))||(num(t.xpReward)===30?DIFFICULTIES[2]:DIFFICULTIES[0]);
 return {xp:t.legacyPaid?0:(num(t.xpReward)===30?30:diff[2]),stats:splitPoints(validTags(t.tags).slice(0,2),diff[3])};
}
function rewardContributions(d){
 const stats=Object.fromEntries(STATS.map(([k])=>[k,0]));let xp=0;const logs=[];
 function add(r,label,date,id,legacy=false,source='',hobbyId=''){
  if(!r)return;
  xp+=Math.max(0,num(r.xp));
  STATS.forEach(([k])=>{stats[k]+=Math.round(num(r.stats?.[k])*100);});
  if(num(r.xp)>0&&!legacy)logs.push({id,label,date,xp:num(r.xp),source,hobbyId});
 }
 d.tasks.filter(t=>t.done).forEach(t=>add(t.rpgAward,t.title,t.completedDate||t.date,t.id,t.rpgAward?.legacy,'task'));
 for(const h of d.hobbies){
   h.activities.filter(a=>a.done).forEach(a=>add(a.rpgAward,h.title+' · '+a.title,a.completedDate||h.date,a.id,false,'activity',h.id));
   const practices=d.tasks.filter(t=>t.done&&t.hobbyId===h.id);
   const count=Math.floor(practices.length/20);
   for(let i=1;i<=count;i++){
    const date=practices[practices.length-i*20]?.completedDate||'';
    add({xp:50,stats:{intellect:.5,discipline:.5}},h.title+' · Marco de '+i*20+' práticas',date,'milestone-'+h.id+'-'+i);
   }
 }
 return {xp,stats:Object.fromEntries(STATS.map(([k])=>[k,stats[k]/100])),logs};
}
function recalcRpg(d){
 const r=rewardContributions(d);
 d.xp=Math.max(0,Math.round(num(d.rpgBase.xp)+r.xp));
 d.currentStats={...d.currentStats,...Object.fromEntries(STATS.map(([k])=>[k,clamp(num(d.rpgBase.stats[k])+r.stats[k])]))};
 return r;
}
function initializeRpg(d,saved){
 if(!saved.rpgBase||typeof saved.rpgBase.stats!=='object'){
  let remaining=Math.max(0,num(d.xp));
  d.tasks=d.tasks.map(t=>{
   const record={...t,xpReward:[10,20,30,40].includes(num(t.xpReward))?num(t.xpReward):10,tags:validTags(t.tags).slice(0,2),hobbyId:''};
   if(t.done&&t.xpClaimed){
    const xp=Math.min(remaining,Math.max(0,num(t.xpReward||10)));remaining-=xp;
    record.rpgAward={xp,stats:{},legacy:true};
   }else if(t.xpClaimed){record.legacyPaid=true;}
   return record;
  });
  d.hobbies=d.hobbies.map(h=>({...h,activities:h.activities.map(a=>({...a,legacyPaid:!!a.rewardClaimed}))}));
  d.rpgBase={xp:remaining,stats:Object.fromEntries(STATS.map(([k])=>[k,d.currentStats[k]]))};
 }else{
  d.rpgBase={xp:Math.max(0,num(saved.rpgBase.xp)),stats:Object.fromEntries(STATS.map(([k])=>[k,statRound(saved.rpgBase.stats?.[k])]))};
  d.tasks=d.tasks.map(t=>({...t,tags:validTags(t.tags).slice(0,2)}));
 }
 recalcRpg(d);
}
function rpgChange(fn){
 const previous=JSON.stringify(data);
 fn();recalcRpg(data);
 if(!save()){data=JSON.parse(previous);render();return false;}
 render();return true;
}
function practiceCount(h){return data.tasks.filter(t=>t.done&&t.hobbyId===h.id).length;}
function practicePanel(h){
 const n=practiceCount(h),m=n%20;
 const pending=data.tasks.filter(t=>!t.done&&t.hobbyId===h.id);
 const completed=data.tasks.filter(t=>t.done&&t.hobbyId===h.id);
 const pendingList=[...pending,...completed].map(t=>`<div class="item"><input type="checkbox" data-check="tasks" data-id="${escapeHTML(t.id)}" aria-label="${t.done?'Desfazer':'Concluir'} ${escapeHTML(t.title)}" ${t.done?'checked':''}><div class="desc ${t.done?'done':''}"><strong>${escapeHTML(t.title)}</strong><small> ${num(t.xpReward)} XP${t.done?' · Concluída':' · Pendente'}</small></div><button class="secondary task-edit" data-open="edit-task" data-id="${escapeHTML(t.id)}">Editar</button></div>`).join('');
 return `<div class="panel"><div class="row between"><h3>Práticas do hobby</h3><strong class="rank-label">${n}</strong></div><div class="progressbar" role="progressbar" aria-label="Próximo marco de prática" aria-valuemin="0" aria-valuemax="20" aria-valuenow="${m}"><span style="width:${m*5}%"></span></div><p class="note">${m}/20 até o próximo marco · ${Math.floor(n/20)} marcos concluídos</p><p class="note">A cada 20 tarefas de prática concluídas: +50 XP, +0,5 Intelecto e +0,5 Disciplina.</p><div class="actions"><button class="primary" data-open="practice-task" data-id="${escapeHTML(h.id)}">+ Registrar prática</button></div>${pendingList?'<div class="practice-pending"><p class="note">Práticas registradas · desmarque para desfazer</p>'+pendingList+'</div>':''}</div>`;
}
function taskForm(t,hobby,scheduledDate=''){
 const editing=!!t,chosen=t?.tags||hobby?.tags?.slice(0,2)||[],hobbyId=t?.hobbyId||hobby?.id||'',value=t?.xpReward||10;
 const options=[...DIFFICULTIES];if(value===30)options.push(['30','Difícil (recompensa antiga)',30,40]);
 return `<form class="panel" data-form="task-rpg" data-id="${escapeHTML(t?.id||'')}"><label for="title">Descrição</label><input id="title" name="title" maxlength="140" required value="${escapeHTML(t?.title||(hobby?'Praticar '+hobby.title:''))}" placeholder="Ex.: Estudar 30 minutos"><label for="body">Observações (opcional)</label><textarea id="body" name="body" maxlength="1000">${escapeHTML(t?.body||'')}</textarea><label for="dueDate">Data programada (opcional)</label><input id="dueDate" name="dueDate" type="date" min="1900-01-01" max="2100-12-31" value="${escapeHTML(t?.dueDate||scheduledDate)}"><label for="xpReward">Dificuldade</label><select id="xpReward" name="xpReward">${options.map(([v,n,x,p])=>`<option value="${v}" ${num(v)===num(value)?'selected':''}>${n} · ${x} XP · ${statText(p/100)} ponto</option>`).join('')}</select><label>Quais atributos a tarefa desenvolve? (até 2)</label><div class="tags">${STATS.map(([k,n])=>`<label class="tag"><input type="checkbox" name="tags" value="${k}" data-task-tag ${chosen.includes(k)?'checked':''}>${n}</label>`).join('')}</div><p class="note">Com dois atributos, os pontos são divididos igualmente. Sem atributo selecionado, a tarefa gera apenas XP.</p>${data.hobbies.length?`<label for="hobbyId">Prática de hobby (opcional)</label><select id="hobbyId" name="hobbyId"><option value="">Nenhum</option>${data.hobbies.map(h=>`<option value="${escapeHTML(h.id)}" ${hobbyId===h.id?'selected':''}>${escapeHTML(h.title)}</option>`).join('')}</select>`:''}<div class="actions"><button class="primary" type="submit">${editing?'Salvar tarefa':'Adicionar tarefa'}</button></div></form>`;
}
function taskPage(){
 const row=t=>{
  const tags=validTags(t.tags).map(k=>STATS.find(x=>x[0]===k)[1]);
  const h=data.hobbies.find(x=>x.id===t.hobbyId);
  const p=taskReward(t);
  return `<div class="item"><input type="checkbox" aria-label="Concluir ${escapeHTML(t.title)}" data-check="tasks" data-id="${escapeHTML(t.id)}" ${t.done?'checked':''}><div class="desc ${t.done?'done':''}"><strong>${escapeHTML(t.title)}</strong>${t.body?`<p class="note hobby-note">${escapeHTML(t.body)}</p>`:''}<p class="note">${p.xp} XP${tags.length?' · '+tags.map((n,i)=>n+' +'+statText(Object.values(p.stats)[i]||0)).join(' · '):''}${h?' · '+escapeHTML(h.title):''}${t.dueDate?' · '+dayLabel(t.dueDate):''}</p>${t.createdBy==='atlas'?'<small>Criada pelo Atlas</small>':''}${t.completedDate&&t.done?`<small>Concluída em ${escapeHTML(t.completedDate)}</small>`:''}</div><button class="secondary task-edit" data-open="edit-task" data-id="${escapeHTML(t.id)}" aria-label="Editar tarefa">Editar</button><button class="danger" data-delete="tasks" data-id="${escapeHTML(t.id)}" aria-label="Excluir tarefa">✕</button></div>`;
 };
 const group=(a,msg)=>`<div class="panel">${a.map(row).join('')||'<p class="empty">'+msg+'</p>'}</div>`;
 const pending=data.tasks.filter(t=>!t.done&&!t.routineId),done=data.tasks.filter(t=>t.done&&!t.routineId);
 return back()+heading('Tarefas')+`<div class="actions"><button class="secondary" data-open="routine">Minha rotina e calendário</button><button class="secondary" data-open="new-routine" data-id="task">+ Recorrente</button></div>`+taskForm()+section('Pendentes',String(pending.length))+group(pending,'Nenhuma tarefa pendente.')+section('Concluídos',String(done.length))+group(done,'Nenhuma tarefa concluída.');
}

const uid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
const today=()=>new Date().toLocaleDateString('pt-BR');
const money=(v)=>num(v).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
function atlasAddress(value){
 const m=typeof value==='string'?value.trim().match(/^https:\/\/(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3}):53713\/?$/):null;
 if(!m)return '';
 const nums=m.slice(1).map(Number);
 if(nums.some((n,i)=>n>255||n<0||String(n)!==m[i+1]))return '';
 if(!(nums[0]===10||nums[0]===192&&nums[1]===168||nums[0]===172&&nums[1]>=16&&nums[1]<=31))return '';
 return 'https://'+nums.join('.')+':53713/';
}
function defaultData(){return {...Object.fromEntries(LISTS.map(k=>[k,[]])),xp:0,rpgBase:{xp:0,stats:Object.fromEntries(STATS.map(([k])=>[k,0]))},currentStats:Object.fromEntries(STATS.map(([k])=>[k,0])),settings:{theme:'gold',accent:'',name:'',splash:true,atlasUrl:''},corePermissions:CavernaCore.normalizePermissions(),schemaVersion:VERSION};}
function normalizeStats(old={}){
 return {...old,strength:clamp(old.strength),endurance:clamp(old.endurance??old.conditioning),agility:clamp(old.agility??old.speed),dexterity:clamp(old.dexterity),intellect:clamp(old.intellect??old.knowledge),discipline:clamp(old.discipline??old.focus??old.mindset)};
}
function normalize(saved={}){
 if(!saved||typeof saved!=='object'||Array.isArray(saved))throw new Error('Backup inválido.');
 const d={...defaultData(),...saved};
 for(const k of LISTS){d[k]=Array.isArray(d[k])?d[k].filter(x=>x&&typeof x==='object').map(x=>({...x,id:String(x.id||uid())})):[];}
 d.settings={...defaultData().settings,...(saved.settings||{})};
 d.corePermissions=CavernaCore.normalizePermissions(saved.corePermissions);
 d.settings.name=typeof d.settings.name==='string'?d.settings.name.slice(0,60):'';d.settings.atlasUrl=atlasAddress(d.settings.atlasUrl);
 d.currentStats=normalizeStats(saved.currentStats||{});
 d.progress=d.progress.map(x=>({...x,stats:normalizeStats(x.stats||{})}));
 d.hobbies=d.hobbies.map(h=>({...h,tags:Array.isArray(h.tags)?h.tags.filter(k=>STATS.some(([s])=>s===k)):[],activities:Array.isArray(h.activities)?h.activities.filter(a=>a&&typeof a==='object').map(a=>({...a,id:String(a.id||uid())})):[]}));
 // Old records have no account attribution. Preserve them as history, not cash movements.
 d.finance=d.finance.map(x=>({...x,accountId:x.accountId||'',category:x.category||'Outros'}));
 // Earlier versions pooled all card records. Keep their ledger together without changing any amount or cash movement.
 const oldPurchases=d.finance.filter(x=>x.type==='out'&&x.category==='Cartão de crédito');
 if([...oldPurchases,...d.cardPayments].some(x=>!d.creditCards.some(c=>c.id===x.cardId))){
  const previous={id:uid(),title:'Cartão anterior (identificar)'};
  d.creditCards.push(previous);
  for(const x of [...oldPurchases,...d.cardPayments])if(!d.creditCards.some(c=>c.id===x.cardId))x.cardId=previous.id;
 }
 d.investmentMoves=d.investmentMoves.map(x=>({...x,accountId:x.accountId||'',destination:x.destination||(x.accountId?'account':'historical')}));
 d.routinePlans=d.routinePlans.map(p=>{
   const record={...p,tags:validTags(p.tags).slice(0,2)};
   if(p.endDate&&!p.closedOn&&validDate(p.endDate)){
    record.closedOn=p.endDate;
    record.endDate=new Date(Date.parse(p.endDate+'T00:00:00Z')-86400000).toISOString().slice(0,10);
   }
   return record;
 });
 d.xp=Math.max(0,num(d.xp));initializeRpg(d,saved);d.schemaVersion=VERSION;return d;
}
let data, loadError=false, lastStored=null;
try{
 const raw=localStorage.getItem(KEY);lastStored=raw;
 data=raw==null?defaultData():normalize(CavernaCore.validateDataset(JSON.parse(raw)));
}catch(e){data=defaultData();loadError=true;}
let pendingRestore=null;
function save(){
 if(loadError){notify('Não foi possível abrir os dados anteriores. Exporte ou restaure um backup antes de salvar.');return false;}
 try{const raw=JSON.stringify(data);localStorage.setItem(KEY,raw);lastStored=raw;return true;}catch(e){notify('Armazenamento cheio ou indisponível. Exporte um backup.');return false;}
}
let timer;
function notify(msg){document.getElementById('toast').textContent=msg;clearTimeout(timer);timer=setTimeout(()=>document.getElementById('toast').textContent='',3500);}
function safeImage(s){return typeof s==='string'&&/^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(s)?s:'';}
const themes={gold:{bg:'#0c0c0d',panel:'#171717',panel2:'#20201f',line:'#35322b',text:'#eee8db',muted:'#aaa69d',accent:'#c5af86',accent2:'#78684b','accent-bg':'#29251d'},violet:{bg:'#101114',panel:'#191b20',panel2:'#20232a',line:'#33303d',text:'#f1f2f4',muted:'#a4a3b0',accent:'#b6a0ff',accent2:'#7561ac','accent-bg':'#292338'}};
function applyTheme(){
 const t=themes[data.settings.theme]||themes.gold;
 for(const [k,v] of Object.entries(t))document.documentElement.style.setProperty('--'+k,v);
 if(/^#[0-9a-f]{6}$/i.test(data.settings.accent||'')){
   document.documentElement.style.setProperty('--accent',data.settings.accent);
 }
 document.querySelector('meta[name=theme-color]').content=t.bg;
}
function level(){return {xp:Math.floor(data.xp),level:Math.floor(data.xp/100)+1,into:data.xp%100,next:100-data.xp%100};}
function levelPanel(){const l=level();return `<div class="panel"><div class="row between"><div><div class="eyebrow">Nível ${l.level}</div><div class="stat">${l.xp} XP</div></div><small>${l.next} XP para<br>o próximo nível</small></div><div class="progressbar" role="progressbar" aria-label="Experiência" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${l.into}"><span style="width:${l.into}%"></span></div></div>`;}
function radarScale(stats){
 const peak=Math.max(0,...STATS.map(([k])=>clamp(stats[k])));
 return [10,50,100,200].find(limit=>peak<limit)||200;
}
function radar(){
 const cx=180,cy=130,r=82;
 const point=(i,f)=>{let a=(i*60-90)*Math.PI/180;return [cx+Math.cos(a)*r*f,cy+Math.sin(a)*r*f];};
 const pts=(f)=>STATS.map((_,i)=>point(i,f).map(n=>n.toFixed(1)).join(',')).join(' ');
 const scale=radarScale(data.currentStats);
 const values=STATS.map(([k],i)=>point(i,clamp(data.currentStats[k])/scale));
 const title='Escala de 0 a '+scale+'. '+STATS.map(([k,n])=>n+': '+statText(clamp(data.currentStats[k]))+' · Rank '+rankOf(data.currentStats[k])).join(', ');
 return `<svg class="radar" viewBox="0 0 360 260" role="img" aria-label="${escapeHTML(title)}"><title>${escapeHTML(title)}</title>${[.25,.5,.75,1].map(f=>`<polygon class="gridline" points="${pts(f)}"/>`).join('')}${STATS.map((_,i)=>{let [x,y]=point(i,1);return `<line class="axis" x1="${cx}" y1="${cy}" x2="${x}" y2="${y}"/>`;}).join('')}<polygon class="shape" points="${values.map(p=>p.join(',')).join(' ')}"/>${values.map(([x,y])=>`<circle class="dot" cx="${x}" cy="${y}" r="3"/>`).join('')}${STATS.map(([k,n],i)=>{let [x,y]=point(i,1.23);return `<text x="${x}" y="${y-2}" text-anchor="middle">${n}<tspan x="${x}" dy="14" fill="var(--accent)">${statText(clamp(data.currentStats[k]))} · ${rankOf(data.currentStats[k])}</tspan></text>`;}).join('')}</svg><div class="radar-scale"><span>Escala visual: 0–${scale}</span><small>Os pontos reais não mudam com a escala.</small></div>`;
}
const back=()=>'<button class="back" data-back>← Voltar</button>';
const heading=(x)=>`<h2>${x}</h2>`;
const section=(t,sub='')=>`<div class="section-title"><h3>${t}</h3>${sub?'<small>'+sub+'</small>':''}</div>`;
const tile=([id,n,ic,d])=>`<button class="tile" data-open="${id}"><span class="glyph" aria-hidden="true">${ic}</span><strong>${n}</strong><small>${d}</small></button>`;
function home(){
 const name=data.settings.name.trim();
 return `<section class="hero"><h2>${name?'Bem-vindo, '+escapeHTML(name)+'.':'Bem-vindo à Caverna.'}</h2><p>Disciplina. Evolução. Liberdade.</p></section>
 <div class="dashboard"><div class="panel"><div class="row between"><h3>Minha evolução</h3><button class="secondary" data-open="progress">Ficha →</button></div>${radar()}<small>Atributos pessoais · Rank F a S</small></div><div>${levelPanel()}<div class="grid"><button class="tile" data-open="tasks"><div class="stat">${data.tasks.filter(x=>!x.done&&!x.routineId).length}</div><small>Tarefas pendentes</small></button><button class="tile" data-open="hobbies"><div class="stat">${data.hobbies.length}</div><small>Hobbies</small></button></div></div></div>
 ${homeRoutine()}${section('Acesso rápido')}<div class="grid area-grid">${SECTIONS.filter(s=>['study','projects','hobbies','health','finance','books'].includes(s[0])).map(tile).join('')}</div><div class="actions"><button class="secondary wide" data-open="menu">Ver todas as áreas →</button></div>`;
}
function menu(){return back()+heading('Meu espaço')+`<p class="intro">Todas as áreas do seu espaço pessoal.</p><button class="tile wide" data-open="progress"><span class="glyph">◇</span><strong>Ficha de personagem</strong><small>Nível, atributos e evolução</small></button>`+section('Minhas áreas')+`<div class="grid area-grid">${SECTIONS.map(tile).join('')}</div>`;}
// Personal areas share the same record lifecycle, with fields tailored to each area.
const AREAS={
 health:{title:'Treinos e saúde',singular:'registro',add:'Registrar atividade',name:'Atividade ou registro',hint:'Caminhada, treino, consulta...',body:'Observações e como me senti',fields:[
  {key:'kind',label:'Tipo de registro',choices:['Treino','Atividade física','Saúde','Outro']},
  {key:'minutes',label:'Duração em minutos (opcional)',type:'number',max:1440}
 ]},
 food:{title:'Alimentação',singular:'refeição',add:'Registrar refeição',name:'O que comi',hint:'Descrição da refeição',body:'Observações',fields:[
  {key:'kind',label:'Refeição',choices:['Café da manhã','Almoço','Lanche','Jantar','Ceia','Outra']},
  {key:'time',label:'Horário (opcional)',type:'time'}
 ]},
 study:{title:'Estudos',singular:'estudo',add:'Novo estudo',name:'Curso, assunto ou disciplina',hint:'Fotogrametria, inglês...',body:'Anotações',track:true,fields:[
  {key:'kind',label:'Tipo de estudo',choices:['Curso','Disciplina','Leitura','Prática','Outro']},
  {key:'minutes',label:'Minutos de estudo registrados (opcional)',type:'number',max:999999},
  {key:'progressDetail',label:'Progresso atual (opcional)',hint:'Módulo 2 de 8'},
  {key:'nextStep',label:'Próximo passo (opcional)',hint:'Revisar a aula'}
 ]},
 books:{title:'Biblioteca',singular:'leitura',add:'Nova leitura',name:'Título',hint:'Nome do livro ou mangá',body:'Anotações sobre a leitura',track:true,fields:[
  {key:'kind',label:'Formato',choices:['Livro','Mangá','Manhwa','HQ','Outro']},
  {key:'creator',label:'Autor (opcional)'},
  {key:'progressDetail',label:'Progresso de leitura (opcional)',hint:'Capítulo 15 ou página 80 de 200'}
 ]},
 media:{title:'Filmes e séries',singular:'título',add:'Adicionar título',name:'Título',hint:'Nome do filme ou série',body:'Anotações',track:true,fields:[
  {key:'kind',label:'Formato',choices:['Filme','Série','Anime','Documentário','Outro']},
  {key:'progressDetail',label:'Progresso (opcional)',hint:'Temporada 1, episódio 4'}
 ]},
 projects:{title:'Projetos pessoais',singular:'projeto',add:'Novo projeto',name:'Nome do projeto',hint:'Nome da ideia ou projeto',body:'Descrição do projeto',track:true,fields:[
  {key:'category',label:'Área (opcional)',hint:'Tecnologia, trabalho...'},
  {key:'targetDate',label:'Prazo (opcional)',type:'date'},
  {key:'progressDetail',label:'Progresso (opcional)',hint:'Etapa 2 de 5'},
  {key:'nextStep',label:'Próxima ação (opcional)',hint:'O que fazer a seguir'}
 ]},
 goals:{title:'Metas',singular:'meta',add:'Nova meta',name:'Objetivo',hint:'O que quero alcançar',body:'Motivação ou detalhes',track:true,fields:[
  {key:'category',label:'Área (opcional)',hint:'Pessoal, profissional...'},
  {key:'targetDate',label:'Prazo (opcional)',type:'date'},
  {key:'progressDetail',label:'Progresso (opcional)',hint:'Etapa alcançada ou percentual'},
  {key:'nextStep',label:'Próximo passo (opcional)'}
 ]},
 notes:{title:'Notas e diário',singular:'nota',add:'Nova nota',name:'Título',hint:'Uma ideia...',body:'Anotação',fields:[]},
 habits:{title:'Hábitos anteriores',singular:'registro',add:'Novo registro antigo',name:'Descrição',hint:'Registro anterior à rotina',body:'Observações',track:true,fields:[]}
};
const AREA_STATUS={planned:'A começar',active:'Em andamento',done:'Concluído'};
const areaStatus=x=>x.done?'done':x.status==='active'?'active':'planned';
function storedAreaDate(x){
 if(validDate(x?.dateISO))return x.dateISO;
 if(validDate(x?.date))return x.date;
 const m=/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(x?.date||'');
 const iso=m?m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0'):'';
 return validDate(iso)?iso:'';
}
function areaStatusRecord(record,status,old){
 record.status=status;record.done=status==='done';
 if(record.done){
  record.statusBeforeDone=old?.done?(old.statusBeforeDone||'active'):areaStatus(old||{});
  record.completedDate=old?.done?(old.completedDate||''):today();
  if(old?.done&&old.completedISO)record.completedISO=old.completedISO;
  else if(!old?.done)record.completedISO=localDate();
 }else{
  record.completedDate='';record.completedISO='';record.statusBeforeDone='';
 }
 return record;
}
function areaField(f,x){
 const val=x?.[f.key]??'',label=`<label for="area-${f.key}">${f.label}</label>`;
 if(f.choices){
  const choices=val&&!f.choices.includes(val)?[...f.choices,val]:f.choices;
  return label+`<select id="area-${f.key}" name="${f.key}"><option value="">Não informado</option>${choices.map(c=>`<option value="${escapeHTML(c)}" ${c===val?'selected':''}>${escapeHTML(c)}</option>`).join('')}</select>`;
 }
 const type=f.type||'text',attrs=type==='number'?`min="0" max="${f.max}" step="1" inputmode="numeric"`:type==='text'?`maxlength="160" placeholder="${escapeHTML(f.hint||'')}"`:'';
 return label+`<input id="area-${f.key}" name="${f.key}" type="${type}" value="${escapeHTML(val)}" ${attrs}>`;
}
function areaForm(k,x){
 const a=AREAS[k];if(!a)return home();
 const status=areaStatus(x||{});
 return back()+heading(x?'Editar '+a.singular:a.add)+`<form class="panel area-form" data-form="area-record" data-area="${k}" data-id="${safeId(x?.id)}"><label for="title">${a.name}</label><input id="title" name="title" required maxlength="140" placeholder="${escapeHTML(a.hint)}" value="${escapeHTML(x?.title||'')}"><label for="area-date">Data do registro</label><input type="date" id="area-date" name="dateISO" value="${storedAreaDate(x)||localDate()}" required>${a.track?`<label for="area-status">Situação</label><select name="status" id="area-status">${Object.entries(AREA_STATUS).map(([v,n])=>`<option value="${v}" ${status===v?'selected':''}>${n}</option>`).join('')}</select>`:''}${a.fields.map(f=>areaField(f,x)).join('')}<label for="body">${a.body} (opcional)</label><textarea id="body" name="body" placeholder="Escreva aqui...">${escapeHTML(x?.body||'')}</textarea><div class="actions"><button class="primary" type="submit">${x?'Salvar edição':'Salvar registro'}</button></div></form>`;
}
function areaDetails(k,x){
 const a=AREAS[k],out=[];
 for(const f of a.fields){
  const val=x[f.key];if(val===undefined||val===null||val==='')continue;
  const label=f.key==='kind'||f.key==='category'?'':f.key==='creator'?'Autor: ':f.key==='minutes'?'':f.key==='progressDetail'?'Progresso: ':f.key==='nextStep'?'Próximo: ':f.key==='targetDate'?'Prazo: ':f.key==='time'?'Horário: ':'';
  const value=f.key==='minutes'?num(val)+' min':f.type==='date'?dateLabel(val):String(val);
  out.push(`<span class="area-detail">${escapeHTML(label+value)}</span>`);
 }
 return out.join('');
}
function areaRow(k,x){
 const status=areaStatus(x),a=AREAS[k],date=storedAreaDate(x);
 return `<article class="area-record"><div class="row area-record-top">${a.track?`<input type="checkbox" data-check="${k}" data-id="${safeId(x.id)}" aria-label="${x.done?'Reabrir':'Concluir'} ${escapeHTML(x.title)}" ${x.done?'checked':''}>`:''}<div class="grow area-title"><strong class="${x.done?'area-done':''}">${escapeHTML(x.title||'Sem título')}</strong><div class="note">${escapeHTML(date?dateLabel(date):x.date||'Sem data')}${a.track?' · '+AREA_STATUS[status]:''}${x.createdBy==='atlas'?' · Criada pelo Atlas':''}${a.track&&x.done&&x.completedDate?' · '+escapeHTML(x.completedDate):''}</div></div><div class="area-record-actions">${editBtn('edit-area',k+':'+x.id)}${removeBtn(k,x.id)}</div></div><div class="area-details">${areaDetails(k,x)}</div>${x.body?`<p class="note hobby-note area-record-body">${escapeHTML(x.body)}</p>`:''}</article>`;
}
function areaCounts(k,arr){
 const a=AREAS[k];
 if(a.track){
  const done=arr.filter(x=>x.done).length,active=arr.filter(x=>!x.done&&areaStatus(x)==='active').length;
  return `<div class="panel area-summary"><div><small>Pendentes</small><strong>${arr.length-done}</strong></div><div><small>Em andamento</small><strong>${active}</strong></div><div><small>Concluídos</small><strong>${done}</strong></div></div>`;
 }
 if(k==='health'||k==='food'){
  const date=localDate(),start=shiftDay(date,-6),week=arr.filter(x=>{const day=storedAreaDate(x);return day&&day>=start&&day<=date;}),todayCount=week.filter(x=>storedAreaDate(x)===date).length;
  return `<div class="panel area-summary"><div><small>Hoje</small><strong>${todayCount}</strong></div><div><small>Últimos 7 dias</small><strong>${week.length}</strong></div>${k==='health'?`<div><small>Minutos em 7 dias</small><strong>${week.reduce((sum,x)=>sum+Math.max(0,num(x.minutes)),0)}</strong></div>`:''}</div>`;
 }
 return '';
}
function areaPage(k){
 const a=AREAS[k];if(!a)return home();
 const arr=data[k]||[],sort=rows=>[...rows].sort((x,y)=>storedAreaDate(y).localeCompare(storedAreaDate(x)));
 const group=(rows,msg)=>`<div class="panel area-list">${rows.length?sort(rows).map(x=>areaRow(k,x)).join(''):`<p class="empty">${msg}</p>`}</div>`;
 const pending=arr.filter(x=>!x.done),completed=arr.filter(x=>x.done);
 return back()+heading(a.title)+areaCounts(k,arr)+`<button class="primary wide area-add" data-open="new-area" data-id="${k}">+ ${a.add}</button>`+
 (a.track?section('Pendentes',String(pending.length))+group(pending,'Nenhum registro pendente.')+section('Concluídos',String(completed.length))+group(completed,'Nenhum registro concluído.'):section('Histórico',String(arr.length))+group(arr,'Ainda não há registros.'));
}
function resolveAreaEdit(id){
 const i=id.indexOf(':'),k=id.slice(0,i),recordId=id.slice(i+1);
 if(!Object.hasOwn(AREAS,k))return home();
 const x=data[k].find(x=>x.id===recordId);
 return x?areaForm(k,x):areaPage(k);
}
const ASSET_TYPES=['FII','Ações','Renda fixa','ETF','BDR','Criptomoedas','Outros'];
const UNIT_TYPES=new Set(['FII','Ações','ETF','BDR','Criptomoedas']);
const MOVE_LABELS={buy:'Aporte / compra',income:'Rendimento recebido',sell:'Resgate / venda'};
const cents=v=>Math.round(num(v)*100);
const totalMoney=(items)=>items.reduce((s,x)=>s+cents(x.amount),0)/100;
const units=v=>Math.round(num(v)*1e8)/1e8;
const formatUnits=v=>units(v).toLocaleString('pt-BR',{maximumFractionDigits:8});
const localDate=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};
const dateLabel=s=>/^\d{4}-\d{2}-\d{2}$/.test(s||'')?s.split('-').reverse().join('/'):s||'';
const dateField=()=>`<label for="date">Data</label><input id="date" name="date" type="date" value="${localDate()}" required>`;
const noteField=()=>'<label for="body">Observação (opcional)</label><textarea id="body" name="body" maxlength="500" placeholder="Detalhes do registro..."></textarea>';
const amountField=(label='Valor (R$)')=>`<label for="amount">${label}</label><input id="amount" name="amount" type="number" min="0.01" max="999999999.99" step=".01" inputmode="decimal" required placeholder="0,00">`;
function validAmount(v){const n=Number(v);return Number.isFinite(n)&&n>=.01&&n<=999999999.99&&Math.abs(n*100-cents(n))<.0001;}
function validDate(v){return typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;}
function movementTotals(items){
 return {buy:totalMoney(items.filter(x=>x.kind==='buy')),sell:totalMoney(items.filter(x=>x.kind==='sell')),income:totalMoney(items.filter(x=>x.kind==='income')),quantity:units(items.reduce((s,x)=>s+(x.kind==='buy'?num(x.quantity):x.kind==='sell'?-num(x.quantity):0),0))};
}
const accountName=id=>data.accounts.find(x=>x.id===id)?.title||'Histórico / sem conta';
const safeId=id=>escapeHTML(id||'');
const CARD_CATEGORY='Cartão de crédito';
const isCard=x=>x.type==='out'&&x.category===CARD_CATEGORY;
const ownCategories={in:['Salário','Renda extra','Presente','Outros'],out:['Alimentação','Transporte','Saúde','Moradia','Lazer','Educação','Contas',CARD_CATEGORY,'Outros']};
const options=(arr,val)=>arr.map(x=>`<option ${x===val?'selected':''}>${escapeHTML(x)}</option>`).join('');
const accountField=(name='accountId',label='Conta',val='',historical=false)=>`<label for="${name}">${label}</label><select name="${name}" id="${name}" required><option value="" ${!val?'selected':''}>${historical?'Sem conta (histórico)':'Selecione uma conta'}</option>${data.accounts.map(a=>`<option value="${safeId(a.id)}" ${val===a.id?'selected':''}>${escapeHTML(a.title)}</option>`).join('')}</select>`.replace(historical?' required':'__never__','');
function cardTotals(finance=data.finance,payments=data.cardPayments){
 const purchases=totalMoney(finance.filter(isCard)),paid=totalMoney(payments);
 return {purchases,paid,due:(cents(purchases)-cents(paid))/100};
}
const cardName=id=>data.creditCards.find(x=>x.id===id)?.title||'Cartão sem identificação';
const cardField=(val='',label='Cartão / banco emissor',disabled=false)=>`<label for="cardId">${label}</label><select id="cardId" name="cardId" required ${disabled?'disabled':''}><option value="" ${!val?'selected':''}>Selecione um cartão</option>${data.creditCards.map(c=>`<option value="${safeId(c.id)}" ${val===c.id?'selected':''}>${escapeHTML(c.title)}</option>`).join('')}</select>`;
function totalsForCard(id,finance=data.finance,payments=data.cardPayments){
 return cardTotals(finance.filter(x=>x.cardId===id),payments.filter(x=>x.cardId===id));
}
function validCardLedger(finance,payments){
 return data.creditCards.every(c=>totalsForCard(c.id,finance,payments).due>=0);
}
const cashEffect=x=>x.destination==='account'?(x.kind==='buy'?-cents(x.amount):cents(x.amount)):0;
function balance(a){
 let v=cents(a.opening);
 for(const x of data.finance)if(x.accountId===a.id&&!isCard(x))v+=(x.type==='in'?1:-1)*cents(x.amount);
 for(const x of data.cardPayments)if(x.accountId===a.id)v-=cents(x.amount);
 for(const x of data.transfers){if(x.from===a.id)v-=cents(x.amount);if(x.to===a.id)v+=cents(x.amount);}
 for(const x of data.investmentMoves)if(x.accountId===a.id)v+=cashEffect(x);
 return v/100;
}
function assetLedger(a){
 return data.investmentMoves.filter(x=>x.assetId===a.id).reduce((v,x)=>v+(x.kind==='buy'?cents(x.amount):x.kind==='sell'?-cents(x.amount):x.destination==='retained'?cents(x.amount):0),0)/100;
}
const assetValue=a=>(cents(assetLedger(a))+cents(a.adjustment))/100;
function financeSummary(){
 const incoming=totalMoney(data.finance.filter(x=>x.type==='in')),outgoing=totalMoney(data.finance.filter(x=>x.type!=='in'));
 const m=movementTotals(data.investmentMoves);
 const cash=data.accounts.reduce((v,a)=>v+cents(balance(a)),0)/100;
 const invested=data.investments.reduce((v,a)=>v+cents(assetValue(a)),0)/100;
 const third=data.accounts.concat(data.investments).reduce((v,a)=>v+cents(a.thirdParty),0)/100;
 const card=cardTotals().due;
 return {incoming,outgoing,...m,cash,invested,third,card,own:(cents(cash)+cents(invested)-cents(third)-cents(card))/100};
}
const finValue=(label,value,cls='')=>`<div class="fin-value"><small>${label}</small><strong class="${cls}">${money(value)}</strong></div>`;
const editBtn=(page,id)=>`<button class="secondary fin-edit" data-open="${page}" data-id="${safeId(id)}">Editar</button>`;
const removeBtn=(k,id)=>`<button class="danger" data-delete="${k}" data-id="${safeId(id)}" aria-label="Excluir">✕</button>`;
const valueField=(name,label,value=0)=>`<label for="${name}">${label}</label><input id="${name}" name="${name}" type="number" step=".01" min="0" max="999999999.99" inputmode="decimal" required value="${num(value).toFixed(2)}">`;
const summaryTile=(name,page,body)=>`<button class="tile wide" data-open="${page}"><strong>${name}</strong><small>${body}</small></button>`;
function finance(){
 const s=financeSummary(),old=data.finance.some(x=>!x.accountId&&!isCard(x))||data.investmentMoves.some(x=>x.destination==='historical');
 return back()+heading('Finanças')+`<div class="panel fin-balance"><small>Saldo disponível em contas cadastradas</small><div class="row card-balance-row"><div class="stat">${money(s.cash)}</div><button class="card-debt-button" data-open="cards" aria-label="Ver cartões a pagar"><strong class="fin-negative">${s.card>0?'(−'+money(s.card)+')':money(0)}</strong><small>Cartões a pagar →</small></button></div><div class="fin-summary">${finValue('Investimentos (valor registrado)',s.invested)}${finValue(s.card>0?'Patrimônio próprio líquido':'Patrimônio próprio registrado',s.own)}${finValue('Dinheiro de terceiros',s.third)}${finValue('Total sob controle',s.cash+s.invested)}</div></div>
 ${old?'<div class="panel"><strong>Seus registros anteriores foram mantidos.</strong><p class="note">Eles não alteram as contas automaticamente. Cadastre os saldos que possui hoje e confira o valor das aplicações. Vincule um registro antigo a uma conta apenas se não estiver incluído no saldo inicial.</p></div>':''}
 <button class="tile wide" data-open="accounts"><div class="row between"><div><strong>Minhas contas</strong><small>${data.accounts.length} cadastradas · bancos e dinheiro</small></div><span class="fin-arrow">→</span></div></button>
 <div class="grid fin-nav" style="margin-top:10px"><button class="tile fin-tile" data-open="finance-in"><span class="glyph">↗</span><strong>Entradas</strong><span class="fin-total fin-positive">${money(s.incoming)}</span><small>Histórico</small></button><button class="tile fin-tile" data-open="finance-out"><span class="glyph">↘</span><strong>Gastos</strong><span class="fin-total fin-negative">${money(s.outgoing)}</span><small>Histórico</small></button>
 ${summaryTile('Cartão de crédito','cards',data.creditCards.length+' cartão(ões) · faturas e pagamentos')}${summaryTile('Transferências','transfers','Entre minhas contas')}${summaryTile('Resumo mensal','finance-month','Entradas, gastos e categorias')}</div>
 <button class="tile fin-invest-tile wide" data-open="investments"><div class="row"><span class="glyph">◇</span><div class="grow"><strong>Investimentos</strong><small>${data.investments.length} ativos cadastrados</small></div><span class="fin-arrow">→</span></div><div class="fin-summary">${finValue('Valor registrado',s.invested)}${finValue('Rendimentos registrados',s.income,'fin-positive')}</div></button>
 ${summaryTile('Evolução patrimonial','wealth','Histórico de saldos próprios registrados')}`;
}
function accounts(){
 return back()+heading('Minhas contas')+`<div class="panel fin-balance"><small>Saldo disponível total</small><div class="stat">${money(financeSummary().cash)}</div><p class="note">Some somente o dinheiro disponível, sem repetir o que está na carteira de investimentos.</p></div><button class="primary wide" data-open="account-form">+ Cadastrar conta</button>`+section('Contas')+`<div class="panel">${data.accounts.map(a=>`<div class="history"><div class="row between"><div class="grow"><strong>${escapeHTML(a.title)}</strong><p class="stat">${money(balance(a))}</p><small>De terceiros: ${money(a.thirdParty)}</small></div>${editBtn('account-form',a.id)}${removeBtn('accounts',a.id)}</div></div>`).join('')||'<p class="empty">Cadastre Nubank, Mercado Pago, dinheiro ou outra conta.</p>'}</div>`;
}
function accountForm(a){
 return back()+heading(a?'Editar conta':'Cadastrar conta')+`<form class="panel" data-form="account" data-id="${safeId(a?.id)}"><label for="title">Nome da conta</label><input id="title" name="title" required maxlength="80" placeholder="Nubank, Mercado Pago, dinheiro..." value="${escapeHTML(a?.title||'')}">${valueField('opening','Saldo inicial disponível (R$)',a?.opening)}<p class="note">Ao cadastrar, informe o dinheiro disponível hoje. Depois os lançamentos vinculados alteram o saldo. Editar o saldo inicial não apaga esses lançamentos.</p>${valueField('thirdParty','Valor reservado de terceiros (R$)',a?.thirdParty)}<p class="note">Informe somente o principal de terceiros que permanece nesta conta. Atualize esse valor se o principal for movimentado. Não o repita nos investimentos.</p><div class="actions"><button class="primary">Salvar conta</button></div></form>`;
}
function cardForm(c){
 return back()+heading(c?'Editar cartão':'Cadastrar cartão')+`<form class="panel" data-form="credit-card" data-id="${safeId(c?.id)}"><label for="title">Banco ou nome do cartão</label><input id="title" name="title" required maxlength="80" placeholder="Nubank, Mercado Pago..." value="${escapeHTML(c?.title||'')}"><p class="note">Você pode cadastrar mais de um cartão, mesmo de bancos onde não guarda dinheiro. Não precisamos de número, senha ou limite do cartão.</p><div class="actions"><button class="primary">Salvar cartão</button></div></form>`;
}
function cardPage(record){
 const s=cardTotals(),arr=data.cardPayments;
 const rows=arr.map(x=>`<div class="history"><div class="row between"><div class="grow"><strong>${escapeHTML(cardName(x.cardId))}</strong><p class="note">${escapeHTML(dateLabel(x.date))} · Pago com ${escapeHTML(accountName(x.accountId))}</p>${x.body?`<p class="note hobby-note">${escapeHTML(x.body)}</p>`:''}</div><strong>${money(x.amount)}</strong></div><div class="actions">${editBtn('edit-card-payment',x.id)}${removeBtn('cardPayments',x.id)}</div></div>`).join('');
 const cards=data.creditCards.map(c=>{
  const due=totalsForCard(c.id).due;
  return `<div class="history"><div class="row between"><div class="grow"><strong>${escapeHTML(c.title)}</strong><p class="note">A pagar</p><strong class="${due>0?'fin-negative':''}">${due>0?'−':''}${money(due)}</strong></div><div class="actions">${editBtn('card-form',c.id)}${removeBtn('creditCards',c.id)}</div></div></div>`;
 }).join('');
 return back()+heading(record?'Editar pagamento':'Cartão de crédito')+`<div class="panel fin-balance"><small>Total dos cartões a pagar</small><div class="stat fin-negative">${s.due>0?'−'+money(s.due):money(0)}</div><div class="fin-summary">${finValue('Compras registradas',s.purchases)}${finValue('Pagamentos registrados',s.paid)}</div><p class="note">O total reúne todos os cartões. O saldo da conta só muda no pagamento da fatura.</p></div>`+
 (record?'':section('Meus cartões',String(data.creditCards.length))+`<div class="panel">${cards||'<p class="empty">Nenhum cartão cadastrado.</p>'}<div class="actions"><button class="secondary" data-open="card-form">+ Cadastrar cartão</button></div></div>`)+
 (data.accounts.length&&(s.due>0||record)?`<form class="panel" data-form="card-payment" data-id="${safeId(record?.id)}"><h3>${record?'Editar pagamento':'Registrar pagamento da fatura'}</h3>${cardField(record?.cardId||'','Fatura de qual cartão?')}${accountField('accountId','Conta usada para pagar',record?.accountId)}<button class="secondary fin-inline-add" type="button" data-open="account-form">+ Cadastrar outra conta</button>${amountField('Valor pago (R$)').replace('placeholder="0,00"',`value="${record?num(record.amount):''}" placeholder="0,00"`)}${dateField().replace(localDate(),escapeHTML(record?.date||localDate()))}${noteField().replace('</textarea>',escapeHTML(record?.body||'')+'</textarea>')}<p class="note">O valor será descontado da conta escolhida e da dívida daquele cartão. Não registre o pagamento novamente como gasto.</p><div class="actions"><button class="primary" type="submit">Salvar pagamento</button></div></form>`:s.due>0?'<div class="panel"><p>Cadastre uma conta para registrar o pagamento da fatura.</p><button class="secondary" data-open="account-form">+ Cadastrar conta</button></div>':'<div class="panel"><p class="note">Nenhum valor pendente de pagamento.</p></div>')+
 (record?'':`<button class="secondary wide" data-open="finance-out">Registrar ou editar compras</button>`+section('Histórico de pagamentos',String(arr.length))+`<div class="panel">${rows||'<p class="empty">Nenhum pagamento registrado.</p>'}</div>`);
}

function financeList(type,record){
 const isIn=type==='in',title=isIn?'Entradas':'Gastos',arr=data.finance.filter(x=>x.type===type),card=!!record&&isCard(record);
 const list=arr.map(x=>`<div class="history"><div class="row between"><div class="grow"><strong>${escapeHTML(x.title)}</strong><div class="note">${escapeHTML(dateLabel(x.date))} · ${escapeHTML(x.category)} · ${escapeHTML(isCard(x)?cardName(x.cardId):accountName(x.accountId))}</div></div><strong class="${isIn?'fin-positive':'fin-negative'}">${isIn?'+':'−'}${money(x.amount)}</strong></div>${x.body?`<p class="note hobby-note">${escapeHTML(x.body)}</p>`:''}<div class="actions">${editBtn('edit-finance',x.id)}${removeBtn('finance',x.id)}</div></div>`).join('');
 return back()+heading(record?'Editar movimentação':title)+(!record?`<div class="panel"><small>Total histórico</small><div class="stat">${money(totalMoney(arr))}</div></div>`:'')+`${!data.accounts.length&&!record?'<div class="panel"><p>Cadastre uma conta para entradas e gastos pagos à vista. Compras no cartão não exigem conta bancária.</p><button class="secondary" data-open="account-form">Cadastrar conta</button></div>':''}<form class="panel" data-form="finance" data-type="${type}" data-id="${safeId(record?.id)}"><label for="title">Descrição</label><input id="title" name="title" required maxlength="140" placeholder="${isIn?'Salário':'Mercado'}" value="${escapeHTML(record?.title||'')}">${amountField().replace('placeholder="0,00"',`value="${record?num(record.amount):''}" placeholder="0,00"`)}<label for="category">Categoria</label><select id="category" name="category" data-fin-category>${options(ownCategories[type],record?.category||'Outros')}</select><div id="fin-account-field" ${card?'hidden':''}>${card?accountField('accountId','Conta','',true).replace('<select ','<select disabled '):accountField('accountId','Conta',record?.accountId,!!record)}<button class="secondary fin-inline-add" type="button" data-open="account-form">+ Cadastrar outra conta</button></div>${isIn?'':`<div id="fin-card-field" ${card?'':'hidden'}>${cardField(record?.cardId||'','Cartão / banco da compra',!card)}<button class="secondary fin-inline-add" type="button" data-open="card-form">+ Cadastrar outro cartão</button></div>`}<p id="fin-card-note"  class="note" ${card?'':'hidden'}>Compra a crédito: soma ao valor dos cartões a pagar. O saldo de conta só será alterado no pagamento da fatura.</p>${dateField().replace(localDate(),escapeHTML(record?.date||localDate()))}${noteField().replace('</textarea>',escapeHTML(record?.body||'')+'</textarea>')}<div class="actions"><button class="primary" type="submit">${record?'Salvar edição':'Registrar'}</button></div></form>`+(record?'':section('Movimentações',String(arr.length))+`<div class="panel">${list||'<p class="empty">Nenhuma movimentação.</p>'}</div>`);
}
function transfers(record){
 return back()+heading(record?'Editar transferência':'Transferências')+`<p class="note">Transferir entre suas contas não é entrada nem gasto.</p><form class="panel" data-form="transfer" data-id="${safeId(record?.id)}">${accountField('from','Conta de origem',record?.from)}${accountField('to','Conta de destino',record?.to)}${amountField().replace('placeholder="0,00"',`value="${record?num(record.amount):''}"`)}${dateField().replace(localDate(),escapeHTML(record?.date||localDate()))}${noteField().replace('</textarea>',escapeHTML(record?.body||'')+'</textarea>')}<div class="actions"><button class="primary">Salvar transferência</button></div></form>`+(record?'':section('Histórico')+`<div class="panel">${data.transfers.map(x=>`<div class="history"><strong>${escapeHTML(accountName(x.from))} → ${escapeHTML(accountName(x.to))}</strong><p>${money(x.amount)} · ${escapeHTML(dateLabel(x.date))}</p><div class="actions">${editBtn('edit-transfer',x.id)}${removeBtn('transfers',x.id)}</div></div>`).join('')||'<p class="empty">Nenhuma transferência.</p>'}</div>`);
}
let selectedMonth='';
function monthSummary(){
 const month=selectedMonth||localDate().slice(0,7);
 const inMonth=x=>String(x.date||'').slice(0,7)===month;
 const inc=data.finance.filter(x=>x.type==='in'&&inMonth(x)),out=data.finance.filter(x=>x.type==='out'&&inMonth(x));
 const m=movementTotals(data.investmentMoves.filter(inMonth));
 return back()+heading('Resumo mensal')+`<div class="panel"><label for="month">Mês</label><input id="month" type="month" value="${escapeHTML(month)}" data-fin-month><div class="fin-summary" style="margin-top:14px">${finValue('Entradas',totalMoney(inc),'fin-positive')}${finValue('Gastos',totalMoney(out),'fin-negative')}${finValue('Diferença',totalMoney(inc)-totalMoney(out))}${finValue('Rendimentos',m.income)}${finValue('Aportes registrados',m.buy)}${finValue('Resgates registrados',m.sell)}</div><p class="note">Inclui registros históricos datados. Transferências não entram nos totais de renda ou gastos.</p></div>`+section('Gastos por categoria')+`<div class="panel">${ownCategories.out.map(c=>`<div class="item"><span class="grow">${c}</span><strong>${money(totalMoney(out.filter(x=>x.category===c)))}</strong></div>`).join('')}</div>`;
}
function wealth(){
 const s=financeSummary(),history=[...data.wealthHistory].sort((a,b)=>a.date.localeCompare(b.date)).slice(-12),max=Math.max(1,...history.map(x=>Math.abs(num(x.own))));
 return back()+heading('Evolução patrimonial')+`<div class="panel fin-balance"><small>${s.card>0?'Patrimônio próprio líquido':'Patrimônio próprio registrado'}</small><div class="stat">${money(s.own)}</div><p class="note">Confira contas, valores dos ativos, cartões a pagar e reservas de terceiros. Registre a fotografia de hoje quando os valores estiverem corretos.</p><div class="actions"><button class="primary" data-action="snapshot-wealth">Registrar hoje</button></div></div>`+section('Últimos registros')+`<div class="panel">${history.map(x=>`<div class="wealth-entry"><div class="row between"><small>${escapeHTML(dateLabel(x.date))}</small><strong>${money(x.own)}</strong></div><div class="progressbar"><span style="width:${Math.min(100,Math.abs(num(x.own))/max*100)}%;${x.own<0?'background:var(--danger)':''}"></span></div><div class="actions">${removeBtn('wealthHistory',x.id)}</div></div>`).join('')||'<p class="empty">Nenhum registro. O gráfico usa somente fotos patrimoniais salvas.</p>'}</div>`;
}
function investments(){
 const s=financeSummary();
 return back()+heading('Investimentos')+`<div class="panel"><div class="fin-summary">${finValue('Valor registrado',s.invested)}${finValue('Rendimentos registrados',s.income,'fin-positive')}${finValue('Total de aportes',s.buy)}${finValue('Total de resgates',s.sell)}</div><p class="note">Valor estimado pelos lançamentos ou informado manualmente. Rendimentos antigos sem destino não são somados ao valor da aplicação; confira o saldo real e atualize-o. Não há cotação automática.</p></div><button class="primary wide" data-open="new-investment">+ Cadastrar investimento</button>`+section('Minha carteira',String(data.investments.length))+`<div class="investment-list">${data.investments.map(a=>{let m=movementTotals(data.investmentMoves.filter(x=>x.assetId===a.id));return `<button class="tile investment-card" data-open="investment" data-id="${safeId(a.id)}"><div class="row"><div class="grow"><strong>${escapeHTML(a.title)}</strong><small>${escapeHTML(a.type)}${UNIT_TYPES.has(a.type)?' · '+formatUnits(m.quantity)+' un.':''}</small></div><span class="fin-arrow">→</span></div><div class="fin-summary">${finValue('Valor registrado',assetValue(a))}${finValue('Rendimentos',m.income,'fin-positive')}</div></button>`;}).join('')||'<div class="panel empty">Sua carteira está vazia.</div>'}</div>`;
}
function investmentForm(a){
 const locked=a&&data.investmentMoves.some(x=>x.assetId===a.id);
 return back()+heading(a?'Editar investimento':'Novo investimento')+`<form class="panel" data-form="investment" data-id="${safeId(a?.id)}"><label for="title">Nome ou código</label><input id="title" name="title" required maxlength="80" value="${escapeHTML(a?.title||'')}"><label for="asset-type">Tipo</label><select id="asset-type" name="type" ${locked?'disabled':''}>${options(ASSET_TYPES,a?.type)}</select><label for="broker">Instituição (opcional)</label><input id="broker" name="broker" maxlength="80" value="${escapeHTML(a?.broker||'')}">${valueField('thirdParty','Principal de terceiros neste ativo (R$)',a?.thirdParty)}<p class="note">Ex.: se o principal é de outra pessoa, mas o rendimento é seu, informe somente o principal de terceiros. Atualize essa reserva caso o principal mude.</p><div class="actions"><button class="primary">Salvar investimento</button></div></form>`;
}
function investmentDetail(a,record){
 const arr=data.investmentMoves.filter(x=>x.assetId===a.id),s=movementTotals(arr),hasUnits=UNIT_TYPES.has(a.type);
 const list=arr.map(x=>`<div class="history"><div class="row between"><div class="grow"><strong>${MOVE_LABELS[x.kind]||'Movimentação'}</strong><div class="note">${escapeHTML(dateLabel(x.date))}${hasUnits&&x.kind!=='income'?' · '+formatUnits(x.quantity)+' un.':''} · ${x.destination==='retained'?'Permanece aplicado':escapeHTML(accountName(x.accountId))}</div></div><strong>${money(x.amount)}</strong></div><div class="actions">${editBtn('edit-investment-move',x.id)}${removeBtn('investmentMoves',x.id)}</div></div>`).join('');
 const details=record?'':`<div class="panel"><div class="row between"><small>${escapeHTML(a.type)}${a.broker?' · '+escapeHTML(a.broker):''}</small>${editBtn('edit-investment',a.id)}</div><small>Valor registrado</small><div class="stat">${money(assetValue(a))}</div><div class="fin-summary">${finValue('De terceiros',a.thirdParty||0)}${finValue('Aportes',s.buy)}${finValue('Rendimentos',s.income)}${finValue('Resgates',s.sell)}</div>${hasUnits?`<p>Quantidade: ${formatUnits(s.quantity)} un.</p>`:''}</div><form class="panel" data-form="asset-value" data-id="${safeId(a.id)}">${valueField('value','Valor atual da aplicação (R$)',Math.max(0,assetValue(a)))}<p class="note">Atualize pelo valor total mostrado no banco. Isso não cria aporte, rendimento ou entrada fictícia.</p><div class="actions"><button class="primary">Atualizar valor</button></div></form>`;
 const kind=record?.kind||'buy',destination=record?.destination||'account';
 return back()+heading(record?'Editar movimentação':escapeHTML(a.title))+details+section(record?'Lançamento':'Nova movimentação')+`<form class="panel" data-form="investment-move" data-id="${safeId(a.id)}" data-move-id="${safeId(record?.id)}"><label for="move-type">Tipo</label><select id="move-type" name="kind" data-investment-move-type>${Object.entries(MOVE_LABELS).map(([k,n])=>`<option value="${k}" ${kind===k?'selected':''}>${n}</option>`).join('')}</select>${amountField('Valor total (R$)').replace('placeholder="0,00"',`value="${record?num(record.amount):''}"`)}${hasUnits?`<div id="quantity-field" ${kind==='income'?'hidden':''}><label for="quantity">Quantidade de cotas / unidades</label><input id="quantity" name="quantity" type="number" inputmode="decimal" min="0.00000001" step="0.00000001" max="999999999" value="${record?num(record.quantity):''}" ${kind==='income'?'disabled':'required'}></div>`:''}<label for="destination">Tratamento do dinheiro</label><select id="destination" name="destination" data-move-destination><option value="account" ${destination==='account'?'selected':''}>Movimentar uma conta</option><option value="retained" ${destination==='retained'?'selected':''} ${kind!=='income'?'disabled':''}>Rendimento permanece investido</option><option value="historical" ${destination==='historical'?'selected':''}>Registro anterior / sem efeito no caixa</option></select><div id="move-account" ${destination!=='account'?'hidden':''}>${accountField('accountId','Conta de origem / destino',record?.accountId,true)}</div><p class="note">Aportes novos saem da conta, resgates retornam a ela. Rendimento mantido investido aumenta a aplicação. Use registro anterior para posição que já possuía e que não deve alterar o caixa. Se o valor já consta na atualização manual, confira o valor da aplicação depois de editar o histórico.</p>${dateField().replace(localDate(),escapeHTML(record?.date||localDate()))}${noteField().replace('</textarea>',escapeHTML(record?.body||'')+'</textarea>')}<div class="actions"><button class="primary">Salvar movimentação</button></div></form>`+(record?'':section('Histórico',String(arr.length))+`<div class="panel">${list||'<p class="empty">Nenhuma movimentação.</p>'}</div><div class="actions">${removeBtn('investments',a.id)}</div>`);
}
function setList(k,items){
 const old=data[k];data[k]=items;
 if(!save()){data[k]=old;return false;}
 return true;
}
function progress(){
 const history=data.progress;
 return back()+heading('Ficha de personagem')+levelPanel()+`<div class="panel"><h3>Atributos</h3>${radar()}<div class="statcards">${STATS.map(([k,n])=>`<div class="statcard"><strong>${n}</strong><div class="value">${statText(clamp(data.currentStats[k]))}</div><div class="rank-label">Rank ${rankOf(data.currentStats[k])}</div><small>${clamp(data.currentStats[k])>=200?'Rank máximo':'Próximo: '+statText(nextRank(data.currentStats[k]))}</small></div>`).join('')}</div><p class="note">Indicadores pessoais, não avaliações profissionais.</p><div class="actions"><button class="secondary" data-open="edit-stats">Registrar evolução</button><button class="secondary" data-open="hobbies">Meus hobbies</button></div></div>`+section('Histórico de evolução',String(history.length))+`<div class="panel">${history.map(x=>`<div class="history"><div class="row between"><strong>${escapeHTML(x.date)}</strong><button class="danger" data-delete="progress" data-id="${escapeHTML(x.id)}" aria-label="Excluir registro">✕</button></div><small>${escapeHTML(x.body||'Registro de atributos')}</small><p class="note">${STATS.map(([k,n])=>n+': '+statText(clamp(x.stats[k]))).join(' · ')}</p></div>`).join('')||'<p class="empty">Nenhum registro ainda.</p>'}</div>`+section('Experiência registrada')+`<div class="panel">${[...rewardContributions(data).logs,...data.xpLog].slice(0,12).map(x=>`<div class="item"><div class="desc"><strong>${escapeHTML(x.label)}</strong><small>${escapeHTML(x.date)}</small></div><strong>+${num(x.xp)} XP</strong>${x.source==='task'||x.source==='activity'?`<button class="secondary" data-undo="${x.source}" data-id="${escapeHTML(x.id)}" data-hobby="${escapeHTML(x.hobbyId||'')}">Desfazer</button>`:''}</div>`).join('')||'<p class="empty">Conclua tarefas para ganhar XP.</p>'}</div>`;
}
function editStats(){return back()+heading('Registrar evolução')+`<p class="intro">Ajuste seus atributos manualmente (0 a 200). As tarefas também atualizam os pontos automaticamente.</p><form class="panel" data-form="progress">${STATS.map(([k,n])=>`<label for="stat-${k}">${n}: <strong id="val-${k}">${statText(clamp(data.currentStats[k]))}</strong> · Rank ${rankOf(data.currentStats[k])}</label><input id="stat-${k}" type="number" inputmode="decimal" name="${k}" min="0" max="200" step="0.01" required value="${clamp(data.currentStats[k])}" data-range="${k}">`).join('')}<label for="body">Observação</label><textarea id="body" name="body" placeholder="O que mudou?"></textarea><div class="actions"><button class="primary">Salvar evolução</button></div></form>`;}
function hobbies(){
 return back()+heading('Hobbies')+`<p class="intro">Explore interesses no seu ritmo. Crie fichas e descubra o que você gosta de fazer.</p><button class="primary wide" data-open="new-hobby">+ Novo hobby</button>`+section('Minha coleção',String(data.hobbies.length))+`<div class="grid hobby-grid">${data.hobbies.map(h=>`<button class="hobby-card" data-open="hobby" data-id="${escapeHTML(h.id)}">${safeImage(h.image)?`<img class="hobby-picture" src="${h.image}" alt="">`:'<span class="hobby-picture" aria-hidden="true">◇</span>'}<span class="info"><strong>${escapeHTML(h.title)}</strong><small>${escapeHTML(h.experience||'Iniciante')} · ${h.activities.filter(a=>a.done).length}/${h.activities.length} atividades</small></span></button>`).join('')}</div>`+(data.hobbies.length?'':'<div class="panel empty">Você ainda não tem hobbies. Crie sua primeira ficha acima.</div>');
}
function hobbyForm(h){
 const edit=!!h;h=h||{title:'',body:'',experience:'Iniciante',assessment:'Ainda não avaliado',tags:[],interests:''};
 return back()+heading(edit?'Editar hobby':'Novo hobby')+`<form class="panel" data-form="hobby" ${edit?'data-id="'+escapeHTML(h.id)+'"':''}><label for="title">Nome do hobby</label><input id="title" name="title" maxlength="80" required value="${escapeHTML(h.title)}" placeholder="Ex.: Forja"><label for="image">Imagem (opcional)</label>${safeImage(h.image)?`<img class="hobby-hero" src="${h.image}" alt="Imagem atual do hobby"><label class="toggle"><input type="checkbox" name="removeImage">Remover imagem atual</label>`:''}<input id="image" name="image" type="file" accept="image/jpeg,image/png,image/webp,image/gif"><p class="note">A imagem fica salva neste aparelho.</p><label for="body">Por que me interessei?</label><textarea id="body" name="body" maxlength="1800">${escapeHTML(h.body)}</textarea><label for="interests">O que quero aprender?</label><textarea id="interests" name="interests" maxlength="1200">${escapeHTML(h.interests)}</textarea><label for="experience">Experiência</label><select id="experience" name="experience">${['Iniciante','Intermediário','Avançado'].map(s=>`<option ${h.experience===s?'selected':''}>${s}</option>`).join('')}</select><label>Quais atributos esse hobby desenvolve?</label><div class="tags">${STATS.map(([k,n])=>`<label class="tag"><input type="checkbox" name="tags" value="${k}" ${h.tags.includes(k)?'checked':''}>${n}</label>`).join('')}</div><label for="assessment">Avaliação</label><select id="assessment" name="assessment">${['Ainda não avaliado','Quero continuar','Quero experimentar mais','Perdi o interesse'].map(s=>`<option ${h.assessment===s?'selected':''}>${s}</option>`).join('')}</select><div class="actions"><button class="primary">Salvar ficha</button></div></form>`;
}
const HOBBY_LEVELS=['Iniciante','Intermediário','Avançado'];
const SUGGESTION_LIBRARY={
 drone:[
 [['controle','Conhecer os controles e os modos de voo',10,['intellect','dexterity']],['checklist','Montar um checklist de segurança e inspeção pré-voo',10,['intellect','discipline']],['planejamento','Planejar um voo em local permitido sem decolar',20,['intellect','discipline']]],
 [['simulador','Praticar movimentos de voo no simulador ou com instrutor',20,['dexterity','discipline']],['foto','Estudar sobreposição de imagens para mapeamento aéreo',20,['intellect']],['registro','Organizar um diário de práticas de voo',10,['discipline']]],
 [['mapa','Montar um plano de missão de mapeamento simulado',40,['intellect','discipline']],['dados','Comparar imagens aéreas e identificar limitações dos dados',40,['intellect']],['revisao','Revisar um projeto de mapeamento e documentar melhorias',40,['intellect','discipline']]]
 ],
 forja:[
 [['seguranca','Estudar equipamentos de proteção e segurança na forja',10,['intellect','discipline']],['materiais','Conhecer os tipos de metais e ferramentas',10,['intellect']],['curso','Pesquisar uma oficina ou curso com instrutor',10,['intellect']]],
 [['desenho','Desenhar um projeto simples de peça decorativa',20,['dexterity','intellect']],['processo','Estudar técnicas de acabamento e controle de temperatura',20,['intellect','discipline']]],
 [['projeto','Planejar um projeto decorativo com orientação profissional',40,['intellect','discipline']],['portfolio','Documentar técnicas e resultados de projetos anteriores',20,['intellect','discipline']]]
 ],
 general:[
 [['fundamentos','Pesquisar os fundamentos do hobby',10,[]],['seguranca','Conhecer materiais e cuidados de segurança',10,[]],['primeirapr','Planejar uma primeira experiência adequada ao meu nível',10,[]]],
 [['tecnica','Estudar uma técnica nova e praticá-la com segurança',20,[]],['rotina','Montar uma rotina de prática compatível com meu tempo',20,[]],['avaliacao','Registrar uma prática e identificar o que melhorar',20,[]]],
 [['projeto','Planejar um pequeno projeto pessoal relacionado ao hobby',40,[]],['revisar','Revisar meu progresso e identificar uma habilidade a desenvolver',20,[]],['portfolio','Documentar o resultado de um projeto e os aprendizados',40,[]]]
 ]
};
const hobbyKey=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/\s+/g,' ');
function hobbyTemplate(h){
 const name=hobbyKey(h.title);
 return /drone|vant|aeromodel|phantom|dji|aerofotogrametria/.test(name)?'drone':/forja|ferreir|metalurgia/.test(name)?'forja':'general';
}
function hobbySuggestions(h){
 const key=hobbyTemplate(h);
 const existing=data.tasks.filter(t=>t.hobbyId===h.id);
 const titles=new Set([...existing,...h.activities].map(t=>hobbyKey(t.title)));
 return SUGGESTION_LIBRARY[key].map((group,i)=>group.map(([id,title,xp,tags])=>({id:key+'-'+id,title,xp,tags:tags.length?tags:validTags(h.tags).slice(0,2),level:HOBBY_LEVELS[i]})).filter(t=>!existing.some(x=>x.suggestionId===t.id)&&!titles.has(hobbyKey(t.title))));
}
function suggestionPanel(h){
 const groups=hobbySuggestions(h),active=Math.max(0,HOBBY_LEVELS.indexOf(h.experience));
 return `<div class="panel"><h3>Tarefas sugeridas</h3><p class="note">Escolha o que quer praticar. As sugestões funcionam offline e só rendem XP após a conclusão.</p>${groups.map((group,i)=>`<details class="suggestion-group" ${i===active?'open':''}><summary>${HOBBY_LEVELS[i]} · ${group.length} disponíveis</summary>${group.map(t=>`<div class="item"><div class="desc"><strong>${escapeHTML(t.title)}</strong><p class="note">${t.xp} XP${t.tags.length?' · '+t.tags.map(k=>STATS.find(x=>x[0]===k)[1]).join(' / '):''}</p></div><button class="secondary" data-suggest="${t.id}" data-hobby="${escapeHTML(h.id)}">Adicionar</button></div>`).join('')||'<p class="note">Todas as sugestões deste nível já foram adicionadas.</p>'}</details>`).join('')}</div>`;
}
function hobbyDetail(h){
 const item=(a)=>`<div class="item"><input type="checkbox" aria-label="Concluir ${escapeHTML(a.title)}" data-activity="${escapeHTML(a.id)}" data-hobby="${escapeHTML(h.id)}" ${a.done?'checked':''}><div class="desc ${a.done?'done':''}"><strong>${escapeHTML(a.title)}</strong>${a.completedDate?`<small>${escapeHTML(a.completedDate)}</small>`:''}</div><button class="danger" data-remove-activity="${escapeHTML(a.id)}" data-hobby="${escapeHTML(h.id)}" aria-label="Excluir atividade">✕</button></div>`;
 const group=(a,s)=>`<div class="panel">${a.map(item).join('')||'<p class="empty">'+s+'</p>'}</div>`;
 return back()+heading(escapeHTML(h.title))+`<div class="panel">${safeImage(h.image)?`<img class="hobby-hero" src="${h.image}" alt="">`:''}<div class="row between"><strong>${escapeHTML(h.experience)}</strong><small>${escapeHTML(h.assessment)}</small></div><div class="tags">${h.tags.map(k=>`<span class="tag">${STATS.find(x=>x[0]===k)[1]}</span>`).join('')}</div>${h.body?`<h3>Por que me interessei?</h3><p class="hobby-note">${escapeHTML(h.body)}</p>`:''}${h.interests?`<h3 style="margin-top:14px">O que quero aprender</h3><p class="hobby-note">${escapeHTML(h.interests)}</p>`:''}<div class="actions"><button class="secondary" data-open="edit-hobby" data-id="${escapeHTML(h.id)}">Editar ficha</button><button class="danger" data-delete="hobbies" data-id="${escapeHTML(h.id)}">Excluir hobby</button></div></div>`+practicePanel(h)+suggestionPanel(h)+section('Atividades pendentes')+group(h.activities.filter(a=>!a.done),'Nenhuma atividade pendente.')+`<form class="panel" data-form="activity" data-id="${escapeHTML(h.id)}"><label for="title">Adicionar atividade</label><input id="title" name="title" maxlength="140" required placeholder="O próximo passo..."><div class="actions"><button class="primary">Adicionar</button></div></form>`+section('Concluídos')+group(h.activities.filter(a=>a.done),'Nenhuma atividade concluída.')+`<p class="note">Novas atividades de exploração rendem 10 XP e 0,1 ponto dividido entre os atributos do hobby. Práticas para os marcos são registradas como tarefas vinculadas. Recompensas antigas continuam no histórico.</p>`;
}
function settings(){
 return back()+heading('Configurações')+`<div class="panel"><h3>Personalização</h3><p class="note">Edite sua aparência e seu perfil.</p><div class="actions"><button class="primary" data-open="appearance">Editar aplicativo</button></div></div><div class="panel"><h3>Caverna Core</h3><p class="note">Controle quais registros podem ser exportados para o Atlas.</p><button class="secondary wide" data-open="core">Acesso e permissões</button></div><div class="panel"><h3>Sincronização</h3><p class="note">Compartilhe os registros entre seus aparelhos pela rede local protegida.</p><button class="secondary wide" data-open="sync">Sincronizar com a central</button></div><div class="panel"><h3>Dados e backup</h3><p class="note">Os registros ficam neste aparelho e podem ser sincronizados manualmente com seu PC. Não há conta nem nuvem. Guarde backups periodicamente. Os arquivos JSON completos contêm seus dados pessoais e não são criptografados.</p><div class="actions"><button class="secondary" data-action="export">Exportar backup (JSON)</button><button class="secondary" data-action="import">Restaurar backup</button></div><input type="file" id="import-file" accept=".json,application/json" hidden><div class="actions"><button class="danger" data-action="clear">Apagar dados</button></div></div><div class="panel"><h3>Instalação</h3><p class="note">No Android, abra o endereço do Caverna no Chrome e use o menu ⋮ para instalar ou adicionar à tela inicial.</p></div><p class="footer-note">Caverna · Versão ${CavernaCore.APP_VERSION} Mobile</p>`;
}
function atlasPage(){
 const addr=atlasAddress(data.settings.atlasUrl);
 return back()+heading('Atlas')+`<div class="panel"><div class="row between"><div><h3>Assistente do Caverna</h3><p class="note">Processado no seu PC. Conecte ao mesmo Wi-Fi.</p></div><img width="54" height="54" class="atlas-logo" src="caverna-v041-192.png" alt=""></div>${addr?`<a class="atlas-link primary" href="${escapeHTML(addr)}" target="_blank" rel="noopener noreferrer">Abrir Atlas →</a>`:'<p class="note">Salve o endereço privado mostrado no computador para abrir a conversa.</p>'}<p class="note">A primeira conexão exige o certificado do PC e o código de pareamento. Não prossiga se o navegador mostrar certificado inválido.</p></div><form class="panel" data-form="atlas-link"><label for="atlas-url">Endereço mostrado no PC</label><input id="atlas-url" type="url" name="atlasUrl" inputmode="url" placeholder="https://192.168.1.100:53713/" maxlength="64" value="${escapeHTML(addr)}"><p class="note">A conexão é aberta apenas quando você toca em Abrir Atlas. Nenhum dado é transferido por este botão.</p><div class="actions"><button class="primary" type="submit">Salvar endereço</button></div></form><div class="panel"><h3>Contexto dos meus registros</h3><p class="note">Sincronize seus registros com o PC e autorize as áreas desejadas em IA → Permissões da central no computador. No chat, use Registros sincronizados e selecione as áreas. Não é mais necessário exportar arquivos; o contexto manual permanece disponível. Para criar tarefas ou notas pelo Atlas, autorize Ações do Atlas no PC.</p><div class="actions"><button class="secondary wide" data-open="sync">Sincronizar registros →</button><button class="secondary wide" data-open="core">Contexto manual →</button></div></div>`;
}
function corePage(){
 const p=CavernaCore.normalizePermissions(data.corePermissions),allowed=Object.keys(p).filter(k=>p[k]);
 return back()+heading('Caverna Core')+
 `<div class="panel"><div class="row between"><h3>Conexão com a IA</h3><span class="core-status">Não conectada</span></div><p class="note">Seus registros continuam neste aparelho. Para consultar dados pelo Atlas, exporte um contexto autorizado e importe no chat. Nenhum dado será enviado automaticamente.</p></div>
 ${section('Permissões de leitura',allowed.length+' de '+Object.keys(p).length)}
 <form class="panel" data-form="core-permissions">${Object.entries(CavernaCore.groups).map(([k,g])=>`<label class="core-permission"><input type="checkbox" name="scope" value="${k}" ${p[k]?'checked':''}><span><strong>${g.title}</strong><small>${g.description}</small></span></label>`).join('')}<div class="actions"><button type="submit" class="primary">Salvar permissões</button><button type="button" class="secondary" data-action="core-revoke">Desativar todas</button></div></form>
 <div class="panel"><h3>Contexto manual</h3><p class="note">Exporte somente as áreas autorizadas em um arquivo JSON de leitura. Não é um backup, não contém imagens e não é enviado pela internet. Compartilhe-o apenas com quem você escolher.</p><button class="secondary wide" data-action="core-context" ${!allowed.length||loadError?'disabled':''}>Exportar contexto autorizado</button></div>
 <div class="panel"><h3>Autonomia e ações</h3><p class="note">Se autorizado no PC, o Atlas pode preparar tarefas e notas para criar na central mediante sua aprovação. Não pode excluir, alterar finanças ou executar comandos.</p></div>
 <p class="footer-note">Protocolo de leitura ${CavernaCore.PROTOCOL_VERSION} · Dados v${VERSION}</p>`;
}
function restorePreview(){
 if(!pendingRestore)return settings();
 const r=pendingRestore.info,source=r.schemaVersion===null?'Formato anterior':'Dados v'+r.schemaVersion;
 const date=r.exportedAt&&Number.isFinite(Date.parse(r.exportedAt))?new Date(r.exportedAt).toLocaleString('pt-BR'):'Data não informada';
 return back()+heading('Conferir backup')+
 `<div class="panel"><h3>Arquivo reconhecido</h3><p class="note">${escapeHTML(source)} · ${escapeHTML(date)}</p><div class="stat">${r.total} registros</div><div class="core-restore-counts">${Object.entries(CavernaCore.groups).map(([k,g])=>`<div class="row between"><span>${g.title}</span><strong>${r.counts[k]}</strong></div>`).join('')}</div></div>
 <div class="panel"><h3>Antes de restaurar</h3><p class="note">Os registros atuais serão substituídos pelos dados deste arquivo, e as permissões de leitura da IA serão desativadas. Guarde um backup dos dados atuais antes de confirmar.</p><div class="actions"><button class="secondary" data-action="export">Exportar backup atual</button><button class="danger" data-action="restore-confirm">Confirmar restauração</button><button class="secondary" data-action="restore-cancel">Cancelar</button></div></div>`;
}
function downloadJSON(raw,name){
 const url=URL.createObjectURL(new Blob([raw],{type:'application/json'})),a=document.createElement('a');
 a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
}
function replaceDataSafely(candidate){
 const previous=data,oldError=loadError;data=candidate;loadError=false;
 if(!save()){data=previous;loadError=oldError;render();return false;}
 if(typeof CavernaSync!=='undefined')CavernaSync.resetBase();
 applyTheme();go('home');render();return true;
}
function appearance(){
 let s=data.settings;return back()+heading('Editar aplicativo')+`<div class="panel"><h3>Tema</h3><div class="theme-option" style="margin-top:12px">${[['gold','Preto e dourado'],['violet','Roxo original']].map(([k,n])=>`<button class="tile" data-theme="${k}" aria-pressed="${s.theme===k}"><span class="theme-sample ${k}"></span><strong>${n}</strong></button>`).join('')}</div></div><form class="panel" data-form="settings"><h3>Preferências</h3><label for="name">Nome (opcional)</label><input id="name" name="name" maxlength="60" value="${escapeHTML(s.name)}" placeholder="Como quer ser chamado?"><label for="accent">Cor de destaque personalizada</label><div class="row"><input id="accent" name="accent" type="color" value="${/^#[0-9a-f]{6}$/i.test(s.accent||'')?s.accent:themes[s.theme]?.accent||themes.gold.accent}"><label class="toggle"><input type="checkbox" name="customAccent" ${s.accent?'checked':''}>Usar cor personalizada</label></div><label class="toggle"><input type="checkbox" name="splash" ${s.splash?'checked':''}>Mostrar abertura ao iniciar</label><div class="actions"><button class="primary">Salvar preferências</button></div></form>`;
}
// Rotina: datas locais do usuário, cálculo de calendário em UTC para evitar efeitos de fuso.
const FREQ_LABELS={daily:'Diária',weekly:'Semanal',monthly:'Mensal'};
const DAY_MS=86400000;
const SHORT_WEEK=['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'];
const MONTH_NAMES=['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
function isRoutineDate(v){return validDate(v)&&v>='1900-01-01'&&v<='2100-12-31';}
const utcDate=s=>new Date(s+'T00:00:00Z');
const isoDate=d=>d.toISOString().slice(0,10);
const daysBetween=(a,b)=>Math.round((utcDate(b)-utcDate(a))/DAY_MS);
const shiftDay=(s,n)=>isoDate(new Date(utcDate(s).getTime()+n*DAY_MS));
const mondayOf=s=>shiftDay(s,-((utcDate(s).getUTCDay()+6)%7));
const monthFirst=s=>s.slice(0,7)+'-01';
function shiftMonth(s,n){const d=utcDate(monthFirst(s));d.setUTCMonth(d.getUTCMonth()+n);return isoDate(d);}
function dayInMonth(month,day){
 const d=utcDate(monthFirst(month)),end=new Date(d.getTime());end.setUTCMonth(end.getUTCMonth()+1,0);
 d.setUTCDate(Math.min(day,end.getUTCDate()));return isoDate(d);
}
function localCompletion(x){if(isRoutineDate(x.completedISO))return x.completedISO;const s=x.completedDate||'';if(isRoutineDate(s))return s;const m=String(s).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);if(!m)return '';const iso=m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0');return isRoutineDate(iso)?iso:'';}
function planOn(p,day){
 if(!isRoutineDate(day)||!isRoutineDate(p.startDate)||day<p.startDate||(p.endDate&&day>p.endDate))return false;
 if(p.frequency==='daily')return true;
 if(p.frequency==='weekly')return daysBetween(p.startDate,day)%7===0;
 return p.frequency==='monthly'&&day===dayInMonth(day,Number(p.startDate.slice(-2)));
}
function previousOccurrence(p,day){
 if(!isRoutineDate(p.startDate)||!isRoutineDate(day))return '';
 if(p.endDate&&day>p.endDate)day=p.endDate;
 if(day<p.startDate)return '';
 if(p.frequency==='daily')return day;
 if(p.frequency==='weekly')return shiftDay(day,-daysBetween(p.startDate,day)%7);
 if(p.frequency==='monthly'){
  const wanted=Number(p.startDate.slice(-2));
  let v=dayInMonth(day,wanted);
  if(v>day)v=dayInMonth(shiftMonth(day,-1),wanted);
  return v>=p.startDate?v:'';
 }
 return '';
}
function routineIndex(d=data){const map=new Map();d.tasks.forEach(t=>{if(t.routineId&&isRoutineDate(t.dueDate))map.set(t.routineId+'|'+t.dueDate,t);});return map;}
function habitStreak(p,todayISO=localDate(),d=data,index=routineIndex(d)){
 let n=0,day=previousOccurrence(p,todayISO);
 if(day===todayISO&&!index.get(p.id+'|'+day)?.done)day=previousOccurrence(p,shiftDay(day,-1));
 while(day&&index.get(p.id+'|'+day)?.done){n++;day=previousOccurrence(p,shiftDay(day,-1));}
 return n;
}
function agendaFor(day,d=data,index=routineIndex(d)){
 const rows=d.routinePlans.filter(p=>planOn(p,day)).map(p=>({plan:p,task:index.get(p.id+'|'+day),date:day}));
 for(const t of d.tasks)if(t.dueDate===day){
  if(!t.routineId)rows.push({task:t,date:day});
  else if(t.done&&!rows.some(r=>r.plan?.id===t.routineId)){
   const plan=d.routinePlans.find(p=>p.id===t.routineId);
   if(plan)rows.push({plan,task:t,date:day});
  }
 }
 return rows;
}
const agendaDone=row=>!!row.task?.done;
function dayLabel(s){return dateLabel(s);}
function monthLabel(s){const d=utcDate(s);return MONTH_NAMES[d.getUTCMonth()]+' '+d.getUTCFullYear();}
function dayTitle(s){const d=utcDate(s);return SHORT_WEEK[(d.getUTCDay()+6)%7]+', '+dayLabel(s);}
function weekDays(s){const start=mondayOf(s);return Array.from({length:7},(_,i)=>shiftDay(start,i));}
function weeklyStats(day,d=data,todayISO=localDate()){
 const index=routineIndex(d),days=weekDays(day),start=days[0],end=days[6];
 const dayStats=days.map(date=>{const rows=agendaFor(date,d,index);return {date,total:rows.length,done:rows.filter(agendaDone).length};});
 const eligible=dayStats.filter(x=>x.date<=todayISO);
 const due=eligible.reduce((s,x)=>s+x.total,0),done=eligible.reduce((s,x)=>s+x.done,0);
 const total=dayStats.reduce((s,x)=>s+x.total,0);
 const completed=d.tasks.filter(t=>t.done&&localCompletion(t)>=start&&localCompletion(t)<=end);
 const activities=d.hobbies.flatMap(h=>h.activities).filter(a=>a.done&&localCompletion(a)>=start&&localCompletion(a)<=end);
 return {start,end,days:dayStats,total,due,done,rate:due?Math.round(100*done/due):null,completed:completed.length,xp:completed.reduce((s,t)=>s+num(t.rpgAward?.xp),0)+activities.reduce((s,a)=>s+num(a.rpgAward?.xp),0),missed:dayStats.filter(x=>x.date<todayISO).reduce((s,x)=>s+x.total-x.done,0)};
}
function routineRow(row){
 const {plan:p,task:t,date}=row,done=agendaDone(row),item=t||p,kind=p?(p.kind==='habit'?'Hábito':'Recorrente'):'Tarefa';
 const attrs=validTags(item.tags).map(k=>STATS.find(x=>x[0]===k)[1]).join(' / ');
 const desc=kind+(p?.endDate&&!done?' · Encerrado':'')+' · '+num(item.xpReward||10)+' XP'+(attrs?' · '+attrs:'');
 return `<div class="item routine-item"><input type="checkbox" aria-label="${done?'Desfazer':'Concluir'} ${escapeHTML(item.title)}" ${p?'data-routine-check="'+escapeHTML(p.id)+'" data-date="'+date+'"':'data-check="tasks" data-id="'+escapeHTML(t.id)+'"'} ${done?'checked':''} ${!done&&p&&(date>localDate()||p.endDate)?'disabled':''}><div class="desc ${done?'done':''}"><strong>${escapeHTML(item.title)}</strong>${item.body?`<p class="note hobby-note">${escapeHTML(item.body)}</p>`:''}<p class="note">${escapeHTML(desc)}</p></div><button class="secondary task-edit" data-open="${p?'edit-routine':'edit-task'}" data-id="${escapeHTML(p?.id||t.id)}">Editar</button></div>`;
}
function agendaPanel(day){
 const all=agendaFor(day),pending=all.filter(x=>!agendaDone(x)),done=all.filter(agendaDone);
 const group=(rows,empty)=>rows.map(routineRow).join('')||'<p class="empty">'+empty+'</p>';
 return section(day===localDate()?'Hoje · '+dayLabel(day):dayTitle(day),all.length?done.length+'/'+all.length:'')+`<div class="panel agenda-panel"><h3>Pendentes</h3>${group(pending,'Nenhuma atividade pendente.')}${day>localDate()&&pending.some(x=>x.plan)?'<p class="note">Atividades recorrentes podem ser concluídas no dia programado ou depois.</p>':''}</div><div class="panel agenda-panel"><h3>Concluídos</h3>${group(done,'Nenhuma atividade concluída.')}</div><div class="actions"><button class="primary" data-open="scheduled-task" data-id="${day}">+ Tarefa para este dia</button><button class="secondary" data-open="new-routine" data-id="task">+ Tarefa recorrente</button><button class="secondary" data-open="new-routine" data-id="habit">+ Hábito</button></div>`;
}
function dayButton(date,selected,rows,short=false){
 const done=rows.filter(agendaDone).length;
 const label=dayTitle(date)+(rows.length?' · '+done+' de '+rows.length+' concluídos':' · Sem atividades');
 return `<button class="routine-day ${date===selected?'selected':''} ${date===localDate()?'today':''}" data-routine-day="${date}" aria-label="${label}" aria-pressed="${date===selected}">${short?'<small>'+SHORT_WEEK[(utcDate(date).getUTCDay()+6)%7]+'</small>':''}<strong>${Number(date.slice(-2))}</strong><span class="day-mark ${rows.length&&done===rows.length?'complete':''}">${rows.length?done+'/'+rows.length:'·'}</span></button>`;
}
function routineDateControls(day,step=7){
 return `<div class="row between routine-date-controls"><button class="secondary" data-routine-shift="-${step}" aria-label="Período anterior">‹</button><label class="sr-only" for="routine-date">Ir para a data</label><input id="routine-date" type="date" min="1900-01-01" max="2100-12-31" data-routine-date value="${day}"><button class="secondary" data-routine-shift="${step}" aria-label="Próximo período">›</button><button class="secondary" data-routine-day="${localDate()}">Hoje</button></div>`;
}
function routinePage(){
 const day=routineDay,idx=routineIndex(),days=weekDays(day),stats=weeklyStats(day);
 return back()+heading('Minha rotina')+`<div class="actions"><button class="secondary" data-open="calendar">Calendário</button><button class="secondary" data-open="routine-week">Resumo semanal</button><button class="secondary" data-open="routine-plans">Minhas recorrências</button></div><div class="panel">${routineDateControls(day)}<div class="week-strip">${days.map(d=>dayButton(d,day,agendaFor(d,data,idx),true)).join('')}</div><p class="note">Semana: ${stats.done} de ${stats.due} concluídas até hoje · ${stats.total} planejadas</p></div>`+agendaPanel(day);
}
function calendarPage(){
 const day=routineDay,first=monthFirst(day),start=mondayOf(first),next=shiftMonth(first,1),idx=routineIndex();
 const cells=[];for(let d=start;d<next||cells.length%7!==0;d=shiftDay(d,1)){cells.push(d);}
 return back()+heading('Calendário')+`<div class="panel"><div class="row between calendar-header"><button class="secondary" data-routine-month="-1" aria-label="Mês anterior">‹</button><strong>${monthLabel(day)}</strong><button class="secondary" data-routine-month="1" aria-label="Próximo mês">›</button></div><div class="calendar-grid">${SHORT_WEEK.map(s=>'<small class="calendar-weekday">'+s+'</small>').join('')}${cells.map(d=>d>=first&&d<next?dayButton(d,day,agendaFor(d,data,idx)):'<span class="calendar-blank"></span>').join('')}</div><div class="actions"><button class="secondary" data-routine-day="${localDate()}">Hoje</button><button class="secondary" data-open="routine-week">Resumo semanal</button></div></div>`+agendaPanel(day);
}
function weeklyPage(){
 const s=weeklyStats(routineDay);
 return back()+heading('Resumo semanal')+`<div class="panel">${routineDateControls(routineDay)}<h3>${dayLabel(s.start)} — ${dayLabel(s.end)}</h3><div class="routine-summary"><div><small>Concluídas até hoje</small><div class="stat">${s.done}/${s.due}</div></div><div><small>Aproveitamento</small><div class="stat">${s.rate===null?'—':s.rate+'%'}</div></div><div><small>Planejadas na semana</small><div class="stat">${s.total}</div></div><div><small>Não cumpridas em dias passados</small><div class="stat">${s.missed}</div></div></div><div class="progressbar" role="progressbar" aria-label="Aproveitamento semanal" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${s.rate||0}"><span style="width:${s.rate||0}%"></span></div><p class="note">O aproveitamento considera apenas atividades com data até hoje; não penaliza dias futuros.</p></div><div class="panel"><h3>Semana por dia</h3>${s.days.map(d=>`<button class="weekly-row" data-open="routine-day" data-id="${d.date}"><div><strong>${dayTitle(d.date)}</strong><small>${d.date>localDate()?'Planejado':d.total?'Concluídas':'Sem atividades'}</small></div><div class="week-bar"><span style="width:${d.total?100*d.done/d.total:0}%"></span></div><strong>${d.done}/${d.total}</strong></button>`).join('')}</div><div class="panel"><h3>Evolução na semana</h3><div class="routine-summary"><div><small>Tarefas concluídas nessa semana</small><div class="stat">${s.completed}</div></div><div><small>XP de tarefas e atividades</small><div class="stat">+${s.xp}</div></div></div><p class="note">XP pelas conclusões realizadas nesta semana, sem incluir bônus de marcos de hobbies.</p></div>`;
}
function planForm(p,kind='task'){
 const type=p?.kind||(kind==='habit'?'habit':'task'),locked=!!p&&(p.startDate<localDate()||data.tasks.some(t=>t.routineId===p.id));
 const ended=!!p?.endDate;
 const freq=p?.frequency||'daily',value=p?.xpReward||10,start=p?.startDate||routineDay;
 return back()+heading(p?'Editar recorrência':type==='habit'?'Novo hábito':'Nova tarefa recorrente')+`<form class="panel" data-form="routine-plan" data-id="${escapeHTML(p?.id||'')}" data-kind="${type}"><label for="title">Nome</label><input id="title" name="title" maxlength="140" required placeholder="${type==='habit'?'Ex.: Ler 15 minutos':'Ex.: Estudar drones'}" value="${escapeHTML(p?.title||'')}"><label for="body">Observações (opcional)</label><textarea id="body" name="body" maxlength="1000">${escapeHTML(p?.body||'')}</textarea><label for="frequency">Frequência</label><select id="frequency" name="frequency" ${locked||ended?'disabled':''}>${Object.entries(FREQ_LABELS).map(([v,n])=>`<option value="${v}" ${v===freq?'selected':''}>${n}</option>`).join('')}</select><label for="startDate">Data de início</label><input id="startDate" name="startDate" type="date" min="1900-01-01" max="2100-12-31" value="${start}" required ${locked||ended?'disabled':''}><p class="note">${locked||ended?'O período já começou. Encerre esta rotina e crie outra para mudar a frequência.':'Semanal: repete no dia da semana escolhido. Mensal: repete no mesmo dia, ou no último dia de meses mais curtos.'}</p><label for="xpReward">Dificuldade por conclusão</label><select id="xpReward" name="xpReward">${DIFFICULTIES.map(([v,n,x,pts])=>`<option value="${v}" ${x===value?'selected':''}>${n} · ${x} XP · ${statText(pts/100)} ponto</option>`).join('')}</select><label>Atributos (até 2)</label><div class="tags">${STATS.map(([k,n])=>`<label class="tag"><input type="checkbox" name="tags" value="${k}" data-task-tag ${p?.tags?.includes(k)?'checked':''}>${n}</label>`).join('')}</div><p class="note">Cada dia programado vale uma conclusão. Alterações nas recompensas não mudam conclusões registradas anteriormente.</p><div class="actions"><button class="primary" type="submit">Salvar ${type==='habit'?'hábito':'recorrência'}</button></div></form>`+(p&&!ended?`<div class="panel"><h3>Encerrar recorrência</h3><p class="note">A rotina é interrompida imediatamente. Conclusões e XP já conquistados são preservados.</p><button class="danger" data-end-routine="${escapeHTML(p.id)}">Encerrar</button></div>`:ended?`<p class="note">Encerrada em ${dayLabel(p.closedOn||p.endDate)}.</p>`:'')+(p?`<div class="panel"><h3>Excluir definitivamente</h3><p class="note">Remove a recorrência, suas conclusões e recompensas. Para preservar o progresso, use Encerrar.</p><button class="danger" data-delete-routine="${escapeHTML(p.id)}">Excluir recorrência</button></div>`:'');
}
function planCard(p){
 const n=p.kind==='habit'?habitStreak(p):0;
 return `<div class="panel routine-plan-card"><div class="row between"><div class="grow"><strong>${escapeHTML(p.title)}</strong><p class="note">${FREQ_LABELS[p.frequency]||'—'} · ${p.kind==='habit'?'Hábito':'Tarefa'} · ${num(p.xpReward)} XP</p></div><button class="secondary task-edit" data-open="edit-routine" data-id="${escapeHTML(p.id)}">Editar</button></div>${!p.endDate&&p.kind==='habit'?`<div class="streak"><strong>${n}</strong><small> ${n===1?'dia programado cumprido':'dias programados cumpridos'} em sequência</small></div>`:''}<p class="note">Início: ${dayLabel(p.startDate)}${p.endDate?' · Encerrada: '+dayLabel(p.closedOn||p.endDate):''}</p><div class="actions">${!p.endDate?`<button class="secondary task-edit" data-end-routine="${escapeHTML(p.id)}">Encerrar</button>`:''}<button class="danger" data-delete-routine="${escapeHTML(p.id)}">Excluir</button></div></div>`;
}
function plansPage(habitsOnly=false){
 const arr=data.routinePlans.filter(p=>!habitsOnly||p.kind==='habit');
 const active=arr.filter(p=>!p.endDate),archived=arr.filter(p=>p.endDate);
 return back()+heading(habitsOnly?'Hábitos':'Minhas recorrências')+`<div class="actions"><button class="primary" data-open="new-routine" data-id="habit">+ Hábito</button>${habitsOnly?'':'<button class="secondary" data-open="new-routine" data-id="task">+ Tarefa recorrente</button>'}<button class="secondary" data-open="routine">Ver rotina</button></div>`+section('Ativos',String(active.length))+(active.map(planCard).join('')||'<div class="panel empty">Nenhum registro ativo.</div>')+section('Encerrados',String(archived.length))+(archived.map(planCard).join('')||'<div class="panel empty">Nenhuma recorrência encerrada.</div>')+(habitsOnly&&data.habits.length?`<div class="panel"><h3>Hábitos de versões anteriores</h3><p class="note">Seus registros anteriores continuam disponíveis. Crie uma nova rotina para acompanhar frequência e XP.</p><button class="secondary" data-open="legacy-habits">Ver registros anteriores</button></div>`:'');
}
function setRoutineDone(id,day,done){
 const p=data.routinePlans.find(x=>x.id===id);
 if(!p||!isRoutineDate(day))return;
 const existing=routineIndex().get(id+'|'+day);
 if(done&&p.endDate){notify('Esta recorrência foi encerrada.');render();return;}
 if(!planOn(p,day)&&!existing?.done)return;
 if(done&&day>localDate()){notify('Esta prática está programada para uma data futura.');render();return;}
 if(existing){setTaskDone(existing,done);return;}
 if(!done)return;
 const newTask={id:uid(),routineId:p.id,routineKind:p.kind,dueDate:day,title:p.title,body:p.body||'',tags:[...p.tags],xpReward:p.xpReward,hobbyId:'',date:today(),done:true,completedDate:today(),completedISO:localDate()};
 newTask.rpgAward=taskReward(newTask);
 const before=data.xp;
 if(rpgChange(()=>data.tasks.unshift(newTask)))notify('+'+(data.xp-before)+' XP');
}
function homeRoutine(){
 const day=localDate(),rows=agendaFor(day),done=rows.filter(agendaDone).length;
 return `<div class="panel home-routine"><div class="row between"><div><h3>Minha rotina</h3><p class="note">${rows.length?done+' de '+rows.length+' atividades concluídas hoje':'Nenhuma atividade programada para hoje'}</p></div><button class="secondary" data-open="routine">Abrir →</button></div>${rows.length?`<div class="progressbar" role="progressbar" aria-label="Rotina de hoje" aria-valuemin="0" aria-valuemax="${rows.length}" aria-valuenow="${done}"><span style="width:${100*done/rows.length}%"></span></div>`:''}</div>`;
}

let routineDay=localDate();
let route={page:'home',id:''};
const known=new Set(['home','menu','tasks','edit-task','practice-task','scheduled-task','routine','routine-day','calendar','routine-week','routine-plans','new-routine','edit-routine','legacy-habits','new-area','edit-area','notes','progress','edit-stats','settings','sync','appearance','atlas','core','restore-preview','new-hobby','hobby','edit-hobby','finance-in','finance-out','cards','edit-card-payment','card-form','investments','new-investment','investment','edit-investment','accounts','account-form','transfers','edit-transfer','edit-finance','edit-investment-move','finance-month','wealth',...SECTIONS.map(s=>s[0])]);
function validRoute(r){return r&&known.has(r.page)?{page:r.page,id:String(r.id||'')}:{page:'home',id:''};}
function render(){
 const {page,id}=route;
 const h=data.hobbies.find(x=>x.id===id);
 const a=data.investments.find(x=>x.id===id);
 let output;
 switch(page){
  case'home':output=home();break;case'menu':output=menu();break;case'tasks':output=taskPage();break;case'edit-task':{const t=data.tasks.find(x=>x.id===id);output=t&&!t.routineId?back()+heading('Editar tarefa')+taskForm(t):t?.routineId?planForm(data.routinePlans.find(x=>x.id===t.routineId)):taskPage();break;}case'practice-task':output=h?back()+heading('Registrar prática')+taskForm(null,h):taskPage();break;
  case'routine':case'routine-day':output=routinePage();break;
  case'calendar':output=calendarPage();break;case'routine-week':output=weeklyPage();break;
  case'routine-plans':output=plansPage();break;case'habits':output=plansPage(true);break;
  case'legacy-habits':output=areaPage('habits');break;
  case'new-area':output=Object.hasOwn(AREAS,id)?areaForm(id):home();break;case'edit-area':output=resolveAreaEdit(id);break;
  case'new-routine':output=planForm(null,id);break;
  case'edit-routine':{const p=data.routinePlans.find(x=>x.id===id);output=p?planForm(p):plansPage();break;}
  case'scheduled-task':output=back()+heading('Nova tarefa programada')+taskForm(null,null,isRoutineDate(id)?id:localDate());break;
  case'notes':output=areaPage('notes');break;case'finance':output=finance();break;case'finance-in':output=financeList('in');break;case'finance-out':output=financeList('out');break;case'cards':output=cardPage();break;case'card-form':output=cardForm(data.creditCards.find(x=>x.id===id));break;case'edit-card-payment':{const r=data.cardPayments.find(x=>x.id===id);output=cardPage(r);break;}
  case'accounts':output=accounts();break;case'account-form':output=accountForm(data.accounts.find(x=>x.id===id));break;
  case'transfers':output=transfers();break;case'edit-transfer':output=transfers(data.transfers.find(x=>x.id===id));break;
  case'edit-finance':{const r=data.finance.find(x=>x.id===id);output=r?financeList(r.type,r):finance();break;}
  case'finance-month':output=monthSummary();break;case'wealth':output=wealth();break;
  case'edit-investment-move':{const r=data.investmentMoves.find(x=>x.id===id),asset=data.investments.find(x=>x.id===r?.assetId);output=r&&asset?investmentDetail(asset,r):investments();break;}
  case'investments':output=investments();break;case'new-investment':output=investmentForm();break;case'investment':output=a?investmentDetail(a):investments();break;case'edit-investment':output=a?investmentForm(a):investments();break;case'progress':output=progress();break;case'edit-stats':output=editStats();break;
  case'hobbies':output=hobbies();break;case'new-hobby':output=hobbyForm();break;case'hobby':output=h?hobbyDetail(h):hobbies();break;case'edit-hobby':output=h?hobbyForm(h):hobbies();break;
  case'atlas':output=atlasPage();break;case'sync':output=back()+heading('Sincronização')+'<div id="sync-root"></div>';break;case'settings':output=settings();break;case'appearance':output=appearance();break;case'core':output=corePage();break;case'restore-preview':output=restorePreview();break;
  default:{output=Object.hasOwn(AREAS,page)?areaPage(page):home();}
 }
 main.innerHTML=output;
 if(page==='sync'&&typeof CavernaSync!=='undefined'){
  CavernaSync.mount(document.getElementById('sync-root'),{
   pc:false,address:()=>atlasAddress(data.settings.atlasUrl),
   capture:()=>{
    if(loadError)throw Error('Restaure ou recupere os dados antes de sincronizar.');
    if(localStorage.getItem(KEY)!==lastStored)throw Error('Os registros mudaram em outra janela. Feche e reabra o aplicativo antes de sincronizar.');
    return {data,raw:lastStored,marker:JSON.stringify(data)};
   },
   unchanged:snap=>!loadError&&localStorage.getItem(KEY)===snap.raw&&JSON.stringify(data)===snap.marker,
   apply:(incoming,snap)=>{
    if(loadError||localStorage.getItem(KEY)!==snap.raw||JSON.stringify(data)!==snap.marker)throw Error('Os dados locais mudaram. Sincronize novamente.');
    const candidate=normalize(CavernaCore.validateDataset({...data,...incoming,settings:data.settings,corePermissions:data.corePermissions}));
    if(CavernaSync.stable(CavernaSync.project(candidate))!==CavernaSync.stable(incoming))throw Error('A cópia da central exige uma transformação de registros. Nenhum dado local foi substituído. Confira o backup de recuperação no PC.');
    const old=data;data=candidate;
    if(!save()){data=old;throw Error('Armazenamento local indisponível. Dados anteriores preservados.');}
   },
   exportSnapshot:(snapshot,source)=>downloadJSON(JSON.stringify(CavernaCore.backup({...data,...snapshot}),null,2),'caverna-sync-'+source+'-'+localDate()+'.json')
  });
 }
 document.querySelectorAll('nav button').forEach(b=>{const active=b.dataset.open===page||(['appearance','sync','core'].includes(page)&&b.dataset.open==='settings');b.classList.toggle('active',active);if(active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
}
function go(page,id=''){
 if(page==='routine-day'&&isRoutineDate(id)){routineDay=id;page='routine';id='';}
 const next=validRoute({page,id});
 if(next.page===route.page&&next.id===route.id)return;
 if(next.page==='home'){
  const depth=history.state?.cavernaDepth||0;
  if(depth>0){history.go(-depth);return;}
 }
 const depth=(history.state?.cavernaDepth||0)+1;
 history.pushState({...next,cavernaDepth:depth},'');
 route=next;render();window.scrollTo(0,0);
}
function replace(page,id=''){route=validRoute({page,id});history.replaceState({...route,cavernaDepth:history.state?.cavernaDepth||0},'');render();window.scrollTo(0,0);}
function backNav(){if((history.state?.cavernaDepth||0)>0)history.back();else if(route.page!=='home')replace('home');}
window.addEventListener('popstate',e=>{route=validRoute(e.state);render();window.scrollTo(0,0);});
history.replaceState({...route,cavernaDepth:0},'');
async function readPicture(file){
 if(!file||!file.size)return '';
 if(!['image/jpeg','image/png','image/webp','image/gif'].includes(file.type)||file.size>15*1024*1024)throw new Error('Escolha uma imagem JPG, PNG ou WebP de até 15 MB.');
 const bitmap=await createImageBitmap(file);
 const scale=Math.min(1,720/Math.max(bitmap.width,bitmap.height));
 const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
 canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
 return canvas.toDataURL('image/webp',.78);
}
function setTaskDone(x,done){
 if(!!x.done===done)return;
 if(done&&x.routineId&&data.routinePlans.find(p=>p.id===x.routineId)?.endDate){notify('Esta recorrência foi encerrada.');render();return;}
 if(done&&x.routineId&&x.dueDate>localDate()){notify('Esta prática está programada para uma data futura.');render();return;}
 const before=data.xp;
 if(rpgChange(()=>{x.done=done;x.completedDate=done?today():'';x.completedISO=done?localDate():'';if(done&&!x.rpgAward)x.rpgAward=taskReward(x);if(!done&&x.rpgAward&&!x.rpgAward.legacy)delete x.rpgAward;})){
  const delta=data.xp-before;if(delta)notify((delta>0?'+':'')+delta+' XP');
 }
}
function setActivityDone(h,a,done){
 if(!!a.done===done)return;
 rpgChange(()=>{a.done=done;a.completedDate=done?today():'';a.completedISO=done?localDate():'';if(done&&!a.legacyPaid&&!a.rpgAward)a.rpgAward={xp:10,stats:splitPoints(h.tags,10)};if(!done)delete a.rpgAward;});
}
document.addEventListener('click',e=>{
 const t=e.target.closest('button');if(!t)return;
 if(t.dataset.routineDay){if(isRoutineDate(t.dataset.routineDay)){routineDay=t.dataset.routineDay;render();}return;}
 if(t.dataset.routineShift){const day=shiftDay(routineDay,Number(t.dataset.routineShift));if(isRoutineDate(day)){routineDay=day;render();}return;}
 if(t.dataset.routineMonth){const day=shiftMonth(routineDay,Number(t.dataset.routineMonth));if(isRoutineDate(day)){routineDay=day;render();}return;}
 if(t.dataset.endRoutine){
  const p=data.routinePlans.find(x=>x.id===t.dataset.endRoutine&&!x.endDate);
  if(p&&confirm('Encerrar agora? As próximas conclusões serão bloqueadas e o XP conquistado será mantido.')){
   if(rpgChange(()=>{p.closedOn=localDate();p.endDate=shiftDay(p.closedOn,-1);})){notify('Recorrência encerrada.');if(route.page==='edit-routine')backNav();}
  }return;
 }
 if(t.dataset.deleteRoutine){
  const p=data.routinePlans.find(x=>x.id===t.dataset.deleteRoutine);
  if(!p)return;
  const completed=data.tasks.filter(x=>x.routineId===p.id&&x.done).length;
  if(confirm('Excluir definitivamente "'+p.title+'"? '+completed+' conclusão(ões) e as recompensas correspondentes serão removidas.')){
   if(rpgChange(()=>{data.routinePlans=data.routinePlans.filter(x=>x.id!==p.id);data.tasks=data.tasks.filter(x=>x.routineId!==p.id);})){notify('Recorrência excluída.');if(route.page==='edit-routine')backNav();}
  }return;
 }
 if(t.dataset.suggest){
  const h=data.hobbies.find(x=>x.id===t.dataset.hobby),suggestion=h&&hobbySuggestions(h).flat().find(x=>x.id===t.dataset.suggest);
  if(suggestion&&rpgChange(()=>data.tasks.unshift({id:uid(),title:suggestion.title,body:'',tags:suggestion.tags,xpReward:suggestion.xp,hobbyId:h.id,suggestionId:suggestion.id,date:today(),done:false})))notify('Sugestão adicionada às práticas.');
  return;
 }
 if(t.dataset.undo){
  const task=t.dataset.undo==='task'&&data.tasks.find(x=>x.id===t.dataset.id&&x.done);
  const h=t.dataset.undo==='activity'&&data.hobbies.find(x=>x.id===t.dataset.hobby);
  const a=h&&h.activities.find(x=>x.id===t.dataset.id&&x.done);
  if((task||a)&&confirm('Desfazer conclusão e retirar a recompensa correspondente?')){
   if(task)setTaskDone(task,false);else setActivityDone(h,a,false);
  }return;
 }
 if(t.dataset.open){go(t.dataset.open,t.dataset.id||'');return;}
 if(t.hasAttribute('data-back')){backNav();return;}
 if(t.dataset.theme){data.settings.theme=t.dataset.theme;data.settings.accent='';save();applyTheme();render();return;}
 if(t.dataset.delete){const k=t.dataset.delete,id=t.dataset.id;if(!LISTS.includes(k))return;
  if(k==='accounts'&&(data.finance.some(x=>x.accountId===id)||data.transfers.some(x=>x.from===id||x.to===id)||data.investmentMoves.some(x=>x.accountId===id)||data.cardPayments.some(x=>x.accountId===id))){notify('Remova ou altere os lançamentos vinculados antes de excluir a conta.');return;}
  if(k==='creditCards'&&(data.finance.some(x=>isCard(x)&&x.cardId===id)||data.cardPayments.some(x=>x.cardId===id))){notify('Este cartão tem histórico. Edite o nome ou remova os lançamentos vinculados antes de excluir.');return;}
  if(k==='finance'&&data.finance.some(x=>x.id===id&&isCard(x))&&!validCardLedger(data.finance.filter(x=>x.id!==id),data.cardPayments)){notify('Ajuste os pagamentos desse cartão antes de excluir a compra.');return;}
  if(k==='investments'&&data.investmentMoves.some(x=>x.assetId===id)){notify('Exclua as movimentações deste investimento primeiro.');return;}
  if(k==='investmentMoves'){
   const m=data.investmentMoves.find(x=>x.id===id);
   if(!m)return;
   const a=data.investments.find(x=>x.id===m.assetId);
   if(a&&UNIT_TYPES.has(a.type)&&movementTotals(data.investmentMoves.filter(x=>x.assetId===a.id&&x.id!==id)).quantity<0){notify('Esta exclusão deixaria a quantidade negativa. Remova as vendas relacionadas primeiro.');return;}
  }
  if(k==='routinePlans'){return;}
  if(k==='tasks'&&data.tasks.find(x=>x.id===id)?.routineId){notify('Desmarque a atividade na rotina para desfazer a conclusão.');return;}
  if(k==='tasks'){if(confirm('Excluir tarefa? A recompensa da conclusão será retirada.'))rpgChange(()=>{data.tasks=data.tasks.filter(x=>x.id!==id);});return;}
  if(k==='hobbies'&&data.tasks.some(x=>x.hobbyId===id)){notify('Desvincule as tarefas de prática antes de excluir este hobby.');return;}
  if(k==='hobbies'){if(confirm('Excluir hobby e suas atividades?')){if(rpgChange(()=>{data.hobbies=data.hobbies.filter(x=>x.id!==id);}))backNav();}return;}
  if(!confirm('Excluir este registro?'))return;
  if(!setList(k,data[k].filter(x=>x.id!==id)))return;
  if(k==='hobbies'||k==='investments')backNav();else render();return;
 }
 if(t.dataset.removeActivity){const h=data.hobbies.find(x=>x.id===t.dataset.hobby);if(h&&confirm('Excluir esta atividade?')){rpgChange(()=>{h.activities=h.activities.filter(a=>a.id!==t.dataset.removeActivity);});}return;}
 if(t.dataset.action==='snapshot-wealth'){
  const d=localDate(),sum=financeSummary(),record={id:uid(),date:d,own:sum.own,cash:sum.cash,invested:sum.invested,third:sum.third,card:sum.card};
  if(data.wealthHistory.some(x=>x.date===d)&&!confirm('Atualizar o registro patrimonial de hoje?'))return;
  if(setList('wealthHistory',[record,...data.wealthHistory.filter(x=>x.date!==d)])){render();notify('Patrimônio registrado.');}return;
 }
 if(t.dataset.action==='export'){
  try{
   if(loadError){downloadJSON(localStorage.getItem(KEY)||'{}','caverna-dados-recuperacao.json');notify('Arquivo original exportado para recuperação.');}
   else{downloadJSON(JSON.stringify(CavernaCore.backup(data),null,2),'caverna-backup-'+localDate()+'.json');notify('Backup preparado. Confira os downloads.');}
  }catch(err){notify('Não foi possível exportar: '+err.message);}
  return;
 }
 if(t.dataset.action==='import'){document.getElementById('import-file').click();return;}
 if(t.dataset.action==='restore-cancel'){pendingRestore=null;backNav();return;}
 if(t.dataset.action==='restore-confirm'){
  if(!pendingRestore||route.page!=='restore-preview')return;
  if(!confirm('Substituir os seus dados pelos registros deste backup?'))return;
  const candidate=pendingRestore.candidate;
  if(replaceDataSafely(candidate)){pendingRestore=null;notify('Backup restaurado. Permissões de leitura desativadas.');}
  return;
 }
 if(t.dataset.action==='core-context'){
  if(loadError)return notify('Restaure seus dados antes de exportar contexto.');
  const scopes=Object.entries(CavernaCore.normalizePermissions(data.corePermissions)).filter(([k,v])=>v===true).map(([k])=>k);
  if(!scopes.length)return notify('Autorize pelo menos uma área e salve as permissões.');
  if(!confirm('Gerar arquivo de contexto contendo: '+scopes.map(k=>CavernaCore.groups[k].title).join(', ')+'? O arquivo não será criptografado.'))return;
  try{downloadJSON(JSON.stringify(CavernaCore.context(data,scopes),null,2),'caverna-contexto-ia-'+localDate()+'.json');notify('Contexto preparado. Confira os downloads.');}catch(err){notify(err.message);}
  return;
 }
 if(t.dataset.action==='core-revoke'){
  const old=data.corePermissions;data.corePermissions=CavernaCore.normalizePermissions();
  if(save())notify('Todas as permissões foram desativadas.');else data.corePermissions=old;
  render();return;
 }
 if(t.dataset.action==='clear'&&confirm('Apagar permanentemente todos os registros deste aparelho? Exporte um backup antes.')){
  if(replaceDataSafely(defaultData())){pendingRestore=null;notify('Dados apagados.');}
 }

});
document.addEventListener('input',e=>{if(e.target.dataset.range)document.getElementById('val-'+e.target.dataset.range).textContent=statText(e.target.value);});
document.addEventListener('change',async e=>{
 const t=e.target;
 if(t.dataset.routineCheck){setRoutineDone(t.dataset.routineCheck,t.dataset.date,t.checked);return;}
 if(t.hasAttribute?.('data-routine-date')){if(isRoutineDate(t.value)){routineDay=t.value;render();}return;}
 if(t.hasAttribute?.('data-task-tag')){
  const tags=t.closest('form').querySelectorAll('[data-task-tag]:checked');
  if(tags.length>2){t.checked=false;notify('Escolha no máximo dois atributos.');}return;
 }
 if(t.hasAttribute?.('data-fin-category')){
  const card=t.value===CARD_CATEGORY,field=document.getElementById('fin-account-field'),select=document.getElementById('accountId'),note=document.getElementById('fin-card-note');
  const cardFieldEl=document.getElementById('fin-card-field'),cardSelect=document.getElementById('cardId');
  if(field&&select&&note){field.hidden=card;select.disabled=card;select.required=!card&&!t.closest('form')?.dataset.id;note.hidden=!card;}
  if(cardFieldEl&&cardSelect){cardFieldEl.hidden=!card;cardSelect.disabled=!card;cardSelect.required=card;}return;
 }
 if(t.hasAttribute?.('data-fin-month')){selectedMonth=t.value;render();return;}
 if(t.hasAttribute?.('data-move-destination')){const section=document.getElementById('move-account');if(section)section.hidden=t.value!=='account';return;}
 if(t.hasAttribute?.('data-investment-move-type')){
  const field=document.getElementById('quantity-field'),input=document.getElementById('quantity');
  const selection=document.getElementById('destination'),retained=selection?.querySelector('option[value=retained]');if(retained){retained.disabled=t.value!=='income';if(retained.disabled&&selection.value==='retained'){selection.value='account';document.getElementById('move-account').hidden=false;}}
  if(field&&input){field.hidden=t.value==='income';input.required=!field.hidden;input.disabled=field.hidden;}
  return;
 }
 if(t.id==='import-file'&&t.files?.[0]){
  const file=t.files[0];t.value='';pendingRestore=null;
  try{
   const raw=JSON.parse(await file.text()),info=CavernaCore.inspectBackup(raw),candidate=normalize(info.data);
   candidate.corePermissions=CavernaCore.normalizePermissions();
   pendingRestore={info,candidate};go('restore-preview');render();
  }catch(err){notify('Não foi possível restaurar: '+err.message);}
  return;
 }
 if(t.dataset.check&&CHECKABLE.has(t.dataset.check)){
  const x=data[t.dataset.check].find(a=>a.id===t.dataset.id);if(!x)return;
  if(t.dataset.check==='tasks'){
   setTaskDone(x,t.checked);return;
  }
  const k=t.dataset.check;
  if(Object.hasOwn(AREAS,k)){
   if(!!x.done===!!t.checked)return;
   const status=t.checked?'done':x.statusBeforeDone==='planned'?'planned':'active';
   const record=areaStatusRecord({...x},status,x);
   setList(k,data[k].map(r=>r.id===x.id?record:r));render();return;
  }
  x.done=t.checked;x.completedDate=x.done?today():'';save();render();return;
 }
 if(t.dataset.activity){
  const h=data.hobbies.find(x=>x.id===t.dataset.hobby);const a=h?.activities.find(x=>x.id===t.dataset.activity);if(!a)return;
  setActivityDone(h,a,t.checked);
 }
});
document.addEventListener('submit',async e=>{
 const f=e.target.closest('[data-form]');if(!f)return;e.preventDefault();
 const k=f.dataset.form,fd=new FormData(f),obj=Object.fromEntries(fd.entries());
 if(k==='atlas-link'){
  const raw=String(obj.atlasUrl||'').trim(),url=atlasAddress(raw);
  if(raw&&!url){notify('Use o endereço HTTPS privado do PC com a porta 53713.');return;}
  const before=data.settings;data.settings={...before,atlasUrl:url};
  if(!save()){data.settings=before;return;}render();notify(url?'Endereço salvo.':'Endereço removido.');return;
 }
 if(k==='core-permissions'){
  const old=data.corePermissions,selected=new Set(fd.getAll('scope'));
  data.corePermissions=CavernaCore.normalizePermissions(Object.fromEntries([...selected].map(k=>[k,true])));
  if(save())notify('Permissões salvas.');else data.corePermissions=old;
  render();return;
 }
 if(k==='settings'){
   data.settings={...data.settings,name:String(obj.name||'').trim(),accent:obj.customAccent?String(obj.accent):'',splash:!!obj.splash};save();applyTheme();render();notify('Preferências salvas.');return;
 }
 if(k==='progress'){
   if(STATS.some(([k])=>obj[k]===''||!Number.isFinite(Number(obj[k]))||num(obj[k])<0||num(obj[k])>200)){notify('Informe valores entre 0 e 200.');return;}
   if(rpgChange(()=>{const current=rewardContributions(data);STATS.forEach(([k])=>data.rpgBase.stats[k]=statRound(clamp(obj[k])-current.stats[k]));recalcRpg(data);data.progress.unshift({id:uid(),date:today(),body:obj.body,stats:{...data.currentStats}});}))backNav();return;
 }
 if(k==='area-record'){
  const area=f.dataset.area;
  if(!Object.hasOwn(AREAS,area))return;
  const a=AREAS[area],old=data[area].find(x=>x.id===f.dataset.id),title=String(obj.title||'').trim();
  if(!title||!validDate(obj.dateISO)||f.dataset.id&&!old){notify('Confira o título e a data.');return;}
  let record={...old,id:old?.id||uid(),title:title.slice(0,140),body:String(obj.body||''),dateISO:obj.dateISO,date:dateLabel(obj.dateISO)};
  for(const field of a.fields){
   const value=String(obj[field.key]??'').trim();
   if(field.choices&&value&&!field.choices.includes(value)&&value!==old?.[field.key]){notify('Confira '+field.label.toLowerCase()+'.');return;}
   if(field.type==='number'&&value&&(!/^\d+$/.test(value)||Number(value)>field.max)){notify('Confira a duração.');return;}
   if(field.type==='date'&&value&&!validDate(value)){notify('Confira o prazo.');return;}
   if(field.type==='time'&&value&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)){notify('Confira o horário.');return;}
   record[field.key]=field.type==='number'&&value!==''?Number(value):value.slice(0,160);
  }
  if(a.track){
   if(!Object.hasOwn(AREA_STATUS,obj.status)){notify('Confira a situação.');return;}
   record=areaStatusRecord(record,obj.status,old);
  }
  if(setList(area,old?data[area].map(x=>x.id===old.id?record:x):[record,...data[area]])){
   backNav();notify('Registro salvo.');
  }
  return;
 }
 if(k==='routine-plan'){
  const old=data.routinePlans.find(x=>x.id===f.dataset.id),kind=old?.kind||f.dataset.kind;
  if(f.dataset.id&&!old){notify('Recorrência não encontrada.');return;}
  const locked=!!old&&(old.startDate<localDate()||data.tasks.some(t=>t.routineId===old.id)||!!old.endDate);
  const frequency=locked?old.frequency:obj.frequency,startDate=locked?old.startDate:obj.startDate;
  const title=String(obj.title||'').trim(),tags=validTags(fd.getAll('tags')),value=Number(obj.xpReward);
  if(!title||!['habit','task'].includes(kind)||!Object.hasOwn(FREQ_LABELS,frequency)||!isRoutineDate(startDate)||tags.length>2||![10,20,40].includes(value)){notify('Confira nome, frequência, data, dificuldade e atributos.');return;}
  const record={...old,id:old?.id||uid(),title:title.slice(0,140),body:String(obj.body||'').slice(0,1000),kind,frequency,startDate,xpReward:value,tags,endDate:old?.endDate||'',closedOn:old?.closedOn||''};
  if(rpgChange(()=>{data.routinePlans=old?data.routinePlans.map(x=>x.id===old.id?record:x):[record,...data.routinePlans];})){notify('Recorrência salva.');backNav();}return;
 }
 if(k==='task-rpg'){
   const title=String(obj.title||'').trim(),tags=validTags(fd.getAll('tags')),old=data.tasks.find(x=>x.id===f.dataset.id),value=Number(obj.xpReward);
   if(old?.routineId){notify('Edite a recorrência pela rotina.');return;}
   if(obj.dueDate&&!isRoutineDate(obj.dueDate)){notify('Confira a data programada.');return;}
   if(!title||tags.length>2||(![10,20,40].includes(value)&&!(old?.xpReward===30&&value===30))){notify('Confira descrição, dificuldade e atributos.');return;}
   const hobbyId=data.hobbies.some(h=>h.id===obj.hobbyId)?obj.hobbyId:'';
   const record={...old,id:old?.id||uid(),title:title.slice(0,140),body:String(obj.body||'').slice(0,1000),tags,xpReward:value,hobbyId,date:old?.date||today(),dueDate:obj.dueDate||'',done:!!old?.done};
   if(record.done){
    const same=old&&value===num(old.xpReward)&&JSON.stringify(tags)===JSON.stringify(old.tags||[]);
    record.rpgAward=same&&old.rpgAward?old.rpgAward:taskReward(record);
   }else if(!old?.rpgAward?.legacy||value!==num(old.xpReward)||JSON.stringify(tags)!==JSON.stringify(old.tags||[])){delete record.rpgAward;}
   if(rpgChange(()=>{data.tasks=old?data.tasks.map(t=>t.id===old.id?record:t):[record,...data.tasks];})){
    if(old||route.page==='practice-task'||route.page==='scheduled-task')backNav();notify('Tarefa salva.');
   }return;
 }
 const validNonnegative=v=>v!==''&&Number.isFinite(Number(v))&&Number(v)>=0&&Number(v)<=999999999.99&&Math.abs(Number(v)*100-cents(v))<.0001;
 const existsAccount=id=>data.accounts.some(x=>x.id===id);
 const persist=(list,record,old)=>setList(list,old?data[list].map(x=>x.id===old.id?record:x):[record,...data[list]]);
 if(k==='credit-card'){
  const old=data.creditCards.find(x=>x.id===f.dataset.id),title=String(obj.title||'').trim().slice(0,80);
  if(!title||f.dataset.id&&!old){notify('Confira o nome do cartão.');return;}
  if(persist('creditCards',{...old,id:old?.id||uid(),title},old)){backNav();notify('Cartão salvo.');}return;
 }
 if(k==='account'){
  const old=data.accounts.find(x=>x.id===f.dataset.id),title=String(obj.title||'').trim();
  if(!title||!validNonnegative(obj.opening)||!validNonnegative(obj.thirdParty)){notify('Confira nome e valores.');return;}
  const record={...old,id:old?.id||uid(),title:title.slice(0,80),opening:cents(obj.opening)/100,thirdParty:cents(obj.thirdParty)/100};
  if(persist('accounts',record,old)){backNav();notify('Conta salva.');}return;
 }
 if(k==='transfer'){
  const old=data.transfers.find(x=>x.id===f.dataset.id);
  if(!existsAccount(obj.from)||!existsAccount(obj.to)||obj.from===obj.to||!validAmount(obj.amount)||!validDate(obj.date)){notify('Escolha contas diferentes, valor e data válidos.');return;}
  const record={id:old?.id||uid(),from:obj.from,to:obj.to,amount:cents(obj.amount)/100,date:obj.date,body:String(obj.body||'').slice(0,500)};
  if(persist('transfers',record,old)){if(old)backNav();else render();notify('Transferência salva.');}return;
 }
 if(k==='asset-value'){
  const a=data.investments.find(x=>x.id===f.dataset.id);
  if(!a||!validNonnegative(obj.value)){notify('Confira o valor.');return;}
  const record={...a,adjustment:(cents(obj.value)-cents(assetLedger(a)))/100,valuedAt:localDate()};
  if(persist('investments',record,a)){render();notify('Valor atualizado.');}return;
 }
 if(k==='finance'){
   const title=String(obj.title||'').trim(),type=f.dataset.type;
   if(!title){notify('Preencha a descrição.');return;}
   if(!['in','out'].includes(type)||!validAmount(obj.amount)||!validDate(obj.date)){notify('Confira o valor e a data.');return;}
   const old=data.finance.find(x=>x.id===f.dataset.id);
   if(f.dataset.id&&!old){notify('Movimentação não encontrada.');return;}
   const card=type==='out'&&obj.category===CARD_CATEGORY;
   if(card&&!data.creditCards.some(c=>c.id===obj.cardId)){notify('Selecione ou cadastre um cartão.');return;}
   if(!card&&(!old||isCard(old)||obj.accountId)&&!existsAccount(obj.accountId)){notify('Selecione uma conta cadastrada.');return;}
   const record={...old,id:old?.id||uid(),title,type,amount:cents(obj.amount)/100,date:obj.date,body:String(obj.body||'').slice(0,500),accountId:card?'':obj.accountId||'',category:ownCategories[type].includes(obj.category)?obj.category:'Outros'};
   if(card)record.cardId=obj.cardId;else delete record.cardId;
   if(!validCardLedger([...data.finance.filter(x=>x.id!==old?.id),record],data.cardPayments)){notify('Ajuste os pagamentos vinculados antes de reduzir ou mover compras deste cartão.');return;}
   if(persist(k,record,old)){if(old)backNav();else render();notify('Movimentação registrada.');}return;
 }
 if(k==='card-payment'){
  const old=data.cardPayments.find(x=>x.id===f.dataset.id);
  if(f.dataset.id&&!old){notify('Pagamento não encontrado.');return;}
  if(!existsAccount(obj.accountId)||!data.creditCards.some(c=>c.id===obj.cardId)||!validAmount(obj.amount)||!validDate(obj.date)){notify('Confira o cartão, a conta, o valor e a data.');return;}
  const record={...old,id:old?.id||uid(),cardId:obj.cardId,accountId:obj.accountId,amount:cents(obj.amount)/100,date:obj.date,body:String(obj.body||'').slice(0,500)};
  if(!validCardLedger(data.finance,[...data.cardPayments.filter(x=>x.id!==old?.id),record])){notify('O pagamento não pode superar a dívida deste cartão.');return;}
  if(persist('cardPayments',record,old)){if(old)backNav();else render();notify('Pagamento registrado.');}return;
 }
 if(k==='investment'){
   const title=String(obj.title||'').trim(),old=data.investments.find(x=>x.id===f.dataset.id);
   if(f.dataset.id&&!old){notify('Investimento não encontrado.');return;}
   const locked=old&&data.investmentMoves.some(x=>x.assetId===old.id);
   const type=locked?old.type:obj.type;
   if(!title||!ASSET_TYPES.includes(type)||!validNonnegative(obj.thirdParty)){notify('Informe o nome e o tipo do investimento.');return;}
   const record={...old,id:old?.id||uid(),title:title.slice(0,80),type,broker:String(obj.broker||'').trim().slice(0,80),thirdParty:cents(obj.thirdParty)/100};
   if(setList('investments',old?data.investments.map(x=>x.id===old.id?record:x):[record,...data.investments])){
    if(old)backNav();else replace('investment',record.id);
    notify('Investimento salvo.');
   }return;
 }
 if(k==='investment-move'){
   const a=data.investments.find(x=>x.id===f.dataset.id),kind=obj.kind;
   if(!a||!Object.hasOwn(MOVE_LABELS,kind)||!validAmount(obj.amount)||!validDate(obj.date)){notify('Confira os dados da movimentação.');return;}
   const requiresUnits=UNIT_TYPES.has(a.type)&&kind!=='income';
   const rawQuantity=Number(obj.quantity);
   if(requiresUnits&&(!Number.isFinite(rawQuantity)||rawQuantity<.00000001||rawQuantity>999999999||Math.abs(rawQuantity-units(rawQuantity))>1e-10)){notify('Informe uma quantidade válida, com até 8 casas decimais.');return;}
   const quantity=requiresUnits?units(rawQuantity):0;
   const old=data.investmentMoves.find(x=>x.id===f.dataset.moveId),destination=obj.destination;
   if(!['account','retained','historical'].includes(destination)||(destination==='retained'&&kind!=='income')||(destination==='account'&&!existsAccount(obj.accountId))){notify('Confira o tratamento do dinheiro e a conta.');return;}
   const record={...old,id:old?.id||uid(),assetId:a.id,kind,amount:cents(obj.amount)/100,quantity,date:obj.date,body:String(obj.body||'').slice(0,500),destination,accountId:destination==='account'?obj.accountId:''};
   if(UNIT_TYPES.has(a.type)&&movementTotals([...data.investmentMoves.filter(x=>x.assetId===a.id&&x.id!==old?.id),record]).quantity<0){notify('A quantidade ficaria negativa.');return;}
   if(persist('investmentMoves',record,old)){if(old)backNav();else render();notify('Movimentação registrada.');}return;
 }
 const title=String(obj.title||'').trim();if(!title){notify('Preencha o nome ou título.');return;}
 if(k==='hobby'){
   const h=data.hobbies.find(x=>x.id===f.dataset.id);const btn=f.querySelector('button[type=submit],button.primary');if(btn)btn.disabled=true;
   try{
    let image=await readPicture(fd.get('image'));if(!image&&!obj.removeImage)image=h?.image||'';
    const record={...h,id:h?.id||uid(),title,body:String(obj.body||''),interests:String(obj.interests||''),experience:obj.experience,assessment:obj.assessment,tags:fd.getAll('tags').filter(v=>STATS.some(([s])=>s===v)),image,date:h?.date||today(),activities:h?.activities||['Pesquisar os fundamentos e a história','Conhecer os materiais e cuidados de segurança','Assistir a uma demonstração ou tutorial','Experimentar uma atividade inicial compatível com minha experiência'].map(title=>({id:uid(),title,done:false,rewardClaimed:false}))};
    const old=data.hobbies;
    data.hobbies=h?data.hobbies.map(x=>x.id===h.id?record:x):[record,...data.hobbies];
    if(!save()){data.hobbies=old;return;}replace('hobby',record.id);notify('Ficha salva.');
   }catch(err){notify(err.message||'Erro ao salvar imagem.');}finally{if(btn)btn.disabled=false;}return;
 }
 if(k==='activity'){
   const h=data.hobbies.find(x=>x.id===f.dataset.id);if(h){h.activities.push({id:uid(),title,done:false,rewardClaimed:false});save();render();}return;
 }
 if(Object.hasOwn(AREAS,k))return;
 if(!LISTS.includes(k)||['tasks','hobbies','progress','xpLog','finance','investments','investmentMoves','accounts','transfers','wealthHistory','routinePlans','cardPayments','creditCards'].includes(k))return;
 const record={...obj,id:uid(),title,date:today()};
 if(CHECKABLE.has(k))record.done=false;
 if(k==='tasks'){record.xpReward=[10,20,30].includes(Number(obj.xpReward))?Number(obj.xpReward):10;record.xpClaimed=false;}
 data[k].unshift(record);save();render();
});
applyTheme();render();
const splash=document.getElementById('splash');
if(data.settings.splash&&window.matchMedia('(prefers-reduced-motion: reduce)').matches===false){setTimeout(()=>{splash.classList.add('hide');setTimeout(()=>splash.hidden=true,350);},1100);}else splash.hidden=true;
if(loadError)notify('Dados anteriores não puderam ser lidos. Não apague o armazenamento; exporte o backup em Configurações.');
if('serviceWorker' in navigator && location.protocol.startsWith('http'))window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
