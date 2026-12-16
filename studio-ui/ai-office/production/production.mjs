const api='/api/office-production';
const $=id=>document.getElementById(id);
const local=['127.0.0.1','localhost','[::1]'].includes(location.hostname);
const intake=$('production-form');
const retry=$('production-retry');
const picker=$('production-picker');
const status=$('production-status');
const progress=$('production-progress');
const connection=$('production-connection');
let selected='';
let timer;
let version=0;

function link(text,url,download=false){
  const anchor=document.createElement('a');
  anchor.className='quiet';
  anchor.textContent=text;
  anchor.href=url;
  if(download)anchor.download='';
  return anchor;
}
async function request(path,options={}){
  const response=await fetch(api+path,{cache:'no-store',...options});
  if(!response.headers.get('content-type')?.includes('application/json'))throw Error('API produksi belum tersedia di Studio PC ini.');
  const data=await response.json();
  if(!response.ok)throw Error(data.error||'Permintaan tidak berhasil.');
  return data;
}
async function library(){
  const entries=await request('/jobs');
  picker.replaceChildren(new Option('Pilih dari daftar',''),...entries.map(entry=>new Option(entry.title,entry.id)));
  picker.value=selected;
}
function showFiles(files){
  const filesPanel=$('production-files');
  const cards=document.createElement('div');
  cards.className='production-outputs';
  const labels={'music-video.mp4':'Video Musik · 16:9','short-1.mp4':'Shorts 1 · 9:16','short-2.mp4':'Shorts 2 · 9:16','short-3.mp4':'Shorts 3 · 9:16'};
  for(const file of files.filter(item=>item.name.endsWith('.mp4'))){
    const card=document.createElement('article');
    card.className='production-output';
    const title=document.createElement('strong');
    title.textContent=labels[file.name]||file.name;
    const video=document.createElement('video');
    video.src=file.url;
    video.controls=true;
    video.playsInline=true;
    video.preload='metadata';
    video.setAttribute('aria-label',title.textContent);
    card.append(title,video,link('Unduh MP4',file.url,true));
    cards.append(card);
  }
  const documents=document.createElement('div');
  documents.className='actions';
  const documentLabels={'music-video.srt':'Subtitle video musik','short-1.srt':'Subtitle Shorts 1','short-2.srt':'Subtitle Shorts 2',
    'short-3.srt':'Subtitle Shorts 3','lirik.txt':'Unduh lirik TXT','youtube.txt':'Judul dan deskripsi YouTube','manifest.json':'Detail paket'};
  for(const file of files.filter(item=>!item.name.endsWith('.mp4')))documents.append(link(documentLabels[file.name]||file.name,file.url,true));
  if(files.length){
    const uploader=link('Buka YouTube Studio','https://studio.youtube.com/');
    uploader.rel='noopener noreferrer';uploader.target='_blank';documents.append(uploader);
  }
  filesPanel.replaceChildren(cards,documents);
}
async function openJob(id){
  clearTimeout(timer);
  selected=id;
  const iteration=++version;
  $('production-result').hidden=true;
  if(!id){progress.hidden=true;status.textContent='';return;}
  progress.hidden=false;status.textContent='Membuka proyek…';
  const poll=async()=>{
    try{
      const job=await request('/jobs/'+encodeURIComponent(id));
      if(iteration!==version)return;
      status.textContent=job.error?job.stage+' · '+job.error:job.stage;
      const working=['queued','running'].includes(job.status);
      progress.hidden=!working;
      if(working){timer=setTimeout(poll,1700);return;}
      $('production-result').hidden=false;
      $('production-result-title').textContent=job.title;
      $('production-lyrics-source').textContent=job.captions==='whisper'
        ? `Draf ${job.model||'Whisper'} · ${job.uncertain??0} segmen perlu perhatian. Dengarkan dan koreksi sebelum unggah.`
        : job.captions==='srt'?'Lirik berasal dari SRT yang kamu berikan.':'Sediakan SRT bertiming atau jalankan kembali transkripsi lokal.';
      $('production-srt').value=job.srt;
      showFiles(job.files);
      if(!job.files.length)retry.querySelector('button').textContent='Coba Lagi atau Render dengan SRT';
      else retry.querySelector('button').textContent='Render Ulang dengan Lirik Ini';
    }catch(error){
      if(iteration!==version)return;
      status.textContent=error.message;progress.hidden=true;
    }
  };
  await poll();
}
picker.addEventListener('change',()=>void openJob(picker.value));
intake.addEventListener('submit',async event=>{
  event.preventDefault();
  const submit=intake.querySelector('button');
  submit.disabled=true;
  status.textContent='Menyalin audio ke Studio PC…';
  try{
    const job=await request('/jobs',{method:'POST',body:new FormData(intake)});
    intake.reset();
    selected=job.id;await library();await openJob(job.id);
  }catch(error){status.textContent=error.message;}
  finally{submit.disabled=false;}
});
retry.addEventListener('submit',async event=>{
  event.preventDefault();
  if(!selected)return;
  try{
    const job=await request('/jobs/'+encodeURIComponent(selected)+'/retry',{method:'POST',
      headers:{'Content-Type':'application/json'},body:JSON.stringify({srt:$('production-srt').value})});
    await openJob(job.id);
  }catch(error){status.textContent=error.message;}
});
async function connect(){
  if(!local){
    connection.textContent='Audio dan proyek diproses di Studio PC. Buka Studio yang berjalan di PC untuk mengunggah lagu.';
    connection.append(link('Buka Studio PC','http://127.0.0.1:3231/ai-office/production/'));
    return;
  }
  try{
    const info=await request('/status');
    connection.textContent=info.whisper
      ? 'Studio PC siap. Whisper bisa menyiapkan draf lirik dari audio ketika SRT kosong.'
      : 'Studio PC siap. Sertakan SRT bertiming karena Whisper lokal belum tersedia.';
    $('production-local').hidden=false;
    await library();
  }catch(error){connection.textContent=error.message;}
}
void connect();
