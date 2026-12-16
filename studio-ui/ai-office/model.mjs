export const rooms = [
  ['ceo','CEO Office','Keputusan, prioritas dan persetujuan','◆'],
  ['manager','General Manager','Rencana kerja dan dependensi','✦'],
  ['music','Music Production','Lirik, komposisi dan produksi lagu','♫'],
  ['vocal','Vocal Recording','Pengucapan dan peninjauan karakter vokal','◉'],
  ['film','Film & Animation','Storyboard, animasi dan video musik','◈'],
  ['shorts','Shorts Studio','Klip vertikal dan subtitle','▯'],
  ['design','Graphic Design','Thumbnail dan identitas visual','✿'],
  ['marketing','Marketing','Judul, deskripsi dan kalender promosi','↗'],
  ['quality','Quality Control','Kelengkapan dan catatan tinjauan','✓'],
  ['engineering','IT & Engineering','Koneksi alat dan gangguan produksi','⌘'],
  ['meeting','Meeting Room','Koordinasi dan keputusan proyek','◌'],
  ['admin','Administration','Arsip, versi dan laporan','▤'],
].map(([id,name,description,icon]) => ({id,name,description,icon}));

export const staff = [
  ['manager','Nara','AI General Manager','manager','Menyusun rencana dan menugaskan divisi','Mengatur rencana, tidak menyetujui hasil CEO'],
  ['creative','Ari','AI Creative Director','manager','Mengembangkan arah kreatif','Mengubah brief kreatif'],
  ['research','Sena','AI Researcher','marketing','Mengelompokkan referensi dan data riset','Referensi yang diberikan, tanpa akses akun'],
  ['writer','Laras','AI Songwriter','music','Membagi tugas lirik dan struktur lagu','Bekerja pada draf lirik'],
  ['composer','Bima','AI Music Composer','music','Menetapkan kebutuhan melodi dan ritme','Mengelola catatan komposisi'],
  ['producer','Raka','AI Music Producer','music','Mengatur produksi dan aransemen','Mengelola tugas musik'],
  ['vocal','Rani','AI Vocal Director','vocal','Menyiapkan arahan vokal dan pelafalan','Mengelola tinjauan vokal'],
  ['audio','Damar','AI Audio Engineer','vocal','Menyiapkan pemeriksaan mix dan audio','Memeriksa tahap audio'],
  ['film','Tara','AI Film Director','film','Menyiapkan arah visual video musik','Mengatur konsep visual'],
  ['story','Bara','AI Storyboard Artist','film','Menyusun urutan adegan','Mengelola storyboard'],
  ['animation','Sora','AI Animator','film','Menyiapkan gerak karakter dan lip-sync','Mengelola tugas animasi'],
  ['editor','Nila','AI Video Editor','film','Menyusun kebutuhan penyuntingan dan ekspor','Mengelola tugas video'],
  ['shorts','Kirana','AI Shorts Editor','shorts','Menyiapkan potongan dan framing vertikal','Mengelola tugas Shorts'],
  ['design','Jati','AI Graphic Designer','design','Menyiapkan brief thumbnail dan cover','Mengelola brief desain'],
  ['marketing','Indra','AI Marketing Manager','marketing','Menyiapkan metadata dan materi promosi','Tidak memiliki izin publikasi'],
  ['quality','Rima','AI Quality Control','quality','Meninjau kelengkapan dan mencatat temuan','Melaporkan temuan kepada CEO'],
  ['engineering','Bayu','AI IT Engineer','engineering','Mencatat status koneksi dan error','Tidak mengakses kredensial atau server'],
  ['admin','Dina','AI Administrator','admin','Mengarsipkan aktivitas dan laporan','Mengelola arsip proyek DEMO'],
].map(([id,name,role,room,skill,access])=>({id,name,role,room,skill,access}));

