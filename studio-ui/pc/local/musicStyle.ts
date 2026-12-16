const styles = {
  acoustic: {
    name: 'Pop akustik', pattern: /\b(acoustic pop|pop akustik|fingerstyle|fingerpick(?:ed|ing)?)\b/i,
    bpm: 88, arrangement: 'Fingerstyle guitar leads, piano answers phrases, organic backbeat and warm bass.',
    pulse: 'organic soft backbeat', lead: 'fingerstyle acoustic guitar', support: 'warm bass and piano fills',
  },
  cinematic: {
    name: 'Balada piano dan string', pattern: /\b(cinematic|sinematik|piano ballad|balada piano|orchestral)\b/i,
    bpm: 78, arrangement: 'Piano motifs, legato string responses and gradual orchestral swells.',
    pulse: 'soft brushes and gradual builds', lead: 'lyrical piano', support: 'legato violin and cello',
  },
  auto: {
    name: 'Aransemen otomatis', pattern: null, bpm: undefined,
    arrangement: 'Instruments leave space for the vocal, then answer phrases and build dynamically.',
    pulse: 'follow the requested style', lead: 'lead instrument from user style', support: 'rhythm and harmony',
  },
};

export function interpretMusicStyle(description: string) {
  const profile = styles.acoustic.pattern.test(description) ? styles.acoustic
    : styles.cinematic.pattern.test(description) ? styles.cinematic : styles.auto;
  const requestedBpm = Number(/\b(\d{2,3})\s*bpm\b/i.exec(description)?.[1]);
  const bpm = requestedBpm >= 30 && requestedBpm <= 300 ? requestedBpm : profile.bpm;
  const meter = /\b([2346])\s*\/\s*(?:4|8)\b/.exec(description)?.[0].replace(/\s/g, '');
  const timesignature = meter === '2/4' || meter === '3/4' || meter === '6/8' ? meter[0] : '4';
  const explicitKey = /\b([A-G])([#♯b♭]?)\s+(major|minor|mayor|min[oó]r)\b/i.exec(description);
  const keyscale = explicitKey
    ? `${explicitKey[1].toUpperCase()}${explicitKey[2].replace('♯', '#').replace('♭', 'b')} ${/^maj|^may/i.test(explicitKey[3]) ? 'major' : 'minor'}`
    : undefined;
  return { name: profile.name, bpm, keyscale, timesignature, arrangement: profile.arrangement,
    pulse: profile.pulse, lead: profile.lead, support: profile.support };
}
