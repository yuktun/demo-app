import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { defaultSettings, plainText, readingParts, readSettings } from '../dist/japanese-song-reading/core.js';
import { songs } from '../dist/japanese-song-reading/songs/index.js';

// Computed from the two supplied texts, independent of the annotated lessons.
// One LF per line, two between stanzas, no title or final newline.
const originals = {
  suiheisen: {
    lengths: [38],
    digest: 'd9f73999b0f09d2cc5b8fdf109c54e9a706e68d4f168605ed95541ea4b12c108'
  },
  heroine: {
    lengths: [4, 2, 5, 4, 2, 5, 5, 2, 4, 5],
    digest: '35a69ce1a34ca90ce64156e9d56d339e24b4ec3c1d6b8cf277bbde6ed069e2d9'
  }
};

function checkJapanese(source) {
  assert.ok(source?.trim());
  const parts = readingParts(source);
  assert.equal(parts.map(p => p.text).join(''), plainText(source));
  for (const { text, kana } of parts) {
    assert.doesNotMatch(text, /[[\]|]/u);
    if (kana) {
      assert.match(text, /^[\p{Script=Han}々]+$/u);
      assert.match(kana, /^[ぁ-ゖー]+$/u);
    } else assert.doesNotMatch(text, /[\p{Script=Han}々]/u, source);
  }
}

test('song IDs are unique and the initial catalogue remains available', () => {
  const ids = songs.map(s => s.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of Object.keys(originals)) assert.ok(ids.includes(id));
});

for (const song of songs) {
  const lines = song.stanzas.flat();
  const original = originals[song.id];
  if (original) test(song.id + ' preserves every supplied character, repeat, space and stanza', () => {
    const lyrics = song.stanzas.map(stanza => stanza.map(line => plainText(line.jp)).join('\n')).join('\n\n');
    assert.deepEqual(song.stanzas.map(stanza => stanza.length), original.lengths);
    assert.equal(createHash('sha256').update(lyrics, 'utf8').digest('hex'), original.digest);
  });

  test(song.id + ' has a complete annotated lesson for every line', () => {
    assert.match(song.id, /^[a-z0-9-]+$/);
    assert.ok(song.artist.trim() && song.question.trim() && lines[song.questionLine - 1]);
    assert.ok(song.stanzas.every(stanza => stanza.length > 0));
    checkJapanese(song.title);
    for (const line of lines) {
      checkJapanese(line.jp);
      assert.equal(line.example.length, 2);
      checkJapanese(line.example[0]);
      for (const field of [line.zh, line.note, line.syntax, line.contrast, line.example[1]]) {
        assert.match(field, /\p{Script=Han}/u);
      }
      assert.ok(line.focus.trim());
      const parts = readingParts(line.jp, line.focus);
      assert.equal(parts.map(p => p.text).join(''), plainText(line.jp));
      assert.equal(parts.filter(p => p.marked).map(p => p.text).join(''), line.focus);
      assert.ok(line.words.length > 0);
      for (const [word, gloss, form] of line.words) {
        checkJapanese(word);
        assert.ok(gloss.trim());
        if (form !== undefined) checkJapanese(form);
      }
    }
  });
}

test('readings keep okurigana separate and respect context-sensitive pronunciations', () => {
  function kana(song, n) {
    const line = songs.find(s => s.id === song).stanzas.flat()[n - 1];
    return readingParts(line.jp).map(part => part.kana || part.text).join('');
  }
  assert.match(kana('suiheisen', 6), /^なくす/);
  assert.match(kana('suiheisen', 9), /とばされるかけら/);
  assert.match(kana('suiheisen', 15), /^はずかしがらず/);
  assert.match(kana('suiheisen', 28), /やきつくこともないきょう/);
  assert.match(kana('heroine', 6), /いまとなり/);
  assert.match(kana('heroine', 16), /^このまれる/);
  assert.match(kana('heroine', 27), /えがく/);
  assert.match(kana('heroine', 38), /^ぜんぶきみ/);
  assert.deepEqual(readingParts('食[た]べ|始[はじ]めた', 'べ始め').map(p => [p.text, p.kana, p.marked]), [
    ['食', 'た', false], ['べ', '', true], ['始', 'はじ', true], ['め', '', true], ['た', '', false]
  ]);
  assert.throws(() => readingParts('今日[きょう]', '日'), /ruby base/);
});

test('reader preferences are independent and malformed stored values cannot override defaults', () => {
  for (const invalid of [null, [], 42, 'false', { kana: 0, translations: 'false', size: 100, theme: 'other' }]) {
    assert.deepEqual(readSettings(invalid), defaultSettings);
  }
  const valid = { kana: false, translations: true, marks: true, size: 3, theme: 'dark' };
  assert.deepEqual(readSettings({ ...valid, unexpected: 'ignored' }), valid);
  assert.deepEqual(readSettings({ kana: false }), { ...defaultSettings, kana: false });
});