export const states = {
  planned:'Direncanakan', queued:'Dalam antrean', working:'Sedang dikerjakan',
  quality:'Pemeriksaan kualitas', review:'Menunggu persetujuan', done:'Selesai', failed:'Gagal',
};
const template = [
  ['plan','Rincian instruksi CEO','manager',[],'Laporan rencana kerja dan dependensi.'],
  ['creative','Arah kreatif','creative',['plan'],'Catatan gaya, audiens, dan hasil yang diminta.'],
  ['write','Draf lirik dan struktur','writer',['creative'],'Checklist lirik, hook, dan struktur lagu.'],
  ['compose','Rencana melodi dan irama','composer',['write'],'Checklist harmoni, tempo, dan bagian lagu.'],
  ['produce','Sesi produksi lagu','producer',['compose'],'Checklist produksi satu lagu.'],
  ['vocal','Arahan karakter vokal','vocal',['produce'],'Checklist pelafalan, ekspresi, dan karakter vokal.'],
  ['mix','Checklist mixing dan mastering','audio',['vocal'],'Checklist keseimbangan dan verifikasi audio.'],
  ['music-qc','Tinjau hasil musik','quality',['mix'],'Ringkasan pemeriksaan musik.','quality'],
  ['music-gate','Persetujuan musik oleh CEO','ceo',['music-qc'],'Keputusan CEO sebelum pekerjaan visual.','gate'],
  ['film','Konsep video musik','film',['music-gate'],'Rencana produksi video 16:9.'],
  ['story','Storyboard','story',['film'],'Daftar urutan adegan dan framing.'],
  ['animate','Animasi dan lip-sync','animation',['story'],'Checklist gerakan, karakter, dan sinkronisasi.'],
  ['edit','Finalisasi video musik','editor',['animate'],'Checklist untuk satu video musik.'],
  ['design','Thumbnail','design',['music-gate'],'Brief satu thumbnail YouTube.'],
  ['shorts','Potongan Shorts','shorts',['edit'],'Rencana klip pendek vertikal.'],
  ['research','Riset kebutuhan publikasi','research',['music-gate'],'Daftar topik dan kebutuhan informasi.'],
  ['marketing','Materi publikasi','marketing',['research'],'Checklist judul, deskripsi, hashtag, dan jadwal.'],
  ['final-qc','Pemeriksaan akhir produksi','quality',[],'Ringkasan kelengkapan hasil yang diminta.','quality'],
  ['final-gate','Persetujuan paket akhir','ceo',['final-qc'],'Keputusan CEO atas paket akhir DEMO.','gate'],
  ['archive','Laporan dan arsip','admin',['final-gate'],'Laporan keputusan dan riwayat untuk diarsipkan.'],
];
export const demoBrief = 'Buat satu lagu Pop Indonesia Modern dengan penyanyi M01, satu video musik, tiga Shorts, satu thumbnail dan materi publikasi.';

export function newOffice() { return { revision: 0, projects: [], selected: null, events: [], mode: 'demo' }; }
export function employee(id) { return staff.find(person => person.id === id); }
export function personName(id) { return id === 'ceo' ? 'CEO' : employee(id)?.name ?? 'Sistem'; }

function log(office, project, task, from, to, kind, text, simulated = true) {
  office.events.push({ id: crypto.randomUUID(), time: new Date().toISOString(), projectId: project.id,
    taskId: task.id, from, to, kind, text, simulated });
}

function requirements(brief) {
  const video = /video|animasi/i.test(brief);
  const shorts = /shorts?|reels|klip vertikal/i.test(brief);
  const count = brief.match(/\b([1-9]|satu|dua|tiga|empat|lima)\s+(?:shorts?|reels|klip)/i)?.[1]?.toLowerCase();
  const labels = { satu:1, dua:2, tiga:3, empat:4, lima:5 };
  return { video: video || shorts, shorts: shorts ? (labels[count] ?? (Number(count) || 1)) : 0,
    thumbnail: /thumbnail|cover|poster/i.test(brief), marketing: /publikasi|judul konten|promosi|marketing|hashtag/i.test(brief),
    singer: /\bduet\b/i.test(brief) ? 'Duet (permintaan)' : /\bF01\b|penyanyi perempuan/i.test(brief) ? 'F01' :
      /\bM01\b|penyanyi laki|penyanyi pria/i.test(brief) ? 'M01' : 'Belum dipilih' };
}

