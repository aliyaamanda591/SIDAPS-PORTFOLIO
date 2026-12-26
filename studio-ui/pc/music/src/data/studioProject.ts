/**
 * SIDAPS MUSIC STUDIO V2 — Reusable Multi-Song Project Schema & Creative Director Engine
 *
 * Strictly decouples permanent studio animation/audio/rendering engines from dynamic
 * per-song project data so SIDAPS MUSIC can produce unlimited music videos without
 * hardcoding any single song's title, duration, audio, lyrics, or scenes.
 */

import {
  clamp,
  smoothstep,
  type LyricCue,
  type SceneId,
  type StoryScene,
  type ActiveSceneState,
} from './songTimeline';
import {
  buildVocalIntervalsFromLyrics,
  type VisemeEvent,
  type VocalInterval,
} from '../animation/lipSyncEngine';
import type { ChordCue, GuitarSegment, GuitarTechnique } from '../animation/acousticGuitarRig';
import { DEFAULT_BRANDING_CONFIG, type BrandingConfig } from '../animation/brandingRenderer';
import type { WardrobeStyle } from '../animation/characterRig';
import type { MusicAnalysisReport } from '../audio/offlineAudioAnalyzer';
import { alignLyricsWithDspVocalEnvelope } from '../audio/lyricAlignmentEngine';
import {
  generateAutomaticCreativePlan,
  type CreativeDirectionPlanV21,
  type StoryboardSceneV21,
} from '../director/creativeDirector';
import type {
  CreativeDirectionMode,
  HybridMixSummary,
  VocalPerformanceSegment,
} from '../director/vocalPerformanceDirector';
import type { OpeningCreativeSignature } from '../director/storyDirector';
import type { VocalCastingResult } from '../director/vocalCasting';

export type ProjectRendererId =
  | 'lelaki-biasa'
  | 'masih-tentang-kamu'
  | 'studio-v2-generic'
  | 'studio-v21-cinematic';

export type PerformanceMode =
  | 'acoustic-guitar-seated'
  | 'acoustic-guitar-standing'
  | 'acoustic-hybrid'
  | 'vocal-cinematic'
  | 'piano-session'
  | 'stage-band';

export type InstrumentKind =
  | 'acoustic-guitar'
  | 'piano'
  | 'electric-guitar'
  | 'microphone'
  | 'none';

export type OutfitPreset = 'canonical-navy' | 'charcoal-navy' | 'warm-earth-navy';

export type OpeningStyle = 'AUTO' | 'intimate-room' | 'night-window' | 'minimal-title';
export type EndingStyle = 'AUTO' | 'natural-guitar-rest' | 'look-back-fade' | 'minimal-credits';

export interface ExportHistoryEntry {
  id: string;
  exportedAt: string;
  filename: string;
  format: string;
  sizeLabel: string;
  aspectRatio: string;
  durationSec: number;
  downloadUrl?: string;
}

export interface PreviewPreset {
  id: string;
  code: 'A' | 'B' | 'C' | 'D' | 'E';
  label: string;
  subtitle: string;
  time: number;
  checkNote: string;
}

export interface ShortsPreset {
  id: string;
  label: string;
  start: number;
  end: number;
  caption: string;
}

export interface ThumbnailPreset {
  id: 'A' | 'B' | 'C';
  name: string;
  concept: string;
  subtitleTag: string;
  previewTime: number;
  moodTone: 'intimate-acoustic' | 'journey-horizon' | 'family-warmth';
}

export interface StudioProject {
  id: string;
  title: string;
  artist: string;
  version: string;
  rendererId: ProjectRendererId;
  visualPresentation?: "vocalist-stage" | "classic";
  isBuiltInPreset?: boolean;
  createdAt: string;
  updatedAt: string;

  // Audio & Master Clock settings (strictly isolated per project)
  audioId?: string;
  audioSrc: string;
  audioFileName: string;
  duration: number;
  bpm: number;
  /** True only when user explicitly overrides DSP/AI detected BPM */
  bpmManualOverride?: boolean;
  vocalStemUrl?: string | null;
  vocalStemFileName?: string | null;

  // Creative Direction & Character Lock
  genre: string;
  mood: string;
  themeSummary: string;
  characterLocked: true;
  performanceMode: PerformanceMode;
  instrument: InstrumentKind;
  outfitPreset: OutfitPreset;
  wardrobeStyle?: WardrobeStyle;
  openingStyle: OpeningStyle;
  endingStyle: EndingStyle;
  resolvedOpeningStyle: Exclude<OpeningStyle, 'AUTO'>;
  resolvedEndingStyle: Exclude<EndingStyle, 'AUTO'>;
  palette: [string, string, string, string];

