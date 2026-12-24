// Goes through the app as a person would, with speech pretended.
// Needs a build, playwright-core and Chrome; .github/workflows/tests.yml shows how.
const { chromium } = require('playwright-core');
const { spawn } = require('node:child_process');
const { mkdirSync } = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const PICTURES = path.join(ROOT, 'walk-pictures');
const URL_ = 'http://127.0.0.1:4110/';
let bad = 0;
const check =
  (tag) =>
  (name, good, seen = '') => {
    console.log(good ? 'ok  ' : 'BAD ', `[${tag}]`, name, good ? '' : seen);
    if (!good) bad++;
  };
// Chrome as installed, or the one named in CHROME.
const browser = () => chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' });
async function serve() {
  const server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', '4110'], {
    cwd: ROOT,
    stdio: 'ignore',
  });
  for (let i = 0; i < 240; i++) {
    if (
      await fetch(URL_).then(
        (r) => r.ok,
        () => false,
      )
    )
      return server;
    if (server.exitCode !== null) break;
    await new Promise((r) => setTimeout(r, 250));
  }
  server.kill();
  throw new Error('the app did not start');
}

const U = URL_;
const day = (n) => {
  const d = new Date(Date.now() + n * 864e5);
  return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
};
const long =
  'The cell is the smallest living thing. ==All living things are made of cells.== '.repeat(3) +
  'Plant cells have a wall and chloroplasts, animal cells do not. '.repeat(8);
const seed = [
  {
    id: 6,
    date: day(-1),
    title: 'Photosynthesis',
    subject: 'Biology',
    location: 'Room 12',
    description: 'Plants turn light, water and carbon dioxide into sugar and oxygen. ==Chlorophyll takes in red and blue light== and reflects green.',
    additionalNotes: 'Ask why some leaves are red.',
    homework: 'Draw the light and dark reactions, page 84',
    due: day(1),
  },
  {
    id: 5,
    date: day(-2),
    title: 'Quadratic equations',
    subject: 'Maths',
    location: 'Maths block',
    description: 'Factor first. If it does not factor, use the formula.\nThe discriminant tells you ==how many answers there are==.',
    homework: 'Exercise 7B, odd numbers',
    due: day(-1),
  },
  {
    id: 4,
    date: day(-5),
    title: 'Causes of the First World War',
    subject: 'History',
    description: 'Alliances, armies, empires and nationalism. The shot in Sarajevo lit it.',
    homework: 'Read about the Balkan wars',
  },
  { id: 3, date: day(-8), title: 'Cells', subject: 'Biology', description: long },
  { id: 2, date: 'Feb 12', title: 'An old note', content: 'Only words in content' },
];

// Speech to text and two microphones, made up. Volumes are set with `volume[id]`.
function pretend() {
  window.SpeechRecognition = class {
    start(track) {
      window.__r = this;
      window.listeningTo = track?.label;
    }
    stop() {
      window.listeningTo = undefined;
      setTimeout(() => this.onend?.(), 10);
    }
    abort() {}
  };
  window.say = (...t) => window.__r.onresult({ results: t.map((x) => [{ transcript: x }]) });
  window.volume = { desk: 0.3, laptop: 0.3 };
  const names = { desk: 'Microphone (Desk Mic)', laptop: 'Microphone Array (Laptop)' };
  navigator.mediaDevices.enumerateDevices = async () => [
    { kind: 'audioinput', deviceId: 'default', label: 'Default - Microphone (Desk Mic)' },
    ...Object.entries(names).map(([deviceId, label]) => ({ kind: 'audioinput', deviceId, label })),
  ];
  navigator.mediaDevices.getUserMedia = async ({ audio }) => {
    if (window.refuse) throw new DOMException('no', window.refuse);
    const id = audio.deviceId?.exact ?? 'desk';
    const sound = new AudioContext();
    const tone = sound.createOscillator();
    const gain = sound.createGain();
    const out = sound.createMediaStreamDestination();
    tone.connect(gain).connect(out);
    tone.start();
    setInterval(() => (gain.gain.value = window.volume[id]), 50);
    const track = out.stream.getAudioTracks()[0];
    Object.defineProperty(track, 'label', { value: names[id] });
    track.getSettings = () => ({ deviceId: id });
    window.tracks = [...(window.tracks ?? []), track];
    return out.stream;
  };
}

