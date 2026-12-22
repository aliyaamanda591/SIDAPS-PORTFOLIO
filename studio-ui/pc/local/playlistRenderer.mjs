import { execFile, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readdir, mkdir, mkdtemp, rename, rm, writeFile, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);
const mediaType = { video: new Set(['.mp4','.mov','.mkv','.webm']), audio: new Set(['.mp3','.wav','.flac','.m4a','.ogg','.aac']) };
const sorter = new Intl.Collator('id', { numeric:true, sensitivity:'base' });
const ffmpeg = () => process.env.FFMPEG_BIN || 'ffmpeg';
const ffprobe = () => process.env.FFPROBE_BIN || 'ffprobe';
const timeout = 90 * 60_000;

export const defaultPlaylistLibrary = () => resolve(process.env.SIDAPS_PLAYLIST_LIBRARY || join(homedir(),'Music','Audio Sidaps'));

async function entries(directory) {
  try { return await readdir(directory,{withFileTypes:true}); }
  catch (error) { if(error.code==='ENOENT')return []; throw error; }
}

export async function listPlaylistTracks(directory = defaultPlaylistLibrary(), {preferAudio=false} = {}) {
  const groups=(await entries(directory)).filter(entry=>entry.isDirectory()).sort((left,right)=>sorter.compare(left.name,right.name));
  const library=[];
  for(const group of groups){
    const folder=join(directory,group.name);
    const children=await entries(folder);
    const type=!preferAudio&&children.some(entry=>entry.name==='Music Video'&&entry.isDirectory())?'video':'audio';
    const candidates=[];
    for (const [kind,subfolder] of [[type,type==='video'?'Music Video':'Audio'],['audio','Audio'],['video','Music Video']]) {
      if(candidates.length||!children.some(entry=>entry.name===subfolder&&entry.isDirectory()))continue;
      const sources=(await entries(join(folder,subfolder))).filter(file=>file.isFile()&&mediaType[kind].has(extname(file.name).toLowerCase()));
      sources.sort((a,b)=>sorter.compare(a.name,b.name));
      for(const file of sources)candidates.push({kind,name:file.name,path:join(folder,subfolder,file.name)});
    }
    const [chosen]=candidates;
    if(!chosen)continue;
    const id=createHash('sha256').update(group.name).digest('hex').slice(0,24);
    library.push({id,title:group.name.replace(/^J (?=Jatuh Cinta Lagi$)/i,''),...chosen});
  }
  return library;
}

export function chapterTime(seconds) {
  const n=Math.floor(Math.max(0,seconds));
  const hours=Math.floor(n/3600);
  const minutes=Math.floor(n/60)%60;
  const pad=value=>String(value).padStart(2,'0');
  return hours?`${pad(hours)}:${pad(minutes)}:${pad(n%60)}`:`${pad(minutes)}:${pad(n%60)}`;
}

export async function inspectPlaylistFile(path,{chapters=false}={}) {
  const args=['-v','error','-protocol_whitelist','file,pipe','-show_format','-show_streams'];
  if(chapters)args.push('-show_chapters');
  const result=await run(ffprobe(),[...args,'-of','json',path],{windowsHide:true,timeout:35_000,maxBuffer:4*1024*1024});
  const parsed=JSON.parse(result.stdout);
  return {duration:Number(parsed.format?.duration),video:parsed.streams?.find(stream=>stream.codec_type==='video'&&!stream.disposition?.attached_pic),
    audio:parsed.streams?.find(stream=>stream.codec_type==='audio'),chapters:parsed.chapters??[]};
}

export function execute(args,{cwd,onSeconds=()=>{}}={}){
  return new Promise((resolve,reject)=>{
    const child=spawn(ffmpeg(),['-nostdin','-hide_banner','-v','error','-progress','pipe:1','-nostats',...args],
      {cwd,windowsHide:true,stdio:['ignore','pipe','pipe']});
    let buffer='',stderr='';
    const timer=setTimeout(()=>child.kill(),timeout);
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data',part=>{
      buffer+=part;
      const lines=buffer.split(/\r?\n/);
      buffer=lines.pop()??'';
      for(const line of lines){
        if(line.startsWith('out_time_ms=')){
          const value=Number(line.slice(12));
          if(Number.isFinite(value))onSeconds(value/1_000_000);
        }
      }
    });
    child.stderr.on('data',part=>{stderr=(stderr+part).slice(-3000);});
    child.once('error',error=>{clearTimeout(timer);reject(error);});
    child.once('close',code=>{
      clearTimeout(timer);
      if(code===0)resolve();else reject(Error(`FFmpeg berhenti (${code}) ${stderr.trim()}`));
    });
  });
}

