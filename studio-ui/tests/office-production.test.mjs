import assert from 'node:assert/strict';
import test from 'node:test';
import { parseSrt, planShorts, sliceCues, toSrt } from '../pc/local/officeLyricVideo.ts';

test('SRT remains ordered and preserves exact millisecond times and user lyrics',()=>{
  const source='2\n00:00:20,250 --> 00:00:25,000\nKu dengar suaramu\n\n1\n00:00:03,999 --> 00:00:08,010\nHari ini\nKita pulang';
  const cues=parseSrt(source,30);
  assert.equal(cues[0].start,3.999);
  assert.equal(cues[0].end,8.01);
  assert.equal(cues[0].text,'Hari ini\nKita pulang');
  assert.deepEqual(parseSrt(toSrt(cues),30),cues);
});

test('boundary subtitles are retimed per clip instead of copied as timestamps from the full song',()=>{
  const clipped=sliceCues([{start:29.5,end:31.5,text:'Lirik asli'}],30,60);
  assert.deepEqual(clipped,[{start:0,end:1.5,text:'Lirik asli'}]);
});

test('three clips occupy separate song segments and are capped at 30 seconds',()=>{
  const cues=[{start:10,end:20,text:'Pembuka'},{start:55,end:64,text:'Bagian dua'},{start:94,end:100,text:'Bagian akhir'}];
  const clips=planShorts(120,cues);
  assert.equal(clips.length,3);
  assert.ok(clips.every(clip=>clip.end-clip.start<=30&&clip.cues.length));
  assert.ok(clips[0].end<=clips[1].start&&clips[1].end<=clips[2].start);
});

test('invalid and out-of-range SRT is rejected',()=>{
  assert.throws(()=>parseSrt('teks tanpa waktu',30));
  assert.throws(()=>parseSrt('00:00:10,000 --> 00:01:00,000\nTerlalu jauh',30));
});
