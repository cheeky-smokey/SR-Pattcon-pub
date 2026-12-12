// 結合試験: SRパタコン（オフライン版、ヘッドレス Chrome）⇔ M5キャリコン（ホスト版）⇔ キャリッジシミュレータ（ホスト版）
//
// ホストの結合プログラム（tests/build/host）が M5キャリコンとキャリシムのスケッチを同じ仮想時計で動かし、
// インタフェース基板と同じ配線（非反転、未接続は H）でつなぐ。この試験は M5 の WebSocket を実際のポート
// （127.0.0.1:21075）に出すブリッジになり、アプリを開いて接続・空通し・スタート・ストップを画面から操作する。
// 判定: キャリシムが記録した各パスの選針（@ROW の bits）を、M5 がそのパスで選針に使った段（シリアルの
//   「[KNIT] bind row N」）の ROW_DATA と比べる。アプリは先読み（rev.65）で数段先まで送るので、パスの直前の
//   ROW_DATA ではなく M5 の bind で対応を取る。bind の並びが段を飛ばしていないことも確かめる。
//   目 = (針 − 基準目) mod 目数（横2倍は 2 針で 1 目）。基準目は EC1 と同じく区間ごと（キャリシムの ref1 / ref2。
//   c = 区間内のカーソル / m = 区間の中央。.5 は右の針）。区間外（-）と出口側のポイントカムの針（_）は比べない。
//
// 使い方: node tests/e2e/e2e.js [オプション]
//   --scenario knit|car|calfail|rewind|release|reposition  knit = 空通し → 編み込み（既定）/ car = キャリッジの接続確認 / calfail = 空通しの不一致 /
//                    rewind = 本体での一時停止と編み直し（--passes パス編む → 一時停止 → 平編みの 1 パス → --rewind-rows 段
//                    （既定 2）戻して編み直す → 再開 → 2 パス。Core2 はシリアルの pause / rewind / resume、HOST_BOARD=tab5 は
//                    画面のボタンと段に触れて操作（2 段のみ）。rev.68）/
//                    release = 空通しの結果の保持（ストップでは消さず位置ずれの案内も出さない → スタートし直すと空通しなしで続く →
//                    つないだまま空通しを押すとやり直す → アプリの「切断」で消える → つなぎ直すと空通しが要る。HOST_BOARD=tab5 は
//                    画面の「切断」（長押し）でも消える。rev.69）/
//                    reposition = キャリッジを数えずに動かす（左行きのあとキャリシムの home R で右端へ移し、また左行き。
//                    同じ向きでも新しいパスとして位置を合わせ直し、音声 15 を出さずに選針する。rev.73）
//   --rewind-rows R  rewind で戻す段数（既定 2）
//   --rewind-move R|L  rewind で戻す段を決めたあと、キャリシムの home R／L でキャリッジを数えずにその端へ移してから編み直す。
//                    編み直しの端は決めない（rev.74。rev.72・73 の --rside と「編直し位置」はなくした）ので、M5 はキャリッジを動かした
//                    向きで最初のパスから編み直す（右端からなら左行き）。指定しなければ止めた端から（一時停止中のパスの逆向き）
//   --pattern FILE   図案（.txt = SR テキスト、.json = パターン）。既定 tests/e2e/data/pattern2.txt
//   --passes N       編み込みのパス数（既定 8）
//   --vx / --hx      縦2倍 / 横2倍
//   --side L         左端から空通し（既定は右端）。rev.74 から開始側は選ばないので、キャリシムを左端に置いて動かすだけ。
//                    M5 が動かした向きで左端からと決めること（[CAL] out: from the left end・STATUS [5] = 1）を確かめる
//   --dirlag N       キャリシムの dirlag（動き出してから OCD を切り替えるまでの ONP 数）。端に置いたキャリッジの ICD が数目
//                    遅れて切り替わっても、M5 がその数目を往路に数えず、新しい向きで往路をやり直して空通しが通ることを確かめる（rev.74）
//   --cams "..."     キャリシムのポイントカム（例 "L40 L10 R10 R40"）
//   --on1 "..."      キャリシムのカーソル（例 "R1 R20"）
//   --stop-at K      K 番め（0 起点）のパスの途中でストップし、スタートし直す
//   --stall K        K 番め（0 起点）のパスの前から通信を止める（ブリッジがアプリ ⇔ M5 のフレームを両方向とも
//                    溜めておく）。--stall-passes P（既定 2）パス編んでから溜めたフレームを流す。先読みしたパスで
//                    編み続け、データ待ち（平編み）にならないことを確かめる（rev.65）
//   --sellag "L [R]" キャリシムの選針の遅れ（既定 "-1 0" = EC1 の出方。2 つなら左行き・右行き。負 = 先行。1118c）。
//                    M5キャリコン（rev.66）も既定で EC1 と同じく左行きだけ 1 目先の柄を出す（SEL_ADJ_LEFT +1・SEL_ADJ_RIGHT 0）ので一致する
//   --seladj "L R"   M5キャリコンの選針の補正（シリアルの seladj。左行き・右行き。+ = 先行。既定は送らない = config.h の 1 0）
//   --ons-idle MS    M5キャリコンの選針出力の待機（シリアルの onsidle。INP が MS 来ないと ONS を L にする。既定は送らない =
//                    config.h の 20000）。パスの合間ごとに L になり、次のパスの INP で戻っても柄どおりに選針することと、
//                    止まっている間の INS が L、onsidle 0 で H に戻ることを確かめる（rev.67）
//   --speed X        仮想時間 / 実時間（既定 1）
// 環境変数: CHROME（Chrome の実行ファイル。既定 /usr/bin/google-chrome）、HOST_BOARD=tab5（M5 を Tab5 として動かす。rev.68）
// 終了コード: すべて合格なら 0。ログは tests/build/e2e-<名前>.log、画面は tests/build/e2e-<名前>-*.png
'use strict';
const path = require('path');
const fs = require('fs');
const { spawn, spawnSync } = require('child_process');
const { WebSocketServer } = require('ws');
const puppeteer = require('puppeteer-core');

const ROOT = path.resolve(__dirname, '..', '..');
const BUILD = path.join(ROOT, 'tests', 'build');
const APP = path.join(ROOT, 'app', 'SR-Pattcon_offline.html');
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const CUR = 120;                                    // キャリシムの既定のカーソル R1 の針番号