  // Dynamic Timelines
  scenes: StoryScene[];
  storyboardV21?: StoryboardSceneV21[];
  creativePlan?: CreativeDirectionPlanV21;
  musicReport?: MusicAnalysisReport | null;
  /** V2.3 Preserved raw lyrics text — NEVER lost on alignment failure or storyboard regeneration */
  rawLyricsText?: string;
  /** V3.1 Isolated user-entered manual lyrics (kept separate from auto-transcription) */
  userProvidedLyrics?: string;
  /** V3.1 Isolated auto-transcribed lyrics cached per project */
  autoTranscriptionLyrics?: LyricCue[];
  /** V3.1 Subtitle highlight mode: default false = crisp 2-line natural subtitles; true = validated word karaoke */
  karaokeHighlightEnabled?: boolean;
  /** V3.1 Honest provenance metadata from chunked audio transcription / forced alignment */
  transcriptionMeta?: {
    modelUsed: string;
    chunkCount: number;
    chunksSucceeded: number;
    chunksFailed: number;
    vocalPreprocessed: boolean;
    stemSeparationNote: string;
    failedChunkRanges?: Array<{ chunkIndex: number; start: number; end: number; error: string }>;
    completedAt?: string;
  };
  /** V2.3 Honest provenance/status of active lyric alignment */
  lyricAlignmentStatus?: 'aligned' | 'transcribed' | 'dsp-estimated' | 'imported' | 'raw-unaligned' | 'none';
  /** V2.3 Hybrid Creative Direction Mode (default 'hybrid') */
  creativeMode?: CreativeDirectionMode;
  /** V2.3 Dedicated vocal performance timeline synchronized to actual vocals */
  vocalPerformanceTrack?: VocalPerformanceSegment[];
  /** V2.3 Duration-weighted Performance/Narrative/Support ratio summary */
  hybridMix?: HybridMixSummary;
  /** V3.4 Automatic Vocal Classification & Artist Casting (Male / Female / Duet) */
  vocalCasting?: VocalCastingResult;
  /** V3.4 Dynamic Opening Creative Signature for cross-song anti-repetition */
  openingSignature?: OpeningCreativeSignature;
  lyrics: LyricCue[];
  vocalIntervals: VocalInterval[];
  manualVisemes: VisemeEvent[];
  guitarSegments: GuitarSegment[];
  chordTimeline: ChordCue[];

  // Studio Previews, Shorts & Thumbnails
  previewPresets: PreviewPreset[];
  shortsPresets: ShortsPreset[];
  thumbnailPresets: ThumbnailPreset[];

  // Universal Silver Watermark & Branding
  branding: BrandingConfig;

  // Verified local export history (populated only after real MediaRecorder exports)
  exportHistory?: ExportHistoryEntry[];
}

export function getOutfitColors(preset: OutfitPreset): {
  jacketBase: string;
  jacketDark: string;
  jacketHighlight: string;
  shirtBase: string;
  shirtShadow: string;
} | undefined {
  if (preset === 'canonical-navy') return undefined; // 100% SIDAPS_CHARACTER_SPEC default
  if (preset === 'charcoal-navy') {
    return {
      jacketBase: '#182334',
      jacketDark: '#0D1420',
      jacketHighlight: '#2C3D58',
      shirtBase: '#F2F4F8',
      shirtShadow: '#CBD3E0',
    };
  }
  return {
    jacketBase: '#17253D',
    jacketDark: '#0C1628',
    jacketHighlight: '#2B4064',
    shirtBase: '#F5EFE6',
    shirtShadow: '#D7CABB',
  };
}

/**
 * Dynamic scene evaluator that works for ANY StudioProject (never tied to a single song).
 */