export function refreshTasks(project) {
  for (const task of project.tasks) {
    if (task.state !== 'planned') continue;
    if (task.dependencies.every(id => project.tasks.find(candidate => candidate.id === id)?.state === 'done')) {
      task.state = 'queued';
    }
  }
}

export function createProject(office, { title, brief, priority = 'Normal' }) {
  title = title?.trim(); brief = brief?.trim();
  if (!brief || brief.length > 1200 || (title?.length ?? 0) > 90) throw Error('Isi instruksi hingga 1.200 karakter dan judul hingga 90 karakter.');
  const request = requirements(brief);
  const include = ({id}) => (!['film','story','animate','edit'].includes(id) || request.video)
    && (id !== 'shorts' || request.shorts > 0) && (id !== 'design' || request.thumbnail)
    && (!['research','marketing'].includes(id) || request.marketing);
  const tasks = template.map(([id,name,owner,dependencies,summary,type='work']) =>
    ({id,name,owner,dependencies:[...dependencies],summary,type,state:'planned', notes:[], results:[] })).filter(include);
  const end = tasks.find(task => task.id === 'final-qc');
  end.dependencies = ['music-gate', ...['edit','design','shorts','marketing'].filter(id => tasks.some(task => task.id === id))];
  const shortsTask = tasks.find(task => task.id === 'shorts');
  if (shortsTask) shortsTask.summary = `Rencana ${request.shorts} klip pendek vertikal.`;
  const project = { id: crypto.randomUUID(), title: title || brief.slice(0,68), brief, priority, request,
    owner: 'manager', createdAt: new Date().toISOString(), approvals: [], tasks, mode:'demo' };
  office.projects.unshift(project); office.selected = project.id;
  const first = tasks[0];
  log(office,project,first,'ceo','manager','Instruksi',brief,false);
  log(office,project,first,'manager','ceo','Rencana',`Menyusun ${tasks.length} tugas untuk ${project.title}. Penyanyi diminta: ${request.singer}.`);
  refreshTasks(project);
  return project;
}

export function addTask(office, project, { name, owner, after }) {
  if (!name?.trim() || name.length > 90 || !employee(owner)) throw Error('Isi nama tugas dan pilih karyawan.');
  const final = project.tasks.find(task => task.id === 'final-qc');
  if (!['planned','queued'].includes(final.state)) throw Error('Pemeriksaan akhir sudah berjalan. Buka proyek baru untuk menambah pekerjaan.');
  if (after && (!project.tasks.some(task => task.id === after) || ['final-qc','final-gate','archive'].includes(after))) {
    throw Error('Pilih dependensi sebelum pemeriksaan akhir.');
  }
  const task = {id:crypto.randomUUID(),name:name.trim(),owner,dependencies:after ? [after] : [],
    summary:'Catatan tugas tambahan dari CEO.', type:'work',state:'planned',notes:[],results:[]};
  project.tasks.splice(project.tasks.indexOf(final),0,task);
  final.dependencies.push(task.id);
  final.state = 'planned';
  refreshTasks(project);
  log(office,project,task,'ceo',owner,'Penugasan',task.name,false);
  return task;
}

export function approvalGate(project) { return project.tasks.find(task=>task.state==='review'); }
export function canAdvance(project) {
  return Boolean(project && !approvalGate(project) && !project.tasks.some(task => task.state === 'failed') &&
    project.tasks.some(task => ['queued','working','quality'].includes(task.state)));
}
export function advance(office, project) {
  if (!canAdvance(project)) return false;
  const active = project.tasks.find(task => ['working','quality'].includes(task.state));
  if (active) {
    active.state = 'done';
    active.results.push({ type:'checklist', simulated:true, text:active.summary, time:new Date().toISOString() });
    log(office,project,active,active.owner,'manager','Serah terima',active.summary);
    refreshTasks(project);
  } else {
    const task = project.tasks.find(item => item.state === 'queued');
    task.state = task.type === 'gate' ? 'review' : task.type === 'quality' ? 'quality' : 'working';
    log(office,project,task,'manager',task.owner,task.type === 'gate' ? 'Permintaan persetujuan' : 'Penugasan',task.name);
  }
  return true;
}

