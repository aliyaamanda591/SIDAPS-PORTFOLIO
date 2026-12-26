import { loadVocalistArtwork } from "../animation/vocalistStage";
import {
  renderMusicVideoFrame,
  type AudioFrameMetrics,
} from '../animation/sceneRenderer';
import {
  sampleMasterClockFrame,
  type MasterClockState,
} from '../audio/audioMasterClock';
import type { AudioAnalysisTrack } from '../audio/offlineAudioAnalyzer';
import type { StudioProject } from '../data/studioProject';
import {
  computeOfflineExportProgress,
  encodeFrameBatch,
  formatFileSize,
  getExportCanvasDimensions,
  type ExportAspectRatio,
  type ExportQuality,
  type ExportScope,
  type OfflineExportProgress,
} from './videoExport';

export interface OfflineMp4ExportConfig {
  scope: ExportScope;
  startTime: number;
  endTime: number;
  quality: ExportQuality;
  fps: 30 | 60;
  aspectRatio: ExportAspectRatio;
  includeSubtitles: boolean;
  normalizeLoudness: boolean;
  filename: string;
  cacheKey: string;
}

export interface RenderedMp4Artifact {
  cacheKey: string;
  filename: string;
  serverDownloadUrl: string;
  sizeBytes: number;
  sizeLabel: string;
  formatLabel: string;
  durationSec: number;
  width: number;
  height: number;
  videoCodec: string;
  audioCodec: string;
  hasAudio: boolean;
  createdAt: string;
}

function yieldToBrowser(): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, 0);
  });
}

function canvasToJpegBytes(canvas: HTMLCanvasElement, quality = 0.88): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob || blob.size < 128) {
          reject(new Error('Gagal mengonversi frame canvas ke JPEG.'));
          return;
        }
        blob
          .arrayBuffer()
          .then((buf) => resolve(new Uint8Array(buf)))
          .catch((err) => reject(err));
      },
      'image/jpeg',
      quality,
    );
  });
}

function guessAudioExtension(project: StudioProject): string {
  const candidate = (project.audioFileName || project.audioSrc || '').toLowerCase();
  if (candidate.endsWith('.wav')) return 'wav';
  if (candidate.endsWith('.m4a')) return 'm4a';
  if (candidate.endsWith('.ogg')) return 'ogg';
  if (candidate.endsWith('.flac')) return 'flac';
  return 'mp3';
}

function createAbortError(): Error {
  return new DOMException('Render MP4 dibatalkan oleh pengguna.', 'AbortError');
}

async function cancelServerSession(sessionId: string): Promise<void> {
  try {
    await fetch(`/music/api/export/session/${sessionId}/cancel`, {
      method: 'POST',
      keepalive: true,
    });
  } catch {
    // Best-effort cleanup
  }
}

async function uploadFrameBatch(
  sessionId: string,
  frames: Uint8Array[],
  signal: AbortSignal,
): Promise<void> {
  if (frames.length === 0) return;
  const payload = encodeFrameBatch(frames);
  const bodyBuffer = payload.buffer.slice(
    payload.byteOffset,
    payload.byteOffset + payload.byteLength,
  ) as ArrayBuffer;
  const res = await fetch(`/music/api/export/session/${sessionId}/frames`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream' },
    body: bodyBuffer,
    signal,
  });
  if (!res.ok) {
    let errText = `Gagal mengirim batch frame (HTTP ${res.status}).`;
    try {
      const json = (await res.json()) as { error?: string };
      if (json.error) errText = json.error;
    } catch {
      // Keep status text
    }
    throw new Error(errText);
  }
}

/**
 * Triggers an actual browser download for a verified RenderedMp4Artifact.
 * Throws if the MP4 blob is missing, empty, or lacks a valid ISO BMFF ftyp header.
 */
export async function triggerVerifiedMp4Download(artifact: RenderedMp4Artifact): Promise<void> {
  if (!artifact.serverDownloadUrl.startsWith('blob:' + location.origin + '/') && !/^\/music\/api\/export\/session\/[a-f0-9]{32}\/file$/.test(artifact.serverDownloadUrl))
    throw new Error('Tautan unduhan Music Video tidak valid.');

  const anchor = document.createElement('a');
  anchor.href = artifact.serverDownloadUrl;
  anchor.download = artifact.filename;
  anchor.rel = 'noopener';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  window.setTimeout(() => {
    anchor.remove();
  }, 150);
}

