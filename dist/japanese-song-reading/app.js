import { songs } from './songs/index.js';
import { defaultSettings, plainText, readingParts, readSettings } from './core.js';

const byId = id => document.getElementById(id);
const wide = matchMedia('(min-width: 960px)');
const dark = matchMedia('(prefers-color-scheme: dark)');
const sheet = byId('study-sheet');
const study = byId('study');
const picker = byId('song');
const aids = document.querySelector('.reader-aids');
const settingsKey = 'demo-app.japanese-song-reading.settings.v1';

let settings;
try {
  settings = readSettings(JSON.parse(localStorage.getItem(settingsKey)));
} catch {
  settings = { ...defaultSettings };
}

let song;
let lines;
let rows;
let current = 0;

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function japanese(target, source, focus) {
  const content = document.createDocumentFragment();
  const grouped = source.includes('|');
  let lastPhrase = -1;
  let group = content;
  let marker;
  for (const { text, kana, phrase, marked } of readingParts(source, focus)) {
    if (grouped && phrase !== lastPhrase) {
      lastPhrase = phrase;
      group = element('span', 'phrase');
      content.append(group);
      marker = null;
    }
    if (marked && !marker) {
      marker = element('mark');
      group.append(marker);
    }
    const parent = marked ? marker : group;
    if (!kana) {
      parent.append(text);
      continue;
    }
    const ruby = element('ruby', '', text);
    ruby.append(element('rt', '', kana));
    parent.append(ruby);
  }
  target.lang = 'ja';
  target.replaceChildren(content);
}

function pressed(button, value) {
  button.setAttribute('aria-pressed', String(value));
}

function reveal(button, translation, visible) {
  pressed(button, visible);
  translation.hidden = !visible;
}

function translateLine(index, visible) {
  const row = rows[index];
  reveal(row.peek, row.translation, visible);
  if (index === current) reveal(byId('peek-line'), byId('excerpt-zh'), visible);
}

function buildLine(line, index) {
  const item = element('li', 'lyric-row');
  const pick = element('button', 'pick');
  pick.type = 'button';
  pick.setAttribute('aria-controls', 'study');
  const number = element('span', 'line-number', String(index + 1).padStart(2, '0'));
  number.setAttribute('aria-hidden', 'true');
  const content = element('span', 'line-text');
  const original = element('span', 'japanese');
  japanese(original, line.jp, line.focus);
  const translation = element('span', 'translation', line.zh);
  translation.id = 'translation-' + (index + 1);
  content.append(original, translation);
  pick.append(number, element('span', 'sr-only', '第 ' + (index + 1) + ' 句詳解，'), content);
  pick.addEventListener('click', event => openStudy(index, event.detail === 0));
  pick.addEventListener('keydown', event => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    const next = index + (event.key === 'ArrowUp' ? -1 : 1);
    if (!rows[next]) return;
    rows[next].pick.focus({ preventScroll: true });
    if (wide.matches && !byId('companion').hidden) selectLine(next);
    keepInView(next);
  });

  const peek = element('button', 'peek', '譯');
  peek.type = 'button';
  peek.setAttribute('aria-label', '第 ' + (index + 1) + ' 句中文翻譯');
  peek.setAttribute('aria-controls', translation.id);
  peek.addEventListener('click', () => {
    translateLine(index, translation.hidden);
    keepInView(index);
  });
  reveal(peek, translation, settings.translations);
  item.append(pick, peek);
  return { item, pick, peek, translation };
}

function renderWords(words) {
  const entries = words.map(([word, gloss, form]) => {
    const entry = element('div', 'word');
    const term = element('dt');
    japanese(term, word);
    entry.append(term, element('dd', '', gloss));
    if (form) {
      const change = element('dd', 'change');
      japanese(change, '→ ' + form);
      entry.append(change);
    }
    return entry;
  });
  byId('words').replaceChildren(...entries);
}

