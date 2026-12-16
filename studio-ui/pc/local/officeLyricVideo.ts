import { execFile } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);
const ffmpeg = () => process.env.FFMPEG_BIN || 'ffmpeg';
const ffprobe = () => process.env.FFPROBE_BIN || 'ffprobe';

export type Cue = { start: number; end: number; text: string };
type Stream = { codec_type: string; codec_name: string; width?: number; height?: number };

export async function inspectMedia(file: string) {
  const result = await run(ffprobe(), ['-v', 'error', '-protocol_whitelist', 'file,pipe', '-show_streams', '-show_format', '-of', 'json', file],
    { timeout: 30000, windowsHide: true });
  const media = JSON.parse(result.stdout) as { streams: Stream[]; format: { duration: string; format_name: string } };
  return { duration: Number(media.format.duration), formats: media.format.format_name.split(','), audio: media.streams.find(stream=>stream.codec_type==='audio'),
    video: media.streams.find(stream=>stream.codec_type==='video') };
}

const srtPattern=/^(\d{2}):(\d{2}):(\d{2})[,.](\d{3})\s+-->\s+(\d{2}):(\d{2}):(\d{2})[,.](\d{3})(?:[ \t].*)?$/;
const seconds=(values:string[])=>Number(values[0])*3600+Number(values[1])*60+Number(values[2])+Number(values[3])/1000;

export function parseSrt(source: string, duration: number): Cue[] {
  const blocks=source.replace(/^\uFEFF/,'').trim().split(/\r?\n\s*\r?\n/);
  const cues=blocks.map((block,index)=>{
    const lines=block.split(/\r?\n/);
    if(/^\d+$/.test(lines[0].trim()))lines.shift();
    const stamp=srtPattern.exec(lines.shift()?.trim()??'');
    const text=lines.join('\n').replace(/<[^>]*>/g,'').trim();
    if(!stamp||!text||text.length>600)throw Error(`SRT baris ${index+1} tidak valid.`);
    const start=seconds(stamp.slice(1,5)), end=seconds(stamp.slice(5,9));
    if(start>=end||start>=duration||end>duration+0.25)throw Error(`Waktu lirik ${index+1} berada di luar durasi lagu.`);
    return {start,end:Math.min(end,duration),text};
  });
  return cues.sort((left,right)=>left.start-right.start);
}

function precision(seconds: number, ms: boolean) {
  const fraction=ms?1000:100;
  const n=Math.max(0,Math.round(seconds*fraction));
  const hours=Math.floor(n/(3600*fraction));
  const pad=(value:number,width:number)=>String(value).padStart(width,'0');
  return `${pad(hours,ms?2:1)}:${pad(Math.floor(n/(60*fraction))%60,2)}:${pad(Math.floor(n/fraction)%60,2)}${ms?',':'.'}${pad(n%fraction,ms?3:2)}`;
}
export function toSrt(cues: Cue[]) {
  return cues.map((cue,index)=>`${index+1}\n${precision(cue.start,true)} --> ${precision(cue.end,true)}\n${cue.text}\n`).join('\n');
}

export function sliceCues(cues: Cue[], start: number, end: number) {
  return cues.filter(cue=>Math.min(cue.end,end)-Math.max(cue.start,start)>=0.12)
    .map(cue=>({text:cue.text,start:Math.max(cue.start,start)-start,end:Math.min(cue.end,end)-start}));
}

export function planShorts(duration: number,cues: Cue[]) {
  const span=duration/3;
  return Array.from({length:3},(_,index)=>{
    const from=span*index, to=span*(index+1);
    const length=Math.min(30,span);
    const rich=cues.filter(cue=>cue.start<to&&cue.end>from);
    const preferred=(rich[0]?.start??from)-0.6;
    const start=Math.max(from,Math.min(preferred,to-length));
    const end=Math.min(to,start+length);
    return {start,end,cues:sliceCues(cues,start,end)};
  });
}

const assText=(text:string)=>text.replace(/[{}\\]/g,character=>({'{':'｛','}':'｝','\\':'＼'}[character]??character))
  .replace(/[\r\t]/g,' ').replace(/\n/g,'\\N');

function subtitleTrack(title:string,cues:Cue[],width:number,height:number,duration:number) {
  const portrait=width<height;
  const header=`[Script Info]
ScriptType: v4.00+
PlayResX: ${width}
PlayResY: ${height}
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Lyrics,Arial,${portrait?44:43},&H00FFFFFF,&H00FFFFFF,&H99141522,&H990D0E19,-1,0,0,0,100,100,0,0,3,9,0,2,${portrait?68:100},${portrait?68:100},${portrait?190:84},1
Style: Title,Arial,${portrait?39:42},&H00F5E9FF,&H00FFFFFF,&H64141620,&H64141620,-1,0,0,0,100,100,1,0,1,2,0,8,55,55,${portrait?160:52},1
Style: Label,Arial,${portrait?18:19},&H00D7C2ED,&H00FFFFFF,&H60141620,&H60141620,-1,0,0,0,100,100,2,0,1,1,0,8,45,45,${portrait?109:25},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text`;
  const line=(style:string,start:number,end:number,text:string)=>
    `Dialogue: 0,${precision(start,false)},${precision(end,false)},${style},,0,0,0,,${assText(text)}`;
  return [header,line('Label',0,duration,'SIDAPS MUSIC'),line('Title',0,duration,title),
    ...cues.map(cue=>line('Lyrics',cue.start,cue.end,cue.text))].join('\n')+'\n';
}

export async function renderLyricsVideo(parameters:{
  source:string; backdrop:string; folder:string; name:string; title:string; start:number; end:number; cues:Cue[]; vertical:boolean;
}) {
  const {source,backdrop,folder,name,title,start,end,cues,vertical}=parameters;
  const width=vertical?720:1280;
  const height=vertical?1280:720;
  const duration=end-start;
  await writeFile(join(folder,name+'.ass'),subtitleTrack(title,cues,width,height,duration));
  await writeFile(join(folder,name+'.srt'),toSrt(cues));
  const path=join(folder,name+'.mp4');
  const filter=`scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},setsar=1,format=yuv420p,drawbox=color=0x0b0b19@0.38:t=fill,ass=${name}.ass`;
  await run(ffmpeg(),['-nostdin','-v','error','-loop','1','-framerate','24','-i',backdrop,
    '-ss',start.toFixed(3),'-i',source,'-t',duration.toFixed(3),'-map','0:v:0','-map','1:a:0',
    '-vf',filter,'-c:v','libx264','-preset','ultrafast','-threads','4','-filter_threads','2','-crf','21',
    '-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-movflags','+faststart',path],
    { cwd:folder,timeout:1_200_000,windowsHide:true });
  const media=await inspectMedia(path);
  if(media.video?.width!==width || media.video.height!==height || media.video.codec_name!=='h264' ||
      media.audio?.codec_name!=='aac' || !Number.isFinite(media.duration) || Math.abs(media.duration-duration)>0.25) {
    throw Error('Ekspor MP4 tidak lolos pemeriksaan codec, dimensi, atau durasi.');
  }
  return {width,height,duration:media.duration};
}
