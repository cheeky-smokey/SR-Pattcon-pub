import React, { useState, useRef, useEffect, useMemo, useCallback } from "react";
import {
  Pen, PaintBucket, Slash, Square, BoxSelect, Undo2, Redo2,
  MoreHorizontal, Copy, Scissors, ClipboardPaste, Trash2, FlipHorizontal2,
  FlipVertical2, RotateCw, LayoutGrid, Check, X, Plus, Download, Upload,
  ZoomIn, ZoomOut, ChevronUp, ChevronDown, ChevronLeft, ChevronRight,
  Minimize2, Maximize2, FlipHorizontal, AlertTriangle, Eye, Library, BookPlus, Wifi, FolderOpen, Save, FileText, StickyNote, Tag, Search
} from "lucide-react";

/* ============================== 表示言語 (i18n) ============================== */
/* 画面に出す文字列はすべて I18N の辞書にまとめ、tr(キー, 値) で引く。辞書の文の {名前} は値で置き換える。
   ・言語を足すときは I18N に同じキーの組を足し、LANGS と LANG_NAME に加える。訳の無いキーは日本語で出す。
   ・英語は数で語形が変わる文があるので、値に関数 (p) => 文 も使える(plural で単数・複数を選ぶ)。
   ・言語は「?lang=en」→ 前に選んだ言語(localStorage の LANG_KEY)→ ブラウザの言語(ja 以外は英語)の順で決める。
     ヘッダーの言語の選択で切り替えると、選んだ言語を次からも使う。
   ・状態に置いてあとで描く文(接続状態・検索の結果・転送エラー)は、文ではなく tmsg(キー, 値) の形で持ち、
     描くときに trMsg で文にする。言語を切り替えるとその場で訳し直される。値に tmsg を入れてもよい。
   ・ファイルに書く値(JSON の format・app、SRDS の名前、ダウンロードのファイル名など)は言語で変えない。 */
const LANGS = ["ja", "en"];
const LANG_NAME = { ja: "日本語", en: "English" };
const LANG_KEY = "srpatacon.lang";
const plural = (n, one, many) => (Number(n) === 1 ? one : many);
const I18N = {
  ja: {
    "app.name": "SRパタコン",
    "app.title": "SRパタコン {rev}",
    "app.revTip": "SRパタコン {rev}（{date}）",
    "app.verTip": "SRパタコン {rev}（{date}）／ファイル形式 v1〜v{max} に対応",
    "app.langTip": "表示言語 / Language",
    "sep.list": "・",
    "sep.slash": "／",
    "sep.and": "と",
    "ui.close": "閉じる",
    "ui.cancel": "キャンセル",
    "ui.save": "保存",
    "ui.apply": "適用",
    "ui.copy": "コピー",
    "ui.cut": "カット",
    "ui.paste": "ペースト",
    "ui.delete": "削除",
    "ui.undo": "元に戻す",
    "ui.redo": "やり直し",
    "ui.expand": "展開",
    "ui.collapse": "折りたたむ",
    "ui.flipH": "左右反転",
    "ui.flipV": "上下反転",
    "ui.rot90": "回転90°",
    "ui.left": "左へ",
    "ui.up": "上へ",
    "ui.down": "下へ",
    "ui.right": "右へ",
    "ui.okQ": "よろしいですか?",
    "ui.resizeTip": "ドラッグでサイズ変更",
    "w.bg": "地色",
    "w.colorN": "色{i}",
    "w.leftEnd": "左端",
    "w.bottomRow": "最下段",
    "w.sts": "目数",
    "w.rows": "段数",
    "w.above": "上",
    "w.below": "下",
    "w.aboveTop": "最上段の上",
    "w.belowBottom": "最下段の下",
    "w.row1": "段{n}",
    "w.rowsRange": "段{lo}〜段{hi}（{n}段）",
    "w.st1": "目{n}",
    "w.stsRange": "目{lo}〜目{hi}（{n}目）",
    "w.colorCells": "色{k}（{n}マス）",
    "fmt.size": "{s}目 × {r}段",
    "fmt.sizeTight": "{s}目×{r}段",
    "colors.label1": "2色(レース)／1パス",
    "colors.labelN": "{total}色／{passes}パス",
    "mismatch.head": "⚠ 色数（色パス数）が一致していません。\nコピー元 {label}: {src}\n貼り先のパターン: {dst}\n色数が違うと、パスの数と色の割り当てが変わり、貼った部分が意図どおりに編めません。\n",
    "mismatch.confirm": "上の「色数」を {src} に合わせてから「確定」してください（配置はそのまま残しています）。",
    "mismatch.paste": "先に上の「色数」を {src} に合わせてから、もう一度ペーストしてください。",
    "mismatch.copy": "先に上の「色数」を {src} に合わせてから、もう一度コピーしてください。",
    "lbl.copiedPattern": "コピーしたパターン",
    "err.badVersion": "ファイルの版の値が正しくありません（version: {v}）",
    "err.savedBy": "・{app} で保存",
    "err.newerVersion": "新しい版のアプリで保存されたファイルです（ファイル v{v}{by}／このアプリ {rev} は v{max} まで）。\nアプリを更新してから読み込んでください",
    "err.notJSON": "JSON として読めません（ファイルが途中で切れているか、別の形式です）",
    "err.notPattern": "パターンのファイルではありません",
    "err.otherFormat": "別の種類のファイルです（format: {f}）",
    "err.noGrid": "図案(grid)または配色(palette)がありません",
    "err.singlePattern": "1パターンぶんの JSON です。メニューの「JSON読み込み(現在のパターン)」で開いてください",
    "err.notLibrary": "パターン集ファイルではありません（「パターン集を保存」で作ったファイルを選んでください）",
    "kc.fold.0": "オリジナル",
    "kc.fold.1": "ミラー",
    "kc.fold.2": "シェブロン",
    "kc.nak.1": "ROW_DATA 破損・範囲外(目数・段添字・長さ)",
    "kc.nak.2": "MODE_ENTER 不正(パス数が2または9以上／段数がパス数の倍数でない／段数が上限超え)",
    "kc.nak.3": "パス番号・色番号が段位置と不一致(パスの解釈が食い違っています)",
    "kc.nak.4": "空通しが済んでいません(先に「空通し」でポイントカムとカーソルの位置を確かめてください)",
    "kc.nak.5": "キャリッジを確認できません(キャリッジの電源とケーブルを確かめてください)",
    "kc.nak.6": "先読みの段数を超えて段データを送りました(アプリと M5キャリコンの版を確かめてください)",
    "kc.nak.unknown": "不明なエラーコード {code}",
    "kc.phase.0": "未較正",
    "kc.phase.1": "空通し待ち",
    "kc.phase.2": "空通し 往路",
    "kc.phase.3": "空通し 復路",
    "kc.phase.4": "空通し完了",
    "kc.phase.5": "編み込み中",
    "kc.phaseN": "段階{ph}",
    "kc.side.0": "右端",
    "kc.side.1": "左端",
    "kc.side.2": "移動中",
    "kc.unknown": "不明",
    "kc.lr.L": "左",
    "kc.lr.R": "右",
    "kc.dir.1": "左へ",
    "kc.dir.2": "右へ",
    "kc.calErr.1": "カーソルが見つかりません",
    "kc.calErr.2": "カーソルが2つ以上あります",
    "kc.calErr.4": "ポイントカム1・2がありません",
    "kc.calErr.8": "往復でポイントカムの数が違います",
    "kc.calErr.16": "ポイントカムが多すぎます",
    "kc.calErr.32": "往復で位置が一致しません",
    "kc.calErr.64": "キャリッジの向きが違います",
    "kc.calErr.128": "信号が多すぎます",
    "kc.warn.1": "データが届く前に区間へ入りました(その段は平編み)",
    "kc.warn.2": "段の途中で折り返しました(同じ段をもう一度編みます)",
    "kc.warn.4": "針の位置がずれています(空通しをやり直してください)",
    "kc.cur.unit": "目",
    "kc.cur.none": "なし",
    "kc.guide.none": "「空通し」を押してください",
    "kc.guide.p0": "「空通し」を押してください（機器の A ボタンでも始められます）",
    "kc.guide.p1": "キャリッジを{end}に置いて、{lr}空通ししてください",
    "kc.guide.p1any": "キャリッジをポイントカムの外に置いて、左右どちらかへ空通ししてください",
    "kc.guide.p2": "{side}端まで動かしてください",
    "kc.guide.p3": "{lr}戻してください",
    "kc.guide.p4": "空通しが済みました。スタートでパターン送信を始められます",
    "kc.guide.p5": "キャリッジを{lr}動かしてください",
    "kc.guide.noDev": "編み機コントローラーに接続してください（空通しのあとでスタートできます）",
    "kc.guide.v2": "表示専用の機器です（空通しなしで送ります）",
    "bed.idle": "空通しは左右どちらからでも",
    "bed.moving": "{d}へ移動中",
    "bed.calOutStop": "空通し 往路：{a}端まで来たら{b}へ戻す",
    "bed.calRetStop": "空通し 復路：判定中…",
    "bed.cal1": "空通し：{at}に置いて{d}へ",
    "bed.cal1any": "空通し：左右どちらからでも",
    "bed.calOut": "空通し 往路：{d}端まで",
    "bed.calRet": "空通し 復路：{d}へ戻す",
    "bed.move": "{lr}動かす",
    "bed.rl": "右から左へ",
    "bed.lr": "左から右へ",
    "bed.start": "空通ししてください",
    "bed.aria": "キャリッジ {label}",
    "bed.left": "◀ 左",
    "bed.right": "右 ▶",
    "bed.cursor": "カーソル(目1)",
    "bed.hint": "空通しをするとポイントカムとカーソルの位置を表示します",
    "bed.v2": "この機器はキャリッジの位置を送りません（表示専用）",
    "bed.carriage": "キャリッジ",
    "kc.ws.idle": "未接続",
    "kc.ws.connecting": "接続中…",
    "kc.ws.connected": "接続済み",
    "kc.ws.reconnecting": "再接続中…",
    "kc.ws.closed": "切断",
    "kc.ws.error": "エラー（模擬サーバで検証可）",
    "kc.why.connect": "編み機コントローラーに接続してください",
    "kc.why.cal": "先に空通しをしてください（ポイントカムとカーソルの位置を機器と合わせる）",
    "kc.why.ready": "機器の応答(READY)を待っています",
    "kc.err.rowFetch": "段の取得に失敗しました(添字{i} / 全{n}段)。パターンが変更された可能性があります",
    "kc.err.calFirst": "先に空通しをしてください（キャリッジの「空通し」）",
    "kc.err.noReady": "READY応答なし。機器に接続されていないか、機器が応答していません",
    "kc.err.calLost": "先に空通しをしてください（機器がキャリッジの位置を把握していません）",
    "kc.err.rowIdx": "段添字{n}",
    "kc.err.nak": "機器がNAKを返しました(code {code} / {where}): {text}",
    "kc.err.noInvert": "多色パターンでは反転は使えません",
    "kc.err.lost": "転送中に接続が切れました",
    "kc.log.ackIgnored": "ACK {idx} 無視",
    "kc.log.calib": "CALIB",
    "kc.log.disc": "切断要求",
    "kc.devName": "編み機 {ip}",
    "kc.scan.badSubnet": "サブネットは 192.168.1 のように3つの数字で指定してください",
    "kc.scan.badPort": "ポート番号を確認してください（既定 21075）",
    "kc.scan.aborted": "検索を中止しました",
    "kc.scan.found": "{base}.1〜254 で {n} 台見つかりました",
    "kc.scan.none": "{base}.1〜254 / ポート{port} では見つかりませんでした（ポート{port}が開いていた相手 {open} 件）。",
    "kc.scan.https": "このページは https で開かれているため、ブラウザが ws:// の接続を禁止しています。オフライン版のファイルを直接開くか、http:// で開いてください。",
    "kc.scan.nobody": "走査したサブネットには応答する相手がいません。PCと機器が同じLANにあるか（ゲストSSIDやAP隔離に注意）、機器の電源とWiFi接続、サブネットの選択を確認してください。機器が設定ポータル（AP「KnitCtrl-XXXX」）に入っているときは 192.168.4 を直接入力して探します。",
    "kc.scan.portBusy": "ポート{port}では応答がありました。ポート番号が別のサービスと重なっていないか確認してください。",
    "kc.scan.manual": "機器のIPが分かっているときは下の「手動」に ws://IP:{port} を入れて接続できます。",
    "kc.scan.auto": "前回つないだ {key} へ自動接続しています。つながらないときは「検索」か下の「手動」で接続してください。",
    "kc.ipNa": "PC-IP取得不可(手動入力)",
    "kc.out.row": "ROW {i}（段{row} パス{pass}{g}）",
    "kc.out.ground": "=地色",
    "kc.rowPass": "段{row} パス{p}/{n}",
    "kc.row": "段{row}",
    "kc.st.ack": "{rp} ACK待ち",
    "kc.st.ahead": "・先読み {n}/{max}",
    "kc.st.sending": "送出中 {rp}",
    "kc.st.ready": "READY待ち",
    "kc.st.idle": "{s}・開始段={rp}",
    "kc.st.stopped": "停止中",
    "kc.st.wait": "待機",
    "kc.title": "編み機コントロール",
    "kc.view": "表示 {w}×{r}",
    "kc.sendSize": " ／送出 {w}×{r}",
    "kc.over": "⚠ 効果目数 {w} ＞ {max}目（変換を調整）",
    "kc.waitSec": "応答待ち {s}秒",
    "kc.loops": "{status}・周回 {n}",
    "kc.connectedTo": "● 接続中：",
    "kc.disconnect": "切断",
    "kc.debugTip": "通信ログ/送信データ(デバッグ)の表示切替",
    "kc.debug": "デバッグ",
    "kc.controller": "編み機コントローラー",
    "kc.subnet": "サブネット",
    "kc.subnetTip": "検索する /24 を選ぶ。PCと同じLANのサブネットを選んでください（候補に無いときは「直接入力」）",
    "kc.subnetManual": "直接入力",
    "kc.autoTip": "手動URLの機器に問い合わせ、接続元IPからサブネットを自動設定",
    "kc.detecting": "取得中…",
    "kc.auto": "自動",
    "kc.port": "ポート",
    "kc.httpsTip": "https のページからは ws:// の接続がブラウザに禁止されます。オフライン版を直接開くか http:// で開いてください",
    "kc.https": "⚠ https 表示中（ws:// 接続不可）",
    "kc.stop": "停止 ",
    "kc.recheck": "再確認{n}件",
    "kc.search": "検索",
    "kc.step.search": "検索",
    "kc.step.pick": "M5キャリコンを選ぶ",
    "kc.step.calib": "空通し",
    "kc.step.start": "スタート",
    "kc.step.knit": "編む",
    "kc.step.skip": "（不要）",
    "kc.next.label": "次は：",
    "kc.next.search": "「検索」を押して M5キャリコンを探してください",
    "kc.next.pick": "見つかった M5キャリコンのボタンを押して接続してください",
    "kc.next.calib": "「空通し」を押し、キャリッジをポイントカムの外から端まで往復させてください",
    "kc.next.start": "「▶ スタート」を押すと編み始めます",
    "kc.next.knit": "キャリッジを M5キャリコンの矢印の向きへ動かして編んでください",
    "kc.next.scanning": "検索中です。しばらくお待ちください",
    "kc.next.connecting": "接続しています…",
    "kc.next.calBusy": "キャリッジを端まで動かして、戻してください",
    "kc.next.ready": "M5キャリコンの応答を待っています",
    "kc.mock": "模擬サーバ",
    "kc.ackWait": "ACK待ち",
    "kc.mockNoCar": "キャリッジなし",
    "kc.car.ask": "キャリッジを確認できません。\nキャリッジの電源とケーブルを確かめてください。\n\n接続確認を無視して空通しを始めますか？",
    "kc.car.ignore": "無視して空通し",
    "kc.log.calibIgnore": "（接続確認を無視）",
    "kc.log.calibCancel": "CALIB 接続確認をやめる",
    "kc.sec": "秒",
    "kc.state": "状態：",
    "kc.searching": "探索中… ",
    "kc.notFound": "未検出　",
    "kc.manual": "手動：",
    "kc.connect": "接続",
    "kc.scanning": "検索中…",
    "kc.recheckWait": "応答待ちを再確認 {n}件",
    "kc.invert": "反転",
    "kc.hflip": "左右反転",
    "kc.fold": "折返し:{f}",
    "kc.vx": "縦2倍",
    "kc.hx": "横2倍",
    "kc.dirLabel": "送り方向：",
    "kc.dirUp": "上向き(段+)",
    "kc.dirDown": "下向き(段−)",
    "kc.from": "開始 {rp}",
    "kc.calTip.v2": "この機器は空通しに対応していません（表示専用）",
    "kc.calTip.connect": "編み機コントローラーに接続すると使えます",
    "kc.calTip.running": "送信中は空通しできません（ストップすると押せます）",
    "kc.calTip": "キャリッジを往復させてポイントカムとカーソルの位置を確かめる（左右どちらの端からでもよい）。機器が表示と音声で案内します",
    "kc.calBusy": "空通し中…",
    "kc.calDone": "空通し ✓",
    "kc.calBtn": "空通し",
    "kc.stopBtn": "■ ストップ",
    "kc.startBtn": "▶ スタート",
    "kc.stepFwd": "開始段を送る（順方向・{d}）。{u}",
    "kc.stepBack": "開始段を戻す（逆方向・{d}）。{u}",
    "kc.rowPlus": "段+",
    "kc.rowMinus": "段−",
    "kc.stepPass": "パス段1つぶん動く",
    "kc.stepRow": "1段ぶん動く",
    "kc.resetTip": "開始段を1段目にリセット",
    "kc.reset": "⟲ 1段目",
    "kc.next": "次に編む段",
    "kc.nextStart": "次に編む段（開始段）",
    "kc.bigRow": "段 {n}",
    "kc.passOf": "パス {p}/{n}・",
    "kc.totalRows": "全 {n} 段",
    "kc.dispOnly": "表示専用",
    "kc.carriage": "キャリッジ：",
    "kc.carMoving": "{lr}移動中・針 {n}",
    "kc.resultTip": "カーソル(パターンの目1)を0とした針位置。右が+",
    "kc.zone": "選針区間 ",
    "kc.win": "{lo}〜{hi}（{n}目）",
    "kc.lead": "／先行 {n}目",
    "kc.pc3": "／ポイントカム3は無視",
    "kc.trav": "／編んだパス {n}",
    "kc.mismatch": "不一致：{e}。もう一度空通ししてください",
    "kc.cursTip": "空通しで検知したカーソル(IN1)。往路・復路それぞれ、最初に検知したカーソルを 0 とし、2 つめ以降はそこから進行方向へ何目あとか(INP の数)を示す。カーソルの位置に使うのは右へ動かしたパス(右端から始めたなら復路)だけで、そこで 1 つなら正常。左へ動かしたパスのパルスは位置の意味が分からないので使わず、参考に出す",
    "kc.curs": "カーソル検知 往路{oa} {a}{an} ／ 復路{ba} {b}{bn}",
    "kc.cur.ref": "（参考）",
    "kc.legSent": "転送済み(直近1段)",
    "kc.legSending": "送信中",
    "kc.legStart": "開始段(保持・枠)",
    "kc.logTitle": "通信ログ（TX/RX・hex）",
    "kc.logEmpty": "— スタートで通信が始まります —",
    "kc.outTitle": "送信データ一覧（現設定で送る全フレーム）",
    "kc.more": "… 以降 {n} 段（全 {t} 段）",
    "kc.protoNote": "ROW_DATA=[02 段番号LE kf ctrl dir 目数LE 目ビット列 パス番号 色番号]（末尾2byteはv2）。目ビットは左端(目1)=bit0・LSB→MSB。CALIB=[04 開始側(読まない) フラグ]・BYE=[05]・STATUS=[84 …40byte]（v3）・切断要求=[85]。",
    "app.busy": "編み機へ転送中です。ストップしてからパターンを変更してください",
    "app.colorRaised": "図案に色{m}が入ったため、色数を{c}色（{p}パス）にしました",
    "say.alreadyBg": "このマスはすでに地色です",
    "say.lpCleared": "長押し：このマスを地色(色0)に戻しました",
    "say.fingerDbl": "指で描くときはダブルタップでマークします",
    "say.copied": "コピーしました",
    "say.cut": "カットしました",
    "say.clipped": "はみ出した部分は切り捨てました",
    "ask.tile": "選択範囲をパターン全体に敷き詰めます。よろしいですか?",
    "say.tiled": "タイル複製しました",
    "paste.sts": "目数 {a}→{b}",
    "paste.rows": "段数 {a}→{b}",
    "paste.expanded": "{size} に広げて貼り付けました{cut}",
    "paste.cutNote": "（左端・最下段の外は切り捨て）",
    "ghost.over": "⚠ 貼り付ける位置がパターンの{over}を超えています。\nパターンを広げてから貼り付けます。\n",
    "ghost.addSts": "目数: {a} → {b}（右端に{n}目追加）\n",
    "ghost.addRows": "段数: {a} → {b}（最上段の上に{n}段追加）\n",
    "ghost.keepNo": "既存の段番号・目番号は変わりません。",
    "ghost.cut": "\n{parts}より外の部分は切り捨てます。",
    "ghost.undo1": "\n（「元に戻す」1回で戻せます）",
    "ghost.expand": "広げて貼り付け",
    "ghost.noExpand": "広げずに切り捨て",
    "ask.shrink": "縮小により、はみ出すパターンは削除されます。よろしいですか?",
    "say.newPattern": "新規パターン({s}目 × {r}段)にしました",
    "new.ask": "今のパターンを消して新規({s}目 × {r}段)にします。\n消す前にパターン集へ追加しますか?\n(消したあとでも「元に戻す」で戻せます)",
    "new.addOk": "追加して新規({name})",
    "new.noAdd": "追加せずに新規",
    "lib.fullNew": "パターン集は {max} 件までです。\nすでに {n} 件あるので追加できません。\n不要なパターンを削除してから新規にしてください。",
    "ask.clearAll": "パターンを全消去します。よろしいですか?",
    "say.maxRows": "段数は最大{max}段です",
    "say.rowsAdded": "{n}段追加しました（段数 {a} → {b}）",
    "say.lastRow": "最後の1段は削除できません",
    "say.rowsDeleted": "{n}段削除しました（段数 {a} → {b}）。元に戻すで戻せます",
    "say.maxSts": "目数は最大{max}目です",
    "say.stsAdded": "{n}目追加しました（目数 {a} → {b}）",
    "say.lastSt": "最後の1目は削除できません",
    "say.stsDeleted": "{n}目削除しました（目数 {a} → {b}）。元に戻すで戻せます",
    "warn.lastRow": "最後の1段は削除できません。\n段数を増やしてから削除してください。",
    "warn.lastSt": "最後の1目は削除できません。\n目数を増やしてから削除してください。",
    "ask.delRows": "{where} を削除します。\nその段に描いた図案は失われます。\n段数: {a} → {b}\n（実行後に「元に戻す」で戻せます）\nよろしいですか?",
    "ask.delSts": "{where} を削除します。\nその目に描いた図案は失われます。\n目数: {a} → {b}\n（実行後に「元に戻す」で戻せます）\nよろしいですか?",
    "say.maxStsAdd": "目数は最大{max}目です（いま{s}目・{n}目は足せません）",
    "say.maxRowsAdd": "段数は最大{max}段です（いま{r}段・{n}段は足せません）",
    "add.selSts": "選択した目の{side}に{n}目",
    "add.endSts": "{end}に{n}目",
    "add.selRows": "選択した段の{side}に{n}段",
    "add.endRows": "{end}に{n}段",
    "add.sizeSts": "目数 {a} → {b}",
    "add.sizeRows": "段数 {a} → {b}",
    "add.renumSts": "。右側の目の番号は{n}ずつ大きくなります",
    "add.renumRows": "。上側の段の番号は{n}ずつ大きくなります",
    "add.done": "{where}追加しました（{size}{renum}）",
    "say.colors": "{c}色（地色+{n}色 = {p}パス{last}）にしました",
    "say.colorsLast": "、最終パスは地色",
    "ask.reduceColors": "{a}色 → {b}色 に減らします。\n削除する色番号: {list}\nこれらのマスは地色に戻ります。よろしいですか?",
    "say.badHex": "色は #RRGGBB の形式で指定してください",
    "say.colorUnused": "色{i} は使われていません",
    "ask.clearColor": "色{i} の {n} マスを地色に戻します。色番号はそのまま残ります。よろしいですか?",
    "say.colorCleared": "色{i} のマスを地色に戻しました",
    "say.replaced": "一括置換しました",
    "warn.verifyPattern": "保存前の読み戻し検査で、元のパターンと一致しない内容がありました。\nファイルは保存していません。",
    "say.jsonSaved": "現在のパターンを JSON（v{v}）で保存しました",
    "warn.loadFail": "パターンを読み込めませんでした。\n{e}",
    "say.loaded": "読み込みました（v{v}{by}）",
    "say.oldFormat": "・旧形式",
    "warn.readFail": "ファイルを読み取れませんでした",
    "ask.delEntry": "{name}（{s}目 × {r}段）を削除します。",
    "ask.delEntryTail": "以降の {n} 件はパターンNoが1つずつ繰り上がります。",
    "say.delEntryRenum": "{name} を削除し、以降のパターンNoを振り直しました",
    "say.delEntry": "{name} を削除しました",
    "lib.addTipFull": "現在のパターンをパターン集に追加(上限 {max} 件に達しています)",
    "lib.addTip": "現在のパターンをパターン集に追加({name} として登録)",
    "lib.addHintTip": "{t}（編集したパターンがまだパターン集に入っていません）",
    "lib.saveTip": "パターン集を保存(全データ・JSON){h}",
    "lib.saveHint": "（パターン集にまだ保存していない変更があります）",
    "lib.saveTipEmpty": "パターン集を保存(パターン集が空のため保存できません)",
    "lib.full": "パターン集は {max} 件までです。\nすでに {n} 件あるので、これ以上は登録できません。\n不要なパターンを削除してから追加してください。",
    "lib.addNote": "(地色+{n}色)",
    "say.added": "{name} として追加しました{note}",
    "say.uboxSaved": "{n}パターンをU-BOX形式で書き出しました",
    "ask.uboxMax": "U-BOXカード1枚に入るのは {max} 件までです。\nパターン集は {n} 件あります。\n先頭の {max} 件（{a}〜{b}）だけを書き出し、残り {rest} 件は含めません。よろしいですか?",
    "say.textSaved": "{n}パターンをテキスト書き出ししました",
    "say.srTextCur": "現在のパターン({s}目 × {r}段)をSRテキストで保存しました{note}",
    "say.srTextNote": "（SRテキストは2値のため、地色以外の目はすべて X）",
    "say.pc10One": "{zip} を書き出しました(SRDS.IDX + {dir}/{name}.DAT{x})",
    "say.pc10Expand": " / 地色+{n}色={p}パス展開",
    "say.pc10Zip": "{zip} を書き出しました({n}ファイル / {dirs})",
    "say.loadedName": "{name} を読み込みました",
    "say.ghostCopied": "{label}（{w}目×{h}段）をコピーしました。ドラッグで位置を決めて「確定」で貼り付けます",
    "say.ghostOver": "（はみ出すぶんは確定時に広げられます）",
    "lib.fullLoad": "パターン集が上限の {max} 件に達しています。\n読み込んだ {n} 件は保存できません。\n不要なパターンを削除してから読み込んでください。",
    "ask.overLoad": "パターン集は {max} 件までです。\n現在 {base} 件 ＋ 読み込み {n} 件 = {sum} 件\n先頭の {free} 件だけを追加し、残り {over} 件は保存できません。\n読み込みますか?",
    "say.imported": "{src}{n}パターンを読み込みました。一覧から選んで開けます",
    "src.lib": "パターン集ファイルから",
    "src.ubox": "U-BOXから",
    "src.pc10": "PC10(.DAT)から",
    "say.overNotSaved": "上限 {max} 件を超える {n} 件は保存していません",
    "say.noSR": "SR形式のパターンが見つかりませんでした",
    "warn.libEmpty": "パターン集にパターンがありません。\nパターンを読み込むか「現在のパターンを追加」で登録してから保存してください。",
    "save.noName": "ファイル名を入力してください",
    "save.tooLong": "ファイル名は100文字までにしてください",
    "warn.verifyLib": "保存前の読み戻し検査で、元のパターン集と一致しない内容がありました。\nファイルは保存していません。",
    "say.libSaved": "パターン集 {n}件を {name} に保存しました（読み戻し検査済み{memo}{tidy}）",
    "say.withMemo": "・メモあり",
    "say.libSavedTidy": "・使えない文字を整えました",
    "issue.at": "ファイルの{i}件目{etc}",
    "issue.etc": "など",
    "issue.skipped": "{n}件は内容が読めないため読み込みません（{at}）",
    "issue.crcNg": "{n}件はチェックサムが一致しません。ファイルが編集されたか壊れています（{at}）",
    "issue.fixed": "{n}件は範囲外や欠けた値を補正して読み込みます（{at}）",
    "issue.noCrc": "{n}件はチェックサムが無いため照合できません",
    "issue.count": "ファイルの件数表示（{c}件）と実際の件数（{t}件）が違います",
    "issue.mark": "※",
    "say.libLoadedN": "パターン集を {n}件読み込みました{note}",
    "say.libReplacedN": "パターン集を {n}件で置き換えました{note}",
    "warn.libLoadFail": "パターン集を読み込めませんでした。\n{e}",
    "warn.libNoPatterns": "パターン集ファイルに読み込めるパターンがありません。{x}",
    "warn.libUnreadable": "\n{n}件は内容が読めませんでした。",
    "lib.noteCheck": "（要確認の項目あり）",
    "lib.noteOk": "（チェックサム全件一致）",
    "lib.head": "{file}（v{v}{by}）\n{n}件{memo}{rest}",
    "lib.headOver": "\n上限 {max} 件を超える {n} 件は読み込みません。",
    "ask.loadQ": "{head}\n\n読み込みますか?",
    "lib.replaceOrAdd": "{head}\n\n今のパターン集は {n} 件です。\n・置き換える: 今のパターン集を消し、保存したときと同じ番号で復元します（元に戻せません）\n・後ろに追加: {name} から後ろへ追加します",
    "lib.replace": "置き換える",
    "lib.append": "後ろに追加",
    "fallback": "※{n}件は色数ヘッダが{p}パスでしたが、パス展開として成り立たないため2色(1パス)で読み込みました",
    "say.notUbox": "U-BOX形式(先頭SR)のデータではないようです",
    "say.uboxEmpty": "U-BOXデータからパターンを取得できませんでした",
    "say.loadedMulti": "地色+{n}色 × {r}デザイン段として読み込みました",
    "say.truncated": "※データが途中で終わっているパターンがありました",
    "say.pc10None": "PC10形式(.DAT)のパターンを読み取れませんでした",
    "say.pc10Bad": "{n}件は .DAT として読み取れませんでした",
    "say.pngTooBig": "画像が大きすぎて書き出せませんでした",
    "say.pngFail": "画像を書き出せませんでした",
    "say.pngMachine": "1目=1pxのPNGを書き出しました(AYAB / img2track用)",
    "say.colorOff": "色{i} は色数を {c}色 以上にすると使えます",
    "say.penHelp": "ペン：タッチペン・マウスは1タップ、指はダブルタップでマーク（長押しで地色に戻す）",
    "say.editHelp": "編集モード：まずは選択のみ。ペン(鉛筆)を選ぶと描画できます（指はダブルタップ、タッチペン・マウスは1タップでマーク）。マスの長押しで地色(色0)に戻せます",
    "say.deviceBye": "M5キャリコンから切断されました。パターン表示に戻りました",
    "pal.selPlace": "選択・配置",
    "pal.closeTip": "閉じる(ツールバーの切り抜きアイコンで再表示)",
    "pal.sel": "選択 {w}×{h}",
    "pal.noSel": "選択なし",
    "pal.fillSel": "選択範囲を塗る",
    "pal.delSel": "削除(地色に戻す)",
    "pal.tile": "タイル複製",
    "pal.deselect": "選択解除",
    "pal.lines": "段・目",
    "pal.tgtSel": "対象:選択範囲",
    "pal.tgtEdge": "対象:図案の端",
    "pal.addUpSel": "選択した段の上に{n}段追加する",
    "pal.addUp": "最上段の上に1段追加する",
    "pal.addUpBtn": "段↑+",
    "pal.addDownSel": "選択した段の下に{n}段追加する（上側の段番号は{n}ずつ大きくなる）",
    "pal.addDown": "最下段の下に1段追加する（既存の段番号は1つずつ大きくなる）",
    "pal.addDownBtn": "段↓+",
    "pal.delRowsSel": "選択した{n}段を削除する（確認あり）",
    "pal.delRow": "最上段の1段を削除する（確認あり）",
    "pal.delRowBtn": "段−",
    "pal.addLeftSel": "選択した目の左に{n}目追加する（右側の目番号は{n}ずつ大きくなる）",
    "pal.addLeft": "左端に1目追加する（既存の目番号は1つずつ大きくなる）",
    "pal.addLeftBtn": "目←+",
    "pal.addRightSel": "選択した目の右に{n}目追加する",
    "pal.addRight": "右端に1目追加する",
    "pal.addRightBtn": "目→+",
    "pal.delStsSel": "選択した{n}目を削除する（確認あり）",
    "pal.delSt": "右端の1目を削除する（確認あり）",
    "pal.delStBtn": "目−",
    "pal.placing": "配置中 — ドラッグで移動",
    "pal.noPlace": "配置なし",
    "pal.over": "はみ出し {x}（確定で広げる）",
    "pal.overSts": "目+{n}",
    "pal.overRows": "段+{n}",
    "pal.place": "確定",
    "pal.cancel": "中止",
    "pv.title": "全体プレビュー",
    "pv.closeTip": "閉じる(ツールバーの目のアイコンで再表示)",
    "pv.knitTip": "編み目風の表示に切替",
    "pv.knit": "編み目",
    "pv.repeatTip": "3×3リピート表示",
    "lib.titleN": "パターン集({n}件)",
    "lib.closeTip": "閉じる(ツールバーのアイコンで再表示)",
    "lib.fileTip": "読み込み・保存したファイル: {name}",
    "lib.memoTip": "パターン集のメモ（「パターン集を保存」で編集できます）",
    "lib.empty1": "パターンがありません。",
    "lib.empty2": "メニューの「パターン読み込み」または「現在のパターンを追加」で登録できます。",
    "lib.new": " ・新規",
    "lib.noCopyBusy": "転送中はコピーできません",
    "lib.noLoadBusy": "転送中は読み込めません",
    "lib.copyTip": "このパターンをコピーして図案の上に置く(ドラッグで位置を決めて「確定」で貼り付け)",
    "lib.openTip": "このパターンを開く",
    "lib.open": "読込",
    "lib.noEdit": "編集モードでは使えません",
    "lib.datTip": "このパターンをSRDS一式(SRDS.zip)で保存",
    "lib.delTip": "このパターンをパターン集から削除",
    "lib.tagEditTip": "このパターンのタグを編集",
    "lib.tagAdd": "タグ",
    "lib.tagFilterTip": "このタグで絞り込む（もう一度押すと外す）",
    "lib.searchPh": "タグ・番号で検索（例: #雪 ノル）",
    "lib.searchTip": "「検索」か Enter で絞り込みます。空白で区切ると全部を含むパターンだけを出します。#タグ はタグの完全一致、#なしはタグと番号の部分一致（かな・カナ、大文字・小文字、全角・半角を区別しない）",
    "lib.searchRun": "検索",
    "lib.searchRunTip": "検索欄の語で絞り込む（Enter でも）",
    "lib.fuzzy": "あいまい",
    "lib.fuzzyTip": "あいまい検索: #なしの語を、表記ゆれ（濁点・小さい仮名・長音・空白の有無）と打ち間違い（3〜5字は1字、6字以上は2字まで。隣の字の入れ替えも1字）を許してタグと比べます。#タグ と番号はいつも正確に比べます",
    "lib.hitFuzzy": "（あいまい {n}件）",
    "lib.fuzzyHit": "あいまい",
    "lib.fuzzyHitTip": "あいまい検索で合ったパターン",
    "lib.bulkBtn": "{n}件にタグ",
    "lib.bulkTip": "表示中の {n}件にまとめてタグを付ける・外す",
    "lib.searchClear": "検索を消す",
    "lib.hitN": "{h} / {n}件",
    "lib.noHit": "条件に合うパターンがありません。",
    "lib.allTagsTip": "パターン集で使っているタグ（数は付いている件数。押すと絞り込み）",
    "tag.title": "{name} のタグ",
    "tag.label": "タグ",
    "tag.ph": "#ノルディック #雪 #2色",
    "tag.help": "空白・読点・カンマ・# で区切って入力します。1件に{max}個・1個{len}字まで。先頭の # は付けても付けなくてもかまいません。タグはパターン集ファイルに一緒に保存されます。",
    "tag.preview": "保存されるタグ",
    "tag.none": "（なし）",
    "tag.over": "{max}個を超えた分（{n}個）は入りません",
    "tag.used": "パターン集で使っているタグ（押すと追加）",
    "tag.renameTip": "押すと名前を変えられます（Enter で決定、Esc でやめる。空にすると外す）",
    "tag.removeTip": "#{t} を外す",
    "tag.chipHelp": "タグを押すと名前を変えられます。× でそのタグを外します。",
    "tag.clear": "すべて外す",
    "tag.clearTip": "このパターンのタグをすべて外す（「保存」で確定）",
    "say.tagsSet": "{name} のタグを {tags} にしました",
    "say.tagsCleared": "{name} のタグを外しました",
    "say.withTags": "・タグ {n}件",
    "bulk.title": "{n}件のタグをまとめて変更",
    "bulk.scopeQ": "検索「{q}」で絞り込んだ {n}件",
    "bulk.scopeAll": "パターン集の全 {n}件",
    "bulk.range": "（{a} 〜 {b}）",
    "bulk.one": "（{a}）",
    "bulk.add": "付ける",
    "bulk.remove": "外す",
    "bulk.rename": "置き換える",
    "bulk.labelAdd": "付けるタグ",
    "bulk.labelRemove": "外すタグ",
    "bulk.labelFrom": "置き換えるタグ（変える前）",
    "bulk.labelTo": "新しいタグ（変えた後）",
    "bulk.toPh": "#ノルディック",
    "bulk.effRename": "{n}件のうち {c}件のタグが置き換わります",
    "bulk.runRename": "{c}件で置き換える",
    "say.bulkRename": "{c}件の {tags} を {to} に置き換えました{short}",
    "bulk.effAdd": "{n}件のうち {c}件にタグが付きます（すでに付いているタグは重ねません）",
    "bulk.effRemove": "{n}件のうち {c}件からタグが外れます",
    "bulk.effNone": "変わるパターンはありません",
    "bulk.effShort": "　{s}件は1件{max}個の上限のため一部が付きません",
    "bulk.usedRemove": "対象のパターンに付いているタグ（押すと追加）",
    "bulk.help": "空白・読点・カンマ・# で区切って入力します。付けるときは今のタグのあとに足します（1件{max}個まで）。タグを変えたら「パターン集を保存」で保存してください。",
    "bulk.runAdd": "{c}件に付ける",
    "bulk.runRemove": "{c}件から外す",
    "say.bulkAdd": "{c}件に {tags} を付けました{short}",
    "say.bulkRemove": "{c}件から {tags} を外しました",
    "say.bulkNone": "変わったパターンはありません",
    "say.bulkShort": "（{s}件は上限{max}個のため一部付いていません）",
    "ctrl.tip1": "2色は1パスなので、制御ビット(ブザー・指示ビット)は色1パスに付けます(選ぶ必要はありません)",
    "ctrl.tipN": "ブザーと制御ビットを付ける色パスを選ぶ(色1〜色{m})。選んだパスだけを表示し、制御マスを押すとそのパスのビットが切り替わる。最終の色{p}パスは地色のパスなので選べない",
    "ctrl.opt1": "色1(レース・すべり目)",
    "ctrl.optN": "色{c}パス(パス{p})",
    "pal.title": "パレット",
    "pal.barHide": "カラー変更バーを隠す",
    "pal.barShow": "カラー変更バーを出す(スウォッチ長押しでも開く)",
    "pal.colorBtn": "色",
    "pal.bgTip": "地色(色0)＝消しゴム。この色で描くと図案が消える",
    "pal.offTip": "色{i}(色数の外)",
    "pal.passTip": "色{i} = 第{i}パス",
    "pal.bg0": "地色(色0)",
    "pal.colorOf": "{c} の色",
    "pal.barClose": "カラー変更バーを閉じる",
    "pal.pickerTip": "タップでカラーピッカーを開く",
    "pal.replaceTip": "この色番号のマスを別の色番号へ置き換える",
    "pal.replace": "一括置換…",
    "pal.clearNoBg": "地色そのものは戻す対象がありません",
    "pal.clearTip": "この色番号のマスをすべて地色に戻す",
    "pal.clear": "全マス地色に",
    "pal.millions": "1677万色から選べます",
    "pal.help": "消すときは地色(色0)を選ぶ。スウォッチ長押しでカラー変更バー／図案のマス長押しでそのマスを地色に",
    "hdr.sts": "目数",
    "hdr.rows": "段数",
    "hdr.colors": "色数",
    "hdr.colorsTip": "色数(地色を含む)。最小は2色=1パス。すべり目・スレッド・レースもここに入る。3色以上は色数ぶんのパスで、最後のパスが地色の柄",
    "hdr.preset": "プリセット",
    "preset.punch": "パンチカード 24×60",
    "preset.motif": "モチーフ 40×50",
    "preset.creative": "創作カード 60×150",
    "preset.pc": "パタコン 200×400",
    "preset.max": "最大 240×1000",
    "hdr.newTip": "今のパターンを消して、目数・段数の値で新しいパターンを始める",
    "hdr.new": "新規",
    "hdr.warnRows": "{n}段に警告",
    "tb.knitTip": "編み機コントロール（WSでArduino編み機へ転送）",
    "tb.knit": "編み機",
    "tb.editOnTip": "編集モード中（クリックで表示モードに戻る）",
    "tb.editOffTip": "編集モードにする（鉛筆）",
    "tb.editing": "編集中",
    "tb.edit": "編集",
    "tb.select": "セル選択(範囲選択)",
    "tb.pen": "ペン(タッチペン・マウスは1タップ／指はダブルタップでマーク・長押しで地色)",
    "tb.fill": "塗りつぶし",
    "tb.line": "直線",
    "tb.rect": "矩形",
    "tb.rectFillTip": "枠のみ/塗りつぶしの切替",
    "tb.rectFill": "塗り",
    "tb.mirrorTip": "左右対称に描画(ミラー)",
    "tb.mirror": "ミラー",
    "tb.viewMode": "表示モード — 鉛筆で編集開始",
    "tb.zoomOut": "縮小",
    "tb.zoomIn": "拡大",
    "tb.libWin": "パターン集ウィンドウの表示/非表示",
    "tb.selPal": "選択・配置パレットの表示/非表示",
    "tb.preview": "全体プレビューの表示/非表示",
    "tb.menu": "メニュー",
    "tab.edit": "パターン入力",
    "menu.busy": "編み機へ転送中です。パターンを変える操作は止めてあります。変更するには編み機パネルでストップしてください。",
    "menu.viewMode": "表示モード中です。パターンの読み込み・保存はできます。図案の編集は鉛筆ボタンで編集モードにしてから行えます。",
    "menu.selectAll": "全選択",
    "menu.shift": "シフト(端は回り込み)",
    "menu.flipAll": "全体を反転",
    "menu.swap": "色の入れ替え",
    "menu.swapRun": "入れ替え実行",
    "menu.check": "検証(編み機の制約チェック)",
    "menu.maxColorsRow": "1段の色数 上限",
    "menu.colorsUnit": "色",
    "menu.maxFloat": "渡り糸の長さ 上限",
    "menu.stsUnit": "目",
    "menu.view": "表示",
    "menu.gauge": "編み目の縦横比(高さ/幅)",
    "menu.libSection": "パターン集(SR形式テキスト・{n} / {max}件)",
    "menu.libSave": "パターン集を保存(全データ・JSON)",
    "menu.unsaved": " ●未保存",
    "menu.libLoad": "パターン集を読み込み(全データ・JSON)",
    "menu.uboxLoad": "U-BOXカード読み込み(SRバイナリ)",
    "menu.pc10Load": "PC10パターン読み込み(.DAT・複数可)",
    "menu.srLoad": "パターン読み込み(SRテキスト)",
    "menu.srSaveCur": "現在のパターンをSRテキストで保存",
    "menu.pc10SaveAll": "全てのパターンをPC10用に保存(SRDS.zip)",
    "menu.pc10SaveCur": "現在のパターンをPC10用に保存(SRDS.zip / 1件)",
    "menu.uboxSave": "全てのパターンをU-BOXカード保存(SRバイナリ)",
    "menu.srSaveAll": "全てのパターンをテキスト保存(SRテキスト)",
    "menu.addCur": "現在のパターンを追加",
    "menu.unadded": " ●未登録",
    "menu.entryColors": "  地+{n}色",
    "menu.delTip": "パターン集から削除",
    "menu.openList": "一覧をウィンドウで開く",
    "menu.file": "ファイル",
    "menu.jsonSave": "JSON書き出し(現在のパターン)",
    "menu.jsonLoad": "JSON読み込み(現在のパターン)",
    "menu.chartPng": "図案PNG(番号・枠付き)",
    "menu.machinePng": "機械用PNG(1目=1px)",
    "menu.clearAll": "全消去",
    "sw.openBar": "カラー変更バーを開く",
    "sw.replace": "この色番号を一括置換 →",
    "sw.clear": "このマスを地色に戻す",
    "sw.fixed": "※色番号は固定(削除や詰め直しはしません)",
    "sw.pickTarget": "置換先の色をタップ",
    "gm.col": "{n}目目",
    "gm.row": "{n}段目",
    "gm.both": "{r}段目 / {c}目",
    "gm.rowHead": "段(横の列)",
    "gm.rowAbove": "この段の上に1段追加",
    "gm.rowBelow": "この段の下に1段追加",
    "gm.rowDel": "この段({n}段目)を削除",
    "gm.colHead": "目(縦の列)",
    "gm.colLeft": "この目の左に1目追加",
    "gm.colRight": "この目の右に1目追加",
    "gm.colDel": "この目({n}目目)を削除",
    "save.title": "パターン集を保存（{n}件）",
    "save.name": "ファイル名",
    "save.memo": "メモ",
    "save.memoOpt": "（任意・パターン集と一緒に保存）",
    "save.memoPh": "このパターン集の覚え書き\n（糸・針・ゲージ・サイズなど）",
    "save.memoHelp": "メモは全角{c}字 × {r}行ぶんの枠です。それより多く書いても枠の中でスクロールします。 読み込むとパターン集ウィンドウのファイル名の下に出ます。",
    "save.help": ".json は省略できます。保存先はブラウザのダウンロード先です。同じ名前のファイルがあると、ブラウザが (1) などを付けて別名で保存することがあります。",
  },
  en: {
    "app.name": "SR-Pattcon",
    "app.title": "SR-Pattcon {rev}",
    "app.revTip": "SR-Pattcon {rev} ({date})",
    "app.verTip": "SR-Pattcon {rev} ({date}) / file formats v1 to v{max}",
    "app.langTip": "Language / 表示言語",
    "sep.list": ", ",
    "sep.slash": " / ",
    "sep.and": " and ",
    "ui.close": "Close",
    "ui.cancel": "Cancel",
    "ui.save": "Save",
    "ui.apply": "Apply",
    "ui.copy": "Copy",
    "ui.cut": "Cut",
    "ui.paste": "Paste",
    "ui.delete": "Delete",
    "ui.undo": "Undo",
    "ui.redo": "Redo",
    "ui.expand": "Expand",
    "ui.collapse": "Collapse",
    "ui.flipH": "Flip horizontally",
    "ui.flipV": "Flip vertically",
    "ui.rot90": "Rotate 90°",
    "ui.left": "Left",
    "ui.up": "Up",
    "ui.down": "Down",
    "ui.right": "Right",
    "ui.okQ": "Continue?",
    "ui.resizeTip": "Drag to resize",
    "w.bg": "Background",
    "w.colorN": "Color {i}",
    "w.leftEnd": "left end",
    "w.bottomRow": "bottom row",
    "w.sts": "stitches",
    "w.rows": "rows",
    "w.above": "above",
    "w.below": "below",
    "w.aboveTop": "above the top row",
    "w.belowBottom": "below the bottom row",
    "w.row1": "row {n}",
    "w.rowsRange": "rows {lo}–{hi} ({n} rows)",
    "w.st1": "stitch {n}",
    "w.stsRange": "stitches {lo}–{hi} ({n} sts)",
    "w.colorCells": (p) => `color ${p.k} (${p.n} ${plural(p.n, "cell", "cells")})`,
    "fmt.size": "{s} sts × {r} rows",
    "fmt.sizeTight": "{s}×{r}",
    "colors.label1": "2 colors (lace) / 1 pass",
    "colors.labelN": "{total} colors / {passes} passes",
    "mismatch.head": "⚠ The number of colors (color passes) does not match.\nSource {label}: {src}\nTarget pattern: {dst}\nWith a different number of colors, the passes and color assignment change, and the pasted part will not knit as intended.\n",
    "mismatch.confirm": "Set \"Colors\" above to {src}, then press \"Place\" (the placement is kept).",
    "mismatch.paste": "First set \"Colors\" above to {src}, then paste again.",
    "mismatch.copy": "First set \"Colors\" above to {src}, then copy again.",
    "lbl.copiedPattern": "Copied pattern",
    "err.badVersion": "Invalid file version value (version: {v})",
    "err.savedBy": ", saved by {app}",
    "err.newerVersion": "This file was saved by a newer version of the app (file v{v}{by}; this app {rev} supports up to v{max}).\nUpdate the app, then load it again",
    "err.notJSON": "Cannot read as JSON (the file is truncated or in another format)",
    "err.notPattern": "This is not a pattern file",
    "err.otherFormat": "This is a different kind of file (format: {f})",
    "err.noGrid": "The design (grid) or palette is missing",
    "err.singlePattern": "This is a single-pattern JSON. Open it with \"Load JSON (current pattern)\" in the menu",
    "err.notLibrary": "This is not a library file (choose a file made with \"Save library\")",
    "kc.fold.0": "Original",
    "kc.fold.1": "Mirror",
    "kc.fold.2": "Chevron",
    "kc.nak.1": "ROW_DATA corrupt or out of range (stitches, row index, length)",
    "kc.nak.2": "Invalid MODE_ENTER (2 or 9+ passes / rows not a multiple of passes / too many rows)",
    "kc.nak.3": "Pass or color number does not match the row position (pass interpretation differs)",
    "kc.nak.4": "Not calibrated (first run \"Calibrate\" to find the point cams and the cursor)",
    "kc.nak.5": "Carriage not detected (check the carriage power and the cable)",
    "kc.nak.6": "More rows were sent than the prefetch depth (check the app and M5 firmware versions)",
    "kc.nak.unknown": "Unknown error code {code}",
    "kc.phase.0": "Not calibrated",
    "kc.phase.1": "Waiting for calibration",
    "kc.phase.2": "Calibration: outbound",
    "kc.phase.3": "Calibration: return",
    "kc.phase.4": "Calibrated",
    "kc.phase.5": "Knitting",
    "kc.phaseN": "Phase {ph}",
    "kc.side.0": "right end",
    "kc.side.1": "left end",
    "kc.side.2": "moving",
    "kc.unknown": "unknown",
    "kc.lr.L": "left",
    "kc.lr.R": "right",
    "kc.dir.1": "to the left",
    "kc.dir.2": "to the right",
    "kc.calErr.1": "Cursor not found",
    "kc.calErr.2": "Two or more cursors",
    "kc.calErr.4": "Point cams 1 and 2 missing",
    "kc.calErr.8": "Point cam count differs between the passes",
    "kc.calErr.16": "Too many point cams",
    "kc.calErr.32": "Positions differ between the passes",
    "kc.calErr.64": "Wrong carriage direction",
    "kc.calErr.128": "Too many signals",
    "kc.warn.1": "Entered the zone before the data arrived (that row is knit plain)",
    "kc.warn.2": "Reversed in mid-row (the same row is knit again)",
    "kc.warn.4": "The needle position is off (calibrate again)",
    "kc.cur.unit": " sts",
    "kc.cur.none": "none",
    "kc.guide.none": "Press \"Calibrate\"",
    "kc.guide.p0": "Press \"Calibrate\" (button A on the device also starts it)",
    "kc.guide.p1": "Place the carriage at the {end} and run the calibration pass {lr}",
    "kc.guide.p1any": "Place the carriage outside the point cams and run the calibration pass either way",
    "kc.guide.p2": "Move it all the way to the {side} end",
    "kc.guide.p3": "Bring it back {lr}",
    "kc.guide.p4": "Calibration done. Press Start to begin sending the pattern",
    "kc.guide.p5": "Move the carriage {lr}",
    "kc.guide.noDev": "Connect to the controller (you can start after calibrating)",
    "kc.guide.v2": "Display-only device (sends without calibration)",
    "bed.idle": "Calibrate from either end",
    "bed.moving": "Moving {d}",
    "bed.calOutStop": "Outbound: go to the {a} end, then back {b}",
    "bed.calRetStop": "Return: checking…",
    "bed.cal1": "Calibrate: place at the {at}, go {d}",
    "bed.cal1any": "Calibrate from either end",
    "bed.calOut": "Outbound: to the {d} end",
    "bed.calRet": "Return: back {d}",
    "bed.move": "Move {lr}",
    "bed.rl": "right to left",
    "bed.lr": "left to right",
    "bed.start": "Please calibrate",
    "bed.aria": "Carriage {label}",
    "bed.left": "◀ Left",
    "bed.right": "Right ▶",
    "bed.cursor": "Cursor (st 1)",
    "bed.hint": "Calibrate to show the point cams and the cursor",
    "bed.v2": "This device does not report the carriage position (display only)",
    "bed.carriage": "Carriage",
    "kc.ws.idle": "Not connected",
    "kc.ws.connecting": "Connecting…",
    "kc.ws.connected": "Connected",
    "kc.ws.reconnecting": "Reconnecting…",
    "kc.ws.closed": "Disconnected",
    "kc.ws.error": "Error (you can test with the mock server)",
    "kc.why.connect": "Connect to the knitting machine controller",
    "kc.why.cal": "Calibrate first (to match the point cam and cursor positions with the device)",
    "kc.why.ready": "Waiting for the device to respond (READY)",
    "kc.err.rowFetch": "Failed to get the row (index {i} of {n}). The pattern may have changed",
    "kc.err.calFirst": "Calibrate first (\"Calibrate\" in the carriage panel)",
    "kc.err.noReady": "No READY response. The device is not connected or not responding",
    "kc.err.calLost": "Calibrate first (the device does not know the carriage position)",
    "kc.err.rowIdx": "row index {n}",
    "kc.err.nak": "The device returned NAK (code {code} / {where}): {text}",
    "kc.err.noInvert": "Invert is not available for multicolor patterns",
    "kc.err.lost": "Connection lost during transfer",
    "kc.log.ackIgnored": "ACK {idx} ignored",
    "kc.log.calib": "CALIB",
    "kc.log.disc": "Disconnect req",
    "kc.devName": "Knitting machine {ip}",
    "kc.scan.badSubnet": "Enter the subnet as three numbers, like 192.168.1",
    "kc.scan.badPort": "Check the port number (default 21075)",
    "kc.scan.aborted": "Search stopped",
    "kc.scan.found": (p) => `Found ${p.n} ${plural(p.n, "device", "devices")} on ${p.base}.1–254`,
    "kc.scan.none": (p) => `No device found on ${p.base}.1–254, port ${p.port} (${p.open} ${plural(p.open, "host had", "hosts had")} port ${p.port} open). `,
    "kc.scan.https": "This page is opened over https, so the browser blocks ws:// connections. Open the offline file directly, or use http://. ",
    "kc.scan.nobody": "Nothing responded on the scanned subnet. Check that the PC and the device are on the same LAN (watch out for guest SSIDs and AP isolation), the device power and WiFi, and the subnet. If the device is in its setup portal (AP \"KnitCtrl-XXXX\"), enter 192.168.4 directly and search. ",
    "kc.scan.portBusy": "Something answered on port {port}. Check that the port is not used by another service. ",
    "kc.scan.manual": "If you know the device IP, enter ws://IP:{port} in \"Manual\" below to connect.",
    "kc.scan.auto": "Reconnecting to {key} (last used). If it fails, use \"Search\" or \"Manual\" below.",
    "kc.ipNa": "PC IP unknown (enter manually)",
    "kc.out.row": "ROW {i} (row {row} pass {pass}{g})",
    "kc.out.ground": "=bg",
    "kc.rowPass": "Row {row} pass {p}/{n}",
    "kc.row": "Row {row}",
    "kc.st.ack": "{rp}: waiting for ACK",
    "kc.st.ahead": ", prefetch {n}/{max}",
    "kc.st.sending": "Sending {rp}",
    "kc.st.ready": "Waiting for READY",
    "kc.st.idle": "{s}, start = {rp}",
    "kc.st.stopped": "Stopped",
    "kc.st.wait": "Idle",
    "kc.title": "Machine Control",
    "kc.view": "View {w}×{r}",
    "kc.sendSize": " / send {w}×{r}",
    "kc.over": "⚠ Effective width {w} > {max} sts (adjust the transforms)",
    "kc.waitSec": "Waiting {s} s",
    "kc.loops": "{status}, loops {n}",
    "kc.connectedTo": "● Connected: ",
    "kc.disconnect": "Disconnect",
    "kc.debugTip": "Show/hide the communication log and outgoing data (debug)",
    "kc.debug": "Debug",
    "kc.controller": "Controller",
    "kc.subnet": "Subnet",
    "kc.subnetTip": "Choose the /24 to search. Pick the subnet of the PC's LAN (use \"Enter manually\" if it is not listed)",
    "kc.subnetManual": "Enter manually",
    "kc.autoTip": "Ask the device at the manual URL and set the subnet from the PC's IP",
    "kc.detecting": "Detecting…",
    "kc.auto": "Auto",
    "kc.port": "Port",
    "kc.httpsTip": "Browsers block ws:// connections from https pages. Open the offline file directly or use http://",
    "kc.https": "⚠ Opened over https (ws:// blocked)",
    "kc.stop": "Stop ",
    "kc.recheck": "rechecking {n}",
    "kc.search": "Search",
    "kc.step.search": "Search",
    "kc.step.pick": "Pick M5 controller",
    "kc.step.calib": "Calibrate",
    "kc.step.start": "Start",
    "kc.step.knit": "Knit",
    "kc.step.skip": " (n/a)",
    "kc.next.label": "Next: ",
    "kc.next.search": "Press \"Search\" to find your M5 controller",
    "kc.next.pick": "Press a found M5 controller to connect",
    "kc.next.calib": "Press \"Calibrate\", then move the carriage from outside the point cams to the end and back",
    "kc.next.start": "Press \"▶ Start\" to begin knitting",
    "kc.next.knit": "Move the carriage the way the M5 controller's arrow points",
    "kc.next.scanning": "Searching… please wait",
    "kc.next.connecting": "Connecting…",
    "kc.next.calBusy": "Move the carriage to the end and back",
    "kc.next.ready": "Waiting for the M5 controller",
    "kc.mock": "Mock server",
    "kc.ackWait": "ACK delay",
    "kc.mockNoCar": "No carriage",
    "kc.car.ask": "The carriage is not detected.\nCheck the carriage power and the cable.\n\nIgnore the connection check and start calibration?",
    "kc.car.ignore": "Ignore and calibrate",
    "kc.log.calibIgnore": " (connection check ignored)",
    "kc.log.calibCancel": "CALIB cancel connection check",
    "kc.sec": "s",
    "kc.state": "Status: ",
    "kc.searching": "Searching… ",
    "kc.notFound": "Not found. ",
    "kc.manual": "Manual: ",
    "kc.connect": "Connect",
    "kc.scanning": "Searching…",
    "kc.recheckWait": (p) => `rechecking ${p.n} silent ${plural(p.n, "host", "hosts")}`,
    "kc.invert": "Invert",
    "kc.hflip": "Flip H",
    "kc.fold": "Fold: {f}",
    "kc.vx": "Double rows",
    "kc.hx": "Double sts",
    "kc.dirLabel": "Row order: ",
    "kc.dirUp": "up (row+)",
    "kc.dirDown": "down (row−)",
    "kc.from": "From {rp}",
    "kc.calTip.v2": "This device does not support calibration (display only)",
    "kc.calTip.connect": "Available after connecting to the controller",
    "kc.calTip.running": "Cannot calibrate while sending (stop first)",
    "kc.calTip": "Move the carriage across and back to find the point cams and the cursor (from either end). The device guides you on screen and by voice",
    "kc.calBusy": "Calibrating…",
    "kc.calDone": "Calibrated ✓",
    "kc.calBtn": "Calibrate",
    "kc.stopBtn": "■ Stop",
    "kc.startBtn": "▶ Start",
    "kc.stepFwd": "Move the start row forward ({d}). {u}",
    "kc.stepBack": "Move the start row back ({d}). {u}",
    "kc.rowPlus": "row+",
    "kc.rowMinus": "row−",
    "kc.stepPass": "Moves one pass row",
    "kc.stepRow": "Moves one row",
    "kc.resetTip": "Reset the start row to row 1",
    "kc.reset": "⟲ Row 1",
    "kc.next": "Next row",
    "kc.nextStart": "Next row (start row)",
    "kc.bigRow": "Row {n}",
    "kc.passOf": "Pass {p}/{n}, ",
    "kc.totalRows": "{n} rows total",
    "kc.dispOnly": "Display only",
    "kc.carriage": "Carriage: ",
    "kc.carMoving": "moving {lr}, needle {n}",
    "kc.resultTip": "Needle positions with the cursor (pattern stitch 1) as 0. Right is +",
    "kc.zone": "Selection zone ",
    "kc.win": "{lo} to {hi} ({n} sts)",
    "kc.lead": " / lead {n} sts",
    "kc.pc3": " / point cam 3 ignored",
    "kc.trav": " / passes knit {n}",
    "kc.mismatch": "Mismatch: {e}. Calibrate again",
    "kc.cursTip": "Cursor (IN1) detected during calibration. On each of the outbound and return passes, the first cursor is 0 and any further ones show how many stitches later (INP count) in the direction of travel. Only the pass moving right (the return pass when starting from the right end) gives the cursor position; one there is normal. Pulses on the pass moving left have no known meaning, so they are not used and are shown for reference only",
    "kc.curs": "Cursor: outbound{oa} {a}{an} / return{ba} {b}{bn}",
    "kc.cur.ref": " (ref.)",
    "kc.legSent": "Sent (last row)",
    "kc.legSending": "Sending",
    "kc.legStart": "Start row (held, frame)",
    "kc.logTitle": "Communication log (TX/RX, hex)",
    "kc.logEmpty": "— Communication begins with Start —",
    "kc.outTitle": "Outgoing data (all frames with the current settings)",
    "kc.more": "… {n} more rows ({t} rows total)",
    "kc.protoNote": "ROW_DATA=[02 rowLE kf ctrl dir stitchesLE stitch-bits pass color] (last 2 bytes are v2). Stitch bits: left end (st 1) = bit0, LSB→MSB. CALIB=[04 start side (ignored) flags], BYE=[05], STATUS=[84 …40 bytes] (v3), disconnect request=[85].",
    "app.busy": "Sending to the knitting machine. Stop before changing the pattern",
    "app.colorRaised": (p) => `Color ${p.m} is now in the design, so the color count was set to ${p.c} (${p.p} ${plural(p.p, "pass", "passes")})`,
    "say.alreadyBg": "This cell is already the background color",
    "say.lpCleared": "Long press: cell reset to background (color 0)",
    "say.fingerDbl": "With a finger, double-tap to mark",
    "say.copied": "Copied",
    "say.cut": "Cut",
    "say.clipped": "The overflowing part was cut off",
    "ask.tile": "Tile the selection across the whole pattern. Continue?",
    "say.tiled": "Tiled",
    "paste.sts": "stitches {a}→{b}",
    "paste.rows": "rows {a}→{b}",
    "paste.expanded": "Expanded ({size}) and pasted{cut}",
    "paste.cutNote": " (parts beyond the left end or bottom row were cut off)",
    "ghost.over": "⚠ The paste position goes beyond the pattern's {over}.\nThe pattern will be expanded before pasting.\n",
    "ghost.addSts": "Stitches: {a} → {b} ({n} added at the right end)\n",
    "ghost.addRows": "Rows: {a} → {b} ({n} added above the top row)\n",
    "ghost.keepNo": "Existing row and stitch numbers do not change.",
    "ghost.cut": "\nParts beyond the {parts} are cut off.",
    "ghost.undo1": "\n(One \"Undo\" reverts it)",
    "ghost.expand": "Expand and paste",
    "ghost.noExpand": "Cut off, don't expand",
    "ask.shrink": "Shrinking deletes the parts of the design outside the new size. Continue?",
    "say.newPattern": "Started a new pattern ({s} sts × {r} rows)",
    "new.ask": "The current pattern will be cleared for a new one ({s} sts × {r} rows).\nAdd it to the library before clearing?\n(You can still Undo after clearing)",
    "new.addOk": "Add, then new ({name})",
    "new.noAdd": "New without adding",
    "lib.fullNew": "The library holds up to {max} patterns.\nIt already has {n}, so this one cannot be added.\nDelete patterns you don't need, then start a new one.",
    "ask.clearAll": "Clear the whole pattern. Continue?",
    "say.maxRows": "Up to {max} rows",
    "say.rowsAdded": (p) => `Added ${p.n} ${plural(p.n, "row", "rows")} (rows ${p.a} → ${p.b})`,
    "say.lastRow": "The last row cannot be deleted",
    "say.rowsDeleted": (p) => `Deleted ${p.n} ${plural(p.n, "row", "rows")} (rows ${p.a} → ${p.b}). Undo to restore`,
    "say.maxSts": "Up to {max} stitches",
    "say.stsAdded": (p) => `Added ${p.n} ${plural(p.n, "stitch", "stitches")} (stitches ${p.a} → ${p.b})`,
    "say.lastSt": "The last stitch cannot be deleted",
    "say.stsDeleted": (p) => `Deleted ${p.n} ${plural(p.n, "stitch", "stitches")} (stitches ${p.a} → ${p.b}). Undo to restore`,
    "warn.lastRow": "The last row cannot be deleted.\nAdd rows first, then delete.",
    "warn.lastSt": "The last stitch cannot be deleted.\nAdd stitches first, then delete.",
    "ask.delRows": "Delete {where}.\nThe design on those rows will be lost.\nRows: {a} → {b}\n(You can Undo afterwards)\nContinue?",
    "ask.delSts": "Delete {where}.\nThe design on those stitches will be lost.\nStitches: {a} → {b}\n(You can Undo afterwards)\nContinue?",
    "say.maxStsAdd": "Up to {max} stitches (now {s}; cannot add {n})",
    "say.maxRowsAdd": "Up to {max} rows (now {r}; cannot add {n})",
    "add.selSts": (p) => `${p.n} ${plural(p.n, "stitch", "stitches")} to the ${p.side} of the selection`,
    "add.endSts": (p) => `${p.n} ${plural(p.n, "stitch", "stitches")} at the ${p.end}`,
    "add.selRows": (p) => `${p.n} ${plural(p.n, "row", "rows")} ${p.side} the selection`,
    "add.endRows": (p) => `${p.n} ${plural(p.n, "row", "rows")} ${p.end}`,
    "add.sizeSts": "stitches {a} → {b}",
    "add.sizeRows": "rows {a} → {b}",
    "add.renumSts": "; stitch numbers to the right increase by {n}",
    "add.renumRows": "; row numbers above increase by {n}",
    "add.done": "Added {where} ({size}{renum})",
    "say.colors": (p) => `Set to ${p.c} colors (background + ${p.n} = ${p.p} ${plural(p.p, "pass", "passes")}${p.last})`,
    "say.colorsLast": ", last pass is background",
    "ask.reduceColors": "Reduce the colors from {a} to {b}.\nColor numbers removed: {list}\nThose cells return to the background color. Continue?",
    "say.badHex": "Enter the color as #RRGGBB",
    "say.colorUnused": "Color {i} is not used",
    "ask.clearColor": (p) => `Reset ${p.n} ${plural(p.n, "cell", "cells")} of color ${p.i} to the background. The color number stays. Continue?`,
    "say.colorCleared": "Color {i} cells reset to the background",
    "say.replaced": "Replaced",
    "warn.verifyPattern": "The read-back check before saving found differences from the original pattern.\nThe file was not saved.",
    "say.jsonSaved": "Saved the current pattern as JSON (v{v})",
    "warn.loadFail": "Could not load the pattern.\n{e}",
    "say.loaded": "Loaded (v{v}{by})",
    "say.oldFormat": ", old format",
    "warn.readFail": "Could not read the file",
    "ask.delEntry": "Delete {name} ({s} sts × {r} rows). ",
    "ask.delEntryTail": (p) => `The ${p.n} ${plural(p.n, "pattern", "patterns")} after it move up one number. `,
    "say.delEntryRenum": "Deleted {name} and renumbered the patterns after it",
    "say.delEntry": "Deleted {name}",
    "lib.addTipFull": "Add the current pattern to the library (limit of {max} reached)",
    "lib.addTip": "Add the current pattern to the library (as {name})",
    "lib.addHintTip": "{t} (the edited pattern is not in the library yet)",
    "lib.saveTip": "Save library (all data, JSON){h}",
    "lib.saveHint": " (the library has unsaved changes)",
    "lib.saveTipEmpty": "Save library (the library is empty)",
    "lib.full": "The library holds up to {max} patterns.\nIt already has {n}, so no more can be added.\nDelete patterns you don't need, then add.",
    "lib.addNote": " (background + {n} colors)",
    "say.added": "Added as {name}{note}",
    "say.uboxSaved": (p) => `Exported ${p.n} ${plural(p.n, "pattern", "patterns")} in U-BOX format`,
    "ask.uboxMax": "One U-BOX card holds up to {max} patterns.\nThe library has {n}.\nOnly the first {max} ({a}–{b}) will be exported; the remaining {rest} are left out. Continue?",
    "say.textSaved": (p) => `Exported ${p.n} ${plural(p.n, "pattern", "patterns")} as text`,
    "say.srTextCur": "Saved the current pattern ({s} sts × {r} rows) as SR text{note}",
    "say.srTextNote": " (SR text is two-valued, so every non-background stitch is X)",
    "say.pc10One": "Exported {zip} (SRDS.IDX + {dir}/{name}.DAT{x})",
    "say.pc10Expand": " / background + {n} colors = {p} passes",
    "say.pc10Zip": "Exported {zip} ({n} files / {dirs})",
    "say.loadedName": "Loaded {name}",
    "say.ghostCopied": "Copied {label} ({w} sts × {h} rows). Drag to position it and press \"Place\" to paste",
    "say.ghostOver": " (the overflow can be expanded when placing)",
    "lib.fullLoad": "The library has reached its limit of {max} patterns.\nThe {n} loaded pattern(s) cannot be kept.\nDelete patterns you don't need, then load again.",
    "ask.overLoad": "The library holds up to {max} patterns.\nCurrent {base} + loading {n} = {sum}\nOnly the first {free} will be added; the remaining {over} cannot be kept.\nLoad?",
    "say.imported": (p) => `Loaded ${p.n} ${plural(p.n, "pattern", "patterns")}${p.src}. Choose one from the list to open`,
    "src.lib": " from the library file",
    "src.ubox": " from U-BOX",
    "src.pc10": " from PC10 (.DAT)",
    "say.overNotSaved": "{n} pattern(s) over the limit of {max} were not kept",
    "say.noSR": "No SR-format patterns were found",
    "warn.libEmpty": "The library has no patterns.\nLoad patterns or use \"Add current pattern\" before saving.",
    "save.noName": "Enter a file name",
    "save.tooLong": "Use at most 100 characters for the file name",
    "warn.verifyLib": "The read-back check before saving found differences from the original library.\nThe file was not saved.",
    "say.libSaved": (p) => `Saved ${p.n} ${plural(p.n, "pattern", "patterns")} to ${p.name} (read-back checked${p.memo}${p.tidy})`,
    "say.withMemo": ", with memo",
    "say.libSavedTidy": ", invalid characters replaced",
    "issue.at": "entry {i} in the file{etc}",
    "issue.etc": " and others",
    "issue.skipped": "{n} pattern(s) cannot be read and are skipped ({at})",
    "issue.crcNg": "{n} pattern(s) fail the checksum. The file was edited or is damaged ({at})",
    "issue.fixed": "{n} pattern(s) have out-of-range or missing values, which are corrected on loading ({at})",
    "issue.noCrc": "{n} pattern(s) have no checksum and cannot be verified",
    "issue.count": "The file says {c} patterns but contains {t}",
    "issue.mark": "* ",
    "say.libLoadedN": (p) => `Loaded ${p.n} ${plural(p.n, "pattern", "patterns")} into the library${p.note}`,
    "say.libReplacedN": (p) => `Replaced the library with ${p.n} ${plural(p.n, "pattern", "patterns")}${p.note}`,
    "warn.libLoadFail": "Could not load the library.\n{e}",
    "warn.libNoPatterns": "The library file has no readable patterns.{x}",
    "warn.libUnreadable": "\n{n} pattern(s) could not be read.",
    "lib.noteCheck": " (some items need checking)",
    "lib.noteOk": " (all checksums match)",
    "lib.head": (p) => `${p.file} (v${p.v}${p.by})\n${p.n} ${plural(p.n, "pattern", "patterns")}${p.memo}${p.rest}`,
    "lib.headOver": "\n{n} pattern(s) over the limit of {max} will not be loaded.",
    "ask.loadQ": "{head}\n\nLoad?",
    "lib.replaceOrAdd": "{head}\n\nThe current library has {n} pattern(s).\n• Replace: clear the current library and restore with the numbers it had when saved (cannot be undone)\n• Append: add from {name} onwards",
    "lib.replace": "Replace",
    "lib.append": "Append",
    "fallback": "* {n} pattern(s) had a {p}-pass color header but were not valid pass expansions, so they were loaded as 2 colors (1 pass)",
    "say.notUbox": "This does not look like U-BOX data (no leading SR)",
    "say.uboxEmpty": "No patterns could be read from the U-BOX data",
    "say.loadedMulti": "Loaded as background + {n} colors × {r} design rows",
    "say.truncated": "* Some patterns had truncated data",
    "say.pc10None": "Could not read any PC10 (.DAT) patterns",
    "say.pc10Bad": "{n} file(s) could not be read as .DAT",
    "say.pngTooBig": "The image is too large to export",
    "say.pngFail": "Could not export the image",
    "say.pngMachine": "Exported a 1 stitch = 1 px PNG (for AYAB / img2track)",
    "say.colorOff": "Color {i} becomes available with {c} or more colors",
    "say.penHelp": "Pen: stylus and mouse mark with one tap, a finger with a double tap (long press resets to background)",
    "say.editHelp": "Edit mode: selection only at first. Choose the pen (pencil) to draw (finger: double tap; stylus or mouse: one tap). Long-press a cell to reset it to background (color 0)",
    "say.deviceBye": "Disconnected by the M5 controller. Back to the pattern view",
    "pal.selPlace": "Select & Place",
    "pal.closeTip": "Close (reopen with the scissors icon in the toolbar)",
    "pal.sel": "Selection {w}×{h}",
    "pal.noSel": "No selection",
    "pal.fillSel": "Fill the selection",
    "pal.delSel": "Delete (reset to background)",
    "pal.tile": "Tile",
    "pal.deselect": "Deselect",
    "pal.lines": "Rows & sts",
    "pal.tgtSel": "Target: selection",
    "pal.tgtEdge": "Target: design edge",
    "pal.addUpSel": (p) => `Add ${p.n} ${plural(p.n, "row", "rows")} above the selected rows`,
    "pal.addUp": "Add 1 row above the top row",
    "pal.addUpBtn": "Row↑+",
    "pal.addDownSel": (p) => `Add ${p.n} ${plural(p.n, "row", "rows")} below the selected rows (row numbers above increase by ${p.n})`,
    "pal.addDown": "Add 1 row below the bottom row (existing row numbers increase by 1)",
    "pal.addDownBtn": "Row↓+",
    "pal.delRowsSel": (p) => `Delete the ${p.n} selected ${plural(p.n, "row", "rows")} (asks first)`,
    "pal.delRow": "Delete the top row (asks first)",
    "pal.delRowBtn": "Row−",
    "pal.addLeftSel": (p) => `Add ${p.n} ${plural(p.n, "stitch", "stitches")} left of the selection (stitch numbers to the right increase by ${p.n})`,
    "pal.addLeft": "Add 1 stitch at the left end (existing stitch numbers increase by 1)",
    "pal.addLeftBtn": "St←+",
    "pal.addRightSel": (p) => `Add ${p.n} ${plural(p.n, "stitch", "stitches")} right of the selection`,
    "pal.addRight": "Add 1 stitch at the right end",
    "pal.addRightBtn": "St→+",
    "pal.delStsSel": (p) => `Delete the ${p.n} selected ${plural(p.n, "stitch", "stitches")} (asks first)`,
    "pal.delSt": "Delete the rightmost stitch (asks first)",
    "pal.delStBtn": "St−",
    "pal.placing": "Placing — drag to move",
    "pal.noPlace": "Nothing placed",
    "pal.over": "Overflow {x} (expanded on Place)",
    "pal.overSts": "sts+{n}",
    "pal.overRows": "rows+{n}",
    "pal.place": "Place",
    "pal.cancel": "Cancel",
    "pv.title": "Preview",
    "pv.closeTip": "Close (reopen with the eye icon in the toolbar)",
    "pv.knitTip": "Toggle the knit-look view",
    "pv.knit": "Knit",
    "pv.repeatTip": "3×3 repeat view",
    "lib.titleN": "Library ({n})",
    "lib.closeTip": "Close (reopen with the toolbar icon)",
    "lib.fileTip": "Loaded/saved file: {name}",
    "lib.memoTip": "Library memo (edit it in \"Save library\")",
    "lib.empty1": "No patterns.",
    "lib.empty2": "Add some with \"Load patterns\" or \"Add current pattern\" in the menu.",
    "lib.new": " · new",
    "lib.noCopyBusy": "Cannot copy while sending",
    "lib.noLoadBusy": "Cannot open while sending",
    "lib.copyTip": "Copy this pattern onto the design (drag to position, then \"Place\" to paste)",
    "lib.openTip": "Open this pattern",
    "lib.open": "Open",
    "lib.noEdit": "Not available in edit mode",
    "lib.datTip": "Save this pattern as an SRDS set (SRDS.zip)",
    "lib.delTip": "Delete this pattern from the library",
    "lib.tagEditTip": "Edit the tags of this pattern",
    "lib.tagAdd": "Tags",
    "lib.tagFilterTip": "Filter by this tag (tap again to remove)",
    "lib.searchPh": "Search tags or numbers (e.g. #snow nor)",
    "lib.searchTip": "Press Search or Enter to filter. Words separated by spaces must all match. #tag matches a whole tag; a word without # matches part of a tag or the pattern number (ignoring case, full/half width and hiragana/katakana)",
    "lib.searchRun": "Search",
    "lib.searchRunTip": "Filter by the words in the search box (or press Enter)",
    "lib.fuzzy": "Fuzzy",
    "lib.fuzzyTip": "Fuzzy search: words without # also match tags with spelling variants (voiced marks, small kana, long vowels, spaces) and typos (1 for 3-5 characters, 2 for 6 or more; swapping two neighbours counts as 1). #tags and pattern numbers are always matched exactly",
    "lib.hitFuzzy": " ({n} fuzzy)",
    "lib.fuzzyHit": "fuzzy",
    "lib.fuzzyHitTip": "Matched by fuzzy search",
    "lib.bulkBtn": (p) => `Tag ${p.n}`,
    "lib.bulkTip": "Add or remove tags on the {n} pattern(s) shown",
    "lib.searchClear": "Clear search",
    "lib.hitN": "{h} / {n}",
    "lib.noHit": "No patterns match.",
    "lib.allTagsTip": "Tags used in the library (the number is how many patterns have it; tap to filter)",
    "tag.title": "Tags for {name}",
    "tag.label": "Tags",
    "tag.ph": "#nordic #snow #2colors",
    "tag.help": "Separate tags with spaces, commas or #. Up to {max} tags per pattern, {len} characters each. The leading # is optional. Tags are saved in the library file.",
    "tag.preview": "Tags to save",
    "tag.none": "(none)",
    "tag.over": "Tags beyond {max} ({n}) are left out",
    "tag.used": "Tags used in the library (tap to add)",
    "tag.renameTip": "Tap to rename (Enter to confirm, Esc to cancel; empty removes it)",
    "tag.removeTip": "Remove #{t}",
    "tag.chipHelp": "Tap a tag to rename it. × removes it.",
    "tag.clear": "Remove all",
    "tag.clearTip": "Remove all tags of this pattern (confirm with Save)",
    "say.tagsSet": "Set the tags of {name} to {tags}",
    "say.tagsCleared": "Removed the tags of {name}",
    "say.withTags": (p) => `, ${p.n} tagged`,
    "bulk.title": (p) => `Change tags of ${p.n} ${plural(p.n, "pattern", "patterns")}`,
    "bulk.scopeQ": (p) => `${p.n} ${plural(p.n, "pattern", "patterns")} found by "${p.q}"`,
    "bulk.scopeAll": (p) => `All ${p.n} ${plural(p.n, "pattern", "patterns")} in the library`,
    "bulk.range": " ({a} to {b})",
    "bulk.one": " ({a})",
    "bulk.add": "Add",
    "bulk.remove": "Remove",
    "bulk.rename": "Rename",
    "bulk.labelAdd": "Tags to add",
    "bulk.labelRemove": "Tags to remove",
    "bulk.labelFrom": "Tags to replace (before)",
    "bulk.labelTo": "New tag (after)",
    "bulk.toPh": "#nordic",
    "bulk.effRename": "The tags will be replaced on {c} of {n}",
    "bulk.runRename": "Replace on {c}",
    "say.bulkRename": "Replaced {tags} with {to} on {c} pattern(s){short}",
    "bulk.effAdd": "{c} of {n} will get the tags (tags already there are not repeated)",
    "bulk.effRemove": "The tags will be removed from {c} of {n}",
    "bulk.effNone": "No pattern would change",
    "bulk.effShort": " ({s} reach the limit of {max} tags and will not get all of them)",
    "bulk.usedRemove": "Tags on these patterns (tap to add)",
    "bulk.help": "Separate tags with spaces, commas or #. Added tags go after the current ones (up to {max} per pattern). Save the library afterwards.",
    "bulk.runAdd": "Add to {c}",
    "bulk.runRemove": "Remove from {c}",
    "say.bulkAdd": "Added {tags} to {c} pattern(s){short}",
    "say.bulkRemove": "Removed {tags} from {c} pattern(s)",
    "say.bulkNone": "No pattern changed",
    "say.bulkShort": " ({s} reached the limit of {max} tags)",
    "ctrl.tip1": "2 colors use 1 pass, so the control bits (buzzer and indicator bits) go on the color 1 pass (no choice needed)",
    "ctrl.tipN": "Choose the color pass for the buzzer and control bits (color 1 to {m}). Only that pass is shown, and tapping a control cell toggles its bit. The last pass ({p}) knits the background and cannot be chosen",
    "ctrl.opt1": "Color 1 (lace, slip)",
    "ctrl.optN": "Color {c} (pass {p})",
    "pal.title": "Palette",
    "pal.barHide": "Hide the color bar",
    "pal.barShow": "Show the color bar (or long-press a swatch)",
    "pal.colorBtn": "Color",
    "pal.bgTip": "Background (color 0) = eraser. Drawing with it erases the design",
    "pal.offTip": "Color {i} (outside the color count)",
    "pal.passTip": "Color {i} = pass {i}",
    "pal.bg0": "Background (color 0)",
    "pal.colorOf": "Display color of {c}",
    "pal.barClose": "Close the color bar",
    "pal.pickerTip": "Tap to open the color picker",
    "pal.replaceTip": "Replace this color number's cells with another color number",
    "pal.replace": "Replace…",
    "pal.clearNoBg": "Nothing to reset for the background itself",
    "pal.clearTip": "Reset all cells of this color number to the background",
    "pal.clear": "Reset all",
    "pal.millions": "Choose from 16.7 million colors",
    "pal.help": "To erase, choose the background (color 0). Long-press a swatch for the color bar; long-press a design cell to reset it",
    "hdr.sts": "Stitches",
    "hdr.rows": "Rows",
    "hdr.colors": "Colors",
    "hdr.colorsTip": "Number of colors (including the background). The minimum is 2 colors = 1 pass, which also covers slip, thread lace and lace. 3 or more colors use one pass per color; the last pass is the background pattern",
    "hdr.preset": "Preset",
    "preset.punch": "Punch card 24×60",
    "preset.motif": "Motif 40×50",
    "preset.creative": "Design card 60×150",
    "preset.pc": "PC10 200×400",
    "preset.max": "Max 240×1000",
    "hdr.newTip": "Clear the current pattern and start a new one with the stitches and rows values",
    "hdr.new": "New",
    "hdr.warnRows": (p) => `${p.n} ${plural(p.n, "row", "rows")} with warnings`,
    "tb.knitTip": "Machine control (send to the knitting machine over WebSocket)",
    "tb.knit": "Machine",
    "tb.editOnTip": "Edit mode (click to return to view mode)",
    "tb.editOffTip": "Enter edit mode (pencil)",
    "tb.editing": "Editing",
    "tb.edit": "Edit",
    "tb.select": "Select cells (range)",
    "tb.pen": "Pen (stylus/mouse: one tap, finger: double tap to mark; long press for background)",
    "tb.fill": "Fill",
    "tb.line": "Line",
    "tb.rect": "Rectangle",
    "tb.rectFillTip": "Toggle outline / filled",
    "tb.rectFill": "Fill",
    "tb.mirrorTip": "Draw symmetrically (mirror)",
    "tb.mirror": "Mirror",
    "tb.viewMode": "View mode — tap the pencil to edit",
    "tb.zoomOut": "Zoom out",
    "tb.zoomIn": "Zoom in",
    "tb.libWin": "Show/hide the library window",
    "tb.selPal": "Show/hide the Select & Place palette",
    "tb.preview": "Show/hide the preview",
    "tb.menu": "Menu",
    "tab.edit": "Pattern",
    "menu.busy": "Sending to the knitting machine. Pattern changes are blocked. Stop in the machine panel to make changes.",
    "menu.viewMode": "View mode. You can load and save patterns. To edit the design, switch to edit mode with the pencil button.",
    "menu.selectAll": "Select all",
    "menu.shift": "Shift (wraps around)",
    "menu.flipAll": "Flip all",
    "menu.swap": "Swap colors",
    "menu.swapRun": "Swap",
    "menu.check": "Check (machine constraints)",
    "menu.maxColorsRow": "Max colors per row",
    "menu.colorsUnit": "colors",
    "menu.maxFloat": "Max float length",
    "menu.stsUnit": "sts",
    "menu.view": "View",
    "menu.gauge": "Stitch aspect ratio (height/width)",
    "menu.libSection": "Library (SR format, {n} / {max})",
    "menu.libSave": "Save library (all data, JSON)",
    "menu.unsaved": " ● unsaved",
    "menu.libLoad": "Load library (all data, JSON)",
    "menu.uboxLoad": "Load U-BOX card (SR binary)",
    "menu.pc10Load": "Load PC10 patterns (.DAT, multiple)",
    "menu.srLoad": "Load patterns (SR text)",
    "menu.srSaveCur": "Save current pattern as SR text",
    "menu.pc10SaveAll": "Save all patterns for PC10 (SRDS.zip)",
    "menu.pc10SaveCur": "Save current pattern for PC10 (SRDS.zip, 1 pattern)",
    "menu.uboxSave": "Save all patterns as U-BOX card (SR binary)",
    "menu.srSaveAll": "Save all patterns as text (SR text)",
    "menu.addCur": "Add current pattern",
    "menu.unadded": " ● not added",
    "menu.entryColors": "  bg+{n}",
    "menu.delTip": "Delete from the library",
    "menu.openList": "Open the list in a window",
    "menu.file": "File",
    "menu.jsonSave": "Export JSON (current pattern)",
    "menu.jsonLoad": "Load JSON (current pattern)",
    "menu.chartPng": "Chart PNG (with numbers and grid)",
    "menu.machinePng": "Machine PNG (1 stitch = 1 px)",
    "menu.clearAll": "Clear all",
    "sw.openBar": "Open the color bar",
    "sw.replace": "Replace this color number →",
    "sw.clear": "Reset its cells to background",
    "sw.fixed": "* Color numbers are fixed (never removed or renumbered)",
    "sw.pickTarget": "Tap the replacement color",
    "gm.col": "Stitch {n}",
    "gm.row": "Row {n}",
    "gm.both": "Row {r} / stitch {c}",
    "gm.rowHead": "Row (horizontal)",
    "gm.rowAbove": "Add 1 row above",
    "gm.rowBelow": "Add 1 row below",
    "gm.rowDel": "Delete this row (row {n})",
    "gm.colHead": "Stitch (vertical)",
    "gm.colLeft": "Add 1 stitch to the left",
    "gm.colRight": "Add 1 stitch to the right",
    "gm.colDel": "Delete this stitch (stitch {n})",
    "save.title": "Save library ({n})",
    "save.name": "File name",
    "save.memo": "Memo",
    "save.memoOpt": " (optional, saved with the library)",
    "save.memoPh": "Notes for this library\n(yarn, needles, gauge, size, etc.)",
    "save.memoHelp": "The memo box is {c} full-width characters × {r} lines; longer text scrolls inside it. When loaded, the memo appears under the file name in the library window.",
    "save.help": "You can omit .json. The file goes to the browser's download folder. If a file with the same name exists, the browser may save it under another name, such as with (1).",
  },
};
let LANG = "ja";
const tmsg = (k, p) => ({ k, p });
const isMsg = (m) => !!m && typeof m === "object" && typeof m.k === "string";
/* 文の形(文字列 / tmsg / その配列)を、今の言語の文にする。配列はつなげる */
function trMsg(m) {
  if (Array.isArray(m)) return m.map(trMsg).join("");
  return isMsg(m) ? tr(m.k, m.p) : m;
}
function tr(key, p) {
  let v = (I18N[LANG] || I18N.ja)[key];
  if (v === undefined) v = I18N.ja[key];
  if (v === undefined) return key;
  if (p) {
    const q = {};
    for (const k in p) q[k] = isMsg(p[k]) || Array.isArray(p[k]) ? trMsg(p[k]) : p[k];
    p = q;
  }
  if (typeof v === "function") return v(p || {});
  return p ? v.replace(/\{(\w+)\}/g, (m, k) => (p[k] != null ? String(p[k]) : m)) : v;
}
function initLang() {
  try {
    const q = new URLSearchParams(window.location.search).get("lang");
    if (LANGS.includes(q)) return q;
  } catch (_) { /* window の無い環境 */ }
  try {
    const s = window.localStorage.getItem(LANG_KEY);
    if (LANGS.includes(s)) return s;
  } catch (_) { /* 保存領域を使えない環境 */ }
  try {
    const n = (navigator.languages && navigator.languages[0]) || navigator.language || "";
    return /^ja\b/i.test(n) ? "ja" : "en";
  } catch (_) { /* navigator の無い環境 */ }
  return "ja";
}
LANG = initLang();

/* ============================== utils ============================== */
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const DEFAULT_PALETTE = ["#FFFFFF", "#000000", "#C0392B", "#2E5FA3", "#E8C13F", "#3B8B5A", "#8B5A3B", "#9AA3AF"];
const MAX_S = 240, MAX_R = 1000, MAX_COLORS = 8; // 目数の上限240 = U-BOX/PC10の形式上限(8バイト×4ブロック)、段数の上限1000
/* パターン集に登録できる件数の上限。SRDS.IDX 自体は16384件まで持てるが、アプリ側は3000件で頭打ちにする。
   上限を超える読み込みは、超過ぶんを保存できない旨をダイアログで知らせてから切り捨てる。 */
const MAX_LIB = 3000;
/* 色数の上限8は形式側の制約に合わせたもの。色数フィールドは上位ニブル(1..15)、パス数は編成上8が現実的な上限で、
   既定パレットも8色。上限を8に揃えたことで、編集できるパターンは必ず多色(Nパス)として書き出せる
   (2値へ丸める経路が不要になる)。色番号が0..7に収まるので図案は1目1バイトで保持する。 */
/* 制御4bit（アプリ内部表現）。bit3=ブザー / bit2=a / bit1=b / bit0=c。指示記号は下位3bit(a,b,c)で決まる。
   この内部順はWSプロトコル(kcFrameRow ctrl, bit3=ブザー)・ファーム・描画・編集で統一している。
   ─ 注意 ─ U-BOX/PC10バイナリはニブルのビット順が内部と逆(機器 bit0=ブザー / bit1=下送り(段+) /
   bit2=上送り(段−) / bit3=…、実機確認済み)。そのため読み書きの境界(parseUBox/buildPC10)で nib4rev により
   ビット反転して整合させる。内部側・WS側の順は変更しないこと。 */
const CTRL_SYM = { 4: "<", 2: "＊", 6: "{", 1: ">", 3: "}" };
/* 制御マスの塗り色。指示記号(a/b/c)はそのパスの色、ブザーは色ではなく機器の動作なので常に橙。
   2色パターンは1デザイン段=1パスなので、その色(既定では色番号1の黒)一色になる。 */
const BUZZ_COLOR = "#E8801A";
/* 長押しと判定する時間(ms)。段番号・目番号ガターの挿入/削除メニューと、
   パターンのマスを地色(色0)へ戻す操作で共通に使う。 */
/* SRDS一式(索引 + .DAT)を入れる ZIP のファイル名。書き出しは常にこの名前で、日付は付けない。
   以前は SRDS + 書き出した日付(SRDS20260918.zip)としていたが、日付ごとに別名のZIPが増えて
   どれをカードへ入れたのか分からなくなり混乱のもとになったため固定にした。
   同じ名前のファイルがすでにあるときは、ブラウザが「SRDS (1).zip」などの別名を付ける(上書きはしない)。 */
const SRDS_ZIP_NAME = "SRDS.zip";
const LONGPRESS_MS = 500;
/* ペンツールでマークするときのタップの扱い。入力の種類(PointerEvent.pointerType)で分ける。
   ・タッチペン("pen")とマウス("mouse")は1タップでマークする。ペン先やクリックは意図した操作だけなので、
     ダブルタップにしても誤マークは減らず、逆にペン先のわずかなずれでダブルタップが外れて描けなくなるため。
   ・指("touch")はダブルタップでマークする。タブレットで手やそで、ペンを持ち替える指が触れても
     マークされないようにするため、指の1タップ目では描かない。
   DBLTAP_TYPES に入っている種類だけがダブルタップを要する("pen" を足せばタッチペンもダブルタップになる)。
   導電ゴムのペン先など、ブラウザが指と区別できないペンは "touch" になるので、ダブルタップ側で扱う。
   DBLTAP_MS は1タップ目を押してから2タップ目を押すまでの時間の上限。
   2タップ目は「1タップ目と同じマス」か「1タップ目の押下位置から DBLTAP_SLOP(画面px)以内」なら同じ場所とみなし、
   マークは1タップ目のマスに付ける。マス境界をまたいで数pxずれただけで外れないよう、同じマスは必須にしない。 */
const DBLTAP_TYPES = ["touch"];
const DBLTAP_MS = 500;
const DBLTAP_SLOP = 24;
/* 画面に出す版表記。4形式(.tsx / .jsx / _cdn.html / _offline.html)のどれを開いているのか、
   また古いファイルが残っていないかを画面で見分けるために出す。機能を変えたら必ず更新する。 */
const APP_REV = "rev.78";
/* 版の日付。APP_REV と一緒に更新する(ヘッダーの版表示のツールチップに出す) */
const APP_DATE = "2026-12-14";
const ctrlSymbol = (nib) => CTRL_SYM[(nib || 0) & 7] || "";
/* 4bitニブルのビット順を反転(bit0<->bit3, bit1<->bit2)。U-BOX/PC10バイナリ<->内部表現の変換に使う。 */
const nib4rev = (n) => (((n & 1) << 3) | ((n & 2) << 1) | ((n & 4) >> 1) | ((n & 8) >> 3)) & 0xf;
/* 1バイトのビット並びを反転(bit0<->bit7,…)。PC10は各バイトのビット並びがU-BOXと逆(MSB→LSB)。 */
const bitrev8 = (b) => { b = ((b & 0xf0) >> 4) | ((b & 0x0f) << 4); b = ((b & 0xcc) >> 2) | ((b & 0x33) << 2); return (((b & 0xaa) >> 1) | ((b & 0x55) << 1)) & 0xff; };

/* ===== パターン集エントリの表現 =====
   エントリは常に { s, r, grid, palette, colors, control, passControl } で持つ。
   grid は1目=色番号(パレット添字)、palette は色番号→表示色、colors は地色を除く色数 c(1..7)。
   色番号0が地色、1..c が色1..色c。パス数は passCount(c) で、2色(c=1)は1パス(非選針がそのまま地色)、
   3色以上(c>=2)は c+1 パス。パス p(p<=c)は色番号 p の目を、最終パスは地色(色0)の目を選針する。
   地色のみ(0x00)は平編みで柄そのものが要らないので、c の下限は1。
   2値の図案行(. と X)は保持せず、必要なとき gridLines で導出する(SRテキスト書き出し・1パスの選針データ)。 */
/* 行は Uint8Array。TypedArray の map は数値しか返せないため、文字列化はループで行う。 */
const gridLines = (g) => g.map((row) => {
  let out = "";
  for (let i = 0; i < row.length; i++) out += row[i] ? "X" : ".";
  return out;
});
const linesGrid = (lines, s) =>
  lines.map((ln) => Uint8Array.from({ length: s }, (_, i) => (ln[i] === "X" ? 1 : 0)));
/* パレットは常に MAX_COLORS(8) スロット固定。添字がそのまま色番号で、0=地色 / 1..7=色1..色7。
   色数を変えてもスロットは増減しない(色番号が動くと図案の意味が変わるため)。各スロットの
   表示色は任意の24bit色に変更できる。 */
const padPalette = (p) => {
  const out = Array.isArray(p) ? p.slice(0, MAX_COLORS) : [];
  for (let i = out.length; i < MAX_COLORS; i++) out.push(DEFAULT_PALETTE[i]);
  return out.map((h) => (/^#[0-9a-fA-F]{6}$/.test(h || "") ? h : DEFAULT_PALETTE[0]));
};
const entryPalette = () => DEFAULT_PALETTE.slice();
/* #RGB / #RRGGBB / 先頭#なし を #RRGGBB へ正規化する。不正なら null。 */
const normHex = (v) => {
  let t = String(v == null ? "" : v).trim();
  if (t && t[0] !== "#") t = "#" + t;
  if (/^#[0-9a-fA-F]{3}$/.test(t)) t = "#" + t[1] + t[1] + t[2] + t[2] + t[3] + t[3];
  return /^#[0-9a-fA-F]{6}$/.test(t) ? t.toUpperCase() : null;
};
/* 図案で使われている最大の色番号。地色(0)しかなければ0。必要な色数 c の下限になる(パス数は passCount(c))。
   commit のたびに呼ぶので、イテレータを使わず添字で回す。 */
const maxColorNo = (grid) => {
  let m = 0;
  for (const row of grid || []) for (let i = 0; i < row.length; i++) if (row[i] > m) m = row[i];
  return m;
};
/* 2値の図案行からエントリを作る(SRテキスト読込・単色バイナリ読込の共通経路) */
const linesEntry = (s, lines, control) => ({
  s, r: lines.length, grid: linesGrid(lines, s), palette: entryPalette(),
  colors: 1, control: control || new Array(lines.length).fill(0),
});

/* 図案は「行の配列」で、各行は Uint8Array(1目=1バイト=色番号0..7)。
   数値配列より複製が速くメモリも少ないため、undo履歴(最大50件 × 240目 × 1000段)が軽くなる。
   行は添字アクセス・slice・reverse・some・for-of がそのまま使えるが、
   map は数値しか返せない点だけ注意する(文字列化は gridLines のようにループで書く)。 */
const mkGrid = (rows, cols, fill = 0) =>
  Array.from({ length: rows }, () => new Uint8Array(cols).fill(fill));
const cloneGrid = (g) => g.map((r) => r.slice());

function hexToRgb(hex) {
  const h = hex.replace("#", "");
  return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) };
}
function shade(hex, amt) {
  const { r, g, b } = hexToRgb(hex);
  const f = amt < 0 ? (v) => v * (1 + amt) : (v) => v + (255 - v) * amt;
  return `rgb(${Math.round(f(r))},${Math.round(f(g))},${Math.round(f(b))})`;
}
/* 背景色 hex の上に置く文字色。黒地なら白、明るい地なら黒。 */
const fgOn = (hex) => (luminance(hex) > 0.55 ? "#1d1d1d" : "#ffffff");
function luminance(hex) {
  const { r, g, b } = hexToRgb(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

/* 編み目(メリヤス)風レンダリング: 塗り + 陰V + 光V */
function drawKnitCell(ctx, x, y, w, h, hex) {
  ctx.fillStyle = hex;
  ctx.fillRect(x, y, w + 0.7, h + 0.7);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = shade(hex, -0.4);
  ctx.lineWidth = Math.max(0.7, w * 0.13);
  ctx.beginPath();
  ctx.moveTo(x - w * 0.02, y + h * 0.1);
  ctx.lineTo(x + w * 0.5, y + h * 0.98);
  ctx.lineTo(x + w * 1.02, y + h * 0.1);
  ctx.stroke();
  ctx.strokeStyle = shade(hex, 0.2);
  ctx.lineWidth = Math.max(0.7, w * 0.16);
  ctx.beginPath();
  ctx.moveTo(x + w * 0.12, y - h * 0.04);
  ctx.lineTo(x + w * 0.5, y + h * 0.68);
  ctx.lineTo(x + w * 0.88, y - h * 0.04);
  ctx.stroke();
}

/* ---------- region transforms (cells: number[][] h×w) ---------- */
const extractCells = (grid, sel) => {
  const out = [];
  for (let r = 0; r < sel.h; r++) {
    const row = new Uint8Array(sel.w);
    for (let c = 0; c < sel.w; c++) row[c] = grid[sel.y + r][sel.x + c];
    out.push(row);
  }
  return out;
};
const flipCellsH = (cells) => cells.map((row) => row.slice().reverse());
const flipCellsV = (cells) => cells.slice().reverse();
const rotCellsCW = (cells) => {
  const h = cells.length, w = cells[0].length;
  const out = mkGrid(w, h);
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) out[c][h - 1 - r] = cells[r][c];
  return out;
};
/* write cells at (x,y); returns true if clipped */
function stampCells(grid, cells, x, y) {
  const R = grid.length, S = grid[0].length;
  let clipped = false;
  for (let r = 0; r < cells.length; r++)
    for (let c = 0; c < cells[0].length; c++) {
      const gy = y + r, gx = x + c;
      if (gy < 0 || gy >= R || gx < 0 || gx >= S) { clipped = true; continue; }
      grid[gy][gx] = cells[r][c];
    }
  return clipped;
}
function fillRegion(grid, sel, color) {
  for (let r = sel.y; r < sel.y + sel.h; r++)
    for (let c = sel.x; c < sel.x + sel.w; c++) grid[r][c] = color;
}
function bresenham(x0, y0, x1, y1, fn) {
  const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  for (;;) {
    fn(x0, y0);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x0 += sx; }
    if (e2 < dx) { err += dx; y0 += sy; }
  }
}
function floodFill(grid, x, y, color) {
  const R = grid.length, S = grid[0].length;
  const target = grid[y][x];
  if (target === color) return;
  const stack = [[x, y]];
  while (stack.length) {
    const [cx, cy] = stack.pop();
    if (cx < 0 || cx >= S || cy < 0 || cy >= R || grid[cy][cx] !== target) continue;
    grid[cy][cx] = color;
    stack.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
  }
}
/* SR形式テキストの解析: "SR#####" / "目数,段数" / .とXの行×段数。複数パターン対応。
   段順: ファイルは最下段(段1)が先頭行。U-BOXバイナリ(先頭ブロック=最下段)と同じ向きである。
   内部表現は grid[0]=最上段なので、読み込み時に段順を反転して取り込む(書き出し側 exportSRText も対で反転)。 */
function parseSRText(text) {
  const raw = String(text).split(/\r?\n/);
  const entries = [];
  let i = 0;
  while (i < raw.length) {
    const ln = raw[i].trim();
    if (/^SR\d+$/i.test(ln)) {
      let j = i + 1;
      while (j < raw.length && !raw[j].trim()) j++;
      const m = (raw[j] || "").trim().match(/^(\d+)\s*[,、]\s*(\d+)$/);
      if (m) {
        const s = clamp(parseInt(m[1], 10), 1, MAX_S);
        const r = clamp(parseInt(m[2], 10), 1, MAX_R);
        j++;
        const body = [];
        while (j < raw.length && body.length < r) {
          const t = raw[j].trim();
          if (/^SR\d+$/i.test(t)) break;
          if (t && /^[.Xx]+$/.test(t)) body.push(t);
          j++;
        }
        const lines = [];
        for (let k = 0; k < r; k++) {
          lines.push((body[k] || "").padEnd(s, ".").slice(0, s).replace(/x/g, "X").replace(/[^.X]/g, "."));
        }
        lines.reverse();                 // 先頭行=最下段 → 内部表現(index0=最上段)へ
        entries.push(linesEntry(s, lines));
        i = j;
        continue;
      }
    }
    i++;
  }
  /* ヘッダーなしの素の図案( . と X の行のみ)にも寛容に対応 */
  if (!entries.length) {
    const body = raw.map((l) => l.trim()).filter((l) => l && /^[.Xx]+$/.test(l));
    if (body.length) {
      const s = clamp(Math.max(...body.map((l) => l.length)), 1, MAX_S);
      const r = clamp(body.length, 1, MAX_R);
      /* ヘッダーなしでも段順の規約は同じ(先頭行=最下段)なので反転して取り込む */
      entries.push(linesEntry(s, body.slice(0, r).map((l) => l.padEnd(s, ".").slice(0, s).replace(/x/g, "X")).reverse()));
    }
  }
  return entries;
}

/* ============================== 多色編み(Pパス展開) ==============================
   U-BOX / PC10 とも、多色パターンは1デザイン段を P段(パス1..P)へ展開して格納する。
   色数フィールド(実機確認済み 2026-09): U-BOX = パターンブロック +1 / PC10 = 0x000D。
   いずれも「セパレータ」ではなく、上位ニブルがパス数 P を表す。
     0x10 = 1パス(=2色) / 0x30 = 3パス(=3色) / 0x40 = 4パス(=4色)
   0x00(地色のみ)は平編みで柄そのものが要らないため、パターンとして存在しない。書き出しでも作らない。
   すべり目・スレッド・レース編みは糸としては1色だが柄(選針データ)を持つので、2色編み(1パス)として扱う。
   したがって最小は1パスで、色数フィールドは必ず 0x10 以上になる。
   ─ n色編み = nパス ─ 総色数がそのままパス数になる。最後のパスは地色(色0)の柄で、他のどのパスにも
   選ばれなかった目がそこで選針される。つまり最終パスの柄は自動的に決まり、ユーザーが描くものではない。
   例外は2色で、非選針がそのまま地色になるため地色ぶんのパスが要らず 1パス で足りる。
   したがって 2パス の多色は存在しない(パス数は 1 → 3 → 4 → 5 … と飛ぶ)。
   パス p(p<P)は色番号 p の目だけを選針し、パス P は色番号0(地色)の目を選針する。
   ─ 色と制御4bitは別物 ─ どのパスかは「段位置 mod P」で決まる。パス数Pは色数フィールドから読む。
   制御4bitは色の識別には使わない。PASS_MARK はパスごとに機器が期待する指示記号であって色番号ではなく、
   読み込みの判定にも使わない(判定は排他のみ)。したがって指示記号が未確認の4色以上でも
   展開・畳み込みは成立する。実機確認済みの指示記号は3パスまで(4 / 2 / 6 = 付録B の < / ＊ / {)。
   デザイン段の制御4bit(doc.control)は第1パスの制御そのもので、読み込みでも指示記号のビットを落とさず復元する。 */
const PASS_MARK = [4, 2, 6];            // パスごとの指示記号(実機確認済みは3パスまで。以降は0を書く)
const MAX_COLOR_NO = MAX_COLORS - 1;    // 色番号の上限 = 地色を除く色数の上限(色1..色7)
const MAX_PASS = MAX_COLORS;            // パス数の上限。n色編み = nパスなので最大8パス
const passMark = (p) => PASS_MARK[p - 1] || 0;  // p は1起点のパス番号
/* 多色の色1パスで指示記号 a(<、passMark(1))を「外した」印。デザイン段の制御 control[r] の bit4 に置く。
   ユーザーが編集画面でその段の aビットを外したときだけこの印を立て、aビット(bit2)も下ろす。印は画面の表示だけに効く。
   編み機への転送と U-BOX・PC10 への書き出しは、印に関係なく多色の色1パスに必ず a を付けて出す(機器が期待する値)。
   印の無い段は表示でも a を出すので、この印を知らない版で作った図案・ファイルもそのまま同じ結果になる。
   2色(1パス)では印を見ない(下位4bitがそのまま制御)。 */
const CTRL_A_OFF = 0x10;
/* ─ 多色編みのパス数 ─ (c = 地色を除く色数。総色数は c+1)
   ・2色(c=1) は 1パス。選針が色1、非選針が地色となり、地色ぶんの柄データは要らない。
   ・3色以上(c>=2) は 総色数ぶん、すなわち c+1 パス。最後のパスは地色(色0)の柄で、
     他のどのパスにも選ばれなかった目がそのまま選針になる(＝自動的に決まる)。
   ・したがって 2パス の多色は存在しない。1 → 3 → 4 → … と飛ぶ。
   色数フィールド(上位ニブル)にはこのパス数を書く。0x10=2色 / 0x30=3色 / 0x40=4色(0x00 と 0x20 は現れない)。 */
const passCount = (c) => (c <= 1 ? 1 : c + 1);
/* パス pno(1起点) が担当する色番号。最終パスは地色(色0)。 */
const passColorNo = (pno, P) => (P >= 2 && pno === P ? 0 : pno);
/* 色数の表示名(画面上部の「色数」の選択肢と同じ)。c は地色を除いた色数(doc.colors / entry.colors) */
const colorCountLabel = (c) => (c <= 1 ? tr("colors.label1") : tr("colors.labelN", { total: c + 1, passes: passCount(c) }));
/* パターン集のパターンと貼り先の色数(色パス数)が違うときの警告文。色数が違うとパスの数と割り当てが変わり、
   貼った部分が意図どおりに編めないので、先に貼り先の色数を合わせてもらう(自動では変えない)。 */
const colorMismatchMsg = (label, ec, dc, when) =>
  tr("mismatch.head", { label, src: colorCountLabel(ec), dst: colorCountLabel(dc) })
  + tr(when === "confirm" ? "mismatch.confirm" : when === "paste" ? "mismatch.paste" : "mismatch.copy", { src: colorCountLabel(ec) });
/* Nパス展開後の段数上限。MAX_R(1000)は「デザイン段」の上限なので、バイナリ上の段数は
   その N 倍まで許す。ここを MAX_R のままにすると、例えば400段の3色パターン(=1200段)が
   書き出しで1000段に切り詰められ、読み込みでは段数がNで割り切れず単色として誤読される。
   段数フィールドは2バイトなので、上限(1000×8=8000)は形式側にも収まる。 */
const maxTxRows = (P) => MAX_R * clamp(P || 1, 1, MAX_PASS);
/* デザイン段 r のパス pno に出す制御4bit(n = パス数)。編集画面の表示・バイナリ書き出し(entryPasses)・
   編み機への転送はすべてこの関数の値を使い、計算を1か所に限る。
   ・第1パス(1パスの図案ではその段そのもの)は control[r] だけが正。多色では指示記号 <(passMark(1)=4)を重ねる。
     passControl[r][0] は読み込み時に control[r] と同じ値が入るが参照しない。両方を OR すると、編集で control だけが
     変わったときに古いビットが残り、表示・転送とファイルが食い違う(ブザーを消しても消えなかった不具合)。
     asShown(編集画面の表示)のときだけ、control[r] に CTRL_A_OFF の印がある段は a を重ねない(ユーザーが a を外した段)。
     転送・書き出し(asShown なし)は印に関係なく a を重ねる。
   ・第2パス以降は passControl[r][pno-1] があればそれを、無ければそのパスの指示記号を出す。 */
function passControlOf(control, passControl, r, pno, n, asShown = false) {
  const raw = (control || [])[r] || 0, own = raw & 0xf;
  if (n < 2) return own;
  if (pno === 1) return ((own & ~passMark(1)) | (asShown && (raw & CTRL_A_OFF) ? 0 : passMark(1))) & 0xf;
  const a = (passControl || [])[r];
  return ((a && a[pno - 1] != null) ? a[pno - 1] : passMark(pno)) & 0xf;
}
/* 色数バイトを作る(上位ニブル=パス数P、下位ニブルは0)。最小は 0x10(2色=1パス)で、3色は 0x30。
   地色のみの 0x00 は平編み＝柄が不要なので書き出さない。 */
const colorNibble = (P) => ((clamp(P || 1, 1, 0xf) & 0xf) << 4);

/* エントリをバイナリ書き出し用の段列へ展開する。戻り値は { passes, lines, control }。
   多色(色数 c>=2 → P=c+1 パス)は 1デザイン段 → Pパス段。段1(最下段)から パス1..P の順に並べ、
   最後に内部表現(index0=最上段)へ戻す。1パス(2色)は段の並びがそのまま図案。
   制御4bitは passControlOf で求める(編集画面の表示・編み機への転送と同じ値)。 */
function entryPasses(e) {
  /* 色数の下限は1(=2色)。地色のみ(0)は平編みでパターンが要らないため、この経路には来ない。
     すべり目・スレッド・レースのような1色の柄も2色編みとして1パスで書き出す。 */
  const c = clamp(e.colors || 1, 1, MAX_COLOR_NO);
  const P = passCount(c);
  /* 1パス(=2色)は1デザイン段=1段。地色(0)以外が選針になる。 */
  if (P < 2) return { passes: 1, lines: gridLines(e.grid), control: e.grid.map((_, g) => passControlOf(e.control, e.passControl, g, 1, 1)) };
  const lines = [], control = [];
  for (let g = e.grid.length - 1; g >= 0; g--) {          // 内部 index0=最上段 → 最下段から走査
    for (let p = 1; p <= P; p++) {
      const want = passColorNo(p, P);                     // 最終パスは地色(色0)の柄
      let line = "";
      for (let col = 0; col < e.s; col++) line += (e.grid[g][col] === want ? "X" : ".");
      const nib = passControlOf(e.control, e.passControl, g, p, P);   // 転送と同じ計算(多色の色1パスは必ず a あり)
      lines.push(line); control.push(nib & 0xf);
    }
  }
  lines.reverse(); control.reverse();                     // 内部表現(index0=最上段)へ
  return { passes: P, lines, control };
}
/* 段列が N パス展開かを判定する。次を満たすこと:
     ・段数が N で割り切れる
     ・各デザイン段のN段で、どの目も高々1パスしか選針されない(排他)
   どのパスにも選ばれない目は地色(色番号0)なので、完全被覆は条件にしない。
   制御4bitも判定に使わない(色とは別物)。どのパスかは段位置で決まり、Nは色数フィールドから与える。 */
function isNPassExpanded(lines, s, n) {
  const r = lines.length;
  if (!(n >= 2) || n > MAX_PASS || r < n || r % n) return false;
  const upL = lines.slice().reverse();                    // index0 = 段1(最下段)
  for (let g = 0; g * n < r; g++) {
    for (let col = 0; col < s; col++) {
      let hit = 0;
      for (let p = 0; p < n; p++) if (upL[g * n + p][col] === "X") hit++;
      if (hit > 1) return false;                          // 複数パスで重複 → Nパス展開ではない
    }
  }
  return true;
}
/* パス数(=色数)を確定する。色数フィールドの値を正とし、選針データがNパス展開として
   成り立つことだけを確認する。成り立たなければ 1(単色=展開なし)として扱う。
   値を推測しないので、市松模様のように偶然「排他かつ被覆」になる単色パターンを誤検出しない。 */
function detectPassCount(lines, s, headerN) {
  return isNPassExpanded(lines, s, headerN) ? headerN : 1;
}
/* デザイン段の制御4bitは「色番号1のパス(=第1パス)の制御4bit」とする。指示記号のビットも落とさず
   そのまま採る(機器が第1パスへ出す指示そのものなので、編集画面にも同じものを見せる)。 */
function designControls(control, n) {
  const up = control.slice().reverse(), out = [];
  for (let g = 0; g * n < up.length; g++) out.push((up[g * n] || 0) & 0xf);
  return out.reverse();
}
/* 各パスの制御4bitをデザイン段ごとの配列にして残す(passControl[段][パス-1])。
   第2パス以降にも指示記号やブザーが入っていることがあり、表示と書き戻しで失わないために保持する。 */
function passControls(control, n) {
  const up = control.slice().reverse(), out = [];
  for (let g = 0; g * n < up.length; g++) {
    const a = [];
    for (let p = 0; p < n; p++) a.push((up[g * n + p] || 0) & 0xf);
    out.push(a);
  }
  return out.reverse();
}
/* Pパス展開の段列を、1デザイン段=1行の色番号グリッドへ畳み込む。
   パスp(1起点、p<P)で選針された目 → 色番号 p。最終パスPは地色(色0)の柄なので読み飛ばす
   (そこで選針されている目は、どの色のパスにも入らないので自然に0になる)。 */
function collapsePasses(lines, s, P) {
  const upL = lines.slice().reverse();                    // index0 = 段1(最下段)
  const out = [];
  for (let g = 0; g * P < upL.length; g++) {
    const row = new Uint8Array(s);
    for (let col = 0; col < s; col++) {
      for (let p = 1; p < P; p++) if (upL[g * P + p - 1][col] === "X") { row[col] = p; break; }
    }
    out.push(row);
  }
  return out.reverse();                                   // 内部表現(index0=最上段)へ
}
/* バイナリから読んだ段列をパターン集エントリへ。単色・多色とも grid / palette / colors で返す。 */
function binToEntry(o) {
  const s = o.s, lines = o.lines, control = o.control, truncated = !!o.truncated;
  const headerN = o.headerColors | 0;
  const P = detectPassCount(lines, s, headerN);
  /* 1パス以下は段の並びがそのまま図案。柄を持つ以上どれも2色編み(colors=1)として扱う。
     色数フィールドが2パス以上なのに展開として成り立たなかったときは、元のパス数を passFallback に残して
     読み込み側で知らせる(黙って2色へ落とさない)。 */
  if (P < 2) return { ...linesEntry(s, lines, control), colors: 1, truncated, ...(headerN >= 2 ? { passFallback: headerN } : {}) };
  /* Pパスのうち最後は地色ぶん。図案が持つ色は地色を除いて P−1 色(=総色数 P)。 */
  const grid = collapsePasses(lines, s, P);
  return {
    s, r: grid.length, grid, colors: clamp(P - 1, 1, MAX_COLOR_NO), palette: entryPalette(),
    control: designControls(control, P),
    passControl: passControls(control, P),
    truncated,
  };
}

/* U-BOXメモリカードのバイナリを生成する(parseUBox の対)。
   ヘッダー7バイト + パターンブロック(4バイト + 段数×rowBytes)を収録数ぶん連結する。
   図案ビットは連続パッキング(目i = byte(i>>3) の bit(i&7)、LSB→MSB)、制御4bitは各段の
   行末バイト上位ニブルへ nib4rev で反転して格納する。いずれも parseUBox と同一の規約。
   段順はバイナリ先頭ブロックが最下段(段1)なので、内部表現(index0=最上段)から反転して書く。 */
const UBOX_MAX = 256;   // U-BOXカード1枚の収録上限。0x06 が「収録パターン数 − 1」の1バイトのため
function buildUBox(entries) {
  const list = entries.slice(0, UBOX_MAX);   // 超えるぶんは呼び出し側(exportUBox)で確認してから渡す
  if (!list.length) return new Uint8Array(0);
  const blocks = list.map((e) => {
    /* 多色エントリはここでNパス段へ展開する。段数は展開後の段数になる。 */
    const pl = entryPasses(e);
    const s = clamp(e.s, 1, MAX_S), r = clamp(pl.lines.length, 1, maxTxRows(pl.passes));
    const rowBytes = clamp(Math.ceil(s / 60), 1, 4) * 8;
    /* 段数ぶんに揃えてから反転する。長さの異なる配列を先に反転すると段と制御がずれる */
    const lines = Array.from({ length: r }, (_, y) => (pl.lines[y] || "").padEnd(s, ".")).reverse();
    const ctrl = Array.from({ length: r }, (_, y) => ((pl.control || [])[y] || 0) & 0xf).reverse();
    const out = new Uint8Array(4 + r * rowBytes);
    out[0] = s - 1;            // 編み目数 − 1
    out[1] = colorNibble(pl.passes); // 上位ニブル=パス数。2色=0x10 / 3色=0x30 / 4色=0x40
    out[2] = r & 0xff;         // 段数(リトルエンディアン)
    out[3] = (r >> 8) & 0xff;
    for (let y = 0; y < r; y++) {
      const base = 4 + y * rowBytes, line = lines[y];
      for (let col = 0; col < s; col++) {
        if (line[col] === "X") out[base + (col >> 3)] |= 1 << (col & 7);
      }
      out[base + rowBytes - 1] |= (nib4rev(ctrl[y]) & 0xf) << 4;
    }
    return out;
  });
  const total = 7 + blocks.reduce((a, b) => a + b.length, 0);
  const buf = new Uint8Array(total);
  /* 識別子 "SR" + 0x1F。0x03 変更不可 / 0x04 予備 / 0x05 コピー不可 は実カードの通常値に倣う */
  buf[0] = 0x53; buf[1] = 0x52; buf[2] = 0x1f;
  buf[3] = 0x00; buf[4] = 0x00; buf[5] = 0xff;
  buf[6] = list.length - 1;  // 収録パターン数 − 1
  let p = 7;
  for (const b of blocks) { buf.set(b, p); p += b.length; }
  return buf;
}

/* U-BOXメモリカードのバイナリを解析してエントリ(binToEntry)の配列に変換する。
   仕様(要約):
   [ヘッダー7バイト] byte0..2 = "SR"+0x1f(通常 0x53,0x52,0x1f) / byte3 変更不可フラグ /
     byte4 予備 / byte5 コピー不可(0xff) / byte6 = 収録パターン数-1
   [パターンブロック(byte7以降)] を byte6+1 個ぶん連結:
     +0: 編み目数-1 / +1: 多色編みの色数(上位ニブル=パス数。0x10=2色1パス/0x30=3色3パス/0x40=4色4パス) /
     +2..+3: 段数(2byteリトルエンディアン) /
     +4以降: 図案データ。1行 = 8バイト×(ceil(目数/60)ブロック)、最大4ブロック(=240目)。
   ビットは段のバイト列を通した連番で、目i = byte(i>>3) の bit(i&7)(各バイトLSB→MSB)。
   1=マークする(X)、0=マークしない(.)。8バイト=64bitに対し1ブロック60目なので、
   60目を超える段では2ブロック目の先頭が1ブロック目のbyte7上位ニブルから続く
   (ブロック境界でビット位置を戻さない)。制御4bitは段の最終バイトの上位ニブル。
   段の並びは先頭ブロック=最下段(段1)、目の並びは bit0=左端(目1)。SRテキストと同じ向き。 */
function parseUBox(buffer) {
  const b = new Uint8Array(buffer);
  /* ヘッダー先頭の "SR"(0x53,0x52) を形式判定に使う */
  if (b.length < 7 || b[0] !== 0x53 || b[1] !== 0x52) return { magic: false, entries: [], truncated: false };
  const count = b[6] + 1; // 収録パターン数 = byte6 + 1
  const entries = [];
  let truncated = false;
  let p = 7; // 最初のパターンブロックの先頭
  for (let n = 0; n < count; n++) {
    if (p + 4 > b.length) { truncated = true; break; } // ブロックヘッダーが足りない
    const stitches = b[p] + 1;                    // 編み目数 = byte + 1
    const headerColors = (b[p + 1] >> 4) & 0xf;    // +1 = 多色編みの色数(上位ニブル=パス数)
    const rows = b[p + 2] | (b[p + 3] << 8);       // 段数(リトルエンディアン)
    p += 4;
    const blocksPerRow = clamp(Math.ceil(stitches / 60), 1, 4); // 1行あたりのブロック数(最大4)
    const rowBytes = blocksPerRow * 8;
    const s = clamp(stitches, 1, MAX_S);
    /* 段数は展開後の値。色数Nのぶんだけ上限を引き上げる(デザイン段としては MAX_R に収まる) */
    const rMax = clamp(rows, 1, maxTxRows(headerColors));
    const lines = [];
    const control = [];
    for (let r = 0; r < rMax; r++) {
      const rowBase = p + r * rowBytes;
      if (rowBase + rowBytes > b.length) { truncated = true; break; } // データが途中で終了
      let line = "";
      for (let col = 0; col < s; col++) {
        /* 目のビットは行のバイト列を通した連番で並ぶ(連続パッキング)。目i = byte(i>>3) の bit(i&7)、LSB→MSB。
           ブロック境界(60目)でビット位置を戻さない。8バイト=64bitのうち60目を超えるぶんはbyte7上位ニブル→次バイトへ連続。
           制御4bitは行末バイト(rowBytes-1)の上位ニブル。
           ※実機確認済み(2026-09): 60目超のU-BOX SRバイナリが正しく表示。ブロック単位インデックスは4目ずれを生むため使用しないこと。 */
        const on = (b[rowBase + (col >> 3)] >> (col & 7)) & 1;
        line += on ? "X" : ".";
      }
      lines.push(line);
      /* 制御4bit = その段の最終バイトの上位ニブル(=最終ブロックのbyte7上位ニブル)。
         U-BOXはニブルのビット順が内部表現と逆(機器 bit0=ブザー…)なので nib4rev で反転して取り込む。 */
      const lastByte7 = b[rowBase + rowBytes - 1] || 0;
      control.push(nib4rev((lastByte7 >> 4) & 0xf));
    }
    /* パターン表示は最下段=1段目=バイナリ先頭ブロック。内部 grid は上端=index0 の規約なので、
       先頭ブロックが最下段(=末尾index)に来るよう段順を反転して格納する(実機の段順に一致)。 */
    lines.reverse(); control.reverse();
    p += rows * rowBytes; // 次のパターンへ(クランプ前の実データ長で進める)
    /* 多色(Nパス展開)なら色番号グリッドへ畳み込む。単色はそのまま */
    if (lines.length) entries.push(binToEntry({ s, lines, control, headerColors }));
  }
  return { magic: true, entries, truncated };
}

/* 複数ファイルを1つのZIPにまとめる(無圧縮=storedのみ)。
   ブラウザは連続したダウンロードを抑止することがあるため、まとめて1回で受け取れる経路を用意する。
   ファイル名はASCIIのみを想定(SRDS.IDX / SR00000.DAT)。 */
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function buildZip(files) {
  const enc = (s) => Uint8Array.from(s, (ch) => ch.charCodeAt(0) & 0xff);
  const locals = [], centrals = [];
  let offset = 0;
  for (const [bin, name] of files) {
    const nm = enc(name), crc = crc32(bin), size = bin.length;
    const lh = new Uint8Array(30 + nm.length);
    const lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034b50, true);   // ローカルヘッダ署名
    lv.setUint16(4, 20, true);           // 展開に必要なバージョン
    lv.setUint16(8, 0, true);            // 圧縮方式 0 = stored
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);        // 圧縮後サイズ(=元サイズ)
    lv.setUint32(22, size, true);
    lv.setUint16(26, nm.length, true);
    lh.set(nm, 30);
    const cd = new Uint8Array(46 + nm.length);
    const cv = new DataView(cd.buffer);
    cv.setUint32(0, 0x02014b50, true);   // 中央ディレクトリ署名
    cv.setUint16(4, 20, true); cv.setUint16(6, 20, true);
    cv.setUint16(10, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true); cv.setUint32(24, size, true);
    cv.setUint16(28, nm.length, true);
    cv.setUint32(42, offset, true);      // 対応するローカルヘッダの位置
    cd.set(nm, 46);
    locals.push(lh, bin); centrals.push(cd);
    offset += lh.length + size;
  }
  const cdSize = centrals.reduce((a, b) => a + b.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);     // 終端レコード署名
  ev.setUint16(8, files.length, true); ev.setUint16(10, files.length, true);
  ev.setUint32(12, cdSize, true); ev.setUint32(16, offset, true);
  const parts = [...locals, ...centrals, end];
  const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0));
  let p = 0;
  for (const part of parts) { out.set(part, p); p += part.length; }
  return out;
}

/* ===== パターン集ファイル(全データの保存と読み込み) =====
   パターン集の全エントリを、失うものなく1つの JSON ファイルへ保存し、そのまま復元する。
   U-BOX / PC10 / SRテキストへの書き出しは、形式の制約で表示色・件数・色(2値化)などを失うため、
   パターン集のバックアップと復元にはこの形式を使う。
   {
     "format": "SilverReedPatternLibrary", "version": 1, "savedAt": ISO時刻, "count": 件数,
     "memo": メモ(任意。無いか空なら省く。改行は \n),
     "entries": [ { "name": "SR00000", "s": 目数, "r": 段数, "colors": 地色を除く色数, "palette": [8色],
                    "grid": [r本の文字列。grid[0]=最上段、1文字=1目の色番号 "0".."7"],
                    "control": [r個。第1パス(デザイン段)の制御4bit。多色で a を外した段は bit4(CTRL_A_OFF)も立つ(0..31)],
                    "passControl": [r個。null または パスごとの制御4bit](全段 null なら省略),
                    "tags": [検索用のタグ(文字列。# は付けない)](無ければ省略。rev.77),
                    "crc32": 8桁16進 } ]
   }
   1エントリを1行に書き、差分や目視での確認をしやすくする。crc32 は正規形(libNormalize)の値を決まった順に
   並べたバイト列から求め、読み込みで再計算して照合する(破損・途中切れ・手編集の検出)。
   name は目で見るためのもので、読み込みでは位置から振り直す(srName)。 */
const LIB_FORMAT = "SilverReedPatternLibrary";
/* ===== ファイル形式の版(version) =====
   パターン集ファイル(LIB_FORMAT)と現在のパターンの JSON(PAT_FORMAT)に共通の整数の版。判定にはこの version だけを使い、
   app(保存したアプリの APP_REV)は記録用で判定には使わない。
     v1 … これまでの形式。制御4bit(control)は 0〜15。
     v2 … control に多色の色1パスの a を外した印 CTRL_A_OFF(bit4)を含む(0〜31)。
   ・保存は、中身に必要な最も低い版で書く(fileVersionFor)。印を使っていなければ v1 のままなので、古いアプリでも読める。
   ・版を上げるのは、古いアプリで読むと中身が壊れる・意味が変わる変更のときだけ。古いアプリが無視できる項目を足すだけ
     (パターン集のメモなど)なら上げない。
   ・読み込み(fileVersion): 版が無ければ v1、このアプリより新しい版は読まずに理由を出す、古い版は FILE_UPGRADE で
     1段ずつ今の形へ変換してから読む。
   ・rev.23〜27 は印を含んでも version 1 と書いていたため、v1 でも control は 0〜31 を受け付ける(v1→v2 の変換は無し)。 */
const FILE_VERSION = 2;                 // このアプリが読み書きできる最新の版
const LIB_VERSION = FILE_VERSION;
const PAT_FORMAT = "SilverReedPattern"; // 現在のパターンの JSON(1パターン)
/* 古い版 v を v+1 の形へ変換する関数(v1→v2 は中身が同じなので何もしない) */
const FILE_UPGRADE = { 1: (d) => d };
/* 中身に必要な最も低い版。control に CTRL_A_OFF の印があれば v2、無ければ v1 */
const fileVersionFor = (controls) => {
  for (const c of controls) for (let i = 0; i < (c || []).length; i++) if (c[i] & CTRL_A_OFF) return 2;
  return 1;
};
/* ファイルの版を読む。版が無ければ v1。整数でなければ・このアプリより新しければ、理由つきの例外を投げる */
function fileVersion(d) {
  if (d.version == null) return 1;
  const v = Number(d.version);
  if (!Number.isInteger(v) || v < 1) throw new Error(tr("err.badVersion", { v: String(d.version).slice(0, 20) }));
  if (v > FILE_VERSION) {
    const by = typeof d.app === "string" && d.app ? tr("err.savedBy", { app: d.app.slice(0, 20) }) : "";
    throw new Error(tr("err.newerVersion", { v, by, rev: APP_REV, max: FILE_VERSION }));
  }
  return v;
}
/* 古い版のファイルを今の版の形へ1段ずつ変換する */
function upgradeFile(d, v) {
  let x = d;
  for (let k = v; k < FILE_VERSION; k++) x = FILE_UPGRADE[k](x);
  return x;
}
const HEX6 = /^#[0-9a-fA-F]{6}$/;

/* パターン集のメモ。保存名を尋ねるダイアログで入力・編集し、ファイルの先頭(entries の前)へ "memo" として書く。
   入力枠は全角25字 × 10行ぶんの大きさで、それより長く書いたときは枠の中でスクロールする。
   ファイルが際限なく膨らまないよう全体で LIB_MEMO_MAX 文字までとし、超えた分は入力の時点で切る。
   version は上げない。memo を知らない版のアプリはこのキーを読み飛ばすだけで、パターンは今までどおり読める。 */
const LIB_MEMO_COLS = 25;
const LIB_MEMO_ROWS = 10;
const LIB_MEMO_MAX = 2000;
/* メモを保存用にそろえる。改行を \n にし、各行の行末の空白と末尾の空行を落として上限で切る。
   保存と読み込みで同じ関数を通すので、書き出した文字列を読み戻すと必ず同じになる。 */
const libNormMemo = (raw) => String(raw == null ? "" : raw)
  .replace(/\r\n?/g, "\n").replace(/[ \t　]+$/gm, "").replace(/\n+$/, "").slice(0, LIB_MEMO_MAX);

/* パターン集の各パターンのタグ(検索用のメタデータ。rev.77)。エントリの tags に文字列の配列で持ち、
   パターン集ファイルではエントリの "tags" に書く(無ければキーごと省く)。
   ・タグは図案ではないので crc32 には含めない(ファイルを手で書き換えてタグを足しても要確認にならない)。
   ・version は上げない。tags を知らない版のアプリはこのキーを読み飛ばすだけで、パターンは今までどおり読める
     (その版で保存し直すとタグは消える)。
   ・U-BOX・PC10・SRテキストには入れる場所がないので、書き出すとタグは失われる。 */
const LIB_TAG_MAX = 10;   // 1件あたりの個数
const LIB_TAG_LEN = 32;   // 1個あたりの文字数(rev.78 で 20 → 32。ファイル名のタグが切れにくいように)
/* 入力の区切り: 空白(全角を含む)・読点・カンマ・#。NFKC のあとなので全角の ＃ ， も半角になっている */
const LIB_TAG_SEP = /[\s,、#]+/;
/* 比べるときの形。NFKC(全角英数・半角カナをそろえる)、小文字、カタカナ → ひらがな */
const tagKey = (t) => String(t).normalize("NFKC").toLowerCase()
  .replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
/* タグを保存用にそろえる。配列(ファイル)でも文字列(入力欄)でもよい。NFKC にして区切りで分け、
   1個 LIB_TAG_LEN 字・全体 LIB_TAG_MAX 個までにし、tagKey が同じものは最初の1つだけ残す。
   保存と読み込みで同じ関数を通すので、書き出したものを読み戻すと必ず同じになる。 */
function libNormTags(raw) {
  const src = Array.isArray(raw) ? raw.filter((t) => typeof t === "string") : [String(raw == null ? "" : raw)];
  const out = [], seen = new Set();
  for (const s of src) {
    for (const p of s.normalize("NFKC").split(LIB_TAG_SEP)) {
      const t = Array.from(p).slice(0, LIB_TAG_LEN).join("");   // サロゲートペアを割らない
      if (!t) continue;
      const k = tagKey(t);
      if (seen.has(k)) continue;
      seen.add(k); out.push(t);
      if (out.length >= LIB_TAG_MAX) return out;
    }
  }
  return out;
}
/* 読み込んだファイルの名前から検索用のタグを作る(rev.78。U-BOX・PC10 の読み込みで使う)。
   フォルダと拡張子を外し、タグの区切りになる文字(空白・カンマ・読点・#)は「_」にして1つのタグにする
   (「雪柄 2色.bin」→「雪柄_2色」)。そのあと libNormTags を通すので、長い名前は LIB_TAG_LEN 字で切れる。
   名前が無ければ ""。 */
function fileNameTag(name) {
  const base = String(name || "").replace(/^.*[\\/]/, "").replace(/\.[^.]*$/, "");
  const t = base.normalize("NFKC").replace(/[\s,、#]+/g, "_").replace(/^_+|_+$/g, "");
  return libNormTags([t])[0] || "";
}
/* エントリにタグ tag を足す(今のタグのあと。同じタグは重ねず、上限を超えれば付かない) */
const withFileTag = (e, tag) => (tag ? { ...e, tags: libNormTags([...(e.tags || []), tag]) } : e);
/* 入力欄の文字列から取り出せるタグの数(上限で切る前)。上限を超えたことを知らせるのに使う */
const tagCountRaw = (s) => new Set(String(s || "").normalize("NFKC").split(LIB_TAG_SEP).filter(Boolean)
  .map((t) => tagKey(Array.from(t).slice(0, LIB_TAG_LEN).join("")))).size;
/* 曖昧検索で比べる形(rev.77)。tagKey に加えて濁点・半濁点を外し、小さい仮名を大きくし、長音・中黒・空白・記号を除く。
   (「ボーダー」「ぼーだ」「ほた」は同じ形になる)。そのうえで打ち間違いを下の編集距離で吸収する。 */
const SMALL_KANA = { "ぁ": "あ", "ぃ": "い", "ぅ": "う", "ぇ": "え", "ぉ": "お", "っ": "つ", "ゃ": "や", "ゅ": "ゆ", "ょ": "よ", "ゎ": "わ", "ゕ": "か", "ゖ": "け" };
const fuzzyKey = (t) => tagKey(t).normalize("NFD").replace(/[\u3099\u309a]/g, "").normalize("NFC")
  .replace(/[ぁぃぅぇぉっゃゅょゎゕゖ]/g, (c) => SMALL_KANA[c]).replace(/[ー〜~・･\s\-_./]/g, "");
/* 語の長さ(fuzzyKey の字数)に応じて許す打ち間違いの数(挿入・削除・置き換え)。2字までは 0(部分一致だけ)、3〜5字は 1、6字以上は 2 */
const fuzzyTol = (m) => (m <= 2 ? 0 : m <= 5 ? 1 : 2);
/* 語 a が文字列 b のどこかに、編集距離 k 以内で現れるか(近似部分一致。Sellers の方法に、
   隣り合う2字の入れ替え(fiar → fair)も1つの打ち間違いと数える OSA を加えたもの) */
function approxIn(a, b, k) {
  const A = Array.from(a), B = Array.from(b), m = A.length;
  if (!m) return true;
  if (k === 0) return b.includes(a);
  let pp = new Array(m + 1).fill(0), prev = new Array(m + 1), cur = new Array(m + 1);
  for (let i = 0; i <= m; i++) prev[i] = i;
  if (prev[m] <= k) return true;
  for (let j = 1; j <= B.length; j++) {
    cur[0] = 0;
    for (let i = 1; i <= m; i++) {
      let v = Math.min(prev[i] + 1, cur[i - 1] + 1, prev[i - 1] + (A[i - 1] === B[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && A[i - 1] === B[j - 2] && A[i - 2] === B[j - 1]) v = Math.min(v, pp[i - 2] + 1);
      cur[i] = v;
    }
    if (cur[m] <= k) return true;
    const t = pp; pp = prev; prev = cur; cur = t;
  }
  return false;
}
/* 検索語を解く。空白で区切った語をすべて満たすものだけを通す(AND)。
   「#語」はタグの完全一致、「語」はタグかパターン番号の部分一致。比べるのは tagKey の形どうし。
   f は曖昧検索で比べる形(fuzzyKey)。 */
function libParseQuery(q) {
  const terms = [];
  for (const w of String(q || "").normalize("NFKC").split(/\s+/)) {
    if (!w) continue;
    if (w[0] === "#") { const k = tagKey(w.replace(/^#+/, "")); if (k) terms.push({ exact: true, k }); }
    else terms.push({ exact: false, k: tagKey(w), f: fuzzyKey(w) });
  }
  return terms;
}
/* パターン集を検索する。nameOf(i) はパターン番号。fuzzy なら「#」なしの語をタグと曖昧にも比べる
   (パターン番号は曖昧にしない。「#タグ」はいつも完全一致)。
   返り値 { hits: 合った位置, fuzzy: 曖昧一致でだけ合った位置の Set }。
   タグの種類はパターンの数より少ないので、語ごとに合うタグを先に求めてから各パターンを見る。 */
function libSearch(entries, nameOf, terms, fuzzy) {
  const hits = [], fz = new Set();
  if (!terms.length) { for (let i = 0; i < entries.length; i++) hits.push(i); return { hits, fuzzy: fz }; }
  const keys = new Map();                          // tagKey → fuzzyKey(パターン集で使っているタグ)
  for (const e of entries) for (const t of e.tags || []) { const k = tagKey(t); if (!keys.has(k)) keys.set(k, fuzzyKey(t)); }
  const sets = terms.map((t) => {
    if (t.exact) return { strict: new Set(keys.has(t.k) ? [t.k] : []), loose: new Set() };
    const strict = new Set(), loose = new Set(), tol = fuzzyTol(Array.from(t.f).length);
    for (const [k, f] of keys) {
      if (k.includes(t.k)) strict.add(k);
      else if (fuzzy && t.f && approxIn(t.f, f, tol)) loose.add(k);
    }
    return { strict, loose };
  });
  for (let i = 0; i < entries.length; i++) {
    const ks = (entries[i].tags || []).map(tagKey), nk = nameOf(i).toLowerCase();
    let ok = true, loose = false;
    for (let n = 0; n < terms.length && ok; n++) {
      const t = terms[n], S = sets[n];
      if ((!t.exact && nk.includes(t.k)) || ks.some((k) => S.strict.has(k))) continue;
      if (ks.some((k) => S.loose.has(k))) { loose = true; continue; }
      ok = false;
    }
    if (ok) { hits.push(i); if (loose) fz.add(i); }
  }
  return { hits, fuzzy: fz };
}
/* まとめてタグを付ける・外す・置き換える(rev.77)。tags・to は libNormTags でそろえたもの。
   add: 今のタグのあとに足す。remove: tags と同じタグ(tagKey)を除く。
   rename: tags と同じタグをその位置で to に置き換える(tags が1つも無いパターンは変えない)。
   どれも libNormTags を通すので、同じタグは重ならず、上限(LIB_TAG_MAX)を超える分は付かない。
   返り値 { tags: 新しいタグ, changed: 変わったか, short: 上限で付かなかったタグがあるか } */
function bulkTags(cur, tags, mode, to) {
  const before = cur || [];
  let next, want = [];
  if (mode === "remove") {
    const rm = new Set(tags.map(tagKey));
    next = before.filter((t) => !rm.has(tagKey(t)));
  } else if (mode === "rename") {
    const rm = new Set(tags.map(tagKey));
    if (before.some((t) => rm.has(tagKey(t)))) {
      next = libNormTags(before.flatMap((t) => (rm.has(tagKey(t)) ? to || [] : [t])));
      want = to || [];
    } else next = before.slice();
  } else { next = libNormTags([...before, ...tags]); want = tags; }
  const have = new Set(next.map(tagKey));
  const short = want.some((t) => !have.has(tagKey(t)));
  const changed = next.length !== before.length || next.some((t, k) => t !== before[k]);
  return { tags: next, changed, short };
}

/* エントリを保存用の正規形へ。長さを s / r にそろえ、値を範囲に収め、表示色を大文字にする。
   アプリ内で作られたエントリでは値は変わらない。 */
function libNormalize(e) {
  const s = clamp(e.s | 0, 1, MAX_S), r = clamp(e.r | 0, 1, MAX_R);
  const G = e.grid || [], CT = e.control || [], PC = e.passControl || [];
  const grid = new Array(r), control = new Array(r), passControl = new Array(r);
  let m = 0;                                     // 使っている最大の色番号(色数の下限)
  for (let y = 0; y < r; y++) {                  // 3000件でも速いよう、コールバックを使わずに回す
    const src = G[y] || [], row = new Uint8Array(s);
    for (let x = 0; x < s; x++) {
      const v = src[x] | 0;
      if (v > 0 && v <= MAX_COLOR_NO) { row[x] = v; if (v > m) m = v; }   // 範囲外は地色(0)
    }
    grid[y] = row;
    control[y] = (CT[y] | 0) & 0x1f;               // 下位4bit + a を外した印(CTRL_A_OFF)
    const a = PC[y];
    if (Array.isArray(a)) {
      const k = Math.min(a.length, MAX_PASS), o = new Array(k);
      for (let i = 0; i < k; i++) o[i] = (a[i] | 0) & 0xf;
      passControl[y] = o;
    } else passControl[y] = null;
  }
  return {
    s, r, grid, control, passControl,
    palette: padPalette(e.palette).map((h) => h.toUpperCase()),
    colors: clamp(Math.max(e.colors | 0, m, 1), 1, MAX_COLOR_NO),
  };
}

/* 正規形のチェックサム。s・r(各2バイトLE)、colors、パレット8色のRGB、図案(r×s)、control(r)、
   passControl(段ごとに 長さ1バイト(null は 0xFF)+値) の順に並べた CRC32 を8桁16進で返す。 */
function libChecksum(n) {
  let len = 5 + MAX_COLORS * 3 + n.r * n.s + n.r;
  for (const a of n.passControl) len += 1 + (a ? a.length : 0);
  const b = new Uint8Array(len);
  let o = 0;
  b[o++] = n.s & 0xff; b[o++] = n.s >> 8; b[o++] = n.r & 0xff; b[o++] = n.r >> 8; b[o++] = n.colors;
  for (const h of n.palette) { const c = hexToRgb(h); b[o++] = c.r; b[o++] = c.g; b[o++] = c.b; }
  for (const row of n.grid) { b.set(row, o); o += n.s; }
  for (const v of n.control) b[o++] = v;
  for (const a of n.passControl) {
    if (!a) { b[o++] = 0xff; continue; }
    b[o++] = a.length;
    for (const v of a) b[o++] = v;
  }
  return crc32(b).toString(16).padStart(8, "0");
}

/* パターン集をファイルの文字列にする。memo は空なら書かない（キーごと省く） */
function libraryToJSON(entries, savedAt, memo) {
  const buf = new Uint8Array(MAX_S);
  const rowText = (row) => {                     // 1段 → "0120…"(1文字=1目の色番号)
    for (let x = 0; x < row.length; x++) buf[x] = 48 + row[x];
    return String.fromCharCode.apply(null, buf.subarray(0, row.length));
  };
  const ns = entries.map(libNormalize);
  const lines = ns.map((n, i) => {
    const rec = {
      name: "SR" + String(i).padStart(5, "0"), s: n.s, r: n.r, colors: n.colors, palette: n.palette,
      grid: n.grid.map(rowText),
      control: n.control,
    };
    if (n.passControl.some((a) => a)) rec.passControl = n.passControl;
    const tags = libNormTags(entries[i].tags);   // タグは crc32 に含めない(libNormTags の説明)
    if (tags.length) rec.tags = tags;
    rec.crc32 = libChecksum(n);
    return JSON.stringify(rec);
  });
  const h = { format: LIB_FORMAT, version: fileVersionFor(ns.map((n) => n.control)), app: APP_REV, savedAt, count: entries.length };
  const m = libNormMemo(memo);
  if (m) h.memo = m;
  const head = JSON.stringify(h);
  return head.slice(0, -1) + ',"entries":[\n' + lines.join(",\n") + "\n]}\n";
}

/* 現在のパターンの JSON を読む。パターン集ファイルなら { library: true } を返す(呼び出し側でパターン集の読み込みへ回す)。
   種類が違う・版が新しい・図案が無いなど読めないときは、理由つきの例外を投げる。
   format の無いファイル(rev.27 まで)は v1 のパターン JSON として読む。 */
function parsePatternJSON(text) {
  let d;
  try { d = JSON.parse(text); } catch { throw new Error(tr("err.notJSON")); }
  if (!d || typeof d !== "object") throw new Error(tr("err.notPattern"));
  if (d.format === LIB_FORMAT) return { library: true };
  if (d.format != null && d.format !== PAT_FORMAT)
    throw new Error(tr("err.otherFormat", { f: String(d.format).slice(0, 40) }));
  const ver = fileVersion(d);
  d = upgradeFile(d, ver);
  if (!Array.isArray(d.grid) || !Array.isArray(d.palette)) throw new Error(tr("err.noGrid"));
  const ns = clamp(d.stitches | 0, 1, MAX_S), nr = clamp(d.rows | 0, 1, MAX_R);
  const g = mkGrid(nr, ns, 0);
  for (let r = 0; r < nr; r++) for (let c = 0; c < ns; c++) {
    const v = d.grid[r]?.[c] | 0;
    g[r][c] = v >= 0 && v < MAX_COLORS ? v : 0;   // 色番号はそのまま保つ
  }
  /* control は a を外した印(bit4)も含めて 0〜31。passControl は 4bit */
  const ctrl = Array.from({ length: nr }, (_, r) => ((Array.isArray(d.control) && (d.control[r] | 0)) || 0) & 0x1f);
  const pctrl = Array.from({ length: nr }, (_, r) => {
    const a = Array.isArray(d.passControl) ? d.passControl[r] : null;
    return Array.isArray(a) ? a.map((v) => (v | 0) & 0xf) : null;
  });
  return {
    doc: { stitches: ns, rows: nr, palette: padPalette(d.palette), grid: g, control: ctrl, passControl: pctrl,
           colors: clamp(Math.max(+d.colors || 1, maxColorNo(g)), 1, MAX_COLOR_NO), gaugeRatio: clamp(+d.gaugeRatio || 0.75, 0.4, 1.2) },
    version: ver, app: typeof d.app === "string" ? d.app.slice(0, 20) : "",
  };
}

/* パターン集ファイルを読む。ファイルそのものが違えば理由つきの例外を投げる。
   各エントリは正規形へそろえて取り込み、読めずに飛ばした件・値を補正した件・チェックサムが合わない件・
   チェックサムの無い件を、ファイル内の位置(0起点)で返す。 */
function parseLibraryJSON(text) {
  let d;
  try { d = JSON.parse(text); } catch { throw new Error(tr("err.notJSON")); }
  if (d && typeof d === "object" && (d.format === PAT_FORMAT || (d.format !== LIB_FORMAT && Array.isArray(d.grid))))
    throw new Error(tr("err.singlePattern"));
  if (!d || typeof d !== "object" || d.format !== LIB_FORMAT || !Array.isArray(d.entries))
    throw new Error(tr("err.notLibrary"));
  const ver = fileVersion(d);                   // 新しい版は理由つきで読まない
  d = upgradeFile(d, ver);
  const res = { entries: [], skipped: [], fixed: [], crcNg: [], noCrc: [], count: d.count, savedAt: d.savedAt,
                version: ver, app: typeof d.app === "string" ? d.app.slice(0, 20) : "",
                memo: typeof d.memo === "string" ? libNormMemo(d.memo) : "" };
  const nib = (v) => Number.isInteger(v) && v >= 0 && v <= 15;
  const ctl = (v) => Number.isInteger(v) && v >= 0 && v <= 31;   // control は a を外した印(bit4)も持つ
  d.entries.forEach((x, i) => {
    const s = x && x.s, r = x && x.r;
    if (!x || typeof x !== "object" || !Number.isInteger(s) || !Number.isInteger(r)
      || s < 1 || s > MAX_S || r < 1 || r > MAX_R || !Array.isArray(x.grid)) { res.skipped.push(i); return; }
    /* 検査と正規形づくりを1回の走査で行う(3000件でも速いよう、コールバックを使わずに回す) */
    let bad = x.grid.length !== r, m = 0;
    const CT = Array.isArray(x.control) ? x.control : null, PC = Array.isArray(x.passControl) ? x.passControl : null;
    if (!CT || CT.length !== r) bad = true;
    if (x.passControl != null && (!PC || PC.length !== r)) bad = true;
    const grid = new Array(r), control = new Array(r), passControl = new Array(r);
    let anyPc = false;
    for (let y = 0; y < r; y++) {
      const src = x.grid[y], row = new Uint8Array(s);
      if (typeof src !== "string" || src.length !== s) bad = true;
      const t = typeof src === "string" ? src : "";
      for (let k = 0; k < s; k++) {
        const v = t.charCodeAt(k) - 48;                       // 範囲外や欠け(NaN)は地色にして補正扱い
        if (v >= 0 && v <= MAX_COLOR_NO) { row[k] = v; if (v > m) m = v; } else bad = true;
      }
      grid[y] = row;
      const cv = CT ? CT[y] : 0;
      if (!ctl(cv)) bad = true;
      control[y] = (cv | 0) & 0x1f;
      const a = PC ? PC[y] : null;
      if (Array.isArray(a)) {
        if (a.length > MAX_PASS) bad = true;
        const k = Math.min(a.length, MAX_PASS), o = new Array(k);
        for (let j = 0; j < k; j++) { if (!nib(a[j])) bad = true; o[j] = (a[j] | 0) & 0xf; }
        passControl[y] = o; anyPc = true;
      } else {
        if (a != null) bad = true;
        passControl[y] = null;
      }
    }
    if (!(Array.isArray(x.palette) && x.palette.length === MAX_COLORS && x.palette.every((h) => HEX6.test(h || "")))) bad = true;
    if (!(Number.isInteger(x.colors) && x.colors >= 1 && x.colors <= MAX_COLOR_NO && x.colors >= m)) bad = true;
    const n = {
      s, r, grid, control, passControl,
      palette: padPalette(x.palette).map((h) => h.toUpperCase()),
      colors: clamp(Math.max(x.colors | 0, m, 1), 1, MAX_COLOR_NO),
    };
    const e = { s, r, grid, palette: n.palette, colors: n.colors, control };
    if (anyPc) e.passControl = passControl;
    /* タグ(rev.77)。配列でなければ補正扱いにして捨てる。中身はそろえるだけで補正扱いにしない
       (手で「#雪」のように書いても読める) */
    if (x.tags != null) {
      if (!Array.isArray(x.tags)) bad = true;
      else { const tags = libNormTags(x.tags); if (tags.length) e.tags = tags; }
    }
    res.entries.push(e);
    if (bad) res.fixed.push(i);
    if (typeof x.crc32 !== "string") res.noCrc.push(i);
    else if (x.crc32.toLowerCase() !== libChecksum(n)) res.crcNg.push(i);
  });
  return res;
}

/* エントリ a を正規形にしたものが、読み込んだエントリ b(正規形)と全値一致するか。保存直後の読み戻し検査に使う。
   チェックサムに頼らず全値を比べる。3000件でも速いよう、a の正規形は作らずにその場で比べる。 */
function libSame(a, b) {
  const s = clamp(a.s | 0, 1, MAX_S), r = clamp(a.r | 0, 1, MAX_R);
  if (s !== b.s || r !== b.r) return false;
  const pal = padPalette(a.palette);
  for (let i = 0; i < MAX_COLORS; i++) if (pal[i].toUpperCase() !== b.palette[i]) return false;
  let m = 0;
  for (let y = 0; y < r; y++) {
    const src = (a.grid || [])[y] || [], q = b.grid[y];
    for (let x = 0; x < s; x++) {
      let v = src[x] | 0;
      if (!(v >= 0 && v <= MAX_COLOR_NO)) v = 0;
      if (v !== q[x]) return false;
      if (v > m) m = v;
    }
    if ((((a.control || [])[y] | 0) & 0x1f) !== b.control[y]) return false;
    const u = (a.passControl || [])[y], w = b.passControl ? b.passControl[y] : null;
    if (Array.isArray(u) !== !!w) return false;
    if (w) {
      const uu = u.slice(0, MAX_PASS);
      if (uu.length !== w.length) return false;
      for (let k = 0; k < w.length; k++) if (((uu[k] | 0) & 0xf) !== w[k]) return false;
    }
  }
  const ta = libNormTags(a.tags), tb = b.tags || [];   // タグも一致を確かめる(rev.77)
  if (ta.length !== tb.length || ta.some((t, k) => t !== tb[k])) return false;
  return clamp(Math.max(a.colors | 0, m, 1), 1, MAX_COLOR_NO) === b.colors;
}

/* SRDSシステムの索引ファイル SRDS.IDX を生成する。
   SRDS は本体を SRxxxxx.DAT として個別に持ち、その収録数と各ファイルの存在状態を
   この索引で保持する。構造:
   0x00-0x07 "SRDS.IDX"(8byte) / 0x08 0x00000010 / 0x0C 0x00000000(意味未確定) /
   0x10 データ数N / 0x14 データ数N(同値) / 0x18-0x817 存在ビットマップ(64bit単位)。
   ヘッダの4バイト値(0x08 / 0x0C / 0x10 / 0x14)はビッグエンディアン。
   存在ビットマップの64bitワードだけはリトルエンディアン。同一ファイル内で混在するので注意。
   ファイル長は 2072 バイト固定。ヘッダ24バイト + ビットマップ2048バイト(256ワード)で、
   収録数によらず同じ長さになる。ビットマップは先頭からN個ぶんのビットを立て、
   N が64の倍数でなければ最終ワードは下位 N%64 ビットのみ、それ以降は0で埋める。
   ビットマップ容量は 2048×8 = 16384 件。 */
const SRDS_MAGIC = "SRDS.IDX";
const SRDS_FIELD08 = 0x00000010;
/* 0x0C は実機由来ファイルでも 0x00000000 であり、この値で PC10 側が読み込めることを確認済み。
   フィールドが何を表すのかは未確定だが、書き出す値としては確定している。 */
const SRDS_FIELD0C = 0x00000000;
const SRDS_SIZE = 2072;                       // ファイル長(固定)
const SRDS_BITMAP_OFF = 0x18;                 // ビットマップ開始位置
const SRDS_BITMAP_WORDS = (SRDS_SIZE - SRDS_BITMAP_OFF) / 8;  // 256ワード = 16384件
function buildSRDSIdx(n) {
  const count = Math.max(0, Math.min(SRDS_BITMAP_WORDS * 64, n | 0));
  const words = Math.ceil(count / 64);
  const buf = new Uint8Array(SRDS_SIZE);      // 未使用領域は0のまま
  const dv = new DataView(buf.buffer);
  for (let i = 0; i < SRDS_MAGIC.length; i++) buf[i] = SRDS_MAGIC.charCodeAt(i);
  dv.setUint32(0x08, SRDS_FIELD08, false);   // false = ビッグエンディアン
  dv.setUint32(0x0c, SRDS_FIELD0C, false);
  dv.setUint32(0x10, count, false);
  dv.setUint32(0x14, count, false);
  for (let i = 0; i < words; i++) {
    const rest = count - i * 64;                 // このワードが受け持つ残り件数(1以上)
    const lo = rest >= 32 ? 0xffffffff : (2 ** rest - 1) >>> 0;
    const hi = rest >= 64 ? 0xffffffff : rest > 32 ? (2 ** (rest - 32) - 1) >>> 0 : 0;
    /* ビットマップのみリトルエンディアン。下位32bitが先で、先頭ビット(通し番号0)は
       そのワードの先頭バイトの最下位ビットに位置する。ヘッダ(BE)とは逆向き。 */
    dv.setUint32(SRDS_BITMAP_OFF + i * 8, lo, true);
    dv.setUint32(SRDS_BITMAP_OFF + i * 8 + 4, hi, true);
  }
  return buf;
}

/* 1パターンをパタコン(PC10)の .DAT バイナリ(1ファイル=1パターン)に変換する。
   構造:
   0x0000-0x0001 "SR"(0x53,0x52) / 0x0002-0x0006 パターンNo(ASCII5桁) /
   0x0007-0x000A ".DAT"(拡張子4byte) / 0x000B セパレータ0x00 /
   0x000C 編み目数-1 / 0x000D 多色編みの色数(上位ニブル=パス数。0x10=2色1パス/0x30=3色3パス/0x40=4色4パス) /
   0x000E-0x000F 段数(2byteリトルエンディアン) /
   0x0010以降 パターンブロック(1行=8バイト×ceil(目数/60)ブロック、最大4ブロック=240目)。
   目の配置(連続パッキング)と行末の制御4bitは U-BOX と同じ規則で組み、最後に各バイトを bitrev8 で反転する。
   したがってファイル上は各バイト MSB→LSB で、制御4bitは段の最終バイトの下位ニブル(内部値そのまま)。
   ※0x000Cは「編み目数-1」で格納する。受領仕様書の記載は「編み目数」だが、U-BOX形式の同じ量と同様に
     -1 であることを実機で確認済み(2026-09)。素の目数を書くと1目ずれるので変更しないこと。 */
function buildPC10(entry, patternNo) {
  /* 多色エントリはNパス段へ展開する。段数フィールドは展開後の段数(4.3.5) */
  const pl = entryPasses(entry);
  const s = clamp(entry.s, 1, MAX_S), r = clamp(pl.lines.length, 1, maxTxRows(pl.passes));
  const blocksPerRow = clamp(Math.ceil(s / 60), 1, 4);
  const header = new Uint8Array(16);
  header[0] = 0x53; header[1] = 0x52;                 // "SR"
  const no = String(patternNo).padStart(5, "0").slice(-5);
  for (let k = 0; k < 5; k++) header[2 + k] = no.charCodeAt(k); // パターンNo(5桁)
  const ext = ".DAT";
  for (let k = 0; k < 4; k++) header[7 + k] = ext.charCodeAt(k); // 拡張子
  header[0x0b] = 0x00;                                 // セパレータ
  header[0x0c] = clamp(s - 1, 0, 255);                 // 編み目数-1(実機確認済み。U-BOXと同一)
  header[0x0d] = colorNibble(pl.passes);               // 上位ニブル=パス数(2色=0x10 / 3色=0x30)
  header[0x0e] = r & 0xff;                             // 段数 下位
  header[0x0f] = (r >> 8) & 0xff;                      // 段数 上位(リトルエンディアン)
  const body = [];
  /* パターンブロックは段1(最下段)を先頭に書き出す。展開後の段列 pl.lines は index0=最上段なので、末尾(最下段=段1)から順に書く。 */
  for (let blk = 0; blk < r; blk++) {
    const srcRow = r - 1 - blk;                        // 先頭ブロック=最下段(段1)
    /* まずU-BOXと同じ内容で1段ぶんを組む(目は連番配置=連続パッキング LSB→MSB、制御は行末バイト上位ニブル)。
       PC10は各バイトのビット並びがU-BOXと逆(MSB→LSB)なので、最後に各バイトをbitrev8で反転する。
       目の連番配置・行末制御はU-BOXと同一で、相違はバイト内ビット順のみ。 */
    const rowBytes = blocksPerRow * 8;
    const rowBuf = new Uint8Array(rowBytes);
    const line = pl.lines[srcRow] || "";
    for (let col = 0; col < s; col++) {
      if (line[col] === "X") rowBuf[col >> 3] |= (1 << (col & 7)); // 目iを連番で配置(byte i>>3 の bit i&7)
    }
    /* 制御4bitは最終ブロックのbyte7上位ニブルのみ有効(=rowBytes-1)。途中ブロックの制御ニブルは未書込のため0000。
       PC10バイナリのニブル順はU-BOXと同一(内部表現と逆)なのでnib4revで反転して格納する。 */
    const nib = (pl.control && pl.control[srcRow]) || 0;
    rowBuf[rowBytes - 1] |= (nib4rev(nib) & 0xf) << 4;
    for (let k = 0; k < rowBytes; k++) rowBuf[k] = bitrev8(rowBuf[k]); // PC10: 各バイトMSB→LSBへ反転
    for (let k = 0; k < rowBytes; k++) body.push(rowBuf[k]);
  }
  const out = new Uint8Array(16 + body.length);
  out.set(header, 0);
  out.set(body, 16);
  return out;
}
/* PC10(パタコン)の .DAT バイナリを解析する(buildPC10 の対)。
   ヘッダー16バイトのあとに 1段 = 8バイト×ceil(目数/60)ブロック が段数ぶん並ぶ。先頭ブロック=段1(最下段)。
   各バイトはMSB→LSB(U-BOXと逆)なので bitrev8 で反転してから、U-BOXと同じ連続パッキングで読む。
   制御4bitは反転後バイトの上位ニブルを nib4rev で内部表現へ(反転前の生バイト下位ニブルと同値)。
   多色は 0x000D の色数(上位ニブル=パス数)をもとに畳み込む(binToEntry)。 */
function parsePC10(buffer) {
  const b = new Uint8Array(buffer);
  if (b.length < 16 || b[0] !== 0x53 || b[1] !== 0x52) return { magic: false, entry: null };
  const ext = String.fromCharCode(b[7], b[8], b[9], b[10]).toUpperCase();
  if (ext !== ".DAT") return { magic: false, entry: null };
  const s = clamp(b[0x0c] + 1, 1, MAX_S);              // 0x000C = 編み目数-1(U-BOXと同一。実機確認済み)
  const rows = b[0x0e] | (b[0x0f] << 8);                // 0x000E-0F = 段数(リトルエンディアン)
  const headerColors = (b[0x0d] >> 4) & 0xf;           // 0x000D = 多色編みの色数(上位ニブル=パス数)
  const rowBytes = clamp(Math.ceil(s / 60), 1, 4) * 8;
  /* 段数は展開後の値。色数Nのぶんだけ上限を引き上げる(デザイン段としては MAX_R に収まる) */
  const rMax = clamp(rows, 1, maxTxRows(headerColors));
  const lines = [], control = [];
  let truncated = false;
  for (let i = 0; i < rMax; i++) {
    const base = 16 + i * rowBytes;
    if (base + rowBytes > b.length) { truncated = true; break; } // データが途中で終了
    const row = new Uint8Array(rowBytes);
    for (let k = 0; k < rowBytes; k++) row[k] = bitrev8(b[base + k]); // PC10 → U-BOXと同じビット向きへ
    let line = "";
    for (let col = 0; col < s; col++) line += ((row[col >> 3] >> (col & 7)) & 1) ? "X" : ".";
    lines.push(line);
    control.push(nib4rev((row[rowBytes - 1] >> 4) & 0xf));
  }
  lines.reverse(); control.reverse();                  // 先頭ブロック=最下段 → 内部表現(index0=最上段)
  if (!lines.length) return { magic: true, entry: null, truncated };
  return { magic: true, entry: binToEntry({ s, lines, control, headerColors, truncated }), truncated };
}
/* アンカーは document へ挿入してからクリックする。未挿入のままだと click() が無視される
   ブラウザがあるため。クリック後は即座に取り除く。 */
function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name; a.rel = "noopener"; a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/* パターン集の縮小表示。図案を max×max の枠に収まる大きさへ最近傍で縮め、ImageData を1回だけ置く。
   ・枠より大きい図案は実数倍で縮小する(以前は1目=1px未満にできず、枠からはみ出して一部しか見えなかった)
   ・枠より小さい図案は整数倍に拡大して目をくっきり見せる
   ・1目ずつ fillRect すると 3000件×数千目で一覧の描画に十数秒かかるため、画素を直接書く
   ・画面外のサムネイルは見えてから描く(IntersectionObserver が無い環境ではすぐ描く) */
const THUMB_NONE = { r: 0x26, g: 0x28, b: 0x2e };
function SRThumb({ entry, max = 72 }) {
  const ref = useRef(null);
  const [seen, setSeen] = useState(() => typeof IntersectionObserver === "undefined");
  const s = Math.max(1, entry.s), r = Math.max(1, entry.r);
  const k = Math.min(max / s, max / r);
  const scale = k >= 1 ? Math.floor(k) : k;              // 拡大は整数倍、縮小は実数倍
  const w = Math.max(1, Math.round(s * scale)), h = Math.max(1, Math.round(r * scale));
  useEffect(() => {
    if (seen || !ref.current) return;
    const io = new IntersectionObserver((es) => {
      if (es.some((x) => x.isIntersecting)) { setSeen(true); io.disconnect(); }
    }, { rootMargin: "200px" });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [seen]);
  useEffect(() => {
    const cv = ref.current;
    if (!cv || !seen) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = Math.max(1, Math.round(w * dpr)), H = Math.max(1, Math.round(h * dpr));
    cv.width = W; cv.height = H;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    const pal = padPalette(entry.palette).map(hexToRgb);
    const img = ctx.createImageData(W, H), d = img.data;
    const xs = new Int32Array(W);
    for (let x = 0; x < W; x++) xs[x] = Math.min(s - 1, Math.floor((x * s) / W));
    for (let y = 0, o = 0; y < H; y++) {
      const row = entry.grid[Math.min(r - 1, Math.floor((y * r) / H))] || [];
      for (let x = 0; x < W; x++, o += 4) {
        const c = pal[row[xs[x]]] || THUMB_NONE;
        d[o] = c.r; d[o + 1] = c.g; d[o + 2] = c.b; d[o + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }, [entry, seen, w, h, s, r]);
  return <canvas ref={ref} width={1} height={1} style={{ display: "block", width: w, height: h, borderRadius: 3, boxShadow: "0 1px 4px rgba(0,0,0,.45)", imageRendering: "pixelated" }} />;
}

/* ============================== 編み機コントロール（WS転送） ============================== */
/* 変換純関数（アイコン・パターン共用）。目ビットは送出時に左端(目1)=bit0 で直列化する(kcPackRow)。*/
const bmInvert  = (b) => b.map((r) => r.map((c) => (c ? 0 : 1)));
const bmHflip   = (b) => b.map((r) => [...r].reverse());
const bmVscale  = (b) => b.flatMap((r) => [r.slice(), r.slice()]);
const bmHscale  = (b) => b.map((r) => r.flatMap((c) => [c, c]));
const bmMirror  = (b) => b.map((r) => [...r, ...[...r].reverse()]);          // 目数 2n
const bmChevron = (b) => b.map((r) => [...r, ...[...r].reverse().slice(1)]); // 目数 2n-1
/* 内容変換の唯一の経路。順序は 反転→左右反転→折返し(0=原/1=ミラー/2=シェブロン)で固定し、
   機器側実装と一致させる。縦横2倍は内容を変えず keyFlags で機器へ伝える(表示・送出とも等倍)。
   反転は2値(N<=1)のときだけ意味を持つ。多色では色とパスの対応が壊れるため行わない
   (UI 側でも passN>1 のときは反転ボタンを受け付けない)。
   ※以前あった2値専用の kcDerive() は、この関数に一本化したため削除した(未使用だった)。 */
/* 色番号グリッドの0/1反転(2値のときだけ使う) */
const cgInvert = (g) => g.map((r) => { const o = new Uint8Array(r.length); for (let i = 0; i < r.length; i++) o[i] = r[i] ? 0 : 1; return o; });
const kcDeriveColor = (base, invert, hflip, fold, n) => {
  let p = base;
  if (invert && n <= 1) p = cgInvert(p);
  if (hflip) p = bmHflip(p);
  if (fold === 1) p = bmMirror(p);
  else if (fold === 2) p = bmChevron(p);
  return p;
};
/* 編み機へ送る段列をつくる。多色は1デザイン段 = Nパス段で、パスkは色番号kの目だけを選針する。
   送出はパス1→パスN の順でなければならない。送り方向 dir=0(段+)は添字の大きい側から送るため、
   その場合だけ段内のパスを逆順に積んで、走査順が必ずパス1から始まるようにする。
   最終パスは地色(色0)の柄を選針する。
   戻り値: rows=選針ビットマップ、pass=各段のパス番号、color=そのパスが担当する色番号、
   design=各段が属するデザイン段の内部添字。 */
function expandPassRows(cg, n, dir) {
  const rows = [], pass = [], color = [], design = [];
  const N = Math.max(1, n);
  for (let y = 0; y < cg.length; y++) {
    for (let k = 0; k < N; k++) {
      const pno = dir === 0 ? N - k : k + 1;
      const want = passColorNo(pno, N);                   // 最終パスは地色(色0)の柄
      const srcRow = cg[y], row = new Uint8Array(srcRow.length);
      for (let x = 0; x < srcRow.length; x++) row[x] = (n < 2 ? (srcRow[x] ? 1 : 0) : (srcRow[x] === want ? 1 : 0));
      rows.push(row); pass.push(n < 2 ? 1 : pno); color.push(n < 2 ? 1 : want); design.push(y);
    }
  }
  return { rows, pass, color, design };
}
const KC_FOLD = ["kc.fold.0", "kc.fold.1", "kc.fold.2"];   // 辞書のキー(tr で引く)
/* 編成の先頭段の内部添字。dir=0(段+)なら段1(=len-1)、dir=1(段−)なら段R(=0)。
   表示段N と内部添字 i は N = rows - i(仕様書2.2)。編み機コントロールも表示モードと同じ向きで描く(段1=最下段)。 */
const headIdx = (dir, len) => (dir === 0 ? Math.max(0, len - 1) : 0);
/* 送り方向の初期値。0 = 段+ / 1 = 段−。開始段は headIdx() が決める(段+なら段1から)。
   画面は段1が最下段なので、段+ は編み進むほどカーソルが上へ移動する＝上向きの送りとなる。 */
const KC_DIR_INIT = 0;
/* 無応答の扱い。
   READY は機器が即座に返すはずのものなので、来なければ機器がいないと判断して転送を止める。
   ACK は「1段編み終えた」合図で、キャリッジを手で動かす間ずっと待つのが正常なため、時間で止めてはいけない。
   代わりに待ち時間を画面に出し、長くなれば警告色にして、止めるかどうかは操作者に委ねる。 */
const KC_READY_TIMEOUT_MS = 3000;   // MODE_ENTER → READY の待ち上限。超えたら転送を止めてエラー表示
const KC_WAIT_SHOW_MS = 5000;       // 応答待ちの経過表示を出し始める
const KC_WAIT_ALERT_MS = 30000;     // 経過表示を警告色に切り替える
/* keyFlags: 反転1 / 左右2 / ミラー4 / シェブロン8 / 縦2倍16 / 横2倍32 */
const kcKf = (iv, hf, fd, vx, hx) => (iv ? 1 : 0) | (hf ? 2 : 0) | (fd === 1 ? 4 : 0) | (fd === 2 ? 8 : 0) | (vx === 2 ? 16 : 0) | (hx === 2 ? 32 : 0);

/* WSフレーム（1バイト型タグ多重化 / bit7=1 はサーバ→クライアント） */
const KC_TAG = { MODE_ENTER: 0x01, ROW_DATA: 0x02, STOP: 0x03, CALIB: 0x04, BYE: 0x05, READY: 0x81, ACK: 0x82, STOPPED: 0x83, STATUS: 0x84, DISCONNECT: 0x85, NAK: 0x8f };
/* プロトコル v2 (多色編み拡張)。v1 のフレーム末尾へ追記するだけなので、v1 のファームは追記部分を読み飛ばして動く。
   MODE_ENTER: v1(6byte) + [パス数N(1,3..8)] + [パレット 8色×RGB = 24byte] = 31byte
   ROW_DATA  : v1(8 + ceil(目数/8)) + [パス番号(1..N)] + [色番号(0..7)]
   ファームはパス番号・色番号を段位置(添字 mod N と dir)から求めた値と照合し、食い違えば NAK(code 3) を返す。 */
/* プロトコル v3 (キャリッジ制御, 6.3.5〜6.3.6 / 6.9)。KnitCtrl_M5 が実機のキャリッジの信号を読んで選針するときの追加。
   READY [1] の版が 3 以上の機器は、空通し(往復)を済ませるまで編み込みを始められない(ROW_DATA に NAK code 4)。
   CALIB  : [04][開始側][フラグ] … 空通しを始める。機器は LCD と音声で置き場所と動かす向きを案内する。
            開始側は rev.74 の機器から読まない(キャリッジを最初に動かした向きで決まり、STATUS [5] で返す。
            0 = 右端 / 1 = 左端 / 2 = まだ決まっていない)。古い機器のために 0 (右端) を送る。
   STATUS : [84] + 39byte … 機器が状態の変わるたびに送る(kcParseStatus)。キャリッジの位置・次に動かす向き・
            空通しの結果(選針区間・先行)・不一致の理由・空通しで検知したカーソルを、アプリと機器の両方で同じに
            把握するために使う。古い機器は 24 / 28byte で送るので、足りない項目は読まない。
   版 2 の機器(表示専用)は CALIB を使わず STATUS も送らないので、空通しを求めずに従来どおり送る。
   BYE        : [05] … 利用者の「切断」・コントロールを閉じる・ページを閉じるときに、閉じる直前に送る(rev.36)。
                M5キャリコンは BYE のあとの切断だけを「SRパタコン接続待ち」にする。BYE のない切断(ネットワーク等)では
                画面を変えない(rev.37)。古い機器は知らないタグとして読み捨てる。
   DISCONNECT : [85] … M5キャリコンからの切断要求(本体の A+C 長押し、rev.37)。アプリは BYE を返して閉じ、
                編み機コントロールを閉じてパターン表示に戻る。
   rev.36 のネットワーク障害時の自動再接続(10 回)・応答途絶の監視・READY [2] は rev.37 で取りやめた。
   先読み (rev.65、版は 3 のまま): READY [2] = 機器が先に受け取れるパスの数(編んでいるパスを含む)。アプリは ACK を
                待たずにその数まで ROW_DATA を送り、ACK を受けるたびに 1 つ足す。機器は届いた順に積んで編むので、通信が
                遅れたり途切れたりしても、先読みした分は次のパスがすでに機器にある。[2] のない機器は 1(1 段ずつ)。
                ACK は送った順にしか来ないので、先頭の段以外の ACK は従来どおり捨てる。数を超えて送ると NAK 6。 */
const KC_PROTO_VER = 3;
const KC_PREFETCH_MAX = 16;   // READY [2] の上限(これより大きい値はここで丸める)
const KC_SIM_PREFETCH = 4;    // 模擬サーバが READY [2] で返す先読みの段数
const KC_CAL_PROTO = 3;   // READY の版がこれ以上の機器は空通しが要る
/* NAK [3] のエラーコード(仕様書 6.3.4)。機器が返した理由をそのまま画面と通信ログに出す。 */
const KC_NAK_MSG = { 1: "kc.nak.1", 2: "kc.nak.2", 3: "kc.nak.3", 4: "kc.nak.4", 5: "kc.nak.5", 6: "kc.nak.6" };   // 辞書のキー(tr で引く)
/* ---- キャリッジ制御 (v3) ---- */
/* STATUS [1] 段階 / [2] キャリッジの位置 / [3] 今の動き / [4] 次に動かす向き */
const KC_PHASE = ["kc.phase.0", "kc.phase.1", "kc.phase.2", "kc.phase.3", "kc.phase.4", "kc.phase.5"];   // 辞書のキー
const KC_SIDE = ["kc.side.0", "kc.side.1", "kc.side.2"];
const kcPhaseText = (ph) => (KC_PHASE[ph] ? tr(KC_PHASE[ph]) : tr("kc.phaseN", { ph }));
/* STATUS [6] 空通しの不一致の理由(ビット) / [7] 編み込み中の警告(ビット)。機器の calErrText と同じ文 */
const KC_CAL_ERR = [1, 2, 4, 8, 16, 32, 64, 128].map((b) => [b, "kc.calErr." + b]);   // [ビット, 辞書のキー]
const KC_WARN = [1, 2, 4].map((b) => [b, "kc.warn." + b]);
const kcBitsText = (v, tbl) => tbl.filter(([b]) => v & b).map(([, k]) => tr(k)).join(tr("sep.slash"));
const kcI16 = (d, o) => { const v = d[o] | (d[o + 1] << 8); return v >= 0x8000 ? v - 0x10000 : v; };
/* STATUS(24〜40byte)を読む。区間(wins)と pos はカーソル(パターンの目1)を0とした針位置で、右が+。
   pos はキャリッジ(選針位置)のいまの針位置で、機器が位置を合わせられているときだけ入る(rev.32 の機器から。それ以前は null)。
   curs は空通しで検知したカーソル(rev.34 の機器から。40byte 未満なら null)。[0] 往路 / [1] 復路 それぞれ
   { list: その向きで最初に検知したカーソルを 0 とし、2 つめ以降は進行方向へ何目あとか(4 つまで), over: 5 つ以上あった }。
   カーソルの位置に使うのは右へ動かしたパスだけ(rev.51)で、そちらが 1 つ([0])なら正常 */
function kcParseStatus(d) {
  if (!d || d[0] !== KC_TAG.STATUS || d.length < 24) return null;
  const nwin = Math.min(2, d[10]);
  return {
    phase: d[1], side: d[2], move: d[3], next: d[4], start: d[5], err: d[6], warn: d[7], count: d[8] | (d[9] << 8),
    nwin, pc3: !!(d[11] & 1), calibrated: !!(d[11] & 2), carAsk: !!(d[11] & 4), off: kcI16(d, 12),
    wins: [[kcI16(d, 14), kcI16(d, 16)], [kcI16(d, 18), kcI16(d, 20)]].slice(0, nwin), trav: d[22] | (d[23] << 8),
    pos: d.length >= 27 && (d[26] & 1) ? kcI16(d, 24) : null,
    curs: d.length >= 40 ? [0, 1].map((p) => {
      const n = Math.min(4, (d[27] >> (p * 3)) & 7);
      return { list: Array.from({ length: n }, (_, i) => (i ? kcI16(d, 28 + p * 6 + (i - 1) * 2) : 0)), over: !!(d[27] & (p ? 0x80 : 0x40)) };
    }) : null,
  };
}
/* 模擬サーバ用に STATUS を組む(kcParseStatus の逆) */
function kcFrameStatus(s) {
  const b = new Uint8Array(40), w16 = (o, v) => { b[o] = v & 0xff; b[o + 1] = (v >> 8) & 0xff; };
  b[0] = KC_TAG.STATUS; b[1] = s.phase | 0; b[2] = s.side | 0; b[3] = s.move | 0; b[4] = s.next | 0; b[5] = s.start | 0;
  b[6] = s.err | 0; b[7] = s.warn | 0; w16(8, s.count | 0); b[10] = (s.wins || []).length;
  b[11] = (s.pc3 ? 1 : 0) | (s.calibrated ? 2 : 0) | (s.carAsk ? 4 : 0); w16(12, s.off | 0);
  (s.wins || []).slice(0, 2).forEach(([lo, hi], i) => { w16(14 + i * 4, lo); w16(16 + i * 4, hi); });
  w16(22, s.trav | 0);
  if (s.pos != null) { w16(24, s.pos | 0); b[26] = 1; }
  (s.curs || []).slice(0, 2).forEach((c, p) => {     // 空通しで検知したカーソル(往路・復路)
    const L = (c && c.list) || [], n = Math.min(4, L.length);
    b[27] |= (n << (p * 3)) | (c && c.over ? (p ? 0x80 : 0x40) : 0);
    for (let i = 1; i < n; i++) w16(28 + p * 6 + (i - 1) * 2, (L[i] | 0) - (L[0] | 0));
  });
  return b;
}
/* 空通しで検知したカーソルの表示。最初を 0、2 つめ以降は進行方向へ何目あとか("0, +1目")。なければ「なし」 */
const kcCurText = (c) => (c && c.list.length ? c.list.map((v, i) => (i === 0 ? "0" : `${v > 0 ? "+" : ""}${v}`)).join(", ") + (c.list.length > 1 ? tr("kc.cur.unit") : "") + (c.over ? " …" : "") : tr("kc.cur.none"));
const kcCalOk = (st) => !!(st && st.calibrated && (st.phase === 4 || st.phase === 5));
/* 次に押すボタン (rev.76)。接続から編み始めまでの手順のうち、いま押せて次に押すべきボタンだけをオレンジ (KC_NEXT) にし、
   ほかの押せるボタンは落ち着いた灰色 (KC_IDLE) にする。KC_STEPS は編み機コントロールの手順の帯 (検索 → M5キャリコンを選ぶ →
   空通し → スタート → 編む) の辞書キー (kc.step.*) */
const KC_NEXT = { background: "#f5a623", color: "#1d1d1d", border: "1px solid #ffd27a", boxShadow: "0 0 0 3px rgba(245,166,35,.35)" };
const KC_IDLE = { background: "#333a46", color: "#d7dbe2", border: "1px solid #444c5c" };
const KC_STEPS = ["search", "pick", "calib", "start", "knit"];
const kcDirText = (n) => (n === 1 ? tr("kc.dir.1") : n === 2 ? tr("kc.dir.2") : "");
const kcArrow = (n) => (n === 1 ? "◀" : n === 2 ? "▶" : "・");
/* 機器の LCD と同じ案内文(音声ガイドの内容)。st = STATUS。
   置き場所の案内 (段階 1): rev.74 の機器は開始側を指定しない (STATUS [5] = 2) ので「ポイントカムの外に置いて左右どちらかへ」。
   rev.73 までの機器は [5] の開始側 (0 右端 / 1 左端) へ置いて決まった向きへ動かす */
function kcGuide(st) {
  if (!st) return tr("kc.guide.none");
  const lr = kcDirText(st.next);
  switch (st.phase) {
    case 0: return tr("kc.guide.p0");
    case 1: return st.start === 0 || st.start === 1 ? tr("kc.guide.p1", { end: tr(KC_SIDE[st.start]), lr }) : tr("kc.guide.p1any");
    case 2: return tr("kc.guide.p2", { side: tr(st.next === 1 ? "kc.lr.L" : "kc.lr.R") });
    case 3: return tr("kc.guide.p3", { lr });
    case 4: return tr("kc.guide.p4");
    case 5: return tr("kc.guide.p5", { lr });
    default: return "";
  }
}
const kcNakMsg = (code) => (KC_NAK_MSG[code] ? tmsg(KC_NAK_MSG[code]) : tmsg("kc.nak.unknown", { code }));
const kcNakText = (code) => trMsg(kcNakMsg(code));
const kcPalBytes = (pal) => padPalette(pal).flatMap((h) => { const { r, g, b } = hexToRgb(h); return [r, g, b]; });
const kcU16 = (v) => [v & 0xff, (v >> 8) & 0xff]; // little-endian（段番号/段数は2byte=最大65535, 1000段対応）
function kcPackRow(row) { // bit0=左端の目(目1)、各バイトLSB→MSB、1=マーク。PC10/U-BOXと同一方向(左端=先頭)
  const n = row.length, b = new Uint8Array(Math.ceil(n / 8));
  for (let i = 0; i < n; i++) if (row[i]) b[i >> 3] |= 1 << (i & 7); // 目i(左端=0) → bit i
  return b;
}
const kcFrameModeEnter = (w, rows, kf, passes = 1, pal = DEFAULT_PALETTE) => Uint8Array.from([KC_TAG.MODE_ENTER, ...kcU16(w), ...kcU16(rows), kf & 0xff, clamp(passes | 0, 1, MAX_PASS), ...kcPalBytes(pal)]);
const kcFrameRow = (idx, row, kf, ctrl, dir, pno = 1, colorNo = 1) => Uint8Array.from([KC_TAG.ROW_DATA, ...kcU16(idx), kf & 0xff, ctrl & 0x0f, dir & 1, ...kcU16(row.length), ...kcPackRow(row), pno & 0xff, colorNo & 0xff]);
const kcFrameStop = () => Uint8Array.from([KC_TAG.STOP]);
/* CALIB [開始側][フラグ]。開始側は rev.74 の機器は読まない(古い機器のために "R" = 0 を送る)。フラグ(rev.53): bit0 = キャリッジの接続確認を無視して始める / bit1 = 接続確認の問い合わせをやめる。
   rev.52 までの機器はフラグを読まない(問い合わせもしない) */
const KC_CALIB_IGNORE_CAR = 1, KC_CALIB_CANCEL_CAR = 2;
const kcFrameCalib = (side, flags = 0) => Uint8Array.from([KC_TAG.CALIB, side === "L" ? 1 : 0, flags]);
const kcFrameBye = () => Uint8Array.from([KC_TAG.BYE]);
const kcHex = (b) => Array.from(b).map((x) => x.toString(16).padStart(2, "0")).join(" ");
/* WebSocket の受信データを Uint8Array にする。binaryType = "arraybuffer" を指定しているので通常は
   ArrayBuffer だが、TypedArray で渡す実装や別のレルム(iframe など)から来た ArrayBuffer でも
   取りこぼさないよう、instanceof ではなく byteLength の有無で判定する。
   文字列や Blob(binaryType の既定)は対象外なので null を返す。 */
const asBytes = (data) => {
  if (!data || typeof data === "string") return null;
  if (ArrayBuffer.isView(data)) return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  return typeof data.byteLength === "number" ? new Uint8Array(data) : null;
};
function kcBits(bytes) { // 送出バイト列から表示順(左→右)で復元
  if (bytes[0] !== KC_TAG.ROW_DATA) return null;
  const w = bytes[6] | (bytes[7] << 8), d = bytes.subarray(8);
  let s = ""; for (let p = 0; p < w; p++) { s += ((d[p >> 3] >> (p & 7)) & 1) ? "X" : "."; } return s; // bit0=左端(目1)
}

/* 添付のピクセルアヒルをサンプル図案に、各変換を適用したプレビューアイコン */
const DUCK = [
  ".....XXXXX............", "....XXXXXXX...........", "...XXXXXXXXX..........", ".XXXXXXXXXXX..........",
  ".XXXXXXXXXXX..........", ".XXXXXXXXXXX..........", "....XXXXXXXX..........", ".....XXXXXX...........",
  ".....XXXXX...........X", "....XXXXXX..........XX", "...XXXXXXX........XXXX", "..XXXXXXXX........XXXX",
  "..XXXXXXXX.....XXXXXXX", ".XXXXXXXXXX..XXXXXXXXX", ".XXXXXXXXXXXXXXXXXXXXX", "XXXXXXXXXXXXXXXXXXXXX.",
  "XXXXXXXXXXXXXXXXXXXXXX", "XXXXXXXXXXXXXXXXXXXXXX", "XXXXXXXXXXXXXXXXXXXXXX", ".XXXXXXXXXXXXXXXXXXXX.",
  ".XXXXXXXXXXXXXXXXXXX..", "..XXXXXXXXXXXXXXXXXX..", "...XXXXXXXXXXXXXXXX...", "....XXXXXXXXXXXXX.....",
].map((s) => [...s].map((ch) => (ch === "X" ? 1 : 0)));
const DUCK_MIRROR = [
  "XXXXXXXXXXXXXXXXXXXXXXXX..XXXXXXXXXXXXXXXXXXXXXXXX",
  "X......................X..X......................X",
  "X......................X..X......................X",
  "X...........XXXX.......X..X.......XXXX...........X",
  "X..........XXXXXX......X..X......XXXXXX..........X",
  "X..........XXXXXXX.....X..X.....XXXXXXX..........X",
  "X..........XXXXXXXX....X..X...XXXXXXXXX..........X",
  "X..........XXXXXXXX....X..X....XXXXXXXX..........X",
  "X..........XXXXX.......X..X.......XXXXX..........X",
  "X...X.......XXXX.......X..X.......XXXX.......X...X",
  "X...XX.......XXXX......X..X......XXXX.......XX...X",
  "X...XXX......XXXXX.....X..X.....XXXXX......XXX...X",
  "X...XXXXX...XXXXXXX....X..X....XXXXXX....XXXXX...X",
  "X...XXXXXX.XXXXXXXX....X..X...XXXXXXXX..XXXXXX...X",
  "X...XXXXXXXXXXXXXXXX...X..X...XXXXXXXXXXXXXXXX...X",
  "X...XXXXXXXXXXXXXXXX...X..X...XXXXXXXXXXXXXXXX...X",
  "X...XXXXXXXXXXXXXXXX...X..X...XXXXXXXXXXXXXXXX...X",
  "X...XXXXXXXXXXXXXXXX...X..X...XXXXXXXXXXXXXXXX...X",
  "X....XXXXXXXXXXXXXX....X..X...XXXXXXXXXXXXXXX....X",
  "X.....XXXXXXXXXXXX.....X..X....XXXXXXXXXXXXX.....X",
  "X......XXXXXXXXXXX.....X..X.....XXXXXXXXXXX......X",
  "X........XXXXXXXX......X..X......XXXXXXXX........X",
  "X......................X..X......................X",
  "XXXXXXXXXXXXXXXXXXXXXXXX..XXXXXXXXXXXXXXXXXXXXXXXX",
].map((s) => [...s].map((ch) => (ch === "X" ? 1 : 0)));
const DUCK_CHEVRON = [
  "XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX",
  "X.....................XX.....................X",
  "X.....................XX.....................X",
  "X..........XXXX.......XX.......XXX...........X",
  "X.........XXXXXX......XX......XXXXX..........X",
  "X.........XXXXXXX.....XX....XXXXXXXX.........X",
  "X.........XXXXXXXX....XX....XXXXXXXX.........X",
  "X.........XXXXX.......XX......XXXXXX.........X",
  "X..........XXXX.......XX.......XXXX..........X",
  "X...X.......XXX.......XX.......XXX.......X...X",
  "X...XXX.....XXXX......XX......XXXX......XX...X",
  "X...XXXXX..XXXXXX.....XX.....XXXXX...XXXXX...X",
  "X...XXXXXX.XXXXXXX....XX....XXXXXXX.XXXXXX...X",
  "X...XXXXXXXXXXXXXX....XX....XXXXXXXXXXXXX....X",
  "X...XXXXXXXXXXXXXX....XX...XXXXXXXXXXXXXXX...X",
  "X...XXXXXXXXXXXXXX....XX...XXXXXXXXXXXXXXX...X",
  "X...XXXXXXXXXXXXXX....XX....XXXXXXXXXXXXX....X",
  "X....XXXXXXXXXXXX.....XX.....XXXXXXXXXXX.....X",
  "X.....XXXXXXXXXX......XX......XXXXXXXXX......X",
  "X.......XXXXXXX.......XX.......XXXXXXX.......X",
  "X.....................XX.....................X",
  "XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX",
].map((s) => [...s].map((ch) => (ch === "X" ? 1 : 0)));
const KC_ICON = { orig: DUCK, invert: bmInvert(DUCK), hflip: bmHflip(DUCK), vscale: bmVscale(DUCK), hscale: bmHscale(DUCK), mirror: DUCK_MIRROR, chevron: DUCK_CHEVRON };
function Icon({ bmp, px = 28, frame = true }) {
  const h = bmp.length, w = bmp[0].length, rects = [];
  for (let y = 0; y < h; y++) { let x = 0; while (x < w) { if (bmp[y][x]) { let e = x; while (e < w && bmp[y][e]) e++; rects.push(<rect key={y * w + x} x={x} y={y} width={e - x} height={1} />); x = e; } else x++; } }
  return (
    <svg width={px} height={px} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="xMidYMid meet" shapeRendering="crispEdges" className="fill-current">
      {frame && <rect x="0" y="0" width={w} height={h} fill="none" stroke="currentColor" strokeWidth="0.7" opacity="0.3" />}
      {rects}
    </svg>
  );
}

/* 編み機コントロール本体：doc の色番号グリッドに変換を非破壊で適用し、パス段へ展開(expandPassRows)してWS転送する。
   スタート/ストップ トグル → ハンドシェイク(MODE_ENTER→READY) → ROW_DATA送信→ACKで次段を自動送出。
   編段はループ(最終段→先頭)。転送済み(紫)は直近1段のみ。縦2倍/横2倍は表示等倍でkeyFlags通知のみ。 */
/* サブネット取得：手動URLのArduino/M5Stackへ 0x10(HELLO) を送り、応答 0x90(INFO)=[接続元IP 4byte][ホスト名 UTF-8]
   を受けて、接続元IP(=このPCのLAN IP)からサブネットを算出する。ホスト名で各コントローラーを区別する。
   探索はポーリングせず、「検索」ボタン押下時のみ /24 を1回走査して応答機(=M5Stack編み機コントローラー等)を一覧化する。 */
/* 検索サブネットの候補。家庭用ルーター／M5Stack のAPでよく使われるプライベートIPの /24 を並べ、
   最後の「直接入力」でどの /24 でも打ち込めるようにする。値はいずれも先頭3オクテット。 */
const SUBNET_PRESETS = ["192.168.0", "192.168.1", "10.0.0", "172.16.0"];
/* 探索の既定サブネット(先頭3オクテット)と接続先の初期値。前回つないだ機器の記憶がないときに使う。
   公開版は一般的なプライベートIPの 192.168.1 にする(rev.51) */
const DEFAULT_SUBNET = "192.168.1";
const DEFAULT_URL = `ws://${DEFAULT_SUBNET}.50:21075`;
const SUBNET_MANUAL = "__manual__";
/* 走査の並列数と待ち時間。1周目は短く全体を流し、TCPは開いたのに INFO を返さなかった相手だけ
   2周目で長めに待ち直す(機器のクライアントスロットが前回の探索で埋まっていて応答が遅れる場合の取りこぼし対策)。 */
const SCAN_CONC = 24, SCAN_TIMEOUT_MS = 700;
const SCAN_RETRY_CONC = 4, SCAN_RETRY_TIMEOUT_MS = 1800;

/* 要素の幅を測る(ResizeObserver)。SVG を実寸の座標で描いて、文字が伸び縮みしないようにする */
function useWidth(ref, init = 600) {
  const [w, setW] = useState(init);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver((es) => { const cw = Math.round(es[0].contentRect.width); if (cw > 0) setW(cw); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return w;
}
/* 値をなめらかに追う(表示用)。target が変わると ms かけて直線で移る。STATUS は動いている間 0.25 秒ごとに届くので、
   その間を埋めてキャリッジの絵を連続して動かす(rev.39)。 */
function useGlide(target, ms = 280) {
  const [v, setV] = useState(target);
  const g = useRef({ from: target, to: target, cur: target, t0: 0, raf: 0 });
  useEffect(() => {
    const s = g.current;
    if (target === s.to) return;
    s.from = s.cur; s.to = target; s.t0 = performance.now();
    cancelAnimationFrame(s.raf);
    const tick = (now) => {
      /* rAF の時刻はフレームの始まりなので、ここで測った t0 より前のことがある。負にすると逆向きへはみ出すので 0 で止める */
      const k = Math.min(1, Math.max(0, (now - s.t0) / ms));
      s.cur = s.from + (s.to - s.from) * k;
      setV(s.cur);
      if (k < 1) s.raf = requestAnimationFrame(tick);
    };
    s.raf = requestAnimationFrame(tick);
  }, [target, ms]);
  useEffect(() => () => cancelAnimationFrame(g.current.raf), []);
  return v;
}
/* キャリッジの針位置(カーソル基準)を決める (rev.71。CarriageBed の説明の規則)。T は直前の状態 { pos, move, k0, last, rest, from, ph } で、
   ここで書き換える。i: moving・move(1 左へ / 2 右へ)・cnt(st.count)・ok(空通し済み)・pos(st.pos)・ph(段階)・side(0 右端 / 1 左端 / 2 不明)・d0・d1 */
function kcCarriagePos(T, i) {
  const { moving, move, cnt, ok, pos, ph, side, d0, d1 } = i;
  const end = (sd) => (sd === 1 ? d0 : sd === 0 ? d1 : (d0 + d1) / 2);
  let p;
  if (moving) {
    const sgn = move === 2 ? 1 : -1;
    /* 動き出したときは、いま描いている位置から数え始める。st.count が止まる前の続き(同じトラバースの再開や、OCD が
       切り替わる前の数目)なら止まったときの数から、数え直していれば 0 から数える。動いている間に向きが変わった・
       数え直した(新しいトラバース)ときも、いま描いている位置から 0 で数え始める */
    if (T.from == null) { T.from = T.pos != null ? T.pos : (move === 2 ? d0 : d1); T.k0 = cnt >= (T.rest || 0) ? (T.rest || 0) : 0; }
    else if (T.move !== move || cnt < T.last) { T.from = T.pos != null ? T.pos : T.from; T.k0 = 0; }
    const target = ok && pos != null ? pos : ok ? T.from : T.from + sgn * Math.max(0, cnt - T.k0);
    const cur = T.pos != null ? T.pos : target;
    p = sgn > 0 ? Math.max(cur, target) : Math.min(cur, target);   // 進行方向の逆へは戻さない
    T.last = cnt; T.rest = cnt;
  } else {
    if (ok && pos != null) p = pos;
    /* 空通し待ち(いる側 = 機器が数えた最後の向き。rev.73 までの機器は開始側を「いる側」にした)と、空通しが済んだとき
       (復路で開始側の端に戻っている)は「いる側」の端。分からなければ中央 */
    else if (ph === 1 || T.pos == null || (ph === 4 && (T.ph === 2 || T.ph === 3))) p = end(side);
    else p = T.pos;
    T.from = null;
  }
  p = Math.min(d1, Math.max(d0, p));
  T.pos = p; T.move = moving ? move : 0; T.ph = ph;
  return p;
}
/* キャリッジ表示(パターンの上)。編み機のベッドを横長に描き、キャリッジがいまどこにあるか、
   次に右から左へ / 左から右へ動かすのかを矢印で示す。空通しが済んでいれば、選針区間・ポイントカム(PC1..)・
   カーソル(目1)をカーソル基準の針位置で並べる。
   ─ キャリッジの位置 (rev.39) ─
   キャリッジは実際にいる場所に置き、矢印はそこから動かす向きへ出す。右へ動かす指示は「ベッドの左側に置いたキャリッジ + 右矢印」、
   左へ動かす指示は「右側 + 左矢印」になる。位置はつねに連続させ、左右へ飛ばさない (rev.71。kcCarriagePos):
   ・機器が針位置を合わせられているとき(st.pos) … その針位置
   ・動いていて針位置がまだ分からないとき … 空通し済みなら今の位置のまま(区間に入って針位置が分かるまで端で待つ)。空通しの前
     (往路・復路)は、動き出した位置から、動き出してから数えた針(st.count の増え)ぶん進行方向へ進める
   ・止まっていて針位置が分からないとき … 今の位置のまま。空通し待ちと最初(位置がまだない)はいる側の端(st.side。不明なら中央)
   ・動いている間は進行方向の逆へは戻さない(推定より針位置が遅れていれば、追いつくまで待つ)
   rev.70 までは、止まっていて針位置が分からないと「いる側」(最後に動いた向き)の端へ置いていたので、動き出した瞬間
   (機器の「いる側」は行き先に変わっている)や途中で一息ついたときに行き先の端へ飛び、針位置が分かると途中へ戻っていた。
   また、動き出した位置から st.count ぶん進めていたが、st.count は OCD が切り替わるまでの数目は前のトラバースの続きを数える
   ので、出だしで大きく進んでいた。描く位置は useGlide でなめらかに移す。
   mode: "live" = 空通しのできる機器(v3)または模擬サーバ / "none" = 未接続 / "v2" = 表示専用の機器 */
function CarriageBed({ st, mode }) {
  const boxRef = useRef(null);
  const W = Math.max(260, useWidth(boxRef, 640)), H = 100, mx = 80;
  const ok = mode === "live" && kcCalOk(st);
  const wins = ok ? st.wins : [];
  let d0 = -60, d1 = 60;
  if (wins.length) {
    const lo = Math.min(0, ...wins.map((w) => w[0])), hi = Math.max(0, ...wins.map((w) => w[1]));
    const pad = Math.max(6, Math.round((hi - lo) * 0.15));
    d0 = lo - pad; d1 = hi + pad;
  }
  const span = W - 2 * mx, step = span / (d1 - d0);
  const X = (v) => mx + (v - d0) * step;
  const live = mode === "live" && !!st;
  /* 空通しを左端から始めた (ポイントカムの番号の順)。rev.74 の機器は動かした向きで決まり、まだなら 2 */
  const startL = live && st.start === 1;
  const startKnown = live && (st.start === 0 || st.start === 1);
  const moving = live && st.move > 0;
  const ph = live ? st.phase : -1;
  const cnt = live ? Math.max(0, st.count | 0) : 0;
  /* 空通しの往路・復路で動いたあと止まったとき。機器は向きが変わるまで往路・復路のままなので、次の向きは
     往路なら戻る向き(往路の端まで来たら戻す)、復路なら判定待ち(止まって 1.5 秒で判定する)として出す */
  const calStop = live && !moving && cnt > 0 && (ph === 2 || ph === 3);
  /* 動かす向き: 移動中はその向き、止まっていれば次に動かす向き。未接続なら矢印なし(空通しは左右どちらからでもよい。rev.74) */
  const dirN = !live ? 0 : moving ? st.move : calStop ? (ph === 2 ? 3 - (st.next || 1) : 0) : st.next;
  /* いる側の端(止まっているとき): 0 右端 / 1 左端 / 2 不明 */
  const sideN = live ? st.side : 2;
  const cw = 72, ch = 26, cy = 6;
  /* キャリッジの針位置(カーソル基準)。trk に直前の位置と動きを覚える (rev.71。kcCarriagePos) */
  const trk = useRef({ pos: null, move: 0, k0: 0, last: 0, rest: 0, from: null, ph: -1 });
  const posN = !live ? (d0 + d1) / 2 : kcCarriagePos(trk.current, { moving, move: st.move, cnt, ok, pos: st.pos, ph, side: sideN, d0, d1 });
  const cx = useGlide(Math.min(W - cw / 2 - 2, Math.max(cw / 2 + 2, X(posN))));
  const lr = dirN === 1 ? tr("bed.rl") : dirN === 2 ? tr("bed.lr") : "";
  const lrW = (left) => tr(left ? "kc.lr.L" : "kc.lr.R");        // 左 / 右
  const endW = tr(startL ? "kc.side.1" : "kc.side.0");            // 左端 / 右端 (rev.73 までの機器の置き場所の案内)
  const label = mode === "v2" ? "" : !live ? tr("bed.idle")
    : moving ? tr("bed.moving", { d: lrW(dirN === 1) })
    : calStop ? (ph === 2 ? tr("bed.calOutStop", { a: lrW(dirN !== 1), b: lrW(dirN === 1) }) : tr("bed.calRetStop"))
    : ph === 1 ? (startKnown ? tr("bed.cal1", { at: endW, d: lrW(dirN === 1) }) : tr("bed.cal1any"))
    : ph === 2 ? tr("bed.calOut", { d: lrW(dirN === 1) })
    : ph === 3 ? tr("bed.calRet", { d: lrW(dirN === 1) })
    : ph >= 4 ? tr("bed.move", { lr }) : tr("bed.start");
  const col = moving ? "#4fd18b" : ph >= 1 && ph <= 3 ? "#6cc4ff" : "#f5a623";
  /* 矢印: キャリッジの進む側へ。端で場所がなければ最低 40px */
  const room = dirN === 1 ? cx - cw / 2 - 10 : W - (cx + cw / 2) - 10;
  const L = Math.max(40, Math.min(220, room));
  const ax0 = dirN === 1 ? cx - cw / 2 - 6 : cx + cw / 2 + 6, ax1 = dirN === 1 ? ax0 - L : ax0 + L, ay = cy + ch / 2;
  /* 向きの文字は矢印の上の中央。画面からはみ出さないよう、おおよその幅(全角 13px)で内側へ寄せる。
     矢印がないとき(判定待ち)はキャリッジの横、ベッドの中央の側に出す */
  const lw = label.length * (LANG === "ja" ? 13 : 7.5), lx = Math.min(W - lw / 2 - 2, Math.max(lw / 2 + 2, (ax0 + ax1) / 2));
  const nearR = cx > W / 2, lxNo = nearR ? cx - cw / 2 - 8 : cx + cw / 2 + 8;
  /* ポイントカムの番号: 往路で出会った順。右端から始めた(往路が左へ)なら区間の右端が PC1 */
  const cams = [];
  wins.forEach(([lo, hi], i) => { cams.push([startL ? lo : hi, `PC${2 * i + 1}`], [startL ? hi : lo, `PC${2 * i + 2}`]); });
  const tickStep = d1 - d0 > 160 ? 20 : 10, ticks = [];
  for (let v = Math.ceil(d0 / tickStep) * tickStep; v <= d1; v += tickStep) ticks.push(v);
  const sgn = (v) => (v > 0 ? `+${v}` : `${v}`);
  return (
    <div ref={boxRef} data-testid="kc-bed" style={{ width: "100%", minWidth: 0 }}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={tr("bed.aria", { label })} style={{ display: "block" }}>
        <text x={4} y={H - 4} fontSize={11} fill="#8b93a1">{tr("bed.left")}</text>
        <text x={W - 4} y={H - 4} fontSize={11} fill="#8b93a1" textAnchor="end">{tr("bed.right")}</text>
        {/* ベッド */}
        <rect x={X(d0)} y={58} width={span} height={10} rx={3} fill="#2a3240" stroke="#3a4352" />
        {ticks.map((v) => <line key={v} x1={X(v)} x2={X(v)} y1={68} y2={72} stroke="#4a5262" />)}
        {/* 選針区間 */}
        {wins.map(([lo, hi], i) => <rect key={i} data-testid="kc-win" x={X(lo) - step / 2} y={55} width={Math.max(2, (hi - lo + 1) * step)} height={16} rx={2} fill="rgba(245,166,35,0.30)" stroke="#f5a623" />)}
        {/* ポイントカム */}
        {cams.map(([v, n]) => (
          <g key={n}>
            <line x1={X(v)} x2={X(v)} y1={42} y2={58} stroke="#f5a623" strokeWidth={2} />
            <text x={X(v)} y={40} fontSize={10} fill="#f5a623" textAnchor="middle">{n}</text>
            <text x={X(v)} y={83} fontSize={10} fill="#aab1bd" textAnchor="middle">{sgn(v)}</text>
          </g>
        ))}
        {/* カーソル (パターンの目1) */}
        {ok && (<g data-testid="kc-cursor">
          <path d={`M ${X(0) - 6} 44 L ${X(0) + 6} 44 L ${X(0)} 54 Z`} fill="#6cc4ff" />
          <line x1={X(0)} x2={X(0)} y1={54} y2={72} stroke="#6cc4ff" strokeWidth={1.5} />
          <text x={X(0)} y={95} fontSize={10} fill="#6cc4ff" textAnchor="middle">{tr("bed.cursor")}</text>
        </g>)}
        {!ok && mode !== "v2" && <text x={W / 2} y={88} fontSize={11} fill="#5f6875" textAnchor="middle">{tr("bed.hint")}</text>}
        {mode === "v2" && <text x={W / 2} y={30} fontSize={12} fill="#8b93a1" textAnchor="middle">{tr("bed.v2")}</text>}
        {/* キャリッジと動かす向き (data-cx = 描いているキャリッジの中心。試験用) */}
        {mode !== "v2" && (<g data-testid="kc-carriage-icon" data-cx={Math.round(cx)} data-dir={dirN} opacity={live ? 1 : 0.55}>
          <rect x={cx - cw / 2} y={cy} width={cw} height={ch} rx={5} fill="#3b4252" stroke={col} strokeWidth={2} />
          <text x={cx} y={cy + 17} fontSize={11} fill="#e6e9ee" textAnchor="middle">{tr("bed.carriage")}</text>
          {dirN > 0 && (<>
            <line x1={ax0} x2={ax1 + (dirN === 1 ? 12 : -12)} y1={ay} y2={ay} stroke={col} strokeWidth={6} />
            <path d={dirN === 1 ? `M ${ax1} ${ay} L ${ax1 + 14} ${ay - 9} L ${ax1 + 14} ${ay + 9} Z` : `M ${ax1} ${ay} L ${ax1 - 14} ${ay - 9} L ${ax1 - 14} ${ay + 9} Z`} fill={col} />
          </>)}
          {label && <text data-testid="kc-dir" x={dirN > 0 ? lx : lxNo} y={dirN > 0 ? ay - 7 : ay + 5} fontSize={13} fontWeight="bold" fill={col} textAnchor={dirN > 0 ? "middle" : nearR ? "end" : "start"} stroke="#151b24" strokeWidth={3} paintOrder="stroke">{label}</text>}
        </g>)}
      </svg>
    </div>
  );
}

const KC_IP_NONE = "?";   // 接続元IPを取得できなかった印(表示は tr("kc.ipNa"))
function KnitControl({ doc, onClose, onRunningChange, lastConn, onConnInfo, onDeviceBye }) {
  /* 前回つないだ機器を親から受け取る(コンポーネントはアンマウントで状態を失うため、記憶は親が持つ)。
     あれば各入力の初期値にし、開いた直後に自動で接続し直す(7.6)。 */
  const seedUrl = (lastConn && lastConn.url) || DEFAULT_URL;
  const seedSubnet = (lastConn && lastConn.subnet) || ((seedUrl.match(/(\d+\.\d+\.\d+)\.\d+/) || [])[1] || DEFAULT_SUBNET);
  const seedPort = (lastConn && lastConn.port) || ((seedUrl.match(/:(\d+)/) || [])[1] || "21075");
  const autoConn = !!(lastConn && lastConn.url);
  /* 図案は色番号のまま扱う(詰め直さない)。色番号 p = 第pパスで、使っていない番号は空のパスになる。 */
  const base = doc.grid || [];
  /* 1デザイン段あたりのパス数。設定した色数と、実際に使っている最大の色番号の大きいほうを採る。
     ここを「使っている色数」だけで決めると、色数=3で色3が未使用のときに
     カード書き出し(3パス)と転送(2パス)が食い違う。docEntry() と同じ式にそろえること。 */
  const passN = useMemo(() => passCount(clamp(Math.max(maxColorNo(base), doc.colors || 0), 1, MAX_COLOR_NO)), [base, doc.colors]);
  const kcPal = useMemo(() => padPalette(doc.palette), [doc.palette]); // 編みパターン表示と対応する配色
  const [invert, setInvert] = useState(false);
  const [hflip, setHflip] = useState(false);
  const [fold, setFold] = useState(0);
  const [vx, setVx] = useState(1);
  const [hx, setHx] = useState(1);
  const [dir, setDir] = useState(KC_DIR_INIT);
  const [doneRow, setDoneRow] = useState(null);
  const [pending, setPending] = useState(null);   // 送ったが ACK をまだ受けていない段の先頭(機器が次に編む / 編んでいる段)
  /* 先読み (rev.65)。inflight = 送ったが ACK をまだ受けていない段(送った順)。depth = 機器が READY [2] で知らせた段数 */
  const [inflight, setInflight] = useState([]);
  const [depth, setDepth] = useState(1);
  const [cursor, setCursor] = useState(() => headIdx(KC_DIR_INIT, (doc.grid || []).length)); // 初期の送り方向に対応する先頭段
  const cursorRef = useRef(headIdx(KC_DIR_INIT, (doc.grid || []).length));
  const [stopped, setStopped] = useState(false);
  const [running, setRunning] = useState(false);
  const [ready, setReady] = useState(false);
  const [loops, setLoops] = useState(0);
  const [sim, setSim] = useState(true);
  const [simSec, setSimSec] = useState(0.5);
  /* キャリッジの接続確認(rev.53)。機器がキャリッジを確かめられず空通しを始めなかったとき(CALIB に NAK 5 /
     STATUS [11] bit2)、接続確認を無視して始めるか尋ねる。模擬サーバの「キャリッジなし」でも同じ応答を返す */
  const [carAsk, setCarAsk] = useState(false);
  const [simNoCar, setSimNoCar] = useState(false);
  const simNoCarRef = useRef(false);
  const [log, setLog] = useState([]);
  const [wsUrl, setWsUrl] = useState(seedUrl); // 既定ポート 21075 = ASCII"SR"(0x5253) リトルエンディアン
  const [wsState, setWsState] = useState(autoConn ? "reconnecting" : "idle");   // 接続状態(辞書 kc.ws.* のキー)
  const [connected, setConnected] = useState(false);
  const [selected, setSelected] = useState(null);
  const [subnet, setSubnet] = useState(seedSubnet);
  /* プルダウンが「直接入力」のときだけ true。候補に無い値(自動取得や手打ち)になったときも true にする。 */
  const [subnetManual, setSubnetManual] = useState(!SUBNET_PRESETS.includes(seedSubnet));
  const [port, setPort] = useState(seedPort);
  const [scanning, setScanning] = useState(false);
  const [scan, setScan] = useState({ done: 0, total: 0 });
  const [scanNote, setScanNote] = useState(null);   // 検索の結果メッセージ(0件のときの手がかりを出す)
  /* https のページからは ws:// の接続がブラウザに禁止される(混在コンテンツ)。探索も手動接続も
     すべて失敗して「1台も見つからない」ように見えるため、判定して画面に出す。
     file:// で開いたオフライン版や http:// のページでは起きない。 */
  const insecure = typeof window !== "undefined" && window.location && window.location.protocol === "https:";
  const [found, setFound] = useState([]);
  const [detectedIp, setDetectedIp] = useState(null);
  const [detecting, setDetecting] = useState(false);
  const subnetTouched = useRef(false);
  const scanOn = useRef(false);
  const [debug, setDebug] = useState(false); // 通信ログ/送信データ(デバッグ)の表示（初期値OFF）
  const debugRef = useRef(false);
  const [err, setErr] = useState(null);      // 転送エラー(READYタイムアウト / NAK / 接続断)の表示
  const [waitMs, setWaitMs] = useState(0);   // 応答待ちの経過時間(表示用)
  /* キャリッジ制御 (v3)。devVer = 機器が READY で返した版、cst = 機器から届いた最新の STATUS。
     版 3 以上の機器は空通しが済むまでスタートできない(needCal)。空通しの開始側は選ばない (rev.74。機器がキャリッジを
     動かした向きで決める。rev.73 までは親が開始側 calSide を持ち、機器の B ボタンで変わったら STATUS に合わせていた)。 */
  const [devVer, setDevVer] = useState(0);
  const [cst, setCst] = useState(null);
  const devVerRef = useRef(0), cstRef = useRef(null);
  /* 模擬サーバ(デバッグ)の STATUS。CALIB を受けると空通しの流れを返す */
  const simStRef = useRef({ phase: 0, side: 0, move: 0, next: 0, start: 0, err: 0, warn: 0, count: 0, calibrated: false, wins: [], off: 0, trav: 0 });

  const wsRef = useRef(null), timers = useRef([]), probeSockets = useRef(new Set());
  const runningRef = useRef(false), readyRef = useRef(false), pendingRef = useRef(null);
  const inflightRef = useRef([]), sendNextRef = useRef(null), depthRef = useRef(1);   // 先読み (rev.65)
  const simQRef = useRef([]), simBusyRef = useRef(false);   // 模擬サーバ: 届いた段を 1 段ずつ編む (rev.65)
  const waitFrom = useRef(0);                // 応答を待ち始めた時刻(0 = 待っていない)
  const readyTimer = useRef(null);           // READYハンドシェイクのタイムアウト
  const retryTimer = useRef(null);           // 接続の自動再試行。clearTimers()の対象外に置く(変換操作で消さない)
  const passNRef = useRef(passN), palRef = useRef(kcPal), txRef = useRef(null);  // MODE_ENTER / ROW_DATA の v2 追記部分に使う
  const dirRef = useRef(KC_DIR_INIT), patternRef = useRef(base), kfRef = useRef(0), simRef = useRef(true), simSecRef = useRef(0.5), ctrlRef = useRef(doc.control || []), handlerRef = useRef(() => {});

  const colorPattern = useMemo(() => kcDeriveColor(base, invert, hflip, fold, passN), [base, invert, hflip, fold, passN]);
  const tx = useMemo(() => expandPassRows(colorPattern, passN, dir), [colorPattern, passN, dir]);
  const pattern = tx.rows;                        // 実際に送る段(パス段)の並び
  const designRows = colorPattern.length;         // デザイン段数(表示の段番号はこちらで数える)
  const rows = pattern.length;                    // 送出段数 = デザイン段数 × パス数
  const width = pattern[0] ? pattern[0].length : 0;
  /* 開始段の初期値は展開前の段数で作られているため、パス展開後の段数に合わせ直す。
     段数が変わる(=パターンや色数が変わる)たびに先頭段へ戻す。転送中は親側で doc が固定される。 */
  const rowsRef = useRef(0);
  useEffect(() => {
    if (rowsRef.current === rows) return;
    rowsRef.current = rows;
    const c = headIdx(dirRef.current, rows);
    setCursor(c); cursorRef.current = c;
  }, [rows]);

  const txW = width * hx, txR = rows * vx;
  const over = txW > MAX_S; // 効果目数(送出目数×横2倍)が機械上限(240)を超過
  const kf = kcKf(invert, hflip, fold, vx, hx);
  const inRange = (i) => i >= 0 && i < rows;
  /* 空通しのできる相手: つないだ機器が v3 以上、または未接続で模擬サーバ(デバッグ)を使うとき */
  const calCapable = connected ? devVer >= KC_CAL_PROTO : (sim && debug);
  const needCal = calCapable && !kcCalOk(cst);   // ポイントカム・カーソルの位置がまだ(空通しが済んでいない)
  const noDevice = !connected && !(sim && debug);
  /* スタートできない理由。ポイントカム・カーソルの位置が機器とアプリに入っていなければ、空通しが済むまでスタートさせない。
     表示専用の機器(v2)は空通しがないので従来どおり。つないだ直後で READY の版をまだ受けていないときも待つ。 */
  const startWhy = noDevice ? tr("kc.why.connect")
    : needCal ? tr("kc.why.cal")
    : connected && devVer === 0 ? tr("kc.why.ready") : null;
  const calPh = cst ? cst.phase : 0;
  const calBusy = calCapable && (calPh === 2 || calPh === 3);   // 空通しの往路・復路の途中
  /* 次に押すボタン (rev.76): search = 検索 / pick = 見つかった M5キャリコン / calib = 空通し / start = スタート。
     探索中・接続中・空通しの往復中・READY 待ち・送信中は押すボタンがないので null (手順の帯には今していることを出す) */
  const linking = wsState === "connecting" || wsState === "reconnecting";
  const nextAct = running ? null
    : noDevice ? (scanning || linking ? null : found.length ? "pick" : "search")
    : needCal ? (calBusy || carAsk ? null : "calib")
    : !startWhy && !over ? "start" : null;
  const stepNow = running ? 4 : !noDevice ? (needCal ? 2 : 3) : found.length ? 1 : 0;   // 手順の帯の今の段 (KC_STEPS の添字)
  const nextMsg = nextAct ? tr("kc.next." + nextAct)
    : running ? tr("kc.next.knit") : scanning ? tr("kc.next.scanning") : linking ? tr("kc.next.connecting")
    : calBusy ? tr("kc.next.calBusy") : connected && devVer === 0 ? tr("kc.next.ready") : "";

  useEffect(() => { patternRef.current = pattern; txRef.current = tx; }, [pattern, tx]);
  useEffect(() => { passNRef.current = passN; }, [passN]);
  useEffect(() => { palRef.current = kcPal; }, [kcPal]);
  useEffect(() => { kfRef.current = kf; }, [kf]);
  useEffect(() => { dirRef.current = dir; }, [dir]);
  useEffect(() => { simRef.current = sim; }, [sim]);
  useEffect(() => { simSecRef.current = simSec; }, [simSec]);
  useEffect(() => { debugRef.current = debug; }, [debug]);
  useEffect(() => { runningRef.current = running; }, [running]);
  useEffect(() => { readyRef.current = ready; }, [ready]);
  useEffect(() => { pendingRef.current = pending; }, [pending]);
  useEffect(() => { cursorRef.current = cursor; }, [cursor]);
  /* 制御4bitはパスごとに送る。第1パスはデザイン段の制御＋指示記号、第2パス以降は保持している値
     (無ければ指示記号)。ファイル書き出し・編集画面の表示と同じ passControlOf を使う。 */
  const ctrlRows = useMemo(
    () => tx.rows.map((_, i) => passControlOf(doc.control, doc.passControl, tx.design[i], tx.pass[i], passN)),
    [tx, doc.control, doc.passControl, passN]);
  useEffect(() => { ctrlRef.current = ctrlRows; }, [ctrlRows]);
  useEffect(() => () => {
    timers.current.forEach(clearTimeout);
    clearTimeout(readyTimer.current); clearTimeout(retryTimer.current);
    probeSockets.current.forEach((w) => { try { w.close(); } catch (_) {} });
    /* 本接続も必ず閉じる。閉じ残すとブラウザはページが生きている間ソケットを保ち、
       機器のクライアントスロットを占有し続けるため、開き直したあとの探索・接続が通らなくなる。
       ハンドラを外してから閉じ、アンマウント後の状態更新と自動再試行が走らないようにする。 */
    const w = wsRef.current;
    /* 閉じる前に BYE を送る。M5キャリコンは意図した切断として「SRパタコン接続待ち」にする */
    if (w) { try { w.onopen = w.onclose = w.onerror = w.onmessage = null; if (w.readyState === 1) w.send(kcFrameBye()); w.close(); } catch (_) {} }
    wsRef.current = null;
  }, []);
  /* ページ(タブ)を閉じるときも BYE を送る。送ったあと自分から閉じ、BYE が閉じる手続きより先に届くようにする */
  useEffect(() => {
    const h = () => {
      const w = wsRef.current;
      if (w && w.readyState === 1) { try { w.onopen = w.onclose = w.onerror = w.onmessage = null; w.send(kcFrameBye()); w.close(1000); } catch (_) {} wsRef.current = null; }
    };
    window.addEventListener("pagehide", h);
    return () => window.removeEventListener("pagehide", h);
  }, []);
  /* 応答待ちの経過時間を0.5秒ごとに更新する(転送中のみ)。表示専用でロジックには使わない。 */
  useEffect(() => {
    if (!running) { setWaitMs(0); return; }
    const id = setInterval(() => setWaitMs(waitFrom.current ? Date.now() - waitFrom.current : 0), 500);
    return () => clearInterval(id);
  }, [running]);

  const clearTimers = () => { timers.current.forEach(clearTimeout); timers.current = []; simQRef.current = []; simBusyRef.current = false; };
  /* 先読みの段(inflight)を画面へ写す。先頭が pending(ACK待ち) */
  const syncInflight = () => { const q = inflightRef.current, h = q.length ? q[0] : null; setInflight(q.slice()); setPending(h); pendingRef.current = h; };
  const clearInflight = () => { inflightRef.current = []; sendNextRef.current = null; syncInflight(); };
  const clearReadyTimer = () => { clearTimeout(readyTimer.current); readyTimer.current = null; };
  /* 転送を異常終了させる。STOPは送らない(機器が応答しない/エラーを返した状況のため)。 */
  const failRun = (msg) => {
    clearTimers(); clearReadyTimer();
    setRunning(false); runningRef.current = false;
    clearInflight(); setDoneRow(null); setStopped(true);
    waitFrom.current = 0; setWaitMs(0);
    setErr(msg);
  };
  const later = (fn, ms) => { const id = setTimeout(() => { timers.current = timers.current.filter((x) => x !== id); fn(); }, ms); timers.current.push(id); };
  const push = (rxtx, label, bytes) => { const bits = bytes[0] === KC_TAG.ROW_DATA ? kcBits(bytes) : null; setLog((L) => [{ d: rxtx, t: label, hex: kcHex(bytes), n: bytes.length, bits }, ...L].slice(0, 80)); };
  /* 模擬サーバの STATUS を更新して返す */
  const simSet = (patch) => { simStRef.current = { ...simStRef.current, ...patch }; handlerRef.current(kcFrameStatus(simStRef.current)); };
  /* 模擬サーバの空通し: 置く → 往路 → 復路 → 完了 を順に STATUS で返す(区間 −12〜+11、先行 0)。
     rev.74 の機器と同じく、置く間は開始側を決めず ([5] = 2)、往路を動かし始めて決まる (模擬では右端から左へ) */
  const simCalib = () => {
    const st = 0, out = 1, back = 3 - out;
    const none = { list: [], over: false }, one = { list: [0], over: false };
    simSet({ phase: 1, side: st, move: 0, next: 0, start: 2, err: 0, warn: 0, count: 0, calibrated: false, wins: [], off: 0, trav: 0, pos: null, curs: [none, none], carAsk: false });
    later(() => simSet({ phase: 2, side: 2, move: out, next: out, start: st, count: 60 }), 500);
    later(() => simSet({ phase: 3, side: 2, move: back, next: back, count: 60, curs: [one, none] }), 1100);
    later(() => simSet({ phase: 4, side: st, move: 0, next: out, count: 0, calibrated: true, wins: [[-12, 11]], curs: [one, one] }), 1700);
  };
  /* 模擬サーバの編み込み (rev.65): 先読みで届いた段を 1 段ずつ編み、設定秒数ごとに ACK を返す */
  const simKnitNext = () => {
    const idx = simQRef.current.shift();
    if (idx == null) { simBusyRef.current = false; return; }
    simBusyRef.current = true;
    const ms = Math.max(0, simSecRef.current * 1000), s1 = simStRef.current;
    if (s1.calibrated) {
      /* キャリッジを端から端へ動かす(位置 pos を 4 回に分けて送る) */
      const w = (s1.wins && s1.wins[0]) || [-12, 11], a = s1.next === 1 ? w[1] + 8 : w[0] - 8, z = s1.next === 1 ? w[0] - 8 : w[1] + 8;
      simSet({ phase: 5, move: s1.next, side: 2, pos: a });
      [1, 2, 3].forEach((k) => later(() => simSet({ pos: Math.round(a + ((z - a) * k) / 4) }), (ms * k) / 4));
    }
    later(() => {
      const s0 = simStRef.current;          // 1 パス編み終えた: 反対側へ着いて、次は逆向き
      if (s0.calibrated) {
        const w = (s0.wins && s0.wins[0]) || [-12, 11];
        simSet({ move: 0, side: s0.next === 1 ? 1 : 0, next: 3 - (s0.next || 2), trav: (s0.trav | 0) + 1, pos: s0.next === 1 ? w[0] - 8 : w[1] + 8 });
      }
      handlerRef.current(Uint8Array.from([KC_TAG.ACK, ...kcU16(idx)]));
      simKnitNext();
    }, ms);
  };
  const emit = (bytes, label) => {
    const ws = wsRef.current, live = ws && ws.readyState === 1;
    if (live) { try { ws.send(bytes); } catch (_) {} }
    push("TX", label, bytes);
    if (!live && simRef.current && debugRef.current) {
      const tag = bytes[0];
      if (tag === KC_TAG.MODE_ENTER) { simQRef.current = []; simBusyRef.current = false; later(() => { handlerRef.current(Uint8Array.from([KC_TAG.READY, KC_PROTO_VER, KC_SIM_PREFETCH])); handlerRef.current(kcFrameStatus(simStRef.current)); }, 150); }
      else if (tag === KC_TAG.ROW_DATA) {
        /* 先読みで届いた段は積んでおき、1 段ずつ編む(rev.65) */
        simQRef.current.push(bytes[1] | (bytes[2] << 8));
        if (!simBusyRef.current) simKnitNext();
      }
      else if (tag === KC_TAG.STOP) { simQRef.current = []; simBusyRef.current = false; later(() => { handlerRef.current(Uint8Array.from([KC_TAG.STOPPED])); if (simStRef.current.calibrated) simSet({ phase: 4, move: 0 }); }, 100); }
      else if (tag === KC_TAG.CALIB) {
        /* rev.53 の機器と同じく、キャリッジなし(デバッグ)のときはフラグなしの CALIB に NAK 5 を返して尋ねる */
        const fl = bytes[2] | 0;
        if (fl & KC_CALIB_CANCEL_CAR) later(() => simSet({ carAsk: false }), 50);
        else if (simNoCarRef.current && !(fl & KC_CALIB_IGNORE_CAR)) later(() => { handlerRef.current(Uint8Array.from([KC_TAG.NAK, 0xff, 0xff, 5])); simSet({ carAsk: true }); }, 100);
        else simCalib();
      }
    }
  };
  const announce = (pat, k) => { if (pat.length && pat[0].length) emit(kcFrameModeEnter(pat[0].length, pat.length, k, passNRef.current, palRef.current), "MODE_ENTER"); };
  const resetTx = (pat, k, d = dir) => {
    clearTimers(); clearReadyTimer(); setRunning(false); runningRef.current = false;
    setDoneRow(null); clearInflight(); setStopped(false); setLoops(0);
    setErr(null); waitFrom.current = 0; setWaitMs(0);
    const c = headIdx(d, pat.length); setCursor(c); cursorRef.current = c;
    announce(pat, k);
  };
  const sendRow = (idx) => {
    const pat = patternRef.current, ctrl = (ctrlRef.current[idx] || 0) & 0xf;
    /* 範囲外はフレームを組めない(kcFrameRow が row.length で落ちる)。転送中のパターン差し替えは
       親側でロック済みだが、ここでも取りこぼしを止めて無言のハングを防ぐ。 */
    if (!pat[idx]) { failRun(tmsg("kc.err.rowFetch", { i: idx, n: pat.length })); return false; }
    /* 多色: そのパス段のパス番号と色番号を末尾へ追記する(v2)。1パス(2色)はパス1・色1。 */
    const t = txRef.current, pno = (t && t.pass[idx]) || 1, cno = t && t.color[idx] != null ? t.color[idx] : 1;
    emit(kcFrameRow(idx, pat[idx], kfRef.current, ctrl, dirRef.current, pno, cno), `ROW ${idx}`);
    if (!inflightRef.current.length) waitFrom.current = Date.now();   // 先頭の段のACKを待ち始めた時刻
    inflightRef.current.push(idx);
    return true;
  };
  /* 送り方向へ1段進めた添字と、端で折り返したか。dir=0(段+)は表示段番号が増える方向＝内部添字は減る方向
     (N = rows - i)。画面では上へ進む。dir=1 はその逆。 */
  const stepIdx = (i) => {
    const len = patternRef.current.length, step = dirRef.current === 0 ? -1 : 1;
    let next = i + step, wrapped = false;
    if (next >= len) { next = 0; wrapped = true; }
    if (next < 0) { next = len - 1; wrapped = true; }
    return [next, wrapped];
  };
  /* 先読み (rev.65): 機器の段数(READY [2])まで ACK を待たずに先の段を送る。ACK のあとの次の段が通信の遅れで
     届かなくても、機器はすでに受け取った段で編み続けられる。[2] のない機器は 1 段ずつ(従来どおり)。
     送る段は送り方向へ順に進め、端では折り返す(周回の数は ACK の側で数える)。 */
  const fillAhead = () => {
    if (!runningRef.current || !readyRef.current) return;
    if (sendNextRef.current == null) sendNextRef.current = cursorRef.current;
    while (runningRef.current && inflightRef.current.length < depthRef.current) {
      const i = sendNextRef.current;
      if (!sendRow(i)) return;                   // 段を組めない(failRun 済み)
      sendNextRef.current = stepIdx(i)[0];
    }
    syncInflight();
  };
  const onAck = (idx) => {
    /* ACK は送った順に来る。先頭の段以外のACK(重複・遅延・停止後の到着)は捨てる。受け入れると段が飛ぶ。 */
    const q = inflightRef.current;
    if (!q.length || idx !== q[0]) { push("RX", tr("kc.log.ackIgnored", { idx }), Uint8Array.from([KC_TAG.ACK, ...kcU16(idx)])); return; }
    q.shift();
    setDoneRow(idx); setStopped(false);
    const [next, wrapped] = stepIdx(idx);
    if (wrapped) setLoops((l) => l + 1);
    setCursor(next); cursorRef.current = next;   // 開始段 = まだ ACK を受けていない最初の段(ストップしたらここから送り直す)
    if (runningRef.current) { waitFrom.current = Date.now(); fillAhead(); }
    else { waitFrom.current = 0; setWaitMs(0); }
    syncInflight();
  };
  const startRun = () => {
    /* 空通しの要る機器(v3)は、済むまでスタートさせない。キャリッジの位置を機器と合わせていないため */
    if (devVerRef.current >= KC_CAL_PROTO && !kcCalOk(cstRef.current)) { setErr(tmsg("kc.err.calFirst")); return; }
    if (!wsRef.current && !(simRef.current && debugRef.current)) { setErr(tmsg("kc.why.connect")); return; }
    clearTimers(); clearReadyTimer(); setStopped(false); setRunning(true); runningRef.current = true;
    let c = cursorRef.current;
    if (!inRange(c)) { c = headIdx(dir, rows); setCursor(c); cursorRef.current = c; }
    setDoneRow(null); clearInflight();
    setReady(false); readyRef.current = false;   // スタートごとに再ハンドシェイク
    setErr(null); waitFrom.current = Date.now(); setWaitMs(0);
    /* READYが返らない＝機器がいない。一定時間で諦めて止める(無言のハングを防ぐ)。 */
    readyTimer.current = setTimeout(() => {
      readyTimer.current = null;
      if (runningRef.current && !readyRef.current) failRun(tmsg("kc.err.noReady"));
    }, KC_READY_TIMEOUT_MS);
    announce(pattern, kf);                         // MODE_ENTER→READY 後、選択されている段(c)を最初のROW_DATAとして送信
  };
  const stopRun = () => {
    clearTimers(); clearReadyTimer(); setRunning(false); runningRef.current = false;
    emit(kcFrameStop(), "STOP"); setStopped(true); clearInflight(); setDoneRow(null);
    setErr(null); waitFrom.current = 0; setWaitMs(0);
  };
  const toggleRun = () => (running ? stopRun() : startRun());
  /* 空通しを始める(CALIB)。機器が LCD と音声で置き場所と動かす向きを案内し、往復が済むと STATUS で
     結果(選針区間・先行)を返す。転送中はできない。 */
  const startCalib = (ignoreCar = false) => {
    if (runningRef.current) return;
    setErr(null); setCarAsk(false);
    emit(kcFrameCalib("R", ignoreCar ? KC_CALIB_IGNORE_CAR : 0), tr("kc.log.calib") + (ignoreCar ? tr("kc.log.calibIgnore") : ""));
  };
  /* 接続確認の問い合わせをやめる(機器の LCD の問い合わせも消す) */
  const cancelCarAsk = () => {
    setCarAsk(false);
    emit(kcFrameCalib("R", KC_CALIB_CANCEL_CAR), tr("kc.log.calibCancel"));
  };
  /* 転送状態を親へ引き上げる。親はこれを見てパターンの編集・読込・目数段数変更を塞ぐ。
     アンマウント(編み機モード終了)時は必ず false を返し、ロックが残らないようにする。 */
  useEffect(() => { onRunningChange?.(running); }, [running, onRunningChange]);
  useEffect(() => () => { onRunningChange?.(false); }, [onRunningChange]);
  const handleFrame = (data) => {
    const tag = data[0];
    if (tag === KC_TAG.READY) {
      const ver = data.length > 1 ? data[1] : 1;
      /* [2] 先読みの段数 (rev.65)。ない機器は 1 段ずつ */
      const dp = data.length > 2 && data[2] >= 1 ? Math.min(KC_PREFETCH_MAX, data[2]) : 1;
      clearReadyTimer(); setReady(true); readyRef.current = true; setErr(null); push("RX", `READY v${ver}` + (data.length > 2 ? ` prefetch ${dp}` : ""), data);
      setDevVer(ver); devVerRef.current = ver;
      setDepth(dp); depthRef.current = dp;
      /* 空通しの要る機器なのに済んでいない(スタート後に機器を入れ直した等)。送らずに止める */
      if (runningRef.current && ver >= KC_CAL_PROTO && !kcCalOk(cstRef.current)) { failRun(tmsg("kc.err.calLost")); return; }
      if (runningRef.current && !inflightRef.current.length) { sendNextRef.current = cursorRef.current; fillAhead(); }
    }
    else if (tag === KC_TAG.STATUS) {
      const st = kcParseStatus(data);
      if (!st) return;
      const prev = cstRef.current;
      cstRef.current = st; setCst(st);
      /* 通信ログは段階・不一致・警告が変わったときだけ(針カウントの更新は流さない) */
      if (!prev || prev.phase !== st.phase || prev.err !== st.err || prev.warn !== st.warn) push("RX", `STATUS ${KC_PHASE[st.phase] ? tr(KC_PHASE[st.phase]) : st.phase}`, data);
      /* 接続確認の問い合わせ(rev.53): 機器が尋ね始めたら開き、機器の側で済んだら(本体の A・B、キャリッジがつながった)閉じる */
      if (st.carAsk && !(prev && prev.carAsk)) setCarAsk(true);
      else if (!st.carAsk && prev && prev.carAsk) setCarAsk(false);
    }
    else if (tag === KC_TAG.ACK) { const idx = data[1] | (data[2] << 8); push("RX", `ACK ${idx}`, data); onAck(idx); }
    else if (tag === KC_TAG.STOPPED) push("RX", "STOPPED", data);
    /* NAKは機器からのエラー通知。以降ACKは来ないので、待ち続けずにここで止める。
       [1..2]=段番号(0xFFFF は段に属さない) / [3]=エラーコード。理由を画面とログに出す(6.3.4)。 */
    else if (tag === KC_TAG.NAK) {
      const nrow = data[1] | (data[2] << 8), code = data[3];
      const where = nrow === 0xffff ? "MODE_ENTER" : tmsg("kc.err.rowIdx", { n: nrow });
      push("RX", `NAK code${code}`, data);
      if (code === 5 && !runningRef.current) { setCarAsk(true); return; }   // キャリッジ未確認: 接続確認を無視するか尋ねる(rev.53)
      if (runningRef.current) failRun(tmsg("kc.err.nak", { code, where, text: kcNakMsg(code) }));
    }
    /* 切断要求 [85](rev.37): M5キャリコンの A+C 長押し。BYE を返して閉じ、編み機コントロールを閉じてパターン表示へ戻る。
       M5キャリコンは送信中なら編み込みを止めてから送ってくるので、STOP は送らない。 */
    else if (tag === KC_TAG.DISCONNECT) {
      push("RX", tr("kc.log.disc"), data);
      disconnect();
      onDeviceBye?.();
    }
  };
  handlerRef.current = handleFrame;

  /* 変換後のパス段列を組み直して再送出する。多色では反転は使えない(色とパスの対応が壊れるため)。 */
  const derived = (iv, hf, fd, d = dir) => expandPassRows(kcDeriveColor(base, iv, hf, fd, passN), passN, d).rows;
  const toggleInvert = () => {
    if (passN > 1) { setErr(tmsg("kc.err.noInvert")); return; }
    const n = !invert; setInvert(n); resetTx(derived(n, hflip, fold), kcKf(n, hflip, fold, vx, hx));
  };
  const toggleHflip = () => { const n = !hflip; setHflip(n); resetTx(derived(invert, n, fold), kcKf(invert, n, fold, vx, hx)); };
  const cycleFold = () => { const n = (fold + 1) % 3; setFold(n); resetTx(derived(invert, hflip, n), kcKf(invert, hflip, n, vx, hx)); };
  const toggleVx = () => { const n = vx === 2 ? 1 : 2; setVx(n); resetTx(pattern, kcKf(invert, hflip, fold, n, hx)); };
  const toggleHx = () => { const n = hx === 2 ? 1 : 2; setHx(n); resetTx(pattern, kcKf(invert, hflip, fold, vx, n)); };
  /* 送り方向を変えると段内のパスの積み順も変わる(必ずパス1から送るため)。展開し直してから再送出する。 */
  const toggleDir = () => { const nd = dir ? 0 : 1; setDir(nd); dirRef.current = nd; resetTx(derived(invert, hflip, fold, nd), kf, nd); };
  // 開始段(編段)の手動送り/戻り・1段目リセット（停止中のみ・スタートで再開）
  /* 編成の順方向へ1段送る。段+(dir=0)では内部添字が減る側が「送る」方向＝画面では上へ進む。 */
  /* 移動の単位はパス段(送出段)1つ。多色(3色以上)では同じデザイン段の中をパスごとに動かせるので、
     「段5 パス2/3」から編み始めることができる。以前はデザイン段単位(パス数ぶん)で動かし、
     開始段を必ず第1パスへスナップさせていたが、途中のパスから編み直せないため取りやめた。
     パス番号・色番号は送出段の添字と送り方向から決まり(expandPassRows / 6.3.4)、
     機器側も同じ式で照合するので、どのパスから始めても食い違いは起きない。
     端では折り返さず範囲内にとどめる(周回はACK駆動の転送側が行う)。 */
  const stepStart = (fwd) => {
    if (running) return;
    const s = (dir === 0 ? -1 : 1) * (fwd ? 1 : -1);      // パス段1つぶん
    const c = clamp(cursor + s, 0, Math.max(0, rows - 1));
    setCursor(c); cursorRef.current = c; setDoneRow(null); setStopped(false);
  };
  const resetStart = () => { if (running) return; const c = headIdx(dir, rows); setCursor(c); cursorRef.current = c; setDoneRow(null); setStopped(false); };
  // 探索中のプローブWebSocketを全て即時クローズ（接続前に必ず呼ぶ：ソケット枯渇/機器スロット競合を防ぐ）
  const killProbes = () => { probeSockets.current.forEach((w) => { try { w.close(); } catch (_) {} }); probeSockets.current.clear(); };
  const doConnect = (url, key, retry = true) => {
    scanOn.current = false; setScanning(false);   // 接続時は走査を停止
    clearTimeout(retryTimer.current); retryTimer.current = null;
    killProbes();                                  // ★在庫の探索ソケットを全て閉じてから接続する
    let ws;
    try { ws = new WebSocket(url); } catch (_) { setWsState("error"); return; }
    ws.binaryType = "arraybuffer"; setWsState("connecting"); setWsUrl(url);
    let opened = false;
    ws.onopen = () => {
      opened = true; wsRef.current = ws; setWsState("connected"); setConnected(true); setSelected(key || url);
      setDevVer(0); devVerRef.current = 0; setDepth(1); depthRef.current = 1; setCst(null); cstRef.current = null;   // 模擬サーバ等の古い状態を消し、この機器の READY / STATUS を待つ
      setSim(false); simRef.current = false; setScanNote(null);
      /* つながった先を親へ預ける。コントロールを閉じて開き直したとき、ここへ自動で接続し直す(7.6) */
      onConnInfo?.({ url, key: key || url, subnet: String(subnet).trim().replace(/\.$/, ""), port: String(port).trim() });
      announce(pattern, kf);
    };
    ws.onclose = () => {
      const wasOpen = opened;
      if (wsRef.current === ws) wsRef.current = null;
      setConnected(false); setSelected(null); setReady(false); readyRef.current = false;
      setDevVer(0); devVerRef.current = 0; setDepth(1); depthRef.current = 1; setCst(null); cstRef.current = null;
      // ★接続確立前に閉じられた場合は一度だけ自動再試行（探索直後にM5がスロットを解放しきるまでの猶予）
      //   再試行タイマーは専用refに置く。共通のtimersに載せると、変換ボタン等のclearTimers()で無言に消える。
      if (!wasOpen && retry) {
        setWsState("reconnecting");
        clearTimeout(retryTimer.current);
        retryTimer.current = setTimeout(() => { retryTimer.current = null; doConnect(url, key, false); }, 500);
      } else {
        setWsState(wasOpen ? "closed" : "idle");
        // 確立済みの接続が転送中に切れた場合は、待ち続けても意味がないので止める
        if (wasOpen && runningRef.current) failRun(tmsg("kc.err.lost"));
      }
    };
    ws.onerror = () => { if (opened) setWsState("error"); };
    ws.onmessage = (ev) => { const d = asBytes(ev.data); if (d) handlerRef.current(d); };
  };
  const connect = () => doConnect(wsUrl, wsUrl);
  const connectTo = (ip, p) => doConnect(`ws://${ip}:${p}`, `${ip}:${p}`);
  /* 切断は転送の終了でもある。runningを落とさないとボタンが「ストップ」のまま、送信先を失ったフレームが静かに捨てられる。 */
  const disconnect = () => {
    clearTimers(); clearReadyTimer();
    clearTimeout(retryTimer.current); retryTimer.current = null;
    /* 利用者の「切断」: 閉じる前に BYE を送る。M5キャリコンは「SRパタコン接続待ち」にする */
    try { const w = wsRef.current; if (w && w.readyState === 1) { w.send(kcFrameBye()); push("TX", "BYE", kcFrameBye()); } } catch (_) {}
    setRunning(false); runningRef.current = false;
    clearInflight(); setDoneRow(null);
    setErr(null); waitFrom.current = 0; setWaitMs(0);
    try { wsRef.current && wsRef.current.close(); } catch (_) {}
    wsRef.current = null; setConnected(false); setSelected(null); setReady(false); readyRef.current = false; setWsState("idle");
    setDevVer(0); devVerRef.current = 0; setDepth(1); depthRef.current = 1; setCst(null); cstRef.current = null;
  };
  // サブネット探索：各IPへ短時間WS接続し、識別要求(0x10)に 0x90+機器名 で応答した機器を収集（排他接続の候補一覧）
  /* 戻り値は { info, opened }。info は応答があったときだけ入る。opened は TCP/WS が開いたかどうかで、
     「開いたのに INFO が返らなかった」相手を2周目で待ち直すために使う。 */
  const probe = (ip, p, timeout) => new Promise((resolve) => {
    let ws, done = false, res = null, opened = false;
    const fin = (r) => { if (done) return; done = true; if (ws) probeSockets.current.delete(ws); try { ws && ws.close(); } catch (_) {} resolve({ info: r, opened }); };
    try {
      ws = new WebSocket(`ws://${ip}:${p}`); ws.binaryType = "arraybuffer"; probeSockets.current.add(ws);
      const to = setTimeout(() => fin(null), timeout);
      ws.onopen = () => { opened = true; try { ws.send(Uint8Array.from([0x10])); } catch (_) {} };
      ws.onmessage = (ev) => {
        const d = asBytes(ev.data);
        if (d && d[0] === 0x90) { // [0x90][接続元IP 4byte][ホスト名]
          const clientIp = d.length >= 5 ? (d[1] + "." + d[2] + "." + d[3] + "." + d[4]) : null;
          const host = d.length > 5 ? new TextDecoder().decode(d.subarray(5)) : "";
          res = { name: host || tr("kc.devName", { ip }), clientIp };
          clearTimeout(to); fin(res);
        }
      };
      ws.onerror = () => { clearTimeout(to); fin(null); };
      ws.onclose = () => { clearTimeout(to); fin(res); };
    } catch (_) { fin(null); }
  });
  /* 見つけた機器を一覧へ入れる(同じ ip:port は上書き)。1周目・2周目から共通で呼ぶ。 */
  const addFound = (ip, p, r) => {
    if (r.clientIp) setDetectedIp((prev) => prev || r.clientIp);
    setFound((fnd) => {
      const i = fnd.findIndex((x) => x.ip === ip && x.port === p);
      const dev = { ip, port: p, name: r.name, clientIp: r.clientIp, seen: Date.now() };
      if (i < 0) return [...fnd, dev];
      const nx = fnd.slice(); nx[i] = dev; return nx;
    });
  };
  /* ホスト列を並列に走査する。戻り値は { hits, silent }。silent は「開いたが無応答」のIP。 */
  const sweep = (hosts, p, conc, timeout, onProgress) => new Promise((resolve) => {
    let idx = 0, active = 0, done = 0, hits = 0; const silent = [];
    const pump = () => {
      if ((idx >= hosts.length || !scanOn.current) && active === 0) return resolve({ hits, silent });
      while (scanOn.current && active < conc && idx < hosts.length) {
        const ip = hosts[idx++]; active++;
        probe(ip, p, timeout)
          .then(({ info, opened }) => { if (info) { hits++; addFound(ip, p, info); } else if (opened) silent.push(ip); })
          .finally(() => { active--; done++; onProgress(done); pump(); });
      }
    };
    pump();
  });
  /* 「検索」押下で /24 を1回だけ走査（IPで重複排除）。走査中の再押下＝停止。ポーリングはしない。
     ・走査の前に killProbes() で在庫のプローブソケットを閉じる。閉じ残しがあると機器側の
       クライアントスロットが埋まったままになり、2回目以降の検索で1件も返らなくなる(7.3)。
     ・scanning(表示) と scanOn(判定) が食い違って固まると、押しても何も起きないボタンになるため、
       表示が「検索」に戻っているときは停止指示とみなさず、必ず新しい走査を始める。
     ・状態の後始末は finally に置き、途中で例外が出ても次の検索ができるようにする。 */
  const scanSubnet = async () => {
    if (scanOn.current && scanning) { scanOn.current = false; return; }  // 走査中の再クリック＝停止
    const base = String(subnet).trim().replace(/\.$/, ""), p = String(port).trim();
    if (!/^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(base)) { setScanNote(tmsg("kc.scan.badSubnet")); return; }
    if (!/^\d{2,5}$/.test(p)) { setScanNote(tmsg("kc.scan.badPort")); return; }
    killProbes();
    setFound([]); setScanNote(null); setScanning(true); scanOn.current = true;  // 押下ごとに一覧クリア→1回走査
    const hosts = []; for (let i = 1; i <= 254; i++) hosts.push(base + "." + i);
    const total = hosts.length;
    setScan({ done: 0, total });
    try {
      const first = await sweep(hosts, p, SCAN_CONC, SCAN_TIMEOUT_MS, (d) => setScan({ done: d, total }));
      let hits = first.hits;
      /* 2周目: TCPは開いたのに INFO を返さなかった相手だけ、長めに待ち直す */
      if (scanOn.current && first.silent.length) {
        setScan({ done: total, total, retry: first.silent.length });
        const again = await sweep(first.silent, p, SCAN_RETRY_CONC, SCAN_RETRY_TIMEOUT_MS, () => {});
        hits += again.hits;
      }
      /* TCPが開いた相手の数は切り分けの手がかりになる。
         0件なら走査したサブネットに誰もいない(＝サブネット違い / 別のLAN / 機器が起動していない)。
         1件以上あるのに見つからないなら、そのポートで別のものが動いている可能性が高い。 */
      const openedCount = hits + first.silent.length;
      if (!scanOn.current) setScanNote(tmsg("kc.scan.aborted"));
      else if (hits) setScanNote(tmsg("kc.scan.found", { base, n: hits }));
      else setScanNote([
        tmsg("kc.scan.none", { base, port: p, open: openedCount }),
        tmsg(insecure ? "kc.scan.https" : openedCount === 0 ? "kc.scan.nobody" : "kc.scan.portBusy", { port: p }),
        tmsg("kc.scan.manual", { port: p }),
      ]);
    } finally {
      setScanning(false); scanOn.current = false;
    }
  };
  /* サブネットの選択を反映する。候補にある値はプルダウン、無い値は「直接入力」に切り替える。 */
  const applySubnet = (v, touched = true) => {
    const b = String(v).trim().replace(/\.$/, "");
    setSubnet(b);
    setSubnetManual(!SUBNET_PRESETS.includes(b));
    if (touched) subnetTouched.current = true;
  };
  const onSubnetSelect = (v) => {
    if (v === SUBNET_MANUAL) { setSubnetManual(true); subnetTouched.current = true; return; }
    setSubnet(v); setSubnetManual(false); subnetTouched.current = true; setScanNote(null);
  };
  // シード（手動URL）のArduinoへ問い合わせ、接続元IP→サブネットを取得
  const seedProbe = () => {
    const host = (wsUrl.match(/\/\/([^:/]+)/) || [])[1];
    const sp = (wsUrl.match(/:(\d+)/) || [])[1] || port;
    if (!host) return Promise.resolve(null);
    return probe(host, sp, 1500);
  };
  const autoSubnet = async () => {
    setDetecting(true); const res = await seedProbe(); setDetecting(false);
    const r = res && res.info;
    if (r && r.clientIp) { const q = r.clientIp.split("."); applySubnet(q[0] + "." + q[1] + "." + q[2]); setDetectedIp(r.clientIp); }
    else setDetectedIp(KC_IP_NONE);
  };
  /* 開いた直後の自動再接続。前回つないだ先が分かっているときだけ1回試し、
     つながらなければ通常の検索段に戻る(doConnect が500ms後に一度だけ再試行する)。 */
  useEffect(() => {
    if (!autoConn) return;
    setScanNote(tmsg("kc.scan.auto", { key: lastConn.key || lastConn.url }));
    doConnect(lastConn.url, lastConn.key || lastConn.url);
  }, []);
  useEffect(() => { // 起動時：手動URLのArduinoから接続元IPを取得しサブネット初期値に
    if (autoConn) return;              // 自動再接続を試すので、シードの問い合わせはしない
    let alive = true;
    seedProbe().then((res) => {
      const r = res && res.info;
      if (!alive || !r || !r.clientIp) return;
      setDetectedIp(r.clientIp);
      if (!subnetTouched.current) { const q = r.clientIp.split("."); applySubnet(q[0] + "." + q[1] + "." + q[2], false); }
    });
    return () => { alive = false; };
  }, []);
  const outbound = useMemo(() => {
    const mb = kcFrameModeEnter(width, rows, kf, passN, kcPal);
    const list = [{ label: "MODE_ENTER", hex: kcHex(mb), n: mb.length, bits: null }];
    const lim = Math.min(rows, 40);
    for (let i = 0; i < lim; i++) {
      const b = kcFrameRow(i, pattern[i], kf, ctrlRows[i] || 0, dir, tx.pass[i], tx.color[i]);
      list.push({ label: passN > 1 ? tr("kc.out.row", { i, row: designRows - tx.design[i], pass: tx.pass[i], g: tx.color[i] === 0 ? tr("kc.out.ground") : "" }) : `ROW ${i}`, hex: kcHex(b), n: b.length, bits: kcBits(b) });
    }
    return { list, more: rows - lim };
  }, [pattern, width, rows, kf, dir, doc, ctrlRows, tx, passN, designRows, kcPal, LANG]);   // LANG: 言語を変えたらラベルを作り直す

  /* ---- パターン＋段状態のCanvas描画（性能：パターンはオフスクリーン、状態着色はオンスクリーン）---- */
  const cell = 6;
  const patC = useRef(null), viewRef = useRef(null);
  useEffect(() => {
    if (!width || !rows) return;
    const off = patC.current || (patC.current = document.createElement("canvas"));
    off.width = width * cell; off.height = rows * cell;
    const ctx = off.getContext("2d");
    ctx.fillStyle = "#171a20"; ctx.fillRect(0, 0, off.width, off.height);
    /* 編み機コントロールも表示モードと同じ向きで描く(段1=最下段)。内部インデックスy がそのまま表示行。
       配色は編みパターン表示と対応させる: 選針された目はそのパスの色。
       ─ 非選針の目 ─
       ・2色(1パス)は非選針がそのまま地色で編まれるので、表示モードと同じ地色(色0)をそのまま敷く。
       ・3色以上は最終パス(地色の柄)で編まれる目が地色になる。各パスの非選針は「このパスでは編まない」
         という意味でしかないため、地色を大きく暗くした色で敷いて、地色そのものと見分けられるようにする。 */
    const dimGround = shade(kcPal[0] || "#FFFFFF", -0.86);
    const groundCol = passN < 2 ? (kcPal[0] || "#FFFFFF") : dimGround;
    for (let y = 0; y < rows; y++) {
      const row = pattern[y], on = kcPal[tx.color[y]] || "#cfd4dc";
      for (let x = 0; x < width; x++) { ctx.fillStyle = row[x] ? on : groundCol; ctx.fillRect(x * cell, y * cell, cell, cell); }
    }
    /* 5目・5段ごとの目安線。2色で明るい地色を敷いたときは白い線が見えないので暗い線にする */
    ctx.strokeStyle = passN < 2 && luminance(kcPal[0] || "#FFFFFF") > 0.55 ? "rgba(0,0,0,0.10)" : "rgba(255,255,255,0.06)";
    ctx.beginPath();
    for (let x = 0; x <= width; x += 5) { ctx.moveTo(x * cell + 0.5, 0); ctx.lineTo(x * cell + 0.5, rows * cell); }
    for (let y = 0; y <= rows; y += 5) { ctx.moveTo(0, y * cell + 0.5); ctx.lineTo(width * cell, y * cell + 0.5); }
    ctx.stroke();
  }, [pattern, width, rows, tx, kcPal, passN]);
  useEffect(() => {
    const cv = viewRef.current; if (!cv || !patC.current || !width || !rows) return;
    cv.width = width * cell; cv.height = rows * cell;
    const ctx = cv.getContext("2d");
    ctx.drawImage(patC.current, 0, 0);
    const tint = (i, color) => { if (i == null || i < 0 || i >= rows) return; ctx.fillStyle = color; ctx.fillRect(0, i * cell, width * cell, cell); }; // 内部添字=表示行(段1が最下段)
    tint(doneRow, "rgba(168,85,247,0.5)");           // 転送済み(紫・直近1段)
    if (running) {
      inflight.slice(1).forEach((i) => tint(i, "rgba(74,158,255,0.2)"));   // 先読みで送った段(薄い青。rev.65)
      tint(pending, "rgba(74,158,255,0.5)");           // 送信中(青・ACK待ち)
    }
    /* 多色: 編んでいるデザイン段(=nパス分)を赤枠で囲む。枠の中の着色された段が、いま編んでいるパス。 */
    if (passN > 1) {
      const focus = pending != null ? pending : (doneRow != null ? doneRow : cursor);
      if (focus >= 0 && focus < rows) {
        const d = tx.design[focus];
        let top = focus, bot = focus;
        while (top > 0 && tx.design[top - 1] === d) top--;
        while (bot < rows - 1 && tx.design[bot + 1] === d) bot++;
        ctx.strokeStyle = "#ff3b30"; ctx.lineWidth = 2;
        ctx.strokeRect(1, top * cell + 1, width * cell - 2, (bot - top + 1) * cell - 2);
      }
    }
    if (!running && cursor >= 0 && cursor < rows) {
      // 停止/待機：保持中の開始段を枠マーカーで明示（ストップで編段を保持）
      const dyc = cursor * cell;
      ctx.fillStyle = "rgba(245,166,35,0.24)"; ctx.fillRect(0, dyc, width * cell, cell);
      ctx.strokeStyle = "#f5a623"; ctx.lineWidth = 2; ctx.strokeRect(1, dyc + 1, width * cell - 2, cell - 2);
    }
  }, [pattern, width, rows, cursor, pending, inflight, doneRow, stopped, running, tx, passN]);

  /* 表示段番号はデザイン段で数える(段1=最下段)。多色ではパス番号も併記する。 */
  const rowNo = (i) => (i == null || i < 0 || i >= rows ? "-" : designRows - tx.design[i]);
  const passOf = (i) => (i == null || i < 0 || i >= rows ? 1 : tx.pass[i]);
  const withPass = (i) => (passN > 1 ? tr("kc.rowPass", { row: rowNo(i), p: passOf(i), n: passN }) : tr("kc.row", { row: rowNo(i) }));
  const status = running
    ? (pending !== null ? tr("kc.st.ack", { rp: withPass(pending) }) + (depth > 1 ? tr("kc.st.ahead", { n: inflight.length, max: depth }) : "")
      : ready ? tr("kc.st.sending", { rp: withPass(cursor) }) : tr("kc.st.ready"))
    : tr("kc.st.idle", { s: tr(stopped ? "kc.st.stopped" : "kc.st.wait"), rp: withPass(cursor) });
  /* 応答待ちが長引いていることを見えるようにする。ACKはキャリッジ操作待ちで正常に長くなるので、時間では止めない。 */
  const waiting = running && waitMs >= KC_WAIT_SHOW_MS;
  const waitAlert = waitMs >= KC_WAIT_ALERT_MS;
  const cap = { fontSize: 10, lineHeight: 1 };
  const iconBtn = (active, accent) => ({ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 3, padding: "8px 6px", borderRadius: 6, border: "1px solid", ...(active ? { background: accent, color: "#12141a", borderColor: accent } : { background: "#232833", color: "#d7dbe2", borderColor: "#333a46" }), opacity: running ? 0.45 : 1, cursor: running ? "not-allowed" : "pointer" });
  const mono = { fontFamily: "ui-monospace, monospace", fontSize: 11, lineHeight: 1.5 };

  return (
    <div className="fixed inset-0 z-50 flex flex-col" style={{ background: "#12141a", color: "#d7dbe2", fontFamily: "system-ui, sans-serif" }}>
      <header className="flex items-center gap-3 px-3 py-2 border-b shrink-0" style={{ borderColor: "#2a2f38", background: "#171a20" }}>
        <span className="text-sm font-semibold" style={{ color: "#e8ebf0" }}><span style={{ color: "#f5a623" }}>▚</span> {tr("kc.title")}<span title={tr("app.revTip", { rev: APP_REV, date: APP_DATE })} style={{ marginLeft: 8, padding: "1px 7px", fontSize: 11, fontWeight: 600, color: "#fff", background: "#111", border: "1px solid #5f6875", borderRadius: 4, verticalAlign: "1px" }}>{APP_REV}</span></span>
        <span className="text-xs" style={{ color: "#8b93a1" }}>{tr("kc.view", { w: width, r: rows })}{(hx === 2 || vx === 2) ? tr("kc.sendSize", { w: txW, r: txR }) : ""}</span>
        {over && <span className="text-xs px-2 py-0.5 rounded" style={{ background: "rgba(220,60,60,.18)", color: "#f28b8b" }}>{tr("kc.over", { w: txW, max: MAX_S })}</span>}
        {err && <span className="text-xs px-2 py-0.5 rounded" style={{ background: "rgba(220,60,60,.18)", color: "#f28b8b", border: "1px solid #7a3535" }}>⚠ {trMsg(err)}</span>}
        <div className="flex-1" />
        {waiting && <span className="text-xs px-2 py-0.5 rounded" style={{ background: waitAlert ? "rgba(220,60,60,.15)" : "rgba(201,154,91,.15)", color: waitAlert ? "#f28b8b" : "#c99a5b" }}>{tr("kc.waitSec", { s: Math.floor(waitMs / 1000) })}</span>}
        <span className="text-xs" style={{ color: "#8b93a1" }}>{tr("kc.loops", { status, n: loops })}</span>
        {connected && (<>
          <span className="text-xs px-2 py-0.5 rounded" style={{ background: "rgba(47,107,79,.25)", color: "#7ee0a8", border: "1px solid #2f6b4f" }}>{tr("kc.connectedTo")}{selected || wsUrl}{ready ? " / READY✓" : ""}</span>
          <button onClick={disconnect} className="h-8 px-3 rounded text-xs font-medium" style={{ background: "#8a3b3b", color: "#fff" }}>{tr("kc.disconnect")}</button>
        </>)}
        <button onClick={() => setDebug((v) => !v)} className="h-8 px-3 rounded text-xs" style={debug ? { background: "#3a4150", color: "#e6e9ee" } : { background: "#232833", color: "#8b93a1", border: "1px solid #333a46" }} title={tr("kc.debugTip")}>{tr("kc.debug")}{debug ? " ▾" : " ▸"}</button>
        <button onClick={onClose} className="h-8 px-3 rounded text-xs font-medium" style={{ background: "#333a46", color: "#c8cdd6" }}>{tr("ui.close")}</button>
      </header>
      {/* 手順の帯 (rev.76): 検索 → M5キャリコンを選ぶ → 空通し → スタート → 編む。済んだ段は ✓、今の段はオレンジ。
          次に押すボタン (nextAct) があれば「▶ 次は：」で何を押すかを出す。表示専用の機器 (v2) は空通しを「不要」にする */}
      <div data-testid="kc-steps" className="flex flex-wrap items-center gap-2 px-3 py-2 border-b shrink-0" style={{ borderColor: "#2a2f38", background: "#151b24" }}>
        {KC_STEPS.map((k, i) => {
          const skip = i === 2 && connected && devVer > 0 && !calCapable;
          const done = !skip && i < stepNow, now = i === stepNow;
          return (
            <span key={k} className="flex items-center gap-2">
              {i > 0 && <span style={{ color: "#5f6875" }}>›</span>}
              <span className="px-2 py-0.5 rounded text-xs font-semibold"
                style={now ? { background: "#f5a623", color: "#1d1d1d", border: "1px solid #f5a623" } : done ? { color: "#7ee0a8", border: "1px solid #2f6b4f" } : { color: "#8b93a1", border: "1px solid #333a46" }}>
                {done ? "✓ " : (i + 1) + ". "}{tr("kc.step." + k)}{skip ? tr("kc.step.skip") : ""}
              </span>
            </span>);
        })}
        {nextMsg && <span data-testid="kc-next" className="text-sm font-bold" style={{ color: nextAct ? "#f5a623" : "#d7dbe2", marginLeft: 4 }}>{nextAct ? "▶ " + tr("kc.next.label") : ""}{nextMsg}</span>}
      </div>
      {/* 編み機コントローラー検索段：接続中は非表示（切断で再表示） */}
      {!connected && (
      <div className="flex flex-col gap-1.5 px-3 py-2 border-b shrink-0" style={{ borderColor: "#2a2f38", background: "#1b2330" }}>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold" style={{ color: "#8b93a1" }}>{tr("kc.controller")}<span style={{ marginLeft: 4, fontWeight: 400, color: "#5f6875" }}>{APP_REV}</span></span>
          <label className="flex items-center gap-1 text-xs" style={{ color: "#aab1bd" }}>
            {tr("kc.subnet")}
            {/* プライベートIPの候補から選ぶ。候補に無い /24 は「直接入力」で打ち込む */}
            <select value={subnetManual ? SUBNET_MANUAL : subnet} onChange={(e) => onSubnetSelect(e.target.value)} disabled={connected || scanning}
              title={tr("kc.subnetTip")}
              className="h-8 px-1 rounded text-xs disabled:opacity-40" style={{ background: "#232833", border: "1px solid #333a46", color: "#e6e9ee" }}>
              {SUBNET_PRESETS.map((s) => <option key={s} value={s}>{s}.x</option>)}
              <option value={SUBNET_MANUAL}>{tr("kc.subnetManual")}</option>
            </select>
            {subnetManual && (<>
              <input value={subnet} onChange={(e) => { setSubnet(e.target.value); subnetTouched.current = true; setScanNote(null); }}
                onKeyDown={(e) => { if (e.key === "Enter") scanSubnet(); }} disabled={connected || scanning} placeholder="192.168.11"
                className="h-8 px-2 rounded disabled:opacity-40" style={{ width: 110, ...mono, background: "#232833", border: "1px solid #333a46", color: "#e6e9ee" }} />. x
            </>)}
            <button onClick={autoSubnet} disabled={connected || detecting} className="h-8 px-2 rounded text-xs disabled:opacity-40" title={tr("kc.autoTip")} style={{ background: "#333a46", color: "#d7dbe2" }}>{detecting ? tr("kc.detecting") : tr("kc.auto")}</button>
            {detectedIp && <span style={{ color: detectedIp === KC_IP_NONE ? "#c99a5b" : "#7ee0a8" }}>{detectedIp === KC_IP_NONE ? tr("kc.ipNa") : "PC:" + detectedIp}</span>}
          </label>
          <label className="flex items-center gap-1 text-xs" style={{ color: "#aab1bd" }}>
            {tr("kc.port")}<input value={port} onChange={(e) => setPort(e.target.value)} disabled={connected} className="w-16 h-8 px-2 rounded" style={{ ...mono, background: "#232833", border: "1px solid #333a46", color: "#e6e9ee" }} />
          </label>
          {insecure && <span className="text-xs px-2 py-0.5 rounded" style={{ background: "rgba(220,60,60,.18)", color: "#f28b8b", border: "1px solid #7a3535" }} title={tr("kc.httpsTip")}>{tr("kc.https")}</span>}
          <button data-testid="kc-search" onClick={scanSubnet} disabled={connected} className="h-9 px-4 rounded text-sm font-bold disabled:opacity-40" style={scanning ? { background: "#7a4a1f", color: "#fff", border: "1px solid #7a4a1f" } : nextAct === "search" ? KC_NEXT : KC_IDLE}>{scanning ? (tr("kc.stop") + (scan.retry ? tr("kc.recheck", { n: scan.retry }) : scan.done + "/" + scan.total)) : tr("kc.search")}</button>
          <div className="flex-1" />
          {debug && (<>
          <label className="flex items-center gap-1.5 text-xs" style={{ color: "#aab1bd" }}>
            <input type="checkbox" checked={sim} onChange={(e) => { setSim(e.target.checked); simRef.current = e.target.checked; }} />{tr("kc.mock")}
          </label>
          <label className="flex items-center gap-1.5 text-xs" style={{ color: "#aab1bd" }}>
            <input type="checkbox" checked={simNoCar} onChange={(e) => { setSimNoCar(e.target.checked); simNoCarRef.current = e.target.checked; }} />{tr("kc.mockNoCar")}
          </label>
          <label className="flex items-center gap-1.5 text-xs" style={{ color: "#aab1bd" }}>
            {tr("kc.ackWait")}<input type="number" step="0.1" min="0" value={simSec} onChange={(e) => { const v = Number(e.target.value); const s = isNaN(v) ? 0 : v; setSimSec(s); simSecRef.current = s; }} className="w-14 h-8 px-2 rounded" style={{ ...mono, background: "#232833", border: "1px solid #333a46", color: "#e6e9ee" }} />{tr("kc.sec")}
          </label>
          </>)}
          <span data-testid="kc-wsstate" className="text-xs" style={{ color: connected ? "#7ee0a8" : "#8b93a1" }}>{tr("kc.state")}{tr("kc.ws." + wsState)}{ready ? " / READY✓" : ""}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {found.length === 0 && (
            <span className="flex items-center gap-1 text-xs" style={{ color: "#8b93a1" }}>
              {scanning ? tr("kc.searching") : tr("kc.notFound")}{tr("kc.manual")}<input value={wsUrl} onChange={(e) => setWsUrl(e.target.value)} disabled={connected} className="h-7 px-2 rounded" style={{ width: 200, ...mono, background: "#232833", border: "1px solid #333a46", color: "#e6e9ee" }} />
              <button onClick={connect} disabled={connected} className="h-7 px-3 rounded text-xs disabled:opacity-40" style={{ background: "#333a46", color: "#d7dbe2" }}>{tr("kc.connect")}</button>
            </span>
          )}
          {found.map((d) => {
            const key = d.ip + ":" + d.port, isSel = selected === key;
            return (
              /* 見つかった M5キャリコン (rev.76): 押しやすいように大きくし、名前の下に IP:ポートを出す。次に押すボタンならオレンジ */
              <button key={key} data-testid="kc-dev" onClick={() => (isSel && connected ? null : connectTo(d.ip, d.port))} disabled={connected && !isSel}
                className="flex flex-col justify-center px-4 rounded text-sm font-bold disabled:opacity-40" title={d.name + " (" + key + ")"}
                style={{ minHeight: 52, minWidth: 180, textAlign: "left", ...(isSel && connected ? { background: "#2f6b4f", color: "#fff", border: "1px solid #3f8b63" } : nextAct === "pick" ? KC_NEXT : KC_IDLE) }}>
                <span style={{ fontSize: 16, lineHeight: 1.25 }}>{isSel && connected ? tr("kc.connectedTo") : ""}{d.name}</span>
                <span style={{ fontSize: 11, fontWeight: 400, opacity: 0.8, fontFamily: "ui-monospace, monospace" }}>{key}</span>
              </button>
            );
          })}
          {scanning && <span className="text-xs" style={{ color: "#c99a5b" }}>{tr("kc.scanning")} {scan.retry ? tr("kc.recheckWait", { n: scan.retry }) : `${scan.done}/${scan.total}`}</span>}
        </div>
        {/* 検索結果のメッセージ。0件のときは確認すべき点を出す(黙って何も起きないのを防ぐ) */}
        {scanNote && !scanning && (
          <div className="text-xs" style={{ color: found.length ? "#7ee0a8" : "#c99a5b" }}>{trMsg(scanNote)}</div>
        )}
      </div>
      )}

      {/* コントロール */}
      <div className="flex flex-wrap items-center gap-2 px-3 py-2 border-b shrink-0" style={{ borderColor: "#2a2f38", background: "#171a20" }}>
        <div className="flex gap-1">
          <button disabled={running} onClick={toggleInvert} style={iconBtn(false)}><Icon bmp={invert ? KC_ICON.invert : KC_ICON.orig} /><span style={cap}>{tr("kc.invert")}</span></button>
          <button disabled={running} onClick={toggleHflip} style={iconBtn(false)}><Icon bmp={hflip ? KC_ICON.hflip : KC_ICON.orig} /><span style={cap}>{tr("kc.hflip")}</span></button>
          <button disabled={running} onClick={cycleFold} style={iconBtn(fold !== 0, "#8b5cf6")}><Icon bmp={fold === 0 ? KC_ICON.orig : fold === 1 ? KC_ICON.mirror : KC_ICON.chevron} frame={fold === 0} /><span style={cap}>{tr("kc.fold", { f: tr(KC_FOLD[fold]) })}</span></button>
        </div>
        <span className="w-px h-8" style={{ background: "#333a46" }} />
        <div className="flex gap-1">
          <button disabled={running} onClick={toggleVx} style={iconBtn(vx === 2, "#6366f1")}><Icon bmp={KC_ICON.vscale} /><span style={cap}>{tr("kc.vx")}{vx === 2 ? " ×2" : ""}</span></button>
          <button disabled={running} onClick={toggleHx} style={iconBtn(hx === 2, "#6366f1")}><Icon bmp={KC_ICON.hscale} /><span style={cap}>{tr("kc.hx")}{hx === 2 ? " ×2" : ""}</span></button>
        </div>
        <span className="w-px h-8" style={{ background: "#333a46" }} />
        <button onClick={toggleDir} disabled={running} className="h-9 px-3 rounded text-xs font-medium disabled:opacity-40" style={{ background: "#232833", color: "#d7dbe2", border: "1px solid #333a46" }}>
          {tr("kc.dirLabel")}{dir === 0 ? tr("kc.dirUp") : tr("kc.dirDown")}
        </button>
        <span className="text-xs px-1 font-semibold" style={{ color: "#f5a623" }}>{tr("kc.from", { rp: withPass(cursor) })}</span>
        <span className="w-px h-8" style={{ background: "#333a46" }} />
        {/* 空通し: 押すだけ (開始側は選ばない。キャリッジをポイントカムの外に置き、左右どちらへ動かしてもよい。rev.74)。
            送信中は押せず、ストップすると押せる(位置の再設定) */}
        <button data-testid="kc-calib" onClick={() => startCalib(false)} disabled={!calCapable || running || calBusy}
          title={!calCapable ? (connected ? tr("kc.calTip.v2") : tr("kc.calTip.connect"))
            : running ? tr("kc.calTip.running")
            : tr("kc.calTip")}
          className="h-9 px-4 rounded text-sm font-bold disabled:opacity-40"
          style={nextAct === "calib" ? KC_NEXT : KC_IDLE}>
          {calBusy ? tr("kc.calBusy") : calCapable && kcCalOk(cst) ? tr("kc.calDone") : tr("kc.calBtn")}
        </button>
        <button data-testid="kc-start" onClick={toggleRun} disabled={(over && !running) || (!running && !!startWhy)} title={!running && startWhy ? startWhy : undefined} className="h-9 px-5 rounded text-sm font-bold disabled:opacity-40" style={running ? { background: "#dc4b4b", color: "#fff", border: "1px solid #dc4b4b" } : nextAct === "start" ? KC_NEXT : KC_IDLE}>
          {running ? tr("kc.stopBtn") : tr("kc.startBtn")}
        </button>
        <button onClick={() => stepStart(true)} disabled={running} title={tr("kc.stepFwd", { d: tr(dir === 0 ? "kc.rowPlus" : "kc.rowMinus"), u: tr(passN > 1 ? "kc.stepPass" : "kc.stepRow") })} className="h-11 w-12 flex items-center justify-center rounded text-2xl font-bold disabled:opacity-40" style={{ background: "#232833", color: "#d7dbe2", border: "1px solid #333a46" }}>{dir === 0 ? "▲" : "▼"}</button>
        <button onClick={() => stepStart(false)} disabled={running} title={tr("kc.stepBack", { d: tr(dir === 0 ? "kc.rowMinus" : "kc.rowPlus"), u: tr(passN > 1 ? "kc.stepPass" : "kc.stepRow") })} className="h-11 w-12 flex items-center justify-center rounded text-2xl font-bold disabled:opacity-40" style={{ background: "#232833", color: "#d7dbe2", border: "1px solid #333a46" }}>{dir === 0 ? "▼" : "▲"}</button>
        <button onClick={resetStart} disabled={running} title={tr("kc.resetTip")} className="h-9 px-3 rounded text-xs font-medium disabled:opacity-40" style={{ background: "#232833", color: "#d7dbe2", border: "1px solid #333a46" }}>{tr("kc.reset")}</button>
      </div>

      {/* キャリッジ表示(パターンの上): 次に編む段(大きく)、キャリッジの位置と動かす向き、ポイントカム・カーソル、空通しの状態 */}
      {(() => {
        const st = calCapable ? cst : null, ok = kcCalOk(st), ph = st ? st.phase : 0;
        const nextIdx = running ? (pending != null ? pending : cursor) : cursor;
        const nextCol = passN > 1 && inRange(nextIdx) ? kcPal[tx.color[nextIdx]] : null;
        const mode = calCapable ? "live" : connected && devVer > 0 ? "v2" : connected ? "none" : "none";
        const tone = !calCapable ? "#8b93a1" : !st ? "#8b93a1" : ph >= 4 ? "#7ee0a8" : ph === 1 ? "#f5a623" : ph >= 2 ? "#6cc4ff" : "#8b93a1";
        const guide = noDevice ? tr("kc.guide.noDev")
          : mode === "v2" ? tr("kc.guide.v2") : kcGuide(st);
        return (
          <div data-testid="kc-carriage" className="flex flex-col gap-1 px-3 py-2 border-b shrink-0" style={{ borderColor: "#2a2f38", background: "#151b24" }}>
            <div className="flex flex-wrap items-stretch gap-3">
              <div data-testid="kc-nextrow" className="flex flex-col justify-center px-3 py-1 rounded shrink-0" style={{ background: "#1d2430", border: "1px solid #333a46", minWidth: 132 }}>
                <span className="text-xs" style={{ color: "#8b93a1" }}>{running ? tr("kc.next") : tr("kc.nextStart")}</span>
                <span className="font-bold" style={{ fontSize: 34, lineHeight: 1.1, color: "#f5a623" }}>{tr("kc.bigRow", { n: rowNo(nextIdx) })}</span>
                <span className="flex items-center gap-1 text-xs" style={{ color: "#aab1bd" }}>
                  {nextCol && <i style={{ width: 10, height: 10, background: nextCol, border: "1px solid #5f6875", borderRadius: 2, display: "inline-block" }} />}
                  {passN > 1 ? tr("kc.passOf", { p: passOf(nextIdx), n: passN }) : ""}{tr("kc.totalRows", { n: designRows })}
                </span>
              </div>
              {/* 狭い画面では次に編む段の下へ回り込む */}
              <div style={{ flex: "1 1 300px", minWidth: 0 }}><CarriageBed st={st} mode={mode} /></div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span data-testid="kc-phase" className="text-xs px-2 py-0.5 rounded font-semibold" style={{ color: tone, border: `1px solid ${tone}` }}>{!calCapable ? (mode === "v2" ? tr("kc.dispOnly") : tr("kc.ws.idle")) : st ? kcPhaseText(ph) : tr("kc.phase.0")}</span>
              <span data-testid="kc-guide" className="text-xs" style={{ color: "#d7dbe2" }}>{guide}</span>
              <div className="flex-1" />
              {st && calCapable && <span className="text-xs" style={{ color: "#8b93a1" }}>{tr("kc.carriage")}{st.move ? tr("kc.carMoving", { lr: kcDirText(st.move), n: st.count }) : (KC_SIDE[st.side] ? tr(KC_SIDE[st.side]) : tr("kc.unknown"))}</span>}
              {ok && <span data-testid="kc-result" className="text-xs" style={{ color: "#8b93a1" }} title={tr("kc.resultTip")}>{tr("kc.zone")}{st.wins.map(([lo, hi]) => tr("kc.win", { lo, hi, n: hi - lo + 1 })).join(tr("sep.list"))}{st.off ? tr("kc.lead", { n: st.off }) : ""}{st.pc3 ? tr("kc.pc3") : ""}{ph === 5 ? tr("kc.trav", { n: st.trav }) : ""}</span>}
              {st && st.err !== 0 && ph <= 1 && <span data-testid="kc-err" className="text-xs px-2 py-0.5 rounded" style={{ background: "rgba(220,60,60,.18)", color: "#f28b8b", border: "1px solid #7a3535" }}>{tr("kc.mismatch", { e: kcBitsText(st.err, KC_CAL_ERR) })}</span>}
              {/* 空通しで検知したカーソル(rev.34 の機器)。往路・復路それぞれ最初に検知したカーソルを 0 とし、2 つめ以降は進行方向へ何目あとか。
                  カーソルの位置に使うのは右へ動かしたパスだけ(rev.51。左へ動かしたパスのパルスは位置の意味が分からない)で、
                  そちらが 1 つなら正常、2 つ以上なら赤で出す(+1目なら同じパルスの数え直し、離れていればカーソルが本当に 2 つある)。
                  左へ動かしたパスは「参考」として出し、色の判定に使わない */}
              {st && st.curs && ph >= 1 && ph <= 4 && (st.curs[0].list.length > 0 || st.curs[1].list.length > 0) && (() => {
                /* 開始側が分からない (rev.74 の機器が不一致のあと置き場所の案内に戻ったとき。[5] = 2) ときは向きの矢印と「参考」を出さず、
                   どちらかのパスで 2 つ以上なら赤 (機器の判定と同じ) */
                const known = st.start === 0 || st.start === 1;
                const vi = st.start === 1 ? 0 : 1;   // 右へ動かしたパス: 左端から始めたなら往路、右端からなら復路
                const many = (c) => c.list.length > 1 || c.over;
                const multi = known ? many(st.curs[vi]) : many(st.curs[0]) || many(st.curs[1]);
                const outA = !known ? "" : st.start === 1 ? "→" : "←", backA = !known ? "" : st.start === 1 ? "←" : "→";
                const refT = known ? tr("kc.cur.ref") : "";
                return (
                  <span data-testid="kc-cursors" className="text-xs px-2 py-0.5 rounded"
                    title={tr("kc.cursTip")}
                    style={multi ? { background: "rgba(220,60,60,.18)", color: "#f28b8b", border: "1px solid #7a3535" } : { color: "#8b93a1", border: "1px solid #333a46" }}>
                    {tr("kc.curs", { oa: outA, a: kcCurText(st.curs[0]), an: vi === 0 ? "" : refT, ba: backA, b: kcCurText(st.curs[1]), bn: vi === 1 ? "" : refT })}
                  </span>);
              })()}
              {st && st.warn !== 0 && ph === 5 && <span className="text-xs px-2 py-0.5 rounded" style={{ background: "rgba(201,154,91,.15)", color: "#c99a5b" }}>⚠ {kcBitsText(st.warn, KC_WARN)}</span>}
            </div>
          </div>
        );
      })()}

      {/* 本体：パターン(状態着色) 全幅 */}
      <div className="flex-1 min-w-0 flex flex-col min-h-0">
        <div className="flex items-center gap-3 px-3 py-1 text-xs shrink-0" style={{ color: "#8b93a1" }}>
          <span className="flex items-center gap-1"><i style={{ width: 10, height: 10, background: "rgba(168,85,247,.75)", borderRadius: 2, display: "inline-block" }} />{tr("kc.legSent")}</span>
          <span className="flex items-center gap-1"><i style={{ width: 10, height: 10, background: "rgba(74,158,255,.7)", borderRadius: 2, display: "inline-block" }} />{tr("kc.legSending")}</span>
          <span className="flex items-center gap-1"><i style={{ width: 10, height: 10, background: "rgba(245,166,35,.7)", borderRadius: 2, display: "inline-block" }} />{tr("kc.legStart")}</span>
        </div>
        <div className="flex-1 overflow-auto p-3" style={{ minHeight: 0 }}>
          <canvas ref={viewRef} style={{ display: "block", imageRendering: "pixelated", borderRadius: 4, boxShadow: "0 2px 14px rgba(0,0,0,.5)" }} />
        </div>
      </div>

      {/* デバッグ：通信ログ / 送信データ（最下部・左右2ペイン・非表示可） */}
      {debug && (
        <div className="flex shrink-0 border-t" style={{ height: 220, borderColor: "#2a2f38", background: "#14161c" }}>
          <div className="flex-1 min-w-0 flex flex-col border-r" style={{ borderColor: "#2a2f38" }}>
            <div className="px-3 py-1.5 text-xs font-bold shrink-0" style={{ color: "#8b93a1", background: "#171a20" }}>{tr("kc.logTitle")}</div>
            <div className="overflow-auto p-2 flex-1" style={{ ...mono, background: "#0e1014", color: "#d7dbe2" }}>
              {log.length === 0 && <div style={{ color: "#5a6270" }}>{tr("kc.logEmpty")}</div>}
              {log.map((e, i) => (
                <div key={i}>
                  <div><span style={{ color: e.d === "TX" ? "#f5a623" : "#4fd18b", marginRight: 4 }}>{e.d}</span><span style={{ color: "#8b93a1" }}>{e.t.padEnd(11)}</span>{e.hex} <span style={{ color: "#5a6270" }}>({e.n}B)</span></div>
                  {e.bits && <div style={{ color: "#6cc4ff", paddingLeft: 24, letterSpacing: 1 }}>{e.bits}</div>}
                </div>
              ))}
            </div>
          </div>
          <div className="flex-1 min-w-0 flex flex-col">
            <div className="px-3 py-1.5 text-xs font-bold shrink-0" style={{ color: "#8b93a1", background: "#171a20" }}>{tr("kc.outTitle")}</div>
            <div className="overflow-auto p-2 flex-1" style={{ ...mono, background: "#0e1014" }}>
              {outbound.list.map((e, i) => (
                <div key={i}>
                  <div style={i === 0 ? { color: "#b794f6" } : { color: "#cfd4dc" }}><span style={{ color: "#8b93a1", display: "inline-block", width: 88 }}>{e.label}</span>{e.hex} <span style={{ color: "#5a6270" }}>({e.n}B)</span></div>
                  {e.bits && <div style={{ color: "#6cc4ff", paddingLeft: 88, letterSpacing: 1 }}>{e.bits}</div>}
                </div>
              ))}
              {outbound.more > 0 && <div style={{ color: "#5a6270" }}>{tr("kc.more", { n: outbound.more, t: rows })}</div>}
            </div>
            <div className="text-xs px-2 py-1 shrink-0" style={{ color: "#5a6270" }}>{tr("kc.protoNote")}</div>
          </div>
        </div>
      )}
      {/* キャリッジの接続確認(rev.53): 確かめられないとき、接続確認を無視して空通しを始めるか尋ねる */}
      {carAsk && (
        <div data-testid="kc-carask" className="fixed inset-0 z-50 flex items-center justify-center" style={{ background: "rgba(10,12,16,0.6)" }}>
          <div className="rounded-lg shadow-xl p-4 mx-4" style={{ background: "#262b34", border: "1px solid #3a4150", maxWidth: 320 }}>
            <p className="text-sm mb-4 whitespace-pre-line" style={{ color: "#e6e9ee", lineHeight: 1.6 }}>{tr("kc.car.ask")}</p>
            <div className="flex flex-wrap justify-end gap-2">
              <button onClick={cancelCarAsk} className="h-9 px-3 rounded-md text-xs" style={{ background: "#333a46", color: "#c8cdd6" }}>{tr("ui.cancel")}</button>
              <button onClick={() => startCalib(true)} className="h-9 px-3 rounded-md text-xs font-medium" style={{ background: "#f5a623", color: "#1d1d1d" }}>{tr("kc.car.ignore")}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================== App ============================== */

export default function KnitPatternMaker() {
  const [doc, setDoc] = useState(() => ({
    stitches: 24, rows: 60,
    palette: DEFAULT_PALETTE.slice(),
    grid: mkGrid(60, 24, 0),
    control: Array(60).fill(0), // デザイン段ごとの制御4bit(0..15)=第1パス(色1層)の制御
    passControl: [],            // 段ごと・パスごとの制御4bit。第2パス以降だけを使う(添字0は見ない。第1パスは control が正)
    colors: 1,                  // 地色を除く色数 c。2色(c=1)=1パス、3色以上は c+1 パス
    gaugeRatio: 0.75,
  }));
  const docRef = useRef(doc);
  useEffect(() => { docRef.current = doc; }, [doc]);

  /* -------- 編み機へ転送中のロック --------
     転送は MODE_ENTER で目数・段数を宣言してから ROW_DATA を流す方式なので、途中で doc が
     差し替わると機器側と食い違う(段数が減れば sendRow が範囲外を掴んで転送が落ちる)。
     running は KnitControl 内部の状態なので onRunningChange で親へ引き上げ、doc の変更経路
     (commit / undo / redo)をここで一括して塞ぐ。UI 側の disabled は利用者への提示用で、
     実際の防御はこのゲートが担う。 */
  const [knitBusy, setKnitBusy] = useState(false);
  const knitBusyRef = useRef(false);
  const sayRef = useRef(() => {});
  const setKnitRunning = useCallback((v) => { knitBusyRef.current = v; setKnitBusy(v); }, []);
  const busyBlocked = useCallback(() => {
    if (!knitBusyRef.current) return false;
    sayRef.current(tr("app.busy"));
    return true;
  }, []);

  /* -------- history (undo/redo, 50件) -------- */
  const undoRef = useRef([]); const redoRef = useRef([]);
  const [histVer, setHistVer] = useState(0);
  const snapshot = (d) => ({ stitches: d.stitches, rows: d.rows, palette: d.palette.slice(), grid: cloneGrid(d.grid), control: (d.control || []).slice(), passControl: (d.passControl || []).map((a) => (a ? a.slice() : a)), colors: d.colors, gaugeRatio: d.gaugeRatio });
  const pushUndo = useCallback((d) => {
    undoRef.current.push(snapshot(d));
    if (undoRef.current.length > 50) undoRef.current.shift();
    redoRef.current = [];
    setHistVer((v) => v + 1);
  }, []);
  /* 1回の編集 = 1履歴(updater内でのsetState回避のため同期refを使用) */
  const commit = useCallback((updater) => {
    if (busyBlocked()) return;
    const prev = docRef.current;
    pushUndo(prev);
    let next = typeof updater === "function" ? updater(snapshot(prev)) : updater;
    /* 図案に色数の外の色番号が入ったら(別の色数の図案からの貼り付けなど)、色数をその番号まで引き上げる。
       書き出しと転送は「使っている最大の色番号」でパス数を決めるので、画面の色数と常にそろえておく。 */
    const m = maxColorNo(next.grid);
    if (m > clamp(next.colors || 1, 1, MAX_COLOR_NO)) {
      next = { ...next, colors: clamp(m, 1, MAX_COLOR_NO) };
      sayRef.current(tr("app.colorRaised", { m, c: m + 1, p: passCount(m) }));
    }
    docRef.current = next;
    setDoc(next);
  }, [pushUndo, busyBlocked]);
  /* 読み込み・新規のように、編集ではなくパターンを入れ替える commit。入れ替えた直後は「編集なし」とする */
  const commitLoaded = (updater) => { commit(updater); cleanDocRef.current = docRef.current; setPatDirty(false); };
  const undo = useCallback(() => {
    if (busyBlocked()) return;
    if (!undoRef.current.length) return;
    redoRef.current.push(snapshot(docRef.current));
    const p = undoRef.current.pop();
    docRef.current = p;
    setDoc(p);
    setHistVer((v) => v + 1);
    setSelection(null); setGhost(null);
    setSInput(String(p.stitches)); setRInput(String(p.rows));
  }, [busyBlocked]);
  const redo = useCallback(() => {
    if (busyBlocked()) return;
    if (!redoRef.current.length) return;
    undoRef.current.push(snapshot(docRef.current));
    const p = redoRef.current.pop();
    docRef.current = p;
    setDoc(p);
    setHistVer((v) => v + 1);
    setSelection(null); setGhost(null);
    setSInput(String(p.stitches)); setRInput(String(p.rows));
  }, [busyBlocked]);

  /* -------- UI state -------- */
  const [editMode, setEditMode] = useState(false); // false=表示モード(デフォルト), true=編集モード
  const [knitCtrl, setKnitCtrl] = useState(false); // 編み機コントロール(WS転送)のオーバーレイ
  /* 一度つないだ編み機コントローラーの接続先。コントロールを閉じると KnitControl は
     アンマウントされて状態を失うので、記憶はここ(親)に置き、次に開いたとき自動で接続し直す(7.6)。 */
  const [lastConn, setLastConn] = useState(null);   // { url, key, subnet, port }
  const [tool, setTool] = useState("pen"); // pen | fill | line | rect | select
  const [mirror, setMirror] = useState(false);
  const [rectFilled, setRectFilled] = useState(false);
  const [selColor, setSelColor] = useState(1);
  const [cellSize, setCellSize] = useState(22);
  const [selection, setSelection] = useState(null); // {x,y,w,h}
  const [clipboard, setClipboard] = useState(null); // {w,h,cells}
  const [ghost, setGhost] = useState(null); // {x,y,w,h,cells,src?:{x,y,w,h}}
  const [dragShape, setDragShape] = useState(null); // line/rect preview {x0,y0,x1,y1}
  const [menuOpen, setMenuOpen] = useState(false);
  const [previewKnit, setPreviewKnit] = useState(true);
  const [previewRepeat, setPreviewRepeat] = useState(false);
  const [checks, setChecks] = useState({ colors: false, maxColors: 2, float: false, floatLimit: 5 });
  const [sInput, setSInput] = useState("24");
  const [rInput, setRInput] = useState("60");
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);
  /* commit/undo/redo は say より前で定義されるため、ref 経由で参照する */
  const say = useCallback((msg, ms = 2600) => {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), ms);
  }, []);
  sayRef.current = say;
  /* サンドボックスでwindow.confirmが無効な場合に備えた自作確認ダイアログ */
  const [confirmBox, setConfirmBox] = useState(null); // {msg, onOk, okOnly?, okLabel?, altLabel?, onAlt?}
  const ask = (msg, onOk) => setConfirmBox({ msg, onOk });
  /* OKだけの警告ダイアログ(選択肢がない通知に使う) */
  const warn = (msg) => setConfirmBox({ msg, onOk: null, okOnly: true });

  /* palette panel */
  const [palPos, setPalPos] = useState(null); // null = 初期位置(右下)
  const [palMin, setPalMin] = useState(false);
  /* 選択・配置の操作パレット。以前は図案の上に差し込む帯だったが、出入りするたびに図案が
     上下へ動いてドラッグ中の座標がずれたため、絶対配置の浮動パレットにした(3.3)。
     絶対配置なので開閉しても図案の位置は動かない。 */
  const [editBarOpen, setEditBarOpen] = useState(true);
  const [editBarMin, setEditBarMin] = useState(false);
  const [editBarPos, setEditBarPos] = useState(null);   // null = 初期位置
  const colorInputRef = useRef(null);
  const [hexDraft, setHexDraft] = useState(DEFAULT_PALETTE[1]);
  /* パレット下部のカラー変更バーの開閉。既定は閉じてパレットを小さく保ち、
     スウォッチの長押しで開く。見出しの「色」ボタンでも開閉できるので、
     長押しを知らなくても色を変えられる(3.6)。 */
  const [colorBarOpen, setColorBarOpen] = useState(false);
  /* hex入力は選択中の色番号と現在の配色に追従させる(入力中に書き換わることはない) */
  useEffect(() => { setHexDraft(padPalette(doc.palette)[selColor] || "#000000"); }, [selColor, doc.palette]);
  /* preview floating window (デスクトップ用) */
  const [pvOpen, setPvOpen] = useState(true);
  const [pvMin, setPvMin] = useState(false);
  const [pvBox, setPvBox] = useState({ x: 12, y: 12, w: 280, h: 340 });
  const [swatchMenu, setSwatchMenu] = useState(null); // {index,x,y,mode}
  const [gridMenu, setGridMenu] = useState(null); // {col,row,x,y} グリッド上の右クリックメニュー
  /* SR形式パターン集(メモリ内保持) */
  const [library, setLibrary] = useState([]); // entry = { s, r, grid, palette, colors, control, passControl }
  /* 表示言語。切り替えるときは LANG を書き換えてから描き直す(tr は LANG を見る)。選んだ言語は次回も使う */
  const [lang, setLangState] = useState(LANG);
  if (LANG !== lang) LANG = lang;
  const changeLang = (l) => {
    if (!LANGS.includes(l)) return;
    LANG = l;
    try { window.localStorage.setItem(LANG_KEY, l); } catch (_) { /* 保存できない環境では今回だけ */ }
    setLangState(l);
  };
  /* ブラウザのタブ名にも版を出す(HTML の <title> もビルド時に同じ文字列にしている)。言語を変えたら付け直す */
  useEffect(() => { try { document.title = tr("app.title", { rev: APP_REV }); document.documentElement.lang = lang; } catch (_) { /* document の無い環境 */ } }, [lang]);
  /* パターン集への登録・保存を促す印。
     ・patDirty: 今のパターンが、読み込んだ・新規にした・パターン集へ追加した時点から編集されている。
       その時点の doc を cleanDocRef に覚え、doc が別のものになったら編集ありとする(元に戻すで戻した場合も編集ありのまま)。
       図案に何か描かれていて、パターン集に空きがあれば「パターン集に追加」ボタンに色を付ける。
     ・libDirty: パターン集が、パターン集ファイルを保存・読み込み(置き換え)した時点から変わっている
       (追加・取り込み・削除)。「パターン集を保存」ボタンに色を付ける。パターン集が空になったら消す。 */
  const cleanDocRef = useRef(null);
  const [patDirty, setPatDirty] = useState(false);
  const [libDirty, setLibDirty] = useState(false);
  const markDocClean = () => { cleanDocRef.current = docRef.current; setPatDirty(false); };
  useEffect(() => {
    if (cleanDocRef.current === null) cleanDocRef.current = doc;   // 起動時のパターンは編集なし
    setPatDirty(doc !== cleanDocRef.current);
  }, [doc]);
  useEffect(() => { if (!library.length) setLibDirty(false); }, [library.length]);
  /* パターン集に結びついたファイル名。パターン集ファイルを読み込むと入り、保存するとその名前になる。
     パターン集の上部に表示し、保存ダイアログの候補名に使う。パターン集が空になったら消す。 */
  const [libName, setLibName] = useState("");
  /* パターン集に結びついたメモ。ファイル名と同じ扱いで、読み込むと入り、保存するとその内容になる。 */
  const [libMemo, setLibMemo] = useState("");
  useEffect(() => { if (!library.length) { setLibName(""); setLibMemo(""); } }, [library.length]);
  /* パターン集の検索語(タグ・番号。rev.77)。パターン集ウィンドウ(PC・スマホ)の上部で入力し、一覧を絞り込む。
     窓を閉じても残し、パターン集が空になったら消す */
  /* libQuery は検索に使っている語(「検索」ボタン・Enter・タグの札で決まる)、libDraft は検索欄に打っている語。
     打っただけでは絞り込まない。libFuzzy はあいまい検索(既定はオン) */
  const [libQuery, setLibQuery] = useState("");
  const [libDraft, setLibDraft] = useState("");
  const [libFuzzy, setLibFuzzy] = useState(true);
  useEffect(() => { if (!library.length) { setLibQuery(""); setLibDraft(""); } }, [library.length]);
  const [tagBox, setTagBox] = useState(null);     // タグ編集ダイアログ { i, entry, text }
  const tagInputRef = useRef(null);
  const [bulkBox, setBulkBox] = useState(null);   // まとめてタグ ダイアログ { ids, refs, text, mode, q }
  const bulkInputRef = useRef(null);
  const [saveBox, setSaveBox] = useState(null);   // 保存名ダイアログ { name, error }
  const saveNameRef = useRef(null);
  /* パターン集ピッカー(フローティングウィンドウ) */
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerBox, setPickerBox] = useState({ x: 40, y: 60, w: 340, h: 400 });
  const [pickerNew, setPickerNew] = useState(null); // 直前の読み込みで追加した範囲 {from,to}(indexは含む/含まない)。ハイライト用
  useEffect(() => { if (!pickerOpen) setPickerNew(null); }, [pickerOpen]); // 閉じたら新規ハイライトを解除
  /* 選択やゴーストが現れたら操作パレットを開く。有無が変わった瞬間だけ働くので、
     選択したまま閉じたパレットが勝手に開き直すことはない。 */
  useEffect(() => { if (selection || ghost) setEditBarOpen(true); }, [!!selection, !!ghost]);
  const fileInputRef = useRef(null);
  const txtInputRef = useRef(null);
  const binInputRef = useRef(null); // U-BOXバイナリ読込用のfile入力
  const datInputRef = useRef(null); // PC10 .DAT 読込用のfile入力(複数選択可)
  const libInputRef = useRef(null); // パターン集ファイル(全データ・JSON)読込用のfile入力

  /* responsive */
  const [isNarrow, setIsNarrow] = useState(false);
  const [mobileTab, setMobileTab] = useState("edit");
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const on = () => setIsNarrow(mq.matches);
    on(); mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  const gridCanvasRef = useRef(null);
  const scrollRef = useRef(null);
  const previewCanvasRef = useRef(null);
  const previewWrapRef = useRef(null);
  /* 固定表示(フリーズ)ペイン: 左=段数インデックス+制御マス+制御記号 / 上=目数インデックス+凡例 */
  const leftPaneRef = useRef(null);
  const topPaneRef = useRef(null);
  const cornerPaneRef = useRef(null);
  const dprRef = useRef(1);
  const frozenRafRef = useRef(0);
  const paintFrozenRef = useRef(() => {});

  /* 描く色は選択中の色番号そのもの。消すときは地色(色0)スロットを選ぶ。 */
  const drawColor = selColor;
  /* 選択中の色番号は色数の範囲に収める。色数が下がる経路は色数の変更だけでなく、パターン読込・JSON読込・undo/redo
     もあるので doc.colors に追従させる(範囲外の色のまま描くと、画面の色数のまま黙ってパス数が増えていた)。 */
  useEffect(() => {
    const n = clamp(doc.colors || 1, 1, MAX_COLOR_NO);
    if (selColor > n) setSelColor(n);
  }, [doc.colors, selColor]);
  const S = doc.stitches, R = doc.rows;
  const maxCell = Math.min(44, Math.max(6, Math.floor(3800 / Math.max(S, R))));
  const cell = Math.min(cellSize, maxCell);

  /* ============================== 検証 ============================== */
  const warns = useMemo(() => {
    const colorRows = new Set(), floatRows = new Set();
    if (!checks.colors && !checks.float) return { colorRows, floatRows };
    for (let r = 0; r < R; r++) {
      const row = doc.grid[r];
      if (checks.colors) {
        const set = new Set(row);
        if (set.size > checks.maxColors) colorRows.add(r);
      }
      if (checks.float) {
        const last = new Map();
        for (let c = 0; c < S; c++) {
          const v = row[c];
          if (last.has(v) && c - last.get(v) - 1 > checks.floatLimit) floatRows.add(r);
          last.set(v, c);
        }
      }
    }
    return { colorRows, floatRows };
  }, [doc.grid, checks, S, R]);
  const warnCount = warns.colorRows.size + warns.floatRows.size;

  /* ============================== グリッド描画 ============================== */
  /* 左側に [段番号ガター][制御ビット4列][空け1列] を確保。M.left はパターンの原点。 */
  const IDXW = 26;                          // 段番号ガター幅(px)
  const CTRLN = 4, CTRLGAP = 1;             // 制御ビット列数 / パターンとの空け列(横)
  /* 制御マスを何本の帯に割るか = パス数。設定した色数、図案で使っている色数、
     読み込みで保持した各パスの制御4bitの本数、のうち最大を採る。 */
  const ctrlPassN = useMemo(() => {
    let m = 0;
    for (const row of doc.grid) for (const v of row) if (v > m) m = v;
    const held = (doc.passControl || []).reduce((a, x) => Math.max(a, x ? x.length : 0), 0);
    const c = clamp(Math.max(m, doc.colors || 0), 1, MAX_COLOR_NO);
    return clamp(Math.max(passCount(c), held), 1, MAX_PASS);
  }, [doc.grid, doc.passControl, doc.colors]);

  /* 編集モードで制御ビット(ブザー・指示ビット)を表示・編集するパス。
     ・2色(1パス)は色1パスだけなので固定(ドロップリストは無効)。
     ・多色(n色 = nパス)は色1パス〜色(n−1)パスから選ぶ。最終の色nパスは地色(色0)を編むパスで、
       地色と同じ図案になるため選択肢に出さない(編集しない)。
     色1パスはデザイン段の制御(doc.control)そのもの、色2パス以降はパス固有(doc.passControl)。
     非編集モードは選択に関係なく、全パスの制御ビットを横帯に分けて並べて表示する。
     以前は既定が「制御ビット表示モード」(編集しない)で、そのまま制御マスを押しても何も変わらなかった。 */
  const [ctrlTarget, setCtrlTarget] = useState(1);
  const ctrlMaxPass = ctrlPassN < 2 ? 1 : ctrlPassN - 1;   // 選べるパスの上限
  const ctrlSel = clamp(ctrlTarget, 1, ctrlMaxPass);        // 実際に表示・編集するパス
  useEffect(() => { if (ctrlTarget !== ctrlSel) setCtrlTarget(ctrlSel); }, [ctrlTarget, ctrlSel]);

  const TOPLBL = 30, TOPGAP = 1;            // 上部ラベル帯の高さ(px) / 目数インデックスとパターンの空け行(縦・左のCTRLGAPと対応)
  const ctrlW = (CTRLN + CTRLGAP) * cell;   // 制御領域(空け列含む)の幅
  const M = { left: IDXW + ctrlW, top: TOPLBL + TOPGAP * cell, right: 8, bottom: 22 }; // top=ラベル帯+空け行
  const PAD = 12;                           // スクロール領域の内側余白(固定ペインの位置合わせに使用)
  const PANE_BG = "#20242c";                // スクロール領域の背景(固定ペインの下敷き)
  /* 貼り付け(ゴースト)の配置余白。ゴーストを置いているあいだは、図案の上と右に「広げて貼れる範囲」を
     キャンバスへ足し、目数・段数の外へはみ出した部分も見えるようにする(確定時に広げて貼れる。confirmGhost)。
     広げるのは最上段の上と右端の右だけ(既存の段番号・目番号が動かない側)で、左端・最下段の外は従来どおり切り捨て。
     余白の大きさはゴーストの段数・目数ぶん(MAX_R / MAX_S を超えない)で、置いているあいだは縮めない。
     ドラッグ中に縮めると、上の余白が減ったぶん図案が画面上で動き、指の下のマスがずれてゴーストが走ってしまうため。
     上の余白は図案全体を ghostOY だけ下げて描く。当たり判定(toLocal)と固定ペインはこの量を差し引く。
     余白はゴーストをドラッグしている最中には広げない(選択範囲をつかんで移動するときは、つかんだ瞬間に
     ゴーストができる。そこで余白が増えると指の下のマスがずれるため)。指を離した時点で広げる。 */
  const ghostResRef = useRef({ top: 0, right: 0 });
  const ghostDragRef = useRef(false);        // ゴーストをドラッグ中(余白を広げない)
  const ghostRes = !ghost ? { top: 0, right: 0 }
    : ghostDragRef.current ? ghostResRef.current
    : { top: Math.max(ghostResRef.current.top, Math.min(ghost.h, MAX_R - R)), right: Math.max(ghostResRef.current.right, Math.min(ghost.w, MAX_S - S)) };
  ghostResRef.current = ghostRes;
  const ghostOY = ghostRes.top * cell;
  const ghostResDrawnRef = useRef(0);        // 前回描いたときの上の余白(段)。変わったぶんスクロールを補正する
  const revealGhostRef = useRef(false);      // 次の描画でゴーストが見える位置までスクロールする(パターン集からのコピー)
  /* ゴーストの位置を置ける範囲に収める。上は余白の段数まで、右は余白の目数まで(=広げられる上限)、
     左と下は少なくとも1目・1段が図案にかかるところまで。 */
  const fitGhost = (g) => {
    const grow = !ghostDragRef.current;
    const rt = grow ? Math.max(ghostResRef.current.top, Math.min(g.h, MAX_R - R)) : ghostResRef.current.top;
    const rr = grow ? Math.max(ghostResRef.current.right, Math.min(g.w, MAX_S - S)) : ghostResRef.current.right;
    return { ...g, x: clamp(g.x, -(g.w - 1), Math.max(-(g.w - 1), S + rr - g.w)), y: clamp(g.y, -rt, R - 1) };
  };
  /* 本体キャンバスがスクロール内容の中で PAD の位置からどれだけずれているか。編集モードでは制御層のドロップリストが
     キャンバスの上に入り、その高さぶん下がる。固定ペインの転写位置と当たり判定の読み替えはこの量で補正する。
     (offset を持たない環境では 0) */
  const canvasShift = (cv) => ({ ex: Math.max(0, (cv.offsetLeft || 0) - PAD), ey: Math.max(0, (cv.offsetTop || 0) - PAD) });
  useEffect(() => {
    const cv = gridCanvasRef.current;
    if (!cv) return;
    const cssW = M.left + (S + ghostRes.right) * cell + M.right;
    const cssH = ghostOY + M.top + R * cell + M.bottom;
    const dpr = Math.min(window.devicePixelRatio || 1, 4096 / Math.max(cssW, cssH), 2);
    dprRef.current = dpr;                    // 固定ペインが同じ倍率で転写できるように保持
    cv.width = Math.round(cssW * dpr); cv.height = Math.round(cssH * dpr);
    cv.style.width = cssW + "px"; cv.style.height = cssH + "px";
    /* 上の配置余白が増減したら、そのぶんスクロールをずらして図案を画面上の同じ位置に保つ */
    const sc0 = scrollRef.current;
    if (sc0 && ghostResDrawnRef.current !== ghostRes.top) sc0.scrollTop += (ghostRes.top - ghostResDrawnRef.current) * cell;
    ghostResDrawnRef.current = ghostRes.top;
    const ctx = cv.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#e8e4da";
    ctx.fillRect(0, 0, cssW, cssH);
    /* 以降は図案の座標で描く(上の配置余白ぶん下げる。余白が無ければ従来と同じ) */
    ctx.setTransform(dpr, 0, 0, dpr, 0, ghostOY * dpr);
    /* 配置余白(広げて貼れる範囲)。淡い青で塗り、マスの目安の線を引く */
    if (ghost && (ghostRes.top || ghostRes.right)) {
      ctx.save();
      const zx0 = M.left, zx1 = M.left + (S + ghostRes.right) * cell;
      const zy0 = M.top - ghostRes.top * cell, zy1 = M.top + R * cell;
      ctx.fillStyle = "rgba(56,189,248,0.13)";
      if (ghostRes.top) ctx.fillRect(zx0, zy0, zx1 - zx0, M.top - zy0);
      if (ghostRes.right) ctx.fillRect(M.left + S * cell, M.top, ghostRes.right * cell, R * cell);
      ctx.strokeStyle = "rgba(40,110,150,0.22)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let c = 0; c <= S + ghostRes.right; c++) {
        const x = M.left + c * cell + 0.5;
        if (ghostRes.top) { ctx.moveTo(x, zy0); ctx.lineTo(x, M.top); }
        if (c >= S) { ctx.moveTo(x, M.top); ctx.lineTo(x, zy1); }
      }
      for (let r = -ghostRes.top; r <= R; r++) {
        const y = M.top + r * cell + 0.5;
        if (r <= 0) { ctx.moveTo(zx0, y); ctx.lineTo(zx1, y); }
        else if (ghostRes.right) { ctx.moveTo(M.left + S * cell, y); ctx.lineTo(zx1, y); }
      }
      ctx.stroke();
      ctx.restore();
    }
    /* cells */
    const pal = padPalette(doc.palette);
    for (let r = 0; r < R; r++) {
      const row = doc.grid[r];
      for (let c = 0; c < S; c++) {
        ctx.fillStyle = pal[row[c]] || "#f00";
        ctx.fillRect(M.left + c * cell, M.top + r * cell, cell + 0.5, cell + 0.5);
      }
    }
    /* move元の表示(ghost.src は地色で表示) */
    if (ghost && ghost.src) {
      ctx.fillStyle = doc.palette[0];
      ctx.fillRect(M.left + ghost.src.x * cell, M.top + ghost.src.y * cell, ghost.src.w * cell, ghost.src.h * cell);
    }
    /* line/rect プレビュー */
    if (dragShape) {
      ctx.globalAlpha = 0.65;
      ctx.fillStyle = doc.palette[drawColor];
      const put = (x, y) => { if (x >= 0 && x < S && y >= 0 && y < R) ctx.fillRect(M.left + x * cell, M.top + y * cell, cell, cell); };
      if (dragShape.kind === "line") bresenham(dragShape.x0, dragShape.y0, dragShape.x1, dragShape.y1, put);
      else {
        const x0 = Math.min(dragShape.x0, dragShape.x1), x1 = Math.max(dragShape.x0, dragShape.x1);
        const y0 = Math.min(dragShape.y0, dragShape.y1), y1 = Math.max(dragShape.y0, dragShape.y1);
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++)
          if (rectFilled || y === y0 || y === y1 || x === x0 || x === x1) put(x, y);
      }
      ctx.globalAlpha = 1;
    }
    /* grid lines (5目/5段ごとに太線、番号は下→上・右→左) */
    ctx.strokeStyle = "rgba(60,64,72,0.28)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let c = 0; c <= S; c++) { const x = M.left + c * cell + 0.5; ctx.moveTo(x, M.top); ctx.lineTo(x, M.top + R * cell); }
    for (let r = 0; r <= R; r++) { const y = M.top + r * cell + 0.5; ctx.moveTo(M.left, y); ctx.lineTo(M.left + S * cell, y); }
    ctx.stroke();
    ctx.strokeStyle = "rgba(45,48,55,0.6)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let c = 0; c <= S; c++) if (c % 5 === 0) { const x = M.left + c * cell + 0.5; ctx.moveTo(x, M.top); ctx.lineTo(x, M.top + R * cell); }
    for (let r = 0; r <= R; r++) if ((R - r) % 5 === 0) { const y = M.top + r * cell + 0.5; ctx.moveTo(M.left, y); ctx.lineTo(M.left + S * cell, y); }
    ctx.stroke();
    /* 編集モードでは各マスの右下に色番号(=そのマスを編むパス)を出す。
       パレットのスウォッチ右下と同じ見せ方にそろえる。地色(0)のマスにも 0 を入れる。
       マスが小さいと数字が潰れて格子が読めなくなるので、一定の大きさから上でだけ描く。 */
    if (editMode && cell >= 10) {
      const fs = Math.max(7, Math.min(11, Math.round(cell * 0.42)));
      ctx.save();
      ctx.font = `${fs}px sans-serif`;
      ctx.textAlign = "right"; ctx.textBaseline = "bottom";
      /* 地色は面積が広く数字が並ぶので、色付きのマスより薄く置いて図案の邪魔をしないようにする */
      const ink = pal.map((hex, i) => (luminance(hex) > 0.6
        ? (i ? "rgba(0,0,0,.55)" : "rgba(0,0,0,.3)")
        : (i ? "rgba(255,255,255,.72)" : "rgba(255,255,255,.4)")));
      for (let r = 0; r < R; r++) {
        const row = doc.grid[r];
        for (let c = 0; c < S; c++) {
          const v = row[c];
          ctx.fillStyle = ink[v] || "rgba(0,0,0,.55)";
          ctx.fillText(String(v), M.left + (c + 1) * cell - 1.5, M.top + (r + 1) * cell - 1);
        }
      }
      ctx.restore();
    }
    /* ミラー描画の対称軸ガイド */
    if (mirror) {
      ctx.save();
      ctx.strokeStyle = "rgba(56,189,248,0.85)";
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 4]);
      const mx = M.left + (S / 2) * cell + 0.5;
      ctx.beginPath(); ctx.moveTo(mx, M.top); ctx.lineTo(mx, M.top + R * cell); ctx.stroke();
      ctx.restore();
    }
    /* 番号 + 警告 */
    ctx.font = "9px sans-serif";
    ctx.textAlign = "right"; ctx.textBaseline = "middle";
    for (let r = 0; r < R; r++) {
      const num = R - r;                                  // 最下段=1段目
      const warn = warns.colorRows.has(r) || warns.floatRows.has(r);
      if (warn) {
        ctx.fillStyle = "rgba(225,72,72,0.85)";
        ctx.fillRect(0, M.top + r * cell, 4, cell);
      }
      if (num === 1 || num % 5 === 0 || warn) {
        ctx.fillStyle = warn ? "#c22" : "#555a63";
        ctx.fillText(String(num), IDXW - 5, M.top + r * cell + cell / 2);
      }
    }
    ctx.fillStyle = "#555a63";
    /* 上部の目数番号(下部と同じ番号)。ラベル帯に置き、パターンとの間に空け行(TOPGAP)をあける */
    ctx.textAlign = "center"; ctx.textBaseline = "bottom";
    for (let c = 0; c < S; c++) {
      const num = c + 1;                                  // 左端=1目
      if (num === 1 || num % 5 === 0) ctx.fillText(String(num), M.left + c * cell + cell / 2, TOPLBL - 4);
    }
    /* 下部の目数番号 */
    ctx.textBaseline = "top";
    for (let c = 0; c < S; c++) {
      const num = c + 1;                                  // 左端=1目
      if (num === 1 || num % 5 === 0) ctx.fillText(String(num), M.left + c * cell + cell / 2, M.top + R * cell + 5);
    }
    /* ===== 制御ビット(段ごと4bit)のマス目 + 凡例 =====
       左からブザー / 指示記号a / b / c の4マス。パターンとの間は空け列。 */
    {
      const CTRL = doc.control || [];
      const cx0 = IDXW; // 制御領域の左端
      /* 凡例(上部): 各制御マスの枠に合わせて2段で表示する。
           上段  :  <  　 >     (a単独=<, c単独=>)
           下段  : B { ＊ }     (Bはブザー列 / a+b={, b単独=＊, b+c=}) */
      ctx.save();
      const lf = Math.max(6, Math.min(9, Math.round(cell * 0.5))); // マス幅に合わせた凡例の文字サイズ
      ctx.font = `${lf}px sans-serif`;
      ctx.textBaseline = "bottom";
      ctx.fillStyle = "#6b7280";
      ctx.textAlign = "center";
      /* 指示記号の文字は CTRL_SYM と揃える(1=> / 2=＊ / 3=} / 4=< / 6={)。
         上段は単独ビット、下段は隣接ビットの組み合わせに対応する。 */
      const legTop = ["", CTRL_SYM[4], "", CTRL_SYM[1]];   // k=0:ブザー 1:a 2:b 3:c
      const legBot = ["B", CTRL_SYM[6], CTRL_SYM[2], CTRL_SYM[3]];
      for (let k = 0; k < CTRLN; k++) {
        const lx = cx0 + (k + 0.5) * cell;      // その制御マスの中央に揃える
        if (legTop[k]) ctx.fillText(legTop[k], lx, TOPLBL - 3 - (lf + 3));
        if (legBot[k]) ctx.fillText(legBot[k], lx, TOPLBL - 3);
      }
      ctx.restore();
      /* 各段のマス目。
         多色(Nパス)のときは1マスをパス数ぶんの横帯に割り、そのパスの色で塗る。上端の帯が第1パス。
         デザイン段の制御4bit(= 第1パスの制御)に加えて、第2パス以降に固有の制御があればそれも見える。
         ブザーだけは色ではなく機器の動作なので、どのパスでも琥珀で塗り、位置(帯)でどのパスかを示す。 */
      const PC = doc.passControl || [];
      const passN = ctrlPassN;
      /* マークの色はそのパスの色。淡すぎて地(#f4f2ea)に埋もれる色のときだけ暗色へ落とす。 */
      const markColor = (pno) => {
        const c = doc.palette[passColorNo(pno, passN)] || "#3a3f47";
        return luminance(c) > 0.88 ? "#3a3f47" : c;
      };
      const passCtrl = (r, pno) => passControlOf(CTRL, PC, r, pno, passN, true);   // 表示(a を外した印を反映)
      /* 表示する層。編集モードではドロップリストで選んだパス(2色は色1パス)だけを1マスいっぱいに描く。
         非編集モードは、マスをパス数ぶんの横帯に分割して全パスの制御ビットを並べる(上端の帯が第1パス)。 */
      const only = !editMode ? 0 : ctrlSel;
      for (let r = 0; r < R; r++) {
        for (let k = 0; k < CTRLN; k++) {
          const x = cx0 + k * cell, y = M.top + r * cell;
          ctx.fillStyle = "#f4f2ea";                    // マスの地
          ctx.fillRect(x, y, cell, cell);
          const bit = 8 >> k;                            // k=0:ブザー(bit3) 1:a 2:b 3:c
          if (only) {
            if (passCtrl(r, only) & bit) {
              ctx.fillStyle = k === 0 ? BUZZ_COLOR : markColor(only); // ブザーは機器動作なので常に橙
              ctx.fillRect(x + 1, y + 1, cell - 2, cell - 2);
            }
          } else {
            const bh = (cell - 2) / passN;
            for (let q = 1; q <= passN; q++) {
              if (!(passCtrl(r, q) & bit)) continue;
              ctx.fillStyle = k === 0 ? BUZZ_COLOR : markColor(q);
              ctx.fillRect(x + 1, y + 1 + (q - 1) * bh, cell - 2, bh);
              if (passN > 1) {                           // 帯の切れ目が分かるように縁取る
                ctx.strokeStyle = "rgba(60,64,72,0.45)"; ctx.lineWidth = 0.5;
                ctx.strokeRect(x + 1.25, y + 1.25 + (q - 1) * bh, cell - 2.5, bh - 0.5);
              }
            }
          }
          ctx.strokeStyle = "rgba(60,64,72,0.5)";
          ctx.lineWidth = 1;
          ctx.strokeRect(x + 0.5, y + 0.5, cell - 1, cell - 1);
        }
        /* 指示記号を「制御マスとパターンの間の空け列」に表示する。色を選んでいればその層の記号、
           表示モードでは記号を持つ最も小さいパス番号の制御ビットに従う。色は同じくそのパスの色。 */
        let symPass = only;
        if (!symPass) { for (let q = 1; q <= passN; q++) if (ctrlSymbol(passCtrl(r, q))) { symPass = q; break; } }
        const sym = symPass ? ctrlSymbol(passCtrl(r, symPass)) : "";
        if (sym) {
          ctx.save();
          ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.font = `${Math.max(10, Math.min(cell - 2, 18))}px sans-serif`;
          ctx.fillStyle = markColor(symPass);
          ctx.fillText(sym, M.left - cell / 2, M.top + r * cell + cell / 2); // 空け列の中央
          ctx.restore();
        }
      }
    }
    /* ===== 目数・段数インデックスのマス目(タップで選択 / 長押しで挿入・削除) ===== */
    {
      ctx.save();
      for (let r = 0; r < R; r++) {                       // 段インデックス(左ガター)
        const y = M.top + r * cell;
        const sel = selection && selection.x === 0 && selection.w === S && r >= selection.y && r < selection.y + selection.h;
        ctx.strokeStyle = sel ? "#f5a623" : "rgba(70,76,86,0.45)";
        ctx.lineWidth = sel ? 2 : 1;
        ctx.strokeRect(0.5, y + 0.5, IDXW - 1, cell - 1);
      }
      for (let c = 0; c < S; c++) {                       // 目インデックス(上・下)
        const x = M.left + c * cell;
        const sel = selection && selection.y === 0 && selection.h === R && c >= selection.x && c < selection.x + selection.w;
        ctx.strokeStyle = sel ? "#f5a623" : "rgba(70,76,86,0.45)";
        ctx.lineWidth = sel ? 2 : 1;
        ctx.strokeRect(x + 0.5, 0.5, cell - 1, M.top - 1);
        ctx.strokeRect(x + 0.5, M.top + R * cell + 0.5, cell - 1, M.bottom - 1);
      }
      ctx.restore();
    }
    /* selection */
    if (selection) {
      ctx.save();
      ctx.strokeStyle = "#f5a623";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.fillStyle = "rgba(245,166,35,0.12)";
      const sx = M.left + selection.x * cell, sy = M.top + selection.y * cell;
      ctx.fillRect(sx, sy, selection.w * cell, selection.h * cell);
      ctx.strokeRect(sx + 1, sy + 1, selection.w * cell - 2, selection.h * cell - 2);
      ctx.restore();
    }
    /* ghost */
    if (ghost) {
      ctx.save();
      ctx.globalAlpha = 0.68;
      /* 図案の外でも、配置余白(上・右)にかかる部分は描く。左端・最下段の外は貼らないので描かない */
      for (let r = 0; r < ghost.h; r++) for (let c = 0; c < ghost.w; c++) {
        const gx = ghost.x + c, gy = ghost.y + r;
        if (gx < 0 || gx >= S + ghostRes.right || gy < -ghostRes.top || gy >= R) continue;
        ctx.fillStyle = doc.palette[ghost.cells[r][c]] || "#f00";
        ctx.fillRect(M.left + gx * cell, M.top + gy * cell, cell, cell);
      }
      ctx.globalAlpha = 1;
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.strokeRect(M.left + ghost.x * cell + 1, M.top + ghost.y * cell + 1, ghost.w * cell - 2, ghost.h * cell - 2);
      ctx.restore();
    }
    /* パターン集からコピーした直後は、ゴーストが見える位置までスクロールする(はみ出して置いたときに画面外にならないように) */
    if (ghost && revealGhostRef.current && sc0) {
      revealGhostRef.current = false;
      const gTop = cv.offsetTop + ghostOY + M.top + ghost.y * cell, gBot = gTop + ghost.h * cell;
      const gLeft = cv.offsetLeft + M.left + ghost.x * cell, gRight = gLeft + ghost.w * cell;
      if (gTop < sc0.scrollTop || gBot > sc0.scrollTop + sc0.clientHeight) sc0.scrollTop = Math.max(0, gTop - M.top - 8);
      if (gLeft < sc0.scrollLeft + M.left || gRight > sc0.scrollLeft + sc0.clientWidth) sc0.scrollLeft = Math.max(0, gLeft - M.left - PAD - 8);
    }
  }, [doc, cell, selection, ghost, ghostRes.top, ghostRes.right, dragShape, warns, drawColor, rectFilled, S, R, mirror, isNarrow, mobileTab, editMode, ctrlSel, ctrlPassN]);

  /* ============================== 固定表示(左列・上端)============================== */
  /* スクロールしても
       ・左端 = 段数インデックス + 制御マス4列 + 制御記号の空け列 (幅 M.left)
       ・上端 = 目数インデックス + 制御ビット凡例                (高さ M.top)
     が常に見えるようにする。本体キャンバスの該当領域をそのまま転写しているので
     描画コードは二重化されず、見た目・配色・選択ハイライトも完全に一致する。
     ペインは pointer-events:none。当たり判定側(toLocal)で座標を読み替える。 */
  const paintFrozen = useCallback(() => {
    const cv = gridCanvasRef.current, sc = scrollRef.current;
    if (!cv || !sc || !cv.width) return;
    const dpr = dprRef.current;
    const sl = sc.scrollLeft, st = sc.scrollTop;
    const vw = sc.clientWidth, vh = sc.clientHeight;
    const cssW = cv.width / dpr, cssH = cv.height / dpr;   // 本体キャンバスのCSSサイズ
    const lw = PAD + M.left, th = PAD + M.top;             // 固定ペインの幅 / 高さ(内側余白を含む)
    const { ex, ey } = canvasShift(cv);
    const ox = PAD + ex, oy = PAD + ey;                    // スクロール内容の中でのキャンバス原点
    const prep = (el, w, h) => {
      const pw = Math.max(1, Math.round(w * dpr)), ph = Math.max(1, Math.round(h * dpr));
      if (el.width !== pw) el.width = pw;
      if (el.height !== ph) el.height = ph;
      el.style.width = w + "px"; el.style.height = h + "px";
      el.style.display = "block";
      const c = el.getContext("2d");
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.fillStyle = PANE_BG;                               // スクロールした図案が透けないよう下敷きを塗る
      c.fillRect(0, 0, w, h);
      return c;
    };
    /* 左の固定列: 縦スクロールだけ追従(段と行がずれないよう、キャンバスの実際の位置 oy-st に置く) */
    const lp = leftPaneRef.current;
    if (lp) {
      if (sl > ex) {
        const c = prep(lp, lw, vh);
        const above = Math.max(0, oy - st);                // キャンバス上端より上(ドロップリストの行)は透かす
        if (above > 0) c.clearRect(0, 0, lw, above);
        const y0 = clamp(st - oy, 0, cssH), y1 = clamp(st - oy + vh, 0, cssH);
        if (y1 > y0) c.drawImage(cv, 0, y0 * dpr, M.left * dpr, (y1 - y0) * dpr, PAD, oy - st + y0, M.left, y1 - y0);
      } else lp.style.display = "none";
    }
    /* 上の固定行: 横スクロールだけ追従。キャンバスのラベル帯が PAD より上へ隠れてから出す */
    /* ゴーストの配置余白があるときは、ラベル帯がキャンバスの ghostOY から始まる */
    const tp = topPaneRef.current;
    if (tp) {
      if (st > ey + ghostOY) {
        const c = prep(tp, vw, th);
        const x0 = clamp(sl - ox, 0, cssW), x1 = clamp(sl - ox + vw, 0, cssW);
        if (x1 > x0) c.drawImage(cv, x0 * dpr, ghostOY * dpr, (x1 - x0) * dpr, M.top * dpr, ox - sl + x0, PAD, x1 - x0, M.top);
      } else tp.style.display = "none";
    }
    /* 左上の角(凡例部分): 縦横とも動いているときだけ必要 */
    const cp = cornerPaneRef.current;
    if (cp) {
      if (sl > ex && st > ey + ghostOY) {
        const c = prep(cp, lw, th);
        c.drawImage(cv, 0, ghostOY * dpr, M.left * dpr, M.top * dpr, PAD, PAD, M.left, M.top);
      } else cp.style.display = "none";
    }
  }, [M.left, M.top, ghostOY]);

  /* 本体キャンバスを描き直した直後(=毎レンダー後)に固定ペインも追従させる */
  useEffect(() => { paintFrozenRef.current = paintFrozen; paintFrozen(); });

  /* スクロール / 表示領域のリサイズに追従(rAFで間引き) */
  useEffect(() => {
    const sc = scrollRef.current;
    if (!sc) return;
    const req = () => {
      if (frozenRafRef.current) return;
      frozenRafRef.current = requestAnimationFrame(() => {
        frozenRafRef.current = 0;
        paintFrozenRef.current();
      });
    };
    sc.addEventListener("scroll", req, { passive: true });
    const ro = new ResizeObserver(req);
    ro.observe(sc);
    req();
    return () => {
      sc.removeEventListener("scroll", req);
      ro.disconnect();
      if (frozenRafRef.current) cancelAnimationFrame(frozenRafRef.current);
      frozenRafRef.current = 0;
    };
  }, [isNarrow, mobileTab]);

  /* ============================== プレビュー描画 ============================== */
  const [pvSize, setPvSize] = useState({ w: 300, h: 300 });
  useEffect(() => {
    const el = previewWrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver((es) => {
      const b = es[0].contentRect;
      setPvSize({ w: Math.max(50, b.width - 16), h: Math.max(50, b.height - 16) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [isNarrow, mobileTab, pvOpen, pvMin]);

  useEffect(() => {
    const cv = previewCanvasRef.current;
    if (!cv) return;
    const tiles = previewRepeat ? 3 : 1;
    const ratio = previewKnit ? doc.gaugeRatio : 1;
    let cw = Math.min(pvSize.w / (S * tiles), pvSize.h / (R * tiles * ratio));
    cw = Math.max(0.4, cw);
    const ch = cw * ratio;
    const cssW = S * tiles * cw, cssH = R * tiles * ch;
    const dpr = Math.min(window.devicePixelRatio || 1, 4096 / Math.max(cssW, cssH), 2);
    cv.width = Math.max(1, Math.round(cssW * dpr));
    cv.height = Math.max(1, Math.round(cssH * dpr));
    cv.style.width = cssW + "px"; cv.style.height = cssH + "px";
    const ctx = cv.getContext("2d");
    /* パターンを1枚オフスクリーンに描いてからタイル */
    const pcw = Math.max(1, cw * dpr), pch = Math.max(1, ch * dpr);
    const off = document.createElement("canvas");
    off.width = Math.max(1, Math.round(S * pcw));
    off.height = Math.max(1, Math.round(R * pch));
    const octx = off.getContext("2d");
    const knit = previewKnit && pcw >= 3.2;
    for (let r = 0; r < R; r++) {
      const row = doc.grid[r];
      for (let c = 0; c < S; c++) {
        const hex = doc.palette[row[c]] || "#f00";
        if (knit) drawKnitCell(octx, c * pcw, r * pch, pcw, pch, hex);
        else { octx.fillStyle = hex; octx.fillRect(c * pcw, r * pch, pcw + 0.6, pch + 0.6); }
      }
    }
    ctx.imageSmoothingEnabled = pcw < 2;
    for (let ty = 0; ty < tiles; ty++)
      for (let tx = 0; tx < tiles; tx++)
        ctx.drawImage(off, (tx * cv.width) / tiles, (ty * cv.height) / tiles, cv.width / tiles, cv.height / tiles);
  }, [doc, previewKnit, previewRepeat, pvSize, S, R, isNarrow, mobileTab, pvOpen, pvMin]);

  /* ============================== ポインタ操作 ============================== */
  const pointersRef = useRef(new Map());
  const gestureRef = useRef(null); // {mode, ...}
  const strokeGridRef = useRef(null);
  const lastCellRef = useRef(null);

  /* クライアント座標 → 本体キャンバス内の座標。
     固定ペインの上を指しているときは、ペインが実際に描いている
     (そのぶんスクロールしていない)座標に読み替える。 */
  /* raw=true は固定ペインの読み替えをしない(ゴーストのドラッグ用。ペインの境目でゴーストが跳ばないように)。
     y はゴーストの配置余白(ghostOY)を差し引いた図案の座標で返す。 */
  const toLocal = useCallback((e, raw) => {
    const cv = gridCanvasRef.current, sc = scrollRef.current;
    const rect = cv.getBoundingClientRect();
    const yc = e.clientY - rect.top;                       // キャンバス上の座標(配置余白を含む)
    let x = e.clientX - rect.left, y = yc - ghostOY;
    if (sc && !raw) {
      /* 固定ペインは PAD の位置に貼り付いている。キャンバスが PAD からずれている量(ex, ey)を足してペイン内の座標にする */
      const { ex, ey } = canvasShift(cv);
      const sl = sc.scrollLeft, st = sc.scrollTop;
      const vx = x + ex - sl, vy = yc + ey - st;           // 固定ペイン内での座標
      if (sl > ex && vx < M.left) x = vx < 0 ? -1e6 : vx;  // 余白部分(vx<0)は当たり判定なし
      if (st > ey + ghostOY && vy < M.top) y = vy < 0 ? -1e6 : vy;
    }
    return { x, y };
  }, [M.left, M.top, ghostOY]);

  const toCell = useCallback((e, raw) => {
    const p = toLocal(e, raw);
    const x = Math.floor((p.x - M.left) / cell);
    const y = Math.floor((p.y - M.top) / cell);
    return { x, y, inX: x >= 0 && x < S, inY: y >= 0 && y < R };
  }, [toLocal, cell, S, R, M.left, M.top]);

  /* 制御ビットのマス目クリック判定(左の4列)。col:0=ブザー,1..3=指示ビット */
  const toControlCell = useCallback((e) => {
    const p = toLocal(e);
    const col = Math.floor((p.x - IDXW) / cell);
    const row = Math.floor((p.y - M.top) / cell);
    return { col, row, hit: col >= 0 && col < CTRLN && row >= 0 && row < R };
  }, [toLocal, cell, R, M.top]);
  /* 段rowの制御ビット(col列)をトグル。col0=nibble bit3(ブザー)…col3=bit0。
     ドロップリストで選んだ層(地色 or 各パス)のビットだけを操作する。 */
  const toggleControlBit = useCallback((row, col, target, passN) => {
    if (target < 0) return;                       // 表示モードでは編集しない
    const bit = 3 - col;
    commit((d) => {
      if (target === 1) {                          // 色1 = デザイン段の制御(=第1パスの制御)
        const c = (d.control || []).slice();
        while (c.length < d.rows) c.push(0);
        const v = c[row] || 0;
        if (passN >= 2 && (1 << bit) === passMark(1)) {
          /* 多色の色1パスの aビット(<)は既定で出している。外すときは CTRL_A_OFF の印を立てて bit2 を下ろし、
             付け直すときは印を消して bit2 を上げる(下位4bitは常に実際に出す値と同じにする) */
          c[row] = (v & CTRL_A_OFF) ? ((v & ~CTRL_A_OFF) | passMark(1)) : ((v | CTRL_A_OFF) & ~passMark(1));
        } else c[row] = v ^ (1 << bit);
        return { ...d, control: c };
      }
      const pc = (d.passControl || []).map((a) => (a ? a.slice() : a));
      while (pc.length < d.rows) pc.push(null);
      /* 未設定のパスは、いま出している値(指示記号)から始めて差分を取る */
      if (!pc[row]) pc[row] = Array.from({ length: passN }, (_, i) => (passN < 2 ? 0 : (i === 0 ? 0 : passMark(i + 1))));
      while (pc[row].length < passN) pc[row].push(passN < 2 ? 0 : passMark(pc[row].length + 1));
      pc[row][target - 1] = (pc[row][target - 1] || 0) ^ (1 << bit);
      return { ...d, passControl: pc };
    });
  }, [commit, say]);

  /* インデックスのマス目(段=左ガター / 目=上下の枠)の判定 */
  const toIndexHeader = useCallback((e) => {
    const p = toLocal(e);
    const px = p.x, py = p.y;
    const row = Math.floor((py - M.top) / cell);
    const col = Math.floor((px - M.left) / cell);
    if (px >= 0 && px < IDXW && row >= 0 && row < R) return { kind: "row", row };
    if (col >= 0 && col < S && (py < M.top || py >= M.top + R * cell)) return { kind: "col", col };
    return null;
  }, [toLocal, cell, S, R, M.left, M.top]);
  const selectHeader = useCallback((hh) => {
    if (hh.kind === "row") setSelection({ x: 0, y: hh.row, w: S, h: 1 });
    else setSelection({ x: hh.col, y: 0, w: 1, h: R });
  }, [S, R]);
  /* 長押し → 挿入/削除メニュー(gridMenuを流用。kindで行/列の項目を絞る) */
  const openHeaderMenu = useCallback((hh, x, y) => {
    setGridMenu(hh.kind === "row" ? { row: hh.row, col: 0, x, y, kind: "row" } : { row: 0, col: hh.col, x, y, kind: "col" });
  }, []);

  const paintAt = useCallback((g, x, y, col) => {
    if (x < 0 || x >= S || y < 0 || y >= R) return;
    g[y][x] = col;
    if (mirror) {
      const mx = S - 1 - x;
      if (mx !== x) g[y][mx] = col;
    }
  }, [S, R, mirror]);

  /* 長押しで呼ぶ「このマスを地色(色0)に戻す」。色番号もパレットも動かさず、そのマスだけを 0 にする
     (色を減らす操作は必ず「地色に戻す」に統一する。2.2 / 3.6)。ミラー中は対称のマスも戻す。 */
  const clearCellToGround = useCallback((x, y) => {
    if (x < 0 || x >= S || y < 0 || y >= R) return;
    const cur = docRef.current.grid;
    const mx = mirror ? S - 1 - x : x;
    if (cur[y][x] === 0 && cur[y][mx] === 0) { say(tr("say.alreadyBg")); return; }
    commit((d) => { paintAt(d.grid, x, y, 0); return d; });
    say(tr("say.lpCleared"));
  }, [S, R, mirror, commit, paintAt, say]);

  /* 指で描くときの直前のタップ(1タップ目)。{x,y}=マス / t=時刻 / cx,cy=画面座標。
     ダブルタップが成立したら null に戻す(3回目のタップで続けて描かないようにするため)。 */
  const penTapRef = useRef(null);
  useEffect(() => { penTapRef.current = null; }, [tool, editMode]);
  /* この入力の種類はダブルタップでマークするか(DBLTAP_TYPES)。 */
  const needDblTap = (e) => DBLTAP_TYPES.includes(e.pointerType);
  /* ペンツールで、このタップが指のダブルタップの2タップ目になるか。成立すれば1タップ目のマス{x,y}を返す。
     同じマスか、1タップ目の押下位置から DBLTAP_SLOP 以内なら成立。2タップ目が制御マス・番号の帯・
     図案の外へわずかにはみ出しても、そちらの操作にはせずダブルタップとして扱う。 */
  const penDblTapCell = (e) => {
    const t = penTapRef.current;
    if (!t || tool !== "pen" || ghost || !needDblTap(e) || Date.now() - t.t > DBLTAP_MS) return null;
    const p = toCell(e);
    const same = p.inX && p.inY && p.x === t.x && p.y === t.y;
    if (!same && Math.hypot(e.clientX - t.cx, e.clientY - t.cy) > DBLTAP_SLOP) return null;
    return { x: t.x, y: t.y };
  };

  const onPointerDown = (e) => {
    const cv = gridCanvasRef.current;
    cv.setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointersRef.current.size === 2) {
      /* 2本指: パン&ピンチへ移行(描きかけのストロークは取り消す) */
      if (gestureRef.current?.mode === "stroke") {
        strokeGridRef.current = null;
        const pd = undoRef.current.pop();
        if (pd) { docRef.current = pd; setDoc(pd); setHistVer((v) => v + 1); }
      }
      const pts = [...pointersRef.current.values()];
      const sc = scrollRef.current;
      gestureRef.current = {
        mode: "pan",
        cx: (pts[0].x + pts[1].x) / 2, cy: (pts[0].y + pts[1].y) / 2,
        dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y),
        sl: sc.scrollLeft, st: sc.scrollTop, cell0: cell,
      };
      setDragShape(null);
      return;
    }
    /* 表示モード: 単一ポインタでの編集操作(描画・選択・ゴースト移動)は行わない。
       1本指スクロールは下層のスクロール領域が担い、2本指ズーム/パンは上で処理済み。 */
    if (!editMode) { gestureRef.current = null; return; }
    /* 配置中(ゴーストあり)は、キャンバスのどこを押してもゴーストの移動にする。図案の外(配置余白・番号の帯)に
       はみ出したゴーストもつかめるよう、制御マスや番号の帯の操作より先に判定する。 */
    if (ghost) {
      const gp = toCell(e, true);
      gestureRef.current = { mode: "ghost", ox: gp.x - ghost.x, oy: gp.y - ghost.y };
      ghostDragRef.current = true;
      return;
    }
    /* 指のダブルタップの2タップ目なら、はみ出していても制御マスや番号の帯の操作より先にこちらを採る */
    const dblCell = penDblTapCell(e);
    /* 制御ビットのマス目クリック(左の4列)。どのツールでも、ドロップリストで選んだパス(2色は色1パス)の
       ブザー・指示ビットを切り替える。以前はセル選択ツール(編集モードの初期ツール)では無効にしていたため、
       編集モードに入ってすぐ制御マスを押してもマークできなかった。 */
    const cc = toControlCell(e);
    if (!dblCell && cc.hit) { toggleControlBit(cc.row, cc.col, ctrlSel, ctrlPassN); gestureRef.current = null; return; }
    /* インデックスのマス目: 短タップ=行/列選択 / 長押し=挿入・削除メニュー */
    const hh = dblCell ? null : toIndexHeader(e);
    if (hh) {
      const sx = e.clientX, sy = e.clientY;
      const g = { mode: "header", hh, sx, sy, moved: false, fired: false, timer: null };
      g.timer = setTimeout(() => { if (gestureRef.current !== g) return; g.fired = true; openHeaderMenu(hh, sx, sy); }, LONGPRESS_MS);
      gestureRef.current = g;
      return;
    }
    const p = toCell(e);
    if (!dblCell && (!p.inX || !p.inY)) { gestureRef.current = null; return; }
    if (tool === "select") {
      if (selection && p.x >= selection.x && p.x < selection.x + selection.w && p.y >= selection.y && p.y < selection.y + selection.h) {
        /* 選択内ドラッグ = 移動(カット+ゴースト) */
        const cells = extractCells(doc.grid, selection);
        ghostDragRef.current = true;             // つかんだまま動かすので、余白は指を離してから広げる
        setGhost({ x: selection.x, y: selection.y, w: selection.w, h: selection.h, cells, src: { ...selection } });
        setSelection(null);
        gestureRef.current = { mode: "ghost", ox: p.x - selection.x, oy: p.y - selection.y };
        return;
      }
      /* 編集モードの初期ツールはセル選択なので、この状態でも長押しで地色に戻せるようにする。
         指が動けば範囲選択の操作とみなして長押しは取り消す。 */
      const gs = { mode: "select", x0: p.x, y0: p.y, sx: e.clientX, sy: e.clientY, timer: null, longFired: false };
      gs.timer = setTimeout(() => {
        if (gestureRef.current !== gs) return;
        gs.longFired = true; gs.timer = null;
        setSelection(null);
        clearCellToGround(p.x, p.y);
      }, LONGPRESS_MS);
      gestureRef.current = gs;
      setSelection({ x: p.x, y: p.y, w: 1, h: 1 });
      return;
    }
    if (tool === "fill") {
      commit((d) => { floodFill(d.grid, p.x, p.y, drawColor); return d; });
      gestureRef.current = null;
      return;
    }
    if (tool === "line" || tool === "rect") {
      /* 長押しはそのマスを地色へ。直線・矩形の待機中でも同じ操作ができるようにする */
      const gs = { mode: "shape", x0: p.x, y0: p.y, sx: e.clientX, sy: e.clientY, timer: null, longFired: false };
      gs.timer = setTimeout(() => {
        if (gestureRef.current !== gs) return;
        gs.longFired = true; gs.timer = null;
        setDragShape(null);
        clearCellToGround(p.x, p.y);
      }, LONGPRESS_MS);
      gestureRef.current = gs;
      setDragShape({ kind: tool, x0: p.x, y0: p.y, x1: p.x, y1: p.y });
      return;
    }
    /* pen: ストロークは commit を通さない(開始時に1回だけ履歴を積み、ドラッグ中は doc を直接差し替える)。
       転送中ロックの判定だけはここで行う。 */
    if (busyBlocked()) { gestureRef.current = null; return; }
    /* 指のマークはダブルタップで行う(タッチペン・マウスは1タップで描く。DBLTAP_TYPES)。
       指の1タップ目では描かず、DBLTAP_MS 以内に同じ場所をもう一度タップしたときだけ、1タップ目のマスから
       描き始める(2タップ目からそのまま指を動かせば続けて描ける)。
       タブレット使用時に手やそでが触れてマークされてしまうのを防ぐため。
       長押しで地色(色0)に戻す操作は1タップ目からできる(消す操作なので誤って増えることがない)。 */
    if (needDblTap(e) && !dblCell) {
      const tap = { x: p.x, y: p.y, t: Date.now(), cx: e.clientX, cy: e.clientY };
      penTapRef.current = tap;
      const gw = { mode: "pentap", tap, sx: e.clientX, sy: e.clientY, timer: null, longFired: false };
      gw.timer = setTimeout(() => {
        if (gestureRef.current !== gw) return;
        gw.longFired = true; gw.timer = null;
        penTapRef.current = null;                // 長押しで消したので、続く2タップ目扱いにしない
        clearCellToGround(p.x, p.y);
      }, LONGPRESS_MS);
      gestureRef.current = gw;
      return;
    }
    penTapRef.current = null;
    /* 描き始めのマス。ダブルタップなら1タップ目のマス(2タップ目が隣のマスへずれても、狙ったマスに付ける) */
    const c0 = dblCell ? { ...p, x: dblCell.x, y: dblCell.y, inX: true, inY: true } : p;
    pushUndo(docRef.current);
    const g = cloneGrid(docRef.current.grid);
    paintAt(g, c0.x, c0.y, drawColor);
    strokeGridRef.current = g;
    lastCellRef.current = c0;
    /* 長押し(500ms)でそのマスを地色(色0)へ戻す。押した時点の描画と同じストローク＝同じ履歴1件に
       上書きするので、「元に戻す」1回で長押し前の状態へ戻る。指が動いたら長押しは取り消す。 */
    const gs = { mode: "stroke", sx: e.clientX, sy: e.clientY, timer: null, longFired: false };
    gs.timer = setTimeout(() => {
      if (gestureRef.current !== gs || !strokeGridRef.current) return;
      gs.longFired = true; gs.timer = null;
      paintAt(strokeGridRef.current, c0.x, c0.y, 0);
      setDoc((prev) => ({ ...prev, grid: strokeGridRef.current }));
      say(tr("say.lpCleared"));
    }, LONGPRESS_MS);
    gestureRef.current = gs;
    setDoc((prev) => ({ ...prev, grid: g }));
  };

  const onPointerMove = (e) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const ges = gestureRef.current;
    if (!ges) return;
    if (ges.mode === "header") {
      if (Math.abs(e.clientX - ges.sx) > 10 || Math.abs(e.clientY - ges.sy) > 10) { ges.moved = true; clearTimeout(ges.timer); }
      return;
    }
    if (ges.mode === "pan" && pointersRef.current.size >= 2) {
      const pts = [...pointersRef.current.values()];
      const cx = (pts[0].x + pts[1].x) / 2, cy = (pts[0].y + pts[1].y) / 2;
      const sc = scrollRef.current;
      sc.scrollLeft = ges.sl - (cx - ges.cx);
      sc.scrollTop = ges.st - (cy - ges.cy);
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const nz = clamp(Math.round(ges.cell0 * (dist / ges.dist)), 6, maxCell);
      if (nz !== cellSize) setCellSize(nz);
      return;
    }
    if (ges.mode === "ghost" && ghost) {
      /* 置ける範囲(fitGhost)に収める。画面の端近くまで引いたら、その方向へスクロールする */
      const sc = scrollRef.current;
      if (sc) {
        const r = sc.getBoundingClientRect(), E = 28, V = Math.max(8, cell);
        if (e.clientY < r.top + E) sc.scrollTop -= V; else if (e.clientY > r.bottom - E) sc.scrollTop += V;
        if (e.clientX < r.left + E) sc.scrollLeft -= V; else if (e.clientX > r.right - E) sc.scrollLeft += V;
      }
      const gp = toCell(e, true);
      setGhost((g) => g && fitGhost({ ...g, x: gp.x - ges.ox, y: gp.y - ges.oy }));
      return;
    }
    const p = toCell(e);
    if (ges.mode === "select") {
      if (ges.timer && (Math.abs(e.clientX - ges.sx) > 10 || Math.abs(e.clientY - ges.sy) > 10)) { clearTimeout(ges.timer); ges.timer = null; }
      if (ges.longFired) return;                 // 長押しで地色に戻したあとは選択し直さない
      const x0 = clamp(Math.min(ges.x0, p.x), 0, S - 1), x1 = clamp(Math.max(ges.x0, p.x), 0, S - 1);
      const y0 = clamp(Math.min(ges.y0, p.y), 0, R - 1), y1 = clamp(Math.max(ges.y0, p.y), 0, R - 1);
      setSelection({ x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 });
      return;
    }
    if (ges.mode === "shape") {
      /* 指が動いたら長押し待ちは取り消す(図形を引く操作とみなす) */
      if (ges.timer && (Math.abs(e.clientX - ges.sx) > 10 || Math.abs(e.clientY - ges.sy) > 10)) { clearTimeout(ges.timer); ges.timer = null; }
      if (ges.longFired) return;
      setDragShape((s) => s && { ...s, x1: clamp(p.x, 0, S - 1), y1: clamp(p.y, 0, R - 1) });
      return;
    }
    if (ges.mode === "pentap") {
      /* 指が動いたら長押し待ちを取り消す。DBLTAP_SLOP を超えて動いたら(なぞった)ダブルタップ待ちも取り消す
         (なぞっただけでは何も起きない)。タップ中の小さな指のぶれではダブルタップ待ちを消さない。 */
      const dx = e.clientX - ges.sx, dy = e.clientY - ges.sy;
      if (ges.timer && (Math.abs(dx) > 10 || Math.abs(dy) > 10)) { clearTimeout(ges.timer); ges.timer = null; }
      if (!ges.moved && Math.hypot(dx, dy) > DBLTAP_SLOP) {
        ges.moved = true;
        if (penTapRef.current === ges.tap) penTapRef.current = null;
      }
      return;
    }
    if (ges.mode === "stroke" && strokeGridRef.current) {
      if (ges.timer && (Math.abs(e.clientX - ges.sx) > 10 || Math.abs(e.clientY - ges.sy) > 10)) { clearTimeout(ges.timer); ges.timer = null; }
      if (ges.longFired) return;                 // 長押しで地色に戻したあとは描かない
      const last = lastCellRef.current;
      const g = strokeGridRef.current;
      bresenham(last.x, last.y, p.x, p.y, (x, y) => paintAt(g, x, y, drawColor));
      lastCellRef.current = p;
      setDoc((prev) => ({ ...prev, grid: g }));
    }
  };

  const onPointerUp = (e) => {
    pointersRef.current.delete(e.pointerId);
    const ges = gestureRef.current;
    /* ゴーストのドラッグを終えたら、止めていた配置余白を広げるために描き直す */
    if (ghostDragRef.current && pointersRef.current.size === 0) {
      ghostDragRef.current = false;
      setGhost((g) => g && { ...g });
    }
    /* インデックスのマス目: 短タップ(未発火・未移動)=選択 / 長押しは発火済み */
    if (ges?.mode === "header") {
      clearTimeout(ges.timer);
      if (!ges.fired && !ges.moved) selectHeader(ges.hh);
      gestureRef.current = null;
      return;
    }
    if (ges && ges.timer) { clearTimeout(ges.timer); ges.timer = null; }   // 長押し待ちの解除
    if (pointersRef.current.size > 0) return;
    /* 指の1タップ目。DBLTAP_MS 待って2タップ目が来なければ、マークしていないことを知らせる
       (ダブルタップが続けば penTapRef が入れ替わる/消えるので、この案内は出ない)。 */
    if (ges?.mode === "pentap") {
      const tap = ges.tap;
      if (!ges.longFired && !ges.moved && penTapRef.current === tap) {
        setTimeout(() => { if (penTapRef.current === tap) say(tr("say.fingerDbl")); }, DBLTAP_MS);
      }
      gestureRef.current = null;
      return;
    }
    if (ges?.mode === "shape" && ges.longFired) { setDragShape(null); strokeGridRef.current = null; gestureRef.current = null; return; }
    if (ges?.mode === "shape" && dragShape) {
      const sh = dragShape;
      commit((d) => {
        const put = (x, y) => { if (x >= 0 && x < S && y >= 0 && y < R) { d.grid[y][x] = drawColor; if (mirror) { const mx = S - 1 - x; d.grid[y][mx] = drawColor; } } };
        if (sh.kind === "line") bresenham(sh.x0, sh.y0, sh.x1, sh.y1, put);
        else {
          const x0 = Math.min(sh.x0, sh.x1), x1 = Math.max(sh.x0, sh.x1);
          const y0 = Math.min(sh.y0, sh.y1), y1 = Math.max(sh.y0, sh.y1);
          for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++)
            if (rectFilled || y === y0 || y === y1 || x === x0 || x === x1) put(x, y);
        }
        return d;
      });
      setDragShape(null);
    }
    strokeGridRef.current = null;
    gestureRef.current = null;
  };

  /* ============================== 選択・クリップボード操作 ============================== */
  const doCopy = useCallback(() => {
    if (!selection) return;
    setClipboard({ w: selection.w, h: selection.h, cells: extractCells(docRef.current.grid, selection) });
    say(tr("say.copied"));
  }, [selection, say]);
  const doCut = useCallback(() => {
    if (!selection) return;
    setClipboard({ w: selection.w, h: selection.h, cells: extractCells(docRef.current.grid, selection) });
    commit((d) => { fillRegion(d.grid, selection, 0); return d; });
    say(tr("say.cut"));
  }, [selection, commit, say]);
  const doDelete = useCallback(() => {
    if (!selection) return;
    commit((d) => { fillRegion(d.grid, selection, 0); return d; });
  }, [selection, commit]);
  const doFillSel = useCallback(() => {
    if (!selection) return;
    commit((d) => { fillRegion(d.grid, selection, drawColor); return d; });
  }, [selection, commit, drawColor]);
  const doFlipSel = useCallback((dir) => {
    if (!selection) return;
    commit((d) => {
      let cells = extractCells(d.grid, selection);
      cells = dir === "h" ? flipCellsH(cells) : flipCellsV(cells);
      stampCells(d.grid, cells, selection.x, selection.y);
      return d;
    });
  }, [selection, commit]);
  const doRotSel = useCallback(() => {
    if (!selection) return;
    let clipped = false;
    let ns = selection;
    commit((d) => {
      const cells = rotCellsCW(extractCells(d.grid, selection));
      fillRegion(d.grid, selection, 0);
      clipped = stampCells(d.grid, cells, selection.x, selection.y);
      ns = {
        x: selection.x, y: selection.y,
        w: Math.min(cells[0].length, S - selection.x),
        h: Math.min(cells.length, R - selection.y),
      };
      return d;
    });
    setSelection(ns);
    if (clipped) say(tr("say.clipped"));
  }, [selection, commit, S, R, say]);
  const doTile = useCallback(() => {
    if (!selection) return;
    const sel = selection;
    ask(tr("ask.tile"), () => {
      commit((d) => {
        const cells = extractCells(d.grid, sel);
        const w = sel.w, h = sel.h;
        for (let r = 0; r < R; r++) for (let c = 0; c < S; c++) {
          const rr = ((r - sel.y) % h + h) % h;
          const cc = ((c - sel.x) % w + w) % w;
          d.grid[r][c] = cells[rr][cc];
        }
        return d;
      });
      say(tr("say.tiled"));
    });
  }, [selection, commit, S, R, say]);
  const doPaste = useCallback(() => {
    if (!clipboard) return;
    /* パターン集からコピーしたもの(colors を持つ)は、貼り先の色数と一致しなければ置かずに警告する */
    const dc = clamp(doc.colors || 1, 1, MAX_COLOR_NO);
    if (clipboard.colors && clipboard.colors !== dc) { warn(colorMismatchMsg(clipboard.label || tr("lbl.copiedPattern"), clipboard.colors, dc, "paste")); return; }
    const sc = scrollRef.current;
    let x = 0, y = 0;
    if (selection) { x = selection.x; y = selection.y; }
    else if (sc) {
      x = Math.round((sc.scrollLeft + sc.clientWidth / 2 - M.left) / cell - clipboard.w / 2);
      y = Math.round((sc.scrollTop + sc.clientHeight / 2 - ghostOY - M.top) / cell - clipboard.h / 2);
    }
    x = clamp(x, -clipboard.w + 1, S - 1); y = clamp(y, -clipboard.h + 1, R - 1);
    setSelection(null);
    setGhost(fitGhost({ x, y, w: clipboard.w, h: clipboard.h, cells: cloneGrid(clipboard.cells), colors: clipboard.colors, label: clipboard.label }));
  }, [clipboard, selection, cell, S, R, ghostOY, doc.colors]);
  const ghostTransform = useCallback((fn) => {
    setGhost((g) => {
      if (!g) return g;
      const cells = fn(g.cells);
      return fitGhost({ ...g, cells, w: cells[0].length, h: cells.length });
    });
  }, [S, R]);
  /* ゴーストを図案へ貼る。expand のときは、はみ出した上と右のぶんだけ段・目を増やしてから貼る。
     増やすのは最上段の上と右端の右だけなので、既存の段番号(段1=最下段)と目番号(目1=左端)は変わらない。
     増やした段の制御4bitは0(passControl は null)。左端・最下段より外の部分は切り捨てる。
     段・目の追加と貼り付けは1回の commit で行うので、「元に戻す」1回で貼る前の寸法と図案に戻る。
     図案に色数の外の色番号が入ったときの色数の引き上げは commit が行う。 */
  const pasteGhost = useCallback((g, expand) => {
    const addTop = expand ? Math.max(0, -g.y) : 0;
    const addRight = expand ? Math.max(0, g.x + g.w - S) : 0;
    const ns = S + addRight, nr = R + addTop;
    const raise = maxColorNo(g.cells) > clamp(docRef.current.colors || 1, 1, MAX_COLOR_NO);
    let clipped = false, done = false;
    commit((d) => {
      let grid = d.grid, control = d.control, passControl = d.passControl;
      if (addTop || addRight) {
        grid = [
          ...Array.from({ length: addTop }, () => new Uint8Array(ns)),
          ...d.grid.map((row) => { const w = new Uint8Array(ns); w.set(row, 0); return w; }),
        ];
        const oc = d.control || [], opc = d.passControl || [];
        control = Array.from({ length: nr }, (_, r) => (r < addTop ? 0 : (oc[r - addTop] || 0)));
        passControl = Array.from({ length: nr }, (_, r) => { const a = r < addTop ? null : opc[r - addTop]; return a ? a.slice() : null; });
      }
      if (g.src) fillRegion(grid, { ...g.src, y: g.src.y + addTop }, 0);
      clipped = stampCells(grid, g.cells, g.x, g.y + addTop);
      done = true;
      return { ...d, stitches: ns, rows: nr, grid, control, passControl };
    });
    if (!done) return;                                // 転送中などで貼れなかったときはゴーストを残す
    if (addTop || addRight) { setSInput(String(ns)); setRInput(String(nr)); }
    setGhost(null);
    const size = [addRight && tr("paste.sts", { a: S, b: ns }), addTop && tr("paste.rows", { a: R, b: nr })].filter(Boolean).join(tr("sep.list"));
    const msg = size ? tr("paste.expanded", { size, cut: clipped ? tr("paste.cutNote") : "" })
      : (clipped ? tr("say.clipped") : "");
    if (msg) { if (raise) setTimeout(() => say(msg), 2200); else say(msg); }
  }, [S, R, commit, say]);
  /* 確定。ゴーストが目数・段数の外(右端の右・最上段の上)へはみ出していれば、警告して広げるかを尋ねる。
     キャンセルならゴーストを残し、位置を直せるようにする。 */
  const confirmGhost = useCallback(() => {
    if (!ghost) return;
    const g = ghost;
    /* 置いたあとに色数を変えた場合も、確定の時点で一致を確かめる。一致しなければ貼らずに配置を残す */
    const dc = clamp(doc.colors || 1, 1, MAX_COLOR_NO);
    if (g.colors && g.colors !== dc) { warn(colorMismatchMsg(g.label || tr("lbl.copiedPattern"), g.colors, dc, "confirm")); return; }
    const addTop = Math.max(0, -g.y), addRight = Math.max(0, g.x + g.w - S);
    if (!addTop && !addRight) { pasteGhost(g, false); return; }
    const cut = [g.x < 0 && tr("w.leftEnd"), g.y + g.h > R && tr("w.bottomRow")].filter(Boolean);
    const over = [addRight && tr("w.sts"), addTop && tr("w.rows")].filter(Boolean).join(tr("sep.and"));
    setConfirmBox({
      msg: tr("ghost.over", { over })
        + (addRight ? tr("ghost.addSts", { a: S, b: S + addRight, n: addRight }) : "")
        + (addTop ? tr("ghost.addRows", { a: R, b: R + addTop, n: addTop }) : "")
        + tr("ghost.keepNo")
        + (cut.length ? tr("ghost.cut", { parts: cut.join(tr("sep.list")) }) : "")
        + tr("ghost.undo1"),
      okLabel: tr("ghost.expand"), onOk: () => pasteGhost(g, true),
      altLabel: tr("ghost.noExpand"), onAlt: () => pasteGhost(g, false),
    });
  }, [ghost, S, R, pasteGhost, doc.colors]);
  const cancelGhost = useCallback(() => setGhost(null), []);
  const selectAll = useCallback(() => { setTool("select"); setSelection({ x: 0, y: 0, w: S, h: R }); }, [S, R]);

  /* ============================== 全体操作・パレット・入出力 ============================== */
  const performResize = (ns, nr) => {
    commit((d) => {
      /* アンカー: 段は最下段(段1)、目は左端(目1)を固定する。画面の番号付け(段1=最下段 / 目1=左端)に合わせる。
         grid[0]が最上段なので、段を増やすと上端に空段が付き、目を増やすと右端に空目が付く。 */
      const ng = mkGrid(nr, ns, 0);
      for (let r = 0; r < nr; r++) for (let c = 0; c < ns; c++) {
        const or = r - (nr - R), oc = c;
        if (or >= 0 && or < R && oc < S) ng[r][c] = d.grid[or][oc];
      }
      const nc = Array.from({ length: nr }, (_, r) => {
        const or = r - (nr - R);
        return (or >= 0 && or < R && d.control) ? (d.control[or] || 0) : 0;
      });
      const opc = d.passControl || [];
      const npc = Array.from({ length: nr }, (_, r) => { const or = r - (nr - R); return (or >= 0 && or < R && opc[or]) ? opc[or].slice() : null; });
      return { ...d, stitches: ns, rows: nr, grid: ng, control: nc, passControl: npc };
    });
    setSelection(null); setGhost(null);
  };
  const applySize = () => {
    const ns = clamp(parseInt(sInput, 10) || 0, 1, MAX_S);
    const nr = clamp(parseInt(rInput, 10) || 0, 1, MAX_R);
    if (!ns || !nr) return;
    setSInput(String(ns)); setRInput(String(nr));
    if (ns === S && nr === R) return;
    /* 縮小で消えるデータの確認(段は最下段=段1、目は左端=目1を保持 → 上端の段と右端の目が消える) */
    let loss = false;
    if (ns < S || nr < R) {
      for (let r = 0; r < R && !loss; r++) for (let c = 0; c < S; c++) {
        if ((r < R - nr || c >= ns) && doc.grid[r][c] !== 0) { loss = true; break; }
      }
    }
    if (loss) ask(tr("ask.shrink"), () => performResize(ns, nr));
    else performResize(ns, nr);
  };
  const applyPreset = (ns, nr) => { setSInput(String(ns)); setRInput(String(nr)); };
  /* 図案に何か描かれているか(地色0以外のマスがあるか) */
  const hasPattern = () => doc.grid.some((row) => row.some((v) => v !== 0));
  /* 新規パターン。目数・段数の入力欄の値で空の図案を作る(値を変えてから押せばその大きさで始まる)。
     図案が残っているときは、消す前にパターン集へ追加するかを尋ねる。 */
  const startNew = () => {
    const ns = clamp(parseInt(sInput, 10) || S, 1, MAX_S);
    const nr = clamp(parseInt(rInput, 10) || R, 1, MAX_R);
    const fresh = () => {
      setSInput(String(ns)); setRInput(String(nr));
      commitLoaded((d) => ({ ...d, stitches: ns, rows: nr, grid: mkGrid(nr, ns, 0), control: Array(nr).fill(0), passControl: [] }));
      setSelection(null); setGhost(null);
      say(tr("say.newPattern", { s: ns, r: nr }));
    };
    if (!hasPattern()) { fresh(); return; }        // 何も描かれていなければそのまま新規
    setConfirmBox({
      msg: tr("new.ask", { s: ns, r: nr }),
      okLabel: tr("new.addOk", { name: srName(library.length) }),
      onOk: () => {
        if (library.length >= MAX_LIB) {
          warn(tr("lib.fullNew", { max: MAX_LIB, n: library.length }));
          return;                                   // 追加できないときは図案を消さない
        }
        addToLibrary(); fresh();
      },
      altLabel: tr("new.noAdd"), onAlt: fresh,
    });
  };

  const doShift = useCallback((dx, dy) => {
    commit((d) => {
      const ng = mkGrid(R, S, 0);
      for (let r = 0; r < R; r++) for (let c = 0; c < S; c++)
        ng[(r + dy + R) % R][(c + dx + S) % S] = d.grid[r][c];
      /* 段を動かしたら制御4bitも同じだけ回り込ませる(段と制御の対応を崩さない)。dx方向は段が変わらないので不要。 */
      const oc = d.control || [], opc = d.passControl || [];
      const nc = Array.from({ length: R }, (_, r) => oc[((r - dy) % R + R) % R] || 0);
      const npc = Array.from({ length: R }, (_, r) => { const a = opc[((r - dy) % R + R) % R]; return a ? a.slice() : null; });
      return { ...d, grid: ng, control: nc, passControl: npc };
    });
  }, [commit, S, R]);
  const doFlipAll = useCallback((dir) => {
    /* 上下反転は制御4bitも段と一緒に反転させる。左右反転は段が変わらないので制御はそのまま。 */
    commit((d) => {
      if (dir === "h") return { ...d, grid: flipCellsH(d.grid) };
      const oc = d.control || [], opc = d.passControl || [];
      const nc = Array.from({ length: d.rows }, (_, r) => oc[d.rows - 1 - r] || 0);
      const npc = Array.from({ length: d.rows }, (_, r) => { const a = opc[d.rows - 1 - r]; return a ? a.slice() : null; });
      return { ...d, grid: flipCellsV(d.grid), control: nc, passControl: npc };
    });
  }, [commit]);
  const doClearAll = () => {
    ask(tr("ask.clearAll"), () => {
      commit((d) => ({ ...d, grid: mkGrid(R, S, 0) }));
      setSelection(null); setGhost(null);
    });
  };
  const doSwapColors = useCallback((a, b) => {
    commit((d) => {
      for (let r = 0; r < R; r++) for (let c = 0; c < S; c++) {
        if (d.grid[r][c] === a) d.grid[r][c] = b;
        else if (d.grid[r][c] === b) d.grid[r][c] = a;
      }
      return d;
    });
  }, [commit, S, R]);

  /* ---- 段(行)・目(列)の挿入/削除 ----
     grid[0]が上端。at は配列index(0=上端 / 0=左端)。挿入は地色の段/目を入れる。
     まとめて n 本を1回の commit で処理するので、履歴は何本でも1件になる。
     表示上の番号は段が最下段=1(表示段 = R − 内部添字)、目が左端=1(目番号 = 内部添字 + 1)。 */
  const insertRowsAt = useCallback((at, n) => {
    if (R + n > MAX_R) { say(tr("say.maxRows", { max: MAX_R })); return; }
    const a = clamp(at, 0, R);
    commit((d) => {
      const g = d.grid.slice(), c = (d.control || []).slice();
      const pc = (d.passControl || []).map((x) => (x ? x.slice() : x));
      g.splice(a, 0, ...Array.from({ length: n }, () => new Uint8Array(S)));
      c.splice(a, 0, ...Array(n).fill(0));
      pc.splice(a, 0, ...Array(n).fill(null));
      return { ...d, rows: R + n, grid: g, control: c, passControl: pc };
    });
    setRInput(String(R + n)); setSelection(null); setGhost(null);
    say(tr("say.rowsAdded", { n, a: R, b: R + n }));
  }, [commit, R, S, say]);

  const deleteRowsAt = useCallback((at, n) => {
    if (R - n < 1) { say(tr("say.lastRow")); return; }
    const a = clamp(at, 0, R - n);
    commit((d) => {
      const g = d.grid.slice(), c = (d.control || []).slice();
      const pc = (d.passControl || []).map((x) => (x ? x.slice() : x));
      g.splice(a, n); c.splice(a, n); pc.splice(a, n);
      return { ...d, rows: R - n, grid: g, control: c, passControl: pc };
    });
    setRInput(String(R - n)); setSelection(null); setGhost(null);
    say(tr("say.rowsDeleted", { n, a: R, b: R - n }));
  }, [commit, R, say]);

  const insertColsAt = useCallback((at, n) => {
    if (S + n > MAX_S) { say(tr("say.maxSts", { max: MAX_S })); return; }
    const a = clamp(at, 0, S);
    commit((d) => {
      /* 行は Uint8Array なので splice は使えない。n目ぶん長い配列を作り、前後を set で写す
         (間に入る n 目は 0 = 地色のまま)。 */
      const g = d.grid.map((r) => {
        const nr = new Uint8Array(r.length + n);
        nr.set(r.subarray(0, a), 0);
        nr.set(r.subarray(a), a + n);
        return nr;
      });
      return { ...d, stitches: S + n, grid: g };
    });
    setSInput(String(S + n)); setSelection(null); setGhost(null);
    say(tr("say.stsAdded", { n, a: S, b: S + n }));
  }, [commit, S, say]);

  const deleteColsAt = useCallback((at, n) => {
    if (S - n < 1) { say(tr("say.lastSt")); return; }
    const a = clamp(at, 0, S - n);
    commit((d) => {
      const g = d.grid.map((r) => {
        const nr = new Uint8Array(r.length - n);
        nr.set(r.subarray(0, a), 0);
        nr.set(r.subarray(a + n), a);
        return nr;
      });
      return { ...d, stitches: S - n, grid: g };
    });
    setSInput(String(S - n)); setSelection(null); setGhost(null);
    say(tr("say.stsDeleted", { n, a: S, b: S - n }));
  }, [commit, S, say]);

  /* 削除は図案が失われるので必ず確認する。対象の番号・本数と、寸法がどう変わるかを示す。 */
  const confirmDeleteRows = useCallback((at, n) => {
    if (R - n < 1) { warn(tr("warn.lastRow")); return; }
    const hi = R - at, lo = R - (at + n - 1);                  // 表示段番号(段1=最下段)
    const where = n === 1 ? tr("w.row1", { n: hi }) : tr("w.rowsRange", { lo, hi, n });
    ask(tr("ask.delRows", { where, a: R, b: R - n }), () => deleteRowsAt(at, n));
  }, [R, ask, warn, deleteRowsAt]);

  const confirmDeleteCols = useCallback((at, n) => {
    if (S - n < 1) { warn(tr("warn.lastSt")); return; }
    const where = n === 1 ? tr("w.st1", { n: at + 1 }) : tr("w.stsRange", { lo: at + 1, hi: at + n, n });
    ask(tr("ask.delSts", { where, a: S, b: S - n }), () => deleteColsAt(at, n));
  }, [S, ask, warn, deleteColsAt]);

  /* 右クリック/長押しメニューからの1本ぶんの操作。削除は上の確認ダイアログを通す。 */
  const insertRow = useCallback((row, where) => insertRowsAt(where === "below" ? row + 1 : row, 1), [insertRowsAt]);
  const deleteRow = useCallback((row) => confirmDeleteRows(clamp(row, 0, R - 1), 1), [confirmDeleteRows, R]);
  const insertCol = useCallback((col, where) => insertColsAt(where === "right" ? col + 1 : col, 1), [insertColsAt]);
  const deleteCol = useCallback((col) => confirmDeleteCols(clamp(col, 0, S - 1), 1), [confirmDeleteCols, S]);

  /* 「選択・配置」パレットからの段・目の削除。選択範囲があればその段/目をまとめて、無いときは最上段・右端の1本を対象にする
     (こちら側なら残る段番号・目番号(段1=最下段 / 目1=左端)が動かない)。必ず確認ダイアログを通す。 */
  const palDelRows = () => { const t = selection ? { at: selection.y, n: selection.h } : { at: 0, n: 1 }; confirmDeleteRows(t.at, t.n); };
  const palDelCols = () => { const t = selection ? { at: selection.x, n: selection.w } : { at: S - 1, n: 1 }; confirmDeleteCols(t.at, t.n); };
  /* 段・目を足す(段↑+ / 段↓+ / 目←+ / 目→+)。足す側をボタンで選ぶ。
     選択範囲があれば、その上・下(段)／左・右(目)に、選択の段数・目数ぶん足す。無ければ図案の端(最上段の上・最下段の下／
     左端・右端)に1本足す。以前の「段+」「目+」はどちら側に足すのかが分かりにくかったので、この4つに置き換えた。
     段番号は最下段=段1、目番号は左端=目1なので、足した位置より上の段・右の目は番号が n ずつ大きくなる。
     制御4bitは段と一緒に動き、足した段は0(passControl は null)。
     選択範囲は消さずに図案と一緒にずらす(同じ選択のまま続けて押せる)。選択が無く配置中のゴーストがあるときは、
     ゴーストも図案と一緒にずらすので、置いたまま端を広げて確定できる。1回の commit なので「元に戻す」1回で戻る。 */
  const addLines = (dir) => {
    const horiz = dir === "left" || dir === "right";
    const sel = selection && !ghost ? selection : null;
    const n = sel ? (horiz ? sel.w : sel.h) : 1;
    const at = dir === "left" ? (sel ? sel.x : 0)
      : dir === "right" ? (sel ? sel.x + sel.w : S)
      : dir === "up" ? (sel ? sel.y : 0)
      : (sel ? sel.y + sel.h : R);                           // grid[0] が最上段
    if (horiz && S + n > MAX_S) { say(tr("say.maxStsAdd", { max: MAX_S, s: S, n })); return; }
    if (!horiz && R + n > MAX_R) { say(tr("say.maxRowsAdd", { max: MAX_R, r: R, n })); return; }
    let done = false;
    commit((d) => {
      done = true;
      if (horiz) {
        /* 行は Uint8Array なので splice は使えない。n目長い配列へ、足す位置の前後を set で写す(間は地色0) */
        const g = d.grid.map((row) => {
          const w = new Uint8Array(row.length + n);
          w.set(row.subarray(0, at), 0);
          w.set(row.subarray(at), at + n);
          return w;
        });
        return { ...d, stitches: S + n, grid: g };
      }
      const g = d.grid.slice(); g.splice(at, 0, ...Array.from({ length: n }, () => new Uint8Array(S)));
      const oc = d.control || [], opc = d.passControl || [];
      const c = Array.from({ length: R }, (_, r) => oc[r] || 0); c.splice(at, 0, ...Array(n).fill(0));
      const pc = Array.from({ length: R }, (_, r) => (opc[r] ? opc[r].slice() : null)); pc.splice(at, 0, ...Array(n).fill(null));
      return { ...d, rows: R + n, grid: g, control: c, passControl: pc };
    });
    if (!done) return;                                     // 転送中などで変えられなかった
    /* 足した位置から先(右・下)にあるものは n ずれる。選択は「左・上に足した」ときだけずれる。
       ゴーストは端に足したときなので、左端・最上段に足したときだけずらす。 */
    const dx = dir === "left" ? n : 0, dy = dir === "up" ? n : 0;
    if (dx || dy) {
      if (sel) setSelection((cur) => cur && { ...cur, x: cur.x + dx, y: cur.y + dy });
      else setGhost((gh) => gh && { ...gh, x: gh.x + dx, y: gh.y + dy, src: gh.src && { ...gh.src, x: gh.src.x + dx, y: gh.src.y + dy } });
    }
    if (horiz) setSInput(String(S + n)); else setRInput(String(R + n));
    const where = horiz
      ? (sel ? tr("add.selSts", { side: tr(dir === "left" ? "kc.lr.L" : "kc.lr.R"), n }) : tr("add.endSts", { end: tr(dir === "left" ? "kc.side.1" : "kc.side.0"), n }))
      : (sel ? tr("add.selRows", { side: tr(dir === "up" ? "w.above" : "w.below"), n }) : tr("add.endRows", { end: tr(dir === "up" ? "w.aboveTop" : "w.belowBottom"), n }));
    const size = horiz ? tr("add.sizeSts", { a: S, b: S + n }) : tr("add.sizeRows", { a: R, b: R + n });
    const renum = horiz ? (at < S ? tr("add.renumSts", { n }) : "") : (at > 0 ? tr("add.renumRows", { n }) : "");
    say(tr("add.done", { where, size, renum }));
  };

  /* palette */
  /* 色数(地色を含めた総色数)を切り替える。doc.colors = 総色数 − 1。パレットは8スロット固定のまま、
     減らしたぶんの色番号のマスは地色(0)へ戻す。色数フィールドにはパス数 passCount(doc.colors) が入る。 */
  const applyColorCount = (total) => {
    const n = clamp(total - 1, 1, MAX_COLOR_NO);
    const cur = clamp(doc.colors || 1, 1, MAX_COLOR_NO);
    if (n === cur) return;
    /* パレットのスロットは常に8のまま。色番号も動かさない。減らしたぶんの色番号は
       「使えない色」になり、そのマスは地色へ戻す(他の色へ寄せると図案が変わってしまう)。 */
    const run = () => {
      commit((d) => {
        const g = d.grid.map((row) => {
          let hit = false;
          for (let i = 0; i < row.length; i++) if (row[i] > n) { hit = true; break; }
          if (!hit) return row;
          const o = row.slice();
          for (let i = 0; i < o.length; i++) if (o[i] > n) o[i] = 0;
          return o;
        });
        /* 使わなくなったパスの制御4bitも落とす(制御帯の本数を色数に追従させる) */
        const pc = (d.passControl || []).map((a) => (a ? a.slice(0, n) : a));
        return { ...d, palette: padPalette(d.palette), grid: g, colors: n, passControl: pc };
      });
      setSelColor((c) => clamp(c, 0, n));
      say(tr("say.colors", { c: n + 1, n, p: passCount(n), last: passCount(n) >= 2 ? tr("say.colorsLast") : "" }));
    };
    if (n < cur) {
      /* 削除される色番号と、その使用マス数を数えて提示する */
      const used = [];
      for (let k = n + 1; k <= cur; k++) {
        let cnt = 0;
        for (let r = 0; r < R; r++) for (let c = 0; c < S; c++) if (doc.grid[r][c] === k) cnt++;
        used.push({ k, cnt });
      }
      const hit = used.filter((u) => u.cnt > 0);
      if (hit.length) {
        ask(
          tr("ask.reduceColors", { a: cur + 1, b: n + 1, list: hit.map((u) => tr("w.colorCells", { k: u.k, n: u.cnt })).join(" / ") }),
          run
        );
        return;
      }
    }
    run();
  };
  /* 色番号はスロット固定なので、パレット操作は「その番号の表示色を変える」だけ。
     ─ 注意 ─ 画面外に置いた input[type=color] に .click() を送る方式は使えない。
     display:none の色入力はブラウザがピッカーを開かない(file入力と違う)。実体のある
     入力をスウォッチメニュー内に描き、そこで選ばせる。#RRGGBB の直接入力も受ける。 */
  /* カラー入力はドラッグ中に何度も発火するので、ひと続きの操作を1履歴にまとめる。
     最初の変更でだけ undo を積み、以降は doc を直接差し替える(commitを通すと履歴が埋まる)。 */
  const colorSessRef = useRef(null);
  const setSlotColor = (index, hex, live) => {
    const h = normHex(hex);
    if (h === null) { say(tr("say.badHex")); return false; }
    if (busyBlocked()) return false;
    const prev = docRef.current;
    if (padPalette(prev.palette)[index] === h) { colorSessRef.current = live ? index : null; return true; }
    if (!live || colorSessRef.current !== index) pushUndo(prev);
    colorSessRef.current = live ? index : null;
    const pal = padPalette(prev.palette);
    pal[index] = h;
    const next = { ...prev, palette: pal };
    docRef.current = next;
    setDoc(next);
    return true;
  };
  const endColorSession = () => { colorSessRef.current = null; };
  /* その色番号のマスを地色へ戻す。色番号もパレットのスロットも動かさない
     (番号を詰めると図案とパスの対応が変わってしまうため)。 */
  const clearColor = (idx) => {
    if (idx === 0) return;
    setSwatchMenu(null);
    let used = 0;
    for (let r = 0; r < R; r++) for (let c = 0; c < S; c++) if (doc.grid[r][c] === idx) used++;
    if (!used) { say(tr("say.colorUnused", { i: idx })); return; }
    ask(tr("ask.clearColor", { i: idx, n: used }), () => {
      commit((d) => {
        const g = d.grid.map((row) => {
          const o = row.slice();
          for (let i = 0; i < o.length; i++) if (o[i] === idx) o[i] = 0;
          return o;
        });
        return { ...d, grid: g };
      });
      say(tr("say.colorCleared", { i: idx }));
    });
  };
  const replaceColor = (from, to) => {
    commit((d) => {
      for (let r = 0; r < R; r++) for (let c = 0; c < S; c++)
        if (d.grid[r][c] === from) d.grid[r][c] = to;
      return d;
    });
    setSwatchMenu(null);
    say(tr("say.replaced"));
  };

  /* IO */
  const exportJSON = () => {
    /* grid の行は Uint8Array なので、JSON化の前に通常配列へ戻す(そのままだと {"0":…} になる) */
    /* 種類(format)・版(version: 中身に必要な最も低い版)・保存したアプリ(app)を先頭に書く */
    const ctl = (doc.control || []).slice(0, R);
    const data = { format: PAT_FORMAT, version: fileVersionFor([ctl]), app: APP_REV, savedAt: new Date().toISOString(),
      stitches: S, rows: R, palette: doc.palette, gaugeRatio: doc.gaugeRatio,
      grid: doc.grid.map((row) => Array.from(row)), control: (doc.control || []).slice(0, R),
      passControl: (doc.passControl || []).slice(0, R).map((a) => (a ? a.slice() : null)), colors: doc.colors || 1 };
    const text = JSON.stringify(data);
    /* 保存前に読み戻し、このアプリで同じ図案・制御に戻ることを確かめる(戻らなければ保存しない) */
    let back = null;
    try { back = parsePatternJSON(text).doc; } catch { back = null; }
    const same = !!back && back.stitches === S && back.rows === R
      && back.grid.every((row, r) => row.every((v, c) => v === doc.grid[r][c]))
      && back.control.every((v, r) => v === ((ctl[r] | 0) & 0x1f));
    if (!same) { warn(tr("warn.verifyPattern")); return; }
    downloadBlob(new Blob([text], { type: "application/json" }), "knit-pattern.json");
    say(tr("say.jsonSaved", { v: data.version }));
  };
  const importJSON = (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      let res;
      try { res = parsePatternJSON(reader.result); }
      catch (err) { warn(tr("warn.loadFail", { e: err.message })); return; }
      if (res.library) { openLibraryText(reader.result, f.name); return; }   // パターン集ファイル
      const nd = res.doc;
      commitLoaded(() => nd);
      setSInput(String(nd.stitches)); setRInput(String(nd.rows));
      setSelection(null); setGhost(null);
      say(tr("say.loaded", { v: res.version, by: res.app ? tr("err.savedBy", { app: res.app }) : tr("say.oldFormat") }));
    };
    reader.onerror = () => warn(tr("warn.readFail"));
    reader.readAsText(f);
    e.target.value = "";
  };
  /* ---- SR形式テキスト(パターン集) ---- */
  const srName = (i) => "SR" + String(i).padStart(5, "0");
  /* SRDSカード上の格納ディレクトリ。100件ごとに区切り、通し番号iを100で割った整数部を用いる。
     i=0..99 → D000 / i=100..199 → D001 / i=200..299 → D002 … */
  const srdsDir = (i) => "D" + String(Math.floor(i / 100)).padStart(3, "0");

  /* パターン集からの削除。パターンNo は配列の位置から srName(i) で導出するため、
     1件抜くと以降のNoは自動的に繰り上がる（振り直しにあたる）。
     「新規」ハイライトの範囲も同じぶんだけずらし、削除後に別のパターンを指さないようにする。 */
  const deleteEntry = (i) => {
    const e = library[i];
    if (!e) return;
    const name = srName(i), tail = library.length - 1 - i;
    ask(
      tr("ask.delEntry", { name, s: e.s, r: e.r })
      + (tail > 0 ? tr("ask.delEntryTail", { n: tail }) : "")
      + tr("ui.okQ"),
      () => {
        setLibrary((l) => l.filter((_, j) => j !== i));
        setLibDirty(true);
        setPickerNew((p) => {
          if (!p) return null;
          const from = i < p.from ? p.from - 1 : p.from;
          const to = i < p.to ? p.to - 1 : p.to;
          return to > from ? { from, to } : null;
        });
        say(tail > 0 ? tr("say.delEntryRenum", { name }) : tr("say.delEntry", { name }));
      }
    );
  };
  /* ---- タグと検索(rev.77) ---- */
  /* パターン集で使っているタグの一覧(付いている件数の多い順、同数は名前順)。表記は最初に出てきたもの */
  const libTags = useMemo(() => {
    const m = new Map();
    for (const e of library) for (const t of e.tags || []) {
      const k = tagKey(t), c = m.get(k);
      if (c) c.n++; else m.set(k, { t, k, n: 1 });
    }
    return [...m.values()].sort((a, b) => b.n - a.n || a.k.localeCompare(b.k));
  }, [library]);
  const libTerms = useMemo(() => libParseQuery(libQuery), [libQuery]);
  /* 一覧に出す位置(検索語が無ければ全件)と、あいまい一致でだけ合った位置 */
  const libRes = useMemo(() => libSearch(library, srName, libTerms, libFuzzy), [library, libTerms, libFuzzy]);
  const libShown = libRes.hits;
  /* 検索欄の語がまだ検索に使われていない(「検索」ボタンに色を付ける) */
  const libPending = libDraft.normalize("NFKC").trim().replace(/\s+/g, " ") !== libQuery.normalize("NFKC").trim().replace(/\s+/g, " ");
  const runLibSearch = () => setLibQuery(libDraft.trim());
  const clearLibSearch = () => { setLibQuery(""); setLibDraft(""); };
  /* 検索語にそのタグ(#タグ)が入っているか */
  const tagInQuery = (t) => { const k = tagKey(t); return libTerms.some((x) => x.exact && x.k === k); };
  /* タグの札を押したとき: 検索語に「#タグ」を足す。すでに入っていれば外す */
  const toggleTagFilter = (t) => {
    const k = tagKey(t);
    const words = String(libQuery).normalize("NFKC").split(/\s+/).filter(Boolean);
    const rest = words.filter((w) => !(w[0] === "#" && tagKey(w.replace(/^#+/, "")) === k));
    const q = (rest.length !== words.length ? rest : [...words, "#" + t]).join(" ");
    setLibQuery(q); setLibDraft(q);              // 札はすぐに検索する
  };
  /* まとめてタグ(rev.77)。開いた時点で一覧に出ているパターンを対象にし、閉じるまでに入れ替わったものには書き込まない */
  const openBulkTags = () => {
    if (!libShown.length) return;
    setBulkBox({ ids: libShown.slice(), refs: libShown.map((i) => library[i]), text: "", to: "", mode: "add", q: libQuery, edit: null });
  };
  const bulkBoxOpen = !!bulkBox;
  useEffect(() => {
    const el = bulkInputRef.current;
    if (!bulkBoxOpen || !el) return;
    el.focus();
    const onKey = (e) => { if (e.key === "Escape") setBulkBox(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [bulkBoxOpen]);
  const addTagToBulk = (t) => setBulkBox((b) => {
    if (!b || libNormTags(b.text).some((x) => tagKey(x) === tagKey(t))) return b;
    return { ...b, text: (b.text.replace(/\s+$/, "") + " #" + t).replace(/^\s+/, "") };
  });
  const confirmBulkTags = () => {
    if (!bulkBox) return;
    const tags = libNormTags(bulkBox.text), mode = bulkBox.mode, to = libNormTags(bulkBox.to || "");
    if (!tags.length || (mode === "rename" && !to.length)) return;
    const target = new Map(bulkBox.ids.map((i, k) => [i, bulkBox.refs[k]]));
    setBulkBox(null);
    let changed = 0, short = 0;
    const next = library.map((e, i) => {
      if (target.get(i) !== e) return e;          // 開いている間に入れ替わった(通常は起きない)
      const r = bulkTags(e.tags, tags, mode, to);
      if (r.short) short++;
      if (!r.changed) return e;
      changed++;
      const ne = { ...e };
      if (r.tags.length) ne.tags = r.tags; else delete ne.tags;
      return ne;
    });
    const list = tags.map((t) => "#" + t).join(" ");
    if (!changed) { say(tr("say.bulkNone") + (short ? tr("say.bulkShort", { s: short, max: LIB_TAG_MAX }) : "")); return; }
    setLibrary(next);
    setLibDirty(true);                           // 保存を促す
    const sh = short ? tr("say.bulkShort", { s: short, max: LIB_TAG_MAX }) : "";
    say(mode === "remove" ? tr("say.bulkRemove", { c: changed, tags: list })
      : mode === "rename" ? tr("say.bulkRename", { c: changed, tags: list, to: to.map((t) => "#" + t).join(" "), short: sh })
      : tr("say.bulkAdd", { c: changed, tags: list, short: sh }), 3600);
  };
  /* タグ編集ダイアログ。開いたときのエントリを覚えておき、閉じるまでにパターン集が変わっていたら書き込まない */
  const openTagEdit = (i) => {
    const e = library[i];
    if (!e) return;
    setTagBox({ i, entry: e, text: (e.tags || []).map((t) => "#" + t).join(" ") });
  };
  const tagBoxOpen = !!tagBox;
  useEffect(() => {
    const el = tagInputRef.current;
    if (!tagBoxOpen || !el) return;
    el.focus();
    try { el.setSelectionRange(el.value.length, el.value.length); } catch { /* 選択できない環境では何もしない */ }
    const onKey = (e) => { if (e.key === "Escape") setTagBox(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [tagBoxOpen]);
  /* 使っているタグを押したとき: 入力欄の末尾に足す(すでにあれば何もしない) */
  const addTagToBox = (t) => setTagBox((b) => {
    if (!b || libNormTags(b.text).some((x) => tagKey(x) === tagKey(t))) return b;
    return { ...b, text: (b.text.replace(/\s+$/, "") + " #" + t).replace(/^\s+/, "") };
  });
  const confirmTagEdit = () => {
    if (!tagBox) return;
    const { i, entry } = tagBox, tags = libNormTags(tagBox.text);
    setTagBox(null);
    if (library[i] !== entry) return;            // 開いている間に変わった(通常は起きない)
    const before = entry.tags || [];
    if (before.length === tags.length && before.every((t, k) => t === tags[k])) return;   // 変わっていない
    setLibrary((l) => l.map((e, j) => {
      if (j !== i) return e;
      const ne = { ...e };
      if (tags.length) ne.tags = tags; else delete ne.tags;
      return ne;
    }));
    setLibDirty(true);                           // 保存を促す
    const name = srName(i);
    say(tags.length ? tr("say.tagsSet", { name, tags: tags.map((t) => "#" + t).join(" ") }) : tr("say.tagsCleared", { name }));
  };
  /* 現在のパターンをパターン集エントリへ変換する。表現は常に grid + palette。
     colors は地色を除いた色数 c で、パス数(色数フィールド)は passCount(c)。 */
  const docEntry = () => {
    /* 書き出す色数は、設定した色数と実際に使っている最大の色番号の大きいほう。
       色番号は詰め直さない(色3だけを使った図案は色3=第3パスのまま。第1・第2パスは空段になる)。 */
    const n = clamp(Math.max(maxColorNo(doc.grid), doc.colors || 0), 1, MAX_COLOR_NO);
    return {
      s: S, r: R,
      grid: cloneGrid(doc.grid),
      palette: padPalette(doc.palette),
      colors: n,
      control: (doc.control || []).slice(0, R),
      passControl: (doc.passControl || []).slice(0, R).map((a) => (a ? a.slice() : a)),
    };
  };
  /* 追加ボタン(ツールバー・パターン集ウィンドウ)の状態。上限に達したら押せない。 */
  const libFull = library.length >= MAX_LIB;
  const libAddTitle = libFull
    ? tr("lib.addTipFull", { max: MAX_LIB })
    : tr("lib.addTip", { name: srName(library.length) });
  /* 促しの色と文言 */
  const patFilled = useMemo(() => doc.grid.some((row) => row.some((v) => v !== 0)), [doc.grid]);
  const addHint = patDirty && patFilled && !libFull;
  const saveHint = libDirty && library.length > 0;
  const ADD_HINT = "#34c07a", SAVE_HINT = "#3b82f6";
  const addTitle = addHint ? tr("lib.addHintTip", { t: libAddTitle }) : libAddTitle;
  const saveTitle = library.length
    ? tr("lib.saveTip", { h: saveHint ? tr("lib.saveHint") : "" })
    : tr("lib.saveTipEmpty");
  const hintBtn = (on, bg, fg) => (on ? { background: bg, color: fg } : { color: "#9aa2b0" });
  const addToLibrary = () => {
    if (library.length >= MAX_LIB) {
      warn(tr("lib.full", { max: MAX_LIB, n: library.length }));
      return;
    }
    const e = docEntry();
    setLibrary((l) => [...l, e]);
    markDocClean(); setLibDirty(true);           // 登録済み → 次は保存を促す
    const note = e.colors > 1 ? tr("lib.addNote", { n: e.colors }) : "";
    say(tr("say.added", { name: srName(library.length), note }));
  };
  /* パターン集の全パターンを1枚のU-BOXカード像として書き出す */
  const exportUBox = () => {
    const entries = library.length ? library : [docEntry()];
    const run = (list) => {
      downloadBlob(new Blob([buildUBox(list)], { type: "application/octet-stream" }), "U-BOX.bin");
      say(tr("say.uboxSaved", { n: list.length }));
    };
    /* 収録数は1バイト(0x06 = 収録数 − 1)なので256件まで。黙って切り詰めず、書き出す範囲を確認してもらう */
    if (entries.length > UBOX_MAX) {
      ask(
        tr("ask.uboxMax", { max: UBOX_MAX, n: entries.length, a: srName(0), b: srName(UBOX_MAX - 1), rest: entries.length - UBOX_MAX }),
        () => run(entries.slice(0, UBOX_MAX))
      );
      return;
    }
    run(entries);
  };
  /* 図案行は最下段(段1)から書き出す。内部 lines は index0=最上段なので反転する(parseSRText と対) */
  /* SRテキストは2値のみ。色番号グリッドから導出する(色0=地、それ以外がX) */
  const srTextOf = (entries) => entries.map((e, i) => [srName(i), `${e.s},${e.r}`, ...gridLines(e.grid).reverse()].join("\n")).join("\n\n") + "\n";
  const exportSRText = () => {
    const entries = library.length ? library : [docEntry()];
    downloadBlob(new Blob([srTextOf(entries)], { type: "text/plain" }), "knit-patterns-SR.txt");
    say(tr("say.textSaved", { n: entries.length }));
  };
  /* 現在のパターンだけを SRテキストで保存する(パターン集の内容に影響されない)。見出しは SR00000。
     SRテキストは2値なので、多色は地色以外の目をすべて X にして書き出し、その旨を知らせる。 */
  const exportSRTextCurrent = () => {
    const e = docEntry();
    downloadBlob(new Blob([srTextOf([e])], { type: "text/plain" }), "knit-pattern-SR.txt");
    say(tr("say.srTextCur", { s: e.s, r: e.r, note: e.colors > 1 ? tr("say.srTextNote") : "" }));
  };
  /* パタコン(PC10)の書き出しは常に ZIP 1本(SRDS.zip / .DAT は1ファイル=1パターン)。 */
  /* 1パターンだけを SRDS 一式として書き出す。パターン番号は元の位置に関わらず 00000 へ振り直し、
     データ1件の SRDS.IDX と組にする。配置は全件書き出しと同じで .DAT は D000 の下に入る。 */
  const exportPC10Single = (entry) => {
    zipSRDS([
      [buildSRDSIdx(1), "SRDS.IDX"],
      [buildPC10(entry, 0), `${srName(0)}.DAT`],
    ]);
    say(tr("say.pc10One", { zip: SRDS_ZIP_NAME, dir: srdsDir(0), name: srName(0), x: entry.colors > 1 ? tr("say.pc10Expand", { n: entry.colors, p: passCount(entry.colors) }) : "" }));
  };
  /* SRDS一式(索引 + 全パターン)を組み立てる。SRDS.IDX を先頭に、パターン名(SR+5桁)の .DAT を続ける。 */
  const srdsFiles = () => {
    const entries = library.length ? library : [docEntry()];
    return [
      [buildSRDSIdx(entries.length), "SRDS.IDX"],
      ...entries.map((e, i) => [buildPC10(e, i), `${srName(i)}.DAT`]),
    ];
  };
  /* 一式をZIP1本で受け取る。ブラウザの連続ダウンロード抑止を受けないため確実。
     .DAT は100件ごとのディレクトリ Dnnn へ振り分ける(nnn = 通し番号 ÷ 100 の整数部)。
     索引 SRDS.IDX はディレクトリを持たず、ZIPの直下に置く。 */
  /* 索引と .DAT をカード上の配置どおりに並べてZIP化する。
     SRDS.IDX はZIP直下、.DAT は100件ごとの Dnnn/ 配下に置く。
     ZIP のファイル名は SRDS_ZIP_NAME("SRDS.zip")に固定する。中の名前は SRDS.IDX のまま。 */
  const zipSRDS = (files) => {
    const placed = files.map(([bin, name], i) =>
      i === 0 ? [bin, name] : [bin, `${srdsDir(i - 1)}/${name}`]);
    downloadBlob(new Blob([buildZip(placed)], { type: "application/zip" }), SRDS_ZIP_NAME);
    return placed;
  };
  const exportPC10Zip = () => {
    const placed = zipSRDS(srdsFiles());
    const dirs = new Set(placed.slice(1).map(([, n]) => n.split("/")[0]));
    say(tr("say.pc10Zip", { zip: SRDS_ZIP_NAME, n: placed.length, dirs: [...dirs].join(", ") }));
  };
  /* 現在編集中のパターンだけを SR00000.DAT として、データ1件の SRDS.IDX と一緒にZIP化する。
     パターン集の内容には影響されない。配置は全件書き出しと同じで、.DAT は D000 の下に入る。 */
  const exportPC10Current = () => exportPC10Single(docEntry());
  const loadEntry = (entry, label) => {
    commitLoaded((d) => {
      /* エントリは色番号グリッドとパレットを持つ。色番号は動かさず、スロットは8に整える */
      const pal = padPalette(entry.palette && entry.palette.length >= 2 ? entry.palette : d.palette);
      const g = cloneGrid(entry.grid);
      const pc = (entry.passControl || []).map((a) => (a ? a.slice() : a));
      const ctrl = Array.from({ length: entry.r }, (_, r) => (entry.control && entry.control[r]) || 0);
      return { ...d, stitches: entry.s, rows: entry.r, palette: pal, grid: g, control: ctrl, passControl: pc, colors: clamp(entry.colors || 1, 1, MAX_COLOR_NO) };
    });
    setSInput(String(entry.s)); setRInput(String(entry.r));
    setSelection(null); setGhost(null);
    say(tr("say.loadedName", { name: label }));
  };
  /* 編集モードでのパターン集の「コピー」。パターンをクリップボードへ写し、そのまま配置(ゴースト)にする。
     ドラッグで位置を決め、「確定」(Enter)で貼る。目数・段数の外(右端の右・最上段の上)へはみ出して置いたときは、
     確定時に警告して目数・段数を広げる(confirmGhost)。色は色番号のまま貼り、表示色は貼り先のパレットに従う。
     制御4bitは写さない(図案だけ)。初期位置は画面の中央付近で、左端・最下段の外へは出さない
     (パターンのほうが大きいときは、右と上へはみ出す位置に置く)。 */
  const copyEntryToGhost = (entry, label) => {
    /* コピー元の色数は、エントリの色数と図案で使っている最大の色番号の大きいほう(書き出しと同じ決め方) */
    const ec = clamp(Math.max(entry.colors || 1, maxColorNo(entry.grid)), 1, MAX_COLOR_NO);
    const dc = clamp(doc.colors || 1, 1, MAX_COLOR_NO);
    if (ec !== dc) { warn(colorMismatchMsg(label, ec, dc, "copy")); return; }
    const w = entry.s, h = entry.r;
    const cells = Array.from({ length: h }, (_, r) => {
      const row = new Uint8Array(w);
      const src = entry.grid && entry.grid[r];
      if (src) for (let c = 0; c < w; c++) row[c] = src[c] || 0;
      return row;
    });
    /* 色数と名前も持たせ、ペースト・確定の時点でも色数の一致を確かめる */
    setClipboard({ w, h, cells: cloneGrid(cells), colors: ec, label });
    const sc = scrollRef.current;
    let x = 0, y = R - h;
    if (sc) {
      x = Math.round((sc.scrollLeft + sc.clientWidth / 2 - M.left) / cell - w / 2);
      y = Math.round((sc.scrollTop + sc.clientHeight / 2 - ghostOY - M.top) / cell - h / 2);
    }
    x = clamp(x, 0, Math.max(0, S - w));
    y = h <= R ? clamp(y, 0, R - h) : R - h;
    setSelection(null);
    revealGhostRef.current = true;
    setGhost(fitGhost({ x, y, w, h, cells, colors: ec, label }));
    say(tr("say.ghostCopied", { label, w, h })
      + (w > S || h > R ? tr("say.ghostOver") : ""));
  };
  /* 取り込んだエントリをパターン集に追加し、1件なら即読込・複数ならピッカー窓を開く共通処理。
     MAX_LIB を超えるぶんは保存できないので、切り捨てる前に必ずダイアログで知らせる。 */
  const openImportedEntries = (entries, srcNote = "", onAdded) => {
    const base = library.length;
    const free = Math.max(0, MAX_LIB - base);
    if (free === 0) {
      warn(tr("lib.fullLoad", { max: MAX_LIB, n: entries.length }));
      return;
    }
    if (entries.length > free) {
      const over = entries.length - free;
      ask(
        tr("ask.overLoad", { max: MAX_LIB, base, n: entries.length, sum: base + entries.length, free, over }),
        () => addImportedEntries(entries.slice(0, free), srcNote, base, over, onAdded)
      );
      return;
    }
    addImportedEntries(entries, srcNote, base, 0, onAdded);
  };
  const addImportedEntries = (entries, srcNote, base, over, onAdded) => {
    setLibrary((l) => [...l, ...entries]);
    setLibDirty(true);                           // パターン集が変わった → 保存を促す
    if (onAdded) onAdded();
    if (entries.length === 1) {
      loadEntry(entries[0], srName(base));
    } else {
      /* 複数パターンのときは専用フローティングウィンドウを開き、その中で選んで読み込ませる */
      setPickerNew({ from: base, to: base + entries.length });
      setPickerOpen(true);
      say(tr("say.imported", { src: srcNote, n: entries.length }));
    }
    if (over) setTimeout(() => say(tr("say.overNotSaved", { max: MAX_LIB, n: over })), 2200);
  };
  const importSRText = (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      const entries = parseSRText(reader.result);
      if (!entries.length) { say(tr("say.noSR")); return; }
      openImportedEntries(entries);
    };
    reader.readAsText(f);
    e.target.value = "";
  };
  /* ---- パターン集ファイル(全データ・JSON) ---- */
  const libStamp = () => {
    const t = new Date(), z = (v) => String(v).padStart(2, "0");
    return `${t.getFullYear()}${z(t.getMonth() + 1)}${z(t.getDate())}-${z(t.getHours())}${z(t.getMinutes())}`;
  };
  /* 保存名を整える。前後の空白を除き、ファイル名に使えない文字を「_」に、末尾の . と空白を除き、
     拡張子を .json にそろえる。空なら null。 */
  const libFileName = (raw) => {
    const t = String(raw || "").trim().replace(/\.json$/i, "")
      .replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").replace(/[. ]+$/, "");
    return t ? t + ".json" : null;
  };
  /* パターン集の保存。まず保存名を尋ねる。候補は、パターン集に結びついたファイル名(読み込んだ・保存した名前)が
     あればそれ、無ければ knit-library-年月日-時分.json。 */
  const exportLibrary = () => {
    if (!library.length) {
      warn(tr("warn.libEmpty"));
      return;
    }
    setSaveBox({ name: libName || `knit-library-${libStamp()}.json`, memo: libMemo, error: "" });
  };
  /* 保存名ダイアログを開いたら入力欄に移り、拡張子の手前までを選択して打ち替えやすくする */
  const saveBoxOpen = !!saveBox;
  useEffect(() => {
    const el = saveNameRef.current;
    if (!saveBoxOpen || !el) return;
    el.focus();
    const v = el.value, k = /\.json$/i.test(v) ? v.length - 5 : v.length;
    try { el.setSelectionRange(0, k); } catch { /* 選択できない環境では何もしない */ }
    /* Esc はどこにフォーカスがあっても閉じる(ボタンを押すとフォーカスが入力欄から外れるブラウザがあるため) */
    const onKey = (e) => { if (e.key === "Escape") setSaveBox(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [saveBoxOpen]);
  /* 保存名ダイアログの「保存」。書き出す前に文字列を読み戻し、全件が元と一致することを確かめてから
     ダウンロードする(一致しなければ保存しない)。ダウンロードはこのクリックの処理中に発行する。 */
  const confirmSaveLibrary = () => {
    if (!saveBox) return;
    const name = libFileName(saveBox.name);
    const retry = (error) => { setSaveBox((b) => ({ ...b, error })); if (saveNameRef.current) saveNameRef.current.focus(); };
    if (!name) { retry(tr("save.noName")); return; }
    if (name.length > 105) { retry(tr("save.tooLong")); return; }
    const list = library, memo = libNormMemo(saveBox.memo);
    const text = libraryToJSON(list, new Date().toISOString(), memo);
    let back = null;
    try { back = parseLibraryJSON(text); } catch { back = null; }
    const same = !!back && back.entries.length === list.length && !back.skipped.length && !back.fixed.length
      && !back.crcNg.length && !back.noCrc.length && back.memo === memo
      && list.every((e, i) => libSame(e, back.entries[i]));
    if (!same) {
      setSaveBox(null);
      warn(tr("warn.verifyLib"));
      return;
    }
    downloadBlob(new Blob([text], { type: "application/json" }), name);
    const tidied = name.slice(0, -5) !== String(saveBox.name).trim().replace(/\.json$/i, "");
    setSaveBox(null);
    setLibName(name);
    setLibMemo(memo);
    setLibDirty(false);
    const tagged = list.reduce((a, e) => a + (e.tags && e.tags.length ? 1 : 0), 0);
    say(tr("say.libSaved", { n: list.length, name, memo: (memo ? tr("say.withMemo") : "") + (tagged ? tr("say.withTags", { n: tagged }) : ""), tidy: tidied ? tr("say.libSavedTidy") : "" }));
  };
  /* 読み込み結果の要確認事項 */
  const libIssues = (res) => {
    const t = [], at = (a) => tr("issue.at", { i: a[0] + 1, etc: a.length > 1 ? tr("issue.etc") : "" });
    if (res.skipped.length) t.push(tr("issue.skipped", { n: res.skipped.length, at: at(res.skipped) }));
    if (res.crcNg.length) t.push(tr("issue.crcNg", { n: res.crcNg.length, at: at(res.crcNg) }));
    if (res.fixed.length) t.push(tr("issue.fixed", { n: res.fixed.length, at: at(res.fixed) }));
    if (res.noCrc.length) t.push(tr("issue.noCrc", { n: res.noCrc.length }));
    const total = res.entries.length + res.skipped.length;
    if (Number.isInteger(res.count) && res.count !== total) t.push(tr("issue.count", { c: res.count, t: total }));
    return t;
  };
  /* パターン集をファイルの内容で置き換える。並びは保存したときと同じなので、パターン番号もそのまま戻る。 */
  const replaceLibrary = (entries, note, wasEmpty, fileName, memo) => {
    const list = entries.slice(0, MAX_LIB);
    setLibrary(list);
    setLibDirty(false);                          // ファイルの内容そのもの(保存済み)
    setLibName(fileName || "");
    setLibMemo(libNormMemo(memo));
    if (list.length === 1) loadEntry(list[0], srName(0));
    else { setPickerNew(null); setPickerOpen(true); }
    say(tr(wasEmpty ? "say.libLoadedN" : "say.libReplacedN", { n: list.length, note }));
  };
  /* パターン集ファイルの文字列を検査し、今のパターン集が空ならそのまま、空でなければ
     「置き換える / 後ろに追加 / キャンセル」を選んでもらって取り込む。 */
  const openLibraryText = (text, fileName) => {
    let res;
    try { res = parseLibraryJSON(text); }
    catch (err) { warn(tr("warn.libLoadFail", { e: err.message })); return; }
    const n = res.entries.length;
    if (!n) {
      warn(tr("warn.libNoPatterns", { x: res.skipped.length ? tr("warn.libUnreadable", { n: res.skipped.length }) : "" }));
      return;
    }
    const issues = libIssues(res);
    const note = tr(issues.length ? "lib.noteCheck" : "lib.noteOk");
    const tagged = res.entries.reduce((a, e) => a + (e.tags ? 1 : 0), 0);
    const head = tr("lib.head", { file: fileName, v: res.version, by: res.app ? tr("err.savedBy", { app: res.app }) : "", n,
        memo: (res.memo ? tr("say.withMemo") : "") + (tagged ? tr("say.withTags", { n: tagged }) : ""),
        rest: issues.length ? "\n" + issues.map((t) => tr("issue.mark") + t).join("\n") : tr("lib.noteOk") })
      + (n > MAX_LIB ? tr("lib.headOver", { max: MAX_LIB, n: n - MAX_LIB }) : "");
    if (!library.length) {
      if (issues.length) ask(tr("ask.loadQ", { head }), () => replaceLibrary(res.entries, note, true, fileName, res.memo));
      else replaceLibrary(res.entries, note, true, fileName, res.memo);
      return;
    }
    setConfirmBox({
      msg: tr("lib.replaceOrAdd", { head, n: library.length, name: srName(library.length) }),
      okLabel: tr("lib.replace"), onOk: () => replaceLibrary(res.entries, note, false, fileName, res.memo),
      /* 追加では、パターン集にまだ名前・メモが無いときだけこのファイルのものを結びつける
         (すでにあれば追加先のものを保つ。メモを勝手に書き換えないため) */
      altLabel: tr("lib.append"), onAlt: () => openImportedEntries(res.entries, tr("src.lib"),
        () => { setLibName((nm) => nm || fileName); setLibMemo((m) => m || res.memo); }),
    });
  };
  const importLibrary = (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => openLibraryText(reader.result, f.name);
    reader.onerror = () => warn(tr("warn.readFail"));
    reader.readAsText(f);
    e.target.value = "";
  };
  /* 色数フィールドは多色なのに、選針データがパス展開として成り立たず2色(1パス)で読んだパターンの知らせ */
  const fallbackNote = (fb) => tr("fallback", { n: fb.length, p: fb[0].passFallback });
  /* U-BOXメモリカードのバイナリ読み込み(テキストではなくArrayBufferとして読む) */
  const importUBox = (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = parseUBox(reader.result);
      if (!res.magic) { say(tr("say.notUbox")); return; }
      if (!res.entries.length) { say(tr("say.uboxEmpty")); return; }
      /* 収録パターンすべてに、カードのファイル名をタグとして付ける(rev.78) */
      const tag = fileNameTag(f.name);
      openImportedEntries(res.entries.map((x) => withFileTag(x, tag)), tr("src.ubox"));
      const mc = res.entries.find((x) => x.colors > 1);
      if (res.entries.length === 1 && mc) setTimeout(() => say(tr("say.loadedMulti", { n: mc.colors, r: mc.r })), 2200);
      if (res.truncated) setTimeout(() => say(tr("say.truncated")), 2700);
      const fb = res.entries.filter((x) => x.passFallback);
      if (fb.length) setTimeout(() => say(fallbackNote(fb)), 3200);
    };
    reader.readAsArrayBuffer(f);
    e.target.value = "";
  };
  /* PC10(パタコン) .DAT の読み込み。複数ファイル選択可。多色(Nパス展開)は色数に従って自動で畳み込む */
  const importPC10 = (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!files.length) return;
    const got = new Array(files.length).fill(null);
    let done = 0, bad = 0, cut = false;
    const finish = () => {
      const list = got.filter(Boolean);
      if (!list.length) { say(tr("say.pc10None")); return; }
      const multi = list.find((x) => x.colors > 1);
      openImportedEntries(list, tr("src.pc10"));
      if (list.length === 1 && multi) setTimeout(() => say(tr("say.loadedMulti", { n: multi.colors, r: multi.r })), 2200);
      if (bad) setTimeout(() => say(tr("say.pc10Bad", { n: bad })), 2700);
      if (cut) setTimeout(() => say(tr("say.truncated")), 3200);
      const fb = list.filter((x) => x.passFallback);
      if (fb.length) setTimeout(() => say(fallbackNote(fb)), 3700);
    };
    files.forEach((f, i) => {
      const reader = new FileReader();
      reader.onload = () => {
        const res = parsePC10(reader.result);
        /* 各パターンに、その .DAT のファイル名(SR00012 など)をタグとして付ける(rev.78) */
        if (!res.magic || !res.entry) bad++; else { got[i] = withFileTag(res.entry, fileNameTag(f.name)); if (res.entry.truncated) cut = true; }
        if (++done === files.length) finish();
      };
      reader.onerror = () => { bad++; if (++done === files.length) finish(); };
      reader.readAsArrayBuffer(f);
    });
  };
  const exportChartPNG = () => {
    /* セルは18px基準。ただしブラウザのcanvas上限(概ね16384px)を超えると toBlob が null を返すため、
       大きなパターン(最大240×1000)では自動で縮める。 */
    const CANVAS_MAX = 16000;
    const cs = clamp(Math.floor(Math.min(CANVAS_MAX / (S + 3), CANVAS_MAX / (R + 3))), 3, 18);
    const L = Math.round(cs * 1.9), T = Math.round(cs * 0.6), B = Math.round(cs * 1.5), Rt = Math.round(cs * 0.6);
    const cv = document.createElement("canvas");
    cv.width = L + S * cs + Rt; cv.height = T + R * cs + B;
    const ctx = cv.getContext("2d");
    ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, cv.width, cv.height);
    for (let r = 0; r < R; r++) for (let c = 0; c < S; c++) {
      ctx.fillStyle = doc.palette[doc.grid[r][c]];
      ctx.fillRect(L + c * cs, T + r * cs, cs, cs);
    }
    ctx.strokeStyle = "rgba(0,0,0,0.25)"; ctx.lineWidth = 1; ctx.beginPath();
    for (let c = 0; c <= S; c++) { ctx.moveTo(L + c * cs + 0.5, T); ctx.lineTo(L + c * cs + 0.5, T + R * cs); }
    for (let r = 0; r <= R; r++) { ctx.moveTo(L, T + r * cs + 0.5); ctx.lineTo(L + S * cs, T + r * cs + 0.5); }
    ctx.stroke();
    ctx.strokeStyle = "rgba(0,0,0,0.75)"; ctx.lineWidth = 1.6; ctx.beginPath();
    for (let c = 0; c <= S; c++) if (c % 5 === 0) { ctx.moveTo(L + c * cs + 0.5, T); ctx.lineTo(L + c * cs + 0.5, T + R * cs); }
    for (let r = 0; r <= R; r++) if ((R - r) % 5 === 0) { ctx.moveTo(L, T + r * cs + 0.5); ctx.lineTo(L + S * cs, T + r * cs + 0.5); }
    ctx.stroke();
    ctx.fillStyle = "#333"; ctx.font = `${Math.max(6, Math.round(cs * 0.56))}px sans-serif`;
    ctx.textAlign = "right"; ctx.textBaseline = "middle";
    for (let r = 0; r < R; r++) { const n = R - r; if (n === 1 || n % 5 === 0) ctx.fillText(String(n), L - Math.round(cs * 0.25), T + r * cs + cs / 2); }
    ctx.textAlign = "center"; ctx.textBaseline = "top";
    for (let c = 0; c < S; c++) { const n = c + 1; if (n === 1 || n % 5 === 0) ctx.fillText(String(n), L + c * cs + cs / 2, T + R * cs + Math.round(cs * 0.35)); }
    cv.toBlob((b) => b ? downloadBlob(b, "knit-chart.png") : say(tr("say.pngTooBig")));
  };
  const exportMachinePNG = () => {
    const cv = document.createElement("canvas");
    cv.width = S; cv.height = R;
    const ctx = cv.getContext("2d");
    for (let r = 0; r < R; r++) for (let c = 0; c < S; c++) {
      ctx.fillStyle = doc.palette[doc.grid[r][c]];
      ctx.fillRect(c, r, 1, 1);
    }
    cv.toBlob((b) => b ? downloadBlob(b, `knit-machine-${S}x${R}.png`) : say(tr("say.pngFail")));
    say(tr("say.pngMachine"));
  };

  /* ============================== キーボード ============================== */
  useEffect(() => {
    const onKey = (e) => {
      const tag = (e.target.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z") { e.preventDefault(); e.shiftKey ? redo() : undo(); }
      else if (mod && e.key.toLowerCase() === "y") { e.preventDefault(); redo(); }
      else if (!editMode) { return; } /* 表示モードでは以降の編集系ショートカットを無効化 */
      else if (mod && e.key.toLowerCase() === "c") { e.preventDefault(); doCopy(); }
      else if (mod && e.key.toLowerCase() === "x") { e.preventDefault(); doCut(); }
      else if (mod && e.key.toLowerCase() === "v") { e.preventDefault(); doPaste(); }
      else if (mod && e.key.toLowerCase() === "a") { e.preventDefault(); selectAll(); }
      else if (e.key === "Delete" || e.key === "Backspace") { if (selection) { e.preventDefault(); doDelete(); } }
      else if (e.key === "Escape") { if (gridMenu) setGridMenu(null); else if (ghost) cancelGhost(); else setSelection(null); }
      else if (selection && !ghost) {
        if (e.key === "h") doFlipSel("h");
        else if (e.key === "v") doFlipSel("v");
        else if (e.key === "r") doRotSel();
      } else if (ghost) {
        if (e.key === "h") ghostTransform(flipCellsH);
        else if (e.key === "v") ghostTransform(flipCellsV);
        else if (e.key === "r") ghostTransform(rotCellsCW);
        /* 配置中の Enter は確定だけを行う。直前に押したボタンにフォーカスが残っていると、既定の動作で
           そのボタンも押されてしまう(→+ を押してから Enter で1目余分に増えるなど)ので、既定の動作を止める */
        else if (e.key === "Enter") { e.preventDefault(); confirmGhost(); }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo, redo, doCopy, doCut, doPaste, selectAll, selection, ghost, gridMenu, editMode, doDelete, doFlipSel, doRotSel, ghostTransform, confirmGhost, cancelGhost]);

  /* ============================== palette drag / long-press ============================== */
  const gridPaneRef = useRef(null);
  const palDragStart = (e) => {
    if (e.target.closest("button")) return;
    const pane = gridPaneRef.current.getBoundingClientRect();
    const panel = e.currentTarget.parentElement.getBoundingClientRect();
    const ox = e.clientX - panel.left, oy = e.clientY - panel.top;
    const move = (ev) => setPalPos({
      x: clamp(ev.clientX - pane.left - ox, 0, pane.width - 70),
      y: clamp(ev.clientY - pane.top - oy, 0, pane.height - 40),
    });
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  /* 選択・配置パレットのドラッグ移動 */
  const editBarDragStart = (e) => {
    if (e.target.closest("button")) return;
    const pane = gridPaneRef.current.getBoundingClientRect();
    const panel = e.currentTarget.parentElement.getBoundingClientRect();
    const ox = e.clientX - panel.left, oy = e.clientY - panel.top;
    const move = (ev) => setEditBarPos({
      x: clamp(ev.clientX - pane.left - ox, 0, pane.width - 70),
      y: clamp(ev.clientY - pane.top - oy, 0, pane.height - 40),
    });
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  /* プレビューウィンドウのドラッグ移動 */
  const pvDragStart = (e) => {
    if (e.target.closest("button")) return;
    const pane = gridPaneRef.current.getBoundingClientRect();
    const panel = e.currentTarget.parentElement.getBoundingClientRect();
    const ox = e.clientX - panel.left, oy = e.clientY - panel.top;
    const move = (ev) => setPvBox((b) => ({
      ...b,
      x: clamp(ev.clientX - pane.left - ox, 0, pane.width - 90),
      y: clamp(ev.clientY - pane.top - oy, 0, pane.height - 36),
    }));
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  /* プレビューウィンドウのリサイズ(右下ハンドル) */
  const pvResizeStart = (e) => {
    e.preventDefault(); e.stopPropagation();
    const sx = e.clientX, sy = e.clientY;
    const sw = pvBox.w, sh = pvBox.h;
    const pane = gridPaneRef.current.getBoundingClientRect();
    const move = (ev) => setPvBox((b) => ({
      ...b,
      w: clamp(sw + ev.clientX - sx, 170, pane.width - b.x - 4),
      h: clamp(sh + ev.clientY - sy, 150, pane.height - b.y - 4),
    }));
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  /* パターン集ピッカーのドラッグ移動(プレビュー窓と同方式) */
  const pickerDragStart = (e) => {
    if (e.target.closest("button")) return;
    const pane = gridPaneRef.current.getBoundingClientRect();
    const panel = e.currentTarget.parentElement.getBoundingClientRect();
    const ox = e.clientX - panel.left, oy = e.clientY - panel.top;
    const move = (ev) => setPickerBox((b) => ({
      ...b,
      x: clamp(ev.clientX - pane.left - ox, 0, pane.width - 90),
      y: clamp(ev.clientY - pane.top - oy, 0, pane.height - 36),
    }));
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  /* パターン集ピッカーのリサイズ(右下ハンドル) */
  const pickerResizeStart = (e) => {
    e.preventDefault(); e.stopPropagation();
    const sx = e.clientX, sy = e.clientY;
    const sw = pickerBox.w, sh = pickerBox.h;
    const pane = gridPaneRef.current.getBoundingClientRect();
    const move = (ev) => setPickerBox((b) => ({
      ...b,
      w: clamp(sw + ev.clientX - sx, 220, pane.width - b.x - 4),
      h: clamp(sh + ev.clientY - sy, 180, pane.height - b.y - 4),
    }));
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const lpTimer = useRef(null), lpFired = useRef(false);
  /* スウォッチの長押し: その色番号を選び、パレット下部のカラー変更バーを開く。
     一括置換と地色戻しはバーの中のボタンから行う(右クリックでは従来のメニューも出る)。 */
  const openColorBar = (i) => {
    /* 色数の外の番号は選べない(短タップと同じ扱い)。選んでも選択が色数の上限へ戻されるため、
       バーの見出しと押したスウォッチが食い違ってしまう。 */
    if (i > clamp(doc.colors || 1, 1, MAX_COLOR_NO)) { say(tr("say.colorOff", { i, c: i + 1 })); return; }
    setSelColor(i); setPalMin(false); setColorBarOpen(true); setSwatchMenu(null); endColorSession();
    setTimeout(() => { try { colorInputRef.current && colorInputRef.current.focus(); } catch (_) {} }, 0);
  };
  /* 長押しの判定はペン・指・マウスで同じにする。
     ・押した瞬間にポインタをキャプチャし、押したまま少しぶれてスウォッチの外へ出ても取り消さない。
       取り消すのは 10px を超えて動いたときだけ(マウスはホバーで外れたときも取り消す)。
     ・ペン・指でブラウザや OS がジェスチャとして横取りした(pointercancel)ときも、動いていなければ長押しを続ける。
     ・ペン・指の長押しで OS が右クリック(contextmenu)を出したときは、メニューではなく長押しと同じくカラー変更バーを開く。
     以前はペンで長押しすると、ペン先のぶれで pointerleave が起きたり、ペンのジェスチャで pointercancel → pointerleave が
     起きたりして長押しが取り消され、カラー変更バーが開かなかった(指はブラウザが暗黙にキャプチャするので起きなかった)。 */
  const lpInfo = useRef(null);                     // {i, x, y, type, t} 直前に押したスウォッチ
  const startLP = (i) => (e) => {
    lpFired.current = false;
    clearTimeout(lpTimer.current);
    lpInfo.current = { i, x: e.clientX, y: e.clientY, type: e.pointerType || "mouse", t: Date.now() };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch (_) {}
    lpTimer.current = setTimeout(() => { lpTimer.current = null; lpFired.current = true; openColorBar(i); }, LONGPRESS_MS);
  };
  const clearLP = () => { clearTimeout(lpTimer.current); lpTimer.current = null; };
  const moveLP = (e) => {
    const st = lpInfo.current;
    if (st && lpTimer.current && Math.hypot(e.clientX - st.x, e.clientY - st.y) > 10) clearLP();
  };
  const leaveLP = (e) => { if ((e.pointerType || "mouse") === "mouse") clearLP(); };
  /* ペン・指の長押しから来た contextmenu か(直前にこのスウォッチをペン・指で押している) */
  const lpContext = (i) => {
    const st = lpInfo.current;
    return !!st && st.i === i && st.type !== "mouse" && Date.now() - st.t < 3000;
  };
  /* カラー変更バーの「適用」(テキスト入力の Enter も同じ)。色が確定したらバーを閉じる。
     不正な値のときは setSlotColor が false を返すので、直せるよう開いたままにする。 */
  const applyHex = () => {
    if (!setSlotColor(selColor, hexDraft, false)) return;
    setHexDraft(normHex(hexDraft));
    endColorSession();
    setColorBarOpen(false);
  };
  const changeTool = (t) => {
    setTool(t);
    if (t !== "select") setSelection(null);
    if (t === "pen") say(tr("say.penHelp"));
  };

  /* 鉛筆ボタン: 表示⇄編集モードのトグル。表示モードに戻るときは編集中の状態を片付ける。
     編集開始時は誤操作防止のため「選択ツール」にし、ペンを選んで初めて描画できるようにする。 */
  const toggleEditMode = () => {
    const next = !editMode;
    if (!next) { setSelection(null); setGhost(null); setDragShape(null); setMenuOpen(false); setGridMenu(null); }
    else { setTool("select"); say(tr("say.editHelp")); }
    setEditMode(next);
  };

  /* M5キャリコンからの切断要求(本体の A+C 長押し、rev.37): 編み機コントロールを閉じ、パターン表示モードへ戻る */
  const onKnitDeviceBye = () => {
    setKnitCtrl(false);
    if (editMode) { setSelection(null); setGhost(null); setDragShape(null); setMenuOpen(false); setGridMenu(null); setEditMode(false); }
    say(tr("say.deviceBye"), 6000);
  };

  /* グリッド右クリック → 段/目の挿入・削除メニュー(編集モードのみ) */
  const onGridContextMenu = (e) => {
    e.preventDefault();
    if (!editMode) return;
    const p = toCell(e);
    const col = clamp(p.x, 0, S - 1);
    const row = clamp(p.y, 0, R - 1);
    setGridMenu({ col, row, x: e.clientX, y: e.clientY });
  };

  const [swapSel, setSwapSel] = useState([0, 1]);
  /* 色の入れ替えはパレットと同じ番号表記(地色/色1..)で、色数の範囲内だけを選ばせる */
  const swapN = clamp(doc.colors || 1, 1, MAX_COLOR_NO);
  const swapA = Math.min(swapSel[0], swapN), swapB = Math.min(swapSel[1], swapN);
  const canUndo = undoRef.current.length > 0;
  const canRedo = redoRef.current.length > 0;
  const checksOn = checks.colors || checks.float;

  /* ============================== render ============================== */
  /* 選択・配置の操作パレット。絶対配置の浮動ウィンドウなので、開閉しても選択の有無でも
     図案の位置は動かない。使えない操作は disabled にして淡く見せ、状態も見出しに出す。
     ツールバーの切り抜きアイコンで表示・非表示を切り替えられ、選択やゴーストが現れたときは
     必要になるので自動で開く。タイトル帯のドラッグで移動、□ で折りたたみ。 */
  const selOn = !!(selection && !ghost);
  const ghostOn = !!ghost;
  const editPalette = (
    <div className="absolute z-20 rounded-lg shadow-xl"
      style={{ ...(editBarPos ? { left: editBarPos.x, top: editBarPos.y } : (isNarrow ? { left: 12, top: 12 } : { left: 12, bottom: 12 })),
               background: "#262b34", border: "1px solid #3a4150", width: editBarMin ? 128 : 208 }}>
      <div className="flex items-center justify-between px-2 py-1 rounded-t-lg cursor-move" style={{ background: "#2f3542", touchAction: "none" }} onPointerDown={editBarDragStart}>
        <span className="text-xs font-medium whitespace-nowrap" style={{ color: "#c8cdd6" }}>{tr("pal.selPlace")}</span>
        <div className="flex items-center">
          <button onClick={() => setEditBarMin((m) => !m)} className="p-1 rounded hover:bg-slate-600" style={{ color: "#9aa2b0" }} title={tr(editBarMin ? "ui.expand" : "ui.collapse")}>
            {editBarMin ? <Maximize2 size={12} /> : <Minimize2 size={12} />}
          </button>
          <button onClick={() => setEditBarOpen(false)} className="p-1 rounded hover:bg-slate-600" style={{ color: "#9aa2b0" }} title={tr("pal.closeTip")}>
            <X size={12} />
          </button>
        </div>
      </div>
      {!editBarMin && (
        <div className="p-2 flex flex-col gap-1.5">
          {/* ---- 選択範囲の操作 ---- */}
          <div className="text-xs px-0.5 whitespace-nowrap" style={{ color: selOn ? "#f5a623" : "#77808f" }}>
            {selOn ? tr("pal.sel", { w: selection.w, h: selection.h }) : tr("pal.noSel")}
          </div>
          <div className="grid grid-cols-5 gap-1" style={{ opacity: selOn ? 1 : 0.5 }}>
            <TB onClick={doCopy} disabled={!selOn} title={tr("ui.copy")}><Copy size={14} /></TB>
            <TB onClick={doCut} disabled={!selOn} title={tr("ui.cut")}><Scissors size={14} /></TB>
            <TB onClick={doPaste} disabled={!selOn || !clipboard} title={tr("ui.paste")}><ClipboardPaste size={14} /></TB>
            <TB onClick={doFillSel} disabled={!selOn} title={tr("pal.fillSel")}><PaintBucket size={14} /></TB>
            <TB onClick={doDelete} disabled={!selOn} title={tr("pal.delSel")}><Trash2 size={14} /></TB>
            <TB onClick={() => doFlipSel("h")} disabled={!selOn} title={tr("ui.flipH")}><FlipHorizontal2 size={14} /></TB>
            <TB onClick={() => doFlipSel("v")} disabled={!selOn} title={tr("ui.flipV")}><FlipVertical2 size={14} /></TB>
            <TB onClick={doRotSel} disabled={!selOn} title={tr("ui.rot90")}><RotateCw size={14} /></TB>
            <TB onClick={doTile} disabled={!selOn} title={tr("pal.tile")}><LayoutGrid size={14} /></TB>
            <TB onClick={() => setSelection(null)} disabled={!selOn} title={tr("pal.deselect")}><X size={14} /></TB>
          </div>
          <span className="h-px" style={{ background: "#3a4150" }} />
          {/* ---- 段・目の追加と削除 ----
               選択範囲があればその段/目をまとめて対象にし、無いときは図案の端(段は最上段の上、
               目は右端の右)を1本ぶん対象にする。端側なら既存の段番号・目番号が動かない。
               削除は図案が失われるので必ず確認ダイアログを出す。追加は確認なし(元に戻せる)。 */}
          <div className="text-xs px-0.5 whitespace-nowrap" style={{ color: "#aab1bd" }}>
            {tr("pal.lines")} <span style={{ color: "#77808f" }}>{selOn ? tr("pal.tgtSel") : tr("pal.tgtEdge")}</span>
          </div>
          {/* 段は上・下、目は左・右のどちらに足すかをボタンで選ぶ。選択範囲があればその隣に選択ぶん、無ければ図案の端に1本。
               削除(段−・目−)は従来どおり、選択範囲があればその段・目、無ければ最上段・右端の1本(確認あり) */}
          <div className="grid grid-cols-3 gap-1">
            <TB onClick={() => addLines("up")} disabled={knitBusy || R + (selOn ? selection.h : 1) > MAX_R}
              title={selOn ? tr("pal.addUpSel", { n: selection.h }) : tr("pal.addUp")}>{tr("pal.addUpBtn")}</TB>
            <TB onClick={() => addLines("down")} disabled={knitBusy || R + (selOn ? selection.h : 1) > MAX_R}
              title={selOn ? tr("pal.addDownSel", { n: selection.h }) : tr("pal.addDown")}>{tr("pal.addDownBtn")}</TB>
            <TB onClick={palDelRows} disabled={knitBusy}
              title={selOn ? tr("pal.delRowsSel", { n: selection.h }) : tr("pal.delRow")}>{tr("pal.delRowBtn")}</TB>
            <TB onClick={() => addLines("left")} disabled={knitBusy || S + (selOn ? selection.w : 1) > MAX_S}
              title={selOn ? tr("pal.addLeftSel", { n: selection.w }) : tr("pal.addLeft")}>{tr("pal.addLeftBtn")}</TB>
            <TB onClick={() => addLines("right")} disabled={knitBusy || S + (selOn ? selection.w : 1) > MAX_S}
              title={selOn ? tr("pal.addRightSel", { n: selection.w }) : tr("pal.addRight")}>{tr("pal.addRightBtn")}</TB>
            <TB onClick={palDelCols} disabled={knitBusy}
              title={selOn ? tr("pal.delStsSel", { n: selection.w }) : tr("pal.delSt")}>{tr("pal.delStBtn")}</TB>
          </div>
          <span className="h-px" style={{ background: "#3a4150" }} />
          {/* ---- 貼り付け(ゴースト)の操作 ---- */}
          <div className="text-xs px-0.5 whitespace-nowrap" style={{ color: ghostOn ? "#38bdf8" : "#77808f" }}>
            {ghostOn ? tr("pal.placing") : tr("pal.noPlace")}
          </div>
          {/* はみ出し量(確定すると、このぶん目数・段数を広げるか尋ねる) */}
          {ghostOn && (ghost.x + ghost.w > S || ghost.y < 0) && (
            <div className="text-xs px-0.5" style={{ color: "#f5a623", lineHeight: 1.4 }}>
              {tr("pal.over", { x: [ghost.x + ghost.w > S && tr("pal.overSts", { n: ghost.x + ghost.w - S }), ghost.y < 0 && tr("pal.overRows", { n: -ghost.y })].filter(Boolean).join(tr("sep.list")) })}
            </div>
          )}
          <div className="grid grid-cols-3 gap-1" style={{ opacity: ghostOn ? 1 : 0.5 }}>
            <TB onClick={() => ghostTransform(flipCellsH)} disabled={!ghostOn} title={tr("ui.flipH")}><FlipHorizontal2 size={14} /></TB>
            <TB onClick={() => ghostTransform(flipCellsV)} disabled={!ghostOn} title={tr("ui.flipV")}><FlipVertical2 size={14} /></TB>
            <TB onClick={() => ghostTransform(rotCellsCW)} disabled={!ghostOn} title={tr("ui.rot90")}><RotateCw size={14} /></TB>
          </div>
          <div className="grid grid-cols-2 gap-1" style={{ opacity: ghostOn ? 1 : 0.5 }}>
            <button onClick={confirmGhost} disabled={!ghostOn} className="h-8 px-2 rounded-md flex items-center justify-center gap-1 text-xs font-medium disabled:opacity-40" style={{ background: "#34c07a", color: "#10241a" }}><Check size={14} />{tr("pal.place")}</button>
            <button onClick={cancelGhost} disabled={!ghostOn} className="h-8 px-2 rounded-md flex items-center justify-center gap-1 text-xs disabled:opacity-40" style={{ background: "#333a46", color: "#c8cdd6" }}><X size={14} />{tr("pal.cancel")}</button>
          </div>
        </div>
      )}
    </div>
  );

  /* モバイルの「全体プレビュー」タブ用ペイン */
  const previewPane = (
    <div className="flex-1 flex flex-col min-h-0 min-w-0" style={{ background: "#14161c" }}>
      <div className="flex items-center gap-1 px-2 py-1.5 shrink-0 flex-wrap">
        <TB active={previewKnit} onClick={() => setPreviewKnit((v) => !v)} title={tr("pv.knitTip")}>{tr("pv.knit")}</TB>
        <TB active={previewRepeat} onClick={() => setPreviewRepeat((v) => !v)} title={tr("pv.repeatTip")}>3×3</TB>
        <div className="flex-1" />
        <span className="text-xs" style={{ color: "#5f6775" }}>{tr("fmt.size", { s: S, r: R })}</span>
      </div>
      <div ref={previewWrapRef} className="flex-1 min-h-0 flex items-center justify-center overflow-hidden p-2">
        <canvas ref={previewCanvasRef} style={{ borderRadius: 4, boxShadow: "0 2px 16px rgba(0,0,0,.5)" }} />
      </div>
    </div>
  );

  /* パターン集に結びついたファイル名の帯。パターン集ウィンドウ(PC・スマホ)とメニューの一覧の上部に出す。
     メモがあればファイル名の下に続けて出し、長いときはこの枠の中で縦にスクロールさせる
     (窓の高さを食わないよう、見える高さは4行ぶんまでにしている)。 */
  const libNameBar = (px) => (libName || libMemo) ? (
    <div className="shrink-0" style={{ background: "#232833", borderBottom: "1px solid #333a46" }}>
      {libName && (
        <div className={`flex items-center gap-1.5 ${px} py-1 text-xs`} style={{ color: "#d7dbe2" }} title={tr("lib.fileTip", { name: libName })}>
          <FileText size={12} style={{ color: "#f5a623", flexShrink: 0 }} />
          <span className="truncate">{libName}</span>
        </div>
      )}
      {libMemo && (
        <div className={`flex items-start gap-1.5 ${px} pb-1 text-xs`} style={{ color: "#a9b1bf" }} title={tr("lib.memoTip")}>
          <StickyNote size={12} style={{ color: "#8b93a1", flexShrink: 0, marginTop: 2 }} />
          <div className="flex-1 min-w-0 overflow-y-auto whitespace-pre-wrap break-words"
            style={{ maxHeight: "4.8em", lineHeight: 1.6, overscrollBehavior: "contain" }}>{libMemo}</div>
        </div>
      )}
    </div>
  ) : null;
  /* タグの札(パターン集ウィンドウ・タグ編集ダイアログで共用)。on は検索語・入力に入っている印 */
  const tagChip = (t, on, onClick, title, n, disabled) => (
    <button key={tagKey(t)} onClick={onClick} disabled={disabled} title={title}
      className="px-1.5 rounded whitespace-nowrap disabled:opacity-40"
      style={{ fontSize: 11, lineHeight: "18px", background: on ? "#f5a623" : "#2f3542", color: on ? "#20242c" : "#c8cdd6", border: "1px solid " + (on ? "#f5a623" : "#3a4150") }}>
      #{t}{n != null && <span style={{ opacity: 0.6, marginLeft: 3 }}>{n}</span>}
    </button>
  );
  /* ダイアログで入力したタグの札(タグ編集・まとめてタグで共用。rev.77)。札を押すとその場で名前を変える欄になり
     (Enter・欄の外を押すと決定、Esc でやめる。空にすると外す)、× でそのタグを外す。
     どの操作もダイアログの入力欄の文字列(box.text)を書き換える。setBox は setTagBox か setBulkBox */
  const chipOps = (setBox) => ({
    remove: (k) => setBox((b) => { const ts = libNormTags(b.text); ts.splice(k, 1); return { ...b, text: ts.map((t) => "#" + t).join(" "), edit: null }; }),
    begin: (k, t) => setBox((b) => ({ ...b, edit: { k, v: t } })),
    change: (v) => setBox((b) => (b.edit ? { ...b, edit: { ...b.edit, v: v.slice(0, 60) } } : b)),
    cancel: () => setBox((b) => ({ ...b, edit: null })),
    commit: () => setBox((b) => {
      if (!b || !b.edit) return b;                 // Enter のあとの blur などで2回来ても1回だけ
      const ts = libNormTags(b.text);
      ts.splice(b.edit.k, 1, ...libNormTags(b.edit.v));
      return { ...b, text: libNormTags(ts).map((t) => "#" + t).join(" "), edit: null };
    }),
    clear: () => setBox((b) => ({ ...b, text: "", edit: null })),
  });
  const tagEditChips = (box, setBox, tags) => {
    const op = chipOps(setBox), ed = box.edit;
    if (!tags.length) return <span className="text-xs" style={{ color: "#77808f" }}>{tr("tag.none")}</span>;
    return tags.map((t, k) => (ed && ed.k === k ? (
      <input key={"edit-" + k} autoFocus value={ed.v} spellCheck={false} aria-label={tr("tag.renameTip")}
        onChange={(ev) => op.change(ev.target.value)}
        onKeyDown={(ev) => {
          if (ev.key === "Enter" && !ev.nativeEvent.isComposing && ev.keyCode !== 229) { ev.preventDefault(); ev.stopPropagation(); op.commit(); }
          else if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); op.cancel(); }
        }}
        onBlur={op.commit}
        style={{ width: Math.max(4, Array.from(ed.v).length + 2) + "em", maxWidth: "100%", height: 22, padding: "0 6px", borderRadius: 4,
          background: "#1f242c", border: "1px solid #f5a623", color: "#e6e9ee", fontSize: isNarrow ? 16 : 12, outline: "none" }} />
    ) : (
      <span key={tagKey(t)} className="flex items-center rounded overflow-hidden" style={{ background: "#f5a623", color: "#20242c", fontSize: 11, lineHeight: "20px" }}>
        <button onClick={() => op.begin(k, t)} className="px-1.5 whitespace-nowrap" title={tr("tag.renameTip")}>#{t}</button>
        <button onClick={() => op.remove(k)} className="px-1 flex items-center" style={{ height: 20, borderLeft: "1px solid rgba(0,0,0,.25)" }}
          title={tr("tag.removeTip", { t })} aria-label={tr("tag.removeTip", { t })}><X size={11} /></button>
      </span>
    )));
  };
  /* パターン集ウィンドウの検索欄とタグの一覧(rev.77)。パターン集が空なら出さない */
  const pickerSearch = library.length > 0 ? (
    <div className="shrink-0 px-2 pt-2" style={{ borderBottom: "1px solid #2a2f38", paddingBottom: 6 }}>
      {/* 1行目: 検索欄と「検索」ボタン。打っただけでは絞り込まず、ボタンか Enter で検索する */}
      <div className="flex items-center gap-1">
        <div className="flex-1 min-w-0 flex items-center gap-1.5 h-8 px-2 rounded" style={{ background: "#1f242c", border: "1px solid " + (libTerms.length ? "#f5a623" : "#3a4150") }} title={tr("lib.searchTip")}>
          <input type="text" enterKeyHint="search" value={libDraft} spellCheck={false} placeholder={tr("lib.searchPh")} aria-label={tr("lib.searchPh")}
            onChange={(ev) => setLibDraft(ev.target.value.slice(0, 200))}
            onKeyDown={(ev) => {
              if (ev.key === "Enter" && !ev.nativeEvent.isComposing && ev.keyCode !== 229) { ev.preventDefault(); runLibSearch(); }
              else if (ev.key === "Escape" && (libDraft || libQuery)) { ev.preventDefault(); clearLibSearch(); }
            }}
            className="flex-1 min-w-0"
            style={{ background: "transparent", border: "none", outline: "none", color: "#e6e9ee", fontSize: isNarrow ? 16 : 12 }} />
          {(libDraft || libQuery) && (
            <button onClick={clearLibSearch} className="p-0.5 rounded hover:bg-slate-600" style={{ color: "#9aa2b0" }} title={tr("lib.searchClear")}><X size={12} /></button>
          )}
        </div>
        <button onClick={runLibSearch} title={tr("lib.searchRunTip")} aria-label={tr("lib.searchRun")}
          className="h-8 px-2 rounded flex items-center gap-1 text-xs font-medium shrink-0"
          style={libPending ? { background: "#f5a623", color: "#20242c" } : { background: "#333a46", color: "#c8cdd6" }}>
          <Search size={14} />{tr("lib.searchRun")}
        </button>
      </div>
      {/* 2行目: あいまい検索の切り替え・件数・表示中のパターンにまとめてタグ */}
      <div className="flex items-center gap-2 mt-1.5 text-xs" style={{ color: "#9aa2b0" }}>
        <label className="flex items-center gap-1 shrink-0" title={tr("lib.fuzzyTip")} style={{ cursor: "pointer" }}>
          <input type="checkbox" checked={libFuzzy} onChange={(ev) => setLibFuzzy(ev.target.checked)} style={{ accentColor: "#f5a623" }} />
          {tr("lib.fuzzy")}
        </label>
        {libTerms.length > 0 && (
          <span className="tabular-nums truncate" style={{ color: libShown.length ? "#f5a623" : "#f87171" }}>
            {tr("lib.hitN", { h: libShown.length, n: library.length })}{libRes.fuzzy.size > 0 && tr("lib.hitFuzzy", { n: libRes.fuzzy.size })}
          </span>
        )}
        <div className="flex-1" />
        <button onClick={openBulkTags} disabled={!libShown.length}
          className="h-6 px-2 rounded flex items-center gap-1 shrink-0 hover:bg-slate-600 disabled:opacity-40"
          style={{ color: "#c8cdd6", border: "1px solid #4a5262" }} title={tr("lib.bulkTip", { n: libShown.length })}>
          <Tag size={11} />{tr("lib.bulkBtn", { n: libShown.length })}
        </button>
      </div>
      {libTags.length > 0 && (
        <div className="flex flex-wrap gap-1 mt-1.5 overflow-y-auto" style={{ maxHeight: 44, overscrollBehavior: "contain" }} title={tr("lib.allTagsTip")}>
          {libTags.map((x) => tagChip(x.t, tagInQuery(x.t), () => toggleTagFilter(x.t), tr("lib.tagFilterTip"), x.n))}
        </div>
      )}
    </div>
  ) : null;
  /* パターン集ピッカーの中身(サムネイル一覧)。デスクトップの窓とモバイルのモーダルで共用。
     検索語があれば合うものだけを出す(番号・削除などは元の位置 i のまま) */
  const pickerBody = (<>
    {pickerSearch}
    <div className="flex-1 min-h-0 overflow-auto p-2" style={{ display: "grid", gap: 8, alignContent: "start" }}>
      {library.length === 0 ? (
        <div className="text-xs text-center px-4 py-8" style={{ color: "#77808f", lineHeight: 1.7 }}>
          {tr("lib.empty1")}<br />{tr("lib.empty2")}
        </div>
      ) : libShown.length === 0 ? (
        <div className="text-xs text-center px-4 py-8" style={{ color: "#77808f", lineHeight: 1.7 }}>
          {tr("lib.noHit")}
        </div>
      ) : (
        libShown.map((i) => {
          const e = library[i];
          const isNew = pickerNew && i >= pickerNew.from && i < pickerNew.to;
          return (
            <div key={i} className="flex items-center gap-2 p-2 rounded" style={{ background: "#232833", border: isNew ? "1px solid #f5a623" : "1px solid #333a46" }}>
              <div className="shrink-0 flex items-center justify-center" style={{ width: 80, height: 80, background: "#151a21", borderRadius: 4, overflow: "hidden" }}>
                <SRThumb entry={e} max={76} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-xs font-medium truncate" style={{ color: "#e6e9ee" }}>{srName(i)}{isNew && <span style={{ color: "#f5a623" }}>{tr("lib.new")}</span>}
                  {libRes.fuzzy.has(i) && <span title={tr("lib.fuzzyHitTip")} style={{ color: "#8b93a1", fontWeight: 400, marginLeft: 6 }}>≈ {tr("lib.fuzzyHit")}</span>}</div>
                <div className="text-xs mt-0.5" style={{ color: "#8a92a0" }}>{tr("fmt.size", { s: e.s, r: e.r })}</div>
                {/* タグ(押すとそのタグで絞り込む)と編集ボタン。タグは図案ではないので転送中・編集モードでも編集できる */}
                <div className="flex flex-wrap items-center gap-1 mt-1">
                  {(e.tags || []).map((t) => tagChip(t, tagInQuery(t), () => toggleTagFilter(t), tr("lib.tagFilterTip")))}
                  <button onClick={() => openTagEdit(i)} className="px-1.5 rounded flex items-center gap-1 hover:bg-slate-600"
                    style={{ fontSize: 11, lineHeight: "18px", color: "#9aa2b0", border: "1px dashed #4a5262" }} title={tr("lib.tagEditTip")}>
                    <Tag size={11} />{!(e.tags && e.tags.length) && tr("lib.tagAdd")}
                  </button>
                </div>
              </div>
              <div className="flex flex-col gap-1 shrink-0">
                {/* 編集モードでは「読込」を「コピー」にし(図案の上に配置して貼る)、DAT と削除は使えなくする */}
                <button
                  disabled={knitBusy}
                  onClick={() => { if (editMode) copyEntryToGhost(e, srName(i)); else loadEntry(e, srName(i)); if (isNarrow) setPickerOpen(false); }}
                  className="h-8 px-3 rounded text-xs font-medium disabled:opacity-40"
                  title={knitBusy ? (editMode ? tr("lib.noCopyBusy") : tr("lib.noLoadBusy"))
                    : (editMode ? tr("lib.copyTip") : tr("lib.openTip"))}
                  style={{ background: "#f5a623", color: "#20242c" }}
                >{editMode ? tr("ui.copy") : tr("lib.open")}</button>
                <button
                  disabled={editMode}
                  onClick={() => exportPC10Single(e)}
                  className="h-7 px-3 rounded text-xs disabled:opacity-40"
                  style={{ background: "#333a46", color: "#c8cdd6" }}
                  title={editMode ? tr("lib.noEdit") : tr("lib.datTip")}
                >DAT</button>
                <button
                  disabled={editMode}
                  onClick={() => deleteEntry(i)}
                  className="h-7 px-3 rounded text-xs disabled:opacity-40"
                  style={{ background: "#333a46", color: "#f87171" }}
                  title={editMode ? tr("lib.noEdit") : tr("lib.delTip")}
                >{tr("ui.delete")}</button>
              </div>
            </div>
          );
        })
      )}
    </div>
  </>);

  const editPane = (
    <div ref={gridPaneRef} className="flex-1 flex flex-col min-w-0 min-h-0 relative">
      <div className="flex-1 min-h-0 relative">
        <div ref={scrollRef} className="absolute inset-0 overflow-auto" style={{ background: PANE_BG }}>
          {/* 配置中は下に画面1枚ぶんの余白を足す。上の配置余白が増えたとき、必ずスクロールで打ち消して
               図案を画面上の同じ位置に保てるようにするため(スクロールできる量が足りないと図案が下へずれる) */}
          <div className="inline-block" style={{ padding: PAD, paddingBottom: ghost ? PAD + (scrollRef.current ? scrollRef.current.clientHeight : 0) : PAD }}>
            {/* 制御ビットのマス目の真上。どの層(地色/各パス)にマークを付けるかを選ぶ */}
            {editMode && (
              /* 横スクロールしても左の固定ペイン(制御マス)の真上に残るよう、左端に貼り付ける */
              /* 縦横どちらへスクロールしても、制御マスの真上に残す(長い図案で画面外へ流れないように) */
              <div style={{ paddingLeft: IDXW, marginBottom: 2, position: "sticky", top: 0, left: PAD, width: "fit-content", zIndex: 3, background: PANE_BG, paddingBottom: 2, borderRadius: 4 }}>
                {/* 2色は色1パスだけなので無効(固定)。多色は色1パス〜色(n−1)パス(最終の地色パスは出さない) */}
                <select
                  value={ctrlSel}
                  onChange={(e) => setCtrlTarget(+e.target.value)}
                  disabled={ctrlPassN < 2}
                  title={ctrlPassN < 2
                    ? tr("ctrl.tip1")
                    : tr("ctrl.tipN", { m: ctrlMaxPass, p: ctrlPassN })}
                  className="h-6 rounded text-xs"
                  style={{ width: CTRLN * cell, minWidth: 116, background: padPalette(doc.palette)[passColorNo(ctrlSel, ctrlPassN)], border: "1px solid #333a46", color: fgOn(padPalette(doc.palette)[passColorNo(ctrlSel, ctrlPassN)]), opacity: 1 }}>
                  {Array.from({ length: ctrlMaxPass }, (_, i) => {
                    const pno = i + 1, ci = passColorNo(pno, ctrlPassN);
                    const bg = padPalette(doc.palette)[ci];
                    return (
                      <option key={i} value={pno} style={{ background: bg, color: fgOn(bg) }}>
                        {ctrlPassN < 2 ? tr("ctrl.opt1") : tr("ctrl.optN", { c: ci, p: pno })}
                      </option>
                    );
                  })}
                </select>
              </div>
            )}
            <canvas
              ref={gridCanvasRef}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              onContextMenu={onGridContextMenu}
              style={{ touchAction: editMode ? "none" : "pan-x pan-y", display: "block", borderRadius: 6, boxShadow: "0 2px 14px rgba(0,0,0,.45)" }}
            />
          </div>
        </div>
        {/* 横スクロールしても左端に残す: 段数インデックス + 制御マス + 制御記号 */}
        <canvas ref={leftPaneRef} className="absolute left-0 top-0 pointer-events-none"
          style={{ display: "none", boxShadow: "10px 0 12px -10px rgba(0,0,0,.75)" }} />
        {/* 縦スクロールしても上端に残す: 目数インデックス + 制御ビット凡例 */}
        <canvas ref={topPaneRef} className="absolute left-0 top-0 pointer-events-none"
          style={{ display: "none", boxShadow: "0 10px 12px -10px rgba(0,0,0,.75)" }} />
        {/* 左上の角(縦横ともスクロール中に必要) */}
        <canvas ref={cornerPaneRef} className="absolute left-0 top-0 pointer-events-none"
          style={{ display: "none", boxShadow: "10px 10px 12px -10px rgba(0,0,0,.75)" }} />
      </div>
      {/* フローティングプレビュー(デスクトップのみ) */}
      {!isNarrow && pvOpen && (
        <div className="absolute z-20 rounded-lg shadow-xl flex flex-col overflow-hidden" style={{ left: pvBox.x, top: pvBox.y, width: pvBox.w, height: pvMin ? "auto" : pvBox.h, background: "#1a1e26", border: "1px solid #3a4150" }}>
          <div className="flex items-center justify-between pl-2 pr-1 py-1 cursor-move shrink-0" style={{ background: "#2f3542", touchAction: "none" }} onPointerDown={pvDragStart}>
            <span className="text-xs font-medium whitespace-nowrap" style={{ color: "#c8cdd6" }}>{tr("pv.title")}</span>
            <div className="flex items-center shrink-0">
              <button onClick={() => setPvMin((m) => !m)} className="p-1 rounded hover:bg-slate-600" style={{ color: "#9aa2b0" }} title={tr(pvMin ? "ui.expand" : "ui.collapse")}>
                {pvMin ? <Maximize2 size={12} /> : <Minimize2 size={12} />}
              </button>
              <button onClick={() => setPvOpen(false)} className="p-1 rounded hover:bg-slate-600" style={{ color: "#9aa2b0" }} title={tr("pv.closeTip")}>
                <X size={12} />
              </button>
            </div>
          </div>
          {!pvMin && (
            <>
              <div className="flex items-center gap-1 px-1.5 py-1 shrink-0" style={{ borderBottom: "1px solid #2a2f38" }}>
                <TB active={previewKnit} onClick={() => setPreviewKnit((v) => !v)} title={tr("pv.knitTip")}>{tr("pv.knit")}</TB>
                <TB active={previewRepeat} onClick={() => setPreviewRepeat((v) => !v)} title={tr("pv.repeatTip")}>3×3</TB>
                <div className="flex-1" />
                <span className="text-xs pr-1 whitespace-nowrap" style={{ color: "#5f6775" }}>{tr("fmt.sizeTight", { s: S, r: R })}</span>
              </div>
              <div ref={previewWrapRef} className="flex-1 min-h-0 flex items-center justify-center overflow-hidden p-2">
                <canvas ref={previewCanvasRef} style={{ borderRadius: 4, boxShadow: "0 2px 16px rgba(0,0,0,.5)", maxWidth: "100%", maxHeight: "100%" }} />
              </div>
              <div onPointerDown={pvResizeStart} className="absolute" style={{ right: 0, bottom: 0, width: 20, height: 20, cursor: "nwse-resize", touchAction: "none" }} title={tr("ui.resizeTip")}>
                <svg width="20" height="20" style={{ position: "absolute", right: 1, bottom: 1, opacity: 0.55, pointerEvents: "none" }}>
                  <path d="M17 7 L7 17 M17 12 L12 17" stroke="#9aa2b0" strokeWidth="1.5" fill="none" />
                </svg>
              </div>
            </>
          )}
        </div>
      )}
      {/* 選択・配置の操作パレット(編集モードのみ・絶対配置なので図案の位置に影響しない) */}
      {editMode && editBarOpen && editPalette}
      {/* フローティングパレット(編集モードのみ) */}
      {editMode && (
      <div className="absolute z-20 rounded-lg shadow-xl" style={{ ...(palPos ? { left: palPos.x, top: palPos.y } : { right: 12, bottom: 12 }), background: "#262b34", border: "1px solid #3a4150", width: palMin ? 96 : 184 }}>
        <div className="flex items-center justify-between px-2 py-1 rounded-t-lg cursor-move" style={{ background: "#2f3542", touchAction: "none" }} onPointerDown={palDragStart}>
          <span className="text-xs font-medium" style={{ color: "#c8cdd6" }}>{tr("pal.title")}</span>
          <div className="flex items-center gap-1">
            {/* 長押しを知らなくても色を変えられるよう、開閉ボタンを見出しに常設する */}
            {!palMin && (
              <button onClick={() => setColorBarOpen((v) => !v)} className="px-1.5 rounded hover:bg-slate-600"
                title={colorBarOpen ? tr("pal.barHide") : tr("pal.barShow")}
                style={{ fontSize: 10, color: colorBarOpen ? "#f5a623" : "#9aa2b0", border: `1px solid ${colorBarOpen ? "#f5a623" : "#3a4150"}` }}>{tr("pal.colorBtn")}</button>
            )}
            <button onClick={() => setPalMin((m) => !m)} className="p-1 rounded hover:bg-slate-600" style={{ color: "#9aa2b0" }}>
              {palMin ? <Maximize2 size={12} /> : <Minimize2 size={12} />}
            </button>
          </div>
        </div>
        {!palMin && (
          <div className="p-2">
            {/* スロットは地色+色1..色7の8個で固定。色数を超える番号は選べない(色数で増やす)。
                選択中のスロットをもう一度押すとカラーピッカーが開き、任意の色に変えられる。 */}
            <div className="grid grid-cols-4 gap-1.5">
              {padPalette(doc.palette).map((hex, i) => {
                const off = i > clamp(doc.colors || 1, 1, MAX_COLOR_NO);   // 色数の外=まだ使えない色番号
                return (
                <button
                  key={i}
                  onClick={() => {
                    if (lpFired.current) { lpFired.current = false; return; }
                    if (off) { say(tr("say.colorOff", { i, c: i + 1 })); return; }
                    setSelColor(i); endColorSession();
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    /* ペン・指の長押しで OS が出した右クリックは、長押しとして扱う(カラー変更バーを開く) */
                    if (lpContext(i)) { clearLP(); if (!lpFired.current) { lpFired.current = true; openColorBar(i); } return; }
                    setSwatchMenu({ index: i, x: e.clientX, y: e.clientY, mode: "menu" });
                  }}
                  onPointerDown={startLP(i)}
                  onPointerMove={moveLP}
                  onPointerUp={clearLP}
                  onPointerLeave={leaveLP}
                  className="relative h-8 rounded"
                  title={i === 0 ? tr("pal.bgTip") : off ? tr("pal.offTip", { i }) : tr("pal.passTip", { i })}
                  style={{ background: hex, opacity: off ? 0.28 : 1, border: i === 0 ? "1px dashed #7a8290" : "1px solid rgba(0,0,0,.35)", outline: selColor === i ? "2px solid #f5a623" : "none", outlineOffset: 1,
                    /* ペン・指の長押しをブラウザのジェスチャ(スクロール・文字選択・長押しメニュー)に取られないようにする */
                    touchAction: "none", WebkitTouchCallout: "none", WebkitUserSelect: "none", userSelect: "none" }}
                >
                  {selColor === i && <Check size={13} style={{ position: "absolute", inset: 0, margin: "auto", color: luminance(hex) > 0.6 ? "#222" : "#fff" }} />}
                  <span style={{ position: "absolute", right: 2, bottom: 0, fontSize: 9, lineHeight: "10px", color: luminance(hex) > 0.6 ? "rgba(0,0,0,.55)" : "rgba(255,255,255,.7)" }}>{i}</span>
                </button>
                );
              })}
            </div>
            {/* 選択中の色番号の表示色を変えるカラー変更バー。スウォッチ長押しか見出しの「色」で開く。
                画面に出ている入力でしか色は選べない
                (display:none の input[type=color] は .click() してもピッカーが開かない)。 */}
            {colorBarOpen && (
            <div className="mt-2 pt-2" style={{ borderTop: "1px solid #333a46" }}>
              <div className="flex items-center justify-between mb-1" style={{ fontSize: 10, color: "#9aa2b0" }}>
                <span>{tr("pal.colorOf", { c: selColor === 0 ? tr("pal.bg0") : tr("w.colorN", { i: selColor }) })}</span>
                <button onClick={() => setColorBarOpen(false)} className="p-0.5 rounded hover:bg-slate-600" style={{ color: "#9aa2b0" }} title={tr("pal.barClose")}><X size={11} /></button>
              </div>
              <input
                ref={colorInputRef}
                type="color"
                value={padPalette(doc.palette)[selColor] || "#000000"}
                onChange={(e) => setSlotColor(selColor, e.target.value, true)}
                onBlur={endColorSession}
                className="w-full h-8 rounded"
                title={tr("pal.pickerTip")}
                style={{ padding: 0, background: "transparent", border: "1px solid #3a4150", cursor: "pointer" }}
              />
              <div className="mt-1.5 flex gap-1">
                <input
                  type="text"
                  value={hexDraft}
                  spellCheck={false}
                  maxLength={7}
                  placeholder="#RRGGBB"
                  onChange={(e) => setHexDraft(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") applyHex(); }}
                  className="flex-1 min-w-0 h-7 px-1.5 rounded"
                  style={{ fontSize: 11, background: "#1f242c", border: `1px solid ${normHex(hexDraft) ? "#3a4150" : "#a3462f"}`, color: "#e6e9ee" }}
                />
                <button
                  onClick={applyHex}
                  className="h-7 px-2 rounded shrink-0"
                  style={{ fontSize: 11, background: "#f5a623", color: "#1d1d1d" }}
                >{tr("ui.apply")}</button>
              </div>
              {/* 色番号そのものへの操作。長押しメニューに置いていたものをバーの中へ移した */}
              <div className="mt-1.5 grid grid-cols-2 gap-1">
                <button onClick={(e) => setSwatchMenu({ index: selColor, x: e.clientX, y: e.clientY, mode: "replace" })}
                  className="h-7 px-1 rounded" title={tr("pal.replaceTip")}
                  style={{ fontSize: 10, background: "#333a46", color: "#c8cdd6" }}>{tr("pal.replace")}</button>
                <button onClick={() => clearColor(selColor)} disabled={selColor === 0}
                  className="h-7 px-1 rounded disabled:opacity-40" title={selColor === 0 ? tr("pal.clearNoBg") : tr("pal.clearTip")}
                  style={{ fontSize: 10, background: "#333a46", color: "#f0a08a" }}>{tr("pal.clear")}</button>
              </div>
              <div className="mt-1 text-center" style={{ fontSize: 10, color: "#5f6775" }}>{tr("pal.millions")}</div>
            </div>
            )}
            <p className="mt-1 text-center" style={{ fontSize: 10, color: "#77808f" }}>{tr("pal.help")}</p>
          </div>
        )}
      </div>
      )}
      {/* パターン集ピッカー(デスクトップ・フローティング窓)。複数パターン読込時に開く */}
      {!isNarrow && pickerOpen && (
        <div className="absolute z-30 rounded-lg shadow-xl flex flex-col overflow-hidden" style={{ left: pickerBox.x, top: pickerBox.y, width: pickerBox.w, height: pickerBox.h, background: "#1a1e26", border: "1px solid #3a4150" }}>
          <div className="flex items-center justify-between pl-2 pr-1 py-1 cursor-move shrink-0" style={{ background: "#2f3542", touchAction: "none" }} onPointerDown={pickerDragStart}>
            <span className="text-xs font-medium whitespace-nowrap flex items-center gap-1" style={{ color: "#c8cdd6" }}>
              <Library size={12} /> {tr("lib.titleN", { n: library.length })}
            </span>
            <div className="flex items-center">
              <button disabled={libFull} onClick={addToLibrary} className="p-1 rounded hover:bg-slate-600 disabled:opacity-40" style={hintBtn(addHint, ADD_HINT, "#10241a")} title={addTitle}><BookPlus size={12} /></button>
              <button disabled={knitBusy} onClick={() => libInputRef.current.click()} className="p-1 rounded hover:bg-slate-600 disabled:opacity-40" style={{ color: "#9aa2b0" }} title={tr("menu.libLoad")}><FolderOpen size={12} /></button>
              <button onClick={exportLibrary} className="p-1 rounded hover:bg-slate-600" style={hintBtn(saveHint, SAVE_HINT, "#fff")} title={saveTitle}><Save size={12} /></button>
              <button onClick={() => setPickerOpen(false)} className="p-1 rounded hover:bg-slate-600" style={{ color: "#9aa2b0" }} title={tr("lib.closeTip")}>
                <X size={12} />
              </button>
            </div>
          </div>
          {libNameBar("px-2")}
          {pickerBody}
          <div onPointerDown={pickerResizeStart} className="absolute" style={{ right: 0, bottom: 0, width: 20, height: 20, cursor: "nwse-resize", touchAction: "none" }} title={tr("ui.resizeTip")}>
            <svg width="20" height="20" style={{ position: "absolute", right: 1, bottom: 1, opacity: 0.55, pointerEvents: "none" }}>
              <path d="M17 7 L7 17 M17 12 L12 17" stroke="#9aa2b0" strokeWidth="1.5" fill="none" />
            </svg>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="w-full flex flex-col select-none" style={{ height: "100vh", background: "#171a20", color: "#d7dbe2", fontFamily: "system-ui, sans-serif" }}>
      {/* ヘッダー */}
      <header className="flex items-center gap-2 px-3 py-2 border-b overflow-x-auto shrink-0" style={{ borderColor: "#2a2f38" }}>
        {/* アプリ名は白地に黒、その脇の版表示は黒地に白。どの版を開いているかがすぐ分かるようにする */}
        <h1 className="text-sm font-semibold tracking-wide whitespace-nowrap mr-1 flex items-center shrink-0"
          style={{ color: "#111", background: "#fff", borderRadius: 6, padding: "3px 4px 3px 9px" }}>
          <span style={{ color: "#e8801a", marginRight: 4 }}>❋</span>{tr("app.name")}
          <span title={tr("app.verTip", { rev: APP_REV, date: APP_DATE, max: FILE_VERSION })}
            style={{ marginLeft: 8, padding: "1px 7px", fontSize: 11, fontWeight: 600, letterSpacing: 0, color: "#fff", background: "#111", borderRadius: 4 }}>{APP_REV}</span>
        </h1>
        <label className="text-xs whitespace-nowrap" style={{ color: "#8b93a1" }}>{tr("hdr.sts")}</label>
        <input value={sInput} onChange={(e) => setSInput(e.target.value)} onKeyDown={(e) => e.key === "Enter" && applySize()} inputMode="numeric" disabled={!editMode || knitBusy} className="w-14 h-8 rounded px-1 text-sm text-center disabled:opacity-40" style={{ background: "#232833", border: "1px solid #333a46", color: "#e6e9ee" }} />
        <label className="text-xs whitespace-nowrap" style={{ color: "#8b93a1" }}>{tr("hdr.rows")}</label>
        <input value={rInput} onChange={(e) => setRInput(e.target.value)} onKeyDown={(e) => e.key === "Enter" && applySize()} inputMode="numeric" disabled={!editMode || knitBusy} className="w-14 h-8 rounded px-1 text-sm text-center disabled:opacity-40" style={{ background: "#232833", border: "1px solid #333a46", color: "#e6e9ee" }} />
        <label className="text-xs whitespace-nowrap" style={{ color: "#8b93a1" }}>{tr("hdr.colors")}</label>
        <select value={clamp(doc.colors || 1, 1, MAX_COLOR_NO) + 1} onChange={(e) => applyColorCount(+e.target.value)} disabled={!editMode || knitBusy}
          title={tr("hdr.colorsTip")}
          className="h-8 rounded px-1 text-xs disabled:opacity-40" style={{ background: "#232833", border: "1px solid #333a46", color: "#e6e9ee" }}>
          {[2, 3, 4, 5, 6, 7, 8].map((v) => <option key={v} value={v}>{colorCountLabel(v - 1)}</option>)}
        </select>
        {editMode && <select onChange={(e) => { if (!e.target.value) return; const [a, b] = e.target.value.split("x"); applyPreset(+a, +b); e.target.value = ""; }} className="h-8 rounded px-1 text-xs" style={{ background: "#232833", border: "1px solid #333a46", color: "#aab1bd" }}>
          <option value="">{tr("hdr.preset")}</option>
          <option value="24x60">{tr("preset.punch")}</option>
          <option value="40x50">{tr("preset.motif")}</option>
          <option value="60x150">{tr("preset.creative")}</option>
          <option value="200x400">{tr("preset.pc")}</option>
          <option value="240x1000">{tr("preset.max")}</option>
        </select>}
        {/* 適用・新規はプリセットの右に置く(目数・段数・プリセットで決めた値をここで確定する) */}
        {editMode && <button onClick={applySize} disabled={knitBusy} className="h-8 px-3 rounded text-xs font-medium whitespace-nowrap disabled:opacity-40" style={{ background: "#f5a623", color: "#1d1d1d" }}>{tr("ui.apply")}</button>}
        {editMode && <button onClick={startNew} disabled={knitBusy} title={tr("hdr.newTip")} className="h-8 px-3 rounded text-xs font-medium whitespace-nowrap disabled:opacity-40" style={{ background: "#333a46", color: "#c8cdd6", border: "1px solid #444c5c" }}>{tr("hdr.new")}</button>}
        <div className="flex-1" />
        {checksOn && warnCount > 0 && (
          <span className="flex items-center gap-1 text-xs px-2 py-1 rounded whitespace-nowrap" style={{ background: "rgba(220,60,60,.15)", color: "#f28b8b" }}>
            <AlertTriangle size={12} />{tr("hdr.warnRows", { n: warnCount })}
          </span>
        )}
        {/* 表示言語。選んだ言語は次に開いたときも使う */}
        <select value={lang} onChange={(e) => changeLang(e.target.value)} title={tr("app.langTip")} aria-label="Language"
          className="h-8 rounded px-1 text-xs shrink-0" style={{ background: "#232833", border: "1px solid #333a46", color: "#aab1bd" }}>
          {LANGS.map((l) => <option key={l} value={l}>{LANG_NAME[l]}</option>)}
        </select>
      </header>
      {/* ツールバー */}
      <div className="flex items-center gap-1 px-2 py-1.5 border-b overflow-x-auto shrink-0" style={{ borderColor: "#2a2f38", background: editMode ? "#241f14" : "#1b1f26" }}>
        <button onClick={() => setKnitCtrl(true)} title={tr("tb.knitTip")}
          className="flex items-center gap-2 h-10 px-3.5 rounded-lg text-sm font-semibold shrink-0"
          style={{ background: knitCtrl ? "#2f6b4f" : "#173a2b", color: "#8ef0b6", border: "1px solid #2f6b4f" }}>
          <Wifi size={22} strokeWidth={2.4} /><span>{tr("tb.knit")}</span>
        </button>
        <span className="w-px h-6 mx-1 shrink-0" style={{ background: "#3a4150" }} />
        <TB active={editMode} onClick={toggleEditMode} title={editMode ? tr("tb.editOnTip") : tr("tb.editOffTip")}>
          <Pen size={15} /><span className="hidden md:inline">{editMode ? tr("tb.editing") : tr("tb.edit")}</span>
        </TB>
        {editMode ? (
          <>
            {/* 編集モードアイコンとの間に余白を空け、元に戻す/やり直し → セル選択 → ペン の順に並べる */}
            <span className="w-px h-5 mx-2 shrink-0" style={{ background: "#3a4150" }} />
            <TB onClick={undo} disabled={!canUndo || knitBusy} title={tr("ui.undo")}><Undo2 size={15} /></TB>
            <TB onClick={redo} disabled={!canRedo || knitBusy} title={tr("ui.redo")}><Redo2 size={15} /></TB>
            <span className="w-px h-5 mx-0.5 shrink-0" style={{ background: "#3a4150" }} />
            <TB active={tool === "select"} onClick={() => changeTool("select")} title={tr("tb.select")}><BoxSelect size={15} /></TB>
            <TB active={tool === "pen"} onClick={() => changeTool("pen")} title={tr("tb.pen")}><Pen size={15} /></TB>
            <TB active={tool === "fill"} onClick={() => changeTool("fill")} title={tr("tb.fill")}><PaintBucket size={15} /></TB>
            <TB active={tool === "line"} onClick={() => changeTool("line")} title={tr("tb.line")}><Slash size={15} /></TB>
            <TB active={tool === "rect"} onClick={() => changeTool("rect")} title={tr("tb.rect")}><Square size={15} /></TB>
            {tool === "rect" && <TB active={rectFilled} onClick={() => setRectFilled((v) => !v)} title={tr("tb.rectFillTip")}>{tr("tb.rectFill")}</TB>}
            <span className="w-px h-5 mx-0.5 shrink-0" style={{ background: "#3a4150" }} />
            <TB active={mirror} onClick={() => setMirror((v) => !v)} title={tr("tb.mirrorTip")}><FlipHorizontal size={15} /><span className="hidden md:inline">{tr("tb.mirror")}</span></TB>
          </>
        ) : (
          <span className="text-xs px-2 whitespace-nowrap" style={{ color: "#8b93a1" }}>{tr("tb.viewMode")}</span>
        )}
        <span className="w-px h-5 mx-0.5 shrink-0" style={{ background: "#3a4150" }} />
        <TB onClick={() => setCellSize((z) => clamp(z - 3, 6, maxCell))} title={tr("tb.zoomOut")}><ZoomOut size={15} /></TB>
        <span className="text-xs w-8 text-center shrink-0" style={{ color: "#8b93a1" }}>{cell}px</span>
        <TB onClick={() => setCellSize((z) => clamp(z + 3, 6, maxCell))} title={tr("tb.zoomIn")}><ZoomIn size={15} /></TB>
        <div className="flex-1" />
        {/* パターン集: 追加 → 読み込み → 保存 → 表示 の順。全体表示(目)ボタンの左に置く */}
        <TB disabled={libFull} onClick={addToLibrary} title={addTitle} hint={addHint ? [ADD_HINT, "#10241a"] : null}><BookPlus size={15} /></TB>
        <TB disabled={knitBusy} onClick={() => libInputRef.current.click()} title={tr("menu.libLoad")}><FolderOpen size={15} /></TB>
        <TB disabled={!library.length} onClick={exportLibrary} title={saveTitle} hint={saveHint ? [SAVE_HINT, "#fff"] : null}><Save size={15} /></TB>
        {library.length > 0 && <TB active={pickerOpen} onClick={() => setPickerOpen((v) => !v)} title={tr("tb.libWin")}><Library size={15} /></TB>}
        {editMode && <TB active={editBarOpen} onClick={() => setEditBarOpen((v) => !v)} title={tr("tb.selPal")}><Scissors size={15} /></TB>}
        {!isNarrow && <TB active={pvOpen} onClick={() => setPvOpen((v) => !v)} title={tr("tb.preview")}><Eye size={15} /></TB>}
        <TB active={menuOpen} onClick={() => setMenuOpen((v) => !v)} title={tr("tb.menu")}><MoreHorizontal size={16} /></TB>
      </div>
      {/* モバイル用タブ */}
      {isNarrow && (
        <div className="flex border-b shrink-0" style={{ borderColor: "#2a2f38" }}>
          {[["edit", tr("tab.edit")], ["preview", tr("pv.title")]].map(([t, label]) => (
            <button key={t} onClick={() => setMobileTab(t)} className="flex-1 py-2 text-xs" style={mobileTab === t ? { color: "#f5a623", borderBottom: "2px solid #f5a623" } : { color: "#8b93a1" }}>{label}</button>
          ))}
        </div>
      )}
      {/* 本体 */}
      <div className="flex-1 flex min-h-0">
        {isNarrow && mobileTab === "preview" && previewPane}
        {(!isNarrow || mobileTab === "edit") && editPane}
      </div>
      {/* メニュー */}
      {menuOpen && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setMenuOpen(false)} />
          <div className="fixed z-40 rounded-lg shadow-xl overflow-auto" style={{ top: 92, right: 8, width: 264, maxHeight: "72vh", background: "#262b34", border: "1px solid #3a4150" }}>
            {knitBusy && (
              <div className="px-3 py-2 text-xs" style={{ color: "#8ef0b6", background: "#14241c", borderBottom: "1px solid #3a4150" }}>
                {tr("menu.busy")}
              </div>
            )}
            {!editMode && (
              <div className="px-3 py-2 text-xs" style={{ color: "#c9a227", background: "#241f14", borderBottom: "1px solid #3a4150" }}>
                {tr("menu.viewMode")}
              </div>
            )}
            {editMode && (
            <Section title={tr("tb.edit")}>
              <MenuBtn onClick={() => { selectAll(); setMenuOpen(false); }}>{tr("menu.selectAll")}</MenuBtn>
              <div className="flex items-center px-3 py-1.5 gap-1">
                <span className="text-xs flex-1" style={{ color: "#d7dbe2" }}>{tr("menu.shift")}</span>
                <TB onClick={() => doShift(-1, 0)} title={tr("ui.left")}><ChevronLeft size={14} /></TB>
                <TB onClick={() => doShift(0, -1)} title={tr("ui.up")}><ChevronUp size={14} /></TB>
                <TB onClick={() => doShift(0, 1)} title={tr("ui.down")}><ChevronDown size={14} /></TB>
                <TB onClick={() => doShift(1, 0)} title={tr("ui.right")}><ChevronRight size={14} /></TB>
              </div>
              <div className="flex items-center px-3 py-1.5 gap-1">
                <span className="text-xs flex-1" style={{ color: "#d7dbe2" }}>{tr("menu.flipAll")}</span>
                <TB onClick={() => doFlipAll("h")} title={tr("ui.flipH")}><FlipHorizontal2 size={14} /></TB>
                <TB onClick={() => doFlipAll("v")} title={tr("ui.flipV")}><FlipVertical2 size={14} /></TB>
              </div>
              <div className="flex items-center px-3 py-1.5 gap-1">
                <span className="text-xs flex-1" style={{ color: "#d7dbe2" }}>{tr("menu.swap")}</span>
                {[0, 1].map((k) => (
                  <select key={k} value={k ? swapB : swapA} onChange={(e) => setSwapSel((s) => { const n = s.slice(); n[k] = +e.target.value; return n; })} className="h-7 rounded text-xs px-1" style={{ background: "#232833", border: "1px solid #333a46", color: "#d7dbe2" }}>
                    {padPalette(doc.palette).slice(0, swapN + 1).map((h, i) => <option key={i} value={i}>{i === 0 ? tr("w.bg") : tr("w.colorN", { i })}</option>)}
                  </select>
                ))}
                <TB onClick={() => { if (swapA !== swapB) doSwapColors(swapA, swapB); }} title={tr("menu.swapRun")}><Check size={14} /></TB>
              </div>
            </Section>
            )}
            <Section title={tr("menu.check")}>
              <label className="flex items-center gap-2 px-3 py-1.5 text-xs" style={{ color: "#d7dbe2" }}>
                <input type="checkbox" checked={checks.colors} onChange={(e) => setChecks((c) => ({ ...c, colors: e.target.checked }))} />
                {tr("menu.maxColorsRow")}
                <input type="number" min={2} max={8} value={checks.maxColors} onChange={(e) => setChecks((c) => ({ ...c, maxColors: clamp(+e.target.value || 2, 2, 8) }))} className="w-12 h-7 rounded text-center" style={{ background: "#232833", border: "1px solid #333a46", color: "#d7dbe2" }} />{tr("menu.colorsUnit")}
              </label>
              <label className="flex items-center gap-2 px-3 py-1.5 text-xs" style={{ color: "#d7dbe2" }}>
                <input type="checkbox" checked={checks.float} onChange={(e) => setChecks((c) => ({ ...c, float: e.target.checked }))} />
                {tr("menu.maxFloat")}
                <input type="number" min={2} max={30} value={checks.floatLimit} onChange={(e) => setChecks((c) => ({ ...c, floatLimit: clamp(+e.target.value || 5, 2, 30) }))} className="w-12 h-7 rounded text-center" style={{ background: "#232833", border: "1px solid #333a46", color: "#d7dbe2" }} />{tr("menu.stsUnit")}
              </label>
            </Section>
            <Section title={tr("menu.view")}>
              <label className="flex items-center gap-2 px-3 py-1.5 text-xs" style={{ color: "#d7dbe2" }}>
                {tr("menu.gauge")}
                <input type="number" step={0.05} min={0.4} max={1.2} value={doc.gaugeRatio} onChange={(e) => setDoc((p) => ({ ...p, gaugeRatio: clamp(+e.target.value || 0.75, 0.4, 1.2) }))} className="w-16 h-7 rounded text-center" style={{ background: "#232833", border: "1px solid #333a46", color: "#d7dbe2" }} />
              </label>
            </Section>
            <Section title={tr("menu.libSection", { n: library.length, max: MAX_LIB })}>
              {/* 全データを失わずに保存・復元する(表示色・色番号・色数・全パスの制御4bit・件数) */}
              <MenuBtn hint={saveHint ? SAVE_HINT : null} onClick={() => { exportLibrary(); setMenuOpen(false); }}><Download size={13} /> {tr("menu.libSave")}{saveHint ? tr("menu.unsaved") : ""}</MenuBtn>
              <MenuBtn disabled={knitBusy} onClick={() => { libInputRef.current.click(); setMenuOpen(false); }}><Upload size={13} /> {tr("menu.libLoad")}</MenuBtn>
              <div className="mx-3 my-1" style={{ borderTop: "1px solid #2a2f38" }} />
              <MenuBtn disabled={knitBusy} onClick={() => { binInputRef.current.click(); setMenuOpen(false); }}><Upload size={13} /> {tr("menu.uboxLoad")}</MenuBtn>
              <MenuBtn disabled={knitBusy} onClick={() => { datInputRef.current.click(); setMenuOpen(false); }}><Upload size={13} /> {tr("menu.pc10Load")}</MenuBtn>
              <MenuBtn disabled={knitBusy} onClick={() => { txtInputRef.current.click(); setMenuOpen(false); }}><Upload size={13} /> {tr("menu.srLoad")}</MenuBtn>
              <MenuBtn onClick={() => { exportSRTextCurrent(); setMenuOpen(false); }}><Download size={13} /> {tr("menu.srSaveCur")}</MenuBtn>
              <MenuBtn onClick={() => { exportPC10Zip(); setMenuOpen(false); }}><Download size={13} /> {tr("menu.pc10SaveAll")}</MenuBtn>
              <MenuBtn onClick={() => { exportPC10Current(); setMenuOpen(false); }}><Download size={13} /> {tr("menu.pc10SaveCur")}</MenuBtn>
              <MenuBtn onClick={() => { exportUBox(); setMenuOpen(false); }}><Download size={13} /> {tr("menu.uboxSave")}</MenuBtn>
              <MenuBtn onClick={() => { exportSRText(); setMenuOpen(false); }}><Download size={13} /> {tr("menu.srSaveAll")}</MenuBtn>
              <MenuBtn hint={addHint ? ADD_HINT : null} onClick={addToLibrary}><Plus size={13} /> {tr("menu.addCur")}{addHint ? tr("menu.unadded") : ""}</MenuBtn>
              {/* 取り込んだパターンの一覧は操作ボタンの下に置く。上部に結びついたファイル名を出す */}
              {library.length > 0 && (libName || libMemo) && <div className="mx-3 mt-1 rounded overflow-hidden">{libNameBar("px-2")}</div>}
              {library.length > 0 && <div className="mx-3 my-1" style={{ borderTop: "1px solid #2a2f38" }} />}
              {library.map((e, i) => (
                <div key={i} className="flex items-center gap-1 px-3 py-1">
                  <div className="flex-1 min-w-0">
                    <div className="text-xs truncate" style={{ color: "#d7dbe2" }}>{srName(i)}  {e.s}×{e.r}{e.colors > 1 ? tr("menu.entryColors", { n: e.colors }) : ""}</div>
                    {/* タグ(rev.77)。メニューでは押しても絞り込まない(見るだけ) */}
                    {e.tags && (
                      <div className="flex flex-wrap gap-1 mt-0.5">
                        {e.tags.map((t) => <span key={tagKey(t)} className="px-1.5 rounded whitespace-nowrap" style={{ fontSize: 10, lineHeight: "16px", background: "#2f3542", color: "#c8cdd6", border: "1px solid #3a4150" }}>#{t}</span>)}
                      </div>
                    )}
                  </div>
                  <button disabled={knitBusy} onClick={() => { if (editMode) copyEntryToGhost(e, srName(i)); else loadEntry(e, srName(i)); setMenuOpen(false); }} className="h-7 px-2 rounded text-xs disabled:opacity-40" style={{ background: "#333a46", color: "#c8cdd6" }}
                    title={editMode ? tr("lib.copyTip") : tr("lib.openTip")}>{editMode ? tr("ui.copy") : tr("lib.open")}</button>
                  <button disabled={editMode} onClick={() => exportPC10Single(e)} className="h-7 px-2 rounded text-xs disabled:opacity-40" style={{ background: "#333a46", color: "#c8cdd6" }} title={editMode ? tr("lib.noEdit") : tr("lib.datTip")}>DAT</button>
                  <button disabled={editMode} onClick={() => { setMenuOpen(false); deleteEntry(i); }} className="h-7 px-2 rounded text-xs disabled:opacity-40" style={{ color: "#f87171" }} title={editMode ? tr("lib.noEdit") : tr("menu.delTip")}>×</button>
                </div>
              ))}
              {library.length > 0 && <MenuBtn onClick={() => { setPickerNew(null); setPickerOpen(true); setMenuOpen(false); }}><Library size={13} /> {tr("menu.openList")}</MenuBtn>}
            </Section>
            <Section title={tr("menu.file")}>
              <MenuBtn onClick={() => { exportJSON(); setMenuOpen(false); }}><Download size={13} /> {tr("menu.jsonSave")}</MenuBtn>
              <MenuBtn disabled={knitBusy} onClick={() => { fileInputRef.current.click(); setMenuOpen(false); }}><Upload size={13} /> {tr("menu.jsonLoad")}</MenuBtn>
              <MenuBtn onClick={() => { exportChartPNG(); setMenuOpen(false); }}><Download size={13} /> {tr("menu.chartPng")}</MenuBtn>
              <MenuBtn onClick={() => { exportMachinePNG(); setMenuOpen(false); }}><Download size={13} /> {tr("menu.machinePng")}</MenuBtn>
            </Section>
            {editMode && (
            <Section title="">
              <MenuBtn danger disabled={knitBusy} onClick={() => { setMenuOpen(false); doClearAll(); }}><Trash2 size={13} /> {tr("menu.clearAll")}</MenuBtn>
            </Section>
            )}
          </div>
        </>
      )}
      {/* スウォッチ長押しメニュー */}
      {swatchMenu && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setSwatchMenu(null)} />
          <div className="fixed z-40 rounded-lg shadow-xl py-1" style={{ left: Math.max(8, Math.min(swatchMenu.x, (window.innerWidth || 400) - 190)), top: Math.max(8, Math.min(swatchMenu.y, (window.innerHeight || 600) - 170)), width: 180, background: "#262b34", border: "1px solid #3a4150" }}>
            {swatchMenu.mode === "menu" ? (
              <>
                <MenuBtn onClick={() => openColorBar(swatchMenu.index)}>{tr("sw.openBar")}</MenuBtn>
                <MenuBtn onClick={() => setSwatchMenu((m) => ({ ...m, mode: "replace" }))}>{tr("sw.replace")}</MenuBtn>
                {swatchMenu.index > 0
                  ? <MenuBtn danger onClick={() => clearColor(swatchMenu.index)}>{tr("sw.clear")}</MenuBtn>
                  : <div className="px-3 py-1" style={{ fontSize: 10, color: "#77808f" }}>{tr("sw.fixed")}</div>}
              </>
            ) : (
              <div className="p-2">
                <div className="mb-1" style={{ fontSize: 10, color: "#9aa2b0" }}>{tr("sw.pickTarget")}</div>
                <div className="grid grid-cols-4 gap-1.5">
                  {padPalette(doc.palette).slice(0, clamp(doc.colors || 1, 1, MAX_COLOR_NO) + 1).map((hex, i) => i === swatchMenu.index ? null : (
                    <button key={i} onClick={() => replaceColor(swatchMenu.index, i)} title={i === 0 ? tr("w.bg") : tr("w.colorN", { i })} className="h-7 rounded" style={{ background: hex, border: "1px solid rgba(0,0,0,.35)" }} />
                  ))}
                </div>
              </div>
            )}
          </div>
        </>
      )}
      {gridMenu && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setGridMenu(null)} />
          <div className="fixed z-40 rounded-lg shadow-xl py-1" style={{ left: Math.max(8, Math.min(gridMenu.x, (window.innerWidth || 400) - 236)), top: Math.max(8, Math.min(gridMenu.y, (window.innerHeight || 600) - 320)), width: 226, background: "#262b34", border: "1px solid #3a4150" }}>
            <div className="px-3 pt-1.5 pb-1" style={{ fontSize: 10, color: "#77808f", letterSpacing: "0.04em" }}>
              {gridMenu.kind === "col" ? tr("gm.col", { n: gridMenu.col + 1 }) : gridMenu.kind === "row" ? tr("gm.row", { n: R - gridMenu.row }) : tr("gm.both", { r: R - gridMenu.row, c: gridMenu.col + 1 })}
            </div>
            {gridMenu.kind !== "col" && (<>
              <div className="px-3 pt-1 pb-0.5" style={{ fontSize: 10, color: "#8b93a1" }}>{tr("gm.rowHead")}</div>
              <MenuBtn onClick={() => { insertRow(gridMenu.row, "above"); setGridMenu(null); }}>
                <ChevronUp size={14} />{tr("gm.rowAbove")}
              </MenuBtn>
              <MenuBtn onClick={() => { insertRow(gridMenu.row, "below"); setGridMenu(null); }}>
                <ChevronDown size={14} />{tr("gm.rowBelow")}
              </MenuBtn>
              <MenuBtn danger onClick={() => { deleteRow(gridMenu.row); setGridMenu(null); }}>
                <Trash2 size={14} />{tr("gm.rowDel", { n: R - gridMenu.row })}
              </MenuBtn>
            </>)}
            {gridMenu.kind !== "row" && (<>
              <div className="px-3 pt-1.5 pb-0.5" style={{ fontSize: 10, color: "#8b93a1", borderTop: gridMenu.kind === "col" ? "none" : "1px solid #313847", marginTop: gridMenu.kind === "col" ? 0 : 2 }}>{tr("gm.colHead")}</div>
              <MenuBtn onClick={() => { insertCol(gridMenu.col, "left"); setGridMenu(null); }}>
                <ChevronLeft size={14} />{tr("gm.colLeft")}
              </MenuBtn>
              <MenuBtn onClick={() => { insertCol(gridMenu.col, "right"); setGridMenu(null); }}>
                <ChevronRight size={14} />{tr("gm.colRight")}
              </MenuBtn>
              <MenuBtn danger onClick={() => { deleteCol(gridMenu.col); setGridMenu(null); }}>
                <Trash2 size={14} />{tr("gm.colDel", { n: gridMenu.col + 1 })}
              </MenuBtn>
            </>)}
          </div>
        </>
      )}
      {saveBox && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ background: "rgba(10,12,16,0.6)" }}>
          <div className="rounded-lg shadow-xl p-4 mx-4 w-full overflow-y-auto" style={{ background: "#262b34", border: "1px solid #3a4150", maxWidth: 420, maxHeight: "92vh" }}>
            <p className="text-sm font-medium flex items-center gap-1.5" style={{ color: "#e6e9ee" }}><Save size={15} /> {tr("save.title", { n: library.length })}</p>
            <label className="block text-xs mt-3 mb-1" style={{ color: "#9aa2b0" }} htmlFor="lib-save-name">{tr("save.name")}</label>
            <input
              id="lib-save-name" ref={saveNameRef} type="text" value={saveBox.name} spellCheck={false}
              onChange={(e) => setSaveBox((b) => ({ ...b, name: e.target.value, error: "" }))}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); confirmSaveLibrary(); } }}
              className="w-full h-9 px-2 rounded text-sm"
              style={{ background: "#1f242c", border: `1px solid ${saveBox.error ? "#a3462f" : "#3a4150"}`, color: "#e6e9ee" }}
            />
            {saveBox.error && <p className="text-xs mt-1" style={{ color: "#f87171" }}>{saveBox.error}</p>}
            <div className="flex items-end justify-between mt-3 mb-1">
              <label className="block text-xs" style={{ color: "#9aa2b0" }} htmlFor="lib-save-memo">
                {tr("save.memo")}<span style={{ color: "#77808f" }}>{tr("save.memoOpt")}</span>
              </label>
              <span className="text-xs tabular-nums" style={{ color: saveBox.memo && saveBox.memo.length >= LIB_MEMO_MAX ? "#f5a623" : "#77808f" }}>
                {(saveBox.memo || "").length} / {LIB_MEMO_MAX}
              </span>
            </div>
            <textarea
              id="lib-save-memo" value={saveBox.memo || ""} rows={LIB_MEMO_ROWS} spellCheck={false}
              placeholder={tr("save.memoPh")}
              onChange={(e) => setSaveBox((b) => ({ ...b, memo: e.target.value.slice(0, LIB_MEMO_MAX), error: "" }))}
              className="w-full px-2 py-1.5 rounded text-sm resize-none overflow-y-auto"
              style={{
                background: "#1f242c", border: "1px solid #3a4150", color: "#e6e9ee",
                width: `calc(${LIB_MEMO_COLS}em + 20px)`, maxWidth: "100%",
                height: `calc(${LIB_MEMO_ROWS} * 1.7em + 14px)`, lineHeight: 1.7,
              }}
            />
            <p className="text-xs mt-2" style={{ color: "#77808f", lineHeight: 1.6 }}>
              {tr("save.memoHelp", { c: LIB_MEMO_COLS, r: LIB_MEMO_ROWS })}
            </p>
            <p className="text-xs mt-2" style={{ color: "#77808f", lineHeight: 1.6 }}>
              {tr("save.help")}
            </p>
            <div className="flex justify-end gap-2 mt-3">
              <button onClick={() => setSaveBox(null)} className="h-9 px-3 rounded-md text-xs" style={{ background: "#333a46", color: "#c8cdd6" }}>{tr("ui.cancel")}</button>
              <button onClick={confirmSaveLibrary} className="h-9 px-4 rounded-md text-xs font-medium" style={{ background: "#f5a623", color: "#1d1d1d" }}>{tr("ui.save")}</button>
            </div>
          </div>
        </div>
      )}
      {/* まとめてタグ ダイアログ(rev.77)。開いた時点で一覧に出ているパターンに、タグを付ける・外す。
           Enter で実行(かな漢字変換中の Enter は除く)、Esc・キャンセルで閉じる */}
      {bulkBox && (() => {
        const mode = bulkBox.mode, rm = mode === "remove", rn = mode === "rename";
        const tags = libNormTags(bulkBox.text), rawN = tagCountRaw(bulkBox.text), to = libNormTags(bulkBox.to || "");
        const has = (k) => tags.some((t) => tagKey(t) === k);
        let changed = 0, short = 0;
        if (tags.length && (!rn || to.length)) for (const e of bulkBox.refs) { const r = bulkTags(e.tags, tags, mode, to); if (r.changed) changed++; if (r.short) short++; }
        /* 外す・置き換えるときの候補は、対象のパターンに付いているタグ(対象の中の件数つき) */
        const cand = rm || rn ? (() => {
          const m = new Map();
          for (const e of bulkBox.refs) for (const t of e.tags || []) { const k = tagKey(t), c = m.get(k); if (c) c.n++; else m.set(k, { t, k, n: 1 }); }
          return [...m.values()].sort((a, b) => b.n - a.n || a.k.localeCompare(b.k));
        })() : libTags;
        const n = bulkBox.ids.length;
        const segBtn = (on) => (on ? { background: "#f5a623", color: "#20242c" } : { background: "#333a46", color: "#c8cdd6" });
        const setMode = (m) => setBulkBox((b) => ({ ...b, mode: m, edit: null }));
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ background: "rgba(10,12,16,0.6)" }}>
            <div className="rounded-lg shadow-xl p-4 mx-4 w-full overflow-y-auto" style={{ background: "#262b34", border: "1px solid #3a4150", maxWidth: 420, maxHeight: "92vh" }}>
              <p className="text-sm font-medium flex items-center gap-1.5" style={{ color: "#e6e9ee" }}><Tag size={15} /> {tr("bulk.title", { n })}</p>
              <p className="text-xs mt-1" style={{ color: "#8a92a0", lineHeight: 1.6 }}>
                {bulkBox.q ? tr("bulk.scopeQ", { q: bulkBox.q, n }) : tr("bulk.scopeAll", { n })}
                {n > 1 ? tr("bulk.range", { a: srName(bulkBox.ids[0]), b: srName(bulkBox.ids[n - 1]) }) : tr("bulk.one", { a: srName(bulkBox.ids[0]) })}
              </p>
              <div className="flex gap-1 mt-3">
                <button onClick={() => setMode("add")} className="h-8 px-3 rounded text-xs font-medium" style={segBtn(mode === "add")}>{tr("bulk.add")}</button>
                <button onClick={() => setMode("remove")} className="h-8 px-3 rounded text-xs font-medium" style={segBtn(rm)}>{tr("bulk.remove")}</button>
                <button onClick={() => setMode("rename")} className="h-8 px-3 rounded text-xs font-medium" style={segBtn(rn)}>{tr("bulk.rename")}</button>
              </div>
              <label className="block text-xs mt-3 mb-1" style={{ color: "#9aa2b0" }} htmlFor="lib-bulk-input">{tr(rm ? "bulk.labelRemove" : rn ? "bulk.labelFrom" : "bulk.labelAdd")}</label>
              <input
                id="lib-bulk-input" ref={bulkInputRef} type="text" value={bulkBox.text} spellCheck={false} placeholder={tr("tag.ph")}
                onChange={(ev) => { const v = ev.target.value.slice(0, 600); setBulkBox((b) => ({ ...b, text: v, edit: null })); }}
                onKeyDown={(ev) => { if (ev.key === "Enter" && !ev.nativeEvent.isComposing && ev.keyCode !== 229) { ev.preventDefault(); if (changed) confirmBulkTags(); } }}
                className="w-full h-9 px-2 rounded"
                style={{ background: "#1f242c", border: "1px solid #3a4150", color: "#e6e9ee", fontSize: isNarrow ? 16 : 14 }}
              />
              <div className="flex flex-wrap gap-1 mt-2">{tagEditChips(bulkBox, setBulkBox, tags)}</div>
              {rawN > LIB_TAG_MAX && <p className="text-xs mt-1" style={{ color: "#f5a623" }}>{tr("tag.over", { max: LIB_TAG_MAX, n: rawN - LIB_TAG_MAX })}</p>}
              {rn && (<>
                <label className="block text-xs mt-3 mb-1" style={{ color: "#9aa2b0" }} htmlFor="lib-bulk-to">{tr("bulk.labelTo")}</label>
                <input
                  id="lib-bulk-to" type="text" value={bulkBox.to || ""} spellCheck={false} placeholder={tr("bulk.toPh")}
                  onChange={(ev) => { const v = ev.target.value.slice(0, 200); setBulkBox((b) => ({ ...b, to: v })); }}
                  onKeyDown={(ev) => { if (ev.key === "Enter" && !ev.nativeEvent.isComposing && ev.keyCode !== 229) { ev.preventDefault(); if (changed) confirmBulkTags(); } }}
                  className="w-full h-9 px-2 rounded"
                  style={{ background: "#1f242c", border: "1px solid #3a4150", color: "#e6e9ee", fontSize: isNarrow ? 16 : 14 }}
                />
                <div className="flex flex-wrap gap-1 mt-2">
                  {to.length ? to.map((t) => tagChip(t, true, undefined, undefined)) : <span className="text-xs" style={{ color: "#77808f" }}>{tr("tag.none")}</span>}
                </div>
              </>)}
              {tags.length > 0 && (!rn || to.length > 0) && (
                <p className="text-xs mt-2" style={{ color: changed ? "#7ee0a8" : "#c99a5b", lineHeight: 1.6 }}>
                  {changed ? tr(rm ? "bulk.effRemove" : rn ? "bulk.effRename" : "bulk.effAdd", { c: changed, n }) : tr("bulk.effNone")}
                  {!rm && short > 0 && <span style={{ color: "#f5a623" }}>{tr("bulk.effShort", { s: short, max: LIB_TAG_MAX })}</span>}
                </p>
              )}
              {cand.length > 0 && (<>
                <div className="text-xs mt-3 mb-1" style={{ color: "#9aa2b0" }}>{tr(rm || rn ? "bulk.usedRemove" : "tag.used")}</div>
                <div className="flex flex-wrap gap-1 overflow-y-auto" style={{ maxHeight: 88, overscrollBehavior: "contain" }}>
                  {cand.map((x) => tagChip(x.t, false, () => { addTagToBulk(x.t); if (bulkInputRef.current) bulkInputRef.current.focus(); },
                    undefined, x.n, has(x.k) || tags.length >= LIB_TAG_MAX))}
                </div>
              </>)}
              <p className="text-xs mt-3" style={{ color: "#77808f", lineHeight: 1.6 }}>{tr("bulk.help", { max: LIB_TAG_MAX })}</p>
              <div className="flex justify-end gap-2 mt-3">
                <button onClick={() => setBulkBox(null)} className="h-9 px-3 rounded-md text-xs" style={{ background: "#333a46", color: "#c8cdd6" }}>{tr("ui.cancel")}</button>
                <button onClick={confirmBulkTags} disabled={!changed} className="h-9 px-4 rounded-md text-xs font-medium disabled:opacity-40"
                  style={{ background: rm ? "#c2553f" : "#f5a623", color: rm ? "#fff" : "#1d1d1d" }}>{tr(rm ? "bulk.runRemove" : rn ? "bulk.runRename" : "bulk.runAdd", { c: changed })}</button>
              </div>
            </div>
          </div>
        );
      })()}
      {/* タグ編集ダイアログ(rev.77)。Enter で保存(かな漢字変換中の Enter は除く)、Esc・キャンセルで閉じる */}
      {tagBox && (() => {
        const e = tagBox.entry, tags = libNormTags(tagBox.text), rawN = tagCountRaw(tagBox.text);
        const has = (k) => tags.some((t) => tagKey(t) === k);
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ background: "rgba(10,12,16,0.6)" }}>
            <div className="rounded-lg shadow-xl p-4 mx-4 w-full overflow-y-auto" style={{ background: "#262b34", border: "1px solid #3a4150", maxWidth: 420, maxHeight: "92vh" }}>
              <p className="text-sm font-medium flex items-center gap-1.5" style={{ color: "#e6e9ee" }}><Tag size={15} /> {tr("tag.title", { name: srName(tagBox.i) })}</p>
              <div className="flex items-center gap-2 mt-3">
                <div className="shrink-0 flex items-center justify-center" style={{ width: 56, height: 56, background: "#151a21", borderRadius: 4, overflow: "hidden" }}>
                  <SRThumb entry={e} max={52} />
                </div>
                <div className="text-xs" style={{ color: "#8a92a0" }}>{tr("fmt.size", { s: e.s, r: e.r })}</div>
              </div>
              <label className="block text-xs mt-3 mb-1" style={{ color: "#9aa2b0" }} htmlFor="lib-tag-input">{tr("tag.label")}</label>
              <input
                id="lib-tag-input" ref={tagInputRef} type="text" value={tagBox.text} spellCheck={false} placeholder={tr("tag.ph")}
                onChange={(ev) => { const v = ev.target.value.slice(0, 600); setTagBox((b) => ({ ...b, text: v, edit: null })); }}
                onKeyDown={(ev) => { if (ev.key === "Enter" && !ev.nativeEvent.isComposing && ev.keyCode !== 229) { ev.preventDefault(); confirmTagEdit(); } }}
                className="w-full h-9 px-2 rounded"
                style={{ background: "#1f242c", border: "1px solid #3a4150", color: "#e6e9ee", fontSize: isNarrow ? 16 : 14 }}
              />
              <div className="flex items-end justify-between mt-2 mb-1">
                <span className="text-xs" style={{ color: "#9aa2b0" }}>{tr("tag.preview")}</span>
                <span className="flex items-center gap-2">
                  {tags.length > 0 && <button onClick={chipOps(setTagBox).clear} className="text-xs px-1.5 rounded hover:bg-slate-600" style={{ color: "#f87171" }} title={tr("tag.clearTip")}>{tr("tag.clear")}</button>}
                  <span className="text-xs tabular-nums" style={{ color: tags.length >= LIB_TAG_MAX ? "#f5a623" : "#77808f" }}>{tags.length} / {LIB_TAG_MAX}</span>
                </span>
              </div>
              <div className="flex flex-wrap gap-1">{tagEditChips(tagBox, setTagBox, tags)}</div>
              {tags.length > 0 && <p className="text-xs mt-1" style={{ color: "#77808f" }}>{tr("tag.chipHelp")}</p>}
              {rawN > LIB_TAG_MAX && <p className="text-xs mt-1" style={{ color: "#f5a623" }}>{tr("tag.over", { max: LIB_TAG_MAX, n: rawN - LIB_TAG_MAX })}</p>}
              {libTags.length > 0 && (<>
                <div className="text-xs mt-3 mb-1" style={{ color: "#9aa2b0" }}>{tr("tag.used")}</div>
                <div className="flex flex-wrap gap-1 overflow-y-auto" style={{ maxHeight: 88, overscrollBehavior: "contain" }}>
                  {libTags.map((x) => tagChip(x.t, false, () => { addTagToBox(x.t); if (tagInputRef.current) tagInputRef.current.focus(); },
                    undefined, x.n, has(x.k) || tags.length >= LIB_TAG_MAX))}
                </div>
              </>)}
              <p className="text-xs mt-3" style={{ color: "#77808f", lineHeight: 1.6 }}>{tr("tag.help", { max: LIB_TAG_MAX, len: LIB_TAG_LEN })}</p>
              <div className="flex justify-end gap-2 mt-3">
                <button onClick={() => setTagBox(null)} className="h-9 px-3 rounded-md text-xs" style={{ background: "#333a46", color: "#c8cdd6" }}>{tr("ui.cancel")}</button>
                <button onClick={confirmTagEdit} className="h-9 px-4 rounded-md text-xs font-medium" style={{ background: "#f5a623", color: "#1d1d1d" }}>{tr("ui.save")}</button>
              </div>
            </div>
          </div>
        );
      })()}
      {confirmBox && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ background: "rgba(10,12,16,0.6)" }}>
          <div className="rounded-lg shadow-xl p-4 mx-4" style={{ background: "#262b34", border: "1px solid #3a4150", maxWidth: 320 }}>
            <p className="text-sm mb-4 whitespace-pre-line" style={{ color: "#e6e9ee", lineHeight: 1.6 }}>{confirmBox.msg}</p>
            <div className="flex flex-wrap justify-end gap-2">
              {!confirmBox.okOnly && <button onClick={() => setConfirmBox(null)} className="h-9 px-3 rounded-md text-xs" style={{ background: "#333a46", color: "#c8cdd6" }}>{tr("ui.cancel")}</button>}
              {confirmBox.altLabel && <button onClick={() => { const f = confirmBox.onAlt; setConfirmBox(null); if (f) f(); }} className="h-9 px-3 rounded-md text-xs font-medium" style={{ background: "#3d4656", color: "#e6e9ee", border: "1px solid #566074" }}>{confirmBox.altLabel}</button>}
              <button onClick={() => { const f = confirmBox.onOk; setConfirmBox(null); if (f) f(); }} className="h-9 px-3 rounded-md text-xs font-medium" style={{ background: "#f5a623", color: "#1d1d1d" }}>{confirmBox.okLabel || "OK"}</button>
            </div>
          </div>
        </div>
      )}
      <input ref={fileInputRef} type="file" accept="application/json" className="hidden" onChange={importJSON} />
      <input ref={txtInputRef} type="file" accept=".txt,text/plain" className="hidden" onChange={importSRText} />
      <input ref={binInputRef} type="file" className="hidden" onChange={importUBox} />
      <input ref={datInputRef} type="file" accept=".DAT,.dat" multiple className="hidden" onChange={importPC10} />
      <input ref={libInputRef} type="file" accept=".json,application/json" className="hidden" onChange={importLibrary} />
      {knitCtrl && <KnitControl doc={doc} onClose={() => setKnitCtrl(false)} onRunningChange={setKnitRunning} lastConn={lastConn} onConnInfo={setLastConn} onDeviceBye={onKnitDeviceBye} />}
      {toast && (
        <div className="fixed bottom-4 z-50 px-3 py-2 rounded-lg text-xs shadow-lg" style={{ left: "50%", transform: "translateX(-50%)", background: "#2f3542", color: "#e6e9ee", border: "1px solid #444c5c" }}>{toast}</div>
      )}
      {/* パターン集ピッカー(モバイル・ボトムシート)。フローティング窓が使えない狭い画面用 */}
      {isNarrow && pickerOpen && (
        <div className="fixed inset-0 z-40 flex items-end justify-center" style={{ background: "rgba(0,0,0,.55)" }} onClick={() => setPickerOpen(false)}>
          <div className="w-full flex flex-col overflow-hidden" style={{ maxHeight: "82vh", background: "#1a1e26", borderTop: "1px solid #3a4150", borderTopLeftRadius: 16, borderTopRightRadius: 16 }} onClick={(ev) => ev.stopPropagation()}>
            <div className="flex items-center justify-between px-3 py-2 shrink-0" style={{ background: "#2f3542" }}>
              <span className="text-sm font-medium flex items-center gap-1.5" style={{ color: "#c8cdd6" }}>
                <Library size={15} /> {tr("lib.titleN", { n: library.length })}
              </span>
              <div className="flex items-center gap-1">
                <button disabled={libFull} onClick={addToLibrary} className="p-1.5 rounded hover:bg-slate-600 disabled:opacity-40" style={hintBtn(addHint, ADD_HINT, "#10241a")} title={addTitle}><BookPlus size={17} /></button>
                <button disabled={knitBusy} onClick={() => libInputRef.current.click()} className="p-1.5 rounded hover:bg-slate-600 disabled:opacity-40" style={{ color: "#9aa2b0" }} title={tr("menu.libLoad")}><FolderOpen size={17} /></button>
                <button onClick={exportLibrary} className="p-1.5 rounded hover:bg-slate-600" style={hintBtn(saveHint, SAVE_HINT, "#fff")} title={saveTitle}><Save size={17} /></button>
                <button onClick={() => setPickerOpen(false)} className="p-1 rounded hover:bg-slate-600" style={{ color: "#9aa2b0" }} title={tr("ui.close")}><X size={18} /></button>
              </div>
            </div>
            {libNameBar("px-3")}
            {pickerBody}
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================== 小物 ============================== */
/* hint = [背景色, 文字色]。操作を促すときに色を付ける(パターン集への追加・保存) */
function TB({ active, onClick, title, children, disabled, hint }) {
  return (
    <button
      title={title} disabled={disabled} onClick={onClick}
      className={"h-9 px-2 rounded-md flex items-center justify-center gap-1 text-xs whitespace-nowrap shrink-0 transition-colors " + (active || hint ? "" : "hover:bg-slate-700") + " disabled:opacity-30"}
      style={active ? { background: "#f5a623", color: "#20242c" } : hint ? { background: hint[0], color: hint[1], boxShadow: `0 0 0 2px ${hint[0]}55` } : { color: "#c3c9d4" }}
    >{children}</button>
  );
}
function MenuBtn({ onClick, children, danger, disabled, hint }) {
  return (
    <button disabled={disabled} onClick={onClick}
      className="w-full text-left px-3 py-2 text-xs flex items-center gap-2 hover:bg-slate-700 disabled:opacity-30"
      style={{ color: danger ? "#f87171" : hint || "#d7dbe2", fontWeight: hint ? 600 : undefined }}
    >{children}</button>
  );
}
function Section({ title, children }) {
  return (
    <div className="py-1" style={{ borderBottom: "1px solid #313847" }}>
      {title && <div className="px-3 pt-1.5 pb-0.5" style={{ fontSize: 10, color: "#77808f", letterSpacing: "0.06em" }}>{title}</div>}
      {children}
    </div>
  );
}
