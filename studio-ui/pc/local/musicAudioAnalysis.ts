import { spawn } from 'node:child_process';

export async function analyzeWaveform(ffmpeg: string, file: string, duration: number) {
  const samples = await new Promise<Buffer>((resolve, reject) => {
    const child = spawn(ffmpeg, ['-nostdin', '-v', 'error', '-xerror', '-i', file,
      '-vn', '-ac', '1', '-ar', '2000', '-f', 's16le', 'pipe:1'],
    { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    const chunks: Buffer[] = [];
    const deadline = setTimeout(() => child.kill(), 60_000);
    child.stdout.on('data', (chunk: Buffer) => chunks.push(chunk));
    child.stderr.resume();
    child.once('error', error => { clearTimeout(deadline); reject(error); });
    child.once('close', code => {
      clearTimeout(deadline);
      if (code === 0) resolve(Buffer.concat(chunks));
      else reject(new Error('Analisis gelombang audio gagal.'));
    });
  });
  const count = Math.floor(samples.length / 2);
  if (!count) throw new Error('Audio tidak berisi sampel untuk diperiksa.');
  const bins = Array<number>(96).fill(0);
  let signal = 0;
  let tail = 0;
  const tailCount = Math.min(count, 400);
  for (let index = 0; index < count; index++) {
    const value = samples.readInt16LE(index * 2) / 32768;
    const bin = Math.min(95, Math.floor(index * 96 / count));
    bins[bin] = Math.max(bins[bin], Math.abs(value));
    signal += value * value;
    if (index >= count - tailCount) tail += value * value;
  }
  const decibels = (power: number) => Math.max(-120, Math.round(10 * Math.log10(power) * 10) / 10);
  return {
    waveform: bins.map(value => Math.round(value * 1000) / 1000),
    rmsDb: decibels(signal / count),
    tailRmsDb: decibels(tail / tailCount),
    decodedSeconds: Math.round(count / 2000 * 1000) / 1000,
    durationDifference: Math.round(Math.abs(count / 2000 - duration) * 1000) / 1000,
  };
}
