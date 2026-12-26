import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  FileAudio,
  FileText,
  Loader2,
  Music2,
  RefreshCw,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  decodeAndAnalyzeArrayBuffer,
  extractMusicAnalysisReport,
  type AiHeardMusicAnalysis,
  type AudioAnalysisTrack,
  type MusicAnalysisReport,
} from '../audio/offlineAudioAnalyzer';
import {
  alignLyricsWithDspVocalEnvelope,
  alignWrittenLyricsToWhisper,
  validateAndMergeGeminiAlignment,
  type GeminiAlignedLineInput,
  whisperLyrics,
  type WhisperTranscription,
} from '../audio/lyricAlignmentEngine';
import { refineTimestampsWithVocalEnvelope } from '../audio/chunkedTranscription';
import {
  generateAutomaticCreativePlan,
  mergeAiDirectorPlan,
  type AiDirectorResponsePayload,
  type CreativeDirectionPlanV21,
} from '../director/creativeDirector';
import type { CreativeDirectionMode } from '../director/vocalPerformanceDirector';
import type { OpeningCreativeSignature } from '../director/storyDirector';
import { resolveVocalCasting, type VocalCastingResult } from '../director/vocalCasting';
import type { AudioTags } from '../../../local/audioTags';
import type { DuetSingerSegment, PrimaryArtistId } from '../director/vocalCasting';
import { formatTimeDisplay, parseSrt, type LyricCue } from '../data/songTimeline';
import { createNewStudioProject, parseLrc, type StudioProject } from '../data/studioProject';
import {
  canStartProduction,
  createEmptyProjectDraft,
  deriveCleanSongTitle,
  detectAccidentalTitleDuplication,
  PRODUCTION_STAGES,
  validateProducedProject,
  type EmptyProjectDraft,
  type ProductionStageId,
} from '../production/autoProductionPipeline';

interface CreateVideoV3Props {
  draftKey: string;
  onProjectProduced: (project: StudioProject, decodedTrack: AudioAnalysisTrack | null) => void;
  onOpenMyProjects: () => void;
  projectCount: number;
  previousOpeningSignatures?: OpeningCreativeSignature[];
}

interface PipelineCache {
  audioBuffer?: ArrayBuffer | null;
  decodedTrack?: AudioAnalysisTrack | null;
  musicReport?: MusicAnalysisReport | null;
  duration?: number;
  bpm?: number;
  aiHeard?: AiHeardMusicAnalysis | null;
  localAudioTags?: AudioTags | null;
  alignedLyrics?: LyricCue[];
  autoTranscriptionLyrics?: LyricCue[];
  userProvidedLyrics?: string;
  effectiveRawLyrics?: string;
  lyricStatus?: StudioProject['lyricAlignmentStatus'];
  transcriptionMeta?: StudioProject['transcriptionMeta'];
  vocalCasting?: VocalCastingResult | null;
  plan?: CreativeDirectionPlanV21 | null;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function probeAudioDuration(url: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const audio = new Audio();
    audio.preload = 'metadata';
    const clean = () => {
      audio.onloadedmetadata = null;
      audio.onerror = null;
    };
    audio.onloadedmetadata = () => {
      const d = audio.duration;
      clean();
      if (Number.isFinite(d) && d > 0) {
        resolve(Number(d.toFixed(2)));
      } else {
        reject(new Error('Durasi audio tidak terbaca dari berkas.'));
      }
    };
    audio.onerror = () => {
      clean();
      reject(new Error('Format file audio tidak dapat diputar oleh browser.'));
    };
    audio.src = url;
  });
}