// The microphone is silent, or changed, or refused, or the words do not come.
async function listen(b, W, H, tag) {
  const ok = check(tag);
  const ctx = await b.newContext({ viewport: { width: W, height: H }, colorScheme: tag.includes('dark') ? 'dark' : 'light' });
  await noDownload(ctx);
  const p = await ctx.newPage();
  p.setDefaultTimeout(20000);
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.addInitScript(pretend);
  const btn = (n) => p.getByRole('button', { name: n, exact: true });
  const notice = p.locator('[data-notice]');
  const shot = (n) => p.screenshot({ path: path.join(PICTURES, `${tag}-${n}.png`) });
  await p.goto(U);
  await p.waitForSelector('[data-empty]');

  await p.evaluate(() => (window.volume.desk = 0));
  await btn('Record a note').click();
  await notice.getByText('No sound is coming from Desk Mic.').waitFor();
  ok('silent: no bars', (await p.locator('[data-bars]').getAttribute('data-bars')) === '0');
  await shot('silent');
  ok('no sideways scroll', (await p.evaluate(() => document.documentElement.scrollWidth)) <= W);

  await p.getByLabel('Microphone').selectOption({ label: 'Microphone Array (Laptop)' });
  await notice.waitFor({ state: 'detached' });
  await p.waitForFunction(() => window.listeningTo && document.querySelector('select')?.value === 'laptop');
  await p.waitForFunction(() => +document.querySelector('[data-bars]').dataset.bars >= 4);
  ok('the other microphone is let go', await p.evaluate(() => window.tracks[0].readyState === 'ended'));
  await shot('hears');

  await p.evaluate(() => (window.volume.laptop = 0.02)); // a quiet voice counts too
  await notice.getByText('Nothing is being written.').waitFor();
  await shot('no-words');
  await p.evaluate(() => say('at last'));
  await notice.waitFor({ state: 'detached' });
  await btn('Stop').click();
  await p.waitForSelector('dialog[open]');
  ok('microphone off after Stop', await p.evaluate(() => window.tracks.every((t) => t.readyState === 'ended')));
  await btn('Save note').click();

  await btn('Record a note').click();
  await p.waitForFunction(() => window.listeningTo && document.querySelector('select')?.value === 'laptop');
  ok('the choice is remembered', true);
  await p.evaluate(() => say('before it was pulled out'));
  await p.evaluate(() => window.tracks.at(-1).onended());
  await p.waitForSelector('dialog[open]');
  ok('unplugged: the words are kept', (await p.locator('dialog textarea').first().inputValue()).includes('before it was pulled out'));
  await btn('Save note').click();

  // A second recording leaves the words of an unsaved first one alone.
  await btn('Record a note').click();
  await p.waitForFunction(() => window.listeningTo);
  await p.evaluate(() => say('the first class'));
  await p.waitForFunction(() => Object.keys(localStorage).filter((k) => k.startsWith('notes-draft')).map((k) => localStorage.getItem(k)).join().includes('the first class'));
  await p.reload();
  await p.waitForSelector('[data-draft]');
  await btn('Record a note').click();
  await p.waitForFunction(() => window.listeningTo);
  await p.evaluate(() => say('the second class'));
  await btn('Stop').click();
  await btn('Save note').click();
  await p.reload();
  await p.waitForSelector('[data-draft]');
  ok('one is left over', (await p.locator('[data-draft]').count()) === 1);
  await btn('Carry on with it').click();
  ok('the first class is still there', (await p.locator('#description').inputValue()) === 'the first class');
  p.on('dialog', (d) => d.accept());
  await p.reload();
  await btn('Carry on with it').click();
  ok('also after closing the page halfway', (await p.locator('#description').inputValue()) === 'the first class');
  await btn('Save note').click();
  await p.reload();
  await p.waitForSelector('.note');
  await p.waitForTimeout(200);
  ok('saved, and not offered again', (await p.locator('[data-draft]').count()) === 0);

  // Another tab that was open all along does not write over it either, and one from the version before is still found.
  const other = await ctx.newPage();
  await other.addInitScript(pretend);
  await other.goto(U);
  await other.waitForSelector('.note');
  await p.evaluate(() => localStorage.setItem('notes-draft', JSON.stringify({ written: { title: 'Old', date: '2026-12-01', description: 'from before' } })));
  await btn('Record a note').click();
  await p.waitForFunction(() => window.listeningTo);
  await p.evaluate(() => say('in the first tab'));
  await other.getByText('in the first tab').waitFor();
  await p.reload();
  await other.getByRole('button', { name: 'Record a note', exact: true }).click();
  await other.waitForFunction(() => window.listeningTo);
  await other.evaluate(() => say('in the second tab'));
  await other.getByRole('button', { name: 'Stop', exact: true }).click();
  await other.getByRole('button', { name: 'Save note', exact: true }).click();
  await p.reload();
  await p.waitForSelector('[data-draft]');
  const left = (await p.locator('[data-draft]').allInnerTexts()).join();
  ok('both are kept, the saved one is not offered', left.includes('in the first tab') && left.includes('from before') && !left.includes('in the second'), left);
  await shot('left-over');
  await other.close();

  await p.evaluate(() => (window.refuse = 'NotAllowedError'));
  await btn('Record a note').click();
  await p.getByText('The microphone is blocked.').waitFor();
  ok('refused: back at the notes', (await p.locator('[data-live]').count()) === 0);
  ok('no page errors', !errs.length, errs.join(' | '));
  await ctx.close();
}

