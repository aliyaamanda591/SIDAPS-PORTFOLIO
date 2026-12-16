import express from 'express';
import multer from 'multer';
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { basename, extname, join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { transcribeLocal, whisperAvailability } from './whisper';
import { inspectMedia, parseSrt, planShorts, renderLyricsVideo, toSrt, type Cue } from './officeLyricVideo';

const api='/api/office-production';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const localHosts=new Set(['127.0.0.1','localhost','[::1]']);
const localAddresses=new Set(['127.0.0.1','::ffff:127.0.0.1','::1']);
const fileNames=['music-video.mp4','short-1.mp4','short-2.mp4','short-3.mp4','music-video.srt',
  'short-1.srt','short-2.srt','short-3.srt','lirik.txt','youtube.txt','manifest.json'];

type Data = { duration:number; cues:Cue[]; captions:'whisper'|'srt'|null; model?:string; uncertain?:number;
  output?:string; shortWindows?:{start:number;end:number}[] };
type Row = { id:string; title:string; filename:string; status:string; stage:string; data:string; error:string|null; owner:number|null };
const errorMessage=(error:unknown)=>error instanceof Error?error.message:'Operasi gagal.';
const initial=(duration:number):Data=>({duration,cues:[],captions:null});
const alive=(pid:number|null)=>{
  if(!pid)return false;
  try { process.kill(pid,0); return true; }
  catch(error) { return (error as NodeJS.ErrnoException).code==='EPERM'; }
};
function metadata(title:string) {
  return [
    `${title} | SIDAPS MUSIC · Lyric Video`,
    '',
    'Deskripsi video',
    `Dengarkan ${title} bersama lirik di layar. Persembahan SIDAPS MUSIC.`,
    '#SIDAPSMUSIC #LyricVideo #MusikIndonesia',
    '',
    ...[1,2,3].flatMap(index=>[
      `Judul Shorts ${index}: ${title} | Cuplikan ${index} #Shorts`,
      `Deskripsi Shorts ${index}: Cuplikan berlirik dari ${title}. #SIDAPSMUSIC #Shorts`,'',
    ]),
    'Periksa lirik, kredit musik, hak penggunaan, dan pengaturan visibilitas sebelum unggah di YouTube Studio.',
  ].join('\n');
}

export function createOfficeProduction(backdrop: string, root = resolve('runtime_data/office-production')) {
  mkdirSync(root,{recursive:true});
  const intake=join(root,'intake');
  mkdirSync(intake,{recursive:true});
  const db=new DatabaseSync(join(root,'projects.sqlite'));
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS jobs (
      id TEXT PRIMARY KEY,title TEXT NOT NULL,filename TEXT NOT NULL,status TEXT NOT NULL,stage TEXT NOT NULL,data TEXT NOT NULL,error TEXT,owner INTEGER
    );`);
  const select=db.prepare('SELECT * FROM jobs WHERE id=?');
  const write=db.prepare('UPDATE jobs SET status=?, stage=?, data=?, error=?, owner=? WHERE id=?');
  const activeRows=db.prepare("SELECT * FROM jobs WHERE status='running'").all() as unknown as Row[];
  for(const item of activeRows) {
    if(!alive(item.owner))write.run('failed','Terhenti',item.data,'Studio ditutup saat produksi. Mulai ulang proyek ini dari halaman Office.',null,item.id);
  }

  const app=express.Router();
  const upload=multer({dest:intake,limits:{fileSize:100*1024*1024,files:1,fields:2,fieldSize:256*1024}});
  let running=false;

  app.use((req,res,next)=>{
    if(!localHosts.has(req.hostname)||!localAddresses.has(req.socket.remoteAddress??'')||
        req.headers['cf-connecting-ip']||req.headers['x-forwarded-for']) {
      return void res.sendStatus(404);
    }
    if(req.method!=='GET'&&req.method!=='HEAD'&&(
      req.headers['sec-fetch-site']==='cross-site'||(req.headers.origin&&req.headers.origin!==`http://${req.headers.host}`))) {
      return void res.sendStatus(403);
    }
    res.setHeader('Cache-Control','private, no-store');
    next();
  });

  const get=(id:string)=>uuid.test(id)?select.get(id) as Row|undefined:undefined;
  function view(row:Row) {
    const data=JSON.parse(row.data) as Data;
    return { id:row.id,title:row.title,filename:row.filename,status:row.status,stage:row.stage,error:row.error,
      duration:data.duration,srt:data.cues.length?toSrt(data.cues):'',captions:data.captions,model:data.model,
      uncertain:data.uncertain,shortWindows:data.shortWindows,
      files:data.output?fileNames.map(name=>({name,url:`${api}/jobs/${row.id}/files/${name}`})) : [] };
  }

  async function drain() {
    if(running)return;
    const job=db.prepare("SELECT * FROM jobs WHERE status='queued' ORDER BY rowid LIMIT 1").get() as Row|undefined;
    if(!job)return;
    const claim=db.prepare("UPDATE jobs SET status='running',stage=?,owner=? WHERE id=? AND status='queued'")
      .run('Menyiapkan audio',process.pid,job.id);
    if(!claim.changes){void drain();return;}
    running=true;
    const data=JSON.parse(job.data) as Data;
    const folder=join(root,job.id);
    const source=join(folder,'input.audio');
    const save=(status:string,stage:string,error:string|null=null)=>
      write.run(status,stage,JSON.stringify(data),error,status==='running'?process.pid:null,job.id);
    let temporary:string|undefined;
    try {
      if(!data.cues.length){
        save('running','Mentranskripsi lirik dengan Whisper lokal');
        temporary=join(folder,'transcript-'+randomUUID());
        await mkdir(temporary);
        try {
          const transcript=await transcribeLocal(source,temporary,data.duration);
          data.cues=transcript.lines;
          data.model=transcript.model;
          data.uncertain=transcript.lines.filter(line=>line.uncertain).length;
          data.captions='whisper';
        }catch(error){
          save('needs_lyrics','Menunggu SRT',errorMessage(error));
          return;
        }
      }
      const clips=planShorts(data.duration,data.cues);
      if(!data.cues.length||clips.some(clip=>!clip.cues.length)){
        save('needs_lyrics','Tinjau draf lirik','Belum ada lirik bertiming pada setiap bagian yang dipakai untuk Shorts. Periksa draf dan lengkapi SRT.');
        return;
      }
      const outputId=randomUUID();
      const output=join(folder,outputId);
      await mkdir(output);
      save('running','Merender video musik berlirik');
      const primary=await renderLyricsVideo({source,backdrop,folder:output,name:'music-video',title:job.title,
        start:0,end:data.duration,cues:data.cues,vertical:false});
      const shorts=[];
      for(const [index,clip] of clips.entries()){
        save('running',`Merender Shorts ${index+1} dari 3`);
        const result=await renderLyricsVideo({source,backdrop,folder:output,name:`short-${index+1}`,title:job.title,
          ...clip,vertical:true});
        shorts.push({ ...result,start:clip.start,end:clip.end,captionCount:clip.cues.length });
      }
      await writeFile(join(output,'lirik.txt'),data.cues.map(cue=>cue.text).join('\n')+'\n');
      await writeFile(join(output,'youtube.txt'),metadata(job.title));
      await writeFile(join(output,'manifest.json'),JSON.stringify({title:job.title,source:job.filename,captions:data.captions,
        model:data.model,uncertain:data.uncertain,musicVideo:primary,shorts,upload:'manual'},null,2));
      data.output=outputId;
      data.shortWindows=clips.map(({start,end})=>({start,end}));
      save('ready','Paket siap ditinjau');
    }catch(error){
      const message=errorMessage(error);
      console.warn('Office production failed',job.id,message.slice(0,220));
      save('failed','Produksi terhenti',message.startsWith('Command failed')?'FFmpeg gagal merender aset atau subtitle.':message);
    }finally{
      if(temporary)await rm(temporary,{recursive:true,force:true}).catch(()=>{});
      running=false;
      setImmediate(()=>void drain());
    }
  }

  app.get('/status',async(_req,res)=>{
    res.json({ available:true, source:'uploaded-audio', whisper: Boolean(await whisperAvailability()), upload:'manual' });
  });
  app.get('/jobs',(_req,res)=>{
    const rows=db.prepare('SELECT * FROM jobs ORDER BY rowid DESC LIMIT 30').all() as unknown as Row[];
    res.json(rows.map(row=>({id:row.id,title:row.title,status:row.status})));
  });
  app.post('/jobs',upload.single('audio'),async(req,res,next)=>{
    const file=req.file;
    if(!file)return void res.status(400).json({error:'Pilih file audio.'});
    let source:string|undefined;
    try{
      const filename=basename(file.originalname).slice(0,180);
      const title=String(req.body?.title??'').trim()||filename.replace(/\.[^.]+$/,'');
      if(title.length>100||!title||!['.mp3','.wav','.m4a','.flac','.ogg','.aac'].includes(extname(filename).toLowerCase())){
        return void res.status(400).json({ error:'Gunakan file MP3, WAV, M4A, FLAC, OGG, atau AAC serta judul maksimal 100 karakter.' });
      }
      let media;
      try{media=await inspectMedia(file.path);}catch{return void res.status(400).json({error:'File audio gagal dibaca.'});}
      if(!media.audio||!media.formats.some(format=>['mp3','wav','mov','flac','ogg','aac'].includes(format))||!Number.isFinite(media.duration)||media.duration<18||media.duration>900){
        return void res.status(400).json({error:'Pakai audio berisi lagu berdurasi 18 detik sampai 15 menit.'});
      }
      const data=initial(media.duration);
      if(typeof req.body?.srt==='string'&&req.body.srt.trim()){
        try { data.cues=parseSrt(req.body.srt,data.duration);data.captions='srt'; }
        catch(error){return void res.status(400).json({error:errorMessage(error)});}
      }
      const id=randomUUID();
      const folder=join(root,id);
      await mkdir(folder);
      source=join(folder,'input.audio');
      await rename(file.path,source);
      db.prepare('INSERT INTO jobs (id,title,filename,status,stage,data) VALUES (?,?,?,?,?,?)')
        .run(id,title,filename,'queued','Dalam antrean',JSON.stringify(data));
      source=undefined;
      res.status(202).json({id});
      void drain();
    }catch(error){next(error);}
    finally{
      await rm(file.path,{force:true}).catch(()=>{});
      if(source)await rm(source,{force:true}).catch(()=>{});
    }
  });
  app.get('/jobs/:id',(req,res)=>{
    const row=get(req.params.id);
    if(!row)return void res.sendStatus(404);
    res.json(view(row));
  });
  app.post('/jobs/:id/retry',express.json({limit:'256kb'}),(req,res)=>{
    const row=get(req.params.id);
    if(!row)return void res.sendStatus(404);
    if(['queued','running'].includes(row.status))return void res.status(409).json({error:'Render masih berjalan.'});
    const data=JSON.parse(row.data) as Data;
    if(typeof req.body?.srt==='string'&&req.body.srt.trim()){
      try {data.cues=parseSrt(req.body.srt,data.duration);data.captions='srt';data.model=undefined;data.uncertain=undefined;}
      catch(error){return void res.status(400).json({error:errorMessage(error)});}
    }else if(row.status==='needs_lyrics'){
      data.cues=[];data.captions=null;data.model=undefined;data.uncertain=undefined;
    }
    const change=db.prepare("UPDATE jobs SET status='queued',stage=?,data=?,error=NULL,owner=NULL WHERE id=? AND status NOT IN ('queued','running')")
      .run('Dalam antrean',JSON.stringify(data),row.id);
    if(!change.changes)return void res.status(409).json({error:'Render lain sudah dimulai.'});
    res.status(202).json({id:row.id}); void drain();
  });
  app.get('/jobs/:id/files/:name',(req,res)=>{
    const row=get(req.params.id);
    if(!row||!fileNames.includes(req.params.name))return void res.sendStatus(404);
    const data=JSON.parse(row.data) as Data;
    if(!data.output||!uuid.test(data.output))return void res.sendStatus(404);
    res.sendFile(join(root,row.id,data.output,req.params.name));
  });
  app.use((error:unknown,_req:express.Request,res:express.Response,_next:express.NextFunction)=>{
    if(error instanceof multer.MulterError)return void res.status(400).json({error:'File atau lirik melampaui batas unggahan (audio 100 MB).'});
    console.warn('Office production error',errorMessage(error).slice(0,220));
    res.status(500).json({error:'Studio PC gagal memproses permintaan.'});
  });
  setImmediate(()=>void drain());
  return app;
}