function generateFreshAudioId(): string {
  return `aud-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

const CREATIVE_MODE_OPTIONS: Array<{
  id: CreativeDirectionMode;
  label: string;
  desc: string;
}> = [
  {
    id: 'hybrid',
    label: 'Hybrid Music Video (Rekomendasi)',
    desc: 'Seimbang antara aksi bernyanyi ekspresif (55–65%) dan adegan cerita sinematik.',
  },
  {
    id: 'performance_focused',
    label: 'Performance Focused',
    desc: 'Dominasi penampilan vokal & instrumen artis dengan transisi panggung.',
  },
  {
    id: 'story_focused',
    label: 'Story Focused',
    desc: 'Penekanan lebih kuat pada alur cerita visual sembari menjaga chorus tetap dinyanyikan.',
  },
];

export const CreateVideoV3: React.FC<CreateVideoV3Props> = ({
  draftKey,
  onProjectProduced,
  onOpenMyProjects,
  projectCount,
  previousOpeningSignatures = [],
}) => {
  const [draft, setDraft] = useState<EmptyProjectDraft>(() => createEmptyProjectDraft());
  const [confirmedArtist, setConfirmedArtist] = useState<PrimaryArtistId | ''>('');
  const [duetTiming, setDuetTiming] = useState('');
  const [instrumentChoice, setInstrumentChoice] = useState<'AUTO' | 'acoustic-guitar' | 'piano' | 'electric-guitar'>('AUTO');
  const [importedLyrics, setImportedLyrics] = useState<LyricCue[] | null>(null);
  const [importedLyricsLabel, setImportedLyricsLabel] = useState<string | null>(null);
  const [realignImportedWithAudio, setRealignImportedWithAudio] = useState<boolean>(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);

  // Automatic 8-stage production progress state
  const [isProducing, setIsProducing] = useState(false);
  const [activeStage, setActiveStage] = useState<ProductionStageId | null>(null);
  const [completedStages, setCompletedStages] = useState<ProductionStageId[]>([]);
  const [stageNotice, setStageNotice] = useState<string | null>(null);
  const [failedStage, setFailedStage] = useState<{
    stage: ProductionStageId;
    message: string;
  } | null>(null);
  const [transcriptionRecovery, setTranscriptionRecovery] = useState<{
    message: string;
    detail?: string;
  } | null>(null);

  const audioInputId = `v3-audio-upload-${draftKey}`;
  const lyricsInputId = `v3-lyrics-upload-${draftKey}`;
  const lyricsTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const audioBufferRef = useRef<ArrayBuffer | null>(null);
  const ownedObjectUrlRef = useRef<string | null>(null);
  const handedOffUrlRef = useRef<boolean>(false);
  const pipelineCacheRef = useRef<PipelineCache>({});
  const titleEditedByUserRef = useRef<boolean>(false);
  const allowZeroLyricsConfirmedRef = useRef<boolean>(false);

  // Reset completely whenever draftKey changes (i.e. clicking "BUAT VIDEO BARU")
  useEffect(() => {
    if (ownedObjectUrlRef.current && !handedOffUrlRef.current) {
      URL.revokeObjectURL(ownedObjectUrlRef.current);
    }
    ownedObjectUrlRef.current = null;
    handedOffUrlRef.current = false;
    audioBufferRef.current = null;
    pipelineCacheRef.current = {};
    titleEditedByUserRef.current = false;
    allowZeroLyricsConfirmedRef.current = false;
    setDraft(createEmptyProjectDraft());
    setConfirmedArtist('');
    setDuetTiming('');
    setInstrumentChoice('AUTO');
    setImportedLyrics(null);
    setImportedLyricsLabel(null);
    setRealignImportedWithAudio(false);
    setAudioError(null);
    setIsDragging(false);
    setIsProducing(false);
    setActiveStage(null);
    setCompletedStages([]);
    setStageNotice(null);
    setFailedStage(null);
    setTranscriptionRecovery(null);
  }, [draftKey]);

  // Clean up unsubmitted blob URL on unmount
  useEffect(() => {
    return () => {
      if (ownedObjectUrlRef.current && !handedOffUrlRef.current) {
        URL.revokeObjectURL(ownedObjectUrlRef.current);
      }
    };
  }, []);

  const ingestAudioFile = async (file: File) => {
    const ext = file.name.toLowerCase();
    const isLikelyAudio =
      file.type.startsWith('audio/') ||
      /\.(mp3|wav|m4a|ogg|aac|flac|webm)$/i.test(ext);

    if (!isLikelyAudio) {
      setAudioError('Format file tidak didukung. Pilih file audio MP3 atau WAV yang valid.');
      return;
    }
    if (file.size < 1024) {
      setAudioError('Ukuran file audio terlalu kecil atau rusak. Pilih file MP3/WAV lain.');
      return;
    }

    // Revoke previous unsubmitted blob URL
    if (ownedObjectUrlRef.current && !handedOffUrlRef.current) {
      URL.revokeObjectURL(ownedObjectUrlRef.current);
      ownedObjectUrlRef.current = null;
    }

    const freshUrl = URL.createObjectURL(file);
    setConfirmedArtist('');
    setDuetTiming('');
    setInstrumentChoice('AUTO');
    ownedObjectUrlRef.current = freshUrl;
    handedOffUrlRef.current = false;
    pipelineCacheRef.current = {};
    setFailedStage(null);
    setCompletedStages([]);
    setStageNotice(null);
    setAudioError(null);

    const suggestedTitle = deriveCleanSongTitle(file.name);
    const freshAudioId = generateFreshAudioId();

    setDraft((prev) => ({
      ...prev,
      audioId: freshAudioId,
      audioSrc: freshUrl,
      audioFileName: file.name,
      audioMimeType: file.type || (ext.endsWith('.wav') ? 'audio/wav' : 'audio/mpeg'),
      title: !titleEditedByUserRef.current || !prev.title.trim() ? suggestedTitle : prev.title,
      duration: 0,
      bpm: 0,
      status: 'loading_audio',
    }));

    try {
      const arrayBuf = await file.arrayBuffer();
      audioBufferRef.current = arrayBuf;

      // Measure real audio duration cleanly
      let measuredDuration = 0;
      try {
        measuredDuration = await probeAudioDuration(freshUrl);
      } catch {
        const quickTrack = await decodeAndAnalyzeArrayBuffer(arrayBuf.slice(0));
        measuredDuration = quickTrack.duration;
        pipelineCacheRef.current.decodedTrack = quickTrack;
        pipelineCacheRef.current.musicReport = extractMusicAnalysisReport(quickTrack);
      }

      if (!Number.isFinite(measuredDuration) || measuredDuration <= 0.5) {
        throw new Error('Durasi audio tidak valid (0 detik). Pastikan file MP3/WAV tidak rusak.');
      }

      pipelineCacheRef.current.audioBuffer = arrayBuf;
      pipelineCacheRef.current.duration = measuredDuration;

      setDraft((prev) => ({
        ...prev,
        duration: Number(measuredDuration.toFixed(2)),
        status: 'audio_ready',
      }));
    } catch (err) {
      if (ownedObjectUrlRef.current === freshUrl) {
        URL.revokeObjectURL(freshUrl);
        ownedObjectUrlRef.current = null;
      }
      audioBufferRef.current = null;
      setAudioError(
        err instanceof Error
          ? err.message
          : 'Gagal membaca file audio. Pastikan berkas MP3 atau WAV valid.',
      );
      setDraft((prev) => ({
        ...prev,
        audioId: '',
        audioSrc: '',
        audioFileName: '',
        audioMimeType: '',
        duration: 0,
        bpm: 0,
        status: 'error',
      }));
    }
  };

  useEffect(() => {
    const location = new URL(window.location.href);
    const project = location.searchParams.get('musicProject');
    const version = location.searchParams.get('version');
    if (!project || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(project) ||
        (version !== '1' && version !== '2') ||
        !['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) return;

    const controller = new AbortController();
    void (async () => {
      try {
        const base = `/api/music-maker/jobs/${project}`;
        const audio = await fetch(`${base}/audio/${version}/approved`, { signal: controller.signal });
        if (!audio.ok) throw new Error('Versi musik belum disetujui atau tidak tersedia.');
        const metadata = await fetch(base, { signal: controller.signal });
        if (!metadata.ok) throw new Error('Proyek musik tidak dapat dibuka.');
        const job = await metadata.json();
        const track = job.tracks.find((item: { number: number }) => item.number === Number(version));
        const blob = await audio.blob();
        if (controller.signal.aborted) return;
        location.searchParams.delete('musicProject');
        location.searchParams.delete('version');
        window.history.replaceState(window.history.state, '', location);
        await ingestAudioFile(new File([blob], (track?.title || 'SIDAPS Music') + '.mp3', { type: 'audio/mpeg' }));
      } catch (error) {
        if (!controller.signal.aborted) setAudioError(error instanceof Error ? error.message : 'Impor audio gagal.');
      }
    })();
    return () => controller.abort();
  // The handoff only applies once on opening the Studio.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAudioFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Always reset so selecting the same file again still triggers onChange
    e.currentTarget.value = '';
    if (!file) return;
    void ingestAudioFile(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void ingestAudioFile(file);
    }
  };

  const handleLyricsFileInput = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.currentTarget.value = '';
    if (!file) return;

    const raw = (await file.text()).replace(/^\uFEFF/, '');
    const lower = file.name.toLowerCase();
    const safeDur = draft.duration > 0 ? draft.duration : 180;

    if (lower.endsWith('.srt')) {
      const parsed = parseSrt(raw);
      if (parsed.cues.length > 0) {
        const tagged = parsed.cues.map((c) => ({
          ...c,
          alignmentSource: 'imported-srt' as const,
          confidence: 0.98,
        }));
        setImportedLyrics(tagged);
        setImportedLyricsLabel(`SRT dimuat (${tagged.length} baris bertimestamp)`);
        setDraft((prev) => ({
          ...prev,
          rawLyricsText: tagged.map((c) => c.text).join('\n'),
        }));
        return;
      }
    } else if (lower.endsWith('.lrc')) {
      const parsed = parseLrc(raw, safeDur);
      if (parsed.cues.length > 0) {
        const tagged = parsed.cues.map((c) => ({
          ...c,
          alignmentSource: 'imported-lrc' as const,
          confidence: 0.96,
        }));
        setImportedLyrics(tagged);
        setImportedLyricsLabel(`LRC dimuat (${tagged.length} baris bertimestamp)`);
        setDraft((prev) => ({
          ...prev,
          rawLyricsText: tagged.map((c) => c.text).join('\n'),
        }));
        return;
      }
    }

    setImportedLyrics(null);
    const lineCount = raw.split(/\r?\n/).filter((l) => l.trim().length > 0).length;
    setImportedLyricsLabel(`${file.name} (${lineCount} baris siap disejajarkan)`);
    setDraft((prev) => ({ ...prev, rawLyricsText: raw }));
  };

  const markCompleted = (stage: ProductionStageId) => {
    setCompletedStages((prev) => (prev.includes(stage) ? prev : [...prev, stage]));
  };

  const runAutomaticProduction = async (
    resumeFromStage?: ProductionStageId,
    options?: { allowZeroLyrics?: boolean; bypassCache?: boolean },
  ) => {
    const check = canStartProduction(draft);
    if (!check.ready) {
      setAudioError(check.reason ?? 'Lengkapi file musik dan judul lagu terlebih dahulu.');
      return;
    }

    if (options?.allowZeroLyrics) {
      allowZeroLyricsConfirmedRef.current = true;
    }

    setIsProducing(true);
    setFailedStage(null);
    setTranscriptionRecovery(null);
    setStageNotice(null);
    setAudioError(null);

    const stageOrder = PRODUCTION_STAGES.map((s) => s.id);
    const startIndex = resumeFromStage ? Math.max(0, stageOrder.indexOf(resumeFromStage)) : 0;
    const shouldRun = (id: ProductionStageId) => stageOrder.indexOf(id) >= startIndex;
    const cache = pipelineCacheRef.current;

    const cleanTitle = draft.title.trim();
    const cleanArtist = draft.artist.trim() || 'SIDAPS MUSIC';
    let currentStage: ProductionStageId = 'reading_audio';

    try {
      // 1. Membaca musik
      if (shouldRun('reading_audio')) {
        currentStage = 'reading_audio';
        setActiveStage(currentStage);
        if (!cache.audioBuffer) {
          if (audioBufferRef.current) {
            cache.audioBuffer = audioBufferRef.current;
          } else {
            const resp = await fetch(draft.audioSrc);
            if (!resp.ok) {
              throw new Error('Gagal membaca data audio dari memori browser.');
            }
            cache.audioBuffer = await resp.arrayBuffer();
          }
        }
        cache.duration = draft.duration;
        markCompleted('reading_audio');
      }

      // 2. Menganalisis audio (Real PCM DSP: BPM, beat grid, vocal regions, song structure)
      if (shouldRun('analyzing_audio')) {
        currentStage = 'analyzing_audio';
        setActiveStage(currentStage);
        if (!cache.decodedTrack || !cache.musicReport) {
          if (!cache.audioBuffer) {
            throw new Error('Buffer audio tidak tersedia untuk analisis.');
          }
          const track = await decodeAndAnalyzeArrayBuffer(cache.audioBuffer.slice(0));
          const report = extractMusicAnalysisReport(track);
          cache.decodedTrack = track;
          cache.musicReport = report;
          cache.duration = report.duration || draft.duration;
          cache.bpm = report.estimatedBpm >= 40 ? report.estimatedBpm : 92;
        }
        markCompleted('analyzing_audio');
      }

      const activeDuration = cache.duration || draft.duration;
      let canonicalBpm = cache.bpm || cache.musicReport?.estimatedBpm || 92;
      let activeReport = cache.musicReport ?? null;
      const activeTrack = cache.decodedTrack ?? null;

      const dspSummary = activeReport
        ? `Durasi ${activeReport.duration.toFixed(1)}s, BPM DSP ${activeReport.estimatedBpm} (kepercayaan ${Math.round(activeReport.bpmConfidence * 100)}%), RMS ${(activeReport.averageRms * 100).toFixed(0)}%, vocal regions ${activeReport.vocalActiveRegions.length}, struktur ${activeReport.estimatedStructure.map((s) => `${s.label} ${s.start.toFixed(0)}-${s.end.toFixed(0)}s`).join(', ')}`
        : `Durasi ${activeDuration.toFixed(1)}s`;

      // 3. Menyiapkan lirik (V3.1 Chunked Audio-Only Transcription / Forced Alignment + Vocal Envelope Refinement)
      if (shouldRun('preparing_lyrics')) {
        currentStage = 'preparing_lyrics';
        setActiveStage(currentStage);

        const userManualRawLyrics = draft.rawLyricsText.replace(/^\uFEFF/, '').trim();
        let effectiveRawLyrics = userManualRawLyrics;
        const preserveImportedTimestamps =
          Boolean(importedLyrics && importedLyrics.length > 0 && !realignImportedWithAudio);
        let alignedCues: LyricCue[] | null = preserveImportedTimestamps ? importedLyrics : null;
        let autoTranscribedCues: LyricCue[] | undefined = undefined;
        let resolvedLyricStatus: StudioProject['lyricAlignmentStatus'] = alignedCues
          ? 'imported'
          : 'none';
        let aiHeard: AiHeardMusicAnalysis | null = cache.aiHeard ?? null;
        let transcriptionMeta: StudioProject['transcriptionMeta'] = cache.transcriptionMeta;
        let serverFailureReason = '';

        const shouldAttemptAudioTranscription =
          !preserveImportedTimestamps &&
          !(userManualRawLyrics.length === 0 && allowZeroLyricsConfirmedRef.current);

        if (import.meta.env.VITE_SIDAPS_CLOUDFLARE === '1') {
          serverFailureReason = 'Versi web gratis memakai analisis audio di browser. Impor TXT, SRT, atau LRC untuk menyertakan lirik.';
        } else try {
          const payloadBody: Record<string, unknown> = {
            title: cleanTitle,
            rawLyricsText: effectiveRawLyrics,
            duration: activeDuration,
            dspBpm: canonicalBpm,
            bpmCandidatesText: activeReport?.bpmCandidates
              .map((c) => `${c.bpm} (${c.relation}, ${Math.round(c.score * 100)}%)`)
              .join(', '),
            dspSummary,
            bypassCache: Boolean(options?.bypassCache),
            skipTranscription: !shouldAttemptAudioTranscription,
          };

          if (draft.audioSrc.startsWith('/assets/aistudio/')) {
            payloadBody.audioUrl = draft.audioSrc;
          } else if (cache.audioBuffer && cache.audioBuffer.byteLength <= 22 * 1024 * 1024) {
            payloadBody.audioBase64 = arrayBufferToBase64(cache.audioBuffer);
            payloadBody.mimeType = draft.audioMimeType || 'audio/mpeg';
          }

          if (payloadBody.audioUrl || payloadBody.audioBase64) {
            setStageNotice(
              effectiveRawLyrics
                ? 'Menyelaraskan lirik asli dengan suara penyanyi per segmen audio...'
                : 'Mentranskripsi suara penyanyi secara otomatis per segmen audio (berlaku untuk lagu penuh)...',
            );
            const controller = new AbortController();
            const timer = window.setTimeout(() => controller.abort(), effectiveRawLyrics ? 300_000 : 180_000);
            try {
              const audioRes = await fetch('/music/api/audio/analyze-and-align', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payloadBody),
                signal: controller.signal,
              });
              if (audioRes.ok) {
                const audioData = (await audioRes.json()) as {
                  ok: boolean;
                  heardByAudio?: boolean;
                  fallbackReason?: string;
                  localTranscription?: WhisperTranscription;
                  localAlignedLyrics?: LyricCue[];
                  localAudioTags?: AudioTags;
                  model?: string;
                  chunkCount?: number;
                  chunksSucceeded?: number;
                  chunksFailed?: number;
                  vocalPreprocessed?: boolean;
                  stemSeparationNote?: string;
                  failedChunkRanges?: Array<{
                    chunkIndex: number;
                    start: number;
                    end: number;
                    error: string;
                  }>;
                  analysis?: AiHeardMusicAnalysis & { alignedLyrics?: GeminiAlignedLineInput[] };
                };

                cache.localAudioTags = audioData.localAudioTags ?? null;
                if (!alignedCues && effectiveRawLyrics && audioData.localAlignedLyrics?.length) {
                  alignedCues = audioData.localAlignedLyrics;
                  resolvedLyricStatus = 'aligned';
                  const review = alignedCues.filter((cue) => cue.validationStatus === 'needs_review').length;
                  setStageNotice(`${alignedCues.length} baris dicocokkan per kata dari rekaman.${review ? ` ${review} baris masih perlu ditinjau.` : ''}`);
                }
                if (!alignedCues && effectiveRawLyrics && audioData.localTranscription) {
                  const matched = alignWrittenLyricsToWhisper(effectiveRawLyrics, audioData.localTranscription, activeDuration);
                  if (matched.cues.length) {
                    alignedCues = matched.cues;
                    resolvedLyricStatus = 'aligned';
                    setStageNotice(`Whisper mencocokkan ${matched.cues.length}/${matched.totalLines} baris. Tinjau cap waktu. Baris lain tetap tersimpan di teks asli.`);
                  }
                }

                if (!alignedCues && !effectiveRawLyrics && audioData.localTranscription) {
                  const local = whisperLyrics(audioData.localTranscription, activeDuration);
                  if (local.length) {
                    alignedCues = local;
                    autoTranscribedCues = local;
                    effectiveRawLyrics = local.map((cue) => cue.text).join('\n');
                    resolvedLyricStatus = 'transcribed';
                    setStageNotice(`Whisper lokal menghasilkan ${local.length} segmen. Periksa kata yang meragukan di editor lirik.`);
                  }
                }

                if (audioData.model || typeof audioData.chunkCount === 'number') {
                  transcriptionMeta = {
                    modelUsed: audioData.model ?? 'gemini-4-hydrogen',
                    chunkCount: audioData.chunkCount ?? 1,
                    chunksSucceeded: audioData.chunksSucceeded ?? 0,
                    chunksFailed: audioData.chunksFailed ?? 0,
                    vocalPreprocessed: Boolean(audioData.vocalPreprocessed),
                    stemSeparationNote: audioData.stemSeparationNote ?? '',
                    failedChunkRanges: audioData.failedChunkRanges,
                    completedAt: new Date().toISOString(),
                  };
                }

                if (audioData.ok && audioData.heardByAudio && audioData.analysis) {
                  aiHeard = audioData.analysis;
                  if (activeReport) {
                    activeReport = { ...activeReport, aiHeardAnalysis: aiHeard };
                    if (
                      typeof aiHeard.recommendedBpm === 'number' &&
                      aiHeard.recommendedBpm >= 45 &&
                      aiHeard.recommendedBpm <= 210
                    ) {
                      canonicalBpm = Number(aiHeard.recommendedBpm.toFixed(1));
                      activeReport = { ...activeReport, estimatedBpm: canonicalBpm };
                    }
                    cache.musicReport = activeReport;
                    cache.bpm = canonicalBpm;
                  }

                  if (
                    !alignedCues &&
                    Array.isArray(aiHeard.alignedLyrics) &&
                    aiHeard.alignedLyrics.length > 0
                  ) {
                    // Server already returns chunk-merged cues with global timestamps & word timings
                    const hasChunkMergedWords = aiHeard.alignedLyrics.some((line) => {
                      const maybeWords = (line as { words?: unknown }).words;
                      return Array.isArray(maybeWords) && maybeWords.length > 0;
                    });
                    let merged: LyricCue[];
                    if (!effectiveRawLyrics && hasChunkMergedWords) {
                      merged = (aiHeard.alignedLyrics as unknown as LyricCue[]).map((cue, idx) => ({
                        ...cue,
                        id: idx + 1,
                        alignmentSource: cue.alignmentSource ?? 'gemini-transcribed-chunked',
                      }));
                    } else {
                      merged = validateAndMergeGeminiAlignment(
                        effectiveRawLyrics,
                        aiHeard.alignedLyrics,
                        activeDuration,
                      );
                    }

                    if (merged.length > 0) {
                      const refined = refineTimestampsWithVocalEnvelope(
                        merged,
                        activeReport?.vocalActiveRegions ?? [],
                        activeDuration,
                      );
                      alignedCues = refined;
                      if (!effectiveRawLyrics) {
                        autoTranscribedCues = refined;
                        effectiveRawLyrics = refined.map((c) => c.text).join('\n');
                        resolvedLyricStatus = 'transcribed';
                        setStageNotice(
                          `Transkripsi otomatis selesai: ${refined.length} baris lirik (${transcriptionMeta?.chunksSucceeded ?? 1}/${transcriptionMeta?.chunkCount ?? 1} segmen audio).`,
                        );
                      } else {
                        resolvedLyricStatus = 'aligned';
                        setStageNotice(
                          `Penyelarasan lirik manual selesai: ${refined.length} baris disinkronkan ke vokal audio.`,
                        );
                      }
                    }
                  } else if (!effectiveRawLyrics) {
                    serverFailureReason =
                      audioData.fallbackReason ||
                      'Tidak ada vokal lirik yang terdeteksi dari audio pada percobaan transkripsi otomatis.';
                  }
                } else if (!alignedCues) {
                  serverFailureReason =
                    audioData.fallbackReason ||
                    'Layanan transkripsi audio AI belum mengembalikan hasil lirik.';
                }
              } else {
                serverFailureReason = `Server transkripsi mengembalikan status ${audioRes.status}.`;
              }
            } finally {
              window.clearTimeout(timer);
            }
          }
        } catch (err) {
          serverFailureReason =
            err instanceof Error && err.name === 'AbortError'
              ? 'Analisis vokal melebihi batas waktu. Coba lagi atau impor subtitle berwaktu.'
              : 'Koneksi ke layanan transkripsi vokal AI terputus sementara.';
        }

        // V3.1 CRITICAL RULE: Never silently produce a 0-lyric video when user left lyrics empty
        // and automatic transcription failed or returned 0 lines — pause & ask explicitly.
        if (
          userManualRawLyrics.length === 0 &&
          (!alignedCues || alignedCues.length === 0) &&
          !allowZeroLyricsConfirmedRef.current
        ) {
          cache.aiHeard = aiHeard;
          cache.transcriptionMeta = transcriptionMeta;
          setTranscriptionRecovery({
            message:
              'Transkripsi lirik otomatis dari audio belum berhasil menghasilkan baris lirik.',
            detail:
              serverFailureReason ||
              'Pastikan audio berisi vokal bernyanyi yang jelas, lalu pilih Coba Lagi, Masukkan Lirik Manual, atau Lanjut Tanpa Subtitle.',
          });
          setIsProducing(false);
          return;
        }

        // Guaranteed verbatim DSP alignment if user provided lyrics and AI wasn't used
        if ((!alignedCues || alignedCues.length === 0) && effectiveRawLyrics.length > 0) {
          alignedCues = alignLyricsWithDspVocalEnvelope(
            effectiveRawLyrics,
            activeTrack ??
              (activeReport
                ? {
                    duration: activeDuration,
                    vocalActiveRegions: activeReport.vocalActiveRegions ?? [],
                    silenceIntervals: [],
                  }
                : null),
            activeDuration,
          );
          resolvedLyricStatus = alignedCues.length > 0 ? 'dsp-estimated' : 'raw-unaligned';
          if (serverFailureReason) {
            setStageNotice(
              `${serverFailureReason} Lirik asli Anda tetap dipertahankan 100% dan disinkronkan via amplop vokal DSP lokal.`,
            );
          }
        }

        cache.aiHeard = aiHeard;
        cache.alignedLyrics = alignedCues ?? [];
        cache.autoTranscriptionLyrics = autoTranscribedCues;
        cache.userProvidedLyrics = userManualRawLyrics || undefined;
        cache.effectiveRawLyrics = effectiveRawLyrics;
        cache.lyricStatus = resolvedLyricStatus;
        cache.transcriptionMeta = transcriptionMeta;
        markCompleted('preparing_lyrics');
      }

      // 4. Menyusun konsep video (Hybrid Music Video Creative Direction)
      if (shouldRun('creating_concept')) {
        currentStage = 'creating_concept';
        setActiveStage(currentStage);

        const effectiveGenre = cache.aiHeard?.genre || 'AUTO';
        const effectiveMood = cache.aiHeard?.mood || 'AUTO';

        // V3.4 Automatic Vocal Classification & Artist Casting
        const vocalCasting = resolveVocalCasting({
          title: cleanTitle,
          lyricsText: cache.effectiveRawLyrics ?? '',
          lyrics: cache.alignedLyrics ?? [],
          duration: activeDuration,
          musicReport: activeReport,
          userOverrideArtist: confirmedArtist || null,
          aiVocal: cache.aiHeard
            ? {
                vocalLeadClassification: cache.aiHeard.vocalLeadClassification,
                vocalClassificationConfidence: cache.aiHeard.vocalClassificationConfidence,
                vocalTimbreDescription: cache.aiHeard.vocalTimbreDescription,
                hasBackingVocals: cache.aiHeard.hasBackingVocals,
                duetSegments: cache.aiHeard.duetSegments,
              }
            : null,
        });
        const tags = cache.localAudioTags;
        if (!confirmedArtist && (!cache.aiHeard || vocalCasting.needsUserConfirmation)) {
          throw new Error('Jenis vokal belum terkonfirmasi. Pilih artis SIDAPS sebelum membuat video.');
        }
        if (confirmedArtist === 'sidaps_duet') {
          const singers: Record<string, DuetSingerSegment['activeSinger']> = { pria: 'male', wanita: 'female', bersama: 'both' };
          const ranges: DuetSingerSegment[] = [];
          for (const line of duetTiming.split('\n').map((value) => value.trim()).filter(Boolean)) {
            const [startText, endText, singer, extra] = line.split(/\s+/);
            const start = Number(startText);
            const end = Number(endText);
            const activeSinger = singers[singer];
            if (extra || !Object.hasOwn(singers, singer) || !Number.isFinite(start + end) || start < (ranges.at(-1)?.end ?? 0) || end <= start || end > activeDuration) {
              throw new Error('Waktu duet harus berurutan dan di dalam durasi lagu. Contoh satu baris: 12.5 18.2 wanita');
            }
            ranges.push({ start, end, activeSinger });
          }
          vocalCasting.duetSegments = ranges;
          vocalCasting.rationale = ranges.length ? 'Artis duet dan bagian vokal dipilih manual.' : 'Kedua artis dipilih manual. Bagian vokal belum ditetapkan.';
        }
        cache.vocalCasting = vocalCasting;

        const instrumentMap = { 'Acoustic guitar': 'acoustic-guitar', 'Electric guitar': 'electric-guitar', Piano: 'piano' } as const;
        const strongestInstrument = tags?.instruments.find((item) => Object.hasOwn(instrumentMap, item.label) && item.observedSeconds >= 3 && item.peakScore >= 0.4);
        const deterministicPlan = generateAutomaticCreativePlan({
          title: cleanTitle,
          genre: effectiveGenre,
          mood: effectiveMood,
          duration: activeDuration,
          bpm: canonicalBpm,
          lyricsText: cache.effectiveRawLyrics ?? '',
          lyrics: cache.alignedLyrics ?? [],
          musicReport: activeReport,
          forcedInstrument: instrumentChoice,
          requireInstrumentEvidence: true,
          localInstrumentEvidence: strongestInstrument && tags ? {
            instrument: instrumentMap[strongestInstrument.label as keyof typeof instrumentMap],
            detectedInstruments: tags.instruments.map(({ label }) => label),
            confidence: strongestInstrument.peakScore,
            rationale: `Estimasi YAMNet dari audio campuran · ${strongestInstrument.label}, skor puncak ${strongestInstrument.peakScore.toFixed(2)}, cuplikan ${strongestInstrument.observedSeconds.toFixed(1)} detik.`,
            evidenceSource: 'yamnet-audio',
          } : undefined,
          forcedWardrobe: 'AUTO',
          creativeMode: draft.creativeMode,
          previousOpeningSignatures,
          vocalCasting,
        });

        let finalPlan = deterministicPlan;
        if (import.meta.env.VITE_SIDAPS_CLOUDFLARE !== '1') try {
          const controller = new AbortController();
          const timer = window.setTimeout(() => controller.abort(), 16000);
          try {
            const res = await fetch('/music/api/director/analyze', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                title: cleanTitle,
                genre: effectiveGenre === 'AUTO' ? '' : effectiveGenre,
                mood: effectiveMood === 'AUTO' ? '' : effectiveMood,
                bpm: canonicalBpm,
                duration: activeDuration,
                creativeMode: draft.creativeMode,
                vocalCastingSummary: `${vocalCasting.classification} -> ${vocalCasting.artistDisplayLabel} (${vocalCasting.rationale})`,
                previousOpeningSignatures,
                storyPlanHint: deterministicPlan.storyPlan?.storyPremise ?? '',
                detectedInstruments:
                  cache.aiHeard?.detectedInstruments ?? deterministicPlan.detectedInstruments ?? [],
                dspSummary,
                lyricsText: cache.effectiveRawLyrics ?? '',
                musicReport: activeReport,
                sceneCount: deterministicPlan.storyboard.length,
              }),
              signal: controller.signal,
            });
            if (res.ok) {
              const payload = (await res.json()) as {
                ok: boolean;
                plan?: AiDirectorResponsePayload;
              };
              if (payload.ok && payload.plan) {
                finalPlan = mergeAiDirectorPlan(deterministicPlan, payload.plan);
              }
            }
          } finally {
            window.clearTimeout(timer);
          }
        } catch {
          // Local Hybrid Creative Director plan is already complete and verified
        }

        cache.plan = finalPlan;
        markCompleted('creating_concept');
      }

      // 5. Membuat storyboard
      if (shouldRun('building_storyboard')) {
        currentStage = 'building_storyboard';
        setActiveStage(currentStage);
        if (!cache.plan || !cache.plan.storyboard.length) {
          throw new Error('Storyboard gagal dibuat. Coba lagi untuk menyusun adegan.');
        }
        markCompleted('building_storyboard');
      }

      // 6. Menyiapkan animasi
      let producedProject: StudioProject | null = null;
      if (shouldRun('preparing_animation')) {
        currentStage = 'preparing_animation';
        setActiveStage(currentStage);

        const plan = cache.plan!;
        producedProject = createNewStudioProject({
          title: cleanTitle,
          artist: cleanArtist,
          audioId: draft.audioId || generateFreshAudioId(),
          audioSrc: draft.audioSrc,
          audioFileName: draft.audioFileName,
          duration: activeDuration,
          bpm: canonicalBpm,
          bpmManualOverride: false,
          genre: plan.resolvedGenre,
          mood: plan.resolvedMood,
          themeSummary: plan.storySummary,
          instrument: 'AUTO',
          wardrobeStyle: 'AUTO',
          creativeMode: draft.creativeMode,
          lyrics: cache.alignedLyrics ?? [],
          rawLyricsText: cache.effectiveRawLyrics ?? '',
          userProvidedLyrics: cache.userProvidedLyrics,
          autoTranscriptionLyrics: cache.autoTranscriptionLyrics,
          karaokeHighlightEnabled: Boolean(cache.alignedLyrics?.some((cue) => cue.words?.length)),
          transcriptionMeta: cache.transcriptionMeta,
          lyricAlignmentStatus: cache.lyricStatus,
          musicReport: activeReport,
          creativePlan: plan,
          vocalCasting: cache.vocalCasting ?? plan.vocalCasting,
          previousOpeningSignatures,
        });
        markCompleted('preparing_animation');
      }

      // 7. Memvalidasi proyek
      if (shouldRun('validating_project')) {
        currentStage = 'validating_project';
        setActiveStage(currentStage);
        if (!producedProject) {
          throw new Error('Data proyek tidak terbentuk saat menyiapkan animasi.');
        }
        const validation = validateProducedProject(producedProject);
        if (!validation.valid) {
          throw new Error(`Validasi proyek gagal: ${validation.issues[0]}`);
        }
        markCompleted('validating_project');
      }

      // 8. Video siap dipreview
      currentStage = 'ready';
      setActiveStage('ready');
      markCompleted('ready');

      // Hand off the Blob Object URL to the saved project so unmount doesn't revoke it
      handedOffUrlRef.current = true;

      if (producedProject) {
        onProjectProduced(producedProject, activeTrack);
      }
    } catch (err) {
      setFailedStage({
        stage: currentStage,
        message:
          err instanceof Error
            ? err.message
            : 'Terjadi kendala saat memproduksi video musik. Klik Coba Lagi untuk melanjutkan.',
      });
    } finally {
      setIsProducing(false);
    }
  };

  const readiness = canStartProduction(draft);
  const lyricsLineCount = draft.rawLyricsText
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0).length;

  return (
    <section
      aria-label="Buat Video Musik Otomatis"
      data-testid="create-video-v3"
      className="mx-auto w-full max-w-3xl"
    >
      {/* Focused Header */}
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#D8BC94]">
            SIDAPS MUSIC STUDIO
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#F8FAFC] sm:text-3xl">
            Buat Video Musik Otomatis
          </h1>
          <p className="mt-1 text-sm text-[#9AA6BE]">
            Unggah MP3 dan klik satu tombol. Lirik ditranskripsi otomatis dari suara penyanyi, lengkap dengan sinkronisasi vokal, storyboard, dan animasi.
          </p>
        </div>

        {projectCount > 0 && (
          <button
            type="button"
            onClick={onOpenMyProjects}
            className="text-xs font-medium text-[#B8C4DD] underline-offset-4 transition-colors hover:text-white hover:underline whitespace-nowrap shrink-0"
          >
            Lihat Proyek Saya ({projectCount})
          </button>
        )}
      </div>

      {/* Main Clean Production Form */}
      <div className="rounded-2xl border border-white/10 bg-[#0E121B] p-5 sm:p-6">
        {/* Step A: Upload Audio MP3 / WAV */}
        <div>
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor={audioInputId}
              className="text-sm font-medium text-[#F1F5F9]"
            >
              1. Musik (MP3 / WAV)
            </label>
            <span
              data-testid="audio-draft-status"
              className={`font-mono text-xs tabular-nums ${
                draft.status === 'audio_ready'
                  ? 'text-emerald-300'
                  : draft.status === 'loading_audio'
                    ? 'text-[#D8BC94]'
                    : 'text-[#8B97B0]'
              }`}
            >
              {draft.status === 'audio_ready'
                ? `Siap · ${formatTimeDisplay(draft.duration)}`
                : draft.status === 'loading_audio'
                  ? 'Membaca file...'
                  : 'BELUM ADA MUSIK'}
            </span>
          </div>

          <input
            id={audioInputId}
            data-testid="v3-audio-file-input"
            type="file"
            accept="audio/*,.mp3,.wav,.m4a,.ogg"
            onChange={handleAudioFileInput}
            disabled={isProducing}
            className="sr-only"
          />

          {draft.status !== 'audio_ready' ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                if (!isProducing) setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`mt-2 flex flex-col items-center justify-center rounded-xl border border-dashed px-5 py-6 text-center transition-colors ${
                isDragging
                  ? 'border-[#D8BC94] bg-[#D8BC94]/10'
                  : 'border-white/15 bg-[#090C14] hover:border-white/25'
              }`}
            >
              {draft.status === 'loading_audio' ? (
                <>
                  <Loader2 className="h-7 w-7 animate-spin text-[#D8BC94]" />
                  <p className="mt-3 text-sm font-medium text-[#F1F5F9]">
                    Membaca file musik...
                  </p>
                  <p className="mt-1 text-xs text-[#8E9BB4] truncate max-w-full">
                    {draft.audioFileName}
                  </p>
                </>
              ) : (
                <>
                  <div className="flex h-11 w-11 items-center justify-center rounded-full bg-white/5 text-[#D8BC94]">
                    <Upload className="h-5 w-5" />
                  </div>
                  <p className="mt-3 text-sm font-medium text-[#F1F5F9]">
                    BELUM ADA MUSIK
                  </p>
                  <p className="mt-1 text-xs text-[#8E9BB4]">
                    Tarik &amp; lepas file MP3 atau WAV ke sini, atau pilih dari perangkat Anda.
                  </p>
                  <label
                    htmlFor={audioInputId}
                    className="mt-4 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#D8BC94]/45 bg-[#D8BC94]/12 px-4 py-2 text-xs font-semibold text-[#F1DEC0] transition-colors hover:bg-[#D8BC94]/20 whitespace-nowrap"
                  >
                    <FileAudio className="h-3.5 w-3.5" />
                    <span>Pilih File MP3 / WAV</span>
                  </label>
                </>
              )}
            </div>
          ) : (
            <div className="mt-2.5 rounded-xl border border-emerald-400/25 bg-[#090C14] p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-500/12 text-emerald-300">
                    <Music2 className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p
                      data-testid="uploaded-audio-filename"
                      className="truncate text-sm font-medium text-[#F8FAFC]"
                    >
                      {draft.audioFileName}
                    </p>
                    <p className="mt-0.5 font-mono text-xs tabular-nums text-[#94A3B8]">
                      Durasi aktual {formatTimeDisplay(draft.duration)}
                    </p>
                  </div>
                </div>
                <label
                  htmlFor={audioInputId}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-medium text-[#CBD5E7] transition-colors hover:border-white/30 hover:text-white whitespace-nowrap shrink-0 ${
                    isProducing ? 'pointer-events-none opacity-40' : ''
                  }`}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Ganti Musik</span>
                </label>
              </div>

              <audio
                data-testid="v3-inline-audio-preview"
                controls
                src={draft.audioSrc}
                preload="metadata"
                className="mt-3.5 h-9 w-full"
              />
            </div>
          )}

          {audioError && (
            <div
              role="alert"
              data-testid="v3-audio-error"
              className="mt-3 flex items-start gap-2.5 rounded-lg border border-rose-400/30 bg-rose-950/35 px-3.5 py-2.5 text-xs text-rose-200"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
              <span>{audioError}</span>
            </div>
          )}
        </div>

        {/* Step B: Judul Lagu */}
        <div className="mt-6">
          <label
            htmlFor="v3-song-title-input"
            className="block text-sm font-medium text-[#F1F5F9]"
          >
            2. Judul Lagu
          </label>
          {confirmedArtist === 'sidaps_duet' && (
            <label className="mb-3 block text-sm text-[#F1DAB6]">
              Bagian vokal duet (opsional, detik)
              <textarea value={duetTiming} disabled={isProducing} onChange={(event) => setDuetTiming(event.target.value)} placeholder={'12.5 18.2 wanita\n18.2 24 pria\n24 31 bersama'} className="mt-1 block w-full rounded-xl border border-white/12 bg-[#090C14] p-3 text-white" />
            </label>
          )}
          <label className="mb-3 block text-sm text-[#F1DAB6]">
            Instrumen untuk adegan performance
            <select value={instrumentChoice} disabled={isProducing} onChange={(event) => setInstrumentChoice(event.target.value as typeof instrumentChoice)} className="mt-1 block w-full rounded-xl border border-white/12 bg-[#090C14] p-3 text-white">
              <option value="AUTO">Mikrofon jika instrumen belum teridentifikasi</option>
              <option value="acoustic-guitar">Gitar akustik</option>
              <option value="electric-guitar">Gitar elektrik</option>
              <option value="piano">Piano</option>
            </select>
          </label>
          <p className="mb-3 text-xs text-[#A6ADC3]">Vokalis SIDAPS baru · animasi panggung dan sinkronisasi bibir</p>
          <input
            id="v3-song-title-input"
            data-testid="v3-song-title-input"
            type="text"
            value={draft.title}
            disabled={isProducing}
            onChange={(e) => {
              titleEditedByUserRef.current = true;
              const val = e.target.value;
              setDraft((prev) => ({ ...prev, title: val }));
            }}
            placeholder="Otomatis dari nama file MP3 atau tulis judul lagu"
            className="mt-2 w-full rounded-xl border border-white/12 bg-[#090C14] px-4 py-3 text-sm text-[#F8FAFC] placeholder:text-[#5E6B84] focus:border-[#D8BC94]/60 focus:outline-none disabled:opacity-50"
          />
          {(() => {
            const dup = detectAccidentalTitleDuplication(draft.title);
            if (!dup.hasDuplicatePrefix || isProducing) return null;
            return (
              <div
                data-testid="v3-title-dup-suggestion"
                className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-400/25 bg-amber-950/25 px-3 py-2 text-xs text-amber-100"
              >
                <span>
                  Terdeteksi huruf ganda di awal judul. Maksud Anda{' '}
                  <strong className="font-semibold text-white">"{dup.suggestedTitle}"</strong>?
                </span>
                <button
                  type="button"
                  onClick={() => {
                    titleEditedByUserRef.current = true;
                    setDraft((prev) => ({ ...prev, title: dup.suggestedTitle }));
                  }}
                  className="rounded-md bg-amber-400/20 px-2.5 py-1 text-xs font-semibold text-amber-100 transition-colors hover:bg-amber-400/30 whitespace-nowrap"
                >
                  Perbaiki Judul
                </button>
              </div>
            );
          })()}
        </div>

        {/* Step C: Lirik Lagu (Opsional — Auto Transkripsi dari Audio) */}
        <div className="mt-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="v3-lyrics-textarea"
              className="text-sm font-medium text-[#F1F5F9]"
            >
              3. Lirik Lagu <span className="font-normal text-[#8B97B0]">(Opsional — Otomatis dari Audio)</span>
            </label>
            <div className="flex items-center gap-3">
              {lyricsLineCount > 0 && (
                <span className="font-mono text-xs tabular-nums text-[#94A3B8]">
                  {lyricsLineCount} baris
                </span>
              )}
              <input
                id={lyricsInputId}
                data-testid="v3-lyrics-file-input"
                type="file"
                accept=".txt,.lrc,.srt,text/plain"
                onChange={handleLyricsFileInput}
                disabled={isProducing}
                className="sr-only"
              />
              <label
                htmlFor={lyricsInputId}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/12 px-3 py-1.5 text-xs font-medium text-[#CBD5E7] transition-colors hover:border-white/25 hover:text-white whitespace-nowrap ${
                  isProducing ? 'pointer-events-none opacity-40' : ''
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                <span>Impor TXT / SRT / LRC</span>
              </label>
            </div>
          </div>

          <textarea
            ref={lyricsTextareaRef}
            id="v3-lyrics-textarea"
            data-testid="v3-lyrics-textarea"
            rows={4}
            value={draft.rawLyricsText}
            disabled={isProducing}
            onChange={(e) => {
              const val = e.target.value;
              allowZeroLyricsConfirmedRef.current = false;
              setTranscriptionRecovery(null);
              setImportedLyrics(null);
              setImportedLyricsLabel(null);
              setRealignImportedWithAudio(false);
              setDraft((prev) => ({ ...prev, rawLyricsText: val }));
            }}
            placeholder="Kosongkan untuk transkripsi vokal otomatis dari audio. Atau tempel lirik asli Anda (Indonesia / Minang / daerah dipertahankan 100% verbatim) untuk forced alignment."
            className="mt-2 w-full rounded-xl border border-white/12 bg-[#090C14] px-4 py-3 text-sm leading-relaxed text-[#F8FAFC] placeholder:text-[#5E6B84] focus:border-[#D8BC94]/60 focus:outline-none disabled:opacity-50"
          />

          {importedLyricsLabel && (
            <div className="mt-2 space-y-1.5">
              <p className="text-xs text-emerald-300">{importedLyricsLabel}</p>
              {importedLyrics && importedLyrics.length > 0 && (
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#B8C4DD]">
                  <input
                    type="checkbox"
                    checked={realignImportedWithAudio}
                    disabled={isProducing}
                    onChange={(e) => setRealignImportedWithAudio(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-white/20 bg-[#090C14] accent-[#D8BC94]"
                  />
                  <span>Sesuaikan ulang timestamp SRT/LRC dengan vokal audio (Forced Alignment)</span>
                </label>
              )}
            </div>
          )}
        </div>

        {/* Collapsible Advanced Options (Closed by Default) */}
        <div className="mt-5 border-t border-white/8 pt-4">
          <button
            type="button"
            data-testid="v3-advanced-toggle"
            onClick={() => setShowAdvanced((v) => !v)}
            aria-expanded={showAdvanced}
            className="flex w-full items-center justify-between text-xs font-medium text-[#9AA6BE] transition-colors hover:text-[#E2E8F0]"
          >
            <span>Pengaturan Lanjutan (Opsional)</span>
            {showAdvanced ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </button>

          {showAdvanced && (
            <div className="mt-4 space-y-4">
              <div>
                <p className="text-xs font-medium text-[#CBD5E7]">Gaya Arahan Video</p>
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {CREATIVE_MODE_OPTIONS.map((opt) => {
                    const active = draft.creativeMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={isProducing}
                        onClick={() =>
                          setDraft((prev) => ({ ...prev, creativeMode: opt.id }))
                        }
                        aria-pressed={active}
                        className={`rounded-xl border p-3 text-left transition-colors ${
                          active
                            ? 'border-[#D8BC94]/60 bg-[#D8BC94]/10 text-[#F8FAFC]'
                            : 'border-white/10 bg-[#090C14] text-[#9AA6BE] hover:border-white/20'
                        }`}
                      >
                        <p className="text-xs font-semibold">{opt.label}</p>
                        <p className="mt-1 text-[11px] leading-snug text-[#8B97B0]">
                          {opt.desc}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label
                  htmlFor="v3-artist-input"
                  className="block text-xs font-medium text-[#CBD5E7]"
                >
                  Nama Artis / Channel
                </label>
                <input
                  id="v3-artist-input"
                  type="text"
                  value={draft.artist}
                  disabled={isProducing}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, artist: e.target.value }))
                  }
                  className="mt-1.5 w-full rounded-xl border border-white/12 bg-[#090C14] px-3.5 py-2.5 text-xs text-[#F8FAFC] focus:border-[#D8BC94]/60 focus:outline-none"
                />
              </div>
            </div>
          )}
        </div>

        {/* Single Primary Action CTA */}
        <div className="mt-6">
          <label className="mb-3 block text-sm text-[#F1DAB6]">
            Konfirmasi artis pengisi vokal
            <select value={confirmedArtist} disabled={isProducing} onChange={(event) => setConfirmedArtist(event.target.value as PrimaryArtistId | '')} className="mt-1 block w-full rounded-xl border border-white/12 bg-[#090C14] p-3 text-white">
              <option value="">Pilih saat klasifikasi belum tersedia</option>
              <option value="sidaps_male">SIDAPS Laki-laki</option>
              <option value="sidaps_female">SIDAPS Perempuan</option>
              <option value="sidaps_duet">Duet SIDAPS · bagian vokal perlu diperiksa</option>
            </select>
          </label>
          <button
            type="button"
            data-testid="v3-create-video-btn"
            disabled={!readiness.ready || isProducing}
            onClick={() => void runAutomaticProduction()}
            className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-[#D8BC94] px-6 py-4 text-sm font-semibold tracking-wide text-[#07090F] transition-colors hover:bg-[#E7CFA9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D8BC94] disabled:cursor-not-allowed disabled:bg-[#232938] disabled:text-[#6B778F]"
          >
            {isProducing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>MEMPRODUKSI VIDEO MUSIK...</span>
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                <span>BUAT VIDEO MUSIK</span>
              </>
            )}
          </button>

          {!readiness.ready && !isProducing && (
            <p className="mt-2.5 text-center text-xs text-[#8B97B0]">
              {readiness.reason}
            </p>
          )}
        </div>

        {/* Real Step-by-Step Automatic Progress Panel */}
        {(isProducing || completedStages.length > 0 || failedStage || transcriptionRecovery) && (
          <div
            data-testid="v3-production-progress"
            role="status"
            aria-live="polite"
            className="mt-6 rounded-xl border border-white/10 bg-[#090C14] p-4 sm:p-5"
          >
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#D8BC94]">
              Proses Produksi Otomatis
            </p>

            <ol className="mt-3.5 space-y-2">
              {PRODUCTION_STAGES.map((stage) => {
                const done = completedStages.includes(stage.id);
                const active = isProducing && activeStage === stage.id;
                const errored =
                  failedStage?.stage === stage.id ||
                  (Boolean(transcriptionRecovery) && stage.id === 'preparing_lyrics');
                return (
                  <li
                    key={stage.id}
                    className="flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {errored ? (
                        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                      ) : done ? (
                        <Check className="h-4 w-4 shrink-0 text-emerald-400" />
                      ) : active ? (
                        <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#D8BC94]" />
                      ) : (
                        <span className="h-2 w-2 mx-1 shrink-0 rounded-full bg-white/15" />
                      )}
                      <span
                        className={
                          errored
                            ? 'font-medium text-amber-200'
                            : done
                              ? 'text-[#CBD5E7]'
                              : active
                                ? 'font-semibold text-[#F8FAFC]'
                                : 'text-[#64708A]'
                        }
                      >
                        {stage.label}
                      </span>
                    </div>
                    {active && (
                      <span className="hidden sm:inline truncate text-[11px] text-[#8B97B0]">
                        {stage.detail}
                      </span>
                    )}
                  </li>
                );
              })}
            </ol>

            {stageNotice && (
              <p className="mt-3.5 border-t border-white/8 pt-3 text-xs leading-relaxed text-[#B8C4DD]">
                {stageNotice}
              </p>
            )}

            {transcriptionRecovery && (
              <div
                role="alert"
                data-testid="v3-transcription-recovery"
                className="mt-3.5 space-y-3 rounded-lg border border-amber-400/35 bg-amber-950/30 px-4 py-3.5 text-xs text-amber-100"
              >
                <div>
                  <p className="font-semibold text-amber-100">{transcriptionRecovery.message}</p>
                  {transcriptionRecovery.detail && (
                    <p className="mt-1 leading-relaxed text-amber-200/85">
                      {transcriptionRecovery.detail}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-testid="v3-retry-transcription-btn"
                    onClick={() =>
                      void runAutomaticProduction('preparing_lyrics', { bypassCache: true })
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#D8BC94] px-3.5 py-2 text-xs font-semibold text-[#07090F] transition-colors hover:bg-[#E7CFA9]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Coba Lagi</span>
                  </button>
                  <button
                    type="button"
                    data-testid="v3-enter-manual-lyrics-btn"
                    onClick={() => {
                      setTranscriptionRecovery(null);
                      lyricsTextareaRef.current?.focus();
                      lyricsTextareaRef.current?.scrollIntoView({
                        behavior: 'smooth',
                        block: 'center',
                      });
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-[#0E121B] px-3.5 py-2 text-xs font-medium text-[#F8FAFC] transition-colors hover:border-[#D8BC94]/60"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    <span>Masukkan Lirik Manual</span>
                  </button>
                  <button
                    type="button"
                    data-testid="v3-continue-no-subtitles-btn"
                    onClick={() =>
                      void runAutomaticProduction('preparing_lyrics', { allowZeroLyrics: true })
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 px-3.5 py-2 text-xs font-medium text-[#CBD5E7] transition-colors hover:border-white/30 hover:text-white"
                  >
                    <span>Lanjut Tanpa Subtitle</span>
                  </button>
                </div>
              </div>
            )}

            {failedStage && (
              <div
                role="alert"
                className="mt-3.5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-rose-400/30 bg-rose-950/35 px-3.5 py-3 text-xs text-rose-200"
              >
                <span className="min-w-0">{failedStage.message}</span>
                <button
                  type="button"
                  data-testid="v3-retry-production-btn"
                  onClick={() => void runAutomaticProduction(failedStage.stage)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#D8BC94] px-3.5 py-1.5 text-xs font-semibold text-[#07090F] transition-colors hover:bg-[#E7CFA9] whitespace-nowrap shrink-0"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Coba Lagi</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
