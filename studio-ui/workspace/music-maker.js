const endpoint = '/api/music-maker';
const form = document.querySelector('#maker-form');
const fields = document.querySelector('#maker-fields');
const availability = document.querySelector('#maker-availability');
const output = document.querySelector('#maker-output');
const progress = document.querySelector('#maker-progress');
const results = document.querySelector('#maker-results');
const mode = document.querySelector('#maker-mode');
const custom = document.querySelector('#maker-custom');
const duration = document.querySelector('#maker-duration');
const voice = document.querySelector('#maker-voice');
const versions = document.querySelector('#maker-versions');
const profile = document.querySelector('#maker-profile');

document.addEventListener('play', (event) => {
  if (!(event.target instanceof HTMLAudioElement)) return;
  for (const player of document.querySelectorAll('audio')) {
    if (player !== event.target) player.pause();
  }
}, true);

async function json(response) {
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new Error('Mesin musik belum tersedia di alamat ini.');
  }
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Permintaan tidak dapat diproses.');
  return data;
}

function showTrack(track, container = results, job = null) {
  const panel = document.createElement('article');
  panel.className = 'maker-track';
  const badge = document.createElement('div');
  badge.className = track.voice === 'M01' ? 'maker-track-id maker-track-id-m' : 'maker-track-id';
  badge.textContent = track.voice[0];
  badge.setAttribute('aria-hidden', 'true');
  const content = document.createElement('div');
  content.className = 'maker-track-content';
  const title = document.createElement('h3');
  title.textContent = `${track.title} · ${track.voice} · Versi ${track.number}`;
  const audio = document.createElement('audio');
  audio.src = track.url;
  if (job) audio.dataset.trackNumber = String(track.number);
  audio.preload = 'none';
  audio.controls = true;
  audio.setAttribute('aria-label', `Putar ${title.textContent}`);
  const detail = document.createElement('p');
  detail.className = 'maker-track-title';
  detail.textContent = `${track.duration.toFixed(1)} detik dari target ${track.requestedDuration} detik`;
  const quality = document.createElement('p');
  quality.className = 'maker-track-title';
  quality.textContent = track.quality
    ? `Transkripsi cocok ${track.quality.matched}/${track.quality.total} kata. ${track.quality.needsReview ? 'Lirik belum terverifikasi lengkap.' : 'Periksa pelafalan lewat uji dengar.'}`
    : track.voice === 'instrumental' ? 'Mode instrumental. Periksa lewat uji dengar apakah ada vokal yang tidak diinginkan.' : 'Cakupan lirik belum diperiksa.';
  const downloads = document.createElement('div');
  downloads.className = 'maker-downloads';
  for (const [extension, url] of [['mp3', track.url], ['wav', track.wavUrl], ['txt', track.lyricsUrl], ['mid', track.scoreUrl]]) {
    if (!url) continue;
    const download = document.createElement('a');
    download.href = url;
    download.download = `SIDAPS-${track.voice}-Versi-${track.number}.${extension}`;
    download.textContent = extension.toUpperCase();
    download.setAttribute('aria-label', `Unduh ${extension.toUpperCase()} ${title.textContent}`);
    downloads.append(download);
  }
  content.append(title, detail, audio);
  if (track.technical?.waveform?.length) content.append(waveform(track.technical.waveform));
  content.append(quality);
  if (track.technical) {
    const technical = document.createElement('p');
    technical.className = 'maker-track-title';
    technical.textContent = `Terukur: ${track.loudness} LUFS, puncak ${track.truePeak} dBTP, RMS akhir ${track.technical.tailRmsDb} dBFS. Nilai ini belum menilai harmoni, tempo, atau naturalitas.`;
    content.append(technical);
  }
  if (track.style) {
    const style = document.createElement('p');
    style.className = 'maker-track-title';
    style.textContent = [track.style.name, track.style.bpm ? `${track.style.bpm} BPM target` : '',
      track.style.keyscale].filter(Boolean).join(' · ');
    content.append(style);
  }
  if (track.ending) {
    const coda = document.createElement('p');
    coda.className = 'maker-track-title';
    coda.textContent = track.ending.needsReview
      ? 'Penutup perlu ditinjau. Ada baris berulang atau belum terkonfirmasi.'
      : track.ending.check === 'clip' ? 'Semua baris penutup cocok pada uji potongan.'
        : 'Semua baris penutup cocok pada transkripsi lagu.';
    content.append(coda);
  }
  if (track.quality?.unconfirmed) {
    const sections = document.createElement('details');
    const summary = document.createElement('summary');
    summary.textContent = `Tinjau ${track.quality.unconfirmed} baris yang belum terkonfirmasi`;
    sections.append(summary);
    const lines = document.createElement('ul');
    for (const part of track.quality.sections) {
      for (const line of part.lines) {
        if (line.matched === line.total) continue;
        const row = document.createElement('li');
        row.textContent = `${part.title} · ${line.text} (${line.matched}/${line.total} kata)`;
        lines.append(row);
      }
    }
    sections.append(lines);
    content.append(sections);
  }
  content.append(downloads);
  for (const [label, source] of [['WAV mentah', track.rawUrl], [track.previousLabel ?? 'Versi V8.1', track.previousUrl]]) {
    if (!source) continue;
    const comparison = document.createElement('details');
    const heading = document.createElement('summary');
    heading.textContent = label;
    const preview = audio.cloneNode(false);
    preview.src = source;
    preview.setAttribute('aria-label', `${label} · ${track.voice}`);
    comparison.append(heading, preview);
    content.append(comparison);
  }
  if (job) {
    const favoriteKey = `sidaps-music-favorite:${job.id}:${track.number}`;
    const favorite = action('Favorit', () => {
      try {
        const selected = localStorage.getItem(favoriteKey) === '1';
        if (selected) localStorage.removeItem(favoriteKey);
        else localStorage.setItem(favoriteKey, '1');
        favorite.setAttribute('aria-pressed', String(!selected));
      } catch {
        progress.textContent = 'Browser ini belum mengizinkan penyimpanan favorit.';
      }
    });
    try { favorite.setAttribute('aria-pressed', String(localStorage.getItem(favoriteKey) === '1')); }
    catch { favorite.disabled = true; }
    content.append(favorite);
  }
  if (job && !inProgress(job)) {
    if (job.approved?.number === track.number) {
      const handoff = document.createElement('a');
      handoff.className = 'workspace-primary';
      handoff.href = `/music/?musicProject=${encodeURIComponent(job.id)}&version=${track.number}`;
      handoff.textContent = 'Kirim ke Music Video Studio';
      content.append(handoff);
    } else {
      const review = document.createElement('label');
      review.className = 'maker-review';
      const heard = document.createElement('input');
      heard.type = 'checkbox';
      review.append(heard, ' Saya sudah mendengarkan versi ini.');
      const approve = action('Setujui versi', async () => {
        approve.disabled = true;
        try {
          const updated = await request(`/jobs/${encodeURIComponent(job.id)}/approve`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ number: track.number, confirmed: heard.checked }),
          });
          showProject(updated);
          await showLibrary();
        } catch (error) {
          progress.textContent = error.message;
          approve.disabled = !heard.checked;
        }
      });
      approve.disabled = true;
      heard.addEventListener('change', () => { approve.disabled = !heard.checked; });
      content.append(review, approve);
    }
  }
  panel.append(badge, content);
  container.append(panel);
}