function selectLine(index) {
  rows[current]?.pick.removeAttribute('aria-current');
  current = index;
  const line = lines[index];
  rows[index].pick.setAttribute('aria-current', 'true');
  byId('position').textContent = (index + 1) + ' / ' + lines.length;
  byId('previous').disabled = index === 0;
  byId('next').disabled = index === lines.length - 1;
  japanese(byId('excerpt'), line.jp, line.focus);
  byId('excerpt-zh').textContent = line.zh;
  reveal(byId('peek-line'), byId('excerpt-zh'), !rows[index].translation.hidden);
  byId('syntax').textContent = line.syntax;
  byId('note').textContent = line.note;
  renderWords(line.words);
  byId('contrast').textContent = line.contrast;
  japanese(byId('example-jp'), line.example[0]);
  byId('example-zh').textContent = line.example[1];
  reveal(byId('peek-example'), byId('example-zh'), settings.translations);
  byId('study-body').scrollTop = 0;
}

function keepInView(index) {
  const rect = rows[index].item.getBoundingClientRect();
  const top = aids.getBoundingClientRect().bottom + 8;
  if (rect.top < top || rect.bottom > innerHeight - 8) {
    const target = top + Math.max(0, (innerHeight - top - rect.height) / 2);
    window.scrollBy(0, rect.top - target);
  }
}

function showCompanion(show) {
  byId('companion').hidden = !show;
  const button = byId('toggle-study');
  button.setAttribute('aria-expanded', String(show));
  button.querySelector('span').textContent = show ? '隱藏詳解' : '顯示詳解';
}

function openStudy(index, fromKeyboard) {
  selectLine(index);
  if (wide.matches) {
    showCompanion(true);
    keepInView(index);
    if (fromKeyboard) byId('study-body').focus({ preventScroll: true });
  } else {
    sheet.showModal();
    byId('close').focus({ preventScroll: true });
  }
}

// Share one set of controls and one selection between the sidebar and the sheet.
function placeStudy() {
  if (wide.matches) {
    if (sheet.open) {
      sheet.close();
      showCompanion(true);
    }
    byId('companion').append(study);
  } else {
    sheet.append(study);
  }
}

function step(delta) {
  const next = current + delta;
  if (!rows[next]) return;
  selectLine(next);
  if (wide.matches) keepInView(next);
}

byId('next').addEventListener('click', () => step(1));
byId('previous').addEventListener('click', () => step(-1));
byId('close').addEventListener('click', () => sheet.close());
byId('peek-line').addEventListener('click', () => translateLine(current, rows[current].translation.hidden));
byId('peek-example').addEventListener('click', () => {
  const translation = byId('example-zh');
  reveal(byId('peek-example'), translation, translation.hidden);
  if (!translation.hidden) translation.scrollIntoView({ block: 'nearest' });
});
byId('question-link').addEventListener('click', event => openStudy(song.questionLine - 1, event.detail === 0));
function returnToLyric() {
  rows[current].pick.focus({ preventScroll: true });
  keepInView(current);
}

study.addEventListener('keydown', event => {
  if (wide.matches && event.key === 'Escape') returnToLyric();
});
sheet.addEventListener('click', event => {
  if (event.target === sheet) sheet.close();
});
sheet.addEventListener('close', () => {
  if (wide.matches || sheet.open) return;
  returnToLyric();
});
wide.addEventListener('change', placeStudy);

// Keep the first unobscured line stable when the lines above it change height.
function preservePosition(update) {
  const bounds = aids.getBoundingClientRect();
  const anchor = scrollY > 0 && rows.find(row => row.item.getBoundingClientRect().top >= bounds.bottom - 1);
  const before = anchor && anchor.item.getBoundingClientRect().top;
  update();
  if (anchor) window.scrollBy(0, Math.round(anchor.item.getBoundingClientRect().top - before));
}