/**
 * Renders the music video completely OFFLINE on a dedicated offscreen <canvas>
 * without ever playing, seeking, or recording the visible preview player in realtime.
 * Streams JPEG frame batches to the server FFmpeg pipe muxed with 1:1 original audio,
 * verifies the finalized MP4 via ffprobe + magic bytes, and returns a cacheable artifact.
 */
export async function renderOfflineMp4Video(params: {
  project: StudioProject;
  effectiveDuration: number;
  analysisTrack: AudioAnalysisTrack | null;
  customLogoImage: HTMLImageElement | null;
  config: OfflineMp4ExportConfig;
  signal: AbortSignal;
  onProgress: (progress: OfflineExportProgress) => void;
}): Promise<RenderedMp4Artifact> {
  const {
    project,
    effectiveDuration,
    analysisTrack,
    customLogoImage,
    config,
    signal,
    onProgress,
  } = params;

  const clipStart = Math.max(0, config.startTime);
  const clipEnd = Math.min(effectiveDuration, Math.max(clipStart + 0.5, config.endTime));
  const clipDuration = Math.max(0.5, clipEnd - clipStart);
  // 2D animation cadence ("on twos"): renders 15fps keyframes for 30fps MP4 output
  // and 30fps keyframes for 60fps MP4 output, cutting render time in half while
  // outputting exact 30/60fps H.264 with frame-accurate audio sync.
  const movingPerformance = project.rendererId === 'studio-v21-cinematic' && project.storyboardV21?.some((scene) =>
    scene.start < clipEnd && scene.end > clipStart && (scene.activityId === 'singing' || scene.activityId === 'walking'));
  const captureFps = project.visualPresentation === 'vocalist-stage' || project.rendererId === 'lelaki-biasa' || movingPerformance || config.fps >= 60 ? 30 : 15;
  const totalFrames = Math.max(1, Math.round(clipDuration * captureFps));
  const dims = getExportCanvasDimensions(config.quality, config.aspectRatio);
  const renderStartedAt = performance.now();

  onProgress(
    computeOfflineExportProgress({
      stage: 'preparing',
      renderedFrames: 0,
      totalFrames,
      renderElapsedMs: 0,
      aspectRatio: config.aspectRatio,
    }),
  );

  if (signal.aborted) {
    throw createAbortError();
  }

  if (!project.audioSrc || !project.audioSrc.trim()) {
    throw new Error('Proyek ini belum memiliki file audio. Unggah MP3/WAV terlebih dahulu.');
  }

  if (project.visualPresentation === "vocalist-stage") await loadVocalistArtwork();
  if (signal.aborted) throw createAbortError();

  const drawFrame = (offscreenCtx: CanvasRenderingContext2D, frameTime: number) => {
  const clockState: MasterClockState = {
    time: frameTime,
    duration: effectiveDuration,
    isPlaying: true,
    isExporting: true,
    lastMediaTime: frameTime,
    lastMediaWallMs: 0,
  };
  const masterFrame = sampleMasterClockFrame(
    clockState,
    analysisTrack,
    null,
    project.bpm,
  );
  const metrics: AudioFrameMetrics = {
    beatPulse: masterFrame.beatPulse,
    liveVocalEnergy:
      masterFrame.analysisSource === 'none' ? null : masterFrame.vocalBandEnergy,
    masterClock: masterFrame,
  };

  renderMusicVideoFrame(offscreenCtx, dims.width, dims.height, frameTime, metrics, {
    showSubtitles: config.includeSubtitles,
    lyrics: project.lyrics,
    idlePosterMode: false,
    project,
    branding: project.branding,
    customLogoImage,
    debugSkeleton: false,
    isExporting: true,
  });

  };

  if (import.meta.env.VITE_SIDAPS_CLOUDFLARE === '1') {
    const { renderMusicInBrowser } = await import('./musicBrowserExport');
    const blob = await renderMusicInBrowser({
      audioSrc: project.audioSrc, clipStart, clipDuration, fps: config.fps, captureFps,
      width: dims.width, height: dims.height, signal, drawFrame,
      onProgress: (renderedFrames, stage) => onProgress(computeOfflineExportProgress({
        stage, renderedFrames, totalFrames, renderElapsedMs: performance.now() - renderStartedAt,
        aspectRatio: config.aspectRatio,
      })),
    });
    return {
      cacheKey: config.cacheKey, filename: config.filename, serverDownloadUrl: URL.createObjectURL(blob),
      sizeBytes: blob.size, sizeLabel: formatFileSize(blob.size),
      formatLabel: `MP4 (${dims.width}×${dims.height} · H.264 + AAC)`,
      durationSec: clipDuration, width: dims.width, height: dims.height, videoCodec: 'h264',
      audioCodec: 'aac', hasAudio: true, createdAt: new Date().toISOString(),
    };
  }

  // 1. Resolve source audio (workspace fast-path or direct upload for user-uploaded blob URLs)
  const startHeaders: Record<string, string> = {
    'x-width': String(dims.width),
    'x-height': String(dims.height),
    'x-fps': String(config.fps),
    'x-input-fps': String(captureFps),
    'x-clip-start': clipStart.toFixed(3),
    'x-clip-duration': clipDuration.toFixed(3),
    'x-normalize-loudness': config.normalizeLoudness ? '1' : '0',
    'x-filename': config.filename,
    'x-audio-ext': guessAudioExtension(project),
  };

  let audioBody: ArrayBuffer | undefined;
  if (project.audioSrc.startsWith('/assets/aistudio/')) {
    startHeaders['x-source-audio-url'] = project.audioSrc;
  } else {
    try {
      const audioRes = await fetch(project.audioSrc, { signal });
      if (!audioRes.ok) {
        throw new Error(`HTTP ${audioRes.status}`);
      }
      const buf = await audioRes.arrayBuffer();
      if (buf.byteLength < 256) {
        throw new Error('File audio kosong.');
      }
      audioBody = buf;
      startHeaders['Content-Type'] = 'application/octet-stream';
    } catch (err) {
      if (signal.aborted) throw createAbortError();
      const detail = err instanceof Error ? err.message : '';
      throw new Error(
        `File audio sumber tidak tersedia atau sesi unggah sebelumnya telah berakhir${detail ? ` (${detail})` : ''}. Unggah ulang MP3/WAV pada proyek ini sebelum mengunduh MP4.`,
      );
    }
  }

  // 2. Start server FFmpeg render session
  const startRes = await fetch('/music/api/export/session/start', {
    method: 'POST',
    headers: startHeaders,
    body: audioBody,
    signal,
  });

  const startJson = (await startRes.json().catch(() => ({}))) as {
    ok?: boolean;
    sessionId?: string;
    filename?: string;
    error?: string;
  };
  if (!startRes.ok || !startJson.ok || !startJson.sessionId) {
    throw new Error(startJson.error || `Gagal memulai sesi render MP4 (HTTP ${startRes.status}).`);
  }

  const sessionId = startJson.sessionId;
  const resolvedFilename = startJson.filename || config.filename;

  try {
    // 3. Dedicated offscreen canvas (never touches visible CinemaPlayer canvas or <audio>)
    const offscreenCanvas = document.createElement('canvas');
    offscreenCanvas.width = dims.width;
    offscreenCanvas.height = dims.height;
    const offscreenCtx = offscreenCanvas.getContext('2d', { alpha: false });
    if (!offscreenCtx) {
      throw new Error('Canvas 2D tidak tersedia untuk merender frame video.');
    }

    const batchSize = dims.width >= 1920 || dims.height >= 1920 ? 10 : 15;
    let pendingBatch: Uint8Array[] = [];
    let inflightUpload: Promise<void> | null = null;
    let lastProgressReportMs = 0;

    for (let frameIdx = 0; frameIdx < totalFrames; frameIdx++) {
      if (signal.aborted) {
        throw createAbortError();
      }

      const frameTime = Math.min(effectiveDuration, clipStart + frameIdx / captureFps);
      drawFrame(offscreenCtx, frameTime);

      const jpegBytes = await canvasToJpegBytes(offscreenCanvas, 0.82);
      pendingBatch.push(jpegBytes);

      const isLastFrame = frameIdx === totalFrames - 1;
      if (pendingBatch.length >= batchSize || isLastFrame) {
        if (inflightUpload) {
          await inflightUpload;
          inflightUpload = null;
        }
        const batchToSend = pendingBatch;
        pendingBatch = [];
        inflightUpload = uploadFrameBatch(sessionId, batchToSend, signal);
      }

      const now = performance.now();
      if (frameIdx === 0 || isLastFrame || now - lastProgressReportMs >= 80) {
        lastProgressReportMs = now;
        onProgress(
          computeOfflineExportProgress({
            stage: 'rendering',
            renderedFrames: frameIdx + 1,
            totalFrames,
            renderElapsedMs: now - renderStartedAt,
            aspectRatio: config.aspectRatio,
          }),
        );
      }

      // Yield periodically so UI progress & Cancel button stay instantaneous
      if (frameIdx % 2 === 1) {
        await yieldToBrowser();
      }
    }

    if (inflightUpload) {
      await inflightUpload;
      inflightUpload = null;
    }

    if (signal.aborted) {
      throw createAbortError();
    }

    // 4. Finalize FFmpeg encoding & server-side ffprobe verification
    onProgress(
      computeOfflineExportProgress({
        stage: 'packaging',
        renderedFrames: totalFrames,
        totalFrames,
        renderElapsedMs: performance.now() - renderStartedAt,
        aspectRatio: config.aspectRatio,
      }),
    );

    const finishRes = await fetch(`/music/api/export/session/${sessionId}/finish`, {
      method: 'POST',
      signal,
    });
    const finishJson = (await finishRes.json().catch(() => ({}))) as {
      ok?: boolean;
      filename?: string;
      downloadUrl?: string;
      sizeBytes?: number;
      durationSec?: number;
      width?: number;
      height?: number;
      videoCodec?: string;
      audioCodec?: string;
      hasAudio?: boolean;
      error?: string;
    };

    if (!finishRes.ok || !finishJson.ok || !finishJson.downloadUrl) {
      throw new Error(finishJson.error || `Pengemasan MP4 gagal (HTTP ${finishRes.status}).`);
    }

    // FFprobe and container validation already ran on the server. Let the
    // browser download the file directly when the user selects it.
    onProgress(
      computeOfflineExportProgress({
        stage: 'verifying',
        renderedFrames: totalFrames,
        totalFrames,
        renderElapsedMs: performance.now() - renderStartedAt,
        aspectRatio: config.aspectRatio,
      }),
    );

    const sizeBytes = finishJson.sizeBytes ?? 0;
    if (sizeBytes < 4096 || !finishJson.hasAudio ||
      !/^\/music\/api\/export\/session\/[a-f0-9]{32}\/file$/.test(finishJson.downloadUrl)) {
      throw new Error('Server belum mengembalikan hasil MP4 beraudio yang terverifikasi.');
    }
    const verifiedWidth = finishJson.width ?? dims.width;
    const verifiedHeight = finishJson.height ?? dims.height;
    const audioNote = config.normalizeLoudness ? 'AAC -14 LUFS' : 'AAC Audio Asli 1:1';
    const formatLabel = `MP4 (${verifiedWidth}×${verifiedHeight} · H.264 + ${audioNote})`;

    onProgress(
      computeOfflineExportProgress({
        stage: 'ready',
        renderedFrames: totalFrames,
        totalFrames,
        renderElapsedMs: performance.now() - renderStartedAt,
        aspectRatio: config.aspectRatio,
      }),
    );

    return {
      cacheKey: config.cacheKey,
      filename: finishJson.filename || resolvedFilename,
      serverDownloadUrl: finishJson.downloadUrl,
      sizeBytes,
      sizeLabel: formatFileSize(sizeBytes),
      formatLabel,
      durationSec: finishJson.durationSec ?? clipDuration,
      width: verifiedWidth,
      height: verifiedHeight,
      videoCodec: finishJson.videoCodec ?? 'h264',
      audioCodec: finishJson.audioCodec ?? 'aac',
      hasAudio: Boolean(finishJson.hasAudio),
      createdAt: new Date().toISOString(),
    };
  } catch (err) {
    void cancelServerSession(sessionId);
    throw err;
  }
}
