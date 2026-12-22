const base='/api/playlist';
const $=id=>document.getElementById(id);
const form=$('playlist-form'),list=$('playlist-list'),history=$('playlist-history'),progress=$('playlist-progress');
const local=['localhost','127.0.0.1','[::1]'].includes(location.hostname);
let tracks=[],chosen=new Set(),selected='',timer,generation=0,busy=false;
let suggestedTitle='';
const titleInput=$('playlist-title');
const submit=form.querySelector('button[type=submit]');
const selectedTracks=()=>tracks.filter(track=>chosen.has(track.id));

function action(title,url,download=false){
 const anchor=document.createElement('a');
 anchor.className=download?'quiet':'primary';
 anchor.textContent=title;anchor.href=url;
 if(download)anchor.download='';
 return anchor;
}
function node(tag,text,css){
 const item=document.createElement(tag);if(text)item.textContent=text;if(css)item.className=css;return item;
}
async function request(path,options={}){
 const response=await fetch(base+path,{cache:'no-store',...options});
 if(!response.headers.get('content-type')?.includes('application/json'))throw Error('Buka versi terbaru Studio PC untuk memakai Robot Playlist.');
 const payload=await response.json();
 if(!response.ok)throw Error(payload.error||'Permintaan gagal.');
 return payload;
}
function setStatus(text){$('playlist-status').textContent=text;}
function draw(focusId='',focusControl='button'){
 list.replaceChildren();
 const ordered=selectedTracks();
 tracks.forEach((track,index)=>{
  const row=node('li','','track-row');
  const label=node('label','','track-choice');
  const check=node('input');
  check.type='checkbox';check.checked=chosen.has(track.id);
  check.addEventListener('change',()=>{if(check.checked)chosen.add(track.id);else chosen.delete(track.id);draw(track.id,'input');});
  const description=node('span',track.title);
  description.append(node('small',track.kind==='video'?'Audio diambil dari video':'Audio asli'));
  label.append(check,description);
  const order=node('div','','track-controls');
  for(const [amount,glyph,name] of [[-1,'↑','Naikkan'],[1,'↓','Turunkan']]){
   const button=node('button',glyph,'quiet');
   button.type='button';button.setAttribute('aria-label',name+' '+track.title);
   const position=ordered.findIndex(item=>item.id===track.id);
   const neighbor=position>=0?ordered[position+amount]:undefined;
   const target=neighbor?tracks.indexOf(neighbor):-1;
   button.disabled=target<0;
   button.addEventListener('click',()=>{
    [tracks[index],tracks[target]]=[tracks[target],tracks[index]];
    draw(track.id);
   });
   order.append(button);
  }
  row.dataset.track=track.id;
  row.dataset.selected=String(check.checked);
  const position=check.checked?String(ordered.indexOf(track)+1):'–';
  row.append(node('span',position,'track-order'),label,order);list.append(row);
 });
 counts();
 if(focusId)list.querySelector(`[data-track="${focusId}"] ${focusControl}:not(:disabled)`)?.focus();
}
function counts(){
 const count=chosen.size;
 $('playlist-count').textContent=`${count} lagu dipilih`;
 $('playlist-submit-label').textContent=count>=2&&count<=40?`Buat Playlist ${count} Lagu`:'Buat Video Playlist';
 $('playlist-reset').disabled=!tracks.length||count===tracks.length||tracks.length>40;
 $('playlist-clear').disabled=count===0;
 const nextTitle=count?`SIDAPS MUSIC · Playlist ${count} Lagu`:'';
 if(!titleInput.value||titleInput.value===suggestedTitle)titleInput.value=nextTitle;
 suggestedTitle=nextTitle;
 submit.disabled=busy||count<2||count>40;
}
function setBusy(next){
 busy=next;
 progress.hidden=!busy;
 submit.disabled=busy||chosen.size<2||chosen.size>40;
}
async function refresh(){
 const jobs=await request('/jobs');
 history.replaceChildren(new Option(jobs.length?'Buka playlist':'Belum ada ekspor',''),
  ...jobs.map(job=>new Option(job.title,job.id)));
 history.value=selected;
 return jobs;
}
function showResult(job){
 $('playlist-result').hidden=false;
 $('playlist-result-title').textContent=job.title;
 const minutes=Math.floor(job.duration/60);
 const seconds=Math.round(job.duration%60);
 $('playlist-details').textContent=`${job.trackIds.length} lagu · ${minutes} menit ${seconds} detik · 1080p`;
 const video=job.files.find(file=>file.name==='playlist.mp4');
 const banner=job.files.find(file=>file.name==='thumbnail.jpg');
 if(banner)$('playlist-video').poster=banner.url;
 else $('playlist-video').removeAttribute('poster');
 $('playlist-video').src=video.url;
 const labels={'playlist.mp4':'Unduh Video MP4','thumbnail.jpg':'Unduh Thumbnail Banner','chapters.txt':'Unduh Timestamp YouTube','playlist.json':'Unduh Detail Playlist'};
 $('playlist-downloads').replaceChildren(...job.files.map(file=>action(labels[file.name],file.url,true)));
}
async function open(id){
 clearTimeout(timer);selected=id;
 const current=++generation;
 $('playlist-result').hidden=true;
 $('playlist-video').removeAttribute('src');$('playlist-video').load();
 $('playlist-retry').hidden=true;
 if(!id){try{sessionStorage.removeItem('sidaps-playlist-selected');}catch{}setBusy(false);setStatus('');return;}
 try{sessionStorage.setItem('sidaps-playlist-selected',id);}catch{}
 setBusy(true);
 let failures=0;
 const poll=async()=>{
  try{
   const job=await request('/jobs/'+encodeURIComponent(id));
   if(current!==generation)return;
   failures=0;
   if(job.status==='ready'){setBusy(false);setStatus('Video playlist siap.');showResult(job);return;}
   if(job.status==='failed'){setBusy(false);setStatus(job.error);$('playlist-retry').hidden=false;return;}
   progress.value=job.progress.percent||0;
   setStatus([job.progress.stage,job.progress.track,`${progress.value}%`].filter(Boolean).join(' · '));
   timer=setTimeout(poll,2000);
  }catch(error){
   if(current!==generation)return;
   if(++failures<3){timer=setTimeout(poll,2200);return;}
   setBusy(false);setStatus(error.message);
  }
 };
 await poll();
}
$('playlist-reset').addEventListener('click',()=>{
 chosen=new Set(tracks.map(track=>track.id));draw();
});
$('playlist-clear').addEventListener('click',()=>{
 chosen.clear();draw();list.querySelector('input')?.focus();
});
history.addEventListener('change',()=>void open(history.value));
form.addEventListener('submit',async event=>{
 event.preventDefault();
 const picked=selectedTracks();
 if(busy||picked.length<2||picked.length>40)return;
 setBusy(true);setStatus('Menyiapkan playlist…');
 try{
  const response=await request('/jobs',{method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({title:titleInput.value.trim()||suggestedTitle,tracks:picked.map(track=>track.id)})});
  selected=response.id;await refresh();await open(response.id);
 }catch(error){setBusy(false);setStatus(error.message);}
});
$('playlist-retry').addEventListener('click',async()=>{
 $('playlist-retry').disabled=true;
 try{await request('/jobs/'+encodeURIComponent(selected)+'/retry',{method:'POST'});await open(selected);}
 catch(error){setStatus(error.message);}
 finally{$('playlist-retry').disabled=false;}
});
async function connect(){
 const locationNotice=$('playlist-connection');
 if(!local){
  locationNotice.replaceChildren(node('p','Robot Playlist memakai library Audio Sidaps yang tersimpan di PC.'),
   action('Buka Robot Playlist di PC','http://127.0.0.1:3231/ai-office/playlist/'));
  return;
 }
 try{
  const library=await request('/library');
  tracks=library.tracks;
  locationNotice.textContent=tracks.length?'Centang lagu yang ingin dipakai. Urutan ini menjadi daftar judul di banner dan urutan audionya.'
   :'Library kosong. Letakkan lagu di subfolder Music Video atau Audio di Music/Audio Sidaps.';
  $('playlist-local').hidden=false;$('playlist-editor').hidden=false;draw();
  try{selected=sessionStorage.getItem('sidaps-playlist-selected')||'';}catch{}
  const jobs=await refresh();
  const recent=jobs.find(job=>job.id===selected&&['queued','running'].includes(job.status));
  if(recent)await open(recent.id);
  else{selected='';history.value='';try{sessionStorage.removeItem('sidaps-playlist-selected');}catch{}}
 }catch(error){locationNotice.textContent=error.message;}
}
void connect();
