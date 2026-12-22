'use strict';
// Explicit sync only: local snapshots, no Atlas permission changes, no background uploads.
const CavernaSync=(()=>{
 const BASE='caverna-sync-base-v1', AUTH='caverna-sync-auth-v1';
 const GROUPS={evolution:['Rotina, hobbies e evolução',['tasks','routinePlans','habits','hobbies','progress','xpLog','xp','currentStats','rpgBase']],finance:['Finanças',['finance','investments','investmentMoves','accounts','transfers','wealthHistory','cardPayments','creditCards']],study:['Estudos',['study']],library:['Biblioteca e entretenimento',['books','media']],projects:['Projetos e metas',['projects','goals']],notes:['Notas',['notes']],health:['Saúde e alimentação',['health','food']]};
 const KEYS=Object.values(GROUPS).flatMap(g=>g[1]);
 const validRev=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
 const stable=value=>JSON.stringify(value,(_k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
 function project(data){
  const out={schemaVersion:12,...Object.fromEntries(KEYS.map(k=>[k,data[k]]))};
  CavernaCore.validateDataset(out);
  if(KEYS.some(k=>out[k]===undefined))throw Error('Registros incompletos; faça backup antes de sincronizar.');
  return JSON.parse(JSON.stringify(out));
 }
 function validate(value){
  if(!value||typeof value!=='object'||value.schemaVersion!==12||Object.keys(value).length!==KEYS.length+1||KEYS.some(k=>!Object.hasOwn(value,k)))throw Error('Central enviou dados incompatíveis. Nenhum registro local foi substituído.');
  return project(value);
 }
 function read(key){try{return JSON.parse(localStorage.getItem(key)||'null');}catch(e){return null;}}
 function base(){const v=read(BASE);return v&&validRev(v.revision)?v:null;}
 function resetBase(){try{localStorage.removeItem(BASE);return true;}catch(e){return false;}}
 function address(s){
  if(typeof s!=='string')return '';
  const m=s.match(/^https:\/\/(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3}):53713\/$/);
  if(!m)return '';const n=m.slice(1).map(Number);
  if(n.some((x,i)=>x>255||String(x)!==m[i+1]))return '';
  return n[0]===10||n[0]===192&&n[1]===168||n[0]===172&&n[1]>=16&&n[1]<=31?s:'';
 }
 let active=null;
 function mount(root,opts){
  if(!root)return;
  const session={};active=session;let busy=false,conflict=null;
  const alive=()=>active===session&&root.isConnected;
  const pc=opts.pc;
  root.innerHTML=`
   <div class="panel sync-panel"><h3>Sincronização local</h3>
   <p class="note">Sincronize os registros completos pela rede privada. O PC mantém uma cópia central; cada aparelho continua funcionando sem internet. Preferências, permissões do Atlas, conversas e memória não fazem parte desta sincronização.</p>
   <p id="sync-last" class="note"></p><p id="sync-status" role="status" aria-live="polite">Pronto para conferir.</p>
   <div class="actions"><button id="sync-now" class="primary" type="button">Sincronizar agora</button><button id="sync-reset" class="secondary" type="button">Esquecer referência de sincronização</button></div></div>
   <div class="panel" id="sync-pc" ${pc?'':'hidden'}><h3>Autorizar sincronização do celular</h3><p class="note">Permissão separada do chat do Atlas; acesso de leitura e escrita aos registros. Ative a rede em Conectar celular antes de gerar o código. Esquecer o aparelho ou gerar novo código do Atlas também revoga a autorização de sincronização.</p><p id="sync-device" class="note"></p><p id="sync-code" class="sync-code" hidden></p><div class="actions"><button class="secondary" id="sync-issue" type="button">Gerar código de sincronização</button><button class="danger" id="sync-revoke" type="button">Revogar sincronização</button><button class="secondary" id="sync-refresh" type="button">Atualizar</button></div></div>
   <div class="panel" id="sync-mobile" ${pc?'hidden':''}><h3>Autorizar no PC</h3><p class="note" id="sync-address"></p><p class="note">Use o endereço salvo na aba IA e gere um código de sincronização no PC. A autorização dura 30 dias. Se o Chrome pedir acesso à rede local, permita somente para seu Caverna.</p><label for="sync-code-input">Código de sincronização</label><input id="sync-code-input" maxlength="14" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-XXXX"><div class="actions"><button class="secondary" id="sync-pair" type="button">Autorizar aparelho</button><button class="secondary" id="sync-forget" type="button">Remover autorização neste celular</button></div><p class="note" id="sync-auth-status"></p></div>
   <div class="panel" id="sync-conflict" hidden><h3>Conferir diferenças</h3><p class="note" id="sync-conflict-note"></p><div id="sync-choices"></div><p class="note">As duas cópias completas estão na pasta de recuperação do PC. Guarde também os backups abaixo antes de escolher. Uma escolha substitui toda a área divergente.</p><div class="actions"><button id="sync-backup-local" class="secondary" type="button">Backup deste aparelho</button><button id="sync-backup-central" class="secondary" type="button">Backup da central</button></div><div class="actions"><button id="sync-resolve" class="primary" type="button">Confirmar escolhas</button><button id="sync-cancel" class="secondary" type="button">Cancelar</button></div></div>
   <p class="note">Sem conexão, continue usando seu Caverna normalmente. Toque em Sincronizar agora quando voltar à rede doméstica. Nunca ignore certificado inválido.</p>`;
  const $=id=>root.querySelector('#'+id);
  const text=(id,v)=>{if(alive())$(id).textContent=v;};
  function auth(){
   const a=read(AUTH),url=address(opts.address());
   return a&&url&&a.address===url&&typeof a.token==='string'&&/^[A-Za-z0-9_-]{40,100}$/.test(a.token)?a:null;
  }
  function update(){
   if(!alive())return;
   const b=base();text('sync-last',b?'Última sincronização concluída neste aparelho: '+new Date(b.at).toLocaleString('pt-BR'):'Ainda sem referência de sincronização.');
   text('sync-address',address(opts.address())||'Endereço não configurado. Salve-o na aba IA.');
   if(!pc)text('sync-auth-status',auth()?'Autorização salva neste aparelho.':'Ainda não autorizado para sincronizar.');
   root.querySelectorAll('button,input,select').forEach(el=>el.disabled=busy);
   $('sync-now').disabled=busy||(!pc&&!auth())||!!conflict;
   $('sync-pair').disabled=busy||!address(opts.address());
   $('sync-conflict').hidden=!conflict;
  }
  async function request(path,payload,token=''){
   const url=pc?'/api/sync/'+path:address(opts.address())+'api/sync/'+path;
   if(!pc&&!address(opts.address()))throw Error('Salve o endereço do PC na aba IA.');
   const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),35000);
   try{
    const headers={'Content-Type':'application/json'};
    if(pc)headers['X-Caverna-Session']=document.querySelector('meta[name="caverna-session"]').content;
    else{headers['X-Caverna-Sync']='1';if(token)headers['X-Caverna-Sync-Token']=token;}
    const r=await fetch(url,{method:'POST',headers,body:JSON.stringify(payload),cache:'no-store',credentials:'omit',signal:controller.signal});
    const result=await r.json();
    if(!r.ok)throw Error(result.error||'Central indisponível.');
    return result;
   }catch(e){
    if(e.name==='AbortError'||e instanceof TypeError)throw Error('Sem conexão com a central. Confira Wi-Fi, PC, certificado e permissão de rede local do navegador. Mantenha os dados; tente novamente.');
    throw e;
   }finally{clearTimeout(timeout);}
  }
  async function action(fn){
   if(busy||!alive())return;
   busy=true;text('sync-status','Processando…');update();
   try{await fn();}catch(e){text('sync-status',e.message||'Falha de sincronização.');}
   finally{busy=false;update();}
  }
  async function control(op){
   const s=await request('control',{op});
   if(!alive())return;
   text('sync-device',(s.network?'Rede ativa':'Rede desligada')+' · '+(s.authorized?'Celular autorizado até '+new Date(s.expires*1000).toLocaleString('pt-BR'):'Nenhum celular autorizado')+' · '+(s.initialized?'Central já contém registros':'Central ainda vazia'));
   $('sync-code').hidden=!s.code;
   text('sync-code',s.code?s.code.match(/.{1,4}/g).join('-'):'');
   text('sync-status',op==='issue'?'Código preparado. Digite no celular; não compartilhe.':op==='revoke'?'Autorização revogada.':'Pronto para conferir.');
  }
  function drawConflict(c){
   const list=$('sync-choices');list.replaceChildren();
   text('sync-conflict-note',c.initial?'Primeira comparação: ainda não existe uma versão comum. Escolha a origem de cada área diferente.':'Há mudanças simultâneas na mesma área. As demais áreas serão combinadas sem substituir mudanças independentes.');
   for(const k of c.groups){
    if(!Object.hasOwn(GROUPS,k))throw Error('Área desconhecida.');
    const row=document.createElement('div');row.className='sync-diff';
    const label=document.createElement('label');label.textContent=GROUPS[k][0];
    const a=c.localCounts[k],b=c.centralCounts[k];
    const note=document.createElement('p');note.className='note';note.textContent='Neste aparelho: '+a.records+' registros'+(a.xp!==undefined?' · '+a.xp+' XP':'')+' | Central: '+b.records+' registros'+(b.xp!==undefined?' · '+b.xp+' XP':'');
    const select=document.createElement('select');select.dataset.group=k;
    for(const [value,name] of [['','Escolha uma cópia'],['local','Manter deste aparelho'],['central','Manter da central']]){
     const option=document.createElement('option');option.value=value;option.textContent=name;select.append(option);
    }
    row.append(label,note,select);list.append(row);
   }
  }
  async function sync(resolve=false){
   const snap=opts.capture(); // includes exact local state marker
   const local=project(snap.data),meta=base();
   const body={base:meta?.revision||'',data:local};
   if(resolve){
    if(!conflict||stable(local)!==stable(conflict.local)||body.base!==conflict.base)throw Error('Dados locais mudaram. Cancele e sincronize de novo.');
    const choices={};for(const el of $('sync-choices').querySelectorAll('select')){if(!el.value)throw Error('Escolha uma cópia para cada área.');choices[el.dataset.group]=el.value;}
    if(!confirm('Confirmar a substituição das áreas escolhidas? As cópias originais ficam na recuperação do PC.'))return;
    Object.assign(body,{choices,expectedCentral:conflict.centralRevision,expectedLocal:conflict.localRevision});
   }else if(!confirm('Sincronizar TODOS os registros (incluindo finanças, imagens e saúde) com seu PC pela rede local? Alterações e exclusões serão propagadas.'))return;
   const res=await request('exchange',body,pc?'':auth()?.token);
   if(!alive())return;
   if(!opts.unchanged(snap))throw Error('Os dados locais mudaram durante a conexão. Nada foi substituído neste aparelho. Sincronize de novo.');
   if(res.status==='conflict'){
    if(!Array.isArray(res.groups)||!validRev(res.centralRevision)||!validRev(res.localRevision))throw Error('Conferência inválida.');
    conflict={...res,centralData:validate(res.centralData),local,base:body.base};drawConflict(conflict);
    text('sync-status','Diferenças encontradas: confira antes de aplicar.');return;
   }
   if(res.status!=='ok'||!validRev(res.revision))throw Error('Resposta de sincronização inválida.');
   const incoming=validate(res.data);
   opts.apply(incoming,snap);
   try{localStorage.setItem(BASE,JSON.stringify({revision:res.revision,at:new Date().toISOString()}));}
   catch(e){conflict=null;throw Error('Registros aplicados, mas referência não pôde ser salva. Faça backup e sincronize de novo.');}
   conflict=null;
   text('sync-status',({initialized:'Central criada com os registros deste aparelho.',same:'Registros já estão atualizados.',merged:'Mudanças de áreas diferentes combinadas.',sent:'Mudanças deste aparelho enviadas à central.',received:'Mudanças da central aplicadas.'})[res.mode]||'Sincronização concluída.');
  }
  $('sync-now').addEventListener('click',()=>action(()=>sync()));
  $('sync-resolve').addEventListener('click',()=>action(()=>sync(true)));
  $('sync-cancel').addEventListener('click',()=>{conflict=null;text('sync-status','Conferência cancelada. Nenhum registro local foi substituído.');update();});
  $('sync-reset').addEventListener('click',()=>{if(confirm('Esquecer apenas a referência de sincronização? Os registros e a autorização serão mantidos; a próxima sincronização fará nova conferência.')){if(resetBase()){conflict=null;text('sync-status','Referência esquecida.');}else text('sync-status','Não foi possível esquecer a referência.');update();}});
  $('sync-backup-local').addEventListener('click',()=>{if(conflict)try{opts.exportSnapshot(conflict.local,'aparelho');}catch(e){text('sync-status',e.message);}});
  $('sync-backup-central').addEventListener('click',()=>{if(conflict)try{opts.exportSnapshot(conflict.centralData,'central');}catch(e){text('sync-status',e.message);}});
  $('sync-issue').addEventListener('click',()=>action(async()=>{if(confirm('Gerar código? O acesso de sincronização anterior será revogado.'))await control('issue');}));
  $('sync-revoke').addEventListener('click',()=>action(async()=>{if(confirm('Revogar o acesso do celular à sincronização? Seus registros nunca serão apagados.'))await control('revoke');}));
  $('sync-refresh').addEventListener('click',()=>action(()=>control('status')));
  $('sync-pair').addEventListener('click',()=>action(async()=>{
   const addr=address(opts.address()),code=$('sync-code-input').value.trim();if(!code)throw Error('Digite o código do PC.');
   const s=await request('pair',{code});if(!alive())return;
   if(typeof s.token!=='string'||!/^[A-Za-z0-9_-]{40,100}$/.test(s.token))throw Error('Autorização inválida.');
   localStorage.setItem(AUTH,JSON.stringify({token:s.token,address:addr}));$('sync-code-input').value='';
   text('sync-status','Celular autorizado. Nenhum registro foi transferido. Toque em Sincronizar agora.');
  }));
  $('sync-forget').addEventListener('click',()=>{if(confirm('Remover a autorização salva neste celular? Para revogar no PC, use Revogar sincronização.')){try{localStorage.removeItem(AUTH);conflict=null;text('sync-status','Autorização local removida.');}catch(e){text('sync-status','Não foi possível remover a autorização.');}update();}});
  update();if(pc)action(()=>control('status'));
 }
 return Object.freeze({mount,project,validate,stable,resetBase,groups:GROUPS});
})();
