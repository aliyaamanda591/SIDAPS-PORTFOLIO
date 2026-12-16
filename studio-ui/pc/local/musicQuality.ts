type LyricLine = { text: string; words: string[] };
type LyricSection = { title: string; lines: LyricLine[] };

function words(text: string) {
  return text.toLowerCase().normalize('NFKC').match(/[\p{L}\p{N}]+/gu) || [];
}

function sections(lyrics: string) {
  const parts: LyricSection[] = [{ title: 'Lirik', lines: [] }];
  for (const line of lyrics.split(/\r?\n/)) {
    const tag = /^\s*\[([^\]]+)\]\s*$/.exec(line);
    if (tag) parts.push({ title: tag[1], lines: [] });
    else {
      const tokens = words(line);
      if (tokens.length) parts.at(-1)!.lines.push({ text: line.trim(), words: tokens });
    }
  }
  return parts.filter((part) => part.lines.length);
}

export function assessEnding(lyrics: string, transcript: string) {
  const ending = sections(lyrics).at(-1);
  if (!ending || !/^(outro|penutup)$/i.test(ending.title.trim())) return null;
  const heard = words(transcript);
  let cursor = 0;
  const lines = ending.lines.map(({ text, words: intended }) => {
    const expected = intended.join('');
    const matches: { start: number; end: number }[] = [];
    for (let start = 0; start < heard.length; start++) {
      let phrase = '';
      for (let i = start; i < heard.length && phrase.length < expected.length; i++) {
        phrase += heard[i];
        if (phrase === expected) matches.push({ start, end: i + 1 });
        if (!expected.startsWith(phrase)) break;
      }
    }
    const next = matches.find((match) => match.start >= cursor);
    if (next) cursor = next.end;
    return { text, occurrences: matches.length, inOrder: next !== undefined };
  });
  const expectedCounts = new Map<string, number>();
  for (const line of ending.lines) {
    const text = line.words.join('');
    expectedCounts.set(text, (expectedCounts.get(text) ?? 0) + 1);
  }
  return { lines, needsReview: lines.some((line, index) => !line.inOrder ||
    line.occurrences !== expectedCounts.get(ending.lines[index].words.join(''))) };
}

export function estimateLyrics(lyrics: string) {
  const count = sections(lyrics).flatMap((part) => part.lines).reduce((sum, line) => sum + line.words.length, 0);
  return { count, minimumSeconds: Math.ceil(count / 2.1) };
}

export function assessLyrics(lyrics: string, transcript: string) {
  const parts = sections(lyrics);
  const intended = parts.flatMap((part) => part.lines.flatMap((line) => line.words));
  const heard = words(transcript.replace(/\[(?:musik|music|instrumental|silence|hening|applause|tepuk tangan|blank_audio)\]/gi, ''));
  const width = heard.length + 1;
  const dp = new Uint16Array((intended.length + 1) * width);
  for (let i = 1; i <= intended.length; i++) {
    for (let j = 1; j <= heard.length; j++) {
      const cell = i * width + j;
      dp[cell] = intended[i - 1] === heard[j - 1] ? dp[cell - width - 1] + 1
        : Math.max(dp[cell - width], dp[cell - 1]);
    }
  }
  const recognized = new Uint8Array(intended.length);
  let i = intended.length;
  let j = heard.length;
  while (i && j) {
    if (intended[i - 1] === heard[j - 1]) {
      recognized[--i] = 1;
      j--;
    } else if (dp[(i - 1) * width + j] >= dp[i * width + j - 1]) i--;
    else j--;
  }
  let offset = 0;
  const coverage = parts.map(({ title, lines }) => {
    const lineCoverage = lines.map(({ text, words: expected }) => {
      const matched = recognized.subarray(offset, offset += expected.length).reduce((sum, flag) => sum + flag, 0);
      return { text, matched, total: expected.length };
    });
    return { title, matched: lineCoverage.reduce((sum, line) => sum + line.matched, 0),
      total: lineCoverage.reduce((sum, line) => sum + line.total, 0), lines: lineCoverage };
  });
  const matched = recognized.reduce((sum, flag) => sum + flag, 0);
  const unconfirmed = coverage.reduce((sum, part) => sum + part.lines.filter((line) => line.matched < line.total).length, 0);
  return { matched, total: intended.length, heard: heard.length, sections: coverage,
    unconfirmed, needsReview: !intended.length || unconfirmed > 0 };
}
