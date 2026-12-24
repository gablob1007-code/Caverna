'use strict';
// Caverna Core v1: local, versioned data contracts. No networking or model execution.
const CavernaCore=(()=>{
 const APP_VERSION='2.2.1', SCHEMA_VERSION=12, PROTOCOL_VERSION=1;
 const groups=Object.freeze({
  routine:Object.freeze({title:'Rotina e tarefas',description:'Hábitos, agenda e tarefas.',lists:Object.freeze(['tasks','routinePlans','habits'])}),
  character:Object.freeze({title:'Evolução pessoal',description:'XP, atributos e histórico de evolução.',lists:Object.freeze(['progress','xpLog'])}),
  hobbies:Object.freeze({title:'Hobbies',description:'Fichas, atividades e interesses (sem imagens).',lists:Object.freeze(['hobbies'])}),
  study:Object.freeze({title:'Estudos',description:'Cursos, duração, anotações e progresso.',lists:Object.freeze(['study'])}),
  library:Object.freeze({title:'Biblioteca e entretenimento',description:'Leituras, filmes e séries.',lists:Object.freeze(['books','media'])}),
  projects:Object.freeze({title:'Projetos e metas',description:'Objetivos, prazos e próximos passos.',lists:Object.freeze(['projects','goals'])}),
  notes:Object.freeze({title:'Notas e diário',description:'Anotações pessoais.',lists:Object.freeze(['notes'])}),
  health:Object.freeze({title:'Treinos, saúde e alimentação',description:'Registros pessoais de atividades e refeições.',lists:Object.freeze(['health','food'])}),
  finance:Object.freeze({title:'Finanças',description:'Contas, gastos, cartões e investimentos registrados.',lists:Object.freeze(['finance','investments','investmentMoves','accounts','transfers','wealthHistory','cardPayments','creditCards'])})
 });
 const listKeys=Object.freeze(Object.values(groups).flatMap(g=>g.lists));
 const isObject=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
 const clone=x=>JSON.parse(JSON.stringify(x));
 const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
 const stamp=()=>new Date().toISOString();
 function normalizePermissions(raw){
  return Object.fromEntries(Object.keys(groups).map(k=>[k,isObject(raw)&&own(raw,k)&&raw[k]===true]));
 }
 function validateDataset(raw){
  if(!isObject(raw)||!Array.isArray(raw.tasks)||!isObject(raw.currentStats))throw Error('O arquivo não contém os dados básicos do Caverna.');
  const version=raw.schemaVersion;
  if(version!==undefined&&(!Number.isInteger(version)||version<1||version>SCHEMA_VERSION))throw Error('Versão de dados não suportada. Atualize o Caverna antes de restaurar.');
  for(const k of listKeys){
   if(!own(raw,k)){
    if(version>=11)throw Error('Backup incompleto: falta '+k+'.');
    continue;
   }
   if(!Array.isArray(raw[k]))throw Error('Lista inválida: '+k+'.');
   const ids=new Set();
   for(const x of raw[k]){
    if(!isObject(x))throw Error('Registro inválido em '+k+'.');
    if(x.id!==undefined&&x.id!==null&&x.id!==''){
     if(!['string','number'].includes(typeof x.id))throw Error('Identificador inválido em '+k+'.');
     const id=String(x.id);if(ids.has(id))throw Error('Registro duplicado em '+k+'.');ids.add(id);
    }else if(version>=11)throw Error('Registro sem identificador em '+k+'.');
    if(k==='hobbies'&&own(x,'activities')){
     if(!Array.isArray(x.activities)||x.activities.some(a=>!isObject(a)))throw Error('Atividades de hobby inválidas.');
     const aIds=x.activities.map(a=>a.id).filter(id=>id!==undefined&&id!==null&&id!=='').map(String);
     if(new Set(aIds).size!==aIds.length)throw Error('Atividade de hobby duplicada.');
    }
   }
  }
  if(own(raw,'settings')&&!isObject(raw.settings))throw Error('Preferências inválidas.');
  if(own(raw,'rpgBase')&&(!isObject(raw.rpgBase)||!isObject(raw.rpgBase.stats)))throw Error('Dados de evolução inválidos.');
  return raw;
 }
 function backup(data){
  validateDataset(data);
  return {format:'caverna-backup',formatVersion:1,appVersion:APP_VERSION,schemaVersion:SCHEMA_VERSION,exportedAt:stamp(),data:clone(data)};
 }
 function inspectBackup(raw){
  if(!isObject(raw))throw Error('Arquivo JSON inválido.');
  if(own(raw,'format')&&raw.format!=='caverna-backup')throw Error('Este não é um backup completo. Arquivos de contexto da IA não podem restaurar o app.');
  const wrapped=raw.format==='caverna-backup';
  if(wrapped&&(raw.formatVersion!==1||raw.schemaVersion!==raw.data?.schemaVersion))throw Error('Formato ou versão do backup incompatível.');
  const payload=validateDataset(wrapped?raw.data:raw);
  const counts=Object.fromEntries(Object.entries(groups).map(([key,g])=>[key,g.lists.reduce((sum,k)=>sum+(payload[k]?.length||0),0)]));
  return {data:clone(payload),schemaVersion:payload.schemaVersion??null,exportedAt:wrapped&&typeof raw.exportedAt==='string'?raw.exportedAt:'',counts,total:Object.values(counts).reduce((a,b)=>a+b,0)};
 }
 // These allowlists form the read-only exchange contract, never a full storage dump.
 const basic=['id','title','body','date','dateISO','done','status','completedDate','completedISO'];
 const personal=[...basic,'kind','category','minutes','time','creator','progressDetail','nextStep','targetDate'];
 const fields={
  tasks:[...basic,'dueDate','routineId','routineKind','xpReward','tags','hobbyId'],
  routinePlans:[...basic,'frequency','startDate','endDate','closedOn','xpReward','tags','kind'],
  habits:basic,progress:['id','date','body','stats'],xpLog:['id','label','date','xp','source','hobbyId'],
  hobbies:[...basic,'interests','experience','assessment','tags'],
  study:personal,books:personal,media:personal,projects:personal,goals:personal,notes:basic,health:personal,food:personal,
  finance:[...basic,'type','amount','category','accountId','cardId'],
  investments:[...basic,'type','broker','thirdParty','adjustment','valuedAt','unit'],
  investmentMoves:[...basic,'assetId','kind','amount','quantity','unitPrice','destination','accountId'],
  accounts:['id','title','opening','thirdParty'],transfers:['id','from','to','amount','date','body'],
  wealthHistory:['id','date','own','cash','invested','third','card'],cardPayments:['id','cardId','accountId','amount','date','body'],creditCards:['id','title']
 };
 function pick(record,keys){
  const out={};
  for(const k of keys){
   if(!own(record,k))continue;
   const v=record[k];
   if(v===null||['string','number','boolean'].includes(typeof v))out[k]=v;
   else if(k==='tags'&&Array.isArray(v))out[k]=v.filter(x=>typeof x==='string');
   else if(k==='stats'&&isObject(v))out[k]=Object.fromEntries(['strength','endurance','agility','dexterity','intellect','discipline'].filter(x=>typeof v[x]==='number'&&Number.isFinite(v[x])).map(x=>[x,v[x]]));
  }
  return out;
 }
 function projectList(data,k){
  return (data[k]||[]).filter(isObject).map(x=>{
   const item=pick(x,fields[k]||[]);
   if(k==='hobbies')item.activities=(Array.isArray(x.activities)?x.activities:[]).filter(isObject).map(a=>pick(a,['id','title','done','completedDate','completedISO']));
   return item;
  });
 }
 function context(data,requested){
  if(!Array.isArray(requested))throw Error('Selecione as áreas que deseja compartilhar.');
  const permissions=normalizePermissions(data.corePermissions);
  const selected=[...new Set(requested)].filter(k=>typeof k==='string'&&own(groups,k));
  if(!selected.length||requested.some(k=>typeof k!=='string'||!own(groups,k))||selected.some(k=>permissions[k]!==true))throw Error('A exportação contém áreas não autorizadas.');
  const output={};
  for(const key of selected){
   const g=groups[key],section={};
   for(const list of g.lists)section[list]=projectList(data,list);
   if(key==='character'){
    section.xp=Number(data.xp)||0;
    section.attributes=pick({stats:data.currentStats},['stats']).stats||{};
   }
   output[key]=section;
  }
  return {format:'caverna-ai-context',protocolVersion:PROTOCOL_VERSION,appVersion:APP_VERSION,schemaVersion:SCHEMA_VERSION,exportedAt:stamp(),readOnly:true,scopes:selected,data:output};
 }
 return Object.freeze({APP_VERSION,SCHEMA_VERSION,PROTOCOL_VERSION,groups,listKeys,normalizePermissions,validateDataset,backup,inspectBackup,context});
})();