// ---- オプション
const argv = process.argv.slice(2);
const opt = { scenario: 'knit', pattern: path.join(__dirname, 'data', 'pattern2.txt'), passes: 8, speed: '1', name: '', stallPasses: 2, sellag: '-1 0', rewindRows: 2 };
for (let i = 0; i < argv.length; i++) {
  const a = argv[i], v = () => argv[++i];
  if (a === '--scenario') opt.scenario = v();
  else if (a === '--pattern') opt.pattern = path.resolve(v());
  else if (a === '--passes') opt.passes = +v();
  else if (a === '--vx') opt.vx = true;
  else if (a === '--hx') opt.hx = true;
  else if (a === '--side') opt.side = v();
  else if (a === '--dirlag') opt.dirlag = +v();
  else if (a === '--cams') opt.cams = v();
  else if (a === '--on1') opt.on1 = v();
  else if (a === '--stop-at') opt.stopAt = +v();
  else if (a === '--stall') opt.stall = +v();
  else if (a === '--stall-passes') opt.stallPasses = +v();
  else if (a === '--sellag') opt.sellag = v();
  else if (a === '--seladj') opt.seladj = v();
  else if (a === '--ons-idle') opt.onsIdle = +v();
  else if (a === '--rewind-rows') opt.rewindRows = +v();
  else if (a === '--rewind-move') opt.rewindMove = v();
  else if (a === '--speed') opt.speed = v();
  else if (a === '--name') opt.name = v();
  else { console.error('不明なオプション: ' + a); process.exit(2); }
}
const NAME = opt.name || opt.scenario;
fs.mkdirSync(BUILD, { recursive: true });
const LOGF = path.join(BUILD, `e2e-${NAME}.log`);
const LOG = fs.createWriteStream(LOGF);
const t0 = Date.now();
const log = (...a) => LOG.write(((Date.now() - t0) / 1000).toFixed(2) + ' ' + a.join(' ') + '\n');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- 結果
const results = []; let okN = 0;
const check = (c, msg) => { const line = (c ? 'ok: ' : 'NG: ') + msg; results.push(line); if (c) okN++; console.log('  ' + line); log(line); };

// ---- ホスト（M5 + キャリシム）
const TAB5 = process.env.HOST_BOARD === 'tab5';
const host = spawn(path.join(BUILD, 'host'), [path.join(BUILD, 'm5.so'), path.join(BUILD, 'sim.so'), opt.speed], { stdio: ['pipe', 'pipe', 'pipe'] });
host.stderr.on('data', (d) => log('HOST-ERR', d.toString().trim()));
const simLines = [], m5Lines = [], timeline = [];   // timeline: アプリ → M5 の ROW_DATA・キャリシムの行・M5 の行を時刻順に
const waiters = [], clients = new Map();
let nextNum = 0, buf = '', modeRows = 0;
// 通信を止める（--stall）: 止めている間は両方向のフレームと pong を溜め、再開したら順に流す
let hold = false, holdBinds = 0;
const held = [];
const deliver = (fn) => (hold ? held.push(fn) : fn());
const release = () => { hold = false; log('STALL release', held.length); held.splice(0).forEach((fn) => fn()); };
host.stdout.on('data', (d) => {
  buf += d.toString();
  let i;
  while ((i = buf.indexOf('\n')) >= 0) {
    const l = buf.slice(0, i); buf = buf.slice(i + 1);
    const tag = l[0], rest = l.slice(2);
    if (tag === 'S') {
      const [n, hx] = rest.split(' '); log('M5→APP', n, hx);
      deliver(() => { for (const [num, ws] of clients) if (+n === 255 || num === +n) ws.send(Buffer.from(hx || '', 'hex')); });
    } else if (tag === 'G') { const ws = clients.get(+rest); if (ws) ws.ping(); }
    else if (tag === 'X') { log('M5 disconnect', rest); for (const [num, ws] of clients) if (+rest === 255 || num === +rest) ws.close(); }
    else if (tag === 'Y') { simLines.push(rest); timeline.push({ sim: rest }); log('SIM', rest); }
    else if (tag === 'M') { m5Lines.push(rest); timeline.push({ m5: rest }); log('M5', rest); if (hold && /^\[KNIT\] bind row/.test(rest)) holdBinds++; }
    else if (tag === 'L') log('LCD' + rest);
    else if (tag === 'V') log('PIN', rest);
    else log('?', l);
    for (const w of [...waiters]) if (w.re.test(l)) { waiters.splice(waiters.indexOf(w), 1); w.resolve(l); }
  }
});
const waitLine = (re, ms = 30000) => new Promise((resolve, reject) => {
  const w = { re, resolve }; waiters.push(w);
  setTimeout(() => { if (waiters.includes(w)) { waiters.splice(waiters.indexOf(w), 1); reject(new Error('待ちきれない: ' + re)); } }, ms);
});
const hostCmd = (s) => { log('CMD', s); host.stdin.write(s + '\n'); };
const sim = async (cmd, idle, ms = 30000) => { hostCmd('SIM ' + cmd); if (idle) await waitLine(idle, ms); };
const insLevel = async () => { hostCmd('PIN 1 7'); return +(await waitLine(/^V 1 7 /, 5000)).split(' ')[3]; };   // キャリシムの INS (= M5 の ONS)
// Tab5 の画面を押す (TOUCH)。ボタンの場所は M5 が起動時にシリアルへ出す [T5] btn
const touch = async (x, y, ms = 150) => { hostCmd(`TOUCH ${Math.round(x)} ${Math.round(y)}`); await sleep(ms); hostCmd('TOUCH -1'); await sleep(300); };
const t5Btn = (id) => { const l = m5Lines.find((v) => v.startsWith(`[T5] btn ${id} `)); const [x, y, w, h] = l.split(' ').slice(3).map(Number); return { x, y, w, h }; };
const tapBtn = async (id, ms) => { const b = t5Btn(id); await touch(b.x + b.w / 2, b.y + b.h / 2, ms); };
// 操作してからその応答の行を待つ (行が操作の途中で届いても取りこぼさないよう、先に待ち始める)
const actWait = async (act, re, ms = 5000) => { const w = waitLine(re, ms); await act(); return w; };
// M5 の画面を PNG にする (SHOT → tests/host/shot.py。Tab5 の結合試験で撮る。rev.68)
const m5shot = async (tag) => {
  const j = path.join(BUILD, `e2e-${NAME}-m5-${tag}.json`), png = j.replace(/\.json$/, '.png');
  const w = waitLine(new RegExp('^H ' + j.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), 5000);
  hostCmd('SHOT ' + j); await w;
  const r = spawnSync('python3', [path.join(ROOT, 'tests', 'host', 'shot.py'), j, png]);
  log('SHOT', png, r.status === 0 ? 'ok' : String(r.stderr));
};
const acksNow = () => fs.readFileSync(LOGF, 'utf8').split('\n').filter((l) => / M5→APP \d+ 82/.test(l)).length;

// ---- WebSocket ブリッジ（アプリ ⇔ ホスト）
const wss = new WebSocketServer({ host: '127.0.0.1', port: 21075 });
wss.on('connection', (ws) => {
  const num = nextNum++ % 8; clients.set(num, ws); log('WS connect', num); hostCmd('C ' + num);
  ws.on('message', (data) => {
    const b = Buffer.from(data); log('APP→M5', num, b.toString('hex'), hold ? '(held)' : '');
    deliver(() => {
      if (b[0] === 0x01) modeRows = b[3] | (b[4] << 8);
      if (b[0] === 0x02) timeline.push({ row: b });
      hostCmd('B ' + num + ' ' + b.toString('hex'));
    });
  });
  ws.on('pong', () => deliver(() => hostCmd('P ' + num)));
  ws.on('close', () => { log('WS close', num); clients.delete(num); hostCmd('D ' + num); });
});

