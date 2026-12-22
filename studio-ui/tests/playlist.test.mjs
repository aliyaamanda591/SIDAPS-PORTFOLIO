import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdir,mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chapterTime,listPlaylistTracks} from '../pc/local/playlistRenderer.mjs';

test('chapter timestamps remain usable for YouTube at hour boundaries',()=>{
  assert.equal(chapterTime(0),'00:00');
  assert.equal(chapterTime(273.52),'04:33');
  assert.equal(chapterTime(3602.4),'01:00:02');
});

test('library selects music videos first, falls back to audio and ignores Shorts',async()=>{
  const root=await mkdtemp(join(tmpdir(),'sidaps-playlist-test-'));
  try {
    for(const folder of ['J Jatuh Cinta Lagi/Music Video','J Jatuh Cinta Lagi/Audio','2 Aku Sudah Bahagia/Audio','Shorts Only/Shorts']){
      await mkdir(join(root,folder),{recursive:true});
    }
    for(const file of ['J Jatuh Cinta Lagi/Music Video/v.mp4','J Jatuh Cinta Lagi/Audio/v.mp3','2 Aku Sudah Bahagia/Audio/a.wav','Shorts Only/Shorts/s.mp4']){
      await writeFile(join(root,file),'filename fixture');
    }
    const tracks=await listPlaylistTracks(root);
    assert.deepEqual(tracks.map(item=>[item.title,item.kind]),[['2 Aku Sudah Bahagia','audio'],['Jatuh Cinta Lagi','video']]);
    assert.equal(new Set(tracks.map(item=>item.id)).size,2);
  }finally{await rm(root,{recursive:true,force:true});}
});
