// Genre prompts feed ACE-Step's caption. BPM remains a target.
const profiles = {
  'Pop Indonesia': [88, 'Indonesian pop, piano and acoustic guitar, tight pop drums, warm bass, conversational phrasing and a melodic chorus'],
  'Pop Minang': [90, 'Pop Minang, talempong motifs, suling answers, lilting gendang groove, restrained Minang ornamentation'],
  'Minang tradisional': [98, 'Minangkabau traditional music, talempong interlock, saluang and gandang, flowing regional vocal ornaments'],
  'Melayu': [84, 'Malay pop, gambus and accordion, rebana ornaments, lilting bass and fluid Malay melisma'],
  'Dangdut': [104, 'Dangdut, syncopated kendang, rounded electric bass, bamboo flute answers, articulated dangdut ornaments'],
  'Koplo': [122, 'Dangdut koplo, fast interlocking kendang accents, electric bass, call-and-response organ, energetic phrases'],
  'Slow Rock': [78, 'slow rock, overdriven guitar swells, deep backbeat, melodic bass, sustained dynamic lead vocals'],
  'Rock': [118, 'rock, distorted guitar riffs, steady electric bass, hard backbeat, clean forceful sung hooks'],
  'Acoustic': [88, 'acoustic pop, fingerpicked guitar, warm bass, sparse drums, clear unforced singing'],
  'Ballad': [76, 'piano ballad, warm strings and soft brushes, breath between phrases, gradual dynamic lift'],
  'Jazz': [104, 'small jazz ensemble, swung ride, walking bass, piano comping, elastic phrasing'],
  'Blues': [86, 'twelve-bar blues feel, shuffle drums, guitar answers and blues vocal inflections'],
  'R&B': [88, 'R&B, syncopated kick, Rhodes, deep bass, smooth melodic phrases and sparse fills'],
  'Soul': [92, 'soul, pocket drums, warm organ and bass, dynamic call-and-response'],
  'Hip Hop': [90, 'hip hop, boom bap drum pocket, rounded bass and clear rhythmic vocal delivery'],
  'Rap': [94, 'rap, defined kick and snare, sparse harmonic loop, clear rhythmic syllables'],
  'EDM': [126, 'EDM, four-on-the-floor kick, sidechained synth bass, defined buildup and melodic drop'],
  'Lo-fi': [76, 'lo-fi, soft laid-back drums, mellow piano and warm bass with gentle texture'],
  'Orchestral': [82, 'orchestral, layered strings, woodwind countermelody, restrained orchestral percussion'],
  'Cinematic': [76, 'cinematic, piano motif, gradual string swells, wide dynamics, clear final cadence'],
  'Reggae': [82, 'reggae, one-drop drum pattern, offbeat guitar, deep melodic bass and relaxed phrasing'],
  'Country': [98, 'country, acoustic strums, pedal steel fills, clean bass and direct storytelling'],
  'Gospel': [94, 'gospel, piano and organ, responsive rhythmic phrases, dynamic vocal lifts'],
  'Custom Genre': [undefined, ''],
} as const;

export const musicGenres = Object.keys(profiles);
export function genreDirection(genre: string) {
  if (!Object.hasOwn(profiles, genre)) return;
  const [bpm, caption] = profiles[genre as keyof typeof profiles];
  return { bpm, caption };
}
