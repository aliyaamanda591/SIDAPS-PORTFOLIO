import express from 'express';
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { listPlaylistTracks, renderPlaylist } from './playlistRenderer.mjs';
import { renderBannerPlaylist } from './playlistBanner.mjs';

const route='/api/playlist';
const hosts=new Set(['127.0.0.1','localhost','[::1]']);
const addresses=new Set(['127.0.0.1','::ffff:127.0.0.1','::1']);
const projectId=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const documents=new Set(['playlist.mp4','chapters.txt','playlist.json']);
const bannerDocuments=new Set([...documents,'thumbnail.jpg']);
type Row={id:string;title:string;status:string;data:string;error:string|null;owner:number|null};
type Data={mode?:'banner';trackIds:string[];progress:{stage:string;percent:number;track?:string};duration?:number;bytes?:number};
const alive=(pid:number|null)=>{
  if(!pid)return false;
  try{process.kill(pid,0);return true;}catch(error){return(error as NodeJS.ErrnoException).code==='EPERM';}
};

export function createPlaylistStudio(backdrop:string,root=resolve('runtime_data/playlists')){
  mkdirSync(root,{recursive:true});
  const db=new DatabaseSync(join(root,'projects.sqlite'));
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS playlists (
      id TEXT PRIMARY KEY,title TEXT NOT NULL,status TEXT NOT NULL,data TEXT NOT NULL,error TEXT,owner INTEGER
    );`);
  const save=db.prepare('UPDATE playlists SET status=?, data=?, error=?, owner=? WHERE id=?');
  const find=db.prepare('SELECT * FROM playlists WHERE id=?');
  for(const running of db.prepare("SELECT * FROM playlists WHERE status='running'").all() as unknown as Row[]){
    if(!alive(running.owner))save.run('failed',running.data,'Studio berhenti saat merender. Pilih proyek dan coba lagi.',null,running.id);
  }
  const app=express.Router();
  let busy=false;
  app.use((req,res,next)=>{
    if(!hosts.has(req.hostname)||!addresses.has(req.socket.remoteAddress??'')||req.headers['x-forwarded-for']||req.headers['cf-connecting-ip']){
      return void res.sendStatus(404);
    }
    if(!['GET','HEAD'].includes(req.method)&&(req.headers['sec-fetch-site']==='cross-site'||
        (req.headers.origin&&req.headers.origin!==`http://${req.headers.host}`))){
      return void res.sendStatus(403);
    }
    res.setHeader('Cache-Control','private, no-store');
    next();
  });
  const open=(id:string)=>projectId.test(id)?find.get(id) as Row|undefined:undefined;
  function present(row:Row){
    const data=JSON.parse(row.data) as Data;
    return {id:row.id,title:row.title,status:row.status,error:row.error,trackIds:data.trackIds,progress:data.progress,
      duration:data.duration,bytes:data.bytes,files:row.status==='ready'
        ? [...(data.mode==='banner'?bannerDocuments:documents)].map(name=>({name,url:`${route}/jobs/${row.id}/files/${name}`})) : []};
  }

  async function drain(){
    if(busy)return;
    const entry=db.prepare("SELECT * FROM playlists WHERE status='queued' ORDER BY rowid LIMIT 1").get() as Row|undefined;
    if(!entry)return;
    const lock=db.prepare("UPDATE playlists SET status='running',owner=? WHERE id=? AND status='queued'").run(process.pid,entry.id);
    if(!lock.changes){setImmediate(()=>void drain());return;}
    busy=true;
    const data=JSON.parse(entry.data) as Data;
    let updated=0;
    try{
      const available=await listPlaylistTracks(undefined,{preferAudio:data.mode==='banner'});
      const tracks=data.trackIds.map(id=>available.find(track=>track.id===id));
      if(tracks.some(track=>!track))throw Error('Ada lagu yang dipindah dari folder library.');
      const render=data.mode==='banner'?renderBannerPlaylist:renderPlaylist;
      const result=await render({tracks,title:entry.title,backdrop,outputDirectory:join(root,entry.id),onProgress:(progress)=>{
        data.progress=progress;
        if(Date.now()-updated>=1400||progress.percent>=97){
          updated=Date.now();save.run('running',JSON.stringify(data),null,process.pid,entry.id);
        }
      }});
      data.duration=result.duration;data.bytes=result.bytes;
      save.run('ready',JSON.stringify(data),null,null,entry.id);
    }catch(error){
      const message=error instanceof Error?error.message:'Proses ekspor bermasalah.';
      console.warn('SIDAPS playlist failed',entry.id,message.slice(0,240));
      save.run('failed',JSON.stringify(data),message.startsWith('FFmpeg')?'FFmpeg gagal mengolah salah satu video.':message,null,entry.id);
    }finally{
      busy=false;setImmediate(()=>void drain());
    }
  }
  app.get('/library',async(_req,res,next)=>{
    try {const tracks=await listPlaylistTracks(undefined,{preferAudio:true});res.json({tracks:tracks.map(({id,title,kind})=>({id,title,kind}))});}
    catch(error){next(error);}
  });
  app.get('/jobs',(_req,res)=>{
    const rows=db.prepare('SELECT * FROM playlists ORDER BY rowid DESC LIMIT 30').all() as unknown as Row[];
    res.json(rows.map(present));
  });
  app.post('/jobs',express.json({limit:'12kb'}),async(req,res,next)=>{
    try{
      const title=typeof req.body?.title==='string'?req.body.title.trim():'';
      const ids=req.body?.tracks;
      if(!title||title.length>100||!Array.isArray(ids)||ids.length<2||ids.length>40||
         ids.some(id=>typeof id!=='string'||!/^[a-f0-9]{24}$/.test(id))||new Set(ids).size!==ids.length){
        return void res.status(400).json({error:'Isi judul dan pilih 2 sampai 40 lagu berbeda.'});
      }
      const tracks=await listPlaylistTracks();
      if(ids.some(id=>!tracks.some(track=>track.id===id)))return void res.status(400).json({error:'Ada lagu yang tidak ditemukan di library.'});
      if((db.prepare("SELECT count(*) AS count FROM playlists WHERE status IN ('queued','running')").get() as {count:number}).count>=3){
        return void res.status(409).json({error:'Antrean playlist sedang penuh.'});
      }
      const id=randomUUID();
      const data:Data={mode:'banner',trackIds:ids,progress:{stage:'Dalam antrean',percent:0}};
      db.prepare("INSERT INTO playlists (id,title,status,data) VALUES (?,?,'queued',?)").run(id,title,JSON.stringify(data));
      res.status(202).json({id});void drain();
    }catch(error){next(error);}
  });
  app.get('/jobs/:id',(req,res)=>{
    const job=open(req.params.id);
    if(!job)return void res.sendStatus(404);
    res.json(present(job));
  });
  app.post('/jobs/:id/retry',(req,res)=>{
    const job=open(req.params.id);
    if(!job)return void res.sendStatus(404);
    if(job.status!=='failed')return void res.status(409).json({error:'Hanya proyek yang gagal bisa dicoba lagi.'});
    const data=JSON.parse(job.data) as Data;
    data.progress={stage:'Dalam antrean',percent:0};
    const change=db.prepare("UPDATE playlists SET status='queued', data=?, error=NULL, owner=NULL WHERE id=? AND status='failed'").run(JSON.stringify(data),job.id);
    if(!change.changes)return void res.status(409).json({error:'Proyek sudah masuk antrean.'});
    res.status(202).json({id:job.id});void drain();
  });
  app.get('/jobs/:id/files/:name',(req,res)=>{
    const job=open(req.params.id);
    if(job?.status!=='ready')return void res.sendStatus(404);
    const data=JSON.parse(job.data) as Data;
    if(!(data.mode==='banner'?bannerDocuments:documents).has(req.params.name))return void res.sendStatus(404);
    res.sendFile(join(root,job.id,req.params.name));
  });
  app.use((error:unknown,_req:express.Request,res:express.Response,_next:express.NextFunction)=>{
    console.warn('SIDAPS playlist request failed',error instanceof Error?error.message:'unknown');
    res.status(500).json({error:'Robot Playlist di PC belum bisa memproses permintaan.'});
  });
  setImmediate(()=>void drain());
  return app;
}
