import express from 'express';
import { spawn } from 'node:child_process';
import { randomInt, randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, rename, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assessEnding, assessLyrics, estimateLyrics } from './musicQuality';
import { directMusic, maxMusicDirection, maxMusicLyrics, type MusicPreferences, type Voice } from './musicDirection';
import { genreDirection, musicGenres } from './musicGenres';
import { analyzeWaveform } from './musicAudioAnalysis';
import { loadProject, projectIds, projectIdPattern, saveProject } from './musicProjects';

const absolute = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const lab = absolute('../../v7-voice-lab/');
const synth = join(lab, 'engine', 'ace-synth.exe');
const models = join(lab, 'models');
const plannerDir = absolute('../../v8-phase0/');
const planner = join(plannerDir, 'engine', 'ace-lm.exe');
const plannerModels = join(plannerDir, 'models');
const plannerModel = 'acestep-5Hz-lm-0.6B-Q8_0.gguf';
const plannerReady = () => existsSync(planner) && existsSync(join(plannerModels, plannerModel));
const ffmpeg = process.env.FFMPEG_BIN || absolute('../../ffmpeg-tools/ffmpeg-installer-win32-x64-4.1.0/package/ffmpeg.exe');
const ffprobe = process.env.FFPROBE_BIN || absolute('../../ffmpeg-tools/ffprobe-installer-win32-x64-5.1.0/package/ffprobe.exe');
const asr = absolute('../../v6-models/whisper/Release/whisper-cli.exe');
const asrModels = [
  absolute('../../v81/asr-model/ggml-small-q5_1.bin'),
  absolute('../../v6-models/verified/ggml-base-q5_1.bin'),
];
const data = absolute('../runtime_data/music-maker/');
const exportsDir = absolute('../../../outputs/');
const benchmarkName = 'SIDAPS-V8.1-Tak-Lagi-Kutunggu';
const benchmarkReport = join(exportsDir, benchmarkName + '.json');
const directedBenchmarks = new Map([
  ['v82', 'SIDAPS-V8.2-Tak-Lagi-Kutunggu'],
  ['v84', 'SIDAPS-V8.4-Tak-Lagi-Kutunggu'],
  ['v85', 'SIDAPS-V8.5-Tak-Lagi-Kutunggu'],
]);
const model = 'acestep-v15-turbo-Q4_K_M.gguf';
const rawFormat = 'wav32';
const requiredFiles = [synth, ffmpeg, ffprobe, join(models, model), join(models, 'vae-BF16.gguf'),
  join(models, 'Qwen3-Embedding-0.6B-Q8_0.gguf')];
type Mode = 'full' | 'audition' | 'custom';
type RequestData = { title: string; lyrics: string; description: string; voice: Voice | 'both'; mode: Mode; duration: number;
  versions: number; profile: 'direct' | 'planned'; preferences: MusicPreferences; parentId?: string };
type Track = { title: string; voice: Voice; number: number; url: string; wavUrl: string; lyricsUrl: string; duration: number;
  requestedDuration: number; loudness: number; truePeak: number; quality: ReturnType<typeof assessLyrics> | null;
  ending: ReturnType<typeof assessEnding>; style: { name: string; bpm?: number; keyscale?: string };
  technical?: Awaited<ReturnType<typeof analyzeWaveform>>; scoreUrl?: string };
type Job = { id: string; status: 'queued' | 'running' | 'done' | 'review' | 'failed'; current: number; total: number; stage: string; tracks: Track[]; error?: string; input?: RequestData; createdAt?: string;
  approved?: { number: number; at: string }; };