const cleanLine=value=>String(value).replace(/[\r\n\x00-\x1f]+/g,' ').trim();
const escapeMetadata=value=>cleanLine(value).replace(/[\\=;#]/g,'\\$&');

export async function renderPlaylist({tracks,title,outputDirectory,backdrop,onProgress=()=>{}}){
  if(!Array.isArray(tracks)||tracks.length<2||tracks.length>40)throw Error('Pilih 2 sampai 40 lagu.');
  title=cleanLine(title);
  if(!title||title.length>100)throw Error('Judul playlist maksimal 100 karakter.');
  outputDirectory=resolve(outputDirectory);
  await mkdir(outputDirectory,{recursive:true});
  const scratch=await mkdtemp(join(outputDirectory,'.render-'));
  const expected=[];
  try{
    for(const track of tracks){
      const file=await inspectPlaylistFile(track.path);
      if(!file.audio||!Number.isFinite(file.duration)||file.duration<1||file.duration>3600||(!file.video&&track.kind==='video')) {
        throw Error(`Media tidak dapat dipakai: ${track.title}.`);
      }
      expected.push(file);
    }
    const total=expected.reduce((sum,file)=>sum+file.duration,0);
    const encoded=expected.map(()=>0);
    const segments=[];
    let cursor=0;
    function report(stage,index) {
      const complete=encoded.reduce((sum,seconds)=>sum+seconds,0);
      onProgress({stage,index:index+1,count:tracks.length, percent:Math.min(96,Math.floor(96*complete/total)),
        track:tracks[index]?.title});
    }
    async function worker(){
      while(cursor<tracks.length){
        const index=cursor++, track=tracks[index], info=expected[index];
        const segment=`track-${String(index+1).padStart(2,'0')}.mp4`;
        const filter='fps=30,scale=1920:1080:force_original_aspect_ratio=decrease:flags=fast_bilinear,pad=1920:1080:(ow-iw)/2:(oh-ih)/2,setsar=1,format=yuv420p,tpad=stop_mode=clone:stop_duration=2';
        const inputs=info.video?['-threads','3','-i',track.path]:['-loop','1','-framerate','30','-i',backdrop,'-i',track.path];
        report('Menyesuaikan video',index);
        await execute([...inputs,'-t',info.duration.toFixed(3),'-map','0:v:0','-map',info.video?'0:a:0':'1:a:0',
          '-filter_threads','2','-vf',filter,'-af','aresample=48000,apad=pad_len=96000',
          '-c:v','libx264','-preset','superfast','-crf','21','-threads','5','-g','60','-r','30',
          '-pix_fmt','yuv420p','-c:a','aac','-ar','48000','-ac','2','-b:a','192k','-map_metadata','-1',
          '-map_chapters','-1','-video_track_timescale','90000',segment],
          {cwd:scratch,onSeconds:seconds=>{encoded[index]=Math.min(info.duration,seconds);report('Menyesuaikan video',index);}});
        const result=await inspectPlaylistFile(join(scratch,segment));
        if(!result.video||!result.audio||!Number.isFinite(result.duration)||Math.abs(info.duration-result.duration)>.35){
          throw Error(`Durasi segmen ${track.title} berbeda dari sumber.`);
        }
        encoded[index]=info.duration;segments[index]={segment,duration:result.duration,title:cleanLine(track.title)};
      }
    }
    // Two workers keep the CPU busy without unbounded encodes.
    const outcomes=await Promise.allSettled([worker(),worker()]);
    const failure=outcomes.find(item=>item.status==='rejected');
    if(failure)throw failure.reason;
    let time=0;
    const chapters=segments.map(segment=>{
      const start=time;
      time+=Math.round(segment.duration*1000);
      return {title:segment.title,start,end:time};
    });
    const metadata=[';FFMETADATA1','title='+escapeMetadata(title),
      ...chapters.flatMap(chapter=>['[CHAPTER]','TIMEBASE=1/1000','START='+chapter.start,'END='+chapter.end,'title='+escapeMetadata(chapter.title)])];
    await writeFile(join(scratch,'chapters.ffmeta'),metadata.join('\n')+'\n');
    await writeFile(join(scratch,'concat.txt'),segments.map(item=>`file '${item.segment}'`).join('\n')+'\n');
    onProgress({stage:'Menggabungkan video dan chapter',percent:97,count:tracks.length});
    await execute(['-f','concat','-safe','1','-i','concat.txt','-f','ffmetadata','-i','chapters.ffmeta',
      '-map','0:v:0','-map','0:a:0','-map_metadata','1','-map_chapters','1','-c','copy','-movflags','+faststart','playlist.mp4'],{cwd:scratch});
    const file=join(scratch,'playlist.mp4');
    const result=await inspectPlaylistFile(file,{chapters:true});
    const details=await stat(file);
    if(result.video?.width!==1920||result.video?.height!==1080||result.video?.codec_name!=='h264'||
       result.audio?.codec_name!=='aac'||result.chapters.length!==tracks.length||Math.abs(result.duration-time/1000)>.6||
       details.size<10000)throw Error('Video gabungan tidak lolos pemeriksaan.');
    const text=chapters.map(chapter=>`${chapterTime(chapter.start/1000)} ${chapter.title}`).join('\n')+'\n';
    await writeFile(join(scratch,'chapters.txt'),text);
    await writeFile(join(scratch,'playlist.json'),JSON.stringify({title,duration:result.duration,bytes:details.size,chapters},null,2));
    for(const filename of ['playlist.mp4','chapters.txt','playlist.json'])await rename(join(scratch,filename),join(outputDirectory,filename));
    onProgress({stage:'Playlist selesai',count:tracks.length,percent:100});
    return {duration:result.duration,bytes:details.size,chapters};
  }finally{
    const stagingPath=resolve(scratch),parent=resolve(outputDirectory);
    if(dirname(stagingPath)===parent&&basename(stagingPath).startsWith('.render-'))await rm(stagingPath,{recursive:true,force:true}).catch(()=>{});
  }
}
