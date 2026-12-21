'use strict';
const KEY='caverna-v1';
const VERSION=4;
const STATS=[['strength','Força'],['endurance','Resistência'],['agility','Agilidade'],['dexterity','Destreza'],['intellect','Intelecto'],['discipline','Disciplina']];
const SECTIONS=[
 ['finance','Finanças','R$','Entradas e despesas'],
 ['books','Biblioteca','▤','Livros e mangás'],
 ['media','Filmes e séries','▶','Sua lista para assistir'],
 ['health','Treinos e saúde','♡','Registros pessoais'],
 ['food','Alimentação','◉','Refeições e observações'],
 ['study','Estudos','✎','Aprendizado e cursos'],
 ['projects','Projetos pessoais','⌘','Ideias e próximos passos'],
 ['goals','Metas','◎','Objetivos de longo prazo'],
 ['hobbies','Hobbies','◇','Explore novos interesses'],
 ['habits','Hábitos','✓','Rotinas e acompanhamento']
];
const CHECKABLE=new Set(['tasks','goals','books','media','study','projects','habits']);
const LISTS=['tasks','notes','goals','finance','books','media','habits','study','projects','health','food','progress','xpLog','hobbies'];
const main=document.getElementById('main');
const escapeHTML=(s='')=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=(x)=>Number.isFinite(Number(x))?Number(x):0;
const clamp=(x)=>Math.max(0,Math.min(100,Math.round(num(x))));
const uid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
const today=()=>new Date().toLocaleDateString('pt-BR');
const money=(v)=>num(v).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
function defaultData(){return {...Object.fromEntries(LISTS.map(k=>[k,[]])),xp:0,currentStats:Object.fromEntries(STATS.map(([k])=>[k,0])),settings:{theme:'gold',accent:'',name:'',splash:true},schemaVersion:VERSION};}
function normalizeStats(old={}){
 return {...old,strength:clamp(old.strength),endurance:clamp(old.endurance??old.conditioning),agility:clamp(old.agility??old.speed),dexterity:clamp(old.dexterity),intellect:clamp(old.intellect??old.knowledge),discipline:clamp(old.discipline??old.focus??old.mindset)};
}
function normalize(saved={}){
 if(!saved||typeof saved!=='object'||Array.isArray(saved))throw new Error('Backup inválido.');
 const d={...defaultData(),...saved};
 for(const k of LISTS){d[k]=Array.isArray(d[k])?d[k].filter(x=>x&&typeof x==='object').map(x=>({...x,id:String(x.id||uid())})):[];}
 d.settings={...defaultData().settings,...(saved.settings||{})};
 d.settings.name=typeof d.settings.name==='string'?d.settings.name.slice(0,60):'';
 d.currentStats=normalizeStats(saved.currentStats||{});
 d.progress=d.progress.map(x=>({...x,stats:normalizeStats(x.stats||{})}));
 d.hobbies=d.hobbies.map(h=>({...h,tags:Array.isArray(h.tags)?h.tags.filter(k=>STATS.some(([s])=>s===k)):[],activities:Array.isArray(h.activities)?h.activities.filter(a=>a&&typeof a==='object').map(a=>({...a,id:String(a.id||uid())})):[]}));
 d.xp=Math.max(0,num(d.xp));d.schemaVersion=VERSION;return d;
}
let data, loadError=false;
try{data=normalize(JSON.parse(localStorage.getItem(KEY)||'{}'));}catch(e){data=defaultData();loadError=true;}
function save(){
 if(loadError){notify('Não foi possível abrir os dados anteriores. Exporte ou restaure um backup antes de salvar.');return false;}
 try{localStorage.setItem(KEY,JSON.stringify(data));return true;}catch(e){notify('Armazenamento cheio ou indisponível. Exporte um backup.');return false;}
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
function radar(){
 const cx=180,cy=130,r=82;
 const point=(i,f)=>{let a=(i*60-90)*Math.PI/180;return [cx+Math.cos(a)*r*f,cy+Math.sin(a)*r*f];};
 const pts=(f)=>STATS.map((_,i)=>point(i,f).map(n=>n.toFixed(1)).join(',')).join(' ');
 const values=STATS.map(([k],i)=>point(i,clamp(data.currentStats[k])/100));
 const title=STATS.map(([k,n])=>n+': '+clamp(data.currentStats[k])+' de 100').join(', ');
 return `<svg class="radar" viewBox="0 0 360 260" role="img" aria-label="${escapeHTML(title)}"><title>${escapeHTML(title)}</title>${[.25,.5,.75,1].map(f=>`<polygon class="gridline" points="${pts(f)}"/>`).join('')}${STATS.map((_,i)=>{let [x,y]=point(i,1);return `<line class="axis" x1="${cx}" y1="${cy}" x2="${x}" y2="${y}"/>`;}).join('')}<polygon class="shape" points="${values.map(p=>p.join(',')).join(' ')}"/>${values.map(([x,y])=>`<circle class="dot" cx="${x}" cy="${y}" r="3"/>`).join('')}${STATS.map(([k,n],i)=>{let [x,y]=point(i,1.23);return `<text x="${x}" y="${y-2}" text-anchor="middle">${n}<tspan x="${x}" dy="14" fill="var(--accent)">${clamp(data.currentStats[k])}</tspan></text>`;}).join('')}</svg>`;
}
const back=()=>'<button class="back" data-back>← Voltar</button>';
const heading=(x)=>`<h2>${x}</h2>`;
const section=(t,sub='')=>`<div class="section-title"><h3>${t}</h3>${sub?'<small>'+sub+'</small>':''}</div>`;
const tile=([id,n,ic,d])=>`<button class="tile" data-open="${id}"><span class="glyph" aria-hidden="true">${ic}</span><strong>${n}</strong><small>${d}</small></button>`;
function home(){
 const name=data.settings.name.trim();
 return `<section class="hero"><h2>${name?'Bem-vindo, '+escapeHTML(name)+'.':'Bem-vindo à Caverna.'}</h2><p>Disciplina. Evolução. Liberdade.</p></section>
 <div class="dashboard"><div class="panel"><div class="row between"><h3>Minha evolução</h3><button class="secondary" data-open="progress">Ficha →</button></div>${radar()}<small>Atributos pessoais · 0 a 100</small></div><div>${levelPanel()}<div class="grid"><button class="tile" data-open="tasks"><div class="stat">${data.tasks.filter(x=>!x.done).length}</div><small>Tarefas pendentes</small></button><button class="tile" data-open="hobbies"><div class="stat">${data.hobbies.length}</div><small>Hobbies</small></button></div></div></div>
 ${section('Acesso rápido')}<div class="grid area-grid">${SECTIONS.filter(s=>['study','projects','hobbies','health','finance','books'].includes(s[0])).map(tile).join('')}</div><div class="actions"><button class="secondary wide" data-open="menu">Ver todas as áreas →</button></div>`;
}
function menu(){return back()+heading('Meu espaço')+`<p class="intro">Todas as áreas do seu espaço pessoal.</p><button class="tile wide" data-open="progress"><span class="glyph">◇</span><strong>Ficha de personagem</strong><small>Nível, atributos e evolução</small></button>`+section('Minhas áreas')+`<div class="grid area-grid">${SECTIONS.map(tile).join('')}</div>`;}
function listPage(id,title,placeholder){
 const arr=data[id]||[],check=CHECKABLE.has(id);
 const row=(x)=>`<div class="item">${check?`<input type="checkbox" aria-label="Concluir ${escapeHTML(x.title)}" data-check="${id}" data-id="${escapeHTML(x.id)}" ${x.done?'checked':''}>`:''}<div class="desc ${x.done?'done':''}"><strong>${escapeHTML(x.title||'Sem título')}</strong>${x.body?`<p class="note hobby-note">${escapeHTML(x.body)}</p>`:''}<div class="note">${escapeHTML(x.date||'')}${id==='tasks'?' · '+num(x.xpReward||10)+' XP':''}${x.done&&x.completedDate?' · concluído '+escapeHTML(x.completedDate):''}</div></div><button class="danger" data-delete="${id}" data-id="${escapeHTML(x.id)}" aria-label="Excluir registro">✕</button></div>`;
 const group=(a,msg)=>`<div class="panel">${a.length?a.map(row).join(''):`<div class="empty">${msg}</div>`}</div>`;
 return back()+heading(title)+`<form class="panel" data-form="${id}"><label for="title">${placeholder}</label><input id="title" name="title" maxlength="140" required placeholder="Escreva aqui..."><label for="body">Observações (opcional)</label><textarea id="body" name="body" placeholder="Detalhes..."></textarea>${id==='tasks'?'<label for="xpReward">Recompensa de XP</label><select id="xpReward" name="xpReward"><option value="10">Fácil · 10 XP</option><option value="20">Média · 20 XP</option><option value="30">Difícil · 30 XP</option></select>':''}<div class="actions"><button class="primary" type="submit">Adicionar</button></div></form>`+(check?section('Pendentes',String(arr.filter(x=>!x.done).length))+group(arr.filter(x=>!x.done),'Nenhum item pendente.')+section('Concluídos',String(arr.filter(x=>x.done).length))+group(arr.filter(x=>x.done),'Nenhum item concluído.'):section('Registros',String(arr.length))+group(arr,'Ainda não há registros.'));
}
function notes(){return back()+heading('Notas e diário')+`<form class="panel" data-form="notes"><label for="title">Título</label><input id="title" name="title" required maxlength="140" placeholder="Uma ideia..."><label for="body">Anotação</label><textarea id="body" name="body" placeholder="Escreva livremente..."></textarea><div class="actions"><button class="primary">Salvar nota</button></div></form>`+data.notes.map(x=>`<article class="panel"><div class="row"><strong class="grow">${escapeHTML(x.title)}</strong><button class="danger" data-delete="notes" data-id="${escapeHTML(x.id)}" aria-label="Excluir nota">✕</button></div><p class="hobby-note">${escapeHTML(x.body)}</p><small>${escapeHTML(x.date)}</small></article>`).join('');}
function finance(){
 let total=data.finance.reduce((s,x)=>s+(x.type==='in'?1:-1)*num(x.amount),0);
 return back()+heading('Finanças')+`<div class="panel"><small>Saldo dos registros</small><div class="stat">${money(total)}</div></div><form class="panel" data-form="finance"><label for="title">Descrição</label><input id="title" name="title" required maxlength="140" placeholder="Mercado..."><label for="amount">Valor (R$)</label><input id="amount" name="amount" type="number" min="0.01" step=".01" required><label for="type">Tipo</label><select id="type" name="type"><option value="out">Gasto</option><option value="in">Entrada</option></select><div class="actions"><button class="primary">Registrar</button></div></form>`+section('Movimentações')+`<div class="panel">${data.finance.map(x=>`<div class="item"><div class="desc"><strong>${escapeHTML(x.title)}</strong><div class="note">${x.type==='in'?'Entrada':'Gasto'} · ${escapeHTML(x.date)}</div></div><strong>${x.type==='in'?'+':'−'}${money(x.amount)}</strong><button class="danger" data-delete="finance" data-id="${escapeHTML(x.id)}" aria-label="Excluir movimentação">✕</button></div>`).join('')||'<p class="empty">Nenhuma movimentação.</p>'}</div>`;
}
function progress(){
 const history=data.progress;
 return back()+heading('Ficha de personagem')+levelPanel()+`<div class="panel"><h3>Atributos</h3>${radar()}<div class="statcards">${STATS.map(([k,n])=>`<div class="statcard"><strong>${n}</strong><div class="value">${clamp(data.currentStats[k])}<small>/100</small></div></div>`).join('')}</div><p class="note">Indicadores pessoais, não avaliações profissionais.</p><div class="actions"><button class="secondary" data-open="edit-stats">Registrar evolução</button><button class="secondary" data-open="hobbies">Meus hobbies</button></div></div>`+section('Histórico de evolução',String(history.length))+`<div class="panel">${history.map(x=>`<div class="history"><div class="row between"><strong>${escapeHTML(x.date)}</strong><button class="danger" data-delete="progress" data-id="${escapeHTML(x.id)}" aria-label="Excluir registro">✕</button></div><small>${escapeHTML(x.body||'Registro de atributos')}</small><p class="note">${STATS.map(([k,n])=>n+': '+clamp(x.stats[k])).join(' · ')}</p></div>`).join('')||'<p class="empty">Nenhum registro ainda.</p>'}</div>`+section('Experiência recente')+`<div class="panel">${data.xpLog.slice(0,12).map(x=>`<div class="item"><div class="desc"><strong>${escapeHTML(x.label)}</strong><small>${escapeHTML(x.date)}</small></div><strong>+${num(x.xp)} XP</strong></div>`).join('')||'<p class="empty">Conclua tarefas para ganhar XP.</p>'}</div>`;
}
function editStats(){return back()+heading('Registrar evolução')+`<p class="intro">Ajuste os valores de 0 a 100 usando sua própria escala. As atividades de hobbies também podem contribuir automaticamente.</p><form class="panel" data-form="progress">${STATS.map(([k,n])=>`<label for="stat-${k}">${n}: <strong id="val-${k}">${clamp(data.currentStats[k])}</strong>/100</label><input id="stat-${k}" type="range" name="${k}" min="0" max="100" value="${clamp(data.currentStats[k])}" data-range="${k}">`).join('')}<label for="body">Observação</label><textarea id="body" name="body" placeholder="O que mudou?"></textarea><div class="actions"><button class="primary">Salvar evolução</button></div></form>`;}
function hobbies(){
 return back()+heading('Hobbies')+`<p class="intro">Explore interesses no seu ritmo. Crie fichas e descubra o que você gosta de fazer.</p><button class="primary wide" data-open="new-hobby">+ Novo hobby</button>`+section('Minha coleção',String(data.hobbies.length))+`<div class="grid hobby-grid">${data.hobbies.map(h=>`<button class="hobby-card" data-open="hobby" data-id="${escapeHTML(h.id)}">${safeImage(h.image)?`<img class="hobby-picture" src="${h.image}" alt="">`:'<span class="hobby-picture" aria-hidden="true">◇</span>'}<span class="info"><strong>${escapeHTML(h.title)}</strong><small>${escapeHTML(h.experience||'Iniciante')} · ${h.activities.filter(a=>a.done).length}/${h.activities.length} atividades</small></span></button>`).join('')}</div>`+(data.hobbies.length?'':'<div class="panel empty">Você ainda não tem hobbies. Crie sua primeira ficha acima.</div>');
}
function hobbyForm(h){
 const edit=!!h;h=h||{title:'',body:'',experience:'Iniciante',assessment:'Ainda não avaliado',tags:[],interests:''};
 return back()+heading(edit?'Editar hobby':'Novo hobby')+`<form class="panel" data-form="hobby" ${edit?'data-id="'+escapeHTML(h.id)+'"':''}><label for="title">Nome do hobby</label><input id="title" name="title" maxlength="80" required value="${escapeHTML(h.title)}" placeholder="Ex.: Forja"><label for="image">Imagem (opcional)</label>${safeImage(h.image)?`<img class="hobby-hero" src="${h.image}" alt="Imagem atual do hobby"><label class="toggle"><input type="checkbox" name="removeImage">Remover imagem atual</label>`:''}<input id="image" name="image" type="file" accept="image/jpeg,image/png,image/webp,image/gif"><p class="note">A imagem fica salva neste aparelho.</p><label for="body">Por que me interessei?</label><textarea id="body" name="body" maxlength="1800">${escapeHTML(h.body)}</textarea><label for="interests">O que quero aprender?</label><textarea id="interests" name="interests" maxlength="1200">${escapeHTML(h.interests)}</textarea><label for="experience">Experiência</label><select id="experience" name="experience">${['Iniciante','Intermediário','Avançado'].map(s=>`<option ${h.experience===s?'selected':''}>${s}</option>`).join('')}</select><label>Quais atributos esse hobby desenvolve?</label><div class="tags">${STATS.map(([k,n])=>`<label class="tag"><input type="checkbox" name="tags" value="${k}" ${h.tags.includes(k)?'checked':''}>${n}</label>`).join('')}</div><label for="assessment">Avaliação</label><select id="assessment" name="assessment">${['Ainda não avaliado','Quero continuar','Quero experimentar mais','Perdi o interesse'].map(s=>`<option ${h.assessment===s?'selected':''}>${s}</option>`).join('')}</select><div class="actions"><button class="primary">Salvar ficha</button></div></form>`;
}
function hobbyDetail(h){
 const item=(a)=>`<div class="item"><input type="checkbox" aria-label="Concluir ${escapeHTML(a.title)}" data-activity="${escapeHTML(a.id)}" data-hobby="${escapeHTML(h.id)}" ${a.done?'checked':''}><div class="desc ${a.done?'done':''}"><strong>${escapeHTML(a.title)}</strong>${a.completedDate?`<small>${escapeHTML(a.completedDate)}</small>`:''}</div><button class="danger" data-remove-activity="${escapeHTML(a.id)}" data-hobby="${escapeHTML(h.id)}" aria-label="Excluir atividade">✕</button></div>`;
 const group=(a,s)=>`<div class="panel">${a.map(item).join('')||'<p class="empty">'+s+'</p>'}</div>`;
 return back()+heading(escapeHTML(h.title))+`<div class="panel">${safeImage(h.image)?`<img class="hobby-hero" src="${h.image}" alt="">`:''}<div class="row between"><strong>${escapeHTML(h.experience)}</strong><small>${escapeHTML(h.assessment)}</small></div><div class="tags">${h.tags.map(k=>`<span class="tag">${STATS.find(x=>x[0]===k)[1]}</span>`).join('')}</div>${h.body?`<h3>Por que me interessei?</h3><p class="hobby-note">${escapeHTML(h.body)}</p>`:''}${h.interests?`<h3 style="margin-top:14px">O que quero aprender</h3><p class="hobby-note">${escapeHTML(h.interests)}</p>`:''}<div class="actions"><button class="secondary" data-open="edit-hobby" data-id="${escapeHTML(h.id)}">Editar ficha</button><button class="danger" data-delete="hobbies" data-id="${escapeHTML(h.id)}">Excluir hobby</button></div></div>`+section('Atividades pendentes')+group(h.activities.filter(a=>!a.done),'Nenhuma atividade pendente.')+`<form class="panel" data-form="activity" data-id="${escapeHTML(h.id)}"><label for="title">Adicionar atividade</label><input id="title" name="title" maxlength="140" required placeholder="O próximo passo..."><div class="actions"><button class="primary">Adicionar</button></div></form>`+section('Concluídos')+group(h.activities.filter(a=>a.done),'Nenhuma atividade concluída.')+`<p class="note">Na primeira conclusão, cada atividade soma 1 ponto a cada atributo associado. Desmarcar e remarcar não dá pontos novamente.</p>`;
}
function settings(){
 return back()+heading('Configurações')+`<div class="panel"><h3>Personalização</h3><p class="note">Edite sua aparência e seu perfil.</p><div class="actions"><button class="primary" data-open="appearance">Editar aplicativo</button></div></div><div class="panel"><h3>Dados e backup</h3><p class="note">Os registros ficam neste aparelho. Não há conta nem sincronização automática. Guarde backups periodicamente.</p><div class="actions"><button class="secondary" data-action="export">Exportar backup (JSON)</button><button class="secondary" data-action="import">Restaurar backup</button></div><input type="file" id="import-file" accept=".json,application/json" hidden><div class="actions"><button class="danger" data-action="clear">Apagar dados</button></div></div><div class="panel"><h3>Instalação</h3><p class="note">No Android, abra o endereço do Caverna no Chrome e use o menu ⋮ para instalar ou adicionar à tela inicial.</p></div><p class="footer-note">Caverna · Versão 0.4</p>`;
}
function appearance(){
 let s=data.settings;return back()+heading('Editar aplicativo')+`<div class="panel"><h3>Tema</h3><div class="theme-option" style="margin-top:12px">${[['gold','Preto e dourado'],['violet','Roxo original']].map(([k,n])=>`<button class="tile" data-theme="${k}" aria-pressed="${s.theme===k}"><span class="theme-sample ${k}"></span><strong>${n}</strong></button>`).join('')}</div></div><form class="panel" data-form="settings"><h3>Preferências</h3><label for="name">Nome (opcional)</label><input id="name" name="name" maxlength="60" value="${escapeHTML(s.name)}" placeholder="Como quer ser chamado?"><label for="accent">Cor de destaque personalizada</label><div class="row"><input id="accent" name="accent" type="color" value="${/^#[0-9a-f]{6}$/i.test(s.accent||'')?s.accent:themes[s.theme]?.accent||themes.gold.accent}"><label class="toggle"><input type="checkbox" name="customAccent" ${s.accent?'checked':''}>Usar cor personalizada</label></div><label class="toggle"><input type="checkbox" name="splash" ${s.splash?'checked':''}>Mostrar abertura ao iniciar</label><div class="actions"><button class="primary">Salvar preferências</button></div></form>`;
}
let route={page:'home',id:''};
const known=new Set(['home','menu','tasks','notes','progress','edit-stats','settings','appearance','new-hobby','hobby','edit-hobby',...SECTIONS.map(s=>s[0])]);
function validRoute(r){return r&&known.has(r.page)?{page:r.page,id:String(r.id||'')}:{page:'home',id:''};}
function render(){
 const {page,id}=route;
 const h=data.hobbies.find(x=>x.id===id);
 let output;
 switch(page){
  case'home':output=home();break;case'menu':output=menu();break;case'tasks':output=listPage('tasks','Tarefas','Nova tarefa');break;
  case'notes':output=notes();break;case'finance':output=finance();break;case'progress':output=progress();break;case'edit-stats':output=editStats();break;
  case'hobbies':output=hobbies();break;case'new-hobby':output=hobbyForm();break;case'hobby':output=h?hobbyDetail(h):hobbies();break;case'edit-hobby':output=h?hobbyForm(h):hobbies();break;
  case'settings':output=settings();break;case'appearance':output=appearance();break;
  default:{let s=SECTIONS.find(x=>x[0]===page);output=s?listPage(s[0],s[1],'Adicionar registro'):home();}
 }
 main.innerHTML=output;
 document.querySelectorAll('nav button').forEach(b=>{const active=b.dataset.open===page||(page==='appearance'&&b.dataset.open==='settings');b.classList.toggle('active',active);if(active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
}
function go(page,id=''){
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
document.addEventListener('click',e=>{
 const t=e.target.closest('button');if(!t)return;
 if(t.dataset.open){go(t.dataset.open,t.dataset.id||'');return;}
 if(t.hasAttribute('data-back')){backNav();return;}
 if(t.dataset.theme){data.settings.theme=t.dataset.theme;data.settings.accent='';save();applyTheme();render();return;}
 if(t.dataset.delete){const k=t.dataset.delete;if(!LISTS.includes(k))return;if(!confirm('Excluir este registro?'))return;data[k]=data[k].filter(x=>x.id!==t.dataset.id);save();if(k==='hobbies')backNav();else render();return;}
 if(t.dataset.removeActivity){const h=data.hobbies.find(x=>x.id===t.dataset.hobby);if(h&&confirm('Excluir esta atividade?')){h.activities=h.activities.filter(a=>a.id!==t.dataset.removeActivity);save();render();}return;}
 if(t.dataset.action==='export'){
  let raw=loadError?localStorage.getItem(KEY):JSON.stringify(data,null,2);let url=URL.createObjectURL(new Blob([raw||'{}'],{type:'application/json'}));let a=document.createElement('a');a.href=url;a.download='caverna-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);return;
 }
 if(t.dataset.action==='import'){document.getElementById('import-file').click();return;}
 if(t.dataset.action==='clear'&&confirm('Apagar permanentemente todos os registros deste aparelho? Exporte um backup antes.')){
  data=defaultData();loadError=false;save();applyTheme();go('home');render();notify('Dados apagados.');
 }
});
document.addEventListener('input',e=>{if(e.target.dataset.range)document.getElementById('val-'+e.target.dataset.range).textContent=e.target.value;});
document.addEventListener('change',async e=>{
 const t=e.target;
 if(t.id==='import-file'&&t.files?.[0]){
  try{const raw=JSON.parse(await t.files[0].text());if(!raw||!Array.isArray(raw.tasks)||!raw.currentStats)throw Error('O arquivo não parece ser um backup do Caverna.');const candidate=normalize(raw);if(confirm('Substituir os dados atuais por este backup?')){const previous=data,oldError=loadError;data=candidate;loadError=false;if(!save()){data=previous;loadError=oldError;return;}applyTheme();go('home');render();notify('Backup restaurado.');}}catch(err){notify('Não foi possível restaurar: '+err.message);}return;
 }
 if(t.dataset.check&&CHECKABLE.has(t.dataset.check)){
  const x=data[t.dataset.check].find(a=>a.id===t.dataset.id);if(!x)return;
  if(t.checked&&t.dataset.check==='tasks'&&!x.xpClaimed){const reward=num(x.xpReward||10);data.xp+=reward;data.xpLog.unshift({id:uid(),date:today(),label:x.title,xp:reward});x.xpClaimed=true;}
  x.done=t.checked;x.completedDate=x.done?today():'';save();render();return;
 }
 if(t.dataset.activity){
  const h=data.hobbies.find(x=>x.id===t.dataset.hobby);const a=h?.activities.find(x=>x.id===t.dataset.activity);if(!a)return;
  if(t.checked&&!a.rewardClaimed){h.tags.forEach(k=>data.currentStats[k]=clamp(num(data.currentStats[k])+1));a.rewardClaimed=true;if(h.tags.length)notify('+1 nos atributos do hobby');}
  a.done=t.checked;a.completedDate=a.done?today():'';save();render();
 }
});
document.addEventListener('submit',async e=>{
 const f=e.target.closest('[data-form]');if(!f)return;e.preventDefault();
 const k=f.dataset.form,fd=new FormData(f),obj=Object.fromEntries(fd.entries());
 if(k==='settings'){
   data.settings={...data.settings,name:String(obj.name||'').trim(),accent:obj.customAccent?String(obj.accent):'',splash:!!obj.splash};save();applyTheme();render();notify('Preferências salvas.');return;
 }
 if(k==='progress'){
   const stats={...data.currentStats};STATS.forEach(([s])=>stats[s]=clamp(obj[s]));data.currentStats=stats;data.progress.unshift({id:uid(),date:today(),body:obj.body,stats:{...stats}});save();backNav();return;
 }
 const title=String(obj.title||'').trim();if(!title){notify('Preencha o nome ou título.');return;}
 if(k==='hobby'){
   const h=data.hobbies.find(x=>x.id===f.dataset.id);const btn=f.querySelector('button[type=submit],button.primary');if(btn)btn.disabled=true;
   try{
    let image=await readPicture(fd.get('image'));if(!image&&!obj.removeImage)image=h?.image||'';
    const record={id:h?.id||uid(),title,body:String(obj.body||''),interests:String(obj.interests||''),experience:obj.experience,assessment:obj.assessment,tags:fd.getAll('tags').filter(v=>STATS.some(([s])=>s===v)),image,date:h?.date||today(),activities:h?.activities||['Pesquisar os fundamentos e a história','Conhecer os materiais e cuidados de segurança','Assistir a uma demonstração ou tutorial','Experimentar uma atividade inicial compatível com minha experiência'].map(title=>({id:uid(),title,done:false,rewardClaimed:false}))};
    const old=data.hobbies;
    data.hobbies=h?data.hobbies.map(x=>x.id===h.id?record:x):[record,...data.hobbies];
    if(!save()){data.hobbies=old;return;}replace('hobby',record.id);notify('Ficha salva.');
   }catch(err){notify(err.message||'Erro ao salvar imagem.');}finally{if(btn)btn.disabled=false;}return;
 }
 if(k==='activity'){
   const h=data.hobbies.find(x=>x.id===f.dataset.id);if(h){h.activities.push({id:uid(),title,done:false,rewardClaimed:false});save();render();}return;
 }
 if(!LISTS.includes(k)||['hobbies','progress','xpLog'].includes(k))return;
 const record={...obj,id:uid(),title,date:today()};
 if(CHECKABLE.has(k))record.done=false;
 if(k==='tasks'){record.xpReward=[10,20,30].includes(Number(obj.xpReward))?Number(obj.xpReward):10;record.xpClaimed=false;}
 if(k==='finance'&&(!Number.isFinite(Number(obj.amount))||Number(obj.amount)<=0)){notify('Informe um valor válido.');return;}
 data[k].unshift(record);save();render();
});
applyTheme();render();
const splash=document.getElementById('splash');
if(data.settings.splash&&window.matchMedia('(prefers-reduced-motion: reduce)').matches===false){setTimeout(()=>{splash.classList.add('hide');setTimeout(()=>splash.hidden=true,350);},1100);}else splash.hidden=true;
if(loadError)notify('Dados anteriores não puderam ser lidos. Não apague o armazenamento; exporte o backup em Configurações.');
if('serviceWorker' in navigator && location.protocol.startsWith('http'))window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