export function decide(office, project, taskId, decision, note = '') {
  const task = approvalGate(project);
  if (!task || task.id !== taskId || !['approve','reject','revision'].includes(decision)) throw Error('Tidak ada keputusan yang dapat diproses untuk tugas ini.');
  note = note.trim().slice(0,600);
  if (decision !== 'approve' && !note) throw Error('Isi catatan alasan atau revisi terlebih dahulu.');
  const labels = {approve:'Disetujui', reject:'Ditolak', revision:'Diminta revisi'};
  project.approvals.push({ taskId, decision, note, time:new Date().toISOString() });
  task.notes.push({ text:note || labels[decision], author:'ceo' });
  log(office,project,task,'ceo','manager',labels[decision],note || task.name,false);
  if (decision === 'approve') {
    task.state = 'done';
    refreshTasks(project);
  } else if (decision === 'reject') {
    task.state = 'failed';
  } else {
    const upstream = project.tasks.find(item=>item.id===task.dependencies[0]);
    upstream.state = 'queued';
    upstream.notes.push({text:note,author:'ceo'});
    task.state = 'planned';
  }
}

export function retry(office, project, taskId) {
  const task = project.tasks.find(item=>item.id===taskId&&item.state==='failed');
  if (!task) throw Error('Pilih pekerjaan berstatus gagal.');
  task.state='planned';
  refreshTasks(project);
  log(office,project,task,'ceo',task.owner,'Buka kembali','CEO membuka kembali pekerjaan.',false);
}
export function recordError(office, project, taskId, note) {
  const task = project.tasks.find(item=>item.id===taskId&&['working','quality'].includes(item.state));
  if (!task || !note.trim()) throw Error('Pilih tugas aktif dan isi catatan error.');
  task.state='failed';
  task.notes.push({text:note.trim().slice(0,600),author:'ceo'});
  log(office,project,task,'ceo','engineering','Error',task.notes.at(-1).text,false);
}
export function setPriority(office, project, priority) {
  if (!['Tinggi','Normal','Rendah'].includes(priority)) throw Error('Prioritas tidak valid.');
  project.priority=priority;
  log(office,project,project.tasks[0],'ceo','manager','Prioritas',`Prioritas diubah menjadi ${priority}.`,false);
}
export function stats(office) {
  const tasks=office.projects.flatMap(project=>project.tasks);
  return {active:office.projects.filter(project=>project.tasks.some(task=>task.state!=='done')).length,
    total:tasks.length, done:tasks.filter(task=>task.state==='done').length,
    review:tasks.filter(task=>task.state==='review').length, failed:tasks.filter(task=>task.state==='failed').length};
}
export function employeeState(office,id) {
  const mine=office.projects.flatMap(project=>project.tasks.filter(task=>task.owner===id));
  if (mine.some(task=>task.state==='failed')) return 'Error';
  if (mine.some(task=>task.state==='working'||task.state==='quality')) return 'Sedang bekerja';
  if (office.projects.some(project=>approvalGate(project)?.dependencies.some(dependency=>mine.some(task=>task.id===dependency&&project.tasks.includes(task))))) return 'Menunggu persetujuan CEO';
  if (mine.some(task=>task.state==='queued'&&task.notes.length)) return 'Membutuhkan revisi';
  if (mine.some(task=>task.state==='queued')) return 'Menerima tugas';
  if (mine.some(task=>task.state==='planned')) return 'Menunggu hasil divisi lain';
  return mine.length?'Selesai':'Siap';
}