function validation(body: unknown): RequestData | null {
  if (!body || typeof body !== 'object') return null;
  const { title, lyrics, description, voice, mode = 'full', duration: custom, versions = 2, profile = 'direct',
    genre, language, bpm, key, meter, parentId } = body as Record<string, unknown>;
  if (typeof lyrics !== 'string' || (voice !== 'instrumental' && !lyrics.trim()) || lyrics.length > maxMusicLyrics ||
      typeof description !== 'string' || !description.trim() || description.length > maxMusicDirection ||
      (title !== undefined && (typeof title !== 'string' || title.length > 90)) ||
      (voice !== 'F01' && voice !== 'M01' && voice !== 'both' && voice !== 'instrumental') ||
      (mode !== 'full' && mode !== 'audition' && mode !== 'custom') ||
      (profile !== 'direct' && profile !== 'planned') ||
      (versions !== 1 && versions !== 2) ||
      (genre !== undefined && (typeof genre !== 'string' || !genreDirection(genre))) ||
      (language !== undefined && !['id', 'ms', 'min', 'en'].some(value => value === language)) ||
      (bpm !== undefined && (typeof bpm !== 'number' || !Number.isInteger(bpm) || bpm < 40 || bpm > 220)) ||
      (key !== undefined && (typeof key !== 'string' || !/^[A-G][#b]? (?:major|minor)$/.test(key))) ||
      (meter !== undefined && !['2', '3', '4', '6'].some(value => value === meter)) ||
      (parentId !== undefined && (typeof parentId !== 'string' || !projectIdPattern.test(parentId)))) return null;
  if (voice === 'instrumental' && lyrics.trim()) return null;
  const duration = mode === 'full' ? 240 : mode === 'audition' ? 50 : custom;
  if (typeof duration !== 'number' || !Number.isInteger(duration) || duration < 30 || duration > 300) return null;
  return { title: typeof title === 'string' && title.trim() ? title.trim() : 'Lagu baru', lyrics,
    description: description.trim(), voice, mode, duration, versions: voice === 'both' ? 2 : versions, profile,
    preferences: { genre: genre as MusicPreferences['genre'], language: language as MusicPreferences['language'],
      bpm: bpm as MusicPreferences['bpm'], key: key as MusicPreferences['key'], meter: meter as MusicPreferences['meter'] },
    parentId: parentId as string | undefined };
}

async function run(program: string, args: string[], { log, timeout = 8 * 60_000 }: { log?: string; timeout?: number } = {}) {
  return new Promise<{ stdout: string; stderr: string }>((resolve, reject) => {
    const child = spawn(program, args, { cwd: lab, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    const deadline = setTimeout(() => child.kill(), timeout);
    child.stdout.on('data', (chunk) => { stdout = (stdout + chunk).slice(-64_000); });
    child.stderr.on('data', (chunk) => { stderr = (stderr + chunk).slice(-64_000); });
    child.once('error', (error) => { clearTimeout(deadline); reject(error); });
    child.once('close', async (code) => {
      clearTimeout(deadline);
      try {
        if (log) await writeFile(log, stdout + '\n' + stderr);
        if (code === 0) resolve({ stdout, stderr });
        else reject(new Error(stderr.slice(-5000) || `Proses berhenti (${code}).`));
      } catch (error) { reject(error); }
    });
  });
}

async function audioDuration(file: string) {
  const { stdout } = await run(ffprobe, ['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=duration',
    '-of', 'default=noprint_wrappers=1:nokey=1', file]);
  return Number(stdout.trim());
}

async function audioLevels(file: string) {
  const { stderr } = await run(ffmpeg, ['-nostdin', '-hide_banner', '-nostats', '-xerror', '-i', file,
    '-af', 'ebur128=peak=true', '-f', 'null', '-']);
  const summary = stderr.slice(stderr.lastIndexOf('Summary:'));
  const loudness = Number(/\bI:\s+(-?[\d.]+) LUFS/.exec(summary)?.[1]);
  const truePeak = Number(/\bPeak:\s+(-?[\d.]+) dBFS/.exec(summary)?.[1]);
  if (!Number.isFinite(loudness) || loudness < -48 || !Number.isFinite(truePeak)) {
    throw new Error('Audio tidak mencapai tingkat sinyal yang cukup.');
  }
  return { loudness, truePeak };
}

async function renderOne(job: Job, number: number, input: RequestData, voice: Voice, seed: number) {
  const id = job.id;
  const path = join(data, id, String(number));
  await mkdir(path, { recursive: true });
  const direction = directMusic(voice === 'instrumental' ? '[Instrumental]' : input.lyrics,
    input.description, voice, input.duration, input.preferences);
  const planFile = join(path, 'production.json');
  await writeFile(planFile, JSON.stringify(direction, null, 2), { flag: 'wx' });
  let configuration: Record<string, unknown> = {
    task_type: 'text2music', synth_model: model, output_format: rawFormat,
    caption: direction.caption, lyrics: direction.lyrics, duration: direction.duration,
    vocal_language: direction.vocal_language, timesignature: direction.timesignature,
    bpm: direction.bpm, keyscale: direction.keyscale,
    inference_steps: 8, guidance_scale: 1, shift: 3, seed,
  };
  await writeFile(join(path, 'lyrics.txt'), input.lyrics, { flag: 'wx' });
  if (input.profile === 'planned') {
    job.stage = 'Menyusun musik dengan perencana 5 Hz';
    const planPath = join(path, 'plan.json');
    await writeFile(planPath, JSON.stringify({
      ...configuration, lm_model: plannerModel, lm_mode: 'generate', use_cot_caption: false,
    }, null, 2));
    await run(planner, ['--models', plannerModels, '--device', 'Vulkan0', '--max-seq', '4096',
      '--request', planPath], { log: join(path, 'planner.log') });
    const planned = JSON.parse(await readFile(join(path, 'plan0.json'), 'utf8'));
    const codes = typeof planned.audio_codes === 'string' && /^\d+(?:,\d+)*$/.test(planned.audio_codes);
    const keepsStyle = (!direction.bpm || planned.bpm === direction.bpm) &&
      (!direction.keyscale || planned.keyscale === direction.keyscale) &&
      planned.timesignature === direction.timesignature;
    if (planned.lyrics !== direction.lyrics || planned.caption !== direction.caption ||
        planned.duration !== input.duration || !codes || !keepsStyle) {
      throw new Error('Perencana gagal mempertahankan lirik, durasi, atau gaya musik.');
    }
    const plannedDuration = planned.audio_codes.split(',').length / 5;
    if (Math.abs(plannedDuration - input.duration) > 1) {
      throw new Error(`DURATION: Perencana menghasilkan ${plannedDuration.toFixed(1)} detik. Target ${input.duration} detik.`);
    }
    configuration = { ...configuration, ...planned, seed, synth_model: model, output_format: rawFormat };
  }
  async function synthesize(device: 'Vulkan0' | 'CPU') {
    job.stage = device === 'CPU' ? 'Merender ulang dengan CPU' : 'Merender audio dengan ACE-Step';
    const attempt = join(path, device);
    await mkdir(attempt);
    const request = join(attempt, 'input.json');
    await writeFile(request, JSON.stringify(configuration, null, 2));
    await run(synth, ['--models', models, '--device', device, '--request', request, '--vae-chunk', '256',
      '--vae-overlap', '32'], { log: join(attempt, 'inference.log'), timeout: (device === 'CPU' ? 40 : 15) * 60_000 });
    const candidates = (await readdir(attempt)).filter((name) => /^input.*\.wav$/i.test(name));
    if (candidates.length !== 1) throw new Error('Mesin tidak menghasilkan satu rekaman yang valid.');
    return join(attempt, candidates[0]);
  }
  let rendered: string;
  try { rendered = await synthesize('Vulkan0'); }
  catch (error) { console.warn('ACE-Step Vulkan gagal, mencoba CPU:', error); rendered = await synthesize('CPU'); }
  job.stage = 'Memeriksa durasi dan menyiapkan master';
  const wav = join(path, 'raw.wav');
  await rename(rendered, wav);
  const rawDuration = await audioDuration(wav);
  if (!Number.isFinite(rawDuration) || Math.abs(rawDuration - input.duration) > 1) {
    throw new Error(`DURATION: Mesin menghasilkan ${Number.isFinite(rawDuration) ? rawDuration.toFixed(1) : 'durasi tak terbaca'} detik. Target ${input.duration} detik.`);
  }
  const mix = wav;
  job.stage = 'Menyiapkan master';
  const levels = await audioLevels(mix);
  const gain = Math.min(-16 - levels.loudness, -2.5 - levels.truePeak, 6);
  const master = join(path, 'master.wav');
  await run(ffmpeg, ['-nostdin', '-v', 'error', '-xerror', '-i', mix,
    '-af', `volume=${gain.toFixed(2)}dB`, '-c:a', 'pcm_s24le', master]);
  const output = join(path, 'track.mp3');
  await run(ffmpeg, ['-nostdin', '-v', 'error', '-xerror', '-i', master, '-c:a', 'libmp3lame', '-b:a', '256k', output]);
  const finalLevels = await audioLevels(output);
  const duration = await audioDuration(output);
  if (!Number.isFinite(duration) || Math.abs(duration - input.duration) > 1 || (await stat(output)).size < 30_000) {
    throw new Error('DURATION: Durasi MP3 hasil ekspor tidak memenuhi target.');
  }
  let quality: ReturnType<typeof assessLyrics> | null = null;
  let ending: ReturnType<typeof assessEnding> = null;
  const asrModel = asrModels.find(existsSync);
  if (voice !== 'instrumental' && asrModel && existsSync(asr)) {
    job.stage = 'Mencocokkan lirik dengan transkripsi audio';
    try {
      const mono = join(path, 'asr-input.wav');
      const transcript = join(path, 'transcript');
      await run(ffmpeg, ['-nostdin', '-v', 'error', '-xerror', '-i', master, '-ac', '1', '-ar', '16000', mono]);
      await run(asr, ['-m', asrModel, '-l', input.preferences.language === 'min' ? 'auto' : input.preferences.language ?? 'id', '-t', '4', '-f', mono, '-oj', '-of', transcript, '-np']);
      const read = JSON.parse(await readFile(transcript + '.json', 'utf8'));
      const segments: { text: string; offsets: { from: number } }[] = read.transcription;
      quality = assessLyrics(input.lyrics, segments.map((segment) => segment.text).join(' '));
      const plannedCoda = direction.timeline.at(-1);
      const window = plannedCoda ? Math.max(22, input.duration - plannedCoda.start + 4) : 22;
      ending = assessEnding(input.lyrics, segments
        .filter((segment) => segment.offsets.from >= (rawDuration - window) * 1000)
        .map((segment) => segment.text).join(' '));
    } catch (error) { console.warn('Pemeriksaan lirik tidak selesai:', error); }
  }
  const url = `/api/music-maker/jobs/${id}/audio/${number}`;
  job.stage = 'Mengukur sinyal dan memeriksa hasil ekspor';
  const technical = await analyzeWaveform(ffmpeg, output, duration);
  const track = { title: input.title, voice, number, url, wavUrl: url + '/wav', lyricsUrl: url + '/lyrics',
    duration, requestedDuration: input.duration, ...finalLevels, quality, ending, technical,
    style: { name: direction.style.name, bpm: direction.bpm, keyscale: direction.keyscale } };
  await writeFile(join(path, 'result.json'), JSON.stringify({
    ...track, model, seed, conditioning: 'none', rawDuration, mixLevels: levels, gain,
    mixMode: 'native-arrangement',
    planner: input.profile === 'planned' ? plannerModel : null, asrModel: voice === 'instrumental' ? null : asrModel?.split(/[\\/]/).at(-1) ?? null,
  }, null, 2));
  return track;
}

export function createMusicMaker() {
  const router = express.Router();
  const jobs = new Map<string, Job>();
  let active = false;
  const queue: { job: Job; input: RequestData; stored: boolean }[] = [];
  const isReady = () => requiredFiles.every(existsSync);
  const changes = new Set<string>();
  const lookup = async (id: string): Promise<Job | null> => {
    if (!projectIdPattern.test(id)) return null;
    const running = jobs.get(id);
    if (running) return running;
    const saved = await loadProject<Job>(data, id);
    if (saved) {
      return saved.status === 'running' || saved.status === 'queued'
        ? { ...saved, status: 'failed', stage: 'Terhenti', error: 'Studio berhenti saat produksi. Versi yang sudah selesai tetap tersedia.' }
        : saved;
    }
    const tracks: Track[] = [];
    for (const number of ['1', '2']) {
      try {
        const result = JSON.parse(await readFile(join(data, id, number, 'result.json'), 'utf8')) as Track;
        if (result.url === `/api/music-maker/jobs/${id}/audio/${number}`) tracks.push(result);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      }
    }
    return tracks.length ? { id, status: 'review', current: tracks.length, total: tracks.length, stage: 'Arsip lokal', tracks } : null;
  };
  router.use((req, res, next) => {
    const allowed = ['127.0.0.1', '::ffff:127.0.0.1', '::1'];
    const names = ['localhost', '127.0.0.1', '[::1]'];
    const remote = req.socket.remoteAddress || '';
    if (!allowed.includes(remote) || !names.includes(req.hostname) ||
        req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for']) {
      res.sendStatus(404);
      return;
    }
    if (req.method === 'POST' && (req.header('Sec-Fetch-Site') === 'cross-site' ||
        (req.header('Origin') && req.header('Origin') !== `http://${req.header('Host')}`))) {
      res.sendStatus(403);
      return;
    }
    res.setHeader('Cache-Control', 'private, no-store');
    next();
  });
  router.get('/status', (_req, res) => res.json({ ready: isReady(), model, plannerReady: plannerReady(), conditioning: 'none', genres: musicGenres,
    features: { instrumental: true, lockedVoices: false, duet: false, selectiveRevision: false, extend: false } }));
  router.get('/auditions', (_req, res) => {
    if (!existsSync(benchmarkReport)) return void res.json([]);
    res.sendFile(benchmarkReport);
  });
  router.get('/auditions/:version', (req, res) => {
    const directedBenchmark = directedBenchmarks.get(req.params.version);
    if (!directedBenchmark) return void res.sendStatus(404);
    const report = join(exportsDir, directedBenchmark + '.json');
    if (!existsSync(report)) return void res.json([]);
    res.sendFile(report);
  });
  router.get('/auditions/:version/:voice/:format', (req, res) => {
    const { version, voice, format } = req.params;
    const directedBenchmark = directedBenchmarks.get(version);
    if (!directedBenchmark || (voice !== 'F01' && voice !== 'M01')) return void res.sendStatus(404);
    const files: Record<string, string> = {
      txt: directedBenchmark + '.txt', mp3: `${directedBenchmark}-${voice}.mp3`,
      wav: `${directedBenchmark}-${voice}.wav`, raw: `${directedBenchmark}-${voice}-Raw.wav`,
    };
    if (version === 'v85') files.midi = `${directedBenchmark}-${voice}.mid`;
    if (!Object.hasOwn(files, format)) return void res.sendStatus(404);
    res.sendFile(join(exportsDir, files[format]));
  });
  router.get('/auditions/:voice/:format', (req, res) => {
    const { voice, format } = req.params;
    if ((voice !== 'F01' && voice !== 'M01') || (format !== 'mp3' && format !== 'wav' && format !== 'txt')) {
      return void res.sendStatus(404);
    }
    const name = format === 'txt' ? benchmarkName + '.txt' : `${benchmarkName}-${voice}.${format}`;
    res.sendFile(join(exportsDir, name));
  });
  function startNext() {
    if (active || !queue[0]?.stored) return;
    const { job, input } = queue.shift()!;
    active = true;
    job.status = 'running';
    job.stage = 'Menyiapkan mesin';
    void (async () => {
      try {
        await saveProject(data, job);
        const voice = input.voice;
        const selected: Voice[] = voice === 'both' ? ['F01', 'M01'] : Array.from({ length: input.versions }, () => voice);
        const seed = randomInt(1, 2_147_483_000);
        for (const [index, selectedVoice] of selected.entries()) {
          job.current = index + 1;
          job.tracks.push(await renderOne(job, job.current, input, selectedVoice, seed + (voice === 'both' ? 0 : index)));
          await saveProject(data, job);
        }
        job.status = 'review';
        job.stage = 'Menunggu uji dengar dan persetujuan';
      } catch (error) {
        console.error('Gagal membuat musik:', error);
        job.status = 'failed';
        const message = error instanceof Error && error.message.startsWith('DURATION: ')
          ? error.message.slice(10) : 'Mesin gagal membuat musik.';
        job.error = job.tracks.length ? message + ' Versi pertama masih bisa diputar.' : message;
      } finally {
        try {
          await saveProject(data, job);
          jobs.delete(job.id);
        } catch (error) {
          console.error('Gagal menyimpan proyek:', error);
        } finally {
          active = false;
          startNext();
        }
      }
    })();
  }

  router.post('/jobs', express.json({ limit: '32kb' }), async (req, res, next) => {
    try {
      const input = validation(req.body);
      if (!input) return void res.status(400).json({ error: 'Periksa lirik, deskripsi, serta pengaturan produksi.' });
      const fit = estimateLyrics(input.lyrics);
      if (input.voice !== 'instrumental' && (!fit.count || fit.minimumSeconds > input.duration)) {
        const error = fit.count ? `Lirik terlalu padat. Pilih durasi setidaknya ${fit.minimumSeconds} detik atau ringkas lirik.`
          : 'Lirik belum berisi kata untuk dinyanyikan.';
        return void res.status(400).json({ error });
      }
      if (!isReady()) return void res.status(503).json({ error: 'Mesin lokal belum lengkap.' });
      if (input.profile === 'planned' && !plannerReady()) {
        return void res.status(503).json({ error: 'Perencana 5 Hz belum terpasang.' });
      }
      if (input.parentId && !await lookup(input.parentId)) return void res.status(404).json({ error: 'Proyek asal tidak ditemukan.' });
      if (queue.length >= 2) return void res.status(409).json({ error: 'Antrean penuh. Tunggu salah satu pekerjaan selesai.' });

      const id = randomUUID();
      const job: Job = { id, status: 'queued', current: 1, total: input.versions, stage: 'Menunggu giliran', tracks: [],
        input, createdAt: new Date().toISOString() };
      const entry = { job, input, stored: false };
      jobs.set(id, job);
      queue.push(entry);
      try {
        await saveProject(data, job);
        entry.stored = true;
      } catch (error) {
        queue.splice(queue.indexOf(entry), 1);
        jobs.delete(id);
        throw error;
      } finally {
        startNext();
      }
      res.status(202).json({ id });
    } catch (error) { next(error); }
  });
  router.get('/projects', async (_req, res, next) => {
    try {
      const projects = await Promise.all((await projectIds(data)).map(lookup));
      res.json(projects.filter((project): project is Job => project !== null)
        .sort((left, right) => (right.createdAt ?? '').localeCompare(left.createdAt ?? ''))
        .map(({ id, input, tracks, status, approved }) => ({ id, title: input?.title ?? tracks[0]?.title ?? 'Proyek',
          versions: tracks.length, status, approved })));
    } catch (error) { next(error); }
  });
  router.get('/jobs/:id', async (req, res, next) => {
    try {
      const job = await lookup(req.params.id);
      if (job) res.json(job);
      else res.status(404).json({ error: 'Proyek tidak ditemukan.' });
    } catch (error) { next(error); }
  });
  router.post('/jobs/:id/approve', express.json({ limit: '1kb' }), async (req, res, next) => {
    const id = req.params.id;
    if (changes.has(id)) return void res.status(409).json({ error: 'Persetujuan sedang disimpan.' });
    changes.add(id);
    try {
      const job = await lookup(id);
      const track = job?.tracks.find(candidate => candidate.number === req.body?.number);
      if (!job || !track || req.body?.confirmed !== true) return void res.status(400).json({ error: 'Pilih versi setelah uji dengar.' });
      if (job.status === 'running' || job.status === 'queued') return void res.status(409).json({ error: 'Tunggu render selesai.' });
      if (track.technical && (track.truePeak >= 0 || track.technical.durationDifference > 0.5)) {
        return void res.status(409).json({ error: 'Hasil ekspor belum lolos pemeriksaan teknis.' });
      }
      job.approved = { number: track.number, at: new Date().toISOString() };
      await saveProject(data, job);
      res.json(job);
    } catch (error) { next(error); }
    finally { changes.delete(id); }
  });
  router.get('/jobs/:id/audio/:number/:format?', async (req, res, next) => {
    try {
      const { id, number, format } = req.params;
      const job = await lookup(id);
      const track = job?.tracks.find(candidate => String(candidate.number) === number);
      if (!track || (format === 'approved' && job?.approved?.number !== track.number)) return void res.sendStatus(404);
      const file = format === 'wav' ? 'master.wav' : format === 'lyrics' ? 'lyrics.txt' :
        format === 'midi' ? 'arrangement/iringan.mid' : !format || format === 'approved' ? 'track.mp3' : null;
      if (!file) return void res.sendStatus(404);
      res.sendFile(join(data, id, number, file));
    } catch (error) { next(error); }
  });
  return router;
}
