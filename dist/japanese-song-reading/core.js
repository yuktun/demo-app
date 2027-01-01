// Only the annotated kanji become ruby bases. All kana, spaces and punctuation
// in between stay intact, even when an inflected word has several kanji.
const rubyPattern = /([\p{Script=Han}々]+)\[([ぁ-ゖー]+)\]/gu;

export function plainText(source) {
  return source.replace(rubyPattern, '$1').replaceAll('|', '');
}

export function readingParts(source, focus = '') {
  const start = focus ? plainText(source).indexOf(focus) : -1;
  const end = start + focus.length;
  const parts = [];
  let phrase = 0;
  let offset = 0;

  function add(text, kana = '') {
    if (!text) return;
    const limit = offset + text.length;
    // The focus may start or end inside a run of unannotated kana.
    for (const boundary of [start, end, limit]) {
      if (boundary <= offset || boundary > limit) continue;
      const length = boundary - offset;
      if (kana && length < text.length) throw new Error('Focus splits a ruby base: ' + text);
      parts.push({ text: text.slice(0, length), kana, phrase, marked: offset >= start && offset < end });
      text = text.slice(length);
      offset = boundary;
    }
  }

  // A bar marks a preferred wrap between phrases. It never becomes lyric text.
  for (const group of source.split('|')) {
    let cursor = 0;
    for (const match of group.matchAll(rubyPattern)) {
      add(group.slice(cursor, match.index));
      add(match[1], match[2]);
      cursor = match.index + match[0].length;
    }
    add(group.slice(cursor));
    phrase++;
  }
  return parts;
}

export const defaultSettings = {
  kana: true, translations: false, marks: false, size: 1, theme: 'auto'
};

export function readSettings(value) {
  const settings = { ...defaultSettings };
  for (const key of ['kana', 'translations', 'marks']) {
    if (typeof value?.[key] === 'boolean') settings[key] = value[key];
  }
  if ([0, 1, 2, 3].includes(value?.size)) settings.size = value.size;
  if (['auto', 'light', 'dark'].includes(value?.theme)) settings.theme = value.theme;
  return settings;
}