const speed = document.querySelector('#maker-professional');
const genre = document.querySelector('#maker-genre');
const lyricFields = document.querySelector('#maker-lyric-fields');
const guide = document.querySelector('#maker-guidance');
const modeNote = document.querySelector('#maker-mode-note');
const projectList = document.querySelector('#maker-project-list');
const projectStatus = document.querySelector('#maker-project-status');
const progressBar = document.querySelector('#maker-progress-bar');
const resetRevision = document.querySelector('#maker-reset-revision');
let revisionId;
let selectedProject;
let isWatching = false;
let engineReady = false;
let plannerReady = false;
const inProgress = job => ['queued', 'running'].includes(job.status);

function updateMode() {
  const workflow = form.elements.workflow.value;
  const quick = workflow === 'quick';
  const instrumental = quick || voice.value === 'instrumental';
  voice.disabled = quick;
  lyricFields.hidden = instrumental;
  form.elements.lyrics.disabled = instrumental;
  form.elements.lyrics.required = !instrumental;
  guide.hidden = quick;
  modeNote.textContent = quick ? 'Masukkan ide musik untuk membuat instrumental.'
    : 'Masukkan lirik asli dan arahkan instrumen, suasana, atau teknik vokal lewat deskripsi.';
  speed.hidden = workflow !== 'professional';
  for (const element of speed.querySelectorAll('input, select')) element.disabled = speed.hidden;
  if (speed.hidden) profile.value = instrumental || !plannerReady ? 'direct' : 'planned';
  custom.hidden = mode.value !== 'custom';
  duration.disabled = custom.hidden;
  duration.required = !custom.hidden;
  if (voice.value === 'both' && !quick) versions.value = '2';
  versions.disabled = voice.value === 'both' && !quick;
}

for (const control of [mode, voice, ...form.querySelectorAll('[name="workflow"]')]) {
  control.addEventListener('change', updateMode);
}

