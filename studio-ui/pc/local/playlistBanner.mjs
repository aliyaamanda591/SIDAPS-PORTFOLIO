import { mkdir,mkdtemp,rename,rm,stat,writeFile } from 'node:fs/promises';
import { basename,dirname,join,resolve } from 'node:path';
import { chapterTime,execute,inspectPlaylistFile } from './playlistRenderer.mjs';

const singleLine=value=>String(value).replace(/[\x00-\x1f]/g,' ').trim();
const assText=value=>singleLine(value).replaceAll('{','｛').replaceAll('}','｝').replaceAll('\\','＼');
const metadataText=value=>singleLine(value).replace(/[\\=;#]/g,'\\$&');

export function bannerLayout(titles, listTop=307){
  const columns=titles.length>13?2:1;
  const rows=Math.ceil(titles.length/columns);
  const rowHeight=Math.min(70,Math.floor((978-listTop)/rows));
  return titles.map((title,index)=>{
    const maxWidth=columns===1?850:417;
    const estimated=Math.floor(maxWidth/Math.max(7,[...title].length*.58));
    const font=Math.min(columns===1?41:30,Math.floor(rowHeight*.63),estimated);
    return {title,index,x:96+Math.floor(index/rows)*490,y:listTop+(index%rows)*rowHeight,
      width:maxWidth+51,height:rowHeight,font:Math.max(10,font)};
  });
}

function titleLines(value){
  const name=value.replace(/^SIDAPS MUSIC\s*[·|–-]\s*/i,'').trim()||value;
  if(name.length<=25||!name.includes(' '))return [name];
  const points=[...name.matchAll(/\s+/g)];
  const middle=points.reduce((nearest,point)=>Math.abs(point.index-name.length/2)<Math.abs(nearest.index-name.length/2)?point:nearest);
  return [name.slice(0,middle.index),name.slice(middle.index).trim()];
}

function bannerSubtitles(title,titles,active){
  const source=`[Script Info]
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Banner,Segoe UI,35,&H00F6F0E8,&H00F6F0E8,&H40140E12,&H40140E12,0,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text`;
  const event=(layer,body)=>`Dialogue: ${layer},0:00:00.00,0:00:10.00,Banner,,0,0,0,,${body}`;
  const line=(text,x,y,size,color,options='')=>event(2,
    `{\\an7\\pos(${x},${y})\\fs${size}\\1c&H${color}&${options}}${assText(text)}`);
  const rectangle=(x,y,w,h,color,alpha='00')=>event(1,
    `{\\an7\\pos(${x},${y})\\1c&H${color}&\\1a&H${alpha}&\\p1}m 0 0 l ${w} 0 ${w} ${h} 0 ${h}`);
  const headings=titleLines(title);
  const headlineSize=Math.max(16,Math.min(83,Math.floor(880/Math.max(...headings.map(part=>[...part].length*.54)))));
  const headingEnd=129+headings.length*(headlineSize+6);
  const labelY=Math.max(229,headingEnd+22);
  const lines=[
    line('SIDAPS MUSIC',96,71,25,'9AD2FC','\\b1\\fsp5'),
    ...headings.map((part,index)=>line(part,91,127+index*(headlineSize+6),headlineSize,'EEF5FF','\\fnGeorgia\\b1')),
    rectangle(96,labelY-12,58,3,'9AD2FC'),
    line(`DAFTAR LAGU   /   ${titles.length} LAGU`,96,labelY+8,22,'B1AFC0','\\b1\\fsp3'),
  ];
  for(const item of bannerLayout(titles,labelY+62)){
    const selected=item.index===active;
    const number=String(item.index+1).padStart(2,'0');
    if(selected){
      lines.push(rectangle(item.x-16,item.y-4,item.width,item.height-6,'534063','55'));
      lines.push(rectangle(item.x-16,item.y-4,3,item.height-6,'90CEF8'));
    }
    lines.push(line(number,item.x,item.y,item.font,'9AD2FC','\\b1'));
    lines.push(line(item.title,item.x+51,item.y,item.font,selected?'A3DDFF':'ECEAF2',selected?'\\b1':''));
  }
  if(active>=0)lines.push(line(`SEDANG DIPUTAR   /   ${String(active+1).padStart(2,'0')}`,96,1012,20,'9AD2FC','\\b1\\fsp3'));
  return [source,...lines].join('\n')+'\n';
}

export async function renderBannerPlaylist({tracks,title,outputDirectory,backdrop,onProgress=()=>{}}){
  if(!Array.isArray(tracks)||tracks.length<2||tracks.length>40)throw Error('Pilih 2 sampai 40 lagu.');
  title=singleLine(title);
  if(!title||title.length>100)throw Error('Judul playlist maksimal 100 karakter.');
  outputDirectory=resolve(outputDirectory);
  backdrop=resolve(backdrop);
  await mkdir(outputDirectory,{recursive:true});
  const scratch=await mkdtemp(join(outputDirectory,'.banner-'));
  const report=(stage,percent,track)=>onProgress({stage,percent,track,count:tracks.length});
  try{
    const titles=tracks.map(track=>singleLine(track.title));
    const shades=Array.from({length:12},(_,index)=>
      `drawbox=x=${744+index*30}:y=0:w=30:h=1080:color=0x0A1020@${(.72-index*.06).toFixed(2)}:t=fill`);
    const filter=['scale=1920:1080:force_original_aspect_ratio=increase:flags=lanczos','crop=1920:1080',
      'setsar=1','format=yuv420p','drawbox=x=0:y=0:w=744:h=1080:color=0x0A1020@0.72:t=fill',...shades,'ass=banner.ass'].join(',');
    const still=async(active,filename)=>{
      await writeFile(join(scratch,'banner.ass'),bannerSubtitles(title,titles,active));
      await execute(['-i',backdrop,'-vf',filter,'-frames:v','1','-q:v','3',filename],{cwd:scratch});
    };
    report('Membuat banner dan thumbnail',1);
    await still(-1,'thumbnail.jpg');
    const audioFiles=[],stills=[],chapters=[];
    let time=0;
    for(const [index,track] of tracks.entries()){
      report('Menyiapkan audio dan urutan lagu',4+Math.floor(index*37/tracks.length),titles[index]);
      const media=await inspectPlaylistFile(track.path);
      if(!media.audio||!Number.isFinite(media.duration)||media.duration<1||media.duration>3600){
        throw Error(`Audio tidak dapat dipakai: ${titles[index]}.`);
      }
      const audioFile=`song-${index}.wav`;
      const imageFile=`banner-${index}.jpg`;
      await execute(['-protocol_whitelist','file,pipe','-i',track.path,'-map','0:a:0','-vn','-ar','48000','-ac','2','-c:a','pcm_s16le',audioFile],{cwd:scratch});
      const decoded=await inspectPlaylistFile(join(scratch,audioFile));
      if(!Number.isFinite(decoded.duration)||decoded.duration<=0)throw Error(`Durasi audio kosong: ${titles[index]}.`);
      await still(index,imageFile);
      const start=time;
      time+=Math.round(decoded.duration*1000);
      chapters.push({title:titles[index],start,end:time});
      audioFiles.push(`file '${audioFile}'`);
      stills.push(`file '${imageFile}'\nduration ${decoded.duration.toFixed(6)}`);
      if(index===tracks.length-1)stills.push(`file '${imageFile}'`);
    }
    const total=time/1000;
    const meta=[';FFMETADATA1','title='+metadataText(title),...chapters.flatMap(item=>
      ['[CHAPTER]','TIMEBASE=1/1000','START='+item.start,'END='+item.end,'title='+metadataText(item.title)])];
    await writeFile(join(scratch,'audio.txt'),audioFiles.join('\n')+'\n');
    await writeFile(join(scratch,'stills.txt'),stills.join('\n')+'\n');
    await writeFile(join(scratch,'chapters.ffmeta'),meta.join('\n')+'\n');
    report('Menggabungkan audio dengan banner',42);
    await execute(['-f','concat','-safe','1','-i','stills.txt','-f','concat','-safe','1','-i','audio.txt',
      '-f','ffmetadata','-i','chapters.ffmeta','-t',total.toFixed(3),'-map','0:v:0','-map','1:a:0',
      '-map_metadata','2','-map_chapters','2','-vf','fps=5,format=yuv420p','-c:v','libx264','-preset','superfast',
      '-tune','stillimage','-crf','23','-threads','6','-g','25','-c:a','aac','-b:a','192k','-movflags','+faststart','playlist.mp4'],
      {cwd:scratch,onSeconds:seconds=>report('Menggabungkan audio dengan banner',Math.min(96,42+Math.floor(54*seconds/total)))});
    const file=join(scratch,'playlist.mp4');
    const result=await inspectPlaylistFile(file,{chapters:true});
    const {size}=await stat(file);
    if(result.video?.width!==1920||result.video?.height!==1080||result.video.codec_name!=='h264'||
       result.audio?.codec_name!=='aac'||result.chapters.length!==tracks.length||Math.abs(result.duration-total)>.4||size<10000){
      throw Error('Video banner tidak lolos pemeriksaan.');
    }
    await writeFile(join(scratch,'chapters.txt'),chapters.map(item=>`${chapterTime(item.start/1000)} ${item.title}`).join('\n')+'\n');
    await writeFile(join(scratch,'playlist.json'),JSON.stringify({title,mode:'banner',duration:result.duration,bytes:size,chapters},null,2));
    for(const name of ['playlist.mp4','thumbnail.jpg','chapters.txt','playlist.json'])await rename(join(scratch,name),join(outputDirectory,name));
    report('Playlist banner selesai',100);
    return {duration:result.duration,bytes:size,chapters};
  }finally{
    const target=resolve(scratch);
    if(dirname(target)===outputDirectory&&basename(target).startsWith('.banner-'))await rm(target,{recursive:true,force:true}).catch(()=>{});
  }
}