export function getActiveSceneForProject(
  time: number,
  project: StudioProject,
): ActiveSceneState {
  const scenes = project.scenes;
  const safeDur = Math.max(1, project.duration);
  const t = clamp(time, 0, safeDur);

  let sceneIndex = scenes.length - 1;
  for (let i = 0; i < scenes.length; i++) {
    if (t >= scenes[i].start && t < scenes[i].end) {
      sceneIndex = i;
      break;
    }
  }

  const scene = scenes[Math.max(0, sceneIndex)];
  const nextScene = sceneIndex < scenes.length - 1 ? scenes[sceneIndex + 1] : null;
  const duration = Math.max(0.1, scene.end - scene.start);
  const localTime = t - scene.start;
  const progress = clamp(localTime / duration, 0, 1);

  const transitionWindow = 1.25;
  const transitionOut =
    nextScene !== null ? smoothstep(scene.end - transitionWindow, scene.end, t) : 0;

  // Optional warm memory/bridge blend for songs with memory triggers
  let flashbackBlend = 0;
  for (const cue of project.lyrics) {
    if (cue.isMemoryTrigger && t >= cue.start - 0.3 && t <= cue.end + 0.6) {
      const enter = smoothstep(cue.start - 0.3, cue.start + 0.45, t);
      const exit = 1 - smoothstep(cue.end - 0.2, cue.end + 0.6, t);
      flashbackBlend = Math.max(flashbackBlend, enter * exit * 0.78);
    }
  }

  const fadeFromBlack = smoothstep(0.0, 2.0, t);
  const fadeToBlack = smoothstep(Math.max(0, safeDur - 0.85), safeDur, t);

  return {
    scene,
    nextScene,
    localTime,
    progress,
    transitionOut,
    flashbackBlend: clamp(flashbackBlend, 0, 1),
    fadeToBlack,
    fadeFromBlack,
  };
}

/**
 * Generates standard .lrc synchronized lyrics file from a project's LyricCue[].
 */
export function generateLrc(cues: LyricCue[], title?: string, artist?: string): string {
  const header: string[] = [];
  if (title) header.push(`[ti:${title}]`);
  if (artist) header.push(`[ar:${artist}]`);
  header.push('[by:SIDAPS MUSIC STUDIO V2]');

  const lines = cues.map((cue) => {
    const mins = Math.floor(cue.start / 60);
    const secs = cue.start % 60;
    const whole = Math.floor(secs);
    const hundredths = Math.min(99, Math.round((secs - whole) * 100));
    const ts = `[${String(mins).padStart(2, '0')}:${String(whole).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}]`;
    return `${ts}${cue.text}`;
  });

  return [...header, ...lines].join('\n') + '\n';
}

/**
 * Parses standard .lrc synchronized lyrics into LyricCue[].
 */
export function parseLrc(
  lrcText: string,
  duration: number,
  scenes?: StoryScene[],
): { cues: LyricCue[]; error: string | null } {
  const lines = lrcText.split(/\r?\n/);
  const parsed: Array<{ start: number; text: string }> = [];

  for (const raw of lines) {
    const matches = [...raw.matchAll(/\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g)];
    if (matches.length === 0) continue;
    const text = raw.replace(/\[[^\]]+\]/g, '').trim();
    if (!text) continue;

    for (const m of matches) {
      const mins = Number(m[1]);
      const secs = Number(m[2]);
      const fracStr = m[3] ?? '0';
      const frac = fracStr.length === 3 ? Number(fracStr) / 1000 : Number(fracStr) / 100;
      parsed.push({ start: mins * 60 + secs + frac, text });
    }
  }

  if (parsed.length === 0) {
    return { cues: [], error: 'Tidak ditemukan timestamp LRC yang valid (contoh: [00:12.40] Lirik).' };
  }

  parsed.sort((a, b) => a.start - b.start);

  const inferSec = (t: number): SceneId => {
    if (scenes && scenes.length > 0) {
      const found = scenes.find((s) => t >= s.start && t < s.end);
      return found ? found.id : scenes[scenes.length - 1].id;
    }
    return 'verse1';
  };

  const cues: LyricCue[] = parsed.map((item, idx) => {
    const nextStart = idx + 1 < parsed.length ? parsed[idx + 1].start : Math.min(duration, item.start + 4.2);
    const end = Math.max(item.start + 0.6, Math.min(nextStart - 0.08, item.start + 6.5));
    return {
      id: idx + 1,
      section: inferSec(item.start),
      start: Number(item.start.toFixed(3)),
      end: Number(Math.min(duration, end).toFixed(3)),
      text: item.text,
    };
  });

  return { cues, error: null };
}

/**
 * Parses plain .txt lyrics (with optional [Intro], [Verse 1], [Chorus], [Bridge], [Outro] markers)
 * and distributes timestamps proportionally across the audio duration as a clean editable baseline.
 */
