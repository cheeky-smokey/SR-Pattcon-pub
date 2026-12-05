// ビューア試験: SRCarriageSim_viewer.html をヘッドレス Chrome のデモ (模擬キャリッジ) で動かす
//   使い方: node tests/viewer/viewer_test.js   環境変数 CHROME (既定 /usr/bin/google-chrome)
'use strict';
const path = require('path');
const puppeteer = require('puppeteer-core');
const ROOT = path.resolve(__dirname, '..', '..');
const VIEWER = path.join(ROOT, 'tools', 'SRCarriageSim_viewer.html');
const BUILD = path.join(ROOT, 'tests', 'build');
(async () => {
  console.log('[viewer]');
  require('fs').mkdirSync(BUILD, { recursive: true });
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: 'new' });
  const p = await b.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type()==='error') errs.push(m.text()); });
  await p.goto('file://' + VIEWER);
  let ok = 0, n = 0;
  const check = (c, msg) => { n++; if (c) { ok++; console.log('  ok:', msg); } else console.log('  NG:', msg); };
  const side = () => p.$eval('#sideLbl', e => e.textContent);
  const logTxt = () => p.evaluate(() => document.body.innerText);
  const homeBtn = await p.$('button[data-cmd="home"]');
  check(!!homeBtn, '右端に戻すボタンがある');
  check(await p.$eval('button[data-cmd="home"]', e => e.textContent.includes('右端に戻す')), 'ボタンの名前');
  await p.click('#btnDemo'); await new Promise(r => setTimeout(r, 300));
  await p.evaluate(() => send('speed 2000'));
  await p.click('button[data-cmd="l"]'); await new Promise(r => setTimeout(r, 1500));
  check(await side() === '左端', '左行きのあとキャリッジは左端');
  const rows1 = await p.$eval('#rowCount', e => e.textContent);
  await p.click('button[data-cmd="home"]'); await new Promise(r => setTimeout(r, 200));
  check(await side() === '右端', '右端に戻すでキャリッジは右端');
  check((await logTxt()).includes('右端に戻しました'), 'ログに「右端に戻しました」');
  check(await p.$eval('#rowCount', e => e.textContent) === rows1, '段の記録は残る');
  // 走行中のリセット
  await p.evaluate(() => send('speed 10'));
  await p.click('button[data-cmd="p"]'); await new Promise(r => setTimeout(r, 300));
  const disabled = await p.$eval('button[data-cmd="home"]', e => e.disabled);
  check(!disabled, '走行中もボタンを押せる');
  await p.click('button[data-cmd="home"]'); await new Promise(r => setTimeout(r, 200));
  { const sd = await side(); const lt = await logTxt(); const i = lt.indexOf('@ABORT'); console.log('  side=', sd, ' abortIdx=', i, i>=0 ? JSON.stringify(lt.slice(i-80, i+40)) : ''); check(sd === '右端', '走行中のリセットで右端'); }
  const runEnabled = await p.$eval('button[data-cmd="p"]', e => !e.disabled);
  check(runEnabled, 'リセット後は 1パス を押せる');
  // 左端に置く (home L。1205)
  check(await p.$eval('button[data-cmd="home L"]', e => e.textContent.includes('左端に置く')), '左端に置くボタンがある (1205)');
  await p.evaluate(() => send('speed 2000'));
  await p.click('button[data-cmd="home L"]'); await new Promise(r => setTimeout(r, 200));
  check(await side() === '左端' && (await logTxt()).includes('左端に置きました'), '左端に置くでキャリッジは左端');
  await p.click('button[data-cmd="p"]'); await new Promise(r => setTimeout(r, 1500));
  check(await p.evaluate(() => S.waves[S.waves.length-1].dir) === 'R' && await side() === '右端', '左端に置いたあとの 1パス は右行き');
  // init
  await p.evaluate(() => send('speed 2000'));
  await p.click('button[data-cmd="l"]'); await new Promise(r => setTimeout(r, 1500));
  check(await side() === '左端', '左行きのあと左端 (2)');
  await p.click('button[data-cmd="init"]'); await new Promise(r => setTimeout(r, 200));
  check(await side() === '右端' && await p.$eval('#rowCount', e => e.textContent) === '0', '最初からやり直すで右端・段 0');
  // 次のパスの波形: OCD は L から始まる (左行き = dirlag 0 で H に切り替わる) → 右行きの OCD 開始レベルを確認
  await p.evaluate(() => send('dirlag 3'));
  await p.click('button[data-cmd="p"]'); await new Promise(r => setTimeout(r, 1500));
  const w = await p.evaluate(() => S.waves[S.waves.length-1]);
  const ocd0 = (parseInt(w.d[0],16) >> 3) & 1, ocdEnd = (parseInt(w.d[w.d.length-1],16) >> 3) & 1;
  check(w.dir === 'L' && ocd0 === 0 && ocdEnd === 1, `リセット後の左行きは OCD L から H へ (始め ${ocd0}・終わり ${ocdEnd})`);
  { const r = await p.evaluate(() => S.rows[S.rows.length - 1]);
    const n_ = (r.bits.match(/_/g) || []).length;
    // 既定 (EC1) の左行き −1 では入口側 (右端)、右行き 0 では出口側 (右端) の針が "_" (1118c。どちらの向きも R 側)
    check(n_ === 1 && r.bits[r.bits.length - 1] === '_', `デモの @ROW は右端の針だけ "_" (${r.dir} ${r.bits.slice(0, 6)}…${r.bits.slice(-6)})`); }
  // 選針の遅れ (1118、1118b で向きごと、1118c で負 = 先行): 既定は EC1 の左行き −1・右行き 0。変えると本機 (デモ) へ sellag L R を送る
  check(await p.$eval('#sellagL', e => e.value) === '-1' && await p.$eval('#sellagR', e => e.value) === '0', '「選針の遅れ」の既定は左行き −1 (1 目先・先行)・右行き 0 (EC1)');
  await p.select('#sellagR', '2'); await new Promise(r => setTimeout(r, 200));
  check(await p.evaluate(() => S.cfg.sellagL === -1 && S.cfg.sellagR === 2) && (await logTxt()).includes('> sellag -1 2'), '右行きを選ぶと sellag -1 2 を送り、@CFG の sellagl・sellagr を読む');
  await p.select('#sellagL', '0'); await p.select('#sellagR', '0'); await new Promise(r => setTimeout(r, 200));
  check(await p.evaluate(() => S.cfg.sellagL === 0 && S.cfg.sellagR === 0) && (await logTxt()).includes('> sellag 0 0'), '両方 0 にすると sellag 0 0');
  check(await p.evaluate(() => { onLine('@CFG ver=1118 sellag=1'); const a = S.cfg.sellagL === 1 && S.cfg.sellagR === 1;
    onLine('@CFG ver=1117'); const b = S.cfg.sellagL === 0 && S.cfg.sellagR === 0;
    onLine('@CFG ver=1118c sellagl=-1 sellagr=0'); const c = S.cfg.sellagL === -1 && S.cfg.sellagR === 0;
    onLine('@CFG ver=demo sellagl=0 sellagr=0'); return a && b && c; }), '1118 の @CFG (sellag) は両方の向きに、1117 (なし) は 0、負の sellagl も読む');
  { // デモの模擬コントローラは OPC が H の間だけ、sellag −1 では 1 目先の針の柄を出す (EC1 の左行き)
    const insOf = (w) => [...w.d].map(ch => (parseInt(ch, 16) >> 2) & 1).join('');
    await p.evaluate(() => send('init')); await new Promise(r => setTimeout(r, 200));
    await p.click('button[data-cmd="p"]'); await new Promise(r => setTimeout(r, 1500));
    const w0 = await p.evaluate(() => S.waves[S.waves.length - 1]);
    const r0 = await p.evaluate(() => S.rows[S.rows.length - 1]);
    await p.select('#sellagL', '-1'); await new Promise(r => setTimeout(r, 200));
    await p.evaluate(() => send('init')); await new Promise(r => setTimeout(r, 200));
    await p.click('button[data-cmd="p"]'); await new Promise(r => setTimeout(r, 1500));
    const w1 = await p.evaluate(() => S.waves[S.waves.length - 1]);
    const r1 = await p.evaluate(() => S.rows[S.rows.length - 1]);
    // sellag −1 は走行の始めが 1 目外 (from + 1)。同じクロック番号の選針位置は 1 目右なので、1 目先の柄を出すと
    // INS は OPC の変わり目の 2 クロックを除いて sellag 0 と同じになる
    const a = insOf(w0), b = insOf(w1); let diff = 0;
    for (let i = 0; i < Math.min(a.length, b.length); i++) diff += a[i] !== b[i];
    check(w0.dir === 'L' && w1.from === w0.from + 1 && diff >= 1 && diff <= 2,
      `sellag −1 のデモは 1 目先の柄を出す (from ${w0.from}→${w1.from}、INS の違い ${diff} クロック)`);
    check(r0.bits[0] === '_' && r1.bits[r1.bits.length - 1] === '_' && r1.bits[0] !== '_' &&
          r1.bits.slice(0, -1) .replace(/_/g, '') === r1.bits.slice(0, -1) && r0.bits.slice(1, -1) === r1.bits.slice(1, -1),
      `左行きの @ROW: sellag 0 は出口 (左端)、−1 は入口 (右端) が "_"、柄は同じ (${r1.bits.slice(0, 6)}…${r1.bits.slice(-6)})`);
  }
  await p.screenshot({ path: path.join(BUILD, 'viewer.png'), fullPage: true });
  check(errs.length === 0, 'JS エラーなし ' + errs.join(' | '));
  console.log(`  ${ok}/${n} passed`);
  await b.close(); process.exit(ok === n ? 0 : 1);
})();