for (const key of ['C','C#','D','Eb','E','F','F#','G','Ab','A','Bb','B']) {
  for (const quality of ['major', 'minor']) {
    const value = key + ' ' + quality;
    form.elements.key.add(new Option(value, value));
  }
}

function action(label, callback) {
  const button = document.createElement('button');
  button.className = 'workspace-secondary';
  button.type = 'button';
  button.textContent = label;
  button.addEventListener('click', callback);
  return button;
}

function waveform(values) {
  const canvas = document.createElement('canvas');
  canvas.width = 576;
  canvas.height = 52;
  canvas.className = 'maker-waveform';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'Bentuk gelombang audio hasil render');
  const paint = canvas.getContext('2d');
  if (!paint) return canvas;
  const step = canvas.width / values.length;
  paint.fillStyle = '#c9a9fc';
  values.forEach((value, index) => {
    const height = Math.max(2, value * canvas.height);
    paint.fillRect(index * step, (canvas.height - height) / 2, Math.max(1, step - 2), height);
  });
  return canvas;
}

async function request(path, options) {
  return json(await fetch(endpoint + path, { cache: 'no-store', signal: AbortSignal.timeout(15000), ...options }));
}

function setRevision(job) {
  if (!job.input || isWatching) return;
  revisionId = job.id;
  const { input } = job;
  form.elements.workflow.value = 'custom';
  for (const name of ['title', 'lyrics', 'description', 'voice', 'mode', 'duration', 'versions', 'profile']) {
    form.elements[name].value = input[name] ?? '';
  }
  if (input.preferences) {
    genre.value = input.preferences.genre ?? 'Custom Genre';
    form.elements.language.value = input.preferences.language ?? 'id';
    for (const name of ['bpm', 'key', 'meter']) form.elements[name].value = '';
    for (const name of ['genre', 'language', 'bpm', 'key', 'meter']) {
      if (input.preferences[name] !== undefined) form.elements[name].value = input.preferences[name];
    }
    if (input.preferences.bpm || input.preferences.key || input.preferences.meter || input.profile === 'planned') {
      form.elements.workflow.value = 'professional';
    }
  }
  updateMode();
  if (form.elements.workflow.value === 'professional' && (plannerReady || input.profile !== 'planned')) profile.value = input.profile;
  resetRevision.hidden = false;
  projectStatus.textContent = 'Parameter proyek lama dimuat. Render berikutnya disimpan sebagai versi baru dengan tautan ke proyek asal.';
  form.elements.title.focus();
}

resetRevision.addEventListener('click', () => {
  revisionId = undefined;
  resetRevision.hidden = true;
  form.reset();
  updateMode();
  form.elements.title.focus();
});

function showProject(job) {
  selectedProject = job;
  output.hidden = false;
  progressBar.hidden = !inProgress(job);
  progress.textContent = job.status === 'failed' ? job.error
    : inProgress(job) ? `${job.stage} · versi ${job.current} dari ${job.total}`
    : job.approved ? `Versi ${job.approved.number} disetujui untuk produksi video.`
    : 'Dengarkan setiap hasil dan periksa kualitasnya sebelum menyetujui satu versi.';
  results.replaceChildren();
  if (job.tracks.length === 2 && !inProgress(job)) {
    const comparison = document.createElement('div');
    comparison.className = 'maker-downloads';
    comparison.setAttribute('role', 'group');
    comparison.setAttribute('aria-label', 'Bandingkan versi pada posisi yang sama');
    for (const track of job.tracks) {
      comparison.append(action(`Putar versi ${track.number === 1 ? 'A' : 'B'}`, async () => {
        const players = [...results.querySelectorAll('audio[data-track-number]')];
        const target = players.find(player => Number(player.dataset.trackNumber) === track.number);
        const current = players.find(player => !player.paused);
        try {
          if (current && current !== target) target.currentTime = current.currentTime;
          await target.play();
        } catch {
          progress.textContent = 'Audio belum bisa diputar. Coba lagi melalui pemutar versi.';
        }
      }));
    }
    results.append(comparison);
  }
  for (const track of job.tracks) showTrack(track, results, job);
  if (job.input && !inProgress(job)) {
    results.append(action('Buat variasi dari proyek ini', () => setRevision(job)));
  }
}

async function showLibrary() {
  const projects = await request('/projects');
  projectList.replaceChildren();
  for (const project of projects) {
    const row = document.createElement('li');
    const status = project.approved ? 'disetujui' : project.status === 'queued' ? 'menunggu giliran' : project.status === 'running' ? 'sedang produksi'
      : project.status === 'failed' ? 'terhenti' : 'perlu uji dengar';
    row.append(action(`${project.title} · ${project.versions} audio · ${status}`, async () => {
      if (isWatching) return;
      try { await watch(project.id); }
      catch (error) { projectStatus.textContent = error.message; }
    }));
    projectList.append(row);
  }
  if (!projects.length) projectStatus.textContent = 'Belum ada proyek.';
}

