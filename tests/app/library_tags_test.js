// パターン集のタグと検索の試験 (rev.77): app/SR-Pattcon_offline.html をヘッドレス Chrome で開き、
// タグ付きのパターン集ファイルの読み込み・検索・タグ編集・保存（読み戻し検査）・読み直し・旧形式との互換を確かめる。
//   使い方: node tests/app/library_tags_test.js   環境変数 CHROME (既定 /usr/bin/google-chrome)
'use strict';
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer-core');
const ROOT = path.resolve(__dirname, '..', '..');
const APP = path.join(ROOT, 'app', 'SR-Pattcon_offline.html');
const BUILD = path.join(ROOT, 'tests', 'build', 'app-tags');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---- パターン集ファイルを作る (crc32 は仕様書 4.4.6 の libChecksum と同じ並び) ---- */
const CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (b) => { let c = 0xffffffff; for (const v of b) c = CRC_T[(c ^ v) & 0xff] ^ (c >>> 8); return ((c ^ 0xffffffff) >>> 0).toString(16).padStart(8, '0'); };
const PAL = ['#FFFFFF', '#000000', '#E53935', '#1E88E5', '#43A047', '#FDD835', '#8E24AA', '#FB8C00'];
function entry(s, r, seed, extra) {
  const grid = [], control = [];
  for (let y = 0; y < r; y++) { let row = ''; for (let x = 0; x < s; x++) row += ((x * 7 + y * 3 + seed) % 5 === 0) ? '1' : '0'; grid.push(row); control.push(0); }
  const b = [s & 255, s >> 8, r & 255, r >> 8, 1];
  for (const h of PAL) b.push(parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16));
  for (const row of grid) for (const ch of row) b.push(+ch);
  for (const v of control) b.push(v);
  for (let y = 0; y < r; y++) b.push(0xff);
  const rec = { name: '', s, r, colors: 1, palette: PAL, grid, control, ...extra };
  rec.crc32 = crc32(b);
  return rec;
}
function libFile(entries, memo) {
  const h = { format: 'SilverReedPatternLibrary', version: 1, app: 'rev.76', savedAt: '2026-12-13T00:00:00.000Z', count: entries.length };
  if (memo) h.memo = memo;
  entries.forEach((e, i) => { e.name = 'SR' + String(i).padStart(5, '0'); });
  // 書き出しと同じく、name を先頭・crc32 を末尾にする
  const lines = entries.map((e) => { const { name, crc32: c, ...rest } = e; return JSON.stringify({ name, ...rest, crc32: c }); });
  return JSON.stringify(h).slice(0, -1) + ',"entries":[\n' + lines.join(',\n') + '\n]}\n';
}

