const base='/api/playlist';
const $=id=>document.getElementById(id);
const form=$('playlist-form'),list=$('playlist-list'),history=$('playlist-history'),progress=$('playlist-progress');
const local=['localhost','127.0.0.1','[::1]'].includes(location.hostname);
let tracks=[],chosen=new Set(),selected='',timer,generation=0,busy=false;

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
function draw(focusId=''){
 list.replaceChildren();
 tracks.forEach((track,index)=>{
  const row=node('li','','track-row');
  const label=node('label','','track-choice');
  const check=node('input');
  check.type='checkbox';check.checked=chosen.has(track.id);
  check.addEventListener('change',()=>{if(check.checked)chosen.add(track.id);else chosen.delete(track.id);counts();});
  const description=node('span',track.title);
  description.append(node('small',track.kind==='video'?'Video musik':'Audio · visual SIDAPS'));
  label.append(check,description);
  const order=node('div','','track-controls');
  for(const [amount,glyph,name] of [[-1,'↑','Naikkan'],[1,'↓','Turunkan']]){
   const button=node('button',glyph,'quiet');
   button.type='button';button.setAttribute('aria-label',name+' '+track.title);
   const target=index+amount;
   button.disabled=target<0||target>=tracks.length;
   button.addEventListener('click',()=>{
    [tracks[index],tracks[target]]=[tracks[target],tracks[index]];
    draw(track.id);
   });
   order.append(button);
  }
  row.dataset.track=track.id;
  row.append(node('span',String(index+1),'track-order'),label,order);list.append(row);
 });
 counts();
 if(focusId)list.querySelector(`[data-track="${focusId}"] button:not(:disabled)`)?.focus();
}
function counts(){
 $('playlist-count').textContent=`${chosen.size} lagu dipilih`;
 form.querySelector('button').disabled=busy||chosen.size<2;
 $('playlist-reset').disabled=!tracks.length;
}
function setBusy(next){
 busy=next;
 progress.hidden=!busy;
 form.querySelector('button').disabled=busy||chosen.size<2;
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
 $('playlist-video').src=video.url;
 const labels={'playlist.mp4':'Unduh Video MP4','chapters.txt':'Unduh Timestamp YouTube','playlist.json':'Unduh Detail Playlist'};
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
history.addEventListener('change',()=>void open(history.value));
form.addEventListener('submit',async event=>{
 event.preventDefault();setBusy(true);setStatus('Menyiapkan playlist…');
 try{
  const response=await request('/jobs',{method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({title:$('playlist-title').value,tracks:tracks.filter(track=>chosen.has(track.id)).map(track=>track.id)})});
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
  tracks=library.tracks;chosen=new Set(tracks.map(track=>track.id));
  locationNotice.textContent=tracks.length?'Library Audio Sidaps ditemukan. Pilih lagu dan atur urutannya.'
   :'Library kosong. Letakkan lagu di subfolder Music Video atau Audio di Music/Audio Sidaps.';
  $('playlist-title').value='SIDAPS MUSIC · Playlist '+tracks.length+' Lagu';
  $('playlist-local').hidden=false;$('playlist-editor').hidden=false;draw();
  try{selected=sessionStorage.getItem('sidaps-playlist-selected')||'';}catch{}
  const jobs=await refresh();
  const recent=history.value||jobs.find(job=>job.status==='ready')?.id;
  if(recent){history.value=recent;await open(recent);}
 }catch(error){locationNotice.textContent=error.message;}
}
void connect();