export function parsePlainLyricsTxt(
  rawText: string,
  duration: number,
): { cues: LyricCue[]; detectedSections: string[] } {
  const safeDur = Math.max(15, duration);
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  let currentSection: SceneId = 'intro';
  const detectedSections: string[] = [];
  const entries: Array<{ section: SceneId; text: string }> = [];

  for (const line of lines) {
    const secMatch = line.match(/^\[(.+)\]$/);
    if (secMatch) {
      const label = secMatch[1].toLowerCase();
      detectedSections.push(secMatch[1]);
      if (label.includes('intro')) currentSection = 'intro';
      else if (label.includes('verse 2') || label.includes('bait 2')) currentSection = 'verse2';
      else if (label.includes('verse') || label.includes('bait')) currentSection = 'verse1';
      else if (label.includes('pre-chorus 2') || label.includes('pre chorus 2')) currentSection = 'preChorus2';
      else if (label.includes('pre-chorus') || label.includes('pre chorus')) currentSection = 'preChorus1';
      else if (label.includes('final chorus') || label.includes('chorus 3')) currentSection = 'finalChorus';
      else if (label.includes('chorus 2') || label.includes('reff 2')) currentSection = 'chorus2';
      else if (label.includes('chorus') || label.includes('reff')) currentSection = 'chorus1';
      else if (label.includes('bridge')) currentSection = 'bridge';
      else if (label.includes('outro')) currentSection = 'outro';
      else if (label.includes('instrumental') || label.includes('solo')) currentSection = 'postChorus';
      continue;
    }

    // Ignore metadata headers like "JUDUL:" or pure divider lines
    if (/^(judul|title|artist|artis|tempo|bpm)\s*:/i.test(line) || /^[━═─-]{3,}$/.test(line)) {
      continue;
    }
    entries.push({ section: currentSection, text: line });
  }

  if (entries.length === 0) {
    return { cues: [], detectedSections };
  }

  // Reserve brief intro & outro breathing room
  const startOffset = Math.min(8, safeDur * 0.05);
  const endLimit = Math.max(startOffset + 8, safeDur - Math.min(10, safeDur * 0.06));
  const usable = endLimit - startOffset;
  const slot = usable / entries.length;

  const cues: LyricCue[] = entries.map((e, idx) => {
    const start = startOffset + idx * slot;
    const end = Math.min(endLimit, start + Math.max(1.2, slot * 0.92));
    return {
      id: idx + 1,
      section: e.section,
      start: Number(start.toFixed(2)),
      end: Number(end.toFixed(2)),
      text: e.text,
    };
  });

  return { cues, detectedSections };
}

export interface CreativeDirectionRecommendation {
  performanceMode: PerformanceMode;
  instrument: InstrumentKind;
  outfitPreset: OutfitPreset;
  openingStyle: Exclude<OpeningStyle, 'AUTO'>;
  endingStyle: Exclude<EndingStyle, 'AUTO'>;
  palette: [string, string, string, string];
  suggestedChords: string[];
  rationale: string;
}

/**
 * Permanent approved SIDAPS MUSIC STUDIO V2 animation standard.
 * Locked per user approval so every future music video preserves the exact same
 * 2D cartoon illustration style, canonical character identity, acoustic guitar rig,
 * 8-viseme lip-sync, natural palette, and 11-scene cinematic pacing.
 */
export const SIDAPS_SIGNATURE_ANIMATION_LOCK = Object.freeze({
  version: '2.0-locked',
  rendererId: 'studio-v2-generic' as ProjectRendererId,
  characterLocked: true as const,
  performanceMode: 'acoustic-hybrid' as PerformanceMode,
  instrument: 'acoustic-guitar' as InstrumentKind,
  outfitPreset: 'canonical-navy' as OutfitPreset,
  openingStyle: 'intimate-room' as Exclude<OpeningStyle, 'AUTO'>,
  endingStyle: 'natural-guitar-rest' as Exclude<EndingStyle, 'AUTO'>,
  palette: ['#0E1A30', '#1E2738', '#9A6B44', '#D9A87E'] as [string, string, string, string],
  sceneCount: 11,
});

/**
 * Permanent `AUTO` Creative Director engine for future SIDAPS MUSIC songs.
 * Preserves the locked SIDAPS Signature 2D Acoustic Animation Standard across all new songs
 * while adapting musical chord voicing and creative notes to each song's theme.
 */