// These walks are about the browser's own speech to text: the page's own cannot be downloaded.
const noDownload = (ctx) => ctx.route(/huggingface\.co|hf\.co|jsdelivr/, (r) => r.abort());

async function walk(b, W, H, tag) {
  const ok = check(tag);
  const ctx = await b.newContext({
    viewport: { width: +W, height: +H },
    colorScheme: tag === 'phone' ? 'dark' : 'light',
    acceptDownloads: true,
    hasTouch: +W < 600,
  });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: U.slice(0, -1) });
  await noDownload(ctx);
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  let dialogs = [];
  let answer = true;
  p.on('dialog', (d) => {
    dialogs.push(d.message());
    answer ? d.accept() : d.dismiss();
  });
  await p.addInitScript(pretend);
  const shot = (n, full) => p.screenshot({ path: path.join(PICTURES, `${tag}-${n}.png`), fullPage: !!full });
  const btn = (n) => p.getByRole('button', { name: n, exact: true });
  const notes = () => p.evaluate(() => JSON.parse(localStorage.getItem('notes') || '[]'));
  const wide = async (n) => {
    const w = await p.evaluate(() => document.documentElement.scrollWidth);
    ok(n + ': no sideways scroll', w <= +W, w);
  };

  await p.goto(U);
  await p.waitForSelector('[data-empty]');
  await shot('empty');
  await p.evaluate((s) => localStorage.setItem('notes', JSON.stringify(s)), seed);
  await p.reload();
  await p.waitForSelector('.note');
  await shot('list', true);
  await shot('top');
  await wide('list');
  ok(
    'homework order: late, tomorrow, undated',
    (await p.locator('section li').allInnerTexts()).map((t) => t.split('\n')[0]).join('|') ===
      'Exercise 7B, odd numbers|Draw the light and dark reactions, page 84|Read about the Balkan wars',
    (await p.locator('section li').allInnerTexts()).join('|'),
  );
  ok('long note is short', (await btn('Show the whole note').count()) === 1);
  await btn('Show the whole note').click();
  ok('and opens', (await btn('Show less').count()) === 1);

  // subject
  await p.locator('nav button', { hasText: 'Biology' }).click();
  ok('Biology lists 2', (await p.locator('.note').count()) === 2);
  await btn('Write a note').click();
  ok('new note takes the subject', (await p.locator('#subject').inputValue()) === 'Biology');
  await btn('Cancel').click();
  ok('no question for an untouched note', dialogs.length === 0, dialogs.join());

  // tick
  await p.locator('section label').first().click();
  await p.waitForTimeout(100);
  ok('ticked and still shown', (await notes()).some((n) => n.done) && (await p.locator('section .line-through').count()) === 1);
  await p.locator('section input').first().focus();
  await p.keyboard.press('Space');
  ok('unticked with the keyboard', !(await notes()).some((n) => n.done));
  await p.keyboard.press('Space');
  await p.reload();
  await p.waitForSelector('.note');
  ok('done homework leaves the list next time', (await p.locator('section li').count()) === 2);

  // write, highlight, undo, draft
  await btn('Write a note').click();
  await p.locator('#title').fill('Newton');
  await p.locator('#subject').fill('physics');
  await p.locator('#description').click();
  await p.keyboard.type('Force is mass times acceleration.');
  await btn('Highlight').first().click();
  ok('hint when nothing is selected', (await p.getByText('Select some words first').count()) === 1);
  await p.locator('#description').evaluate((e) => e.setSelectionRange(0, 13));
  await btn('Highlight').first().click();
  const desc = () => p.locator('#description').inputValue();
  ok('highlighted', (await desc()).startsWith('==Force is mass== times'), await desc());
  await btn('Highlight').first().click();
  ok('and off again', (await desc()).startsWith('Force is mass times'), await desc());
  await p.keyboard.press('Control+z');
  ok('undo works', (await desc()).startsWith('==Force'), await desc());
  await p.locator('#homework').fill('Problems 1 to 5');
  await p.locator('#due').fill(day(0));
  await shot('dialog');
  await p.locator('dialog').evaluate((d) => d.scrollTo(0, 9999));
  await shot('dialog2');
  await p.reload();
  await p.waitForSelector('[data-draft]');
  await shot('draft');
  await btn('Carry on with it').click();
  ok(
    'the draft came back whole',
    (await p.locator('#title').inputValue()) === 'Newton' &&
      (await desc()).startsWith('==Force') &&
      (await p.locator('#homework').inputValue()) === 'Problems 1 to 5',
  );
  await btn('Save note').click();
  await p.waitForTimeout(150);
  ok('saved, draft gone', (await notes())[0].title === 'Newton' && (await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('notes-draft')).map((k) => localStorage.getItem(k)).join())) === '');
  await shot('saved');
  await p.reload();
  await p.waitForSelector('.note');
  ok('no draft shown again', (await p.locator('[data-draft]').count()) === 0);
  await btn('Edit Newton').click();
  await p.locator('#subject').fill('PHYSICS');
  await btn('Save note').click();
  ok('subject joins the one there', (await notes())[0].subject === 'Physics', (await notes())[0].subject);

  // record
  if (await p.evaluate(() => matchMedia('(pointer: fine)').matches)) {
    await btn('Record a note').click();
    await p.waitForFunction(() => +document.querySelector('[data-bars]')?.dataset.bars > 0);
    await btn('Stop').click();
    await p.getByText('Nothing was written: the download').waitFor();
  }
  await p.evaluate(() => (window.volume.desk = 0));
  await btn('Record a note').click();
  await btn('Stop').click();
  await p.getByText('No words were heard').waitFor();
  await p.evaluate(() => (window.volume.desk = 0.3));
  ok('focus back on Record', (await p.evaluate(() => document.activeElement.id)) === 'record');
  await btn('Record a note').click();
  await p.waitForSelector('[data-live]');
  ok('focus on Stop', (await p.evaluate(() => document.activeElement.innerText.trim())) === 'Stop');
  await shot('rec0');
  await p.evaluate(() => say('today we look at the water cycle', 'water evaporates from the sea'));
  await btn('Highlight that').click();
  await p.evaluate(() => say('today we look at the water cycle', 'water evaporates from the sea', 'it cools and falls as rain'));
  await p.waitForTimeout(1200);
  await shot('rec1');
  await p.evaluate(() => window.__r.onend());
  await p.evaluate(() => say('rivers carry it back'));
  await p.waitForTimeout(100);
  ok('kept while recording', (await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('notes-draft')).map((k) => localStorage.getItem(k)).join())).includes('rivers carry it back'));
  await btn('Stop').click();
  await p.waitForSelector('dialog[open]');
  ok(
    'words with highlight',
    (await desc()) === 'today we look at the water cycle ==water evaporates from the sea== it cools and falls as rain rivers carry it back',
    await desc(),
  );
  answer = false;
  await btn('Cancel').click();
  ok('asks before losing it', dialogs.at(-1).includes('without saving') && (await p.locator('dialog[open]').count()) === 1);
  answer = true;
  await btn('Save note').click();
  await p.waitForTimeout(100);

  // search
  await p.getByLabel('Search your notes').fill('evaporates from');
  ok('search finds highlighted words', (await p.locator('.note').count()) === 1 && (await p.locator('mark').count()) >= 1);
  await p.getByLabel('Search your notes').fill('takes in red');
  await p.waitForTimeout(60);
  await shot('search');
  await p.getByLabel('Search your notes').fill('');

  // share, copy
  await btn('Share Photosynthesis').click();
  await p.waitForTimeout(150);
  if (+W >= 600) {
    const t = await p.evaluate(() => navigator.clipboard.readText());
    ok('shared text has no marks', !t.includes('==') && t.includes('Subject: Biology') && t.includes('Homework: Draw'), t.length);
  }
  const [dl] = await Promise.all([p.waitForEvent('download'), btn('Save a copy').click()]);
  const f = await dl.path();
  ok('copy named', /class-notes-\d{4}-\d\d-\d\d\.json/.test(dl.suggestedFilename()));
  const before = (await notes()).length;
  await p.locator('input[type=file]').setInputFiles(f);
  await p.getByText('already here').waitFor();
  ok('same copy changes nothing', (await notes()).length === before);
  await btn('Delete Cells').click();
  await btn('Undo').click();
  await p.waitForTimeout(80);
  ok('undo delete', (await notes()).length === before);
  await btn('Delete Cells').click();
  await p.locator('input[type=file]').setInputFiles(f);
  await p.getByText('1 note added.').waitFor();
  ok('copy brings it back', (await notes()).length === before);
  await p.locator('input[type=file]').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') });
  await p.getByText('not a copy of your notes').waitFor();
  ok('wrong file refused', (await notes()).length === before);
  await wide('end');
  const small = await p.evaluate(() =>
    [...document.querySelectorAll('button')]
      .filter((e) => {
        const r = e.getBoundingClientRect();
        return r.width && r.height < 44;
      })
      .map((e) => e.innerText || e.ariaLabel),
  );
  ok('all buttons are 44 or taller', !small.length, small.join());
  await p.emulateMedia({ media: 'print' });
  await shot('print', true);
  ok('no page errors', !errs.length, errs.join(' | '));
  await ctx.close();
}

const WALKS = [
  [1366, 768, 'computer'],
  [390, 844, 'phone'],
];
const LISTENS = [
  [1366, 768, 'listening'],
  [390, 700, 'listening-small-dark'],
];
(async () => {
  mkdirSync(PICTURES, { recursive: true });
  const server = await serve();
  const b = await browser();
  try {
    await Promise.all(
      [...WALKS.map((w) => [walk, w]), ...LISTENS.map((w) => [listen, w])].map(([go, w]) =>
        go(b, ...w).catch((e) => check(w.at(-1))('went all the way through', false, e.message.slice(0, 700))),
      ),
    );
  } finally {
    await b.close();
    server.kill();
  }
  console.log(bad ? `${bad} went wrong` : 'all ok');
  process.exit(bad ? 1 : 0);
})();