// ---- 照合
const parseRow = (l) => Object.fromEntries(l.split(' ').slice(1).map((kv) => kv.split('=')));
function compareKnitting(stoppedPass) {
  const byIdx = new Map(), passes = [], sent = [], binds = [], repBinds = [];
  let started = false;
  for (const e of timeline) {
    if (e.row) { const idx = e.row[1] | (e.row[2] << 8); byIdx.set(idx, e.row); sent.push(idx); started = true; continue; }
    if (!started) continue;                        // 空通しのパスはスタート前
    if (e.m5) {                                    // M5 がこのパスで選針に使った段
      const m = /^\[KNIT\] bind row (\d+)/.exec(e.m5), mr = /^\[REW\] bind hist \d+ row (\d+)/.exec(e.m5);   // 編み直しは履歴のパス (rev.68)
      if (m && passes.length && !passes[passes.length - 1].frame) { passes[passes.length - 1].frame = byIdx.get(+m[1]); binds.push(+m[1]); }
      if (mr && passes.length && !passes[passes.length - 1].frame) { const P = passes[passes.length - 1]; P.frame = byIdx.get(+mr[1]); P.rep = true; repBinds.push(+mr[1]); }
    } else if (e.sim.startsWith('@PASS ')) passes.push({ frame: null });
    else if (e.sim.startsWith('@ROW ') && passes.length && !passes[passes.length - 1].row) passes[passes.length - 1].row = parseRow(e.sim);
  }
  // bind の並び: 同じ段（縦2倍の 2 回目・途中で折り返した・ストップ後）か、送った順の次の段だけ（段を飛ばさない）
  const firstStep = sent.findIndex((v, i) => i > 0 && v !== sent[0]);
  const step = firstStep > 0 ? sent[firstStep] - sent[0] : 1, R = modeRows || 1;
  const succ = (i) => (((i + (step > 0 ? 1 : -1)) % R) + R) % R;
  const seqOk = binds.length > 0 && binds[0] === sent[0] && binds.every((b, i) => i === 0 || b === binds[i - 1] || b === succ(binds[i - 1]));
  log('SENT ' + sent.join(' ')); log('BIND ' + binds.join(' '));
  check(seqOk, `M5 は受け取った順に段を飛ばさず編む（bind ${binds.join(' ')}）`);
  const kp = passes.filter((p) => p.frame && p.row);
  const refN = (code) => Math.ceil(parseFloat(String(code).slice(1)));   // c120 / m95 / m119.5（→ 右の針）
  kp.forEach((k, i) => {
    const f = k.frame, r = k.row, W = f[6] | (f[7] << 8), B = Math.ceil(W / 8);
    const rowIdx = f[1] | (f[2] << 8), pass = f[8 + B], col = f[9 + B], hx = (f[3] & 0x20) ? 2 : 1, P = W * hx;
    const bit = (s) => (f[8 + (s >> 3)] >> (s & 7)) & 1;
    const ref = [refN(r.ref1), r.ref2 && r.ref2 !== '-' ? refN(r.ref2) : CUR];
    let got = '', exp = '';
    for (let j = 0; j < r.bits.length; j++) {
      const nd = +r.l + j, ch = r.bits[j];
      if (ch === '-' || ch === '_') continue;
      const w = (+r.l2 >= 0 && nd >= +r.l2 && nd <= +r.r2) ? 1 : 0;
      got += ch; exp += bit(Math.floor((((nd - ref[w]) % P) + P) % P / hx));
    }
    const ok = got === exp;
    log(`PASS ${i + 1} sim#${r.n} dir=${r.dir} ref=${r.ref1}/${r.ref2} ROW_DATA idx=${rowIdx} pass=${pass} col=${col} W=${W}\n   got ${got}\n   exp ${exp} ${ok ? 'OK' : 'NG'}`);
    if (i === stoppedPass) {                       // 途中でストップしたパス: 比べず、次のパスで同じ段を編み直すことを見る
      const nx = kp.slice(i + 1).find((k) => !k.rep);   // 間に編み直しのパスがあれば飛ばす (rev.73)
      check(!nx || (nx.frame[1] | (nx.frame[2] << 8)) === rowIdx, `パス ${i + 1} の途中でストップし、スタートし直すと同じ段（送出段 ${rowIdx}）から編む`);
      return;
    }
    check(ok, `パス ${i + 1}（${r.dir === 'L' ? '左行き' : '右行き'}、${k.rep ? '編み直し・' : ''}送出段 ${rowIdx}・パス ${pass}・色 ${col}、基準目 ${r.ref1}${r.ref2 !== '-' ? '/' + r.ref2 : ''}）の選針が ROW_DATA と一致`);
  });
  compareKnitting.binds = binds; compareKnitting.repBinds = repBinds; compareKnitting.kp = kp;
  return kp.length;
}

