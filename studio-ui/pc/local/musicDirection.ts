import { genreDirection } from './musicGenres';
import { interpretMusicStyle } from './musicStyle';

export const maxMusicLyrics = 4096;
export const maxMusicDirection = 200;
const captionLimit = 512;

const voices = {
  F01: 'Indonesian female mezzo-soprano',
  M01: 'Indonesian male baritenor',
};
export type Voice = keyof typeof voices | 'instrumental';
export type MusicPreferences = { genre?: string; language?: 'id' | 'en' | 'ms' | 'min'; bpm?: number; key?: string;
  meter?: '2' | '3' | '4' | '6' };

const parts = {
  intro: { energy: 'low', phrase: 'instrumental motif', instruments: 'piano motif', transition: 'introduce the melody' },
  verse: { energy: 'low', phrase: 'intimate connected melody', instruments: 'fingerpicked guitar and sparse piano', transition: 'leave breathing space between thoughts' },
  'pre-chorus': { energy: 'rising', phrase: 'rising phrases', instruments: 'bass and light drums', transition: 'build toward the hook' },
  chorus: { energy: 'open', phrase: 'clear sustained hook', instruments: 'natural drums, melodic bass and strings', transition: 'let instruments answer the vocal' },
  bridge: { energy: 'reduced', phrase: 'vulnerable contrast', instruments: 'cello and piano', transition: 'reduce the groove before the final chorus' },
  instrumental: { energy: 'varied', phrase: 'instrumental response', instruments: 'piano and acoustic guitar', transition: 'echo the vocal motif' },
  outro: { energy: 'resolved', phrase: 'sing every closing line in a gentle cadence', instruments: 'sparse piano and guitar', transition: 'resolve after the last lyric' },
};

function sectionType(label: string): keyof typeof parts {
  const name = label.toLowerCase().replace(/[\s-]+/g, ' ');
  if (name.includes('pre chorus')) return 'pre-chorus';
  if (name.includes('chorus')) return 'chorus';
  if (/^(intro|bridge|instrumental|outro)$/.test(name)) return name as keyof typeof parts;
  return 'verse';
}

export function directMusic(lyrics: string, direction: string, voice: Voice, duration: number, options: MusicPreferences = {}) {
  const inferred = interpretMusicStyle(direction);
  const genre = options.genre ? genreDirection(options.genre) : undefined;
  const style = { ...inferred, name: options.genre ?? inferred.name,
    bpm: options.bpm ?? inferred.bpm ?? genre?.bpm, keyscale: options.key ?? inferred.keyscale,
    timesignature: options.meter ?? inferred.timesignature };
  const chunks = lyrics.split(/\r?\n(?=\[[^\]\r\n]+\][\t ]*(?:\r?\n|$))/);
  const sections = chunks.filter((chunk) => chunk.trim()).map((chunk) => {
    const label = /^\[([^\]]+)\]/.exec(chunk)?.[1] ?? 'Verse';
    const type = sectionType(label);
    const text = chunk.replace(/^\[[^\]]+\][\t ]*/, '').trim();
    const words = text.match(/[\p{L}\p{N}]+/gu) ?? [];
    const weight = type === 'outro' && words.length ? Math.max(words.length, 13) : Math.max(words.length, 4);
    return { label, type, lyrics: text, weight, ...parts[type] };
  });
  const totalWeight = sections.reduce((sum, part) => sum + part.weight, 0);
  let offset = 0;
  const timeline = sections.map(({ weight, ...part }) => {
    const start = Math.round(offset * duration / totalWeight);
    offset += weight;
    const end = Math.round(offset * duration / totalWeight);
    const lead = part.type === 'outro' ? `${style.lead} reprise` : style.lead;
    const instruments = style.name === 'Aransemen otomatis' ? part.instruments
      : part.energy === 'low' || part.type === 'outro' ? lead : `${lead}, ${style.support}`;
    return { ...part, start, end, instruments,
      beat: style.bpm ? Math.round(start * style.bpm / 60) : null };
  });
  const ending = timeline.some((part) => part.type === 'outro' && part.lyrics)
    ? 'Sing all closing lines in a gentle cadence.' : '';
  const arc = /\b(berdamai|melangkah|kupilih|merelakan)\b/i.test(lyrics)
    ? 'Intimate longing, rising hook and warm resolution.' : '';
  const language = options.language ?? 'id';
  const languageName = { id: 'Indonesian', en: 'English', ms: 'Malay', min: 'Minangkabau' }[language];
  const vocal = voice === 'instrumental' ? 'Instrumental, no singing or spoken voices.'
    : `${languageName} lyrics, ${voice === 'F01' ? 'female mezzo-soprano' : 'male baritenor'}, clear sung words, natural phrasing.`;
  const caption = [vocal, genre?.caption, direction.trim(), !genre?.caption && style.arrangement, ending || arc]
    .filter(Boolean).join(' ');
  if (caption.length > captionLimit || lyrics.length > maxMusicLyrics) {
    throw new Error('Arahan musik atau lirik melampaui batas ACE-Step.');
  }
  return { caption, lyrics, timeline, duration, vocal_language: voice === 'instrumental' || language === 'min' ? 'unknown' : language, timesignature: style.timesignature,
    bpm: style.bpm, keyscale: style.keyscale, style };
}