async function watch(id) {
  isWatching = true;
  fields.disabled = true;
  let failures = 0;
  try {
    for (let attempt = 0; attempt < 2400; attempt++) {
      let job;
      try {
        job = await request('/jobs/' + encodeURIComponent(id));
        failures = 0;
      } catch (error) {
        if (++failures >= 3) throw error;
      }
      if (job) {
        if (selectedProject?.id !== job.id || selectedProject.tracks.length !== job.tracks.length || !inProgress(job)) {
          showProject(job);
        } else {
          progress.textContent = `${job.stage} · versi ${job.current} dari ${job.total}`;
        }
        if (!inProgress(job)) return;
      }
      await new Promise(resolve => setTimeout(resolve, 2500));
    }
    throw new Error('Pemantauan berakhir. Buka proyek dari perpustakaan untuk melanjutkan.');
  } finally {
    isWatching = false;
    fields.disabled = !engineReady;
    progressBar.hidden = true;
  }
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (isWatching) return;
  const data = Object.fromEntries(new FormData(form));
  if (data.workflow === 'quick') data.voice = 'instrumental';
  delete data.workflow;
  data.lyrics = data.voice === 'instrumental' ? '' : data.lyrics;
  data.versions = data.voice === 'both' ? 2 : Number(data.versions);
  data.profile ??= data.voice === 'instrumental' || !plannerReady ? 'direct' : 'planned';
  if (data.mode === 'custom') data.duration = Number(data.duration);
  if (data.bpm) data.bpm = Number(data.bpm);
  else delete data.bpm;
  if (!data.key) delete data.key;
  if (!data.meter) delete data.meter;
  if (revisionId) data.parentId = revisionId;
  output.hidden = false;
  progress.textContent = 'Menyiapkan mesin musik…';
  progressBar.hidden = false;
  fields.disabled = true;
  try {
    const job = await request('/jobs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
    await watch(job.id);
    await showLibrary();
  } catch (error) {
    progress.textContent = error.message;
  } finally {
    fields.disabled = !engineReady;
    progressBar.hidden = true;
  }
});

async function connect() {
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname)) {
    availability.textContent = 'Audisi tersedia di web. Produksi dan proyek tersimpan di Studio pada PC.';
    if (/Windows/.test(navigator.userAgent)) {
      const link = document.createElement('a');
      link.href = 'http://127.0.0.1:3231/buat-musik/';
      link.textContent = 'Buka Studio di PC';
      link.className = 'workspace-secondary';
      availability.append(' ', link);
    }
    return;
  }
  try {
    const engine = await request('/status');
    if (!engine.ready) throw new Error('Mesin ACE-Step belum siap di PC ini.');
    engineReady = true;
    for (const name of engine.genres ?? []) {
      if (name !== 'Custom Genre') genre.add(new Option(name, name));
    }
    plannerReady = Boolean(engine.plannerReady);
    profile.querySelector('[value="planned"]').disabled = !plannerReady;
    if (plannerReady) profile.value = 'planned';
    fields.disabled = false;
    availability.textContent = 'ACE-Step siap. F01 dan M01 memilih tipe vokal untuk render. Duet, penguncian identitas, lirik AI, dan revisi selektif belum tersedia.';
    document.querySelector('#maker-projects').hidden = false;
    updateMode();
    await showLibrary();
  } catch (error) {
    (engineReady ? projectStatus : availability).textContent = error.message;
  }
}

void connect();

async function showAuditions() {
  const benchmark = document.querySelector('#maker-benchmark');
  if (!benchmark || !['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname)) return;
  try {
    let tracks = [];
    for (const [route, label] of [['/v85', 'V8.5'], ['/v84', 'V8.4'], ['/v82', 'V8.2'], ['', 'V8.1']]) {
      const response = await fetch(`${endpoint}/auditions${route}`, { cache: 'no-store' });
      tracks = response.status === 404 ? [] : await json(response);
      if (!tracks.length) continue;
      benchmark.querySelector('h2').textContent = `Tak Lagi Kutunggu · Uji ${label}`;
      break;
    }
    if (!tracks.length) return;
    const container = benchmark.querySelector('#maker-benchmark-tracks');
    for (const track of tracks) showTrack(track, container);
    benchmark.hidden = false;
  } catch (error) {
    console.warn('Audisi lokal belum dapat ditampilkan:', error);
  }
}

void showAuditions();