// ---- シナリオ
(async () => {
  console.log(`[e2e] ${NAME}`);
  const browser = await puppeteer.launch({ executablePath: CHROME, args: ['--no-sandbox'], headless: 'new' });
  const p = await browser.newPage(); await p.setViewport({ width: 1400, height: 1100 });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  p.on('dialog', async (d) => { log('DIALOG', d.message()); await d.accept(); });
  const click = async (text) => { const [e] = await p.$$(`xpath/.//button[contains(normalize-space(.), "${text}")]`); if (!e) throw new Error('ボタンがない: ' + text); await e.click(); };
  const bodyText = () => p.evaluate(() => document.body.innerText);
  const shot = (s) => p.screenshot({ path: path.join(BUILD, `e2e-${NAME}-${s}.png`) });
  let guideSeen = '';                                // 空通しを押した直後のアプリの案内 (最初の 1 回。rev.74)
  const calibrate = async (left) => {
    await click('空通し'); await sleep(800);
    if (!guideSeen) {
      guideSeen = await p.$eval('[data-testid="kc-guide"]', (e) => e.textContent).catch(() => '?');
      if (TAB5) await m5shot('place');               // 置き場所の案内の画面 (左右どちらへも。rev.74)
    }
    await sim('p', left ? /^Y @IDLE side=R/ : /^Y @IDLE side=L/); await sleep(600);
    await sim('p', left ? /^Y @IDLE side=L/ : /^Y @IDLE side=R/); await sleep(2500);
  };
  try {
    await p.goto('file://' + APP + '?lang=ja');
    await sleep(1200);
    await (await p.$(opt.pattern.endsWith('.json') ? 'input[accept="application/json"]' : 'input[accept=".txt,text/plain"]')).uploadFile(opt.pattern);
    await sleep(800);
    await click('編み機'); await sleep(800);
    if (opt.vx) { await click('縦2倍'); await sleep(300); }
    if (opt.hx) { await click('横2倍'); await sleep(300); }
    const url = await p.$('input[value^="ws://"]');
    await url.click({ clickCount: 3 }); await url.type('ws://127.0.0.1:21075');
    await click('接続');
    await waitLine(/^S \d+ 81/, 10000);            // READY
    await sleep(800);
    check(/接続中/.test(await bodyText()), 'アプリが M5 に接続し READY を受けた');
    check(m5Lines.some((l) => /\[CAR\] detected/.test(l)), 'M5 が起動時にキャリシムを確かめた（ICD・IPC = L）');
    check(m5Lines.some((l) => /\[SEL\] adj L=1 R=0/.test(l)), 'M5 の選針の補正は既定で左行き +1・右行き 0（EC1 と同じく左行きだけ 1 目先行。rev.66）');
    check(m5Lines.some((l) => l.includes('[ONS] idle L after 20000 ms')), 'M5 の選針出力の待機は既定で 20 秒（INP が来ないと ONS を L。rev.67）');
    await sim('sellag ' + opt.sellag); await sleep(300);   // キャリシムの既定 -1 0 (EC1 の出方)。M5 も既定で同じく先行して選針する
    if (opt.seladj) {
      hostCmd('M5 seladj ' + opt.seladj); await waitLine(/^M \[SEL\] adj/, 5000);
      const [aL, aR] = opt.seladj.trim().split(/\s+/);
      check(m5Lines.some((l) => l.includes(`[SEL] adj L=${aL} R=${aR}`)), `M5 の seladj ${opt.seladj} を受け付けた`);
    }
    if (opt.onsIdle) {
      hostCmd('M5 onsidle ' + opt.onsIdle); await waitLine(/^M \[ONS\] idle L/, 5000);
      check(m5Lines.some((l) => l.includes(`[ONS] idle L after ${opt.onsIdle} ms`)), `M5 の onsidle ${opt.onsIdle} を受け付けた`);
      if (!m5Lines.some((l) => /\[ONS\] no INP/.test(l))) await waitLine(/^M \[ONS\] no INP/, opt.onsIdle + 5000);   // 同じ読み込みで来ていることがある
      check(await insLevel() === 0, `INP が ${opt.onsIdle} ms 来ないと ONS（キャリシムの INS）が L になる`);
    }
    if (opt.cams) { await sim('cam ' + opt.cams); await sleep(300); }
    if (opt.on1) { await sim('on1 ' + opt.on1); await sleep(300); }
    if (opt.scenario === 'rewind' || opt.scenario === 'release') {
      // 接続の音声: 「SRパタコンと接続しました」(19) だけ。rev.72・73 はこのあとに空通し位置・編直し位置 (30〜34) を続けた
      const vi = (n) => m5Lines.findIndex((l) => new RegExp(`^\\[VOICE\\] ${n} `).test(l));
      if (vi(19) < 0) await waitLine(/^M \[VOICE\] 19 /, 15000).catch(() => {});
      await sleep(500);
      check(vi(19) >= 0 && [30, 31, 32, 33, 34].every((n) => vi(n) < 0), 'つなぐと「接続しました」（19）だけを言い、空通し位置・編直し位置（30〜34）は言わない（rev.74）');
    }

    if (opt.scenario === 'car') {
      // 左行きのあとケーブルを抜く → 左端（OCD = H）で挿し直す → 空通しで尋ねられる → キャリシムの home で確かめて始まる
      await sim('l', /^Y @IDLE side=L/); await sleep(300);
      hostCmd('CAR 0'); await waitLine(/^M \[CAR\] not detected/, 5000);
      check(true, 'ケーブルを抜くと M5 が「外れた」とする（入力 4 本とも H が 1 秒）');
      hostCmd('CAR 1'); await sleep(1500);
      check(!m5Lines.slice(-3).some((l) => /\[CAR\] detected/.test(l)), '左端（OCD = H）で挿し直しても確かめない');
      await click('空通し'); await sleep(1200);
      check(!!(await p.$('[data-testid="kc-carask"]')), 'アプリが「接続確認を無視して空通しするか」を尋ねる（NAK 5）');
      check(m5Lines.some((l) => /not detected \(ICD\/IPC not L\): ask to ignore/.test(l)), 'M5 も尋ね、シリアルに判定どおり「ICD/IPC not L」と出す');
      await shot('ask');
      await sim('home', /^M \[CAR\] detected while asking/, 5000);
      check(true, 'キャリシムの home で M5 が確かめ、そのまま空通しを始める');
      await sleep(1000);
      check(!(await p.$('[data-testid="kc-carask"]')), 'アプリのダイアログが閉じる');
      await sim('p', /^Y @IDLE side=L/); await sleep(600);
      await sim('p', /^Y @IDLE side=R/); await sleep(2500);
      check(/空通し ✓/.test(await bodyText()), '空通しが完了する');
    } else if (opt.scenario === 'rewind') {
      // 本体での一時停止と編み直し (rev.68)
      await calibrate(false);
      check(/空通し ✓/.test(await bodyText()), 'アプリが「空通し ✓」になった');
      check(!m5Lines.some((l) => /^\[NVS\] re-knit side/.test(l)) && (!TAB5 || !m5Lines.some((l) => l.startsWith('[T5] btn 11 '))),
        '編み直し側の設定はない（起動時に読み込まない。Tab5 の「編直し位置」ボタンもない。rev.74）');
      await click('スタート'); await sleep(1500);
      const knit1 = async () => { hostCmd('SIM p'); await waitLine(/^Y @IDLE/, 30000); await sleep(900); };
      for (let k = 0; k < opt.passes; k++) {
        if (TAB5 && k === opt.passes - 1) {             // 動いている途中の画面 (キャリッジのアニメーション)
          const wi = waitLine(/^Y @IDLE/, 30000);
          hostCmd('SIM p'); await sleep(700); await m5shot('moving');
          await wi; await sleep(900);
        } else await knit1();
      }
      if (TAB5) await m5shot('knitting');
      const how = TAB5 ? '画面のボタン' : 'シリアル';
      await actWait(() => (TAB5 ? tapBtn(0) : hostCmd('M5 pause')), /^M \[DEV\] pause/);
      check(true, `本体で一時停止した（${how}）`);
      const ack0 = acksNow(), mark = timeline.length;
      await knit1();                                   // 一時停止中のパス
      const rowL = timeline.slice(mark).find((e) => e.sim && e.sim.startsWith('@ROW '));
      const bindN = timeline.slice(mark).filter((e) => e.m5 && /bind/.test(e.m5)).length;
      check(!!rowL && !/1/.test(parseRow(rowL.sim).bits) && bindN === 0, '一時停止中のパスは平編み（選針しない・bind なし）');
      check(acksNow() === ack0, '一時停止中は ACK を返さない（SRパタコンの送信も止まる）');
      if (TAB5) {
        // 「戻す」で 1 段戻し → 2 段めの段に触れる → 「進める」で 1 段戻しに → 「戻す」でまた 2 段戻し
        await actWait(() => tapBtn(7), /^M \[REW\] to hist \d+ \(1 rows back/);
        // x y w h 段番号の幅 マークの最大 段の最低 並び (1 = 最新の段が上。rev.69) 上の余白
        const pat = m5Lines.find((v) => v.startsWith('[T5] pat ')).split(' ').slice(2).map(Number);
        const W = (opt.hx ? 2 : 1) * 8, px = Math.min(pat[5], Math.floor((pat[2] - pat[4] - 8) / W)), bh = Math.max(pat[6], px * (opt.vx ? 2 : 1));
        const topDown = pat[7] === 1, rowY = (i) => (topDown ? pat[1] + pat[8] + i * bh + bh / 2 : pat[1] + pat[3] - 1 - (i * bh + bh / 2));
        check(topDown, 'Tab5 のパターンは最新の段（次に編む段）が上で、編み終えた段を下へ流す（rev.69）');
        const b7 = t5Btn(7), b8 = t5Btn(8);
        check(b8.y < b7.y, '編み直しのボタンは上が「進める」、その下が「戻す」（rev.69）');
        await actWait(() => touch(pat[0] + pat[2] / 2, rowY(2)), /^M \[REW\] to hist \d+ \(2 rows back/);
        check(true, '段に触れるとその段から編み直す（2 段戻し）');
        await actWait(() => tapBtn(8), /^M \[REW\] to hist \d+ \(1 rows back/);
        await actWait(() => tapBtn(7), /^M \[REW\] to hist \d+ \(2 rows back/);
        check(true, '「進める」「戻す」で編み直す段を変えられる');
        await actWait(() => tapBtn(0, 500), /^M \[T5\] button 0 \(disabled\)/);   // 音声を鳴らしている間は loop が遅いので長めに押す
        await sleep(300); await m5shot('rewind');
      } else {
        hostCmd('M5 rewind 1'); await waitLine(/^M \[REW\] to hist \d+ \(1 rows back/, 5000);
        hostCmd('M5 rewind cancel'); await waitLine(/^M \[REW\] canceled/, 5000);
        const RR = opt.rewindRows;
        await actWait(() => hostCmd('M5 rewind ' + RR), new RegExp(`^M \\[REW\\] to hist \\d+ \\(${RR} rows back`));
        check(true, `rewind 1 → rewind cancel → rewind ${RR} を受け付けた`);
        hostCmd('M5 resume'); await waitLine(/^M \[DEV\] resume refused/, 5000);
      }
      check(true, '編み直しの途中は再開できない');
      const iTo = m5Lines.map((l) => /^\[REW\] to hist/.test(l)).lastIndexOf(true), rl = m5Lines[iTo];
      const P = +/, (\d+) passes/.exec(rl)[1];           // 編み直すパスの数 (多色は 1 段 = 色数のパス)
      check(m5Lines.slice(iTo).some((l) => /^\[VOICE\] 36 /.test(l)) && !m5Lines.slice(iTo).some((l) => /^\[VOICE\] (28|29) /.test(l)),
        '戻す段を決めると音声 36「キャリッジをポイントカムの外に置いて、編み直してください」で案内する（端を言う 28／29 は出さない。rev.74）');
      /* 編み直しの最初のパスの向き (rev.74): 端は決めず、キャリッジを動かした向き。--rewind-move ならキャリシムの home でその端へ
         数えずに移してから動かす (右端からなら左行き)。指定しなければ止めた端から (一時停止中のパスの逆向き) */
      const flip = (d) => (d === 'L' ? 'R' : 'L'), nextDir = flip(parseRow(rowL.sim).dir);
      const firstDir = opt.rewindMove === 'R' ? 'L' : opt.rewindMove === 'L' ? 'R' : nextDir;
      if (opt.rewindMove) { await sim('home ' + opt.rewindMove, /^Y /); await sleep(1200); }
      if (TAB5) {                                      // 編み直しを待っている画面: 左右どちらへでも (rev.74)
        const lw = fs.readFileSync(LOGF, 'utf8').split('\n').filter((l) => /^[\d.]+ LCD\d .*編み直し：左右どちらからでも/.test(l)).length;
        check(lw > 0, 'Tab5 は編み直しの最初のパスを待つ間「編み直し：左右どちらからでも」と出す（rev.74）');
      }
      const moveN = () => m5Lines.filter((l) => /^\[REW\] moving to the/.test(l)).length;
      const mv0 = moveN();
      let t = 0;
      while (!m5Lines.some((l) => /\[REW\] caught up/.test(l)) && t < P + 2) { await knit1(); t++; }
      const moved = moveN() - mv0;
      check(fs.readFileSync(LOGF, 'utf8').split('\n').some((l) => /^[\d.]+ LCD\d .*編み直し中/.test(l)), '画面に「編み直し中」を出す');
      check(m5Lines.some((l) => /\[REW\] caught up/.test(l)), `元の段まで編み直す（${P} パス${moved ? '。端へ移す移動 ' + moved + ' 回を除く' : ''}）と「戻った」にする`);
      check(!m5Lines.slice(iTo).some((l) => /\[VOICE\] 07 /.test(l)), '編み直しの間、向きが違うという案内（音声 07）は出さない（rev.72）');
      check(moved === 0 && t === P && !m5Lines.slice(iTo).some((l) => /\[VOICE\] (28|29) /.test(l)),
        `キャリッジを動かした向き（${firstDir === 'L' ? '左行き' : '右行き'}）で、最初の移動から編み直す（端へ移すだけの移動はない。${opt.rewindMove ? '数えずに' + (opt.rewindMove === 'R' ? '右端' : '左端') + 'へ移してから。' : ''}rev.74）`);
      if (TAB5) await m5shot('caughtup');
      check(acksNow() === ack0, '編み直しのパスは ACK を返さない');
      // 元の段まで編み直すと、本体の「再開」を押さなくても送信を再開する (REWIND_AUTO_RESUME。rev.71 から既定)
      if (!m5Lines.some((l) => /\[DEV\] resume \(auto\)/.test(l))) await waitLine(/^M \[DEV\] resume \(auto\)/, 5000).catch(() => {});
      check(m5Lines.some((l) => /\[DEV\] resume \(auto\)/.test(l)) && !m5Lines.some((l) => /\[VOICE\] 27 /.test(l)),
        '元の段まで編み直すと、自動でパターン送信を再開する（音声 26 だけで 27 は言わない。rev.71）');
      await knit1(); await knit1();
      // 2 回目 (rev.72): 編み直しのあと続けて編んでも、一時停止すればまた「戻す」を押せる
      await actWait(() => (TAB5 ? tapBtn(0) : hostCmd('M5 pause')), /^M \[DEV\] pause/);
      await actWait(() => (TAB5 ? tapBtn(7) : hostCmd('M5 rewind 1')), /^M \[REW\] to hist \d+ \(1 rows back/);
      check(true, `編み直しのあと続けて編んでも、一時停止すればまた戻せる（2 回目の${TAB5 ? '「戻す」' : ' rewind'}。rev.72）`);
      await actWait(() => (TAB5 ? tapBtn(9) : hostCmd('M5 rewind cancel')), /^M \[REW\] canceled/);
      await click('ストップ'); await sleep(1500);
      const n = compareKnitting(-1), binds = compareKnitting.binds, rep = compareKnitting.repBinds;
      check(n === opt.passes + P + 2, `選針したパス ${n}/${opt.passes + P + 2}（編み直し ${P} を含む）`);
      check(rep.length === P && rep.join(' ') === binds.slice(opt.passes - P, opt.passes).join(' '),
        `編み直したのは一時停止の前の ${P} パス（送出段 ${rep.join(' ')}）`);
      const kpR = compareKnitting.kp, repDirs = kpR.filter((k) => k.rep).map((k) => k.row.dir).join('');
      const orgDirs = kpR.slice(0, opt.passes).map((k) => k.row.dir).slice(opt.passes - P).join('');
      const expDirs = Array.from({ length: P }, (_, i) => (i % 2 ? flip(firstDir) : firstDir)).join('');
      check(repDirs === expDirs, `編み直したパスはキャリッジが進む向きで編んだ（${repDirs}。元は ${orgDirs}。選針は上のパスごとの比較で一致。rev.72）`);
      if (repDirs !== orgDirs) check(m5Lines.some((l) => /^\[REW\] bind hist .*was knit the other way/.test(l)), '元と逆向きになるパスも止めずに編む（rev.72。rev.70・71 は選針しなかった）');
      const after = kpR.slice(kpR.findLastIndex((k) => k.rep) + 1).map((k) => k.row.dir).join('');
      check(after.length === 2 && after[0] === flip(repDirs[repDirs.length - 1]), `再開のあとも、キャリッジが進む向きで続きを編む（${after}。rev.72）`);
      check(acksNow() >= (opt.passes + 2) / (opt.vx ? 2 : 1) - 1, `ACK は編み直しを除いた ${acksNow()} 回${opt.vx ? '（縦2倍は 2 パスに 1 回）' : ''}`);
      await shot('rewind');
    } else if (opt.scenario === 'release') {
      // 空通しの結果の保持 (rev.69): ストップでは消さず (位置ずれの案内も出さない)、つないだまま空通しを押すとやり直し、接続の解除で消す
      const calStarts = () => m5Lines.filter((l) => /\[CAL\] start/.test(l)).length;
      const startDisabled = () => p.$eval('[data-testid="kc-start"]', (e) => e.disabled);
      const knit1 = async () => { hostCmd('SIM p'); await waitLine(/^Y @IDLE/, 30000); await sleep(900); };
      await calibrate(false);
      check(/空通し ✓/.test(await bodyText()), 'アプリが「空通し ✓」になった');
      await click('スタート'); await sleep(1500);
      await knit1(); await knit1();
      await click('ストップ'); await sleep(1500);
      // ストップのあと、キャリッジを途中まで動かして止め、同じ向きに動かし直す (キャリシムは端から走り直すので、M5 には位置が
      // 飛んだように見える)。そのあと反対の向きに 1 往復
      const v0 = m5Lines.length;
      hostCmd('SIM l'); await sleep(500); hostCmd('SIM s'); await waitLine(/^Y @IDLE/, 10000); await sleep(600);
      await sim('l', /^Y @IDLE/); await sleep(800);
      await sim('r', /^Y @IDLE/); await sleep(1800);
      const after = m5Lines.slice(v0);
      check(!after.some((l) => /\[VOICE\] 15 |\[KNIT\] position off/.test(l)),
        'ストップのあとキャリッジを途中で動かしても、位置ずれ（音声 15「空通しをやり直してください」）を出さない');
      check(/空通し ✓/.test(await bodyText()) && !(await startDisabled()), 'ストップしても「空通し ✓」のままで、スタートを押せる（空通しを求めない）');
      if (TAB5) await m5shot('stopped');
      const c0 = calStarts();
      await click('スタート'); await sleep(1500);
      await knit1(); await knit1();
      await click('ストップ'); await sleep(1500);
      check(calStarts() === c0 && !m5Lines.some((l) => /not calibrated/.test(l)) && !m5Lines.some((l) => /\[VOICE\] 16 /.test(l)),
        'スタートし直すと空通しなしで続きを編む（NAK 4・音声 16 なし）');
      const n = compareKnitting(-1);
      check(n === 4, `ストップの前後で選針したパス ${n}/4`);
      // つないだまま空通しを押すとやり直す (再セット)
      await calibrate(false);
      check(calStarts() === c0 + 1 && m5Lines.filter((l) => /\[CAL\] OK/.test(l)).length === 2 && /空通し ✓/.test(await bodyText()),
        'つないだまま空通しを押すと、ポイントカムとカーソルの位置をやり直す');
      // アプリの「切断」(BYE) で接続を解除すると消える
      await actWait(() => click('切断'), /^M \[CAL\] cleared: link released \(BYE\)/);
      check(true, 'アプリの「切断」（BYE）で M5 が空通しの結果を消す');
      await sleep(300);
      check(m5Lines.some((l) => /^\[PAT\] cleared \(BYE\)/.test(l)), 'アプリの「切断」（BYE）で M5 が覚えているパターンと表示を消す（rev.70）');
      hostCmd('M5 hist'); await waitLine(/^M \[HIST\] passes/, 5000);
      check(/\[HIST\] passes 0 /.test([...m5Lines].reverse().find((l) => /^\[HIST\] passes/.test(l))), '切断のあと編み直しの履歴は 0 パス');
      await sleep(800);
      await click('接続');
      await waitLine(/^S \d+ 81/, 10000); await sleep(1200);
      check(!/空通し ✓/.test(await bodyText()) && (await startDisabled()), 'つなぎ直すと空通しが要る（「空通し ✓」でなく、スタートを押せない）');
      await calibrate(false);
      check(/空通し ✓/.test(await bodyText()) && !(await startDisabled()), 'もう一度空通しするとスタートを押せる');
      // 本体の「消去」(Tab5 は長押しのボタン、Core2 はシリアルの patclear): 送信中は消さず、ストップしたあとは消す (rev.70)
      await click('スタート'); await sleep(1500);
      await knit1();
      /* 送信中の消去 (rev.72。rev.70・71 は消さなかった): 編んだ段 (履歴) だけを消し、先読みのキュー (SRパタコンが ACK を
         待っているパス) は残すので、そのまま続きを編める */
      const ackC = acksNow();
      await actWait(() => hostCmd('M5 patclear'), /^M \[PAT\] cleared knitted rows \(serial\): sending, queue kept/);
      hostCmd('M5 hist'); await waitLine(/^M \[HIST\] passes/, 5000);
      check(/\[HIST\] passes 0 /.test([...m5Lines].reverse().find((l) => /^\[HIST\] passes/.test(l))), '送信中の消去は編んだ段（履歴）を消す（rev.72）');
      await knit1();
      check(acksNow() > ackC && m5Lines.some((l) => /^\[KNIT\] done row \d+ -> ACK/.test(l)), '送信中に消去しても、先読みのパスでそのまま続きを編む（ACK も返る。rev.72）');
      if (TAB5) await m5shot('erased-sending');
      await click('ストップ'); await sleep(1500);
      if (TAB5) {
        const bc = t5Btn(10);
        await actWait(() => touch(bc.x + bc.w / 2, bc.y + bc.h / 2, 2600), /^M \[PAT\] cleared \(touch\)/, 8000);
        check(true, 'Tab5 の「消去」（長押し）で覚えているパターンと表示を消す（rev.70）');
        await sleep(500); await m5shot('erased');
      } else {
        await actWait(() => hostCmd('M5 patclear'), /^M \[PAT\] cleared \(serial\)/);
        check(true, 'シリアルの patclear で覚えているパターンと表示を消す（rev.70）');
      }
      hostCmd('M5 hist'); await waitLine(/^M \[HIST\] passes/, 5000);
      check(/\[HIST\] passes 0 /.test([...m5Lines].reverse().find((l) => /^\[HIST\] passes/.test(l))) && /空通し ✓/.test(await bodyText()),
        '消去のあと編み直しの履歴は 0 パスで、空通しの結果は残る');
      if (TAB5) {
        // 画面の「切断」(長押し。Core2 の A+C と同じ) でも消える
        const b = t5Btn(6);
        await actWait(() => touch(b.x + b.w / 2, b.y + b.h / 2, 2600), /^M \[CAL\] cleared: link released \(kick\)/, 8000);
        check(true, 'Tab5 の「切断」（長押し）で M5 が空通しの結果を消す');
        check(m5Lines.some((l) => /^\[PAT\] cleared \(kick\)/.test(l)), 'Tab5 の「切断」でも覚えているパターンを消す（rev.70）');
        await sleep(1500);
        const l7 = fs.readFileSync(LOGF, 'utf8').split('\n').filter((l) => /^[\d.]+ LCD7 /.test(l)).pop() || '';
        check(!/空通し位置/.test(l7) && !/編直し位置/.test(l7) && /消去/.test(l7) && !m5Lines.some((l) => /^\[T5\] btn (2|11) /.test(l)),
          'Tab5 の下のボタンに「空通し位置」「編直し位置」はない（rev.74）');
        check(!m5Lines.some((l) => l.startsWith('[T5] btn 5 ')) && !fs.readFileSync(LOGF, 'utf8').split('\n').some((l) => /^[\d.]+ LCD7 .*WiFi設定/.test(l)),
          'Tab5 の下のボタンに「WiFi設定」はない（rev.72。WiFi 設定は起動時に画面を押したまま）');
        await m5shot('released');
      }
      await shot('release');
    } else if (opt.scenario === 'reposition') {
      /* キャリッジを数えずに動かしたあと (リリースして平編みせずに移した。rev.73): 左行きのパスのあと、キャリシムの home R で
         パルスを出さずに右端へ移し、もう一度左行き。M5 には同じ向きが続いて見えるが、止まる前に区間の外まで出ていたので
         新しいパスとして扱い、ポイントカムで位置を合わせ直す。位置ずれ (警告 4・音声 15「空通しをやり直してください」) は出さず、
         そのパスも選針する。空通しの結果 (ポイントカム・カーソルの位置) は消えない */
      await calibrate(false);
      await click('スタート'); await sleep(1500);
      const knit1 = async () => { hostCmd('SIM p'); await waitLine(/^Y @IDLE/, 30000); await sleep(900); };
      const off0 = () => m5Lines.filter((l) => /\[KNIT\] position off/.test(l)).length;
      await knit1();                                   // 1: 右端から左へ
      const s0 = off0();
      await sim('home R', /^Y /); await sleep(1200);   // 数えずに右端へ (リリースして移したのと同じ)
      await knit1();                                   // 2: また左へ (M5 から見ると同じ向き)
      check(m5Lines.some((l) => /^\[KNIT\] new pass in the same direction/.test(l)), '止まる前に区間の外まで出ていたので、同じ向きでも新しいパスとして扱う（rev.73）');
      await knit1(); await knit1();                    // 3: 右へ・4: 左へ
      check(off0() === s0 && !m5Lines.some((l) => /\[VOICE\] 15 /.test(l)), '数えずに動かしても、位置ずれ（音声 15「空通しをやり直してください」）を出さない（rev.73）');
      check(/空通し ✓/.test(await bodyText()) && m5Lines.filter((l) => /^\[CAL\] OK/.test(l)).length === 1, '空通しの結果（ポイントカム・カーソルの位置）は消えず、空通しをやり直さない');
      /* ポイントカムの間でリリース (rev.73): 5 パス目 (右へ) を区間の途中で止め、一時停止 → 数えずに左端へ移す → 1 段戻す。
         rev.72 までは選針したまま (区間を抜けたことが分からない) で、戻す (rewind) を受け付けなかった。
         段を変えたら、次は同じ向き (右へ) でも新しいトラバースとしてポイントカムで位置を合わせ直す */
      const bw = waitLine(/^M \[KNIT\] bind row/, 15000);
      hostCmd('SIM p'); await bw; await sleep(150); hostCmd('SIM s'); await waitLine(/^Y @IDLE/, 10000); await sleep(600);
      await actWait(() => hostCmd('M5 pause'), /^M \[DEV\] pause/);
      await sim('home L', /^Y /); await sleep(1200);   // 数えずに左端へ (リリースして移したのと同じ)
      await actWait(() => hostCmd('M5 rewind 1'), /^M \[REW\] to hist \d+ \(1 rows back/);
      check(m5Lines.some((l) => /^\[REW\] the pass in the window was abandoned/.test(l)), 'ポイントカムの間で止めて一時停止したあとも戻せる（選針していたパスはやめる。rev.73）');
      const s1 = off0();
      await knit1();                                   // 編み直し: 右へ (M5 から見ると止める前と同じ向き)
      check(m5Lines.some((l) => /^\[REW\] bind hist/.test(l)) && off0() === s1 && !m5Lines.some((l) => /\[VOICE\] 15 /.test(l)),
        '段を変えたあとは、同じ向きでもポイントカムの外から新しく始め、位置ずれにせずに編み直す（rev.73）');
      if (!m5Lines.some((l) => /\[DEV\] resume \(auto\)/.test(l))) await waitLine(/^M \[DEV\] resume \(auto\)/, 5000).catch(() => {});
      await knit1();                                   // 再開: 途中でやめたパス (5 パス目の段) をもう一度
      await click('ストップ'); await sleep(1500);
      // キャリシムは途中で止めたパスを記録しない (@ABORT) ので、比べるのは 6 パス (4 パス・編み直し 1・やめたパスの段をもう一度)
      const n = compareKnitting(-1), kpN = compareKnitting.kp, rowOf = (k) => k.frame[1] | (k.frame[2] << 8);
      const ab = +/^\[KNIT\] bind row (\d+)/.exec([...m5Lines].filter((l) => /^\[KNIT\] bind row/.test(l)).slice(-2)[0])[1];
      check(n === 6 && kpN.filter((k) => k.rep).length === 1 && rowOf(kpN[5]) === ab,
        `数えずに動かしたあとも選針し、やめたパスの段（送出段 ${ab}）は再開のあとにもう一度編む（${n}/6 パス）`);
      await shot('reposition');
    } else if (opt.scenario === 'calfail') {
      // カーソル 2 つ: 空通しは「カーソルが2つ以上」で不一致になり、スタートできない
      await calibrate(false);
      check(m5Lines.some((l) => /\[CAL\] NG/.test(l)), 'M5 が空通しを不一致にする');
      check(/カーソルが2つ以上/.test(await bodyText()), 'アプリに「カーソルが2つ以上」と出る');
      check(!/空通し ✓/.test(await bodyText()), 'アプリは空通し済みにならない');
      await shot('calfail');
    } else {
      const left = opt.side === 'L';
      // 開始側は選ばない (rev.74): アプリに開始側のボタンはなく、キャリシムを左端に置いて動かすだけ
      check(!(await p.$$(`xpath/.//button[normalize-space(.)="左端" or normalize-space(.)="右端"]`)).length, 'アプリに空通しの開始側（左端・右端）のボタンはない（rev.74）');
      if (left) { await sim('l', /^Y @IDLE side=L/); await sleep(300); }
      if (opt.dirlag) { await sim('dirlag ' + opt.dirlag); await sleep(300); }
      const vc0 = m5Lines.length;
      await calibrate(left);
      const calOk = /空通し ✓/.test(await bodyText());
      check(calOk, 'アプリが「空通し ✓」になった');
      // 置き場所の案内 (rev.74): 音声 35 (左右を言わない)、アプリも「左右どちらかへ」。開始側は動かした向きで決まる
      const vNew = m5Lines.slice(vc0);
      check(vNew.some((l) => /^\[VOICE\] 35 /.test(l)) && !vNew.some((l) => /^\[VOICE\] 0[127] /.test(l)),
        '空通しを始めると音声 35「キャリッジをポイントカムの外に置いて、空通ししてください」で案内する（開始側の 01／02・向きが違う 07 は出さない。rev.74）');
      check(/左右どちらか/.test(guideSeen), `空通しを押した直後のアプリの案内は左右どちらからでもよいと出す（${guideSeen}。rev.74）`);
      const outs = vNew.filter((l) => /^\[CAL\] out: from the/.test(l));
      check(outs.length > 0 && outs[outs.length - 1].includes(left ? 'from the left end' : 'from the right end'),
        `M5 が動かした向きで${left ? '左端' : '右端'}から始めたと決める（${outs.map((l) => l.replace('[CAL] out: ', '')).join(' → ')}。rev.74）`);
      if (opt.dirlag) {
        check(outs.length === 2 && outs[0].includes(left ? 'from the right end' : 'from the left end'),
          `ICD が ${opt.dirlag} 目遅れて切り替わると、最初の数目を往路に数えず、新しい向きで往路をやり直す（rev.74）`);
        await sim('dirlag 0'); await sleep(300);     // 編み込みは dirlag なしで比べる
      }
      await shot('calibrated');
      if (calOk) {
        await click('スタート'); await sleep(1500);
        let stopped = -1;
        for (let k = 0; k < opt.passes; k++) {
          if (opt.stall === k) { hold = true; log('STALL start'); }
          if (opt.stall != null && k === opt.stall + opt.stallPasses) { release(); await sleep(900); }
          hostCmd('SIM p');
          if (opt.stopAt === k) {                    // パスの途中でストップし、終わってからスタートし直す
            await sleep(250); await click('ストップ'); stopped = k;
            await waitLine(/^Y @IDLE/, 30000); await sleep(1200);
            await click('スタート'); await sleep(1500);
            continue;
          }
          await waitLine(/^Y @IDLE/, 30000);
          await sleep(900);
        }
        if (hold) release();
        if (opt.onsIdle) {
          const idleN = m5Lines.filter((l) => /\[ONS\] no INP/.test(l)).length, endN = m5Lines.filter((l) => /\[ONS\] INP: idle L ends/.test(l)).length;
          check(idleN >= opt.passes && endN >= opt.passes, `パスの合間ごとに ONS を L にし（${idleN} 回）、次のパスの INP で戻した（${endN} 回）`);
          check(await insLevel() === 0, '編み込みの合間に止まっている間も INS は L');
          hostCmd('M5 onsidle 0'); await waitLine(/^M \[ONS\] idle L off/, 5000);
          check(await insLevel() === 1, 'onsidle 0 で ONS が平編みの H に戻る');
        }
        await shot('knitting');
        if (TAB5) await m5shot('knitting');
        await click('ストップ'); await sleep(1500);
        const n = compareKnitting(stopped);
        check(n === opt.passes, `編み込みのパス ${n}/${opt.passes} を記録`);
        const acks = fs.readFileSync(LOGF, 'utf8').split('\n').filter((l) => / M5→APP \d+ 82/.test(l)).length;
        const wantAck = (opt.vx ? opt.passes / 2 : opt.passes) - 1;
        check(acks >= wantAck, `ACK を ${acks} 回受けた（${opt.vx ? '縦2倍は 2 パスに 1 回' : '毎パス'}）`);
        check(m5Lines.some((l) => / st1=/.test(l)), 'M5 が空通しのあと基準目（st1）をシリアルに出す');
        check(fs.readFileSync(LOGF, 'utf8').includes('M5→APP 0 83'), 'ストップに STOPPED を返す');
        check(/空通し ✓/.test(await bodyText()) && m5Lines.filter((l) => /\[CAL\] start/.test(l)).length === 1 && !m5Lines.some((l) => /not calibrated/.test(l)),
          'ストップしても空通しの結果は残る（「空通し ✓」のまま・空通しを求めない。rev.69）');
        check(m5Lines.some((l) => /READY v3 prefetch \d+/.test(l)) && m5Lines.some((l) => /\[KNIT\] queue row \d+ \([2-9]\//.test(l)),
          'アプリが先読みで ACK を待たずに次のパスを送り、M5 が積む（READY [2]）');
        if (opt.stall != null) {
          check(holdBinds >= opt.stallPasses, `通信を止めている間も先読みしたパスで ${holdBinds} パス選針した`);
          check(!m5Lines.some((l) => /\[KNIT\] no data/.test(l)), '通信を止めてもデータ待ち（平編み）にならない');
        }
      }
    }
    check(errs.length === 0, 'アプリの JS エラーなし ' + errs.join(' | '));
  } catch (e) {
    check(false, '例外: ' + e.message);
    await shot('error').catch(() => {});
  }
  console.log(`  ${okN}/${results.length} passed`);
  await browser.close(); hostCmd('QUIT'); wss.close();
  setTimeout(() => process.exit(okN === results.length ? 0 : 1), 300);
})();