(async () => {
  console.log('[パターン集のタグと検索]');
  fs.rmSync(BUILD, { recursive: true, force: true });
  fs.mkdirSync(BUILD, { recursive: true });
  const DL = path.join(BUILD, 'dl'); fs.mkdirSync(DL);
  const E = [
    entry(24, 20, 0, { tags: ['ノルディック', '雪'] }),
    entry(30, 16, 1, { tags: ['#雪', 'ﾉﾙﾃﾞｨｯｸ', 'ＡＢＣ', '雪'] }),   // 手で書いた形: # 付き・半角カナ・全角英字・重複
    entry(12, 12, 2, {}),
    entry(40, 10, 3, {}),
  ];
  const F1 = path.join(BUILD, 'tagged.json'); fs.writeFileSync(F1, libFile(E, 'テスト用'));
  const F_OLD = path.join(BUILD, 'old.json');
  fs.writeFileSync(F_OLD, libFile([entry(24, 20, 0, {}), entry(30, 16, 1, {})]));
  const F_BAD = path.join(BUILD, 'badtags.json');
  fs.writeFileSync(F_BAD, libFile([entry(24, 20, 0, { tags: '雪' }), entry(30, 16, 1, { tags: ['ok'] })]));

  const b = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: 'new' });
  const cdp = await b.target().createCDPSession();
  await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: DL });
  let ok = 0, n = 0;
  const check = (c, msg) => { n++; if (c) { ok++; console.log('  ok:', msg); } else console.log('  NG:', msg); };
  const errs = [];
  const open = async (q = '?lang=ja', vp = { width: 1280, height: 860 }) => {
    const p = await b.newPage();
    await p.setViewport(vp);
    p.on('pageerror', (e) => errs.push(e.message));
    p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    await p.goto('file://' + APP + q);
    await p.waitForSelector('#root button');
    return p;
  };
  const loadLib = async (p, file) => {
    const inp = await p.$('input[type=file][accept=".json,application/json"]');
    await inp.uploadFile(file);
    await sleep(500);
  };
  const rows = (p) => p.$$eval('[title="このパターンを開く"],[title="Open this pattern"]', (a) => a.length);
  const rowNames = (p) => p.$$eval('[title="このパターンを開く"],[title="Open this pattern"]',
    (a) => a.map((x) => x.closest('.p-2.rounded').querySelector('.font-medium').textContent.slice(0, 7)));
  const search = '[aria-label="タグ・番号で検索（例: #雪 ノル）"]';
  const setQuery = async (p, q) => {
    await p.click(search, { clickCount: 3 }); await p.keyboard.press('Backspace');
    if (q) await p.type(search, q);
    await p.keyboard.press('Enter');             // 打っただけでは絞り込まない。Enter か「検索」で検索する
    await sleep(120);
  };
  const body = (p) => p.evaluate(() => document.body.innerText);
  const newDownload = async (before) => {
    for (let k = 0; k < 50; k++) {
      const f = fs.readdirSync(DL).filter((x) => !before.includes(x) && !x.endsWith('.crdownload'));
      if (f.length) return path.join(DL, f[0]);
      await sleep(100);
    }
    return null;
  };
  let saveNo = 0;
  const keep = (f) => { if (!f) return null; const to = path.join(BUILD, 'saved' + (++saveNo) + '.json'); fs.renameSync(f, to); return to; };

  // ---- 1. 読み込みと表示 ----
  let p = await open();
  await loadLib(p, F1);
  check(await rows(p) === 4, 'タグ付きのパターン集を確認なしで読み込み、4 件を一覧に出す');
  check(!!(await p.$(search)), 'パターン集ウィンドウに検索欄がある');
  const tagList = await p.$$eval('[title="パターン集で使っているタグ（数は付いている件数。押すと絞り込み）"] button', (a) => a.map((x) => x.textContent));
  check(JSON.stringify(tagList) === JSON.stringify(['#ノルディック2', '#雪2', '#ABC1']),
    'タグの一覧: 半角カナ・全角英字・# 付きをそろえ、重複を除いて件数順 ' + JSON.stringify(tagList));
  const t1 = await p.evaluate(() => { const r = [...document.querySelectorAll('[title="このパターンを開く"]')][1].closest('.p-2.rounded'); return [...r.querySelectorAll('[title="このタグで絞り込む（もう一度押すと外す）"]')].map((x) => x.textContent); });
  check(JSON.stringify(t1) === JSON.stringify(['#雪', '#ノルディック', '#ABC']), 'SR00001 の札 ' + JSON.stringify(t1));
  check((await p.$$('[title="このパターンのタグを編集"]')).length === 4, '各パターンにタグの編集ボタン');
  await p.screenshot({ path: path.join(BUILD, 'picker.png') });

  // ---- 2. 検索 ----
  const cases = [
    ['#雪', ['SR00000', 'SR00001']], ['のる', ['SR00000', 'SR00001']], ['abc', ['SR00001']], ['ＡＢ', ['SR00001']],
    ['sr00002', ['SR00002']], ['#雪 abc', ['SR00001']], ['#ゆき', []], ['#ノル', []], ['3', ['SR00003']],
  ];
  for (const [q, want] of cases) {
    await setQuery(p, q);
    const got = await rowNames(p);
    check(JSON.stringify(got) === JSON.stringify(want), `検索「${q}」→ ${JSON.stringify(got)}`);
  }
  await setQuery(p, '#雪');
  check((await body(p)).includes('2 / 4件'), '件数「2 / 4件」を出す');
  await setQuery(p, '#ゆき');
  check((await body(p)).includes('条件に合うパターンがありません。'), '0 件の案内');
  await setQuery(p, '');
  check(await rows(p) === 4, '検索語を消すと全件');
  // 打っただけでは絞り込まず、「検索」ボタンに色が付く → ボタンで検索
  await p.type(search, '#ABC'); await sleep(100);
  const btnBg = () => p.$eval('button[aria-label="検索"]', (e) => getComputedStyle(e).backgroundColor);
  check(await rows(p) === 4 && await btnBg() === 'rgb(245, 166, 35)', '打っただけでは絞り込まず、「検索」ボタンをオレンジにする');
  await p.click('button[aria-label="検索"]'); await sleep(120);
  check(await rows(p) === 1 && await btnBg() !== 'rgb(245, 166, 35)', '「検索」ボタンで絞り込む');
  await p.keyboard.press('Escape'); await sleep(80);
  await p.focus(search); await p.keyboard.press('Escape'); await sleep(120);
  check(await rows(p) === 4 && await p.$eval(search, (e) => e.value) === '', '検索欄の Esc で検索語を消して全件');
  // あいまい検索
  const fuzzyBox = '[title^="あいまい検索:"] input[type=checkbox]';
  check(await p.$eval(fuzzyBox, (e) => e.checked), 'あいまい検索は既定でオン');
  for (const [q, want] of [['ノルデック', ['SR00000', 'SR00001']], ['のるでぃく', ['SR00000', 'SR00001']], ['abd', ['SR00001']], ['#ノルデック', []]]) {
    await setQuery(p, q);
    const got = await rowNames(p);
    check(JSON.stringify(got) === JSON.stringify(want), `あいまい検索「${q}」→ ${JSON.stringify(got)}`);
  }
  await setQuery(p, 'ノルデック');
  check((await body(p)).includes('（あいまい 2件）') && (await body(p)).includes('≈ あいまい'), 'あいまい一致の件数と印を出す');
  await p.click(fuzzyBox); await sleep(120);
  check(await rows(p) === 0, 'あいまい検索を切ると、すぐに検索し直して 0 件');
  await p.click(fuzzyBox); await sleep(120);
  check(await rows(p) === 2, 'あいまい検索を入れ直すと 2 件');
  await setQuery(p, '');
  // タグの一覧の札で絞り込み → もう一度押すと外す
  const chip = async (label) => p.evaluate((l) => { const x = [...document.querySelectorAll('[title="パターン集で使っているタグ（数は付いている件数。押すと絞り込み）"] button')].find((e) => e.textContent.startsWith(l)); x.click(); }, label);
  await chip('#ABC'); await sleep(120);
  check(await p.$eval(search, (e) => e.value) === '#ABC' && await rows(p) === 1, '一覧の札「#ABC」で絞り込む');
  await chip('#雪'); await sleep(120);
  check(await p.$eval(search, (e) => e.value) === '#ABC #雪' && await rows(p) === 1, '札を重ねると AND');
  await chip('#ABC'); await sleep(120);
  check(await p.$eval(search, (e) => e.value) === '#雪' && await rows(p) === 2, 'もう一度押すと外す');
  await setQuery(p, '');

  // ---- 3. タグの編集 ----
  const editAt = async (i) => { await p.evaluate((k) => document.querySelectorAll('[title="このパターンのタグを編集"]')[k].click(), i); await sleep(150); };
  await editAt(2);
  check((await body(p)).includes('SR00002 のタグ'), 'タグ編集ダイアログを開く');
  await p.type('#lib-tag-input', '#フェアアイル　ボーダー,テスト、ﾎﾞｰﾀﾞｰ');
  await sleep(100);
  const prev = await body(p);
  check(prev.includes('3 / 10'), '保存されるタグの数 3 / 10（全角空白・カンマ・読点で区切り、半角カナの重複を除く）');
  // 使っているタグを押して足す
  await p.evaluate(() => { const x = [...document.querySelectorAll('button')].find((e) => e.textContent.startsWith('#雪') && e.closest('.fixed.inset-0')); x.click(); });
  await sleep(80);
  check(await p.$eval('#lib-tag-input', (e) => e.value) === '#フェアアイル　ボーダー,テスト、ﾎﾞｰﾀﾞｰ #雪', '使っているタグを押すと入力欄に足す');
  await p.keyboard.press('Enter'); await sleep(200);
  check(!(await p.$('#lib-tag-input')), 'Enter で保存して閉じる');
  check((await body(p)).includes('SR00002 のタグを #フェアアイル #ボーダー #テスト #雪 にしました'), 'トーストで知らせる');
  const savTip = await p.$eval('button[title^="パターン集を保存(全データ・JSON)"]', (e) => e.title);
  check(savTip.includes('保存していない変更'), 'タグを変えると保存を促す ' + savTip);
  await setQuery(p, '#雪'); check(await rows(p) === 3, '編集したタグで検索できる'); await setQuery(p, '');
  // 上限を超える
  await editAt(3);
  await p.type('#lib-tag-input', 'a b c d e f g h i j k l');
  await sleep(80);
  check((await body(p)).includes('10個を超えた分（2個）は入りません'), '上限 10 個を超えると知らせる');
  await p.keyboard.press('Escape'); await sleep(100);
  check(!(await p.$('#lib-tag-input')), 'Esc で閉じる（保存しない）');
  check(!(await body(p)).includes('#a'), 'Esc ではタグを変えない');
  await editAt(3);
  await p.type('#lib-tag-input', 'a b c d e f g h i j k l');
  await p.evaluate(() => [...document.querySelectorAll('button')].find((e) => e.textContent === '保存' && e.closest('.fixed.inset-0')).click());
  await sleep(150);
  // 全部消す
  await editAt(0);
  await p.click('#lib-tag-input', { clickCount: 3 }); await p.keyboard.press('Backspace');
  await p.keyboard.press('Enter'); await sleep(150);
  check((await body(p)).includes('SR00000 のタグを外しました'), 'タグを空にすると外す');
  await editAt(0);
  await p.type('#lib-tag-input', 'ノルディック 雪');
  await p.keyboard.press('Enter'); await sleep(150);

  // ---- 3b. まとめてタグ ----
  const bulkBtn = async () => p.$eval('[title^="表示中の"]', (e) => e.textContent);
  check(await bulkBtn() === '4件にタグ', '検索していなければ「4件にタグ」');
  await setQuery(p, '#雪');
  check(await bulkBtn() === '3件にタグ', '絞り込むと「3件にタグ」');
  await p.click('[title^="表示中の"]'); await sleep(150);
  let bt0 = await body(p);
  check(bt0.includes('3件のタグをまとめて変更') && bt0.includes('検索「#雪」で絞り込んだ 3件') && bt0.includes('（SR00000 〜 SR00002）'), 'まとめてタグのダイアログ（対象と範囲）');
  await p.type('#lib-bulk-input', '冬');
  await sleep(80);
  check((await body(p)).includes('3件のうち 3件にタグが付きます'), '付く件数を先に出す');
  await p.keyboard.press('Enter'); await sleep(200);
  check(!(await p.$('#lib-bulk-input')) && (await body(p)).includes('3件に #冬 を付けました'), 'Enter でまとめて付ける');
  await setQuery(p, '#冬');
  check(JSON.stringify(await rowNames(p)) === JSON.stringify(['SR00000', 'SR00001', 'SR00002']), '付けたタグで検索できる');
  await p.click('[title^="表示中の"]'); await sleep(150);
  await p.evaluate(() => [...document.querySelectorAll('button')].find((e) => e.textContent === '外す' && e.closest('.fixed.inset-0')).click());
  await sleep(80);
  check((await body(p)).includes('対象のパターンに付いているタグ（押すと追加）'), '外すときは対象に付いているタグを候補に出す');
  await p.evaluate(() => [...document.querySelectorAll('.fixed.inset-0 button')].find((e) => e.textContent.startsWith('#冬')).click());
  await sleep(80);
  check((await body(p)).includes('3件のうち 3件からタグが外れます'), '外れる件数を出す');
  await p.evaluate(() => [...document.querySelectorAll('.fixed.inset-0 button')].find((e) => e.textContent === '3件から外す').click());
  await sleep(200);
  check((await body(p)).includes('3件から #冬 を外しました') && await rows(p) === 0, 'まとめて外す（#冬 の検索は 0 件に）');
  // 上限: SR00003 は 10 個付いている
  await setQuery(p, '#a');
  await p.click('[title^="表示中の"]'); await sleep(150);
  await p.type('#lib-bulk-input', 'z');
  await sleep(80);
  const bt1 = await body(p);
  check(bt1.includes('変わるパターンはありません') && bt1.includes('1件は1件10個の上限のため一部が付きません'), '上限に達したパターンには付かないことを先に知らせる');
  check(await p.$eval('#lib-bulk-input', () => [...document.querySelectorAll('.fixed.inset-0 button')].find((e) => e.textContent.endsWith('件に付ける')).disabled), '変わらなければ実行ボタンを押せない');
  await p.keyboard.press('Escape'); await sleep(100);
  check(!(await p.$('#lib-bulk-input')), 'Esc で閉じる');
  await setQuery(p, '');

  // ---- 3c. タグ編集の札: 押して名前を変える・× で外す・すべて外す ----
  const dlgBtn = (txt) => p.evaluate((t) => { const x = [...document.querySelectorAll('.fixed.inset-0 button')].find((e) => e.textContent === t); if (!x) return false; x.click(); return true; }, txt);
  await editAt(2);
  check(await p.$eval('#lib-tag-input', (e) => e.value) === '#フェアアイル #ボーダー #テスト #雪', 'タグ編集は今のタグを入れて開く');
  check(await dlgBtn('#テスト'), '保存されるタグの札を押せる');
  await sleep(100);
  const ren = '.fixed.inset-0 input[aria-label^="押すと名前を変えられます"]';
  check(!!(await p.$(ren)) && await p.$eval(ren, (e) => e.value) === 'テスト', '札を押すと名前を変える欄になる');
  await p.keyboard.press('Escape'); await sleep(100);
  check(!(await p.$(ren)) && !!(await p.$('#lib-tag-input')), '名前を変える欄の Esc はやめるだけ（ダイアログは閉じない）');
  await dlgBtn('#テスト'); await sleep(100);
  await p.click(ren, { clickCount: 3 }); await p.type(ren, 'テスト柄'); await p.keyboard.press('Enter'); await sleep(100);
  check(await p.$eval('#lib-tag-input', (e) => e.value) === '#フェアアイル #ボーダー #テスト柄 #雪', '名前を変えると同じ位置で入れ替わる');
  await p.click('.fixed.inset-0 [aria-label="#ボーダー を外す"]'); await sleep(100);
  check(await p.$eval('#lib-tag-input', (e) => e.value) === '#フェアアイル #テスト柄 #雪', '× でそのタグを外す');
  await p.evaluate(() => [...document.querySelectorAll('.fixed.inset-0 button')].find((e) => e.textContent === '保存').click()); await sleep(150);
  check((await body(p)).includes('SR00002 のタグを #フェアアイル #テスト柄 #雪 にしました'), '変更・削除を保存');
  await editAt(1);
  await dlgBtn('すべて外す'); await sleep(100);
  check(await p.$eval('#lib-tag-input', (e) => e.value) === '' && (await body(p)).includes('（なし）'), '「すべて外す」で入力を空に');
  await p.keyboard.press('Escape'); await sleep(100);
  await setQuery(p, 'sr00001');
  check((await rowNames(p)).length === 1 && (await body(p)).includes('#ABC'), 'キャンセルすれば元のまま');
  // まとめて置き換え: #テスト柄 → #テスト
  await setQuery(p, '#テスト柄');
  await p.click('[title^="表示中の"]'); await sleep(150);
  await dlgBtn('置き換える'); await sleep(80);
  check((await body(p)).includes('置き換えるタグ（変える前）') && !!(await p.$('#lib-bulk-to')), '「置き換える」で変える前・変えた後の欄');
  await p.type('#lib-bulk-input', 'テスト柄'); await p.type('#lib-bulk-to', 'テスト'); await sleep(80);
  check((await body(p)).includes('1件のうち 1件のタグが置き換わります'), '置き換わる件数を出す');
  await p.focus('#lib-bulk-to'); await p.keyboard.press('Enter'); await sleep(200);
  check((await body(p)).includes('1件の #テスト柄 を #テスト に置き換えました'), 'まとめて置き換える');
  await setQuery(p, 'sr00002');
  const t2 = await p.evaluate(() => [...document.querySelectorAll('[title="このタグで絞り込む（もう一度押すと外す）"]')].filter((x) => x.closest('.p-2.rounded')).map((x) => x.textContent));
  check(JSON.stringify(t2) === JSON.stringify(['#フェアアイル', '#テスト', '#雪']), '置き換えは同じ位置 ' + JSON.stringify(t2));
  await setQuery(p, '');
  // メニューのパターン集の一覧にもタグを出す
  await p.click('button[title="メニュー"]'); await sleep(150);
  const menuTags = await p.evaluate(() => [...document.querySelectorAll('span')].filter((e) => /^#/.test(e.textContent) && e.style.fontSize === '10px').map((e) => e.textContent));
  check(menuTags.includes('#ノルディック') && menuTags.includes('#テスト') && menuTags.includes('#j'), 'メニューの一覧にもタグの札 ' + menuTags.length + '個');
  await p.click('button[title="メニュー"]'); await sleep(100);

  // ---- 4. 保存（読み戻し検査）と中身 ----
  let before = fs.readdirSync(DL);
  await p.click('button[title^="パターン集を保存(全データ・JSON)"]'); await sleep(150);
  await p.evaluate(() => [...document.querySelectorAll('button')].find((e) => e.textContent === '保存' && e.closest('.fixed.inset-0')).click());
  const saved = keep(await newDownload(before));
  check(!!saved, '保存（読み戻し検査を通ってダウンロード）');
  check((await body(p)).includes('・タグ 4件'), '保存のトーストにタグ付きの件数');
  const d = JSON.parse(fs.readFileSync(saved, 'utf8'));
  const tg = d.entries.map((e) => e.tags || null);
  check(JSON.stringify(tg) === JSON.stringify([['ノルディック', '雪'], ['雪', 'ノルディック', 'ABC'], ['フェアアイル', 'テスト', '雪'], ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j']]),
    'ファイルの tags ' + JSON.stringify(tg));
  check(d.entries.every((e, i) => e.crc32 === E[i].crc32), 'crc32 はタグに左右されない（元のファイルと同じ）');
  check(d.version === 1 && d.memo === 'テスト用', 'version は 1 のまま・メモも残る');
  const txt = fs.readFileSync(saved, 'utf8');
  check(txt.split('\n').filter((l) => l.startsWith('{"name"')).every((l) => /"tags":\[.*\],"crc32"/.test(l)), 'tags は crc32 の直前');
  await p.close();

  // ---- 5. 読み直し → もう一度保存して同じ ----
  p = await open();
  await loadLib(p, saved);
  check(await rows(p) === 4 && !(await body(p)).includes('読み込みますか'), '保存したファイルを確認なしで読み込む');
  await setQuery(p, '#フェアアイル'); check(await rows(p) === 1, '読み直したタグで検索できる'); await setQuery(p, '');
  before = fs.readdirSync(DL);
  await p.click('button[title^="パターン集を保存(全データ・JSON)"]'); await sleep(150);
  await p.evaluate(() => [...document.querySelectorAll('button')].find((e) => e.textContent === '保存' && e.closest('.fixed.inset-0')).click());
  const saved2 = keep(await newDownload(before));
  const strip = (s) => s.replace(/"savedAt":"[^"]*"/, '');
  check(!!saved2 && strip(fs.readFileSync(saved2, 'utf8')) === strip(fs.readFileSync(saved, 'utf8')), 'もう一度保存すると保存時刻のほかは同一');
  // 後ろに追加でもタグを持ってくる
  await loadLib(p, F1);
  await p.evaluate(() => [...document.querySelectorAll('button')].find((e) => e.textContent === '後ろに追加').click());
  await sleep(300);
  check(await rows(p) === 8, '後ろに追加で 8 件');
  await setQuery(p, '#abc'); check(JSON.stringify(await rowNames(p)) === JSON.stringify(['SR00001', 'SR00005']), '追加したパターンのタグも検索できる');
  await p.close();

  // ---- 6. 旧形式（タグなし）・タグの形が違うファイル ----
  p = await open();
  await loadLib(p, F_OLD);
  check(await rows(p) === 2, 'タグの無い旧形式のファイルを読み込める');
  check(!(await p.$('[title="パターン集で使っているタグ（数は付いている件数。押すと絞り込み）"]')), 'タグが無ければタグの一覧を出さない');
  before = fs.readdirSync(DL);
  await p.click('button[title^="パターン集を保存(全データ・JSON)"]'); await sleep(150);
  await p.evaluate(() => [...document.querySelectorAll('button')].find((e) => e.textContent === '保存' && e.closest('.fixed.inset-0')).click());
  const saved3 = keep(await newDownload(before));
  const entLines = (f) => fs.readFileSync(f, 'utf8').split('\n').filter((l) => l.startsWith('{"name"')).join('\n');
  check(!!saved3 && entLines(saved3) === entLines(F_OLD), 'タグの無いパターン集は rev.76 と同じエントリ行で保存');
  await p.close();
  p = await open();
  await loadLib(p, F_BAD);
  const bt = await body(p);
  check(bt.includes('1件は範囲外や欠けた値を補正して読み込みます（ファイルの1件目）'), 'tags が配列でなければ補正として知らせる');
  await p.evaluate(() => [...document.querySelectorAll('button')].find((e) => e.textContent === 'OK').click());
  await sleep(300);
  check(await rows(p) === 2, '補正して読み込む');
  await p.close();

  // ---- 7. 英語・狭い画面 ----
  p = await open('?lang=en');
  await loadLib(p, saved);
  check(!!(await p.$('[aria-label="Search tags or numbers (e.g. #snow nor)"]')), '英語の検索欄');
  await p.evaluate(() => document.querySelectorAll('[title="Edit the tags of this pattern"]')[1].click()); await sleep(150);
  const be = await body(p);
  check(be.includes('Tags for SR00001') && be.includes('Tags to save'), '英語のタグ編集ダイアログ');
  check(!/\b(lib|tag)\.[a-zA-Z]+/.test(be), '英語で未定義のキーが出ない');
  await p.close();
  p = await open('?lang=ja', { width: 390, height: 780, isMobile: true, hasTouch: true });
  await loadLib(p, saved);
  const fs16 = await p.$eval(search, (e) => getComputedStyle(e).fontSize);
  check(fs16 === '16px', 'スマホの検索欄は 16px（iOS で拡大しない）');
  const over = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  check(!over, 'スマホで横にはみ出さない');
  await p.screenshot({ path: path.join(BUILD, 'picker-narrow.png') });
  await setQuery(p, '#雪');
  check(await rows(p) === 3, 'スマホのシートでも検索できる');
  await p.close();

  // ---- 8. U-BOX・PC10 の読み込みでファイル名をタグにする (rev.78) ----
  // 素材はアプリ自身の書き出しで作る(U-BOX の .bin と、SRDS.zip の中の .DAT)
  p = await open();
  await loadLib(p, F1);
  const menuDo = async (label) => {
    await p.click('button[title="メニュー"]'); await sleep(150);
    await p.evaluate((l) => [...document.querySelectorAll('button')].find((e) => e.textContent.trim() === l).click(), label);
    await sleep(300);
  };
  before = fs.readdirSync(DL);
  await menuDo('全てのパターンをU-BOXカード保存(SRバイナリ)');
  const ubox = keep(await newDownload(before));
  before = fs.readdirSync(DL);
  await menuDo('全てのパターンをPC10用に保存(SRDS.zip)');
  const zip = keep(await newDownload(before));
  check(!!ubox && !!zip, 'U-BOX と SRDS.zip を書き出して素材にする');
  await p.close();
  // 無圧縮 ZIP から .DAT を取り出す
  const unzip = (f) => { const b = fs.readFileSync(f), out = {}; let o = 0;
    while (b.readUInt32LE(o) === 0x04034b50) { const n = b.readUInt32LE(o + 18), nl = b.readUInt16LE(o + 26), xl = b.readUInt16LE(o + 28);
      const name = b.slice(o + 30, o + 30 + nl).toString('latin1'); out[name] = b.slice(o + 30 + nl + xl, o + 30 + nl + xl + n); o += 30 + nl + xl + n; }
    return out; };
  const z = unzip(zip);
  /* 日本語・空白を含むファイル名は CDP の uploadFile で渡せないので、ページの中で File を作って change を送る
     (ブラウザでファイルを選んだのと同じく、input.files と change イベントで読み込み処理が動く) */
  const putFiles = (sel, files) => p.evaluate((s, fl) => {
    const dt = new DataTransfer();
    for (const [name, b64] of fl) dt.items.add(new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], name));
    const inp = document.querySelector(s); inp.files = dt.files; inp.dispatchEvent(new Event('change', { bubbles: true }));
  }, sel, files.map(([n, buf]) => [n, Buffer.from(buf).toString('base64')]));
  p = await open();
  await putFiles('input[type=file]:not([accept])', [['雪柄 2色.bin', fs.readFileSync(ubox)]]);
  await sleep(500);
  check(await rows(p) === 4, 'U-BOX を読み込んで 4 件');
  let tl = await p.$$eval('[title="パターン集で使っているタグ（数は付いている件数。押すと絞り込み）"] button', (a) => a.map((x) => x.textContent));
  check(JSON.stringify(tl) === JSON.stringify(['#雪柄_2色4']), 'U-BOX の全パターンにファイル名のタグ（空白は _）' + JSON.stringify(tl));
  await putFiles('input[type=file][accept=".DAT,.dat"]', [['SR00001.DAT', z['D000/SR00001.DAT']], ['ﾉﾙﾃﾞｨｯｸ,柄.dat', z['D000/SR00002.DAT']]]);
  await sleep(600);
  check(await rows(p) === 6, 'PC10 の .DAT 2 本を後ろに追加して 6 件');
  await setQuery(p, '#SR00001');
  check(JSON.stringify(await rowNames(p)) === JSON.stringify(['SR00004']), '.DAT ごとにファイル名のタグ（SR00001.DAT → #SR00001）');
  await setQuery(p, '#ノルディック_柄');
  check(JSON.stringify(await rowNames(p)) === JSON.stringify(['SR00005']), 'ファイル名の半角カナ・カンマもそろえる（→ #ノルディック_柄）');
  await setQuery(p, '雪柄');
  check(await rows(p) === 4, 'ファイル名の一部でも検索できる');
  await setQuery(p, '');
  // タグを付けたまま保存できる
  before = fs.readdirSync(DL);
  await p.click('button[title^="パターン集を保存(全データ・JSON)"]'); await sleep(150);
  await p.evaluate(() => [...document.querySelectorAll('button')].find((e) => e.textContent === '保存' && e.closest('.fixed.inset-0')).click());
  const saved4 = keep(await newDownload(before));
  const t4 = saved4 && JSON.parse(fs.readFileSync(saved4, 'utf8')).entries.map((e) => (e.tags || []).join(','));
  check(JSON.stringify(t4) === JSON.stringify(['雪柄_2色', '雪柄_2色', '雪柄_2色', '雪柄_2色', 'SR00001', 'ノルディック_柄']), 'ファイル名のタグをパターン集に保存 ' + JSON.stringify(t4));
  await p.close();

  check(errs.length === 0, 'JS エラーなし' + (errs.length ? ' ' + JSON.stringify(errs.slice(0, 3)) : ''));
  await b.close();
  console.log(`  ${ok}/${n}`);
  process.exit(ok === n ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