function applySettings() {
  const root = document.documentElement;
  root.dataset.theme = settings.theme === 'auto' ? (dark.matches ? 'dark' : 'light') : settings.theme;
  document.querySelector('meta[name="theme-color"]').content = root.dataset.theme === 'dark' ? '#142129' : '#faf8f2';
  root.dataset.size = settings.size;
  document.body.classList.toggle('hide-kana', !settings.kana);
  document.body.classList.toggle('show-marks', settings.marks);
  for (const id of ['kana', 'translations', 'marks']) pressed(byId(id), settings[id]);
  byId('size-label').textContent = ['小', '標準', '大', '特大'][settings.size];
  byId('smaller').disabled = settings.size === 0;
  byId('larger').disabled = settings.size === 3;
  byId('theme').value = settings.theme;
}

function updateSetting(name, value) {
  settings[name] = value;
  preservePosition(() => {
    applySettings();
    if (name === 'translations') {
      rows.forEach((_, index) => translateLine(index, value));
      reveal(byId('peek-example'), byId('example-zh'), value);
    }
  });
  try {
    localStorage.setItem(settingsKey, JSON.stringify(settings));
  } catch {
    // Reading and all controls remain available with storage disabled.
  }
}

for (const id of ['kana', 'translations', 'marks']) {
  byId(id).addEventListener('click', () => updateSetting(id, !settings[id]));
}
byId('smaller').addEventListener('click', () => updateSetting('size', settings.size - 1));
byId('larger').addEventListener('click', () => updateSetting('size', settings.size + 1));
byId('theme').addEventListener('change', event => updateSetting('theme', event.target.value));
dark.addEventListener('change', applySettings);
byId('toggle-study').addEventListener('click', () => {
  preservePosition(() => showCompanion(byId('companion').hidden));
});

const settingsMenu = byId('settings');
function dismissSettings(event) {
  if (settingsMenu.open && !settingsMenu.contains(event.target)) settingsMenu.open = false;
}
document.addEventListener('click', dismissSettings);
document.addEventListener('focusin', dismissSettings);
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && settingsMenu.open) {
    settingsMenu.open = false;
    settingsMenu.querySelector('summary').focus();
  }
});

function songUrl(id) {
  const url = new URL(location.href);
  url.searchParams.set('song', id);
  url.hash = '';
  return url;
}

function loadSong() {
  const id = new URL(location.href).searchParams.get('song');
  const selected = songs.find(item => item.id === id) || songs[0];
  if (song === selected) return;
  if (sheet.open) sheet.close();
  song = selected;
  picker.value = song.id;
  document.title = plainText(song.title) + ' · ' + song.artist + ' | 日語歌詞精讀 · Japanese Song Reading';
  japanese(byId('song-title'), song.title);
  byId('artist').textContent = song.artist;
  const question = song.question.split(/(「[^」]+」)/u).map(part =>
    part.startsWith('「') ? element('span', 'phrase', part) : part
  );
  byId('question').replaceChildren(...question);
  byId('question-link').textContent = '看第 ' + song.questionLine + ' 句';
  lines = song.stanzas.flat();
  byId('count').textContent = lines.length + ' 句';
  rows = lines.map(buildLine);
  let index = 0;
  const stanzas = song.stanzas.map((stanza, i) => {
    const group = element('ol', 'stanza');
    group.start = index + 1;
    group.setAttribute('aria-label', '第 ' + (i + 1) + ' 段');
    group.append(...rows.slice(index, index + stanza.length).map(row => row.item));
    index += stanza.length;
    return group;
  });
  byId('lyrics').replaceChildren(...stanzas);
  selectLine(0);
  const next = songs[(songs.indexOf(song) + 1) % songs.length];
  byId('next-song').href = songUrl(next.id);
  byId('next-song').textContent = '下一首　' + plainText(next.title);
  byId('next-song').hidden = songs.length === 1;
  window.scrollTo(0, 0);
}

for (const item of songs) {
  const option = new Option(plainText(item.title), item.id);
  picker.add(option);
}
picker.addEventListener('change', () => {
  history.pushState(null, '', songUrl(picker.value));
  loadSong();
});
window.addEventListener('popstate', loadSong);
placeStudy();
applySettings();
loadSong();
