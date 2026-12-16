const definitions = [
  ['music','Music Engine','/buat-musik/','Mesin produksi berjalan di Studio PC.'],
  ['vocal','Vocal Engine','/buat-musik/#audisi','Audisi F01 dan M01 tersedia di Studio.'],
  ['video','Music Video Engine','/music/','Editor video musik dapat dibuka terpisah.'],
  ['shorts','Shorts Engine','/shorts/','Editor dan ekspor Shorts tersedia di Studio.'],
  ['thumbnail','Thumbnail Engine','/music/','Pembuatan thumbnail tersedia di editor proyek video.'],
  ['marketing','Marketing Engine',null,'Belum ada adapter yang menjalankan promosi atau publikasi.'],
  ['quality','Quality Control Engine',null,'Laporan Office berasal dari checklist DEMO dan keputusan CEO.'],
];
export const adapters=definitions.map(([id,name,url,description])=>({id,name,url,description,connected:false}));
export function liveReady() { return adapters.every(adapter=>adapter.connected); }

const checks = [
  ['music','/api/music-maker/status',payload=>payload.ready===true,'Mesin siap di PC'],
  ['video','/music/api/health',payload=>payload.ok===true&&payload.mp4RemuxSupported===true,'Ekspor MP4 siap di PC'],
  ['shorts','/shorts/api/system/capabilities',payload=>payload.exportFormat?.ready===true,'Ekspor MP4 siap di PC'],
];
export async function probeAdapters(hostname, request=fetch) {
  if(!['localhost','127.0.0.1','[::1]'].includes(hostname)) return {};
  const statuses=await Promise.all(checks.map(async([id,path,ready,label])=>{
    try {
      const response=await request(path,{cache:'no-store',signal:AbortSignal.timeout(4500)});
      if(!response.ok||!response.headers.get('content-type')?.includes('application/json')) return [id,'Status PC tidak tersedia'];
      return [id,ready(await response.json())?label:'Layanan PC belum siap'];
    } catch { return [id,'Status PC tidak tersedia']; }
  }));
  return Object.fromEntries(statuses);
}
