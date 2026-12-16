import {rooms,staff,states,demoBrief,newOffice,employee,personName,createProject,addTask,
  approvalGate,canAdvance,advance,decide,retry,recordError,setPriority,stats,employeeState} from './model.mjs';
import {adapters,liveReady,probeAdapters} from './adapters.mjs';
import {officeScene} from './office-scene.mjs';

const key='sidaps-ai-office-v01';
const $=id=>document.getElementById(id);
const readingTime=new Intl.DateTimeFormat('id-ID',{dateStyle:'medium',timeStyle:'short'});
const interactors=new Map();
let view='overview';
let running=null;
let ticker=null;
let returnFocus=null;
let loadWarning='';
let health={};
let checking=false;
let office=readOffice();
let studioActivity=null;
window.addEventListener('sidaps-production',event=>{
  studioActivity=event.detail;
  if(view==='overview')renderFloor('floor-preview');
  if(view==='office')renderFloor('floor-full');
});

function readOffice() {
  try {
    const stored=localStorage.getItem(key);
    if (!stored) return newOffice();
    const parsed=JSON.parse(stored);
    if (parsed.mode!=='demo' || !Number.isInteger(parsed.revision) || !Array.isArray(parsed.projects) || !Array.isArray(parsed.events)) {
      throw Error('Format penyimpanan kantor tidak dikenali.');
    }
    loadWarning='';
    return parsed;
  } catch (error) {
    loadWarning='Penyimpanan browser tidak bisa dibaca. Perubahan diblokir untuk melindungi data lama.';
    return newOffice();
  }
}
function notice(text) {
  $('notice').textContent=text;
  $('notice').hidden=!text;
}
function transact(change) {
  try {
    const latest=readOffice();
    if (loadWarning) throw Error(loadWarning);
    if (latest.revision!==office.revision) {
      office=latest; render();
      throw Error('Proyek diperbarui di tab lain. Ulangi tindakan pada versi terbaru.');
    }
    const draft=structuredClone(office);
    const result=change(draft);
    draft.revision++;
    localStorage.setItem(key,JSON.stringify(draft));
    office=draft;
    render();
    return {result};
  } catch (error) { notice(error.message); return null; }
}
addEventListener('storage',event=>{
  if(event.key!==key) return;
  stopRunner(); office=readOffice(); render();
  notice(loadWarning||'Proyek diperbarui dari tab lain.');
});
function projectOf(state=office,id=state.selected) {
  return state.projects.find(project=>project.id===id);
}
const element=(tag,text='',attributes={})=>{
  const item=document.createElement(tag);
  if(text!==null) item.textContent=text;
  for(const [name,value] of Object.entries(attributes)) item.setAttribute(name,String(value));
  return item;
};
const append=(tag,items,attributes={})=>{
  const el=element(tag,null,attributes); el.append(...items.filter(Boolean)); return el;
};
const label=(title,control)=>append('label',[element('span',title),control]);
const button=(title,handler,style='quiet')=>{
  const el=element('button',title,{type:'button',class:style});
  el.addEventListener('click',handler); return el;
};
const link=(title,url)=>element('a',title,{class:'quiet',href:url});
const muted=text=>element('p',text,{class:'muted'});
const group=items=>append('div',items,{class:'actions'});
const status=(text,state)=>element('span',text,{class:'status',...(state?{'data-state':state}:{})});
const taskStatus=task=>status(states[task.state],task.state);
const select=(name,items,current)=>append('select',items.map(([value,text])=>{
  const op=element('option',text,{value});op.selected=current===value;return op;
}),{name});
const renderInto=(id,items)=>$(id).replaceChildren(...items.filter(Boolean));
function navigate(next) {
  view=next;
  document.querySelectorAll('[data-page]').forEach(node=>{node.hidden=node.dataset.page!==view;});
  document.querySelectorAll('.sidebar [data-view]').forEach(node=>{
    if(node.dataset.view===view)node.setAttribute('aria-current','page');else node.removeAttribute('aria-current');
  });
  render();
  $('workspace').focus({preventScroll:true});
  window.scrollTo(0,0);
}
function showDialog(title,...children) {
  if(!$('dialog').open) returnFocus=document.activeElement;
  $('dialog-title').textContent=title;
  renderInto('dialog-body',children);
  if(!$('dialog').open)$('dialog').showModal();
  $('dialog-body').querySelector('input,select,textarea,button')?.focus();
}
function closeDialog() {
  if($('dialog').open)$('dialog').close();
}
$('dialog').addEventListener('close',()=>{
  if(returnFocus?.isConnected) returnFocus.focus(); else $('workspace').focus({preventScroll:true});
});
function metric(key,label,value) {
  return append('div',[element('strong',value),element('small',label)],{class:'metric','data-key':key});
}
function renderFloor(id) {
  const roomsUI=rooms.map(room=>{
    const demoStaff=staff.filter(person=>person.room===room.id).map(person=>({
      name:person.name,active:['Sedang bekerja','Menerima tugas','Membutuhkan revisi'].includes(employeeState(office,person.id)),
    }));
    const production=studioActivity?.room===room.id&&studioActivity.active;
    const people=room.id==='ceo'?[{name:'CEO',active:stats(office).review>0}]:room.id==='meeting'
      ?[{name:'Nara',active:false},{name:'Rima',active:false}]:demoStaff;
    const count=demoStaff.filter(person=>person.active).length;
    const caption=production?studioActivity.label:room.id==='ceo'?`${stats(office).review} persetujuan DEMO`:
      count?`${count} staf bertugas · DEMO`:room.id==='meeting'?'Ruang koordinasi':`${people.length} staf`;
    const tile=button('',()=>openRoom(room.id),'room');
    tile.setAttribute('aria-label','Buka '+room.name);
    tile.setAttribute('data-active',String(Boolean(production||count)));
    tile.append(officeScene(room.id,people.map((person,index)=>production&&index===0?{...person,active:true}:person),
      Boolean(production||count)),append('span',[element('strong',room.name),element('small',caption)],{class:'room-info'}));
    return tile;
  });
  renderInto(id,roomsUI);
}
function eventList(events,showIds=false) {
  if(!events.length) return muted('Belum ada aktivitas.');
  return append('div',events.map(event=>{
    const heading=element('strong',`${personName(event.from)} → ${personName(event.to)} · ${event.kind}`);
    return append('article',[heading,element('time',readingTime.format(new Date(event.time)),{datetime:event.time}),
      element('p',event.text),element('small',showIds?`Proyek ${event.projectId} · Tugas ${event.taskId}`:''),
      ...(event.simulated?[status('DEMO')]:[])],{class:'event'});
  }));
}
function dashboard() {
  const s=stats(office);
  renderInto('stats',[metric('active','Proyek aktif',s.active),metric('total','Tugas',s.total),
    metric('done','Selesai',s.done),metric('review','Menunggu CEO',s.review),metric('failed','Gagal',s.failed)]);
  renderFloor('floor-preview');
  const briefEvents=office.events.filter(event=>['Instruksi','Rencana'].includes(event.kind)).slice(-4);
  renderInto('command-thread',briefEvents.length?briefEvents.map(event=>append('div',[
    element('strong',event.simulated?'Nara · DEMO':'CEO'),element('span',event.text)
  ],{class:'bubble '+(event.simulated?'':'ceo')})):[muted('Tulis instruksi untuk menyusun rencana kerja.')]);
  const queue=office.projects.flatMap(project=>project.tasks.filter(task=>['review','queued','working','quality','failed'].includes(task.state))
    .map(task=>({project,task})));
  const priority={Tinggi:0,Normal:1,Rendah:2};
  queue.sort((a,b)=>Number(b.task.state==='review')-Number(a.task.state==='review')||priority[a.project.priority]-priority[b.project.priority]);
  renderInto('queue',queue.length?queue.slice(0,6).map(({project,task})=>append('div',[
    append('div',[element('strong',task.name),muted(project.title)]),taskStatus(task),
    button('Tinjau',()=>openTask(project.id,task.id)),
  ],{class:'row'})):[muted('Antrean kosong. Buat proyek atau jalankan demo.')]);
  renderInto('health',adapters.slice(0,4).filter(adapter=>adapter.id!=='vocal').map(adapter=>append('div',[
    element('span',adapter.name),status(health[adapter.id]||(adapter.connected?'Terhubung':'Belum terhubung')),
  ],{class:'row'})));
  renderInto('recent',[eventList(office.events.slice(-5).reverse())]);
  renderInto('department-summary',rooms.filter(room=>staff.some(person=>person.room===room.id))
    .map(room=>{
      const tasks=office.projects.flatMap(project=>project.tasks.filter(task=>employee(task.owner)?.room===room.id));
      return append('div',[element('span',room.name),status(`${tasks.filter(task=>task.state==='done').length}/${tasks.length} selesai`),
        button('Laporan',()=>openRoom(room.id))],{class:'row'});
    }));
}
function avatar(person) {
  const hue=(staff.indexOf(person)*31+250)%360;
  return append('span',[element('span',person.name.slice(0,2).toUpperCase())],{class:'avatar',style:'--hue:'+hue,'aria-hidden':'true'});
}
function renderTeam() {
  renderInto('team',staff.map(person=>{
    const card=button('',()=>openProfile(person.id),'profile-card');
    card.append(avatar(person),append('span',[element('strong',person.name),element('small',person.role),
      element('small',employeeState(office,person.id))]));
    return card;
  }));
}
function openProfile(id) {
  const person=employee(id);
  if(!person)return;
  const history=office.events.filter(event=>event.to===id||event.from===id).slice(-12).reverse();
  const tasks=office.projects.flatMap(project=>project.tasks.filter(task=>task.owner===id)
    .map(task=>button(task.name,()=>openTask(project.id,task.id))));
  showDialog(person.name,append('div',[
    avatar(person),element('strong',person.role),status(employeeState(office,id)),muted(person.skill),
    element('p','Akses · '+person.access),
    muted('Instruksi peran · '+person.skill+'. Lapor ke General Manager.'),
    element('h3','Tugas'),tasks.length?group(tasks):muted('Belum ditugaskan.'),
    element('h3','Riwayat'),eventList(history,true),
  ],{class:'details'}));
}
function openRoom(id) {
  const room=rooms.find(item=>item.id===id);
  if(!room)return;
  if(id==='meeting') { closeDialog(); navigate('meeting'); return; }
  if(id==='ceo') { closeDialog(); navigate('overview'); return; }
  const people=staff.filter(person=>person.room===id);
  const roomTasks=office.projects.flatMap(project=>project.tasks.filter(task=>employee(task.owner)?.room===id)
    .map(task=>({project,task})));
  const matching=adapters.filter(adapter=>({music:['music'],vocal:['vocal'],film:['video'],shorts:['shorts'],
    design:['thumbnail'],marketing:['marketing'],quality:['quality'],engineering:adapters.map(item=>item.id)}[id]??[]).includes(adapter.id));
  const roomEvents=office.events.filter(event=>people.some(person=>[event.from,event.to].includes(person.id))).slice(-8).reverse();
  showDialog(room.name,append('div',[muted(room.description),element('h3','Tim divisi'),
    group(people.map(person=>button(person.name,()=>openProfile(person.id)))),
    element('h3','Tugas dan laporan'),studioActivity?.room===id&&studioActivity.active?status(studioActivity.label):null,
    roomTasks.length?append('div',roomTasks.map(({task,project})=>append('div',[
      element('span',`${task.name} · ${project.title}`),taskStatus(task),button('Tinjau',()=>openTask(project.id,task.id))
    ],{class:'row'}))):muted('Belum ada tugas divisi.'),
    ...matching.map(adapter=>append('div',[element('span',adapter.name),status('Belum terhubung'),adapter.url?link('Buka Studio',adapter.url):null],{class:'row'})),
    element('h3','Aktivitas divisi'),eventList(roomEvents,true),
  ],{class:'details'}));
}
function showProjects() {
  const project=projectOf();
  if(!project){
    renderInto('project-picker',[]);renderInto('project',[append('div',[muted('Buat proyek untuk membuka papan produksi.'),button('Jalankan Demo',startDemo,'primary')],{class:'panel'})]);
    renderInto('kanban',[]);return;
  }
  const picker=select('project',office.projects.map(item=>[item.id,item.title]),project.id);
  picker.addEventListener('change',()=>{
    stopRunner();transact(draft=>{draft.selected=picker.value;});
    $('project-picker').querySelector('select').focus();
  });
  renderInto('project-picker',[label('Pilih proyek',picker)]);
  const pending=approvalGate(project);
  const summary=project.tasks.filter(task=>task.state==='done').length;
  const priority=select('priority',['Tinggi','Normal','Rendah'].map(value=>[value,value]),project.priority);
  priority.addEventListener('change',()=>{
    transact(draft=>setPriority(draft,projectOf(draft),priority.value));
    $('project').querySelector('[name="priority"]')?.focus();
  });
  const runner=button(running===project.id?'Jeda demo':'Jalankan demo',()=>running===project.id?stopRunner(true):startRunner(project.id),'primary');
  runner.disabled=running!==project.id&&!canAdvance(project);
  const step=button('Langkah berikutnya',()=>transact(draft=>advance(draft,projectOf(draft))));
  step.disabled=running===project.id||!canAdvance(project);
  const assign=button('Berikan Tugas',()=>openAssign(project));
  assign.disabled=!['planned','queued'].includes(project.tasks.find(task=>task.id==='final-qc').state);
  renderInto('project',[append('div',[element('h2',project.title),muted('Project ID · '+project.id),
    element('p',project.brief),element('p',`Divisi penanggung jawab: General Manager · ${summary}/${project.tasks.length} tugas selesai · Vokal ${project.request.singer}`),
    append('form',[label('Prioritas',priority)]),pending?status(states.review,'review'):null,
    group([runner,step,pending?button('Tinjau persetujuan',()=>openTask(project.id,pending.id),'primary'):null,assign,
      button('Riwayat',()=>showDialog('Riwayat proyek',eventList(office.events.filter(event=>event.projectId===project.id).reverse(),true))),
      button('Laporan',()=>openReport(project.id))]),
  ],{class:'panel project-meta'})]);
  renderInto('kanban',Object.entries(states).map(([state,name])=>append('section',[element('h3',name),
    ...project.tasks.filter(task=>task.state===state).map(task=>{
      const card=button(task.name,()=>openTask(project.id,task.id),'task-card');
      card.append(element('small',personName(task.owner)));return card;
    })],{class:'lane'})));
}
function openTask(projectId,taskId) {
  const project=projectOf(office,projectId); const task=project?.tasks.find(item=>item.id===taskId);
  if(!task)return;
  const note=element('textarea','',{rows:3,maxlength:600,placeholder:'Catatan keputusan atau error'});
  const decideAction=choice=>{
    const result=transact(draft=>decide(draft,projectOf(draft,projectId),taskId,choice,note.value));
    if(result) {openTask(projectId,taskId);notice('Keputusan CEO disimpan.');}
    else note.setCustomValidity($('notice').textContent);
    if(note.validationMessage) {note.reportValidity();note.setCustomValidity('');}
  };
  const taskActions=task.state==='review'?
    group([button('Setujui',()=>decideAction('approve'),'primary'),button('Minta Revisi',()=>decideAction('revision')),button('Tolak',()=>decideAction('reject'),'danger')])
    : task.state==='failed'?button('Buka Kembali',()=>{if(transact(draft=>retry(draft,projectOf(draft,projectId),taskId)))openTask(projectId,taskId);})
    : ['working','quality'].includes(task.state)?button('Catat Error',()=>{
      if(!note.value.trim()){note.setCustomValidity('Isi catatan error.');note.reportValidity();note.setCustomValidity('');return;}
      stopRunner();if(transact(draft=>recordError(draft,projectOf(draft,projectId),taskId,note.value)))openTask(projectId,taskId);
    }):null;
  const output=task.results.map(result=>append('div',[status('Checklist DEMO'),element('p',result.text)],{class:'bubble'}));
  const files=(task.files??[]).map(file=>append('div',[link(file.title,file.url),status('Referensi CEO')],{class:'row'}));
  const fileForm=element('form');
  const url=element('input','',{type:'url',required:'',maxlength:500,placeholder:'https://…'});
  const fileTitle=element('input','',{required:'',maxlength:80,placeholder:'Nama hasil atau referensi'});
  fileForm.append(label('Nama file',fileTitle),label('Alamat file HTTPS',url),element('button','Tambahkan Referensi',{type:'submit',class:'quiet'}));
  fileForm.addEventListener('submit',event=>{
    event.preventDefault();
    const address=new URL(url.value);
    if(address.protocol!=='https:'||address.username||address.password){url.setCustomValidity('Gunakan alamat HTTPS tanpa kredensial.');url.reportValidity();url.setCustomValidity('');return;}
    const uploaded=transact(draft=>{
      const owner=projectOf(draft,projectId);
      const item=owner.tasks.find(item=>item.id===taskId);
      (item.files??=[]).push({title:fileTitle.value.trim(),url:address.href});
      draft.events.push({id:crypto.randomUUID(),time:new Date().toISOString(),projectId,taskId,from:'ceo',to:item.owner,kind:'Referensi',text:fileTitle.value.trim(),simulated:false});
    });
    if(uploaded)openTask(projectId,taskId);
  });
  showDialog(task.name,append('div',[muted(project.title),taskStatus(task),
    element('p','Penanggung jawab · '+personName(task.owner)),
    element('p','Dependensi · '+(task.dependencies.map(id=>project.tasks.find(item=>item.id===id)?.name).join(', ')||'Tidak ada')),
    muted(task.summary),...task.notes.map(item=>element('p','Catatan CEO · '+item.text)),
    ...output,...files,append('details',[element('summary','Lampirkan referensi hasil'),fileForm]),
    (task.state==='review'||['working','quality'].includes(task.state))?label('Catatan',note):null,taskActions,
  ],{class:'details'}));
}
function openAssign(project) {
  const form=element('form');
  const task=element('input','',{name:'name',required:'',maxlength:90});
  const who=select('owner',staff.map(person=>[person.id,`${person.name} · ${person.role}`]),'producer');
  const after=select('after',[['','Tanpa dependensi'],...project.tasks.filter(item=>!['final-qc','final-gate','archive'].includes(item.id)).map(item=>[item.id,item.name])],'');
  form.append(label('Nama tugas',task),label('Karyawan',who),label('Mulai setelah',after),element('button','Berikan Tugas',{type:'submit',class:'primary'}));
  form.addEventListener('submit',event=>{
    event.preventDefault();
    const result=transact(draft=>addTask(draft,projectOf(draft,project.id),Object.fromEntries(new FormData(form))));
    if(result) {closeDialog();notice('Tugas ditambahkan ke proyek.');}
    else { task.setCustomValidity($('notice').textContent);task.reportValidity();task.setCustomValidity(''); }
  });
  showDialog('Berikan tugas',form);
}
function openReport(id) {
  const project=projectOf(office,id);
  if(!project)return;
  const events=office.events.filter(event=>event.projectId===id);
  const summaries=Object.entries(states).map(([state,name])=>append('div',[
    element('span',name),status(String(project.tasks.filter(task=>task.state===state).length),state)
  ],{class:'row'}));
  showDialog('Laporan produksi DEMO',append('div',[element('strong',project.title),...summaries,
    element('h3','Persetujuan CEO'),...project.approvals.map(item=>element('p',`${item.taskId} · ${({approve:'Disetujui',reject:'Ditolak',revision:'Diminta revisi'})[item.decision]} · ${item.note}`)),
    button('Ekspor Laporan',()=>exportReport(project,events),'primary'),element('h3','Riwayat'),eventList(events.slice().reverse(),true),
  ],{class:'details'}));
}
function exportReport(project,events) {
  const content=new Blob([JSON.stringify({report:'SIDAPS AI Office DEMO',project,events},null,2)],{type:'application/json'});
  const url=URL.createObjectURL(content);
  const anchor=element('a','',{download:`SIDAPS-DEMO-${project.id}.json`,href:url});
  document.body.append(anchor);anchor.click();anchor.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
  notice('Laporan DEMO dikirim ke unduhan browser.');
}
function formProject() {
  const form=element('form');
  const title=element('input','',{name:'title',maxlength:90});
  const brief=element('textarea','',{name:'brief',required:'',maxlength:1200,rows:4});
  const priority=select('priority',['Tinggi','Normal','Rendah'].map(value=>[value,value]),'Normal');
  form.append(label('Nama proyek',title),label('Instruksi CEO',brief),label('Prioritas',priority),
    element('button','Buat Proyek',{type:'submit',class:'primary'}));
  form.addEventListener('submit',event=>{
    event.preventDefault();
    if(submitProject(Object.fromEntries(new FormData(form))))closeDialog();
    else{brief.setCustomValidity($('notice').textContent);brief.reportValidity();brief.setCustomValidity('');}
  });
  showDialog('Buat proyek DEMO',form);
}
function submitProject(fields) {
  stopRunner();
  const created=transact(draft=>createProject(draft,fields));
  if(created){navigate('projects');notice('Rencana DEMO disusun. Tinjau tugas atau jalankan alurnya.');}
  return created?.result;
}
function startDemo() {
  const existing=office.projects.find(project=>project.brief===demoBrief);
  if(existing){
    stopRunner(); const selected=transact(draft=>{draft.selected=existing.id;});
    if(selected){navigate('projects');startRunner(existing.id);}
    return;
  }
  const created=submitProject({title:'Tak Bisa Melupakanmu',brief:demoBrief});
  if(created)startRunner(created.id);
}
function startRunner(id) {
  if(!canAdvance(projectOf(office,id))) {notice('Tinjau persetujuan, error, atau laporan proyek.');return;}
  stopRunner();running=id;render();
  ticker=setInterval(()=>{
    if(!canAdvance(projectOf(office,id))){stopRunner(true);return;}
    const changed=transact(draft=>advance(draft,projectOf(draft,id)));
    if(!changed||!canAdvance(projectOf(office,id))){
      stopRunner(true);
      if(changed)notice(approvalGate(projectOf(office,id))?'Demo dijeda di keputusan CEO.':'Alur DEMO selesai.');
    }
  },490);
}
function stopRunner(refresh=false) {
  clearInterval(ticker);ticker=null;running=null;
  if(refresh)render();
}
function renderSettings() {
  const ready=liveReady();
  renderInto('mode-settings',[append('div',[status('DEMO aktif'),status(ready?'Live siap':'Live belum terhubung')],{class:'row'}),
    muted('DEMO menjalankan status, checklist, dan keputusan. Mode Live memerlukan adapter produksi dan autentikasi yang dikonfigurasi.')]);
  renderInto('connections',adapters.map(adapter=>append('div',[append('div',[element('strong',adapter.name),muted(adapter.description)]),
    ...(adapter.connected?[status('Terhubung')]:[status('Belum terhubung')]),health[adapter.id]?status(health[adapter.id]):null,adapter.url?link('Buka',adapter.url):null],{class:'row'})));
  if (['localhost','127.0.0.1','[::1]'].includes(location.hostname)) {
    const check=button(checking?'Memeriksa status PC…':'Periksa Status PC',checkConnections);
    check.disabled=checking;
    $('connections').append(check);
  }
  $('reduce-motion').checked=Boolean(office.reduceMotion);
}
async function checkConnections() {
  if(checking)return;
  checking=true;
  if(view==='settings')renderSettings();
  try { health=await probeAdapters(location.hostname); }
  finally { checking=false; render(); }
}
function render() {
  document.body.classList.toggle('reduce',Boolean(office.reduceMotion));
  if(view==='overview')dashboard();
  if(view==='office')renderFloor('floor-full');
  if(view==='projects')showProjects();
  if(view==='staff')renderTeam();
  if(view==='meeting')renderInto('meeting-log',[eventList(office.events.slice().reverse(),true)]);
  if(view==='settings')renderSettings();
}
interactors.set('demo',startDemo);interactors.set('new',formProject);interactors.set('close',closeDialog);
document.addEventListener('click',event=>{
  const target=event.target.closest('[data-view],[data-action]');
  if(!target)return;
  if(target.dataset.view)navigate(target.dataset.view);
  else interactors.get(target.dataset.action)?.();
});
$('command-form').addEventListener('submit',event=>{
  event.preventDefault();
  if(submitProject(Object.fromEntries(new FormData(event.currentTarget))))event.currentTarget.reset();
});
$('reduce-motion').addEventListener('change',event=>{
  transact(draft=>{draft.reduceMotion=event.target.checked;});
});
render();
if(loadWarning)notice(loadWarning);
void checkConnections();