export function recommendCreativeDirection(input: {
  genre: string;
  mood: string;
  lyricsText: string;
  bpm?: number;
}): CreativeDirectionRecommendation {
  const combined = `${input.genre} ${input.mood} ${input.lyricsText}`.toLowerCase();
  const isFamilyOrLife = /ayah|ibu|rumah|keluarga|perjuangan|hidup|mimpi|lelaki|pulang|doa|harap/.test(combined);
  const isRainOrNight = /hujan|malam|kota|kafe|bayang|kenangan|lampu/.test(combined);

  const suggestedChords = isFamilyOrLife
    ? ['G', 'D/F#', 'Em', 'C', 'Am', 'D']
    : isRainOrNight
      ? ['Em', 'C', 'G', 'D', 'Am', 'Bm']
      : ['C', 'G', 'Am', 'F', 'Em', 'D'];

  const rationale = isFamilyOrLife
    ? 'Standar Animasi SIDAPS V2 terkunci: karakter kanonik berjaket navy + gitar akustik 2D, 11 adegan sinematik natural (kamar sederhana, jalan senja, bridge hangat, hingga fajar lembut).'
    : isRainOrNight
      ? 'Standar Animasi SIDAPS V2 terkunci: karakter kanonik + gitar akustik 2D dengan suasana malam tenang, lip-sync 8-viseme, dan transisi sinematik 11 adegan.'
      : 'Standar Animasi SIDAPS V2 terkunci: mempertahankan gaya animasi 2D, karakter kanonik, gitar akustik 10 teknik, dan palet natural untuk konsistensi semua video berikutnya.';

  return {
    performanceMode: SIDAPS_SIGNATURE_ANIMATION_LOCK.performanceMode,
    instrument: SIDAPS_SIGNATURE_ANIMATION_LOCK.instrument,
    outfitPreset: SIDAPS_SIGNATURE_ANIMATION_LOCK.outfitPreset,
    openingStyle: SIDAPS_SIGNATURE_ANIMATION_LOCK.openingStyle,
    endingStyle: SIDAPS_SIGNATURE_ANIMATION_LOCK.endingStyle,
    palette: [...SIDAPS_SIGNATURE_ANIMATION_LOCK.palette] as [string, string, string, string],
    suggestedChords,
    rationale,
  };
}

/**
 * V2.3 Deterministic Lyric Recovery Helper:
 * Strips UTF-8 BOM, preserves verbatim Indonesian/regional words, and aligns raw lyrics
 * cleanly against DSP vocal regions so raw text can ALWAYS be recovered into synced cues.
 */
export function recoverLyricsFromRawText(
  rawText: string,
  musicReport: MusicAnalysisReport | null | undefined,
  duration: number,
): LyricCue[] {
  const cleaned = rawText.replace(/^\uFEFF/, '').trim();
  if (!cleaned) return [];
  const safeDur = Math.max(5, Number.isFinite(duration) && duration > 0 ? duration : 180);
  return alignLyricsWithDspVocalEnvelope(
    cleaned,
    musicReport
      ? {
          duration: safeDur,
          vocalActiveRegions: musicReport.vocalActiveRegions ?? [],
          silenceIntervals: [],
        }
      : null,
    safeDur,
  );
}

/**
 * Creates a clean reusable StudioProject V2.3 Hybrid Music Video for any newly uploaded song.
 * Uses the Hybrid Creative Director + Vocal Performance Engine + Anti-Repetition Engine
 * while strictly preserving `rawLyricsText` and 100% SIDAPS Artist Identity Lock.
 */
