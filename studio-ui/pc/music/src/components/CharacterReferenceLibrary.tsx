import { useEffect, useRef, useState } from 'react';
import type { PrimaryArtistId } from '../director/vocalCasting';
import { loadVocalistArtwork, renderVocalistStage } from '../animation/vocalistStage';

const castOptions: Array<{ id: PrimaryArtistId; label: string }> = [
  { id: 'sidaps_male', label: 'Pria' },
  { id: 'sidaps_female', label: 'Wanita' },
  { id: 'sidaps_duet', label: 'Duet' },
];

export function CharacterReferenceLibrary() {
  const [cast, setCast] = useState<PrimaryArtistId>('sidaps_duet');
  const [playing, setPlaying] = useState(false);
  const [aspect, setAspect] = useState('video');
  const [error, setError] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    let ended = false;
    let frame = 0;
    const from = performance.now();
    const active = cast === 'sidaps_duet' ? 'both' : cast === 'sidaps_female' ? 'female' : 'male';
    const draw = (now: number) => {
      if (ended) return;
      const time = playing ? (now - from) / 1000 : 0;
      const pulse = playing ? Math.pow(Math.max(0, Math.sin(time * 8.8)), 1.6) : 0;
      renderVocalistStage(ctx, canvas.width, canvas.height, time, cast, active, {
        openness: pulse * 0.72, widthFactor: 0.6, roundness: 0.15,
      }, pulse);
      if (playing) frame = requestAnimationFrame(draw);
    };
    loadVocalistArtwork().then(() => draw(performance.now())).catch(() => {
      if (!ended) setError(true);
    });
    return () => {
      ended = true;
      cancelAnimationFrame(frame);
    };
  }, [aspect, cast, playing]);

  const vertical = aspect === 'shorts';
  return (
    <section aria-labelledby="vocalist-heading" className="mx-auto max-w-5xl space-y-4">
      <div>
        <h1 id="vocalist-heading" className="text-3xl font-bold text-[#F3FBF7]">Vokalis SIDAPS</h1>
        <p className="mt-2 text-sm text-[#ACC5BC]">Karakter utama untuk video musik baru. Lihat contoh gerak dan framing sebelum memilih vokalis pada proyekmu.</p>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-sm">Vokalis
          <select value={cast} onChange={(event) => setCast(event.target.value as PrimaryArtistId)} className="min-h-11 rounded-lg border border-white/15 bg-[#142820] px-3">
            {castOptions.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm">Format
          <select value={aspect} onChange={(event) => setAspect(event.target.value)} className="min-h-11 rounded-lg border border-white/15 bg-[#142820] px-3">
            <option value="video">Video 16:9</option>
            <option value="shorts">Shorts 9:16</option>
          </select>
        </label>
        <button type="button" onClick={() => setPlaying((value) => !value)} disabled={error} className="min-h-11 rounded-lg bg-[#A3F1CB] px-4 text-sm font-semibold text-[#10271E]">
          {playing ? 'Jeda animasi' : 'Putar animasi'}
        </button>
      </div>
      {error && <p role="alert" className="text-sm text-[#FFB4AF]">Gambar vokalis gagal dimuat. Muat ulang halaman untuk mencoba lagi.</p>}
      <canvas ref={canvasRef} width={vertical ? 405 : 960} height={vertical ? 720 : 540} className={`block w-full rounded-xl border border-white/15 bg-[#101B21] ${vertical ? 'max-w-[405px]' : 'max-w-[960px]'}`} aria-label="Pratinjau animasi vokalis SIDAPS" />
      <p className="text-sm text-[#ACC5BC]">Pratinjau ini tanpa audio. Pada proyek, gerakan bibir mengikuti timing vokal dan lirik yang tersedia.</p>
    </section>
  );
}
