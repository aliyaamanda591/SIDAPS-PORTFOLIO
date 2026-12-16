const api='/api/office-production';
const $=id=>document.getElementById(id);
const local=['127.0.0.1','localhost','[::1]'].includes(location.hostname);
const intake=$('production-form'), retry=$('production-retry'), picker=$('production-picker');
const file=$('audio-file'), drop=$('audio-drop'), status=$('production-status'), progress=$('production-progress');
const connection=$('production-connection');
const steps=['step-select','step-render','step-review'];
let selected='';
let timer;
let generation=0;
let suggestedTitle='';
const statusLabels={queued:'Dalam antrean',running:'Sedang diproses',ready:'Siap ditinjau',needs_lyrics:'Perlu lirik',failed:'Perlu diperiksa'};

function link(text,url,{download=false,primary=false}={}){
  const anchor=document.createElement('a');
  anchor.className=primary?'primary':'quiet';
  anchor.textContent=text;
  anchor.href=url;
  if(download)anchor.download='';
  return anchor;
}
function updateStep(step){
  for(const id of steps){
    const element=$(id);
    if(id===step)element.setAttribute('aria-current','step');
    else element.removeAttribute('aria-current');
    element.classList.toggle('step-complete',steps.indexOf(id)<steps.indexOf(step));
  }
}
function signal(job){
  const stage=job?.stage??'';
  const active=job?.status==='running';
  const room=/Whisper|lirik dengan/i.test(stage)?'vocal':/Shorts/i.test(stage)?'shorts':'film';
  window.dispatchEvent(new CustomEvent('sidaps-production',{detail:{room,active,label:stage}}));
}
function showStatus(text,error=false){
  status.textContent=text;
  status.classList.toggle('production-error',error);
}
function setBusy(busy){
  progress.hidden=!busy;
  intake.querySelector('button[type="submit"]').disabled=busy;
  retry.querySelector('button').disabled=busy;
}
async function request(path,options={}){
  const response=await fetch(api+path,{cache:'no-store',...options});
  if(!response.headers.get('content-type')?.includes('application/json'))throw Error('Jalankan versi terbaru SIDAPS Studio di PC, lalu muat ulang halaman ini.');
  const data=await response.json();
  if(!response.ok)throw Error(data.error||'Permintaan tidak berhasil.');
  return data;
}
async function library(){
  const entries=await request('/jobs');
  picker.replaceChildren(new Option(entries.length?'Pilih proyek di PC ini':'Belum ada produksi',''),
    ...entries.map(entry=>new Option(`${entry.title} · ${statusLabels[entry.status]??entry.status}`,entry.id)));
  picker.value=selected;
}
function showFiles(files){
  const filesPanel=$('production-files');
  const videos=document.createElement('div');
  videos.className='production-outputs';
  const labels={'music-video.mp4':'Video lirik · 16:9','short-1.mp4':'Shorts 1 · 9:16','short-2.mp4':'Shorts 2 · 9:16','short-3.mp4':'Shorts 3 · 9:16'};
  for(const item of files.filter(candidate=>candidate.name.endsWith('.mp4'))){
    const card=document.createElement('article');
    card.className='production-output';
    const title=document.createElement('strong');
    title.textContent=labels[item.name]||item.name;
    const video=document.createElement('video');
    video.src=item.url;
    video.controls=true;
    video.playsInline=true;
    video.preload='metadata';
    video.setAttribute('aria-label',title.textContent);
    card.append(title,video,link('Unduh MP4',item.url,{download:true}));
    videos.append(card);
  }
  const documents=document.createElement('div');
  documents.className='actions';
  const documentLabels={'music-video.srt':'Subtitle video lirik','short-1.srt':'Subtitle Shorts 1','short-2.srt':'Subtitle Shorts 2',
    'short-3.srt':'Subtitle Shorts 3','lirik.txt':'Unduh lirik TXT','youtube.txt':'Judul dan deskripsi YouTube','manifest.json':'Detail paket'};
  for(const item of files.filter(candidate=>!candidate.name.endsWith('.mp4')))documents.append(link(documentLabels[item.name]||item.name,item.url,{download:true}));
  if(files.length){
    const uploader=link('Buka YouTube Studio','https://studio.youtube.com/');
    uploader.rel='noopener noreferrer';uploader.target='_blank';documents.append(uploader);
  }
  filesPanel.replaceChildren(videos,documents);
}
function remember(id){
  try{if(id)sessionStorage.setItem('sidaps-production-selected',id);else sessionStorage.removeItem('sidaps-production-selected');}catch{}
}
async function openJob(id){
  clearTimeout(timer);
  selected=id;
  remember(id);
  const iteration=++generation;
  $('production-result').hidden=true;
  if(!id){updateStep('step-select');setBusy(false);signal(null);showStatus('Pilih lagu untuk mulai.');return;}
  setBusy(true);updateStep('step-render');showStatus('Membuka proyek…');
  let failures=0;
  const poll=async()=>{
    try{
      const job=await request('/jobs/'+encodeURIComponent(id));
      if(iteration!==generation)return;
      failures=0;
      showStatus(job.error?`${job.stage} · ${job.error}`:job.stage,job.status==='failed');
      const working=['queued','running'].includes(job.status);
      signal(job);
      if(working){timer=setTimeout(poll,1700);return;}
      setBusy(false);
      updateStep('step-review');
      $('production-result').hidden=false;
      $('production-result-title').textContent=job.title;
      $('production-lyrics-source').textContent=job.captions==='whisper'
        ? `Lirik dari ${job.model||'Whisper'}. Dengarkan dan koreksi jika ada kata yang meleset.`
        : job.captions==='srt'?'Lirik memakai subtitle SRT yang kamu berikan.':'Tambahkan SRT bertiming atau coba transkripsi lagi.';
      $('production-srt').value=job.srt;
      $('production-editor').open=!job.files.length;
      showFiles(job.files);
      retry.querySelector('button').textContent=job.files.length?'Render Ulang dengan Lirik Ini':'Coba Lagi atau Gunakan SRT';
      const current=picker.querySelector(`option[value="${id}"]`);
      if(current)current.textContent=`${job.title} · ${statusLabels[job.status]??job.status}`;
    }catch(error){
      if(iteration!==generation)return;
      if(++failures<3){timer=setTimeout(poll,2100);return;}
      showStatus(error.message,true);setBusy(false);signal(null);
    }
  };
  await poll();
}
function showSelection(){
  const audio=file.files[0];
  const name=$('audio-name');
  name.textContent=audio?audio.name:'MP3, WAV, M4A, FLAC, OGG, atau AAC';
  drop.classList.toggle('has-file',Boolean(audio));
  const title=$('production-title-input');
  const canSuggest=!title.value.trim()||title.value===suggestedTitle;
  suggestedTitle=audio?audio.name.replace(/\.[^/.]+$/,'').replace(/[_-]+/g,' ').slice(0,100):'';
  if(canSuggest)title.value=suggestedTitle;
}
file.addEventListener('change',showSelection);
for(const type of ['dragenter','dragover'])drop.addEventListener(type,event=>{
  if(!event.dataTransfer.types.includes('Files'))return;
  event.preventDefault();drop.classList.add('dragging');
});
drop.addEventListener('dragleave',()=>drop.classList.remove('dragging'));
drop.addEventListener('drop',event=>{
  event.preventDefault();drop.classList.remove('dragging');
  if(!event.dataTransfer.files.length)return;
  if(event.dataTransfer.files.length!==1){showStatus('Pilih satu file lagu untuk setiap proyek.',true);return;}
  const transfer=new DataTransfer();
  transfer.items.add(event.dataTransfer.files[0]);
  file.files=transfer.files;
  showSelection();
});
picker.addEventListener('change',()=>void openJob(picker.value));
intake.addEventListener('submit',async event=>{
  event.preventDefault();
  if(!file.files.length)return;
  setBusy(true);updateStep('step-render');
  showStatus('Menyalin lagu ke Studio PC…');
  try{
    const job=await request('/jobs',{method:'POST',body:new FormData(intake)});
    selected=job.id;remember(job.id);intake.reset();showSelection();
    await library();await openJob(job.id);
  }catch(error){showStatus(error.message,true);setBusy(false);updateStep('step-select');}
});
retry.addEventListener('submit',async event=>{
  event.preventDefault();
  if(!selected)return;
  try{
    const job=await request('/jobs/'+encodeURIComponent(selected)+'/retry',{method:'POST',
      headers:{'Content-Type':'application/json'},body:JSON.stringify({srt:$('production-srt').value})});
    await openJob(job.id);
  }catch(error){showStatus(error.message,true);}
});
async function connect(){
  if(!local){
    const message=document.createElement('p');
    message.textContent='Pilih file dan mulai produksi melalui SIDAPS Studio yang berjalan di PC.';
    connection.replaceChildren(message,link('Buka Produksi di PC','http://127.0.0.1:3231/ai-office/#produksi',{primary:true}));
    return;
  }
  try{
    const info=await request('/status');
    connection.textContent=info.whisper?'Lirik dibuat otomatis dari audio. File lagu tetap di PC.':'Sertakan subtitle SRT karena transkripsi lokal belum tersedia.';
    $('production-mode').hidden=false;
    $('production-local').hidden=false;
    try{selected=sessionStorage.getItem('sidaps-production-selected')||'';}catch{}
    await library();
    if(picker.value)await openJob(picker.value);
  }catch(error){connection.textContent=error.message;}
}
void connect();