export function createNewStudioProject(params: {
  title: string;
  artist?: string;
  audioId?: string;
  audioSrc: string;
  audioFileName: string;
  duration: number;
  bpm?: number;
  bpmManualOverride?: boolean;
  genre?: string;
  mood?: string;
  themeSummary?: string;
  lyrics?: LyricCue[];
  rawLyricsText?: string;
  userProvidedLyrics?: string;
  autoTranscriptionLyrics?: LyricCue[];
  karaokeHighlightEnabled?: boolean;
  transcriptionMeta?: StudioProject['transcriptionMeta'];
  lyricAlignmentStatus?: StudioProject['lyricAlignmentStatus'];
  creativeMode?: CreativeDirectionMode;
  performanceMode?: PerformanceMode | 'AUTO';
  instrument?: InstrumentKind | 'AUTO';
  outfitPreset?: OutfitPreset;
  wardrobeStyle?: WardrobeStyle | 'AUTO';
  openingStyle?: OpeningStyle;
  endingStyle?: EndingStyle;
  musicReport?: MusicAnalysisReport | null;
  creativePlan?: CreativeDirectionPlanV21 | null;
  vocalCasting?: VocalCastingResult;
  previousOpeningSignatures?: OpeningCreativeSignature[];
  visualPresentation?: StudioProject["visualPresentation"];
}): StudioProject {
  const safeDur = Math.max(5, Number.isFinite(params.duration) && params.duration > 0 ? params.duration : 180);
  const inputGenre = params.genre?.trim() || 'AUTO';
  const inputMood = params.mood?.trim() || 'AUTO';
  const creativeMode: CreativeDirectionMode = params.creativeMode ?? params.creativePlan?.creativeMode ?? 'hybrid';

  // Canonical BPM resolution: explicit manual override -> measured DSP/AI BPM -> provided BPM -> 92
  const bpm =
    params.bpmManualOverride && params.bpm && params.bpm >= 40 && params.bpm <= 220
      ? Number(params.bpm.toFixed(1))
      : params.musicReport?.estimatedBpm && params.musicReport.estimatedBpm >= 40
        ? Number(params.musicReport.estimatedBpm.toFixed(1))
        : params.bpm && params.bpm >= 40 && params.bpm <= 220
          ? Number(params.bpm.toFixed(1))
          : 92;

  const preservedRawLyrics = (params.rawLyricsText ?? '').replace(/^\uFEFF/, '').trim();
  const lyrics =
    params.lyrics && params.lyrics.length > 0
      ? params.lyrics
      : preservedRawLyrics
        ? recoverLyricsFromRawText(preservedRawLyrics, params.musicReport, safeDur)
        : [];

  const finalRawLyricsText =
    preservedRawLyrics || (lyrics.length > 0 ? lyrics.map((l) => l.text).join('\n') : '');

  const lyricAlignmentStatus: StudioProject['lyricAlignmentStatus'] =
    params.lyricAlignmentStatus ??
    (lyrics.length > 0
      ? lyrics[0].alignmentSource === 'gemini-transcribed-chunked'
        ? 'transcribed'
        : lyrics[0].alignmentSource === 'gemini-audio-aligned' || lyrics[0].alignmentSource === 'ctc-reference'
          ? 'aligned'
          : lyrics[0].alignmentSource === 'imported-srt' || lyrics[0].alignmentSource === 'imported-lrc'
            ? 'imported'
            : 'dsp-estimated'
      : finalRawLyricsText
        ? 'raw-unaligned'
        : 'none');

  const lyricsText = finalRawLyricsText || lyrics.map((l) => l.text).join('\n');

  const derivedFallbackTitle = params.audioFileName
    ? params.audioFileName
        .replace(/^.*[/\\]/, '')
        .replace(/\.(mp3|wav|m4a|ogg|aac|flac|webm)$/i, '')
        .replace(/[_-][0-9a-f]{6,12}$/i, '')
        .replace(/[\s_-]*usesuno\.?com/gi, '')
        .replace(/_/g, ' ')
        .replace(/[\s-]+$/g, '')
        .trim()
    : '';
  const resolvedTitle = params.title.trim() || derivedFallbackTitle || 'Karya Musik';

  const plan: CreativeDirectionPlanV21 =
    params.creativePlan ??
    generateAutomaticCreativePlan({
      title: resolvedTitle,
      genre: inputGenre,
      mood: inputMood,
      duration: safeDur,
      bpm,
      lyricsText,
      lyrics,
      musicReport: params.musicReport ?? null,
      forcedInstrument: params.instrument ?? 'AUTO',
      forcedWardrobe: params.wardrobeStyle ?? 'AUTO',
      creativeMode,
      vocalCasting: params.vocalCasting,
      previousOpeningSignatures: params.previousOpeningSignatures,
    });

  const genre = plan.resolvedGenre || (inputGenre !== 'AUTO' ? inputGenre : 'Contemporary Pop');
  const mood = plan.resolvedMood || (inputMood !== 'AUTO' ? inputMood : 'Expressive & Natural');

  const instrument: InstrumentKind =
    !params.instrument || params.instrument === 'AUTO'
      ? plan.instrumentSelection.instrument
      : params.instrument;

  const wardrobeStyle: WardrobeStyle =
    !params.wardrobeStyle || params.wardrobeStyle === 'AUTO'
      ? plan.wardrobe
      : params.wardrobeStyle;

  const defaultPerformanceMode: PerformanceMode =
    instrument === 'acoustic-guitar'
      ? 'acoustic-hybrid'
      : instrument === 'piano'
        ? 'piano-session'
        : instrument === 'electric-guitar'
          ? 'stage-band'
          : 'vocal-cinematic';

  const performanceMode: PerformanceMode =
    !params.performanceMode || params.performanceMode === 'AUTO'
      ? defaultPerformanceMode
      : params.performanceMode;

  const autoDir = recommendCreativeDirection({
    genre,
    mood,
    lyricsText,
    bpm,
  });

  const openingStyle = params.openingStyle ?? 'AUTO';
  const endingStyle = params.endingStyle ?? 'AUTO';
  const resolvedOpeningStyle = openingStyle === 'AUTO' ? autoDir.openingStyle : openingStyle;
  const resolvedEndingStyle = endingStyle === 'AUTO' ? autoDir.endingStyle : endingStyle;

  const storyboardV21: StoryboardSceneV21[] = plan.storyboard;
  const scenes: StoryScene[] = storyboardV21.map((sc) => ({
    id: sc.id,
    index: sc.index,
    sectionLabel: sc.sectionLabel,
    title: sc.title,
    start: sc.start,
    end: sc.end,
    cameraDirection: sc.cameraDirection,
    visualSummary: sc.visualSummary,
    moodPalette: sc.moodPalette,
    rainIntensity: sc.rainIntensity,
    windStrength: sc.windStrength,
    cameraDynamics: sc.cameraDynamics,
  }));

  const pct = (p: number) => Number((safeDur * p).toFixed(2));
  const vocalIntervals = buildVocalIntervalsFromLyrics(lyrics, safeDur, Math.max(0, safeDur - 3.5));

  const guitarSegments: GuitarSegment[] = scenes.map((sc, idx) => {
    let technique: GuitarTechnique = 'fingerstyle';
    let intensity = 0.65;
    if (instrument !== 'acoustic-guitar' && instrument !== 'electric-guitar') {
      technique = 'rest_position';
      intensity = 0;
    } else if (sc.id === 'intro') {
      technique = 'fingerstyle';
      intensity = 0.58;
    } else if (sc.id === 'verse1' || sc.id === 'verse2') {
      technique = 'soft_fingerpicking';
      intensity = 0.66;
    } else if (sc.id === 'preChorus1' || sc.id === 'preChorus2') {
      technique = 'downstroke';
      intensity = 0.78;
    } else if (sc.id === 'chorus1' || sc.id === 'chorus2' || sc.id === 'finalChorus') {
      technique = 'alternating_strumming';
      intensity = 0.92;
    } else if (sc.id === 'postChorus') {
      technique = 'acoustic_solo';
      intensity = 0.86;
    } else if (sc.id === 'bridge') {
      technique = 'soft_fingerpicking';
      intensity = 0.58;
    } else if (sc.id === 'outro') {
      technique = 'natural_ending';
      intensity = 0.35;
    }
    return {
      id: `g-${idx + 1}`,
      start: sc.start,
      end: sc.end,
      technique,
      intensity,
      label: sc.sectionLabel,
    };
  });

  // Auto-generate musical 4-beat chord cycle across duration
  const barSec = (60 / bpm) * 4;
  const chordTimeline: ChordCue[] = [];
  const chords = plan.suggestedChords.length > 0 ? plan.suggestedChords : autoDir.suggestedChords;
  let cursor = 0;
  let cIdx = 0;
  while (cursor < safeDur) {
    const next = Math.min(safeDur, cursor + barSec);
    chordTimeline.push({
      id: `ch-${cIdx + 1}`,
      start: Number(cursor.toFixed(2)),
      end: Number(next.toFixed(2)),
      chord: chords[cIdx % chords.length],
    });
    cursor = next;
    cIdx++;
  }

  const now = new Date().toISOString();
  const slug =
    resolvedTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'project-song';

  const pickTime = (idx: number, fallbackPct: number) => {
    const sc = storyboardV21[idx];
    return sc ? Number(((sc.start + sc.end) * 0.5).toFixed(2)) : pct(fallbackPct);
  };

  return {
    id: `${slug}-${Date.now().toString(36)}`,
    title: resolvedTitle,
    artist: params.artist?.trim() || 'SIDAPS MUSIC',
    version: '3.4',
    rendererId: 'studio-v21-cinematic',
    visualPresentation: params.visualPresentation ?? 'vocalist-stage',
    isBuiltInPreset: false,
    createdAt: now,
    updatedAt: now,
    audioId: params.audioId || `aud-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    audioSrc: params.audioSrc,
    audioFileName: params.audioFileName,
    duration: safeDur,
    bpm,
    bpmManualOverride: Boolean(params.bpmManualOverride),
    vocalStemUrl: null,
    vocalStemFileName: null,
    genre,
    mood,
    themeSummary: params.themeSummary?.trim() || plan.storySummary,
    characterLocked: true,
    performanceMode,
    instrument,
    outfitPreset: params.outfitPreset ?? 'canonical-navy',
    wardrobeStyle,
    openingStyle,
    endingStyle,
    resolvedOpeningStyle,
    resolvedEndingStyle,
    palette: plan.palette,
    scenes,
    storyboardV21,
    creativePlan: plan,
    musicReport: params.musicReport ?? null,
    rawLyricsText: finalRawLyricsText,
    userProvidedLyrics: params.userProvidedLyrics,
    autoTranscriptionLyrics: params.autoTranscriptionLyrics,
    karaokeHighlightEnabled: params.karaokeHighlightEnabled ?? false,
    transcriptionMeta: params.transcriptionMeta,
    lyricAlignmentStatus,
    creativeMode,
    vocalPerformanceTrack: plan.vocalPerformanceTrack,
    hybridMix: plan.hybridMix,
    vocalCasting: params.vocalCasting ?? plan.vocalCasting,
    openingSignature: plan.storyPlan?.openingSignature,
    lyrics,
    vocalIntervals,
    manualVisemes: [],
    guitarSegments,
    chordTimeline,
    previewPresets: [
      { id: 'prev-a', code: 'A', label: 'Intro', subtitle: storyboardV21[0]?.title ?? 'Pembuka', time: pickTime(0, 0.04), checkNote: 'Cek full-body grounding & pembuka' },
      { id: 'prev-b', code: 'B', label: 'Chorus 1', subtitle: storyboardV21[3]?.title ?? 'Chorus Utama', time: pickTime(3, 0.36), checkNote: 'Cek sinkronisasi vokal & instrumen' },
      { id: 'prev-c', code: 'C', label: 'Instrumental', subtitle: storyboardV21[4]?.title ?? 'Jeda', time: pickTime(4, 0.49), checkNote: 'Mulut wajib tertutup saat instrumental' },
      { id: 'prev-d', code: 'D', label: 'Bridge', subtitle: storyboardV21[Math.min(7, storyboardV21.length - 2)]?.title ?? 'Bridge', time: pickTime(Math.min(7, storyboardV21.length - 2), 0.78), checkNote: 'Cek close-up ekspresi wajah' },
      { id: 'prev-e', code: 'E', label: 'Outro', subtitle: storyboardV21[storyboardV21.length - 1]?.title ?? 'Penutup', time: pickTime(storyboardV21.length - 1, 0.94), checkNote: 'Cek penutup tenang & fade' },
    ],
    shortsPresets: [
      { id: 'short-chorus', label: 'Chorus Utama (9:16)', start: pct(0.32), end: Math.min(safeDur, pct(0.32) + 26), caption: 'Highlight Chorus' },
      { id: 'short-bridge', label: 'Bridge Emosional (9:16)', start: pct(0.75), end: Math.min(safeDur, pct(0.75) + 24), caption: 'Momen Bridge' },
    ],
    thumbnailPresets: [
      { id: 'A', name: 'Main Performance', concept: `${plan.lyricsAnalysis.themeLabel} · ${plan.instrumentSelection.instrument}`, subtitleTag: 'OFFICIAL MUSIC VIDEO', previewTime: pickTime(3, 0.36), moodTone: 'intimate-acoustic' },
      { id: 'B', name: 'Narrative Scene', concept: storyboardV21[2]?.title ?? 'Perjalanan Visual', subtitleTag: 'SIDAPS STUDIO V2.1', previewTime: pickTime(2, 0.25), moodTone: 'journey-horizon' },
      { id: 'C', name: 'Emotional Close-Up', concept: storyboardV21[Math.min(7, storyboardV21.length - 2)]?.title ?? 'Momen Refleksi', subtitleTag: 'SIDAPS MUSIC', previewTime: pickTime(Math.min(7, storyboardV21.length - 2), 0.78), moodTone: 'family-warmth' },
    ],
    branding: { ...DEFAULT_BRANDING_CONFIG },
    exportHistory: [],
  };
}
