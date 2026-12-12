/* =============================================================================
 *  編み機コントロール WebSocket サーバ  (M5Stack Core2 / CoreS3 / Tab5)  ― キャリッジ制御・多色編み対応
 *  Knitting Machine Control — WebSocket Server for M5Stack Core2 / CoreS3 / Tab5 (carriage control, multi-color, proto v3)
 * -----------------------------------------------------------------------------
 *  対向: 「SRパタコン」編み機コントロール (ブラウザ = WS クライアント)
 *  役割: シルバーリード電子キャリッジの信号を読み、SRパタコンから 1 パスずつ受け取ったパターンで
 *        選針する。最初に空通し (往復) でポイントカムとカーソルの位置を確かめてから編み込みに入る。
 *        各フレームにプロトコル通り応答:
 *          MODE_ENTER → READY [版][先読みの段数] / ROW_DATA → ACK (そのパスを編み終えたとき) / STOP → STOPPED /
 *          HELLO → INFO / CALIB → 空通しの案内を始める / 状態が変わるたびに STATUS を送る
 *
 *  対象機種: M5Stack Core2 と CoreS3 (CoreS3 Lite / CoreS3 SE を含む)。StackChan (K151。本体は CoreS3) の
 *    ボディに載せたままでも CoreS3 と同じに動く (rev.55)。
 *    M5Stack Tab5 (ESP32-P4、1280×720 のタッチ画面) にも対応する (rev.68)。起動時に機種を見て、Tab5 なら大きな画面と
 *    タッチの操作 (上段の左にキャリッジの表示 (止まっていれば端、動いていれば中央と矢印。rev.71) か方向表示 (T5_CARRIAGE_ANIM)、右に段・パス・状態、中段に横いっぱいの
 *    パターン、右端と下段に画面のボタン)、
 *    Core2・CoreS3 なら従来の 320×240 の表示とボタンにする (g_ui)。キャリッジは背面の M5-Bus の同じ位置につなぐ
 *    (ONS G6・INP G7・ICD G52・IN1 G17・IPC G4。config.h の PINS_TAB5)。M5-Bus の 5V は Tab5 も M5STACK-M132 から受け、本体からは出さない (TAB5_EXT5V_OUT = false)。
 *  本体での一時停止と編み直し (rev.68): 編み込み中に本体で「停止」すると次の段から選針せず (平編み)、SRパタコンから
 *    先読みで届いたパスと ACK はそのまま待たせる (SRパタコンの送信も止まる)。一時停止の間に、ほどいた段まで戻す段を選ぶと
 *    (画面に出ている編み終えた段まで)、本体が覚えている選針 (履歴 g_eng.hist) でその段から元の段まで編み直す (ACK は返さない)。
 *    元の段まで来ると一時停止に戻り、「再開」でSRパタコンからのパスの選針を続ける。Tab5 は画面のボタンとパターンの段に
 *    触れて、Core2・CoreS3 は USB シリアルの pause / resume / rewind <段> / rewind cancel で操作する。STATUS [11] の
 *    bit3 = 一時停止中、bit4 = 編み直し中。
 *    編み直しの端は決めない (rev.74): 戻す段を決めたら音声 36「キャリッジをポイントカムの外に置いて、編み直してください。」で
 *    案内し、キャリッジを左右どちらへ動かしても、その向きで編み直す (rev.72・73 は「編直し位置」で右側 / 左側を選べた)。
 *  空通しの結果の保持 (rev.69): ポイントカムとカーソルの位置は、SRパタコンとの接続を解除する (BYE のあとの切断・本体の
 *    A+C／Tab5 の「切断」) まで覚えておく (releaseCal)。つないでいる間に空通しを押すとやり直す。ストップしても消さず、
 *    スタートし直しても空通しを求めない。送信していない間 (ストップのあと・空通し完了の待機・一時停止中) は位置ずれ
 *    (警告 4・音声 15「空通しをやり直してください」) を知らせない。BYE なしの切断 (ネットワーク・応答が 10 分途絶えた) は
 *    解除ではないので消さない。
 *  Tab5 のパターン (rev.69): 最新の段 (次に編む段) をいちばん上にして、編み終えた段を下へ流す (config.h の T5_PAT_NEWEST_TOP)。
 *  キャリッジの表示 (rev.71): Tab5 はキャリッジの絵を、止まっていればいる側の端、動いていれば中央に置き、向きは矢印で出す (位置の
 *    アニメーションはしない)。STATUS [3] (今の動き) は、割り込みが新しいトラバースを始めた直後も動いているとして出す (carMoving)。
 *    rev.70 までは動き出しの瞬間に「いる側」が行き先の端へ変わって動きが 0 のことがあり、SRパタコンと Tab5 でキャリッジが左右へ飛んでいた。
 *  キャリッジの信号の名前 (rev.43、2026-10-17 に改めた。カッコ内は旧称。O = キャリッジから出る / I = キャリッジへ入る):
 *    OCD = キャリッジ方向 (旧 HOK)、ONP = 編み針カウント (旧 CCP)、OPC = ポイントカム有効区間 (旧 KSL)、
 *    ON1 = カーソル (旧 ND1)、INS = 選針 (旧 DOB)
 *  キャリッジのコネクタ (DIN 7 ピン メス ⇔ XH 8 ピン、ケーブル色。2026-10-22 訂正: OCD と OPC が逆だった):
 *    ON1 = DIN 1 / XH 6 (赤)、OPC = DIN 2 / XH 7 (灰)、INS = DIN 3 / XH 8 (橙)、ONP = DIN 4 / XH 4 (青)、
 *    OCD = DIN 5 / XH 5 (黒)、ソレノイド電源 (旧称 16V) = DIN 6 / XH 3 (黄)、Vcc 5V = DIN 7 / XH 1 (白)、GND = キー / XH 2 (緑)
 *    ソレノイド電源はキャリッジの中の選針ソレノイドへそのまま入る (キャリッジが N-ch MOSFET でローサイド駆動)。
 *    M5 はソレノイドを直接駆動せず、ONS でキャリッジの INS へ選針の論理を出すだけ。電源はインタフェース基板で
 *    PC10 と同じ 6.5V 程度を出す (EC1 は 16V を 10Ω 経由。ソレノイド 約 6.5Ω・約 0.9A。仕様書 6.9.1。rev.54)
 *  M5キャリコンの GPIO の記号 (rev.44、2026-10-17): M5 から見た向きで I / O を付け替える
 *  (I = M5 へ入る / O = M5 から出る)。キャリッジとキャリッジシミュレータは上の OCD・ONP・OPC・ON1・INS のまま。
 *    ICD = キャリッジの OCD、INP = ONP、IPC = OPC、IN1 = ON1、ONS = INS
 *  キャリッジの配線 (仕様書 6.9.1。M5-Bus の同じピン番号で、GPIO 番号が機種で違う。rev.55 で ICD と IPC を移した):
 *    記号 (キャリッジ側)  向き   M5-Bus      Core2  CoreS3  論理
 *    ONS (INS) 選針       出力   16 (R16)    G14    G17     L (GND) = 選針 / H (5V) = 平編み (キャリッジの INS と同じ。rev.46)
 *    INP (ONP)            入力   15 (L16)    G13    G18     L→H の立ち上がりで 1 目進む (針パルス)
 *    ICD (OCD)            入力   10 (R10)    G26    G9      H = 左へ (左←右) / L = 右へ (左→右)
 *    IN1 (ON1)            入力    4 (R4)     G36    G8      L パルス = カーソル (パターン 1 目の基準針) を通過。
 *                                                           右へ動くときはカーソルの針で出る。左へ動くときは
 *                                                           カーソルの針から 46 目遅れて出る (CURSOR_LAG_LEFT。rev.52)
 *    IPC (OPC)            入力   20 (R20)    G33    G1      H = パターンを選針に出す区間 (PC1→PC2、PC3→PC4) /
 *                                                           L = 平編み。H は入口側のポイントカムの針から、出口側の
 *                                                           ポイントカムの 1 つ手前の針まで (ポイントカム ±P なら 2P 目。rev.52)
 *    (rev.51 訂正: キャリッジのスタート時・反転時の IN1 パルスと、最初の編み出し時の IPC パルスは
 *     ロジアナがノイズを拾ったもので、キャリッジは出さない。それを除く処理 (IN1_GUARD) はやめた)
 *    ・キャリッジの接続確認 (rev.53): キャリッジは電源が入ると INP (針パルス) と IN1 (カーソル) を H にする。
 *      空通しの前に、この 2 本が H になったこと (動いて INP が来たときも) でキャリッジを確かめる。
 *      IN_PULL_ENABLE = true なら、つながっていないときは L になるよう INP・IN1 をプルダウンにする
 *      (CoreS3 は内部プルダウン。Core2 の G36 は内部プルがないので、インタフェース側でプルダウンする)。
 *      確かめられないときは LCD とアプリで「接続確認を無視して空通しするか」を尋ねる (CARRIAGE_CHECK)。
 *    ・レベル変換 (rev.57): インタフェース基板のレベル変換は秋月の AE-LCNV4-MOSFET (BSS138) 2 個にした
 *      (hardware/README.md)。モジュールは各チャネルの LV 側 (3.3 V) と HV 側 (5 V) を 10 kΩ でプルアップしている。
 *      ESP32 の内部プルダウン (約 45 kΩ) を併せると H が約 2.7 V まで下がり、H と読める下限 (0.75 × 3.3 V ≒ 2.5 V)
 *      に近づくので、IN_PULL_ENABLE = false (既定) で入力 4 本の内部プルを使わない。プルダウンで接続確認する基板
 *      (rev.56 まで) は IN_PULL_ENABLE を true にする。
 *    ・接続確認の判定 (rev.58): AE-LCNV4-MOSFET の基板 (IN_PULL_ENABLE = false) では INP・IN1 がキャリッジがなくても
 *      H になるので、ICD (キャリッジ方向) と IPC (ポイントカム) がともに L になったこと (と、動いて INP が来たこと)
 *      でキャリッジを確かめる。キャリッジがないと入力 4 本ともプルアップで H になるので、4 本とも H のまま
 *      CAR_LOST_MS たったら外れたとする。IN_PULL_ENABLE = true の基板は rev.53 のまま (INP と IN1 が H)。
 *      確かめられないときの「接続確認を無視して空通しするか」の問い合わせ (A = 無視、B = やめる。アプリにも出す)
 *      はどちらの判定でも同じ。CARRIAGE_CHECK = false なら確かめずに空通しを始める。
 *    ・Core2 の G36 は入力専用でプルアップ・プルダウンがない。IN_PULL_ENABLE = true の基板ではインタフェース側で
 *      プルダウンすること (rev.53。rev.52 までは H に保つとしていた)。AE-LCNV4-MOSFET の基板では付けない。
 *      ESP32 の G36 は WiFi 動作中に短いグリッチで割り込みが入ることがあるので、割り込みの中で
 *      読み直して L のときだけカーソルとする (INP の時点のレベルでも拾う)。
 *      1 つの L パルスは 1 回だけ数える: 直前の INP の時点ですでに L だったパルスには IN1 の割り込みで
 *      印を付けない (Core2 で IN1 と INP の端がほぼ同時に来たときの二重カウントを防ぐ。仕様書 6.9.2)。
 *    ・StackChan との同居 (rev.55): StackChan (K151) のボディは M5-Bus の G6・G7 (サーボ)、G5・G10 (赤外線)、
 *      G11・G12 (内部 I2C: 電池の監視・NFC・タッチ・IO エキスパンダ) を使う。rev.54 までの ICD = 21 番
 *      (CoreS3 G6)・IPC = 22 番 (G7) はサーボの線とぶつかるので、ICD を 10 番 (CoreS3 G9 = ポート B)、
 *      IPC を 20 番 (G1 = ポート A の SCL) へ移した。ONS・INP・IN1 は変えていない。
 *      M5-Bus の 12 番は 3V3、17・18 番は内部 I2C (G12・G11) なので、信号をつながないこと。
 *      rev.54 までの配置の基板 (ICD = 21 番、IPC = 22 番) で使うときは BUS_PINS_LEGACY を true にする。
 *    ・CoreS3 の G17/G18 はポート C、G8/G9 はポート B、G1 はポート A と同じピン (Core2 は G33 がポート A)。
 *      本体と StackChan のボディの Grove ポート A・B・C には何もつながないこと。ポート A の I2C も使わない
 *      (M5Unified の cfg.external_imu / external_rtc は false のまま)。
 *    ・ONS の論理は INS と同じ L (GND) = 選針 / H (5V) = 平編み (ONS_ACTIVE_HIGH = false。rev.46 で訂正。
 *      rev.45 までは H = 選針で出していた)。起動時は出力にする前に H (平編み) を出力レジスタに入れておき、
 *      出力にした瞬間に L (選針) を出さない。電源を入れてから setup までは M5 が ONS を駆動しないので、
 *      インタフェース側で H (平編み) にプルアップしておくこと。
 *    ・選針出力の待機 (rev.67): INP (針パルス) が 20 秒 (ONS_IDLE_MS) 来ないときは ONS を L にする。平編みの H を
 *      出し続けると選針ソレノイドに電流が流れ続けるため。INP が来ると isrInp がその目の選針のレベル (区間の外なら
 *      H = 平編み) をすぐ出すので L はそこで終わる。割り込みの処理は増やさず、待ち時間は loop (WiFi の接続待ち・
 *      設定ポータルの間も) で数える。ONS_IDLE_MS = 0 で止まっている間も H (rev.66 まで)。
 *    ・それ以外の機種はキャリッジを使わない表示専用で動く (下の CARRIAGE_ENABLE と同じ)。
 *  電源: M5 は M-Bus の 5V (28 番ピン) からインタフェース基板と共有で受ける (MBUS_5V_INPUT)。
 *    本体から M-Bus へ 5V を出す回路 (Core2 の昇圧 / CoreS3 の BUS_OUT) は起動時に切り、
 *    外から入る 5V とぶつからないようにする (M5Unified の cfg.output_power = false)。
 *    書き込みで USB をつなぐときは、基板の 5V と USB の 5V が同時に入らないよう、基板側の 5V を切るか
 *    5V を通さない USB ケーブルを使う (Core2 v1.1 は出力を切ると USB の 5V と M-Bus の 5V が本体内でつながる)。
 *    基板の 5V 電源は M5 本体の消費 (WiFi・LCD・音声) も見込んだ容量にする。
 *
 *  空通し (仕様書 6.9.3): SRパタコンの「空通し」(または本体の A ボタン) で始める。
 *    始める前にキャリッジの接続を確かめ、確かめられなければ「接続確認を無視して空通しするか」を尋ねる
 *    (本体: A = 無視して空通し / B = やめる。アプリ: CALIB に NAK 5 を返し、ダイアログで選んでもらう。rev.53)。
 *    開始側は指定しない (rev.74): キャリッジをポイントカムの外に置いて、左右どちらへ動かしてもよく、最初に動かした向きが往路
 *    (右端からなら 左へ → 右へ の往復)。往路でポイントカムを一度も通らずに向きが変わったら、その動きは数えず新しい向きで往路を
 *    やり直す (端に置いたキャリッジは ICD が数目遅れて切り替わるため)。不一致なら音声 06 でもう一度空通しを頼むだけ。
 *    rev.73 までは開始側を SRパタコン・本体の B・Tab5 の「空通し位置」で選び (NVS に保存)、その向きに動かすのを待っていた。
 *    LCD と音声で置き場所 (音声 35) と、往路のあと戻す向きを案内する。
 *    ・往復それぞれで、IPC の変化 (= ポイントカム) とカーソル (IN1) を INP で数える。
 *      INP のカウントは走り始めの位置で変わるので、カーソルを 0 とした相対値で扱う。
 *    ・カーソルの IN1 パルスは、右へ動くときはカーソルの針で、左へ動くときはカーソルの針から 46 目
 *      遅れて出る (ロジアナ 2026-11-02。rev.52)。左へ動くときのカウントは 46 (CURSOR_LAG_LEFT) を
 *      引いてから使う。rev.51 では左へ動くときのパルスは「位置の意味が分からない」として使わなかった。
 *      右へ動いたパス (CURSOR_RIGHTWARD) で、カーソルを 0 としたポイントカムの針位置を求め、左へ動いた
 *      パスはポイントカムの位置から合わせる。往復でポイントカムの数と間隔がそろい、右へ動いたパスで
 *      カーソルがちょうど 1 回なら完了。左へ動いたパスでもカーソルを検知したら、補正した位置が
 *      ポイントカムから求めた位置と合うことも確かめる (合わなければ不一致)。
 *      そろわなければ表示と音声でやり直しを案内する。
 *    ・ポイントカムは往路で出会った順に PC1..PC4。PC1–PC2 / PC3–PC4 が選針区間。
 *      PC3 だけで PC4 がない (IPC が下がらない) ときは PC3 を無視し、PC1–PC2 だけで選針する。
 *      PC1・PC2 がなければパターンを出せないので、不一致として扱う。
 *  編み込み (仕様書 6.9.4): 空通しが済んだら SRパタコンのスタート / ストップを待つ。送信が始まったら
 *    音声で編み込み開始とキャリッジを動かす向きを案内し、LCD に向き・段とパス・目数を出す。
 *    ・各トラバース (1 方向の移動) の IPC の変化とカーソルを空通しの記録に合わせて、選針位置の針を
 *      カーソル基準で求め、選針区間の中で受け取ったパスのビットを出す (カーソル = 目1 から左右へ繰り返す)。
 *    ・最後の区間を抜けたら ACK を返す。縦2倍は同じパスで 2 回編んでから ACK。
 *    ・先読み (rev.65): SRパタコンは READY [2] の段数 (PREFETCH_DEPTH、既定 4) まで ACK を待たずにパスを送り、
 *      M5 は届いた順にキュー (ce::Engine の slot[]) へ積む。ACK のあとは先読みしてあった次のパスですぐ選針するので、
 *      通信が遅れたり途切れたりしても、先読みした分だけはデータ待ち (平編み) にならない。LCD はキューの先頭
 *      (次に編む / 編んでいるパス) を出す。ストップ・空通し・切断でキューは空にし、アプリはまだ ACK を受けていない
 *      最初のパスから送り直す。
 *    ・データが届く前に区間へ入った / 区間の途中で折り返した / 位置がずれた ときは音声で知らせる。
 *
 *  音声: SD カードの /voice/NN.wav (NN = VOICE_TEXT の番号、16bit PCM) を鳴らす。ファイルがなければブザー音。
 *  表示言語 (rev.49): LCD と WiFi 設定ページは日本語と英語。設定ページの「表示言語」かシリアルの "lang en" / "lang ja"
 *    で切り替え、NVS (lang) に保存する。英語のときの音声は /voice/en/NN.wav (なければブザー音)。
 *
 *  SRパタコンとのリンク (rev.42): 送信相手は応答 (ping への pong) が 10 分 (LINK_TIMEOUT_MS) 途絶えるまで
 *    つないだままにする (糸処理などでタブレットがスリープしても切らない)。10 分で切ったとき、または
 *    BYE なしで切れて 10 分つなぎ直さないときは音声 24 で警告する。SRパタコンの「切断」・本体の A+C で
 *    「SRパタコン接続待ち」になったら音声 23 で知らせる。
 *
 *  多色編み (仕様書 4.3.5 / 6.3):
 *    ・1 デザイン段 = N パス。2色は 1パス、3色以上は色数ぶんのパスで、最終パスが地色(色番号0)。
 *      パス p(p<N) は色番号 p の目を選針する。2パスは存在しない (N = 1, 3..8)。
 *    ・N は MODE_ENTER [6]、パレットは [7..30]、各段のパス番号/色番号は ROW_DATA 末尾で受け取る。
 *      受け取ったパス番号/色番号は段位置 (添字 mod N と送り方向) から求めた値と照合し、
 *      食い違えば NAK(code 3) を返して転送を止める (違う糸で編まないため)。
 *    ・送出はデザイン段ごとに必ず パス1→パスN の順 (アプリ側で保証)。
 *    ・縦2倍 (KF_V2) は受け取ったパスを 2 回編んでから ACK: パス1×2 → パス2×2 … → パスN×2。
 *    ・LCD はパスを重ねた合成図 (編み上がりの見た目) を描き、右上に今のパスの糸色を大きく出す。
 *      1 マーク 2×2 px。161マーク以上は全体が入らないので 1×1 px に落とす (320マークまで)。
 *      横2倍では 1 目 = 2 マークなので、81目以上で 1×1 px になる。
 *      2色・多色ともアプリから受け取った糸色でそのまま塗る (2色は選針目 = 色1 / 地 = 色0)。
 *    ・v1 クライアント (追記なし) からのフレームも受け付ける (N = 1 / 内蔵の既定色 = 白地に黒マーク)。
 *
 *  必要ライブラリ (Arduino IDE ライブラリマネージャ):
 *    - M5Unified                              (M5Stack。M5GFX 0.2.x でも 0.3.0 以降でも画面は横長になる。rev.62)
 *    - WebSockets  by Markus Sattler          → <WebSocketsServer.h>
 *    (SD / Preferences / WebServer / DNSServer は ESP32 コアに同梱)
 *  対応ボード: M5Stack Core2 / CoreS3 (CoreS3 Lite・SE・StackChan を含む) / Tab5。ボードは Arduino IDE で M5Core2 / M5CoreS3 /
 *    M5Tab5 を選ぶ (Tab5 は ESP32 コア 3.x、M5Unified 0.2.8 以降・M5GFX 0.2.11 以降。Chip Variant は本体の ESP32-P4 の版に合わせる)。
 *    それ以外の機種はキャリッジを使わない表示専用 (従来どおり即 ACK / proto v2)。
 *  パーティション: プログラムは約 1.8MB (日本語フォントを含む)。Core2・CoreS3 とも既定 (Core2 6.5MB APP /
 *    CoreS3「16M Flash (3MB APP/9.9MB FATFS)」) で入る。1.2MB APP の設定 (Default 4MB 等) では入らないので、
 *    そのときは Partition Scheme を「16M Flash (3MB APP/9.9MB FATFS)」か「Huge APP (3MB No OTA)」にする。
 *
 *  WiFi 設定 (コンパイル後に設定する):
 *    ・SD カードの /wifi.cnf (平文) から読む。1行目 = SSID、2行目 = パスワード。
 *        例)  MyHomeWiFi
 *             mypassword123
 *      行末の CR/LF と先頭の UTF-8 BOM は無視。パスワード行がなければオープン。
 *    ・wifi.cnf がない (SD なしを含む) / 形式が不正なら SSID "SilverReed" / パスワード "12345678"。
 *    ・設定ポータルで保存した接続先 (NVS) があれば、それを先に試す。wifi.cnf の内容を書き換えたら
 *      (前回読んだ内容と違えば) NVS の接続先は消して wifi.cnf を使う = 最後に設定したほうが有効。
 *    ・接続を 5 回試しても繋がらなければ設定ポータル (候補が 2 つなら交互に試す)。
 *      ポータルを 5分放置すると再起動して接続を再試行する。
 *    ・1 回は最長 12 秒待つ。SSID が見つからない・パスワードが違うなど、繋がらない理由が届いたら待たずに次へ進み、
 *      理由を LCD と設定ポータル (LCD・設定ページ) に出す (rev.75)。
 *    ・ホスト名の既定は機種ごと: Core2 = knit-m5-core2 / CoreS3 = knit-m5-core3 / Tab5 = knit-m5-tab5 (rev.75。
 *      rev.74 までは全機種 knit-m5。保存したホスト名が knit-m5 のままなら機種の既定にする)。
 *    ・手動でポータル: 起動時に A ボタン押したまま / 動作中に C ボタン 2秒 / シリアルで "setup"。
 *    ポータル: 本体が AP「KnitCtrl-XXXX」になり、LCD にパスワードと QR コードを出す。
 *      スマホ/PC で接続すると設定ページが開く (開かなければ http://192.168.4.1)。
 *      一覧から SSID を選び、パスワードとホスト名を入れて保存 → NVS に保存して再起動・接続する。
 *
 *  本体のボタン: A = 空通しを始める / B = 使わない (rev.73 までは空通しの開始側) / C 長押し = WiFi 設定ポータル /
 *    A と C の同時長押し = SRパタコンとのリンクを切る (切断要求 [85] を送り「SRパタコン接続待ち」にする。rev.37)。
 *    A は離したときに働く (C と同時に押したときは働かない)。
 *    「SRパタコン接続待ち」の画面では B = 音声の音量を下げる / C = 音量を上げる (C は短く押して離したとき。
 *    長押しは従来どおり WiFi 設定ポータル)。音量は 1〜10 の 10 段階で NVS に保存し、電源を切っても残す (rev.41)。
 *    Core2 は画面の下 (赤い丸) のタッチボタン。CoreS3 は物理ボタンがないので、画面の下 24px を
 *    左・中・右の 3 つに分けたタッチボタン (A・B・C) にし、名前を表示する。
 *  設定値と固定値 (rev.65): 配線・調整・通信・表示・プロトコルの定数は同じフォルダの config.h にまとめた。
 *    Arduino IDE ではスケッチを開くと config.h もタブで開く。
 *  ★ 実機で確かめていない前提は config.h の定数で変えられる: STITCH_RIGHTWARD (目番号の向き)、
 *    SEL_ADJ_LEFT / SEL_ADJ_RIGHT (向きごとの選針の補正。既定は EC1 と同じく左へ +1 = 1 目先行・右へ 0。rev.66)、
 *    ONS_ACTIVE_HIGH (選針出力の論理)、ONS_IDLE_MS (INP が来ないとき ONS を L にするまでの時間。0 = 使わない。rev.67)、
 *    CURSOR_RIGHTWARD (空通しでカーソルの基準にする向き)、
 *    CURSOR_LAG_LEFT / CURSOR_LAG_RIGHT (カーソルのパルスの遅れ。ロジアナでは 46 / 0)、
 *    REF_CENTER_RIGHT (区間の中央が 2 本の針の間のとき、どちらを目1 にするか)。
 *  基準目 (目1 の針。rev.64): EC1 と同じく区間ごとに、区間の中にカーソルがあればカーソル、なければ区間の中央
 *    (REF_EC1。false でいつもカーソル = rev.63 まで)。
 * ========================================================================== */

#include <M5Unified.h>
#include <WiFi.h>
#include <ESPmDNS.h>
#include <WebSocketsServer.h>
#include <Preferences.h>
#include <WebServer.h>
#include <DNSServer.h>
#include <SPI.h>
#include <SD.h>
#include "soc/gpio_reg.h"   // 割り込みの中で GPIO を直接読み書きする
#include "config.h"         // 設定値と固定値 (配線・調整・通信・表示。rev.65)

/* シリアルへの出力 (rev.68)。SERIAL_LOG = false ではログを出さず、シリアルのコマンド (pause・hist など) を処理している
   間 (g_serCmd) の返事だけ出す。USB をつないだままシリアルモニタを開いていないとき、ログで送信が詰まらないようにする */
bool g_serCmd = false;
#define SLOG_ON       (SERIAL_LOG || g_serCmd)
#define SLOGF(...)    do { if (SLOG_ON) Serial.printf(__VA_ARGS__); } while (0)
#define SLOGLN(...)   do { if (SLOG_ON) Serial.println(__VA_ARGS__); } while (0)
#define SLOGP(...)    do { if (SLOG_ON) Serial.print(__VA_ARGS__); } while (0)

// ---- 型定義 -------------------------------------------------------------------
// ※ 関数より前に置くこと。Arduino IDE は .ino の関数宣言 (プロトタイプ) を最初の関数の直前へ
//   自動で挿入するため、引数に使う型がそれより後ろにあると「does not name a type」になる。

// WiFi 設定 (NVS: ポータルで保存した接続先とホスト名)
struct NetConfig {
  char ssid[33];   // 最大32バイト (空 = 保存なし)
  char pass[64];   // WPA2: 8..63 文字 / オープンは空
  char host[33];   // 英小文字・数字・ハイフン
};

// WiFi 設定 (SD: /wifi.cnf)
enum SdWifiState { SDW_NO_CARD, SDW_NO_FILE, SDW_OK, SDW_BAD };
struct SdWifi {
  SdWifiState state;
  char     ssid[33];
  char     pass[64];
  uint32_t sig;      // 内容の指紋 (書き換え検出用)
};

// 接続候補
struct WifiCand { const char* ssid; const char* pass; const char* src; };

// WiFi の接続に失敗した理由の分類 (rev.75。LCD と設定ポータルに出す)
enum WifiFail : uint8_t { WF_NONE, WF_NO_AP, WF_SECURITY, WF_AUTH, WF_TIMEOUT, WF_OTHER };

// 割り込みと共有する値の写し (表示と STATUS 用)
struct Snap {
  uint8_t ph, err, warn, nwin, pc3, ncam, ok;
  int8_t  dir, lastDir, expDir, outDir;
  int16_t k, off, lo[2], hi[2], cam[4], ref[2];
  uint8_t refMid[2];               // 区間ごとの基準目 (カーソル基準) と、それが区間の中央か (rev.64)
  uint16_t trav;
  int16_t recN; uint8_t recE, recC;
  int16_t q; uint8_t qOk;          // キャリッジ (選針位置) の針位置 (カーソル基準) と、それが分かっているか
  uint8_t curN[2], curOvf[2];      // 空通しで検知したカーソルの数 ([0] 往路 / [1] 復路。4 まで) と、5 つ以上あったか
  int16_t curRel[2][3];            // 2 つめ以降のカーソル: その向きで最初に検知したカーソルから進行方向へ何目あとか
  uint8_t qn;                      // 先読みキューに入っているパスの数 (編んでいるパスを含む。rev.65)
  uint8_t hold, rep, bound, bRep;  // 一時停止 / 編み直し中 / 選針している / それが編み直しのパス (rev.68)
  uint32_t histN, repPos, repEnd;  // 履歴のパスの数 / 編み直すパス / 元の段 (rev.68)
  uint8_t bcno;                    // 選針しているパスの色番号 (Tab5 のキャリッジの色)
  uint8_t repWait;                 // 編み直しの最初のパスを待っている (キャリッジをポイントカムの外から左右どちらへ動かしてもよい。rev.74)
};

// ==== CARRIAGE ENGINE BEGIN ==================================================
/* キャリッジ制御エンジン (仕様書 6.9)。
   INP↑ (1目進んだ) ごとに割り込みから step() を呼び、空通しの記録と編成中の選針を行う。
   Arduino の API を使わないので、ホストの g++ で単体テストできる (CE_ISR を空に定義して切り出す)。

   座標 (すべて「カーソル基準」):
     j = カーソルの針を 0 とした、このトラバースの INP カウント (進むほど +)。
         カーソルの IN1 パルスは、右へ動くときはカーソルの針 (j = 0) で、左へ動くときは 46 目遅れて
         (j = 46) 出る (curLag。ロジアナ 2026-11-02。rev.52)。空通しで記録するカーソルのカウントは
         この遅れを引いた値 (= カーソルの針のカウント)。
         空通しでカーソルの基準にする向き (curDir。既定は右へ) 以外のトラバースは、ポイントカムの位置から
         決めた仮のカーソルを 0 とする (rev.51)。その向きでもカーソルを検知したら、遅れを引いた位置が
         仮のカーソルと合うことを確かめる (rev.52)。
     q = 選針位置の針番号。カーソルの針 (= パターンの目1) を 0、右を + とする。
         q = 向き × (j + 先行)。向き: 左へ = −1 / 右へ = +1。
     先行 (off) = rev.51 から常に 0 (遅れを引いたカーソルと IPC はどちらも選針位置で出るとみなす)。
         rev.50 までは往復のカーソルの位置から求めていた。STATUS の互換のために残す。
   ポイントカム: IPC の変化 (↑ / ↓) 1 つが 1 個のポイントカム。往路で出会った順に PC1, PC2, PC3, PC4。
     PC1–PC2 / PC3–PC4 が選針区間。奇数個 (PC4 が見つからず IPC が下がらない) なら最後の 1 個は無視。
     ポイントカムの針 (ロジアナ 2026-11-02。rev.52): ↑ は最初の H の目、↓ は最初の L の目。
       IPC の H は入口側のポイントカムの針から出口側のポイントカムの 1 つ手前の針まで (±P なら 2P 目) で、
       出口側のポイントカムの針は L。rev.51 までは ↓ の 1 つ前の目 (最後の H) をポイントカムの針として
       いたため、空通しの基準にしない向き (左へ) のトラバースで 1 目ずれていた。
       選針区間 [lo, hi] は両側のポイントカムの針を含む。IPC_GATE では H の目だけ選針するので、
       出口側のポイントカムの針は選針しない (キャリッジの IPC と同じ)。
   基準目 (パターンの目1 を置く針。rev.64): EC1 と同じく選針区間ごとに決める。区間の中にカーソルがあれば
     カーソルの針、なければ区間の中央 (両側のポイントカムの針の中央。目数が偶数で 2 本の針の間になるときは
     centerRight で右か左の針)。区間の外のカーソルは目1 にしない。区間ごとの基準目 cal.ref[w] (カーソル基準) を
     空通しで求め、その区間の目は q − ref[w] で数える。rev.63 までは区間によらずカーソルの針を目1 にしていた
     (refEC1 = 0 で戻せる)。
   ★ 実機で確かめていない前提 (調整用の定数あり):
     ・目番号はカーソルから右へ増える (stitchRight)。選針する針の補正は向きごとの selAdj (既定は EC1 と同じく左へ +1・右へ 0。rev.66)。
     ・区間の中央が 2 本の針の間になるとき、EC1 がどちらの針を目1 にするか (centerRight)。 */
#ifndef CE_ISR
#define CE_ISR IRAM_ATTR
#endif
#ifndef CE_INL
#define CE_INL inline __attribute__((always_inline))   // 割り込みの関数の中に必ず展開する (rev.68)
#endif

namespace ce {
// 上限と許容値 (MAX_EDGE・MIN_SEG・SYNC_TOL・QUEUE_LEN など) は config.h の「4. 選針エンジン」

// 段階 (STATUS [1])。PH_EVAL は割り込みが記録を終えて loop の判定待ち (外には復路として見せる)
enum : uint8_t { PH_UNCAL = 0, PH_PLACE = 1, PH_OUT = 2, PH_BACK = 3, PH_READY = 4, PH_KNIT = 5, PH_EVAL = 6 };
// 空通しの不一致の理由 (STATUS [6] のビット)。E_WRONG_DIR (逆向きに動かした) は開始側をなくした rev.74 から出さない
enum : uint8_t { E_NO_CURSOR = 1, E_MULTI_CURSOR = 2, E_NO_CAM = 4, E_CAM_COUNT = 8,
                 E_TOO_MANY = 16, E_OFF = 32, E_WRONG_DIR = 64, E_OVERFLOW = 128 };
// 編成中の警告 (STATUS [7] のビット)
enum : uint8_t { W_NODATA = 1, W_PARTIAL = 2, W_SYNC = 4 };   // rev.70・71 の 8 (編み直しで向きが違う) は rev.72 で廃止
// 割り込み → loop のイベント (EV_WRONG_DIR は rev.74 から出さない)
enum : uint8_t { EV_NONE = 0, EV_OUT_START, EV_WRONG_DIR, EV_BACK_START, EV_CAL_END,
                 EV_TRAV, EV_BIND, EV_NODATA, EV_DONE, EV_DONE_HALF, EV_PARTIAL, EV_SYNC,
                 EV_BIND_REP, EV_REP_DONE, EV_REP_END,     // 編み直し: 履歴のパスで選針を始めた / 編み終えた / 元の段まで戻った (rev.68)
                 EV_REP_MOVE,                              // (rev.72・73 の編み直し側の端へ移すトラバース。rev.74 から出さない)
                 EV_RETRAV };                              // 区間の外で止まってから同じ向きに動き出した: 新しいパスとして扱う (arg = 向き。rev.73)

struct Edge  { int16_t cnt; uint8_t rise; };   // cnt: ↑ は最初の H の目 / ↓ は最初の L の目
struct PassRec {
  int8_t  dir;                                 // −1 = 左へ / +1 = 右へ
  int16_t n;                                   // 数えた目数
  uint8_t ne; Edge e[MAX_EDGE];
  uint8_t nc; int16_t cur[MAX_CUR];
  uint8_t ovf;                                 // 記録があふれた (IPC の変化 / カーソル)
  uint8_t curOvf;                              // カーソルが MAX_CUR を超えた (STATUS [27] で知らせる)
};
struct TEdge { int16_t j; uint8_t rise; };     // 基準テンプレート: カーソル基準のカウント
struct Tmpl  { uint8_t ne; TEdge e[MAX_EDGE]; };
struct Cal {
  uint8_t ok;
  int8_t  outDir;                              // 空通しの往路の向き
  int16_t off;                                 // 先行 (目)。rev.51 から常に 0
  uint8_t ncam; int16_t cam[MAX_CAM];          // ポイントカムの針位置 q (PC1, PC2, ...)
  uint8_t nwin; int16_t lo[MAX_WIN], hi[MAX_WIN];
  int16_t ref[MAX_WIN]; uint8_t refMid[MAX_WIN];   // 区間ごとの基準目 (目1 の針。カーソル基準) と、それが区間の中央か (rev.64)
  uint8_t pc3Ignored;                          // PC3 だけあった (PC4 なし) ので無視した
  int16_t farL, farR;                          // 全区間の左端 / 右端
  Tmpl    t[2];                                // [0] 左へ / [1] 右へ のトラバースの基準
};
struct RowSlot {
  uint8_t  bits[ROW_BYTES_CE];
  int16_t  width; uint8_t h2; uint8_t repeat;  // repeat: 残りの編む回数 (縦2倍は 2)
  uint16_t row; uint8_t ctrl, pno, cno;
  uint8_t  kf, sdir;                           // keyFlags と送り方向 (表示用。rev.65)
  uint8_t  rep0, rpt;                          // 積んだときの repeat / 履歴: 何回目に編んだか (縦2倍の 1・2。rev.68)
  uint8_t  np, sess;                           // 1 デザイン段のパス数 / MODE_ENTER の通し番号 (履歴を段にまとめる。rev.68)
  int8_t   tdir;                               // 履歴: 編んだ向き (−1 = 左へ / +1 = 右へ / 0 = 不明)
};
struct Ev { uint8_t type; int16_t arg; };

struct Engine {
  // 補助 (namespace 直下に関数を置くと Arduino IDE の自動プロトタイプ生成が誤ることがあるので静的メンバにする)
  static inline CE_ISR int dIdx(int d) { return d < 0 ? 0 : 1; }
  static inline CE_ISR int iabs(int v) { return v < 0 ? -v : v; }
  // ポイントカムの針に当たるカウント (カーソル基準)。↑ は最初の H の目、↓ は最初の L の目 (rev.52)。
  static inline int tval(const Edge& e, int cur) { return e.cnt - cur; }
  static inline int roundDiv(long a, long b) { return (int)(a >= 0 ? (a + b / 2) / b : -((-a + b / 2) / b)); }

  // ---- 設定 (setup で決める) ----
  uint8_t bit0Right   = 0;   // 1 = 目ビットの bit0 が右端 (STITCH_BIT0_AT_RIGHT)
  uint8_t stitchRight = 1;   // 1 = 目番号はカーソルから右へ増える
  int8_t  selAdj[2]   = { 1, 0 };     // 選針する針の補正 (目、進行方向へ +。[0] 左へ / [1] 右へ。+1 = 1 目先行。EC1 は左へ +1・右へ 0。rev.66)
  uint8_t ipcGate     = 1;   // 1 = IPC が H の間だけ選針する (PC3 を無視したときは位置だけで判定)
  int8_t  curDir      = 1;   // 空通しでカーソルの基準にするパスの向き (+1 = 右へ / −1 = 左へ。rev.51)
  int16_t curLag[2]   = { 46, 0 };   // カーソルの IN1 パルスがカーソルの針から何目遅れて出るか ([0] 左へ / [1] 右へ。rev.52)
  int16_t uCurDiff    = 32767;       // 空通しの判定: U で検知したカーソル (遅れを引いた値) − 仮のカーソル (32767 = U にカーソルなし)
  uint8_t refEC1      = 1;   // 1 = 基準目を EC1 と同じに区間ごとに決める (rev.64) / 0 = いつもカーソルの針 (rev.63 まで)
  uint8_t centerRight = 1;   // 区間の中央が 2 本の針の間のとき 1 = 右の針 / 0 = 左の針を目1 にする (rev.64。実機未確認)

  // ---- 状態 ----
  volatile uint8_t phase = PH_UNCAL;
  /* 空通しの往路の向き (−1 = 左へ = 右端から / +1 = 右へ = 左端から / 0 = まだ決まっていない)。rev.74 から開始側は指定せず、
     キャリッジを置いて最初に動かした向きを往路にする (placeStep)。rev.73 までは開始側 (startSide) から決めていた */
  int8_t  expectDir = 0;
  uint8_t err = 0, warn = 0;
  Cal     cal;
  PassRec rec[2];            // [0] 往路 / [1] 復路

  // トラバース (キャリッジの 1 方向の移動。ICD が変わったら次のトラバース)
  int8_t  dir = 0, lastDir = 0;
  int16_t k = 0;             // このトラバースで数えた目 (最初の INP = 0)
  uint8_t ipcPrev = 0, segOpen = 0;
  uint8_t ipcHist = 0;       // IPC の履歴 (bit n = n クロック前のレベル。bit0 = 今。遅れて選針する針の IPC を見る。rev.66)
  int16_t riseAt = 0;

  // 編成
  uint8_t anchored = 0, eIdx = 0, svA = 0, svE = 0;
  int16_t j = 0, svJ = 0, q = 0;
  uint8_t bound = 0, done = 0, tried = 0, seen = 0, syncSaid = 0, inWin = 0;
  uint8_t skipNext = 0, noBind = 0;   // 途中で折り返した直後のトラバースは選針しない (区間の中から出発するため)
  /* 区間の外 (進む向きのポイントカムをすべて過ぎた先) まで出たか / そのあと止まったか (rev.73)。キャリッジをリリースして数えずに
     (INP なしで) 反対側へ移し、また同じ向きに編むと、ICD が変わらないので同じトラバースが続いて見え、位置がずれて
     (警告 4・音声 15) そのパスも選針しなかった。区間の外で止まったあと同じ向きに動き出したら、新しいトラバースにする */
  uint8_t past = 0, restartPending = 0;
  /* 先読みキュー (rev.65): 受け取ったパスを届いた順に積む FIFO。先頭 slot[qHead] が次に編む (編んでいる) パスで、
     編み終えたら (縦2倍は 2 回目) 取り除いて ACK を返す。途中で折り返したときと縦2倍の 1 回目は先頭に残す。
     割り込みは先頭だけを読み、loop は末尾へだけ書くので、満杯 (QUEUE_LEN) でなければぶつからない。
     rev.64 までは 2 枚のスロット (armSlot / curSlot) で、次のパスは ACK のあとに届くのを待っていた。 */
  RowSlot slot[QUEUE_LEN];
  uint8_t qHead = 0, qCnt = 0;
  uint8_t curSlot = 0;                 // 編んでいるパスのスロット (= bind したときの qHead)
  RowSlot* bs = nullptr;               // 選針しているパス (先読みキューの先頭 slot[curSlot] か、編み直しの履歴のパス。rev.68)
  uint8_t bRep = 0;                    // bs が編み直しの履歴のパス
  /* 本体での一時停止と編み直し (rev.68)。
     hist は編み終えたパス (縦2倍は 1 回目と 2 回目を別に) のリングで、setup で確保する (PSRAM があれば PSRAM)。
     割り込みが complete() で histN の位置へ写して histN を進める。loop は histN より前だけを読む。
     ・hold = 1 (一時停止): bind しない (そのトラバースは平編み。データ待ちの警告も出さない)。キューと ACK はそのまま。
     ・rep = 1 (編み直し): キューの先頭ではなく履歴の repPos のパスで選針し、編み終えたら repPos を進める (ACK は返さない)。
       repEnd (戻すと決めたときの histN = 元の段) まで来たら rep を 0 にして EV_REP_END。編み直しの間 hold は 1。 */
  RowSlot* hist = nullptr;
  uint16_t histCap = 0;
  uint32_t histN = 0;                  // これまでに覚えたパスの数 (次に覚えるパスの番号。hist[番号 % histCap])
  uint8_t  hold = 0, rep = 0;
  uint32_t repPos = 0, repEnd = 0;
  /* 編み直しの最初のパスをまだ編み終えていない (rev.72)。編み直しはいつもキャリッジが進む向きで編む (rev.74。rev.72・73 は
     編み直し側 repFirst = 右側 / 左側を決めると、その端へ移すトラバースを選針しなかった) */
  uint8_t  repNew = 0;
  uint8_t  armNp = 1, armSess = 0;     // arm で積むパスに付ける パス数・MODE_ENTER の通し番号
  uint16_t travDone = 0;     // 編み終えたトラバースの数 (編み込み開始から)
  uint8_t ons = 0;           // 選針出力 (1 = 選針)
  uint32_t inpTotal = 0;

  Ev ev[16]; volatile uint8_t evHead = 0, evTail = 0;

  // ---------------------------------------------------------------- 割り込み側
  CE_ISR void push(uint8_t t, int16_t a) {
    uint8_t h = evHead, nx = (uint8_t)((h + 1) & 15);
    if (nx == evTail) return;                  // あふれたら捨てる
    ev[h].type = t; ev[h].arg = a; evHead = nx;
  }

  // INP↑ ごと。icdH: 1 = 左へ (左←右) / ipcH: 1 = パターン出力区間 / in1: 前回から IN1 の L パルスがあった
  CE_ISR void step(uint8_t icdH, uint8_t ipcH, uint8_t in1) {
    inpTotal++;
    int8_t d = icdH ? -1 : 1;
    if (d != dir) beginTrav(d, ipcH);
    else if (restartPending) { beginTrav(d, ipcH); push(EV_RETRAV, d); }   // 区間の外で止まってから同じ向き (rev.73)
    else if (k < 30000) k++;
    ipcHist = (uint8_t)((ipcHist << 1) | (ipcH ? 1 : 0));
    uint8_t cur = in1 ? 1 : 0;                 // カーソル (走り始めでも数える。rev.51)
    uint8_t ph = phase;
    if (ph == PH_PLACE)                       placeStep(d, ipcH);
    else if (ph == PH_OUT || ph == PH_BACK)   recStep(ipcH, cur);
    else if (ph == PH_READY || ph == PH_KNIT) knitStep(ipcH, cur);
    else                                      ons = 0;
    ipcPrev = ipcH;
  }

  CE_ISR void beginTrav(int8_t d, uint8_t ipcH) {
    if (dir != 0) endTrav();
    dir = d; lastDir = d; k = 0; ipcPrev = ipcH; segOpen = ipcH;
    ipcHist = ipcH ? 0xFF : 0;                 // 走り始めより前の針は今の IPC とみなす (区間の中から出発したら noBind)
    anchored = 0; eIdx = 0; done = 0; tried = 0; seen = 0; syncSaid = 0; inWin = 0;
    noBind = skipNext; skipNext = 0; past = 0; restartPending = 0;
    uint8_t ph = phase;
    /* 往路でポイントカム (IPC の変化) を一度も通らずに向きが変わった: その動きは往路に数えず、新しい向きで往路をやり直す (rev.74)。
       端に置いたキャリッジは、ICD が端へ寄せたときの向きのまま動き出し、数目遅れて切り替わる (dirlag)。開始側を指定しないので、
       その数目を往路、本当の往路を復路と数えると毎回不一致になる。動かし始めのガタつきもここで捨てる */
    if (ph == PH_OUT && rec[0].ne == 0) { beginOut(d); return; }
    if (ph == PH_OUT)       { phase = PH_BACK; startRec(1, d); push(EV_BACK_START, d); }
    else if (ph == PH_BACK) { phase = PH_EVAL; push(EV_CAL_END, 0); }
    else if (ph == PH_READY || ph == PH_KNIT) push(EV_TRAV, d);
  }

  CE_ISR void endTrav() {
    if (bound && !done) {                      // 区間を編み終える前に折り返した → 同じ段をもう一度 (先頭に残す)
      warn |= W_PARTIAL; skipNext = 1; push(EV_PARTIAL, (int16_t)bs->row);
    }
    bound = 0;
  }

  CE_ISR void startRec(int i, int8_t d) {
    PassRec& r = rec[i];
    r.dir = d; r.n = 0; r.ne = 0; r.nc = 0; r.ovf = 0; r.curOvf = 0;
  }

  /* キャリッジを置いて動かし始めた = 往路の始まり。最初に動いた向きを往路にする (rev.74。左右どちらの端からでもよい)。
     rev.73 までは指定した開始側の向きだけを待ち、逆向きに WRONG_DIR_N 目動くと「向きが違う」(E_WRONG_DIR) にしていた */
  CE_ISR void placeStep(int8_t d, uint8_t ipcH) {
    k = 0; ipcPrev = ipcH; segOpen = ipcH;
    beginOut(d);
  }
  // 往路の記録を d の向きで始める (やり直しも)。前の空通しの復路の記録も消す (STATUS のカーソル検知に古い値を出さない)
  CE_ISR void beginOut(int8_t d) {
    expectDir = d;
    phase = PH_OUT; startRec(0, d); startRec(1, (int8_t)-d); rec[0].n = 1; push(EV_OUT_START, d);
  }

  CE_ISR void addEdge(PassRec& r, int16_t cnt, uint8_t rise) {
    if (r.ne < MAX_EDGE) { r.e[r.ne].cnt = cnt; r.e[r.ne].rise = rise; r.ne++; } else r.ovf = 1;
  }

  CE_ISR void recStep(uint8_t ipcH, uint8_t cur) {
    PassRec& r = rec[phase == PH_OUT ? 0 : 1];
    r.n = k + 1;
    // カーソルは両方の向きで記録する。左へ動くときのパルスは 46 目遅れて出るので、遅れを引いて
    // カーソルの針のカウントにする (rev.52)
    if (cur) { if (r.nc < MAX_CUR) r.cur[r.nc++] = (int16_t)(k - curLag[dIdx(r.dir)]); else r.curOvf = 1; }
    if (ipcH && !ipcPrev) {
      segOpen = 0; riseAt = k; addEdge(r, k, 1);
    } else if (!ipcH && ipcPrev) {
      if (segOpen) { segOpen = 0; if (k >= MIN_SEG) addEdge(r, k, 0); }   // カム区間の中から出発: ↑ はない
      else if (k - riseAt < MIN_SEG) { if (r.ne) r.ne--; }   // 短い H は ↑ ごと取り消す
      else addEdge(r, k, 0);
    }
  }

  /* 選針し得るトラバースか: 送信中で一時停止していない、または編み直し中 (rev.69)。それ以外 (ストップのあと・空通し完了の待機・
     一時停止中) はキャリッジを途中で動かしたり折り返したりするので、位置ずれを知らせない (警告 4 と音声 15「空通しをやり直して
     ください」を出さない)。位置は数え続け、次のトラバースで IPC の変化から合わせ直す */
  CE_ISR uint8_t live() const { return (phase == PH_KNIT && !hold) || rep; }

  CE_ISR void syncErr() {
    if (!live()) return;
    warn |= W_SYNC;
    if (!syncSaid) { syncSaid = 1; push(EV_SYNC, j); }
  }

  // IPC の変化で位置を合わせる。テンプレート (同じ向きの空通し) のうち、
  // 位置が分かっていれば予測に一番近い同種の変化、分かっていなければ順番どおりの変化に合わせる。
  CE_ISR void anchorEdge(uint8_t rise) {
    const Tmpl& T = cal.t[dIdx(dir)];
    int idx = -1;
    if (anchored) {
      int best = SYNC_TOL + 1;
      for (int i = eIdx; i < T.ne; i++)
        if (T.e[i].rise == rise) { int dd = iabs(T.e[i].j - j); if (dd < best) { best = dd; idx = i; } }
      if (idx < 0) { syncErr(); return; }      // 予測と合わない: 位置は数え続ける
    } else {
      for (int i = eIdx; i < T.ne; i++) if (T.e[i].rise == rise) { idx = i; break; }
      if (idx < 0) return;
    }
    j = T.e[idx].j; anchored = 1; eIdx = (uint8_t)(idx + 1);
  }

  CE_ISR int winOf(int qq) const {
    for (int w = 0; w < cal.nwin; w++) if (qq >= cal.lo[w] && qq <= cal.hi[w]) return w;
    return -1;
  }

  CE_ISR uint8_t patBit(int qn) const {
    const RowSlot& s = *bs;
    int M = s.width * (s.h2 ? 2 : 1);
    if (M <= 0) return 0;
    int m = stitchRight ? qn : -qn;
    m %= M; if (m < 0) m += M;
    int st = s.h2 ? (m >> 1) : m;
    int b = bit0Right ? (s.width - 1 - st) : st;
    return (uint8_t)((s.bits[b >> 3] >> (b & 7)) & 1);
  }

  /* 履歴の読み書き (rev.68)。割り込みの bind・complete (IRAM) から呼ぶので、必ずその場に展開し (CE_INL)、memcpy などの
     関数を呼ばない (ESP32-S3 では IRAM の関数から別の関数を呼ぶとリテラルの置き場所でリンクできないことがある) */
  // 履歴のパス a が残っているか (リングで上書きされていない)
  CE_INL bool histHas(uint32_t a) const { return hist && histCap && a < histN && histN - a <= histCap; }
  // 編み終えたパスを履歴に写す (rpt = 縦2倍の何回目か)
  CE_INL void histAdd(const RowSlot& s, uint8_t rpt) {
    if (!hist || !histCap) return;
    RowSlot& h = hist[histN % histCap];
    const uint8_t* src = (const uint8_t*)&s;
    volatile uint8_t* dst = (volatile uint8_t*)&h;   // volatile: コンパイラが memcpy に置き換えないように
    for (unsigned i = 0; i < sizeof(RowSlot); i++) dst[i] = src[i];
    h.repeat = 1; h.rpt = rpt; h.tdir = dir;
    histN++;
  }

  CE_ISR void bind() {
    if (rep) {                                 // 編み直し: 履歴の repPos のパスで選針する (rev.68)
      if (histHas(repPos)) {
        /* キャリッジが進む向きで編む (パスを前に編んだ向きと違ってもよい。選針は向きによらない。rev.72)。rev.74 から端は決めない
           (rev.72・73 は編み直し側を右側 / 左側にすると、その端へ移すトラバースは選針しなかった。rev.70・71 はパスを編んだ向きと
           違うトラバースでは選針しなかった) */
        bs = &hist[repPos % histCap]; bRep = 1; bound = 1; seen = 0; push(EV_BIND_REP, (int16_t)bs->row);
      }
      else { rep = 0; push(EV_REP_END, -1); }  // 履歴にない (起きないはず)
      return;
    }
    if (hold) return;                          // 本体で一時停止: このトラバースは平編み (データ待ちの警告は出さない。rev.68)
    if (qCnt) { curSlot = qHead; bs = &slot[curSlot]; bRep = 0; bound = 1; seen = 0; push(EV_BIND, (int16_t)bs->row); }
    else { warn |= W_NODATA; push(EV_NODATA, 0); }
  }

  CE_ISR void complete() {
    bound = 0; done = 1;
    RowSlot& s = *bs;
    if (seen != (uint8_t)((1 << cal.nwin) - 1)) {     // 区間の途中から編み始めた → 先頭に残してもう一度
      warn |= W_PARTIAL; push(EV_PARTIAL, (int16_t)s.row); return;
    }
    travDone++;
    warn &= (uint8_t)~(W_PARTIAL | W_NODATA);
    if (!syncSaid) warn &= (uint8_t)~W_SYNC;   // このパスは位置が合っていた: 位置ずれの警告を消す (rev.73。それまではストップまで残った)
    if (bRep) {                                // 編み直しのパス: ACK は返さず次のパスへ。元の段まで来たら終わり (rev.68)
      repPos++; repNew = 0;
      if (repPos >= repEnd) { rep = 0; push(EV_REP_END, (int16_t)s.row); }
      else push(EV_REP_DONE, (int16_t)s.row);
      return;
    }
    histAdd(s, (uint8_t)(s.rep0 - s.repeat + 1));    // 編み直しのために覚える (縦2倍は 1 回目と 2 回目を別に。rev.68)
    if (s.repeat > 1) { s.repeat--; push(EV_DONE_HALF, (int16_t)s.row); }
    else {                                     // 編み終えた: 先頭から取り除き、次のパス (あれば) が先頭になる
      s.repeat = 0;
      qHead = (uint8_t)((qHead + 1) % QUEUE_LEN); qCnt--;
      push(EV_DONE, (int16_t)s.row);
    }
  }

  CE_ISR void knitStep(uint8_t ipcH, uint8_t cur) {
    ons = 0;
    if (!cal.ok) return;
    if (anchored) j++;
    if (cur) {                                 // カーソルのパルスで合わせ直す。左へ動くときは 46 目遅れて出るので
      int jc = curLag[dIdx(dir)];              //   そのときの j は 46 (rev.52。rev.51 は右へ動くときだけ使っていた)
      if (anchored && iabs(j - jc) > SYNC_TOL) syncErr();
      j = (int16_t)jc; anchored = 1;
    }
    if (ipcH && !ipcPrev) {
      segOpen = 0; riseAt = k; svA = anchored; svJ = j; svE = eIdx; anchorEdge(1);
    } else if (!ipcH && ipcPrev) {
      if (segOpen) { segOpen = 0; if (k >= MIN_SEG) anchorEdge(0); }    // カム区間の中から出発: ↑ はない
      else if (k - riseAt < MIN_SEG) {         // 短い H (ノイズ) は ↑ の位置合わせを取り消す
        anchored = svA; j = svA ? (int16_t)(svJ + (k - riseAt)) : 0; eIdx = svE;
      } else anchorEdge(0);
    }
    inWin = 0;
    if (!anchored) return;
    q = (int16_t)(dir * (j + cal.off));        // キャリッジ (選針位置) の針
    {                                          // この向きのポイントカムの変化 (ポイントカム3 を含む) をすべて過ぎて、その先まで出た (rev.73)
      const Tmpl& T = cal.t[dIdx(dir)];
      if (T.ne && eIdx >= T.ne && j > T.e[T.ne - 1].j + SYNC_TOL) past = 1;
    }
    /* 選針する針 qs = q + 向き × selAdj (rev.66。向きごと)。selAdj +1 (EC1 の左へ) では 1 目先 (進行方向の前) の針の柄を
       今のクロックで出す: 入口側のポイントカムの針 (IPC↑) のクロックで 1 つ先の針、出口の 1 つ手前のクロックで出口側の
       ポイントカムの針の柄を出し、出口側の針のクロック (IPC が L) は平編み (EC1 と同じ)。区間・区間を抜けた判定は qs で行う。
       ゲートは、先行と 0 なら今の IPC、遅れ (負) なら qs の針を通ったクロック (−selAdj クロック前) の IPC で見る。
       rev.65 までは selAdj 0 で、今の針と今の IPC で選針していた。 */
    const int a = selAdj[dIdx(dir)];
    const int qs = q + dir * a;
    int w = winOf(qs);
    if (w >= 0) {
      inWin = 1;
      uint8_t ipcAt = a < 0 ? (uint8_t)((ipcHist >> (-a)) & 1) : ipcH;   // 選針する針で IPC が H だったか (先行なら今の IPC)
      uint8_t gate = (cal.pc3Ignored || !ipcGate || ipcAt) ? 1 : 0;
      if ((phase == PH_KNIT || rep) && !bound && !done && !tried && !noBind && gate) { tried = 1; bind(); }   // 編み直しは送信していなくても (rev.68)
      if (bound) { seen |= (uint8_t)(1 << w); if (gate) ons = patBit(qs - cal.ref[w]); }   // 区間の基準目から数える (rev.64)
    } else if (bound && (dir < 0 ? qs < cal.farL : qs > cal.farR)) {
      complete();
    }
  }

  // ---------------------------------------------------------------- loop 側 (呼ぶ側で割り込みを止める)
  bool pop(Ev& e) {
    if (evTail == evHead) return false;
    e = ev[evTail]; evTail = (uint8_t)((evTail + 1) & 15);
    return true;
  }

  /* 空通しを始める (キャリッジを置いて動かすのを待つ)。開始側は指定しない: 最初に動いた向きが往路 (rev.74)。
     いる側 (lastDir = 最後に動いた向き) は数えた動きのまま変えない (rev.73 までは開始側に置いたとみなして書き換えていた) */
  void startCal() {
    expectDir = 0;
    phase = PH_PLACE; err = 0; warn = 0; cal.ok = 0;
    bound = 0; done = 1; qCnt = 0; ons = 0;
    hold = 0; rep = 0; bRep = 0; repPos = repEnd = histN;   // 一時停止と編み直しは終わり (履歴は残す。rev.68)
    startRec(0, 0); startRec(1, 0);            // 前の空通しの記録 (カーソル検知) を消す
  }
  // キャリッジが止まった。区間の外まで出ていたら、次に同じ向きに動き出したときは新しいトラバースにする (rev.73)
  void idle() { if (past && (phase == PH_READY || phase == PH_KNIT)) restartPending = 1; }
  // 空通しの開始側 (STATUS [5]): 0 = 右端 / 1 = 左端 / 2 = まだ決まっていない (往路を動かし始める前。rev.74)
  uint8_t startSideCode() const { return expectDir < 0 ? 0 : expectDir > 0 ? 1 : 2; }

  // 復路の終わり (止まったまま一定時間) を loop が判定したとき
  bool endBackByIdle() {
    if (phase != PH_BACK || rec[1].n < 2) return false;
    phase = PH_EVAL; return true;
  }

  // 不一致: 置いて動かすのを待つところへ戻る。次に動かした向きを往路にする (どちらの端からでもよい。rev.74)
  uint8_t fail(uint8_t e) { err = e; cal.ok = 0; phase = PH_PLACE; expectDir = 0; return e; }

  // 往復の記録からポイントカム・カーソルを求めて照合する。0 = 一致
  // curDir の向きのパス (V) でカーソルを 0 としたポイントカムの針位置を求め (rev.51)、もう一方のパス (U) は
  // ポイントカムの位置から仮のカーソルのカウントを求める。どのポイントカムでも同じ値 (±OFF_TOL) になれば
  // 往復の間隔がそろっている。U でもカーソルを検知したら (左へ動くときは 46 目の遅れを引いた値)、
  // 仮のカーソルと ±OFF_TOL で合うことも確かめる (rev.52。U の端まで動かさずパルスがないときは確かめない)。
  uint8_t evaluate() {
    const PassRec& a = rec[0];                 // 往路
    const PassRec& b = rec[1];                 // 復路
    const bool vOut = (a.dir == curDir);       // カーソルの基準にするのが往路か
    const PassRec& v = vOut ? a : b;           // カーソルの基準にするパス
    const PassRec& u = vOut ? b : a;           // ポイントカムで合わせ、カーソルで確かめるパス
    uint8_t e = 0;
    uCurDiff = 32767;
    if (a.ovf || b.ovf || v.curOvf) e |= E_OVERFLOW;
    if (v.nc == 0) e |= E_NO_CURSOR;
    else if (v.nc > 1 || u.nc > 1) e |= E_MULTI_CURSOR;
    int n = a.ne;
    if (a.ne == 0 && b.ne == 0) e |= E_NO_CAM;
    else if (a.ne != b.ne) e |= E_CAM_COUNT;
    else if (n > MAX_CAM) e |= E_TOO_MANY;
    else if (n < 2) e |= E_NO_CAM;             // PC2 がない = 選針区間がない
    if (e) return fail(e);
    int cv = v.cur[0];
    int qv[MAX_CAM];                           // v で出会った順のポイントカムの針位置 (カーソル基準、右が +)
    for (int i = 0; i < n; i++) qv[i] = v.dir * tval(v.e[i], cv);
    long sum = 0; int mn = 1 << 30, mx = -(1 << 30);
    for (int i = 0; i < n; i++) {              // u で i 番めのポイントカムは v の n−1−i 番め
      int cu = u.e[i].cnt - u.dir * qv[n - 1 - i];
      sum += cu; if (cu < mn) mn = cu; if (cu > mx) mx = cu;
    }
    if (mx - mn > 2 * OFF_TOL) return fail(E_OFF);
    int cu = roundDiv(sum, n);                 // u の仮のカーソルのカウント
    if (u.nc == 1) {                           // 遅れを引いたカーソルと合わなければ不一致 (rev.52)
      uCurDiff = (int16_t)(u.cur[0] - cu);
      if (iabs(uCurDiff) > OFF_TOL) return fail(E_OFF);
    }
    Cal& c = cal;
    c.off = 0; c.outDir = a.dir; c.ncam = (uint8_t)n;
    for (int i = 0; i < n; i++) c.cam[i] = (int16_t)(vOut ? qv[i] : qv[n - 1 - i]);   // PC1.. は往路の順
    c.nwin = (uint8_t)(n / 2); c.pc3Ignored = (n == 3);
    c.farL = 32767; c.farR = -32767;
    for (int w = 0; w < c.nwin; w++) {
      int p = c.cam[2 * w], r = c.cam[2 * w + 1];
      c.lo[w] = (int16_t)(p < r ? p : r); c.hi[w] = (int16_t)(p < r ? r : p);
      if (c.lo[w] < c.farL) c.farL = c.lo[w];
      if (c.hi[w] > c.farR) c.farR = c.hi[w];
      // 基準目 (rev.64): 区間の中にカーソル (0) があればカーソル、なければ区間の中央 (EC1 と同じ)
      if (!refEC1 || (c.lo[w] <= 0 && 0 <= c.hi[w])) { c.ref[w] = 0; c.refMid[w] = 0; }
      else {
        int sum = c.lo[w] + c.hi[w];             // 中央 × 2。奇数なら 2 本の針の間 (±1 して偶数にしてから割る)
        c.ref[w] = (int16_t)((sum & 1) ? (sum + (centerRight ? 1 : -1)) / 2 : sum / 2);
        c.refMid[w] = 1;
      }
    }
    for (int w = c.nwin; w < MAX_WIN; w++) { c.ref[w] = 0; c.refMid[w] = 0; }
    Tmpl& tv = c.t[dIdx(v.dir)];
    Tmpl& tu = c.t[dIdx(u.dir)];
    tv.ne = v.ne; for (int i = 0; i < v.ne; i++) { tv.e[i].j = (int16_t)(v.e[i].cnt - cv); tv.e[i].rise = v.e[i].rise; }
    tu.ne = u.ne; for (int i = 0; i < u.ne; i++) { tu.e[i].j = (int16_t)(u.e[i].cnt - cu); tu.e[i].rise = u.e[i].rise; }
    c.ok = 1; err = 0; phase = PH_READY;
    return 0;
  }

  // 編み込みの開始 / 停止 (どちらも先読みキューを空にする)。編み直しのパスを編んでいる途中なら、そのパスは続ける (rev.68)
  bool repBound() const { return bound && bRep; }
  void startKnit() { if (cal.ok) { phase = PH_KNIT; travDone = 0; warn = 0; if (!repBound()) { done = 1; bound = 0; } qCnt = 0; } }
  /* ストップでは空通しの結果 (ポイントカム・カーソルの位置) は消さない。編み込み中の警告 (データ待ち・折り返し・位置ずれ) は
     消し、スタートし直したときに空通しを求めない (rev.69) */
  void stopKnit()  {
    if (phase == PH_KNIT) phase = cal.ok ? PH_READY : PH_UNCAL;
    if (!repBound()) { bound = 0; done = 1; ons = 0; }
    qCnt = 0; warn = 0;
  }
  /* 空通しの結果を消す (SRパタコンとの接続を解除したとき。rev.69)。一時停止と編み直しも終わる (履歴は残す)。
     空通しで検知したカーソルの記録も消す (STATUS に古い値を出さない) */
  void uncal() {
    phase = PH_UNCAL; err = 0; warn = 0; cal.ok = 0; expectDir = 0;
    bound = 0; done = 1; qCnt = 0; ons = 0;
    hold = 0; rep = 0; bRep = 0; repPos = repEnd = histN;
    startRec(0, 0); startRec(1, 0);
  }

  // ---- 一時停止と編み直し (loop 側。割り込みを止めて呼ぶ。rev.68)
  // 履歴のパス a から編み直す。区間で選針している間は変えない (false)。a は元の段 (repEnd) より前
  /* 区間で選針しているパスをやめる (rev.73)。キャリッジをポイントカムの間でリリースして一時停止し、数えずに外へ出したときは
     区間を抜けたことが分からず、選針したまま (bound) になって戻す・消去を受け付けなかった。先読みのパスは先頭に残り (ACK なし)、
     あとでもう一度編む。編み直しのパスは編み終えていないことにする。次に動き出したら新しいトラバースとして位置を合わせ直す */
  void abandon() {
    if (bound) { bound = 0; done = 1; bRep = 0; ons = 0; }
    restartPending = 1;
  }
  /* 段を変えたら、キャリッジはポイントカムの外から動き出すので、次のトラバースは新しく始めてポイントカムで位置を合わせ直す
     (同じ向きでも。位置が予測と違っても位置ずれにしない。rev.73)。区間で選針していれば、そのパスはやめる (一時停止中だけ) */
  bool rewindTo(uint32_t a) {
    if (!histHas(a) || (bound && !hold)) return false;
    uint32_t end = rep ? repEnd : histN;
    if (a >= end) return false;
    abandon();
    repEnd = end; repPos = a; rep = 1; hold = 1; repNew = 1;
    warn &= (uint8_t)~W_SYNC;
    return true;
  }
  // 編み直しをやめる (元の段に戻す)。編み直しのパスを選針している間はやめない
  bool rewindCancel() {
    if (bound && !hold) return false;
    abandon();                                 // 元の段に戻す: 次のトラバースは新しく始める (rev.73)
    rep = 0; repPos = repEnd = histN;
    return true;
  }
  /* 覚えているパターン (編み直しの履歴・先読みのキュー) を消す (rev.70)。編み直しの段もやめ、一時停止も解く。
     キャリッジが区間で選針している間は消さない (false)。送信中は呼ばない */
  bool clearPatterns() {
    if (bound && !hold) return false;
    abandon();
    histN = 0; rep = 0; hold = 0; bRep = 0; repPos = repEnd = 0; qCnt = 0; bs = nullptr;
    return true;
  }
  /* 編み終えたパスの履歴 (表示している編んだ段・編み直しの記憶) だけを消す (送信中の「消去」。rev.72)。先読みのキュー
     (SRパタコンが ACK を待っているパス) と一時停止はそのまま。編み直しはやめる。区間で選針している間は消さない (false) */
  bool clearHist() {
    if (bound && !hold) return false;
    if (bRep) abandon();                       // 編み直しのパスを選針していればやめる (先読みのパスはそのまま。rev.73)
    histN = 0; rep = 0; bRep = 0; repPos = repEnd = 0;
    return true;
  }
  // 編み直しの最初のパスを待っている (まだ選針していない)。キャリッジをポイントカムの外から左右どちらへ動かしてもよい (rev.74)
  uint8_t repWaiting() const { return (rep && repNew && !(bound && bRep)) ? 1 : 0; }

  // 1 パス分のデータを先読みキューの末尾へ積む (縦2倍は repeat = 2)。満杯なら false
  bool arm(const uint8_t* bits, int width, uint8_t h2, uint8_t repeat, uint16_t row, uint8_t ctrl, uint8_t pno, uint8_t cno,
           uint8_t kf, uint8_t sdir) {
    if (qCnt >= QUEUE_LEN) return false;
    RowSlot& r = slot[(qHead + qCnt) % QUEUE_LEN];
    int nb = (width + 7) >> 3; if (nb > ROW_BYTES_CE) nb = ROW_BYTES_CE;
    for (int i = 0; i < ROW_BYTES_CE; i++) r.bits[i] = i < nb ? bits[i] : 0;
    r.width = (int16_t)width; r.h2 = h2; r.repeat = repeat ? repeat : 1;
    r.row = row; r.ctrl = ctrl; r.pno = pno; r.cno = cno; r.kf = kf; r.sdir = sdir;
    r.rep0 = r.repeat; r.rpt = 0; r.np = armNp; r.sess = armSess; r.tdir = 0;
    qCnt++;
    return true;
  }
  // 先頭 (次に編む / 編んでいるパス) を写す。キューが空なら false
  bool head(RowSlot& out) const { if (!qCnt) return false; out = slot[qHead]; return true; }

  // 表示・STATUS 用
  int8_t nextDir() const { return lastDir ? (int8_t)-lastDir : expectDir; }
};

}  // namespace ce
// ==== CARRIAGE ENGINE END ====================================================

// ---- Tab5 の画面で関数の引数に使う型 (rev.68) ------------------------------------
// Arduino IDE は .ino の関数の宣言 (プロトタイプ) を自動で作り、最初の関数 (isCoreS3Family) の前に入れる。
// 関数の引数に使う型はそれより前で定義しておく。後ろで定義すると「'T5Bands' was not declared in this scope」になる。
static const int T5_MAXBANDS = 80;         // パターンに並べる段の最大 (T5_MID_H / T5_ROW_MIN = 72 より多く)
// パターン (編み終えた段・次の段・編み直しの枠)
struct T5Band { uint32_t s, e; uint8_t head; };            // 履歴の [s, e) と、先読みの先頭のパスを含むか
struct T5Bands {
  T5Band b[T5_MAXBANDS]; int n, iRep, px, bh, marks, width; uint8_t flags;
  uint32_t N, repPos, repEnd; uint8_t rep, hold, hasHead; ce::RowSlot head;
};
// ボタンの表示
// icon: 1 停止 / 2 再開 / 3 ▲ / 4 ▼。mk >= 0 なら下の行を「l2 ■ l2b」にし、■ をその色で塗る (rev.72・73 の空通し位置・編直し位置で使った。rev.74 から使うボタンはない)
struct T5BtnView { const char* l1; const char* l2; bool en; uint16_t accent; uint8_t icon; const char* l2b = nullptr; int32_t mk = -1; };

// ---- 機種 (機種ごとのピンは config.h) -------------------------------------------
static const char* FW_REV = "rev.75";      // ファームウェアの版 (Tab5 のヘッダー・起動画面・シリアル)
static bool isCoreS3Family(m5::board_t b) {
  return b == m5::board_t::board_M5StackCoreS3 || b == m5::board_t::board_M5StackCoreS3SE || (int)b == BOARD_STACKCHAN;
}
// M5Stack Tab5 (rev.68)。新しい版の Tab5X も同じに扱う
static bool isTab5(m5::board_t b) { return (int)b == BOARD_TAB5 || (int)b == BOARD_TAB5X; }
// 機種ごとのホスト名の既定値 (rev.75。config.h)。M5.begin のあとに呼ぶ
static const char* defaultHost() {
  auto b = M5.getBoard();
  if (isTab5(b)) return HOSTNAME_TAB5;
  if (isCoreS3Family(b)) return HOSTNAME_CORES3;
  if (b == m5::board_t::board_M5StackCore2) return HOSTNAME_CORE2;
  return HOSTNAME_DEFAULT;
}
/* 表示と操作のモード (rev.68): 起動時に機種で決める。
   UI_SMALL = Core2・CoreS3 (320×240、A・B・C のボタン) / UI_TAB5 = Tab5 (1280×720、タッチの画面のボタン) */
enum : uint8_t { UI_SMALL = 0, UI_TAB5 = 1 };
uint8_t g_ui = UI_SMALL;
bool    g_t5PatDirty = true;               // Tab5: パターン (編んだ段・編み直しの枠) を描き直す
bool    g_t5TopDirty = true;               // Tab5: 方向表示とベッドを描き直す
bool    g_t5BtnDirty = true;               // Tab5: ボタンを描き直す

// ---- ビット並び (STITCH_BIT0_AT_RIGHT は config.h) -------------------------------
static inline bool stitchMarked(const uint8_t* bits, int width, int visualLeftIdx) {
  // visualLeftIdx: 0 = 画面左端
  int d = STITCH_BIT0_AT_RIGHT ? (width - 1 - visualLeftIdx) : visualLeftIdx;
  return (bits[d >> 3] >> (d & 7)) & 1;
}

// ---- 多色編みのパス規約 (アプリの passColorNo / expandPassRows と一致) -------
static inline bool validPassCount(int n) { return n == 1 || (n >= 3 && n <= MAX_PASS); }
// パス pno(1起点) が担当する色番号。最終パスは地色(色0)。1パス(2色)はパス1=色1。
static inline int passColorNo(int pno, int n) { return (n >= 2 && pno == n) ? 0 : pno; }
// 送出段の添字からパス番号を求める。dir=0(段+) は段内のパスが逆順に積まれている。
static inline int passOfIdx(int idx, int n, uint8_t dir) {
  int k = idx % n;
  return dir == 0 ? n - k : k + 1;
}

// ---- 表示レイアウト (定数は config.h) ------------------------------------------
static int       PAT_H  = SCR_H - PAT_Y;   // = 80 (CoreS3 は下の BTNBAR_H をタッチボタンにするので 56)
static int       g_btnBarH = 0;            // 画面の下のタッチボタンの高さ (CoreS3 だけ BTNBAR_H)
static inline int markCount(int width, uint8_t flags);   // 前方宣言
static inline int markPx(int width, uint8_t flags) {
  return markCount(width, flags) > SCR_W / MARK_PX_BIG ? MARK_PX_MIN : MARK_PX_BIG;
}

static inline uint16_t rgb565(uint8_t r, uint8_t g, uint8_t b) {
  return (uint16_t)(((r & 0xF8) << 8) | ((g & 0xFC) << 3) | (b >> 3));
}
/* 横に並ぶマーク数 (横2倍は目1つ = 2マーク) */
static inline int markCount(int width, uint8_t flags) { return width * ((flags & KF_H2) ? 2 : 1); }

/* 表示用の糸色。暗い糸色の持ち上げは多色 (3色以上) のときだけ行う。
   多色はデザイン段の途中で「まだ受け取っていない目」が背景の黒のまま残るため、
   黒に近い糸色 (アプリの既定では色1 = #000000) をそのまま塗ると見分けが付かない。
   輝度が MIN_LUMA 未満の色だけ最低限の明るさまで持ち上げる。色相は変えない (黒 → 濃いグレー)。
   2色 (1パス) は1段を受け取った時点で帯のすべての目が地色かマークで塗られ、受信前の目が
   残らないので持ち上げない。送られてきた色をそのまま出す (アプリの既定なら白地に真っ黒のマーク)。
   2色でも持ち上げたいときは LIFT_ALWAYS を true にする。 */
static inline uint8_t liftCh(uint8_t v, int add) { int t = v + add; return (uint8_t)(t > 255 ? 255 : t); }
static inline int luma255(const uint8_t* c) { return (299 * c[0] + 587 * c[1] + 114 * c[2]) / 1000; }

// ---- 状態 -------------------------------------------------------------------
WebSocketsServer webSocket = WebSocketsServer(WS_PORT);
M5Canvas patCanvas(&M5.Display);           // パターン表示スプライト

enum SessionState { S_WAIT, S_READY, S_RUN, S_STOPPED };
SessionState g_state = S_WAIT;

int     g_width   = 0;   // 有効目数
int     g_rows    = 0;   // 送出段数 (= デザイン段数 × パス数)
uint8_t g_flags   = 0;
int     g_lastRow = -1;  // 表示している段の添字 (キャリッジ制御では先読みキューの先頭 = 次に編む / 編んでいるパス)
uint8_t g_lastCtrl= 0;
uint8_t g_lastDir = 0;
int     g_clients = 0;
bool    g_dirty   = true; // ステータス再描画フラグ

// ---- WiFi 設定 (NVS: ポータルで保存した接続先とホスト名) -------------------------
NetConfig   g_cfg;
Preferences g_prefs;
extern uint8_t g_lang;   // 表示言語 (下の「表示言語」の節で定義。clearConfig で残す)

static void loadConfig() {
  g_cfg.ssid[0] = 0; g_cfg.pass[0] = 0;
  strlcpy(g_cfg.host, defaultHost(), sizeof(g_cfg.host));
  if (g_prefs.begin(NVS_NS, true)) {                 // 読み取り専用。未作成なら false
    if (g_prefs.isKey("ssid")) g_prefs.getString("ssid", g_cfg.ssid, sizeof(g_cfg.ssid));
    if (g_prefs.isKey("pass")) g_prefs.getString("pass", g_cfg.pass, sizeof(g_cfg.pass));
    if (g_prefs.isKey("host")) g_prefs.getString("host", g_cfg.host, sizeof(g_cfg.host));
    g_prefs.end();
  }
  /* 保存したホスト名がない・rev.74 までの既定 (全機種 "knit-m5") のままなら、機種の既定にする (rev.75)。
     ポータルで保存すると、ホスト名の欄に出ていた値 (変えていなければ既定) も保存されるため */
  if (!g_cfg.host[0] || !strcmp(g_cfg.host, HOSTNAME_DEFAULT)) strlcpy(g_cfg.host, defaultHost(), sizeof(g_cfg.host));
}

static bool saveConfig(const NetConfig& c) {
  if (!g_prefs.begin(NVS_NS, false)) return false;
  bool ok = g_prefs.putString("ssid", c.ssid) == strlen(c.ssid)
         && g_prefs.putString("pass", c.pass) == strlen(c.pass)
         && g_prefs.putString("host", c.host) == strlen(c.host);
  g_prefs.end();
  return ok;
}

static void clearConfig() {
  // 表示言語は残す (設定を消去しても、いま読んでいる言語のままにする。rev.49)
  if (g_prefs.begin(NVS_NS, false)) { g_prefs.clear(); g_prefs.putUChar("lang", g_lang); g_prefs.end(); }
}

// ---- WiFi 設定 (SD: /wifi.cnf) --------------------------------------------------
SdWifi g_sd;
bool   g_sdMounted = false;   // SD をマウントしたまま (音声ファイルを読む)

static uint32_t fnv1a(uint32_t h, const char* s) {
  while (*s) { h ^= (uint8_t)*s++; h *= 16777619UL; }
  return h;
}

// 1行目 = SSID、2行目 = パスワード。行末 CR/LF と先頭 BOM を除き、それ以外は平文そのまま。
static void parseWifiCnf(const char* buf, size_t n, SdWifi& out) {
  char line[2][66] = {{0}, {0}};
  int ln = 0; size_t k = 0; bool tooLong = false;
  size_t i = (n >= 3 && (uint8_t)buf[0] == 0xEF && (uint8_t)buf[1] == 0xBB && (uint8_t)buf[2] == 0xBF) ? 3 : 0;
  for (; i <= n && ln < 2; i++) {
    char c = (i < n) ? buf[i] : '\n';
    if (c == '\r') continue;
    if (c == '\n') { line[ln][k] = 0; ln++; k = 0; continue; }
    if (k < 64) line[ln][k++] = c; else tooLong = true;
  }
  size_t ls = strlen(line[0]), lp = strlen(line[1]);
  if (tooLong || ls < 1 || ls > 32 || (lp > 0 && (lp < 8 || lp > 63))) { out.state = SDW_BAD; return; }
  strlcpy(out.ssid, line[0], sizeof(out.ssid));
  strlcpy(out.pass, line[1], sizeof(out.pass));
  out.sig   = fnv1a(fnv1a(fnv1a(2166136261UL, out.ssid), "\n"), out.pass);
  if (out.sig == 0) out.sig = 1;                     // 0 は「未記録」に使う
  out.state = SDW_OK;
}

static void readSdWifi() {
  memset(&g_sd, 0, sizeof(g_sd));
  g_sd.state = SDW_NO_CARD;
  int cs = M5.getPin(m5::pin_name_t::sd_spi_cs);
  if (cs < 0) cs = GPIO_NUM_4;
  if (M5.hasSD()) {
    SPI.begin(M5.getPin(m5::pin_name_t::sd_spi_sclk), M5.getPin(m5::pin_name_t::sd_spi_miso),
              M5.getPin(m5::pin_name_t::sd_spi_mosi), cs);
  }
  if (!SD.begin(cs, SPI, 25000000)) return;
  File f = SD.open(WIFI_CNF_PATH, FILE_READ);
  if (!f || f.isDirectory()) {
    g_sd.state = SDW_NO_FILE;
  } else {
    char buf[256];
    size_t n = f.read((uint8_t*)buf, sizeof(buf) - 1);
    buf[n] = 0;
    parseWifiCnf(buf, n, g_sd);
  }
  if (f) f.close();
  g_sdMounted = true;          // 音声ファイル (/voice) を読むので、マウントしたままにする
}

static const char* sdStateText() {
  switch (g_sd.state) {
    case SDW_NO_CARD: return "no SD card";
    case SDW_NO_FILE: return "no wifi.cnf";
    case SDW_OK:      return "wifi.cnf OK";
    default:          return "wifi.cnf invalid";
  }
}

// wifi.cnf が前回読んだ内容から変わっていたら、ポータルで保存した接続先を消す (SD を優先)
static void applySdChange() {
  if (g_sd.state != SDW_OK) return;
  if (!g_prefs.begin(NVS_NS, false)) return;
  uint32_t prev = g_prefs.getUInt("sdsig", 0);
  if (prev != g_sd.sig) {
    if (g_prefs.isKey("ssid")) { g_prefs.remove("ssid"); g_prefs.remove("pass"); }
    g_prefs.putUInt("sdsig", g_sd.sig);
    SLOGF("[WiFi] wifi.cnf changed -> use SD (%s)\n", g_sd.ssid);
  }
  g_prefs.end();
}

// 接続候補: ① ポータルで保存した値 (NVS)  ② wifi.cnf (なければ既定 SilverReed)
WifiCand g_cands[2];
int      g_nCands = 0;

static void buildCandidates() {
  g_nCands = 0;
  if (g_cfg.ssid[0]) g_cands[g_nCands++] = { g_cfg.ssid, g_cfg.pass, "NVS" };
  bool sd = (g_sd.state == SDW_OK);
  WifiCand c = { sd ? g_sd.ssid : WIFI_SSID_DEFAULT, sd ? g_sd.pass : WIFI_PASS_DEFAULT, sd ? "SD" : "DEFAULT" };
  if (!(g_nCands && !strcmp(g_cands[0].ssid, c.ssid) && !strcmp(g_cands[0].pass, c.pass))) g_cands[g_nCands++] = c;
}

// 多色
int      g_passes    = 1;          // 1 デザイン段あたりのパス数 N
bool     g_hasPal    = false;      // アプリからパレットを受け取ったか (false = 内蔵の既定色)
uint8_t  g_palRGB[MAX_COLORS][3];  // 表示用の糸色 (暗すぎる色は liftCh で持ち上げたあとの値)
uint16_t g_pal565[MAX_COLORS];
int      g_lastPass  = 0;          // 0 = 未受信
int      g_lastColor = 0;
int      g_lastDesignNo = 0;       // 表示段番号 (段1 = 最下段)

// パターン表示: 最下段の帯 = 編成中のデザイン段の合成
static const uint8_t COMPO_EMPTY = 0xFF;   // どのパスでもまだ編んでいない目
int     g_bandDesign = -1;                 // 帯が表しているデザイン段 (内部添字)
uint8_t g_compo[MAX_STITCH];               // 目ごとの合成色番号

// パスバッファ: 編成中のデザイン段で受け取ったパス (LCD の合成図を組み立てる)
uint8_t g_passBits[MAX_PASS][ROW_BYTES];
bool    g_passHave[MAX_PASS];
int     g_bufDesign = -1;
int     g_bufWidth  = 0;

static void clearPassBuf() {
  for (int i = 0; i < MAX_PASS; i++) g_passHave[i] = false;
  g_bufDesign = -1; g_bufWidth = 0;
}

/* アプリ (MODE_ENTER [7..30]) から受け取った 8色 × RGB をそのまま表示色にする。
   rgb == nullptr のときだけ内蔵の既定色を使う (パレットを送らない v1 クライアント)。 */
static void setPalette(const uint8_t* rgb /* 8×3 or nullptr */) {
  /* 持ち上げるかどうかはパス数で決まる。g_passes は onModeEnter でこの呼び出しの前に確定している */
  const bool lift = (LIFT_ALWAYS || g_passes >= 2);
  for (int i = 0; i < MAX_COLORS; i++) {
    const uint8_t* c = rgb ? rgb + i * 3 : DEFAULT_PAL[i];
    int lum = luma255(c), add = (lift && lum < MIN_LUMA) ? MIN_LUMA - lum : 0;  // 黒い画面で埋もれる色だけ持ち上げる
    g_palRGB[i][0] = liftCh(c[0], add); g_palRGB[i][1] = liftCh(c[1], add); g_palRGB[i][2] = liftCh(c[2], add);
    g_pal565[i] = rgb565(g_palRGB[i][0], g_palRGB[i][1], g_palRGB[i][2]);
  }
  g_hasPal = (rgb != nullptr);
  SLOGF("[PAL] %s c1=%02X%02X%02X c2=%02X%02X%02X ground=%02X%02X%02X\n", g_hasPal ? "from app" : "built-in",
                g_palRGB[1][0], g_palRGB[1][1], g_palRGB[1][2],
                g_palRGB[2][0], g_palRGB[2][1], g_palRGB[2][2],
                g_palRGB[0][0], g_palRGB[0][1], g_palRGB[0][2]);
}

// 背景色の上に置く文字色 (アプリの fgOn と同じ閾値)
static uint16_t textOn(int cno) {
  const uint8_t* c = g_palRGB[cno & 7];
  int lum1000 = (299 * c[0] + 587 * c[1] + 114 * c[2]) / 255;  // 0..1000
  return lum1000 > 550 ? COL_DARK : COL_TXT;
}

// ---- 1 パス (物理段) の編成 --------------------------------------------------
// bits: 左端 = bit0 / width 目。H2 なら目を 2 倍に展開して選針する。
// cno : このパスで使う糸の色番号 (0 = 地色)。replay = 縦2倍の 2 回目。
static void knitPass(const uint8_t* bits, int width, uint8_t ctrl,
                     int pno, int cno, uint8_t flags, bool replay) {
  (void)bits; (void)width; (void)flags;
  // 表示専用 (キャリッジなし) のときだけ通る。キャリッジ制御は ce::Engine が割り込みで選針し、
  // 編み終えたら ACK を返す (processEvents)。ctrl bit3 = ブザー / 下位3bit = 指示記号 (付録B)。
  SLOGF("[KNIT] pass %d/%d color %d ctrl=0x%X%s\n",
                pno, g_passes, cno, ctrl, replay ? " (V2 replay)" : "");
}

// ---- パターン描画 -----------------------------------------------------------
void resetPattern() {
  g_bandDesign = -1;
  if (g_ui == UI_TAB5) { g_t5PatDirty = true; return; }   // Tab5 は履歴から描き直す (rev.68)
  patCanvas.fillSprite(COL_BG);
  patCanvas.pushSprite(0, PAT_Y);
}

// 1 デザイン段の帯の高さ。縦2倍は 2 マーク高
static inline int bandPx(int width, uint8_t flags) { return markPx(width, flags) * ((flags & KF_V2) ? 2 : 1); }

/* 合成図の目の色。パス数によらず、アプリから受け取った糸色でそのまま塗る (編み上がりの見た目)。
   ・2色 (1パス): 選針目 = 色1、非選針目 = 地色 (色0)。アプリの既定では白地に黒マークになる。
     以前は青 (#2060FF) と黒の固定色で描いていたが、アプリで配色を変えても反映されないため取りやめた。
   ・多色 (3色以上): 色番号0 は地色であり、最終パスで選針された目とどのパスにも選ばれなかった目の
     両方がこれになる。
   パレットを受け取れていない v1 クライアントでは内蔵の既定色 (色0=白 / 色1=黒。アプリの
   DEFAULT_PALETTE と同じ) を使うので、この場合も白地に黒マークとなる。
   まだどのパスも受け取っていない目は COMPO_EMPTY のまま塗らない (背景の黒が残る)。 */
static uint16_t stitchColor(uint8_t cno) { return g_pal565[cno & 7]; }

// 最下段の帯を g_compo から描き直す。1 マーク 2×2 px (160マークを超えるパターンは 1×1 px)、
// 画面に収まれば中央寄せ、入りきらない分は右側を切って右端に橙の印を付ける。
// 同色の連続は 1 矩形にまとめる。
static void drawBand(int width, uint8_t flags) {
  bool h2    = flags & KF_H2;
  int  px    = markPx(width, flags);
  int  MARKS_W = SCR_W / px;                                 // 画面に入るマーク数 (2px=160 / 1px=320)
  int  bh    = bandPx(width, flags);
  int  marks = markCount(width, flags);                      // 横2倍: 目1つ = 2 マーク
  int  shown = marks < MARKS_W ? marks : MARKS_W;
  int  x0    = (SCR_W - shown * px) / 2;                     // 収まるときは中央寄せ
  int  y     = PAT_H - bh;
  patCanvas.fillRect(0, y, SCR_W, bh, COL_BG);
  int j = 0;
  while (j < shown) {
    uint8_t c = g_compo[h2 ? (j >> 1) : j];
    int e = j + 1;
    while (e < shown && g_compo[h2 ? (e >> 1) : e] == c) e++;
    if (c != COMPO_EMPTY) patCanvas.fillRect(x0 + j * px, y, (e - j) * px, bh, stitchColor(c));
    j = e;
  }
  if (marks > MARKS_W) patCanvas.fillRect(SCR_W - 1, y, 1, bh, COL_CLIP);
}

// 合成図の最下段の帯を、パスバッファ (このデザイン段で受け取ったパス) から組み立てて描く。
// デザイン段が変わったら (パス1で) 上へスクロールして新しい帯を始める。停止→再開で表示が
// クリアされても、同じデザイン段の受信済みパスはバッファに残っているので帯を復元できる。
static void drawDesignBand(int design, int width, int pno, uint8_t flags) {
  if (pno == 1 || design != g_bandDesign) {
    patCanvas.scroll(0, -bandPx(width, flags));             // 既存を上へ送る
    g_bandDesign = design;
  }
  int n = g_passes;
  for (int x = 0; x < MAX_STITCH; x++) g_compo[x] = COMPO_EMPTY;
  bool all = true;
  for (int i = 0; i < n; i++) {
    if (!g_passHave[i]) { all = false; continue; }
    int cno = passColorNo(i + 1, n);
    for (int x = 0; x < width; x++) {
      if (stitchMarked(g_passBits[i], width, x)) g_compo[x] = (uint8_t)cno;
      else if (n < 2)                            g_compo[x] = 0; // 2色(1パス): 非選針がそのまま地色
    }
  }
  if (n >= 2 && all)                                        // 全パスが揃えば、どのパスにも選ばれなかった目は地色
    for (int x = 0; x < width; x++) if (g_compo[x] == COMPO_EMPTY) g_compo[x] = 0;
  drawBand(width, flags);
  patCanvas.pushSprite(0, PAT_Y);
}

// ---- 表示言語 (日本語 / 英語。rev.49) ------------------------------------------------
/* LCD と WiFi 設定ページに出す文字列は、この表 (TEXTS) にまとめて TR(キー) で引く。
   ・1 行に「キー, 日本語, 英語」を並べる。printf の書式 (%d など) は日本語と英語で同じ並びにすること。
   ・LCD は efontJA_16 で描く (ASCII 8px・全角 16px、倍率 size)。英語も同じフォントで、各行は描く場所の幅に収める
     (仕様書 6.9.5。案内の 1 行は 39 字まで、大きい見出し (size 2) は 19 字まで、矢印のある見出しは 13 字まで)。
   ・言語は NVS (キー lang、0 = 日本語 / 1 = 英語) に保存する。WiFi 設定ページの「表示言語」か、
     シリアルの "lang ja" / "lang en" で変える。保存がなければ日本語。設定の消去でも言語は残す。
   ・音声は日本語が /voice/NN.wav、英語が /voice/en/NN.wav。英語のファイルがなければブザー音で代える。
   ・ヘッダー・起動画面・設定ポータルの LCD の文字はもとから ASCII (英語) なので、言語によらない。
   ・TR() は関数ではなくマクロにする (Arduino IDE が関数の宣言を先頭へ自動で入れるとき、型の順に関わらないように)。 */
enum : uint8_t { LANG_JA = 0, LANG_EN = 1, LANG_COUNT };
uint8_t g_lang = LANG_JA;
#define TEXTS(X) \
  X(T_E_WRONG_DIR, "キャリッジの向きが違います", "Wrong carriage direction") \
  X(T_E_NO_CURSOR, "カーソルが見つかりません", "Cursor not found") \
  X(T_E_MULTI_CURSOR, "カーソルが2つ以上あります", "Two or more cursors") \
  X(T_E_NO_CAM, "ポイントカム1・2がありません", "Point cams 1 and 2 missing") \
  X(T_E_CAM_COUNT, "往復でポイントカムの数が違います", "Cam count differs out/back") \
  X(T_E_TOO_MANY, "ポイントカムが多すぎます", "Too many point cams") \
  X(T_E_OFF, "往復で位置が一致しません", "Positions differ out/back") \
  X(T_E_OVERFLOW, "信号が多すぎます", "Too many signals") \
  X(T_DIR_L, "左へ", "left") \
  X(T_DIR_R, "右へ", "right") \
  X(T_DIR_L_BIG, "左へ", "Left") \
  X(T_DIR_R_BIG, "右へ", "Right") \
  X(T_SIDE_L, "左", "left") \
  X(T_SIDE_R, "右", "right") \
  X(T_END_L, "左端", "left end") \
  X(T_END_R, "右端", "right end") \
  X(T_PASS, "パス", "Pass") \
  X(T_PASS_BG, "パス  地色", "Pass  BG") \
  X(T_PASS_COLOR, "パス  色%d", "Pass  Col%d") \
  X(T_ROW_BIG, "段", "Row") \
  X(T_VOLUME, "音量", "Vol") \
  X(T_BTN_A_CAL, "A 空通し", "A Calib") \
  X(T_BTN_B_VOLDN, "B 音量－", "B Vol -") \
  X(T_BTN_C_VOLUP, "C 音量＋", "C Vol +") \
  X(T_BTN_C_WIFI, "C 長押しWiFi", "C hold:WiFi") \
  X(T_BTN_A_CLEAR, "A 表示クリア", "A Clear") \
  X(T_BTN_A_IGNORE, "A 無視", "A Ignore") \
  X(T_BTN_B_CANCEL, "B やめる", "B Cancel") \
  X(T_C_TITLE, "キャリッジ未確認", "No carriage") \
  X(T_C_L1, "針パルスとカーソルがHになりません", "Needle pulse/cursor are not H.") \
  X(T_C_L1P, "方向とポイントカムがLになりません", "Direction/point cam are not L.") \
  X(T_C_L2, "電源とケーブルを確かめてください", "Check the power and the cable.") \
  X(T_C_L3, "A:確認を無視して空通し  B:やめる", "A: ignore & calibrate  B: cancel") \
  X(T_W_TITLE, "SRパタコン接続待ち", "Wait for SR-Pattcon") \
  X(T_W_L1, "SRパタコンの編み機コントロールで", "In SR-Pattcon Machine Control,") \
  X(T_W_L2, "この機器に接続してください", "connect to this device.") \
  X(T_W_CALDONE, "空通し済み (接続後すぐ送信できます)", "Calibrated (send right after connect)") \
  X(T_W_CALCUT, "空通しの途中で切断 (接続後に続けます)", "Cut mid-calibration (resumes later)") \
  X(T_W_CALLATER, "接続したあとで空通しをします", "Calibrate after connecting") \
  X(T_U_TITLE, "空通し待ち", "Not calibrated") \
  X(T_U_L1, "SRパタコンの「空通し」を押してください", "Press Calibrate in SR-Pattcon") \
  X(T_U_L2, "またはAボタン", "or press button A") \
  X(T_P_TITLE, "空通し", "Calibrate") \
  X(T_P_L1, "キャリッジをポイントカムの外に置いて", "Place the carriage outside the cams") \
  X(T_P_L2, "左右どちらかへ空通ししてください", "and move it either way") \
  X(T_P_ERR, "不一致: %s", "Mismatch: %s") \
  X(T_O_TITLE, "空通し 往路", "Calib. out") \
  X(T_B_TITLE, "空通し 復路", "Calib. back") \
  X(T_O_L1, "%s端まで動かしてください", "Move it to the %s end") \
  X(T_B_L1, "%s戻してください", "Bring it back to the %s") \
  X(T_O_L2, "針 %d  カム %u  カーソル %u", "Needle %d  Cam %u  Cursor %u") \
  X(T_R_TITLE, "空通し完了", "Calibrated") \
  X(T_R_L1, "SRパタコンでスタートを押してください", "Press Start in SR-Pattcon") \
  X(T_R_ZONE2, "区間 %d〜%d / %d〜%d", "Zone %d..%d / %d..%d") \
  X(T_R_ZONE1, "区間 %d〜%d (%d目)  次は%s", "Zone %d..%d (%d sts)  next: %s") \
  X(T_K_SYNC, "位置ずれ: 空通しをやり直す", "Position off: calibrate again") \
  X(T_K_NODATA, "データ待ち (平編みになった)", "No data yet (row knit plain)") \
  X(T_K_PARTIAL, "途中で折り返し (同じ段を再度)", "Reversed mid-row (same row again)") \
  X(T_K_KNITTING, "編み込み中", "Knitting") \
  X(T_K_WAITSEND, "送信待ち", "Waiting for data") \
  X(T_K_INFO, "目数 %d目  針 %d  編 %u  先読 %u", "Width %d  Needle %d  Trav %u  Buf %u") \
  X(T_JUDGING, "判定中", "Checking...") \
  X(T_K_PAUSED, "一時停止中 (再開で続きを編む)", "Paused (resume to continue)") \
  X(T_K_REWIND, "編み直し中: 元の段まであと%lu パス", "Re-knitting: %lu passes to go") \
  X(T_K_REWDONE, "元の段に戻りました (再開できます)", "Back at the row (you can resume)") \
  X(T_DIR_EITHER_BIG, "どちらへ", "Either") \
  X(T5_TITLE, "SRキャリコン", "SR Carriage Ctrl") \
  X(T5_CLIENTS, "接続 %d", "Clients %d") \
  X(T5_VOL, "音量 %u/%u", "Vol %u/%u") \
  X(T5_BED_MOVING, "%sへ移動中", "Moving %s") \
  X(T5_BED_OUTSTOP, "%s端まで来たら%sへ戻す", "At the %s end, bring it back %s") \
  X(T5_BED_RETSTOP, "止めて判定を待つ", "Stop and wait for the check") \
  X(T5_BED_CAL1, "空通し：左右どちらからでも", "Calibrate from either end") \
  X(T5_BED_REWANY, "編み直し：左右どちらからでも", "Re-knit from either end") \
  X(T5_BED_CALOUT, "空通し 往路：%s端まで", "Outbound: to the %s end") \
  X(T5_BED_CALRET, "空通し 復路：%sへ戻す", "Return: back %s") \
  X(T5_BED_MOVE, "%s動かす", "Move %s") \
  X(T5_BED_RL, "右から左へ", "right to left") \
  X(T5_BED_LR, "左から右へ", "left to right") \
  X(T5_BED_START, "空通ししてください", "Please calibrate") \
  X(T5_BED_LEFT, "左", "Left") \
  X(T5_BED_RIGHT, "右", "Right") \
  X(T5_BED_CURSOR, "カーソル(目1)", "Cursor (st 1)") \
  X(T5_BED_HINT, "空通しをするとポイントカムとカーソルの位置を表示します", "Calibrate to show the point cams and the cursor") \
  X(T5_BED_CAR, "キャリッジ", "Carriage") \
  X(T5_ST_KNIT, "編み込み中", "Knitting") \
  X(T5_ST_WAIT, "送信待ち", "Waiting") \
  X(T5_ST_PAUSE, "一時停止中", "Paused") \
  X(T5_ST_REWIND, "編み直し中", "Re-knitting") \
  X(T5_ST_READY, "空通し済み", "Calibrated") \
  X(T5_ST_CAL, "空通し中", "Calibrating") \
  X(T5_ST_UNCAL, "空通し待ち", "Not calibrated") \
  X(T5_REW_BACK, "%d段戻し", "%d rows back") \
  X(T5_REW_LEFT, "元の段まであと %lu パス", "%lu passes to the row") \
  X(T5_REW_ORG, "元の段", "Row") \
  X(T5_REW_NEXT, "次の段", "Next") \
  X(T5_PAT_EMPTY, "編み込みを始めると、編んだ段がここに出ます", "Knitted rows appear here") \
  X(T5_B_PAUSE, "停止", "Pause") \
  X(T5_B_RESUME, "再開", "Resume") \
  X(T5_B_RESUME_WAIT, "元の段まで編むと再開", "Resume after the row") \
  X(T5_B_SENDWAIT, "送信開始を待っています", "Waiting for sending") \
  X(T5_B_CAL, "空通し", "Calibrate") \
  X(T5_B_VOLDN, "音量－", "Vol -") \
  X(T5_B_VOLUP, "音量＋", "Vol +") \
  X(T5_B_BYE, "切断", "Disconnect") \
  X(T5_B_HOLD, "長押し", "hold") \
  X(T5_B_REWBACK, "戻す", "Back") \
  X(T5_B_REWFWD, "進める", "Fwd") \
  X(T5_B_REWCANCEL, "やめる", "Cancel") \
  X(T5_B_IGNORE, "無視して空通し", "Ignore & calib.") \
  X(T5_B_CANCEL, "やめる", "Cancel") \
  X(T5_B_CLEAR, "表示クリア", "Clear") \
  X(T5_B_PATCLR, "消去", "Erase") \
  X(T5_B_PATCLR2, "長押し", "hold") \
  X(T5_BOOT_HOLD, "画面を押したままにすると WiFi 設定", "Hold the screen for WiFi setup") \
  X(T5_U_L2, "または下の「空通し」", "or press Calibrate below") \
  X(T5_POS_N, "キャリッジ  針 %+d", "Carriage at needle %+d") \
  X(T5_POS_END, "キャリッジ  %s", "Carriage: %s") \
  X(T5_B_REWHINT, "停止してから", "Pause first") \
  X(P_TITLE, "KnitCtrl WiFi設定", "KnitCtrl WiFi setup") \
  X(P_H1, "KnitCtrl WiFi 設定", "KnitCtrl WiFi setup") \
  X(P_SAVED_NET, "本体に保存した接続先: ", "Network saved in the device: ") \
  X(P_NONE, "(なし)", "(none)") \
  X(P_SD_CNF, "SD カード wifi.cnf: ", "SD card wifi.cnf: ") \
  X(P_SD_BAD, "形式が不正 (既定の SilverReed を使用)", "invalid format (using the default SilverReed)") \
  X(P_SD_NOFILE, "なし (既定の SilverReed を使用)", "none (using the default SilverReed)") \
  X(P_SD_NOCARD, "SD カードなし (既定の SilverReed を使用)", "no SD card (using the default SilverReed)") \
  X(P_ORDER, "起動時は 本体に保存した接続先 → wifi.cnf の順に試します。wifi.cnf を書き換えると、本体に保存した接続先は消えて wifi.cnf が使われます。", "At startup the device tries the saved network first, then wifi.cnf. If you change wifi.cnf, the saved network is cleared and wifi.cnf is used.") \
  X(P_SSID, "ネットワーク (SSID)", "Network (SSID)") \
  X(P_PICK, "一覧から選ぶ…", "Choose from the list…") \
  X(P_SSID_PH, "SSID を入力", "Enter the SSID") \
  X(P_PASS, "パスワード", "Password") \
  X(P_PASS_KEEP, "保存済み (変更するときだけ入力)", "saved (enter only to change it)") \
  X(P_PASS_LEN, "8〜63文字", "8-63 characters") \
  X(P_OPEN, "パスワードなし (オープン)", "No password (open network)") \
  X(P_HOST, "ホスト名 (アプリの機器一覧に表示)", "Host name (shown in the app's device list)") \
  X(P_SAVE_BTN, "保存して再起動", "Save and restart") \
  X(P_RESCAN, "ネットワークを再検索", "Scan networks again") \
  X(P_CLEAR_Q, "保存した設定を消去しますか？", "Erase the saved settings?") \
  X(P_CLEAR_BTN, "設定を消去", "Erase settings") \
  X(P_FOOT, "WebSocket ポート 21075 / 保存すると本体が再起動して接続します。", "WebSocket port 21075 / Saving restarts the device and connects.") \
  X(P_LANG, "表示言語 / Language", "Language / 表示言語") \
  X(P_LANG_BTN, "切り替え", "Switch") \
  X(P_LANG_DONE, "表示言語を日本語にしました。", "The language is now English.") \
  X(P_E_SSID, "SSID は1〜32バイトで入力してください", "Enter an SSID of 1-32 bytes") \
  X(P_E_PASS_REQ, "パスワードを入力してください (オープンならチェック)", "Enter the password (check the box for an open network)") \
  X(P_E_PASS_LEN, "パスワードは8〜63文字です", "The password must be 8-63 characters") \
  X(P_E_HOST, "ホスト名は英小文字・数字・ハイフン (1〜32文字) です", "The host name must be lowercase letters, digits and hyphens (1-32 characters)") \
  X(P_E_SAVE, "保存に失敗しました", "Saving failed") \
  X(P_SAVED_A, "保存しました。再起動して「", "Saved. Restarting to connect to \"") \
  X(P_SAVED_B, "」に接続します。このページは閉じてかまいません。", "\". You can close this page.") \
  X(P_CLEARED, "設定を消去しました。再起動します。", "Settings erased. Restarting.") \
  X(P_LAST_FAIL, "接続できませんでした: ", "Could not connect: ") \
  X(P_WF_NO_AP, "ネットワークが見つかりません (SSID の大文字・小文字と、2.4GHz のネットワークかを確かめてください)", "network not found (check upper/lower case and use a 2.4 GHz network)") \
  X(P_WF_SECURITY, "ルーターの暗号化方式に対応していません (WPA2 か WPA3 にしてください)", "the router's security type is not supported (use WPA2 or WPA3)") \
  X(P_WF_AUTH, "認証に失敗しました (パスワードを確かめてください)", "authentication failed (check the password)") \
  X(P_WF_TIMEOUT, "応答がありません (ルーターの電源と距離を確かめてください)", "no response (check the router's power and distance)") \
  X(P_WF_OTHER, "接続に失敗しました", "connection failed") \
  X(P_WF_CODE, " (理由 ", " (reason ") \

enum TextId : uint16_t {
#define X(id, ja, en) id,
  TEXTS(X)
#undef X
  T_COUNT
};
static const char* const TEXT_TBL[T_COUNT][LANG_COUNT] = {
#define X(id, ja, en) { ja, en },
  TEXTS(X)
#undef X
};
#define TR(id) (TEXT_TBL[(id)][g_lang])   // g_lang は loadLang・setLang で LANG_COUNT 未満に限る

// ---- 音声ガイド (仕様書 6.9.6) ------------------------------------------------
/* SD カードの /voice/NN.wav (英語は /voice/en/NN.wav。rev.49) を鳴らす。NN = 下の番号 (2 桁)。中身はこの表の文を読み上げたもの
   (添付の KnitCtrl_voice.zip は VOICEVOX の青山龍星。クレジット「VOICEVOX:青山龍星」。rev.40)。
   ファイルがない・SD がない・メモリが足りないときは、案内の種類に応じたブザー音で代える。
   rev.74 で空通しの開始側と編み直し側をなくしたので、01・02 (開始側の置き場所)・07 (向きが違う)・28・29 (編み直しの端)・
   30〜34 (空通し位置・編直し位置) は鳴らさない (番号はファイル名なので詰めない)。置き場所の案内は 35 (空通し)・36 (編み直し) */
enum : uint8_t {
  V_NONE = 0, V_PLACE_R, V_PLACE_L, V_BACK_R, V_BACK_L, V_CAL_OK, V_CAL_NG, V_WRONG_DIR,
  V_NO_CURSOR, V_NO_CAM, V_START_L, V_START_R, V_STOPPED, V_NODATA, V_PARTIAL, V_SYNC,
  V_NEED_CAL, V_LEFT, V_RIGHT, V_CONNECT, V_PC3, V_MULTI_CURSOR, V_BOOT, V_WAIT_APP, V_LINK_LOST,
  V_PAUSE, V_RESUME, V_REW_DONE,                             // 25〜27: 本体での一時停止・再開・編み直しの完了 (rev.68)
  V_REW_FROM_R, V_REW_FROM_L,                                // 28・29: 編み直しは右端 / 左端から (rev.70)
  V_CSIDE_R, V_CSIDE_L, V_RSIDE_LAST, V_RSIDE_R, V_RSIDE_L,  // 30〜34: 空通し位置・編直し位置 (変えたとき・接続したとき。rev.72)
  V_PLACE,                                                   // 35: 空通しの置き場所 (開始側を言わない。rev.74)
  V_REW_PLACE,                                               // 36: 編み直しの置き場所 (端を言わない。rev.74)
  V_COUNT
};
static const char* const VOICE_TEXT[V_COUNT] = {
  "",
  "キャリッジを右端に置いて、左へ空通ししてください。",          // 01 (rev.74 から使わない)
  "キャリッジを左端に置いて、右へ空通ししてください。",          // 02 (rev.74 から使わない)
  "右へ戻して、空通ししてください。",                            // 03
  "左へ戻して、空通ししてください。",                            // 04
  "空通しが完了しました。SRパタコンで、パターン送信を開始してください。", // 05
  "ポイントカムとカーソルの位置が一致しません。もう一度、空通ししてください。", // 06
  "キャリッジの向きが違います。",                                // 07 (rev.74 から使わない)
  "カーソルが見つかりません。",                                  // 08
  "ポイントカムが見つかりません。",                              // 09
  "編み込みを開始します。キャリッジを左へ動かしてください。",    // 10
  "編み込みを開始します。キャリッジを右へ動かしてください。",    // 11
  "パターン送信が停止しました。",                                // 12
  "パターンデータが届いていません。この段は平編みになります。",  // 13
  "段の途中で折り返しました。同じ段をもう一度編みます。",        // 14
  "針の位置がずれています。空通しをやり直してください。",        // 15
  "先に空通しをしてください。",                                  // 16
  "左へ",                                                        // 17
  "右へ",                                                        // 18
  "SRパタコンと接続しました。",                                  // 19
  "ポイントカム3は使いません。",                                 // 20
  "カーソルが2つ以上あります。",                                 // 21
  "編み機コントローラーを起動しました。",                        // 22
  "SRパタコンとの接続を解除しました。SRパタコンの接続を待っています。", // 23 切断・A+C で接続待ちになった (rev.42)
  "SRパタコンとの接続が切れました。SRパタコンから接続し直してください。", // 24 応答が 10 分途絶えた (rev.42)
  "パターン送信を一時停止しました。",                            // 25 本体の「停止」(rev.68)
  "パターン送信を再開します。",                                  // 26 本体の「再開」(rev.68)
  "元の段まで編み直しました。再開できます。",                    // 27 編み直しが元の段まで来た (rev.68)
  "編み直しは右端から始めます。キャリッジを右端へ移してください。", // 28 戻した段の始まりと反対側にいる (rev.70。rev.74 から使わない)
  "編み直しは左端から始めます。キャリッジを左端へ移してください。", // 29 (rev.74 から使わない)
  "空通し位置は右側です。",                                      // 30 空通し位置を変えたとき・接続したとき (rev.72。rev.74 から使わない)
  "空通し位置は左側です。",                                      // 31 (rev.74 から使わない)
  "編み直し位置は現在の位置です。",                              // 32 編直し位置を変えたとき・接続したとき (rev.72。rev.74 から使わない)
  "編み直し位置は右側です。",                                    // 33 (rev.74 から使わない)
  "編み直し位置は左側です。",                                    // 34 (rev.74 から使わない)
  "キャリッジをポイントカムの外に置いて、空通ししてください。",  // 35 空通しを始めたとき (左右どちらからでもよい。rev.74)
  "キャリッジをポイントカムの外に置いて、編み直してください。",  // 36 戻す段を決めたとき (左右どちらからでもよい。rev.74)
};
/* 英語の音声 (/voice/en/NN.wav) の文。番号は VOICE_TEXT と同じ (rev.49) */
static const char* const VOICE_TEXT_EN[V_COUNT] = {
  "",
  "Place the carriage at the right end and move it to the left for calibration.", // 01
  "Place the carriage at the left end and move it to the right for calibration.", // 02
  "Bring it back to the right to finish calibration.",           // 03
  "Bring it back to the left to finish calibration.",            // 04
  "Calibration is complete. Start sending the pattern in SR-Pattcon.", // 05
  "The point cams and the cursor do not match. Please calibrate again.", // 06
  "The carriage is moving the wrong way.",                       // 07
  "The cursor was not found.",                                   // 08
  "The point cams were not found.",                              // 09
  "Starting to knit. Move the carriage to the left.",            // 10
  "Starting to knit. Move the carriage to the right.",           // 11
  "Pattern sending has stopped.",                                // 12
  "No pattern data has arrived. This row will be knit plain.",   // 13
  "The carriage reversed in the middle of the row. The same row will be knit again.", // 14
  "The needle position is off. Please calibrate again.",         // 15
  "Please calibrate first.",                                     // 16
  "Left.",                                                       // 17
  "Right.",                                                      // 18
  "Connected to SR-Pattcon.",                                    // 19
  "Point cam 3 is not used.",                                    // 20
  "There are two or more cursors.",                              // 21
  "The knitting machine controller has started.",                // 22
  "Disconnected from SR-Pattcon. Waiting for SR-Pattcon to connect.", // 23
  "The connection to SR-Pattcon was lost. Please reconnect from SR-Pattcon.", // 24
  "Pattern sending is paused.",                                  // 25
  "Pattern sending resumes.",                                    // 26
  "Re-knitting has reached the original row. You can resume.",   // 27
  "Re-knitting starts at the right end. Move the carriage to the right end.", // 28
  "Re-knitting starts at the left end. Move the carriage to the left end.",   // 29
  "Calibration starts from the right side.",                    // 30
  "Calibration starts from the left side.",                     // 31
  "Re-knitting starts from the current position.",              // 32
  "Re-knitting starts from the right side.",                    // 33
  "Re-knitting starts from the left side.",                     // 34
  "Place the carriage outside the point cams and move it across for calibration.", // 35
  "Place the carriage outside the point cams to re-knit.",        // 36
};

struct VoicePlayer {
  uint8_t  q[6] = {0};
  uint8_t  n = 0;
  uint8_t* buf = nullptr;
  void say(uint8_t id) { if (id && id < V_COUNT && n < sizeof(q)) q[n++] = id; }
  void clear() { n = 0; }
  void drop(uint8_t id) { uint8_t k = 0; for (uint8_t i = 0; i < n; i++) if (q[i] != id) q[k++] = q[i]; n = k; }   // まだ鳴らしていない id を捨てる
};
VoicePlayer g_voice;

// 案内の種類ごとのブザー音 (音声ファイルがないとき)
static void voiceBeep(uint8_t id) {
  switch (id) {
    case V_CAL_NG: case V_NO_CURSOR: case V_NO_CAM: case V_NODATA:
    case V_PARTIAL: case V_SYNC: case V_NEED_CAL: case V_MULTI_CURSOR: case V_LINK_LOST:
      M5.Speaker.tone(880, 120, 1); delay(160); M5.Speaker.tone(880, 120, 1); break;   // 注意: 低い音 2 回
    case V_CAL_OK: case V_START_L: case V_START_R: case V_CONNECT: case V_BOOT: case V_RESUME: case V_REW_DONE:
      M5.Speaker.tone(1760, 80, 1); delay(110); M5.Speaker.tone(2349, 160, 1); break;  // 完了・開始: 上がる 2 音
    default:
      M5.Speaker.tone(1760, 100, 1); break;
  }
}

static bool voicePlayFile(uint8_t id) {
  if (!g_sdMounted) return false;
  char path[24];
  snprintf(path, sizeof(path), "%s/%02u.wav", g_lang == LANG_EN ? VOICE_DIR_EN : VOICE_DIR, (unsigned)id);
  File f = SD.open(path, FILE_READ);
  if (!f) return false;
  size_t len = f.size();
  uint8_t* b = nullptr;
  if (len > 44 && len < 600000) b = (uint8_t*)(psramFound() ? ps_malloc(len) : malloc(len));
  if (!b) { f.close(); return false; }
  size_t got = f.read(b, len);
  f.close();
  if (got != len) { free(b); return false; }
  g_voice.buf = b;
  return M5.Speaker.playWav(b, len, 1, VOICE_CH, true);
}

// loop から呼ぶ。再生が終わったらバッファを放し、次の案内を鳴らす
static void voiceUpdate() {
  if (M5.Speaker.isPlaying(VOICE_CH)) return;
  if (g_voice.buf) { free(g_voice.buf); g_voice.buf = nullptr; }
  if (!g_voice.n) return;
  uint8_t id = g_voice.q[0];
  memmove(g_voice.q, g_voice.q + 1, --g_voice.n);
  SLOGF("[VOICE] %02u %s\n", (unsigned)id, g_lang == LANG_EN ? VOICE_TEXT_EN[id] : VOICE_TEXT[id]);
  if (!voicePlayFile(id)) voiceBeep(id);
}

// ---- キャリッジ入出力 (仕様書 6.9.1) -------------------------------------------
ce::Engine   g_eng;
portMUX_TYPE g_mux = portMUX_INITIALIZER_UNLOCKED;
IoPins       g_io = { -1, -1, -1, -1, -1 };
bool         g_carriage = false;        // キャリッジ制御が有効 (対応機種かつ CARRIAGE_ENABLE)
volatile uint8_t g_in1Flag = 0;         // IN1 の立ち下がりを見た (次の INP で使う)
volatile uint8_t g_in1Lvl  = 1;         // 前回の INP の時点の IN1 のレベル

static inline uint8_t IRAM_ATTR pinLevel(int pin) {
  return (uint8_t)(pin < 32 ? ((REG_READ(GPIO_IN_REG) >> pin) & 1) : ((REG_READ(GPIO_IN1_REG) >> (pin - 32)) & 1));
}
static inline void IRAM_ATTR pinWrite(int pin, uint8_t v) {
  if (pin < 32) REG_WRITE(v ? GPIO_OUT_W1TS_REG : GPIO_OUT_W1TC_REG, 1UL << pin);
  else          REG_WRITE(v ? GPIO_OUT1_W1TS_REG : GPIO_OUT1_W1TC_REG, 1UL << (pin - 32));
}
/* IN1 の立ち下がり。G36 のグリッチを捨てるため、読み直して L のときだけ印を付ける。
   直前の INP の時点ですでに L だったパルス (isrInp がレベルで数えた) には印を付けない (rev.34)。
   ESP32 の GPIO 割り込みは、端が同じ回にまとまると GPIO0-31 を番号順に呼んでから GPIO32-39 を呼ぶ。
   Core2 は INP = G13・IN1 = G36 なので、IN1 が INP↑ の数 µs 前に下がると isrInp が先に L を見て数え、
   そのあとこの割り込みが印を立てて、次の INP で同じパルスをもう一度数えていた (空通しが
   「カーソルが2つ以上」になる。カーソル 1 つが 0 と +1 の 2 つに見える)。CoreS3 は IN1 = G8 が先。 */
static void IRAM_ATTR isrIn1() { if (!pinLevel(g_io.in1) && g_in1Lvl) g_in1Flag = 1; }
// INP の立ち上がり = 1 目進んだ。ICD・IPC・IN1 を読んでエンジンを 1 目進め、選針を出す
static void IRAM_ATTR isrInp() {
  uint8_t icd = pinLevel(g_io.icd), ipc = pinLevel(g_io.ipc), nd = pinLevel(g_io.in1);
  portENTER_CRITICAL_ISR(&g_mux);
  uint8_t in1 = (g_in1Flag || (!nd && g_in1Lvl)) ? 1 : 0;   // 割り込みを取りこぼしても INP の時点の L で拾う
  g_in1Flag = 0; g_in1Lvl = nd;
  g_eng.step(icd, ipc, in1);
  uint8_t out = g_eng.ons;
  portEXIT_CRITICAL_ISR(&g_mux);
  pinWrite(g_io.ons, ONS_ACTIVE_HIGH ? out : (uint8_t)!out);
}

/* 選針出力の待機 (rev.67。config.h の ONS_IDLE_MS。0 = 使わない): INP が g_onsIdleMs 来ないときは ONS を L にする
   (平編みの H のままだとソレノイドに電流が流れ続ける)。割り込みには手を入れない: INP が来れば isrInp がその目の
   選針のレベル (区間の外なら H = 平編み) をすぐ出すので、L はそこで終わる。待ち時間は loop で inpTotal を見て数える。 */
uint32_t g_onsIdleMs  = ONS_IDLE_MS;   // L にするまでの時間 (0 = 使わない。シリアルの "onsidle <ms>" で一時的に変えられる)
uint32_t g_onsIdleT0  = 0;      // 最後に INP が来た / 平編みの H を出した時刻
uint32_t g_onsIdleTot = 0;      // そのときの inpTotal
bool     g_onsIdle    = false;  // 待機の L を出している

// 平編みのレベルを出す。待機の L までの時間はここから数え直す (rev.67)
static void onsOff() {
  if (g_io.ons < 0) return;
  pinWrite(g_io.ons, ONS_ACTIVE_HIGH ? 0 : 1);
  g_onsIdleT0 = millis(); g_onsIdle = false;
}
static void printOnsIdle() {
  if (g_onsIdleMs) SLOGF("[ONS] idle L after %lu ms\n", (unsigned long)g_onsIdleMs);
  else             SLOGLN("[ONS] idle L off");
}
// loop・WiFi の接続待ち・設定ポータルから呼ぶ
static void onsIdleCheck() {
  if (!g_carriage) return;
  uint32_t now = millis(), tot = g_eng.inpTotal;
  if (tot != g_onsIdleTot) {                     // INP が来た: isrInp がその目の選針のレベルを出している
    g_onsIdleTot = tot; g_onsIdleT0 = now;
    if (g_onsIdle) { g_onsIdle = false; SLOGLN("[ONS] INP: idle L ends"); }
    return;
  }
  if (g_onsIdle || !g_onsIdleMs || now - g_onsIdleT0 < g_onsIdleMs) return;
  portENTER_CRITICAL(&g_mux);                    // 確かめてから書くまでの間に INP が来ていれば、isrInp の値を残す
  bool still = g_eng.inpTotal == tot;
  if (still) pinWrite(g_io.ons, 0);
  portEXIT_CRITICAL(&g_mux);
  if (!still) return;
  g_onsIdle = true;
  SLOGF("[ONS] no INP for %lu ms: idle L\n", (unsigned long)(now - g_onsIdleT0));
}

static bool setupCarriageIo() {
  if (!CARRIAGE_ENABLE) return false;
  auto b = M5.getBoard();
  if (b == m5::board_t::board_M5StackCore2) g_io = BUS_PINS_LEGACY ? PINS_CORE2_LEGACY : PINS_CORE2;
  else if (isCoreS3Family(b)) g_io = BUS_PINS_LEGACY ? PINS_CORES3_LEGACY : PINS_CORES3;   // StackChan を含む (rev.55)
  else if (isTab5(b)) g_io = BUS_PINS_LEGACY ? PINS_TAB5_LEGACY : PINS_TAB5;                // 背面の M5-Bus の同じ位置 (rev.68)
  else return false;
  onsOff();                     // 出力にする前に平編みのレベルを出力レジスタに入れておく (L = 選針なので、
  pinMode(g_io.ons, OUTPUT);    //  出力にした瞬間に L を出さない。rev.46)
  onsOff();
  if (IN_PULL_ENABLE) {
    // INP と IN1 はプルダウン: キャリッジがつながっていないと L、電源が入ったキャリッジは H にする (接続確認。rev.53)
    pinMode(g_io.inp, INPUT_PULLDOWN);
    pinMode(g_io.icd, INPUT_PULLUP);
    pinMode(g_io.ipc, INPUT_PULLUP);
    // Core2 (ESP32) の G34..39 は入力専用で内部プルなし (インタフェース側でプルダウンする)。CoreS3 (ESP32-S3) は内部プルダウン
    pinMode(g_io.in1, (b == m5::board_t::board_M5StackCore2 && g_io.in1 >= 34) ? INPUT : INPUT_PULLDOWN);
  } else {
    // AE-LCNV4-MOSFET (BSS138) の LV 側の 10 kΩ プルアップを使い、内部プルは使わない (rev.57)
    pinMode(g_io.inp, INPUT);
    pinMode(g_io.icd, INPUT);
    pinMode(g_io.ipc, INPUT);
    pinMode(g_io.in1, INPUT);
  }
  g_eng.bit0Right   = STITCH_BIT0_AT_RIGHT ? 1 : 0;
  g_eng.stitchRight = STITCH_RIGHTWARD ? 1 : 0;
  g_eng.selAdj[0]   = (int8_t)SEL_ADJ_LEFT;            // 向きごとの選針の補正 (rev.66)
  g_eng.selAdj[1]   = (int8_t)SEL_ADJ_RIGHT;
  g_eng.refEC1      = REF_EC1 ? 1 : 0;
  g_eng.centerRight = REF_CENTER_RIGHT ? 1 : 0;
  g_eng.ipcGate     = IPC_GATE ? 1 : 0;
  g_eng.curDir      = CURSOR_RIGHTWARD ? 1 : -1;
  g_eng.curLag[0]   = (int16_t)CURSOR_LAG_LEFT;
  g_eng.curLag[1]   = (int16_t)CURSOR_LAG_RIGHT;
  g_in1Lvl = pinLevel(g_io.in1);
  attachInterrupt(digitalPinToInterrupt(g_io.inp), isrInp, RISING);
  attachInterrupt(digitalPinToInterrupt(g_io.in1), isrIn1, FALLING);
  SLOGF("[IO] ONS=G%d INP=G%d ICD=G%d IN1=G%d IPC=G%d\n", g_io.ons, g_io.inp, g_io.icd, g_io.in1, g_io.ipc);
  SLOGF("[SEL] adj L=%d R=%d\n", g_eng.selAdj[0], g_eng.selAdj[1]);   // 向きごとの選針の補正 (rev.66)
  g_onsIdleTot = g_eng.inpTotal; g_onsIdleT0 = millis();
  printOnsIdle();                                                              // 選針出力の待機 (rev.67)
  return true;
}

// 空通しの開始側 (NVS の cside) は rev.74 でなくした (キャリッジを動かした向きで決める。前の版が書いた値は読まない)
// 編み直しを始めるキャリッジの位置 (NVS の rside。rev.72・73 の「編直し位置」) は rev.74 でなくした (キャリッジが進む向きで編む)

// ---- 音声の音量 (NVS。rev.41) ----------------------------------------------------
uint8_t g_volLv = VOL_DEFAULT;          // 音量の段階 1..VOL_LEVELS
static uint8_t loadVol() {
  uint8_t v = VOL_DEFAULT;
  if (g_prefs.begin(NVS_NS, true)) { v = g_prefs.getUChar("vol", VOL_DEFAULT); g_prefs.end(); }
  return (v >= 1 && v <= VOL_LEVELS) ? v : VOL_DEFAULT;
}
static void saveVol(uint8_t v) {
  if (g_prefs.begin(NVS_NS, false)) { if (g_prefs.getUChar("vol", 0xFF) != v) g_prefs.putUChar("vol", v); g_prefs.end(); }
}
static void applyVol() { M5.Speaker.setVolume((uint8_t)(g_volLv * VOL_UNIT)); }

// ---- 表示言語 (NVS。rev.49) -------------------------------------------------------
static uint8_t loadLang() {
  uint8_t l = LANG_JA;
  if (g_prefs.begin(NVS_NS, true)) { l = g_prefs.getUChar("lang", LANG_JA); g_prefs.end(); }
  return l < LANG_COUNT ? l : (uint8_t)LANG_JA;
}
static void saveLang(uint8_t l) {
  if (g_prefs.begin(NVS_NS, false)) { if (g_prefs.getUChar("lang", 0xFF) != l) g_prefs.putUChar("lang", l); g_prefs.end(); }
}
// 言語を変えて保存し、画面を描き直す
static void setLang(uint8_t l) {
  if (l >= LANG_COUNT) return;
  g_lang = l;
  saveLang(l);
  g_dirty = true;
  SLOGF("[LANG] %s\n", l == LANG_EN ? "en" : "ja");
}
// 音量を 1 段変える (d = −1 / +1)。変えたら保存して、その音量で短く鳴らす。端で変えられないときは低い音
static void stepVol(int d) {
  int v = (int)g_volLv + d;
  if (v < 1 || v > VOL_LEVELS) { M5.Speaker.tone(500, 60, 1); return; }
  g_volLv = (uint8_t)v;
  applyVol();
  saveVol(g_volLv);
  M5.Speaker.tone(1200, 80, 1);
  g_dirty = true;
  SLOGF("[VOL] %u/%u (speaker %u)\n", g_volLv, VOL_LEVELS, g_volLv * VOL_UNIT);
}

// ---- 編み込みの状態 ----------------------------------------------------------
bool     g_sending    = false;   // SRパタコンがパターンを送っている (スタート〜ストップ)
int      g_mainClient = -1;      // MODE_ENTER / CALIB / ROW_DATA を送ってきたクライアント (STATUS / ACK の宛先)
bool     g_appLost    = false;   // 送信相手 (SRパタコン) との接続を切った (BYE・A+C)。つなぎ直すか本体のボタンで空通しを始めるまで (rev.35)
int      g_byeClient  = -1;      // BYE (SRパタコンの「切断」) を送ってきたクライアント。続く切断は意図したもの (rev.36)
bool     g_linkDrop   = false;   // BYE なしで切れた (ネットワーク等)。画面は変えず、つなぎ直すまで (rev.37)
bool     g_lostWait   = false;   // BYE なしで切れて、つなぎ直すのを待っている。LINK_TIMEOUT_MS たったら警告 (音声 24。rev.42)
uint32_t g_lostMs     = 0;       // その切れた時刻
bool     g_kick       = false;   // A+C で切断要求を送った (KICK_WAIT_MS 後に残りを切る)
uint32_t g_kickMs     = 0;       // その時刻
bool     g_carOk      = false;   // キャリッジを確かめた (ICD と IPC が L、または INP と IN1 が H、または INP が来た。rev.53・58)
bool     g_carAsk     = false;   // 接続確認を無視して空通しするか尋ねている (LCD とアプリ。STATUS [11] bit2)
bool     g_moving     = false;   // キャリッジが動いている
uint32_t g_lastTot    = 0, g_lastMoveMs = 0;
/* キャリッジが動いている (rev.71)。g_moving は loop の watchMotion が針パルスを見て立てるので、割り込みが新しいトラバースを
   始めた直後 (「いる側」= 最後に動いた向きはもう行き先に変わっている) の loop ではまだ偽のことがある。そのときも動いているとし、
   STATUS と Tab5 の表示でキャリッジが行き先の端へ飛ばないようにする */
static bool carMoving() { return g_moving || g_eng.inpTotal != g_lastTot; }
uint32_t g_needCalSaidMs = 0;
uint8_t  g_lastStatus[STATUS_LEN];
uint32_t g_lastStatusMs = 0;
M5Canvas gdCanvas(&M5.Display);  // 案内の領域

static Snap snap() {
  Snap s;
  portENTER_CRITICAL(&g_mux);
  s.ph = g_eng.phase == ce::PH_EVAL ? (uint8_t)ce::PH_BACK : g_eng.phase;
  s.err = g_eng.err; s.warn = g_eng.warn; s.ok = g_eng.cal.ok;
  s.nwin = g_eng.cal.ok ? g_eng.cal.nwin : 0; s.pc3 = g_eng.cal.ok ? g_eng.cal.pc3Ignored : 0;
  s.ncam = g_eng.cal.ok ? g_eng.cal.ncam : 0;
  s.dir = g_eng.dir; s.lastDir = g_eng.lastDir; s.expDir = g_eng.expectDir; s.outDir = g_eng.cal.outDir;
  s.k = g_eng.k; s.off = g_eng.cal.ok ? g_eng.cal.off : 0;
  for (int i = 0; i < 2; i++) { s.lo[i] = g_eng.cal.lo[i]; s.hi[i] = g_eng.cal.hi[i]; s.ref[i] = g_eng.cal.ref[i]; s.refMid[i] = g_eng.cal.refMid[i]; }
  for (int i = 0; i < 4; i++) s.cam[i] = g_eng.cal.cam[i];
  s.trav = g_eng.travDone;
  s.qn = g_eng.qCnt;
  const ce::PassRec& r = g_eng.rec[g_eng.phase == ce::PH_OUT ? 0 : 1];
  s.recN = r.n; s.recE = r.ne; s.recC = r.nc;
  s.q = g_eng.q;
  s.qOk = (g_eng.cal.ok && g_eng.anchored && (g_eng.phase == ce::PH_READY || g_eng.phase == ce::PH_KNIT)) ? 1 : 0;
  s.hold = g_eng.hold; s.rep = g_eng.rep; s.bound = g_eng.bound; s.bRep = g_eng.bRep;
  s.histN = g_eng.histN; s.repPos = g_eng.repPos; s.repEnd = g_eng.repEnd;
  s.bcno = (g_eng.bound && g_eng.bs) ? g_eng.bs->cno : 0;
  s.repWait = g_eng.repWaiting();
  for (int p = 0; p < 2; p++) {                    // 空通しで検知したカーソル ([0] 往路 / [1] 復路)
    const ce::PassRec& c = g_eng.rec[p];
    uint8_t n = c.nc > ce::MAX_CUR ? (uint8_t)ce::MAX_CUR : c.nc;
    s.curN[p] = n; s.curOvf[p] = c.curOvf;
    for (int i = 0; i < 3; i++) s.curRel[p][i] = (i + 1 < n) ? (int16_t)(c.cur[i + 1] - c.cur[0]) : 0;
  }
  portEXIT_CRITICAL(&g_mux);
  return s;
}
// 次に動かす向き (−1 左へ / +1 右へ / 0 なし)
static int8_t nextMove(const Snap& s) {
  switch (s.ph) {
    case ce::PH_PLACE: return 0;                   // 左右どちらへ動かしてもよい (rev.74)
    case ce::PH_OUT:   return s.expDir;
    case ce::PH_BACK:  return (int8_t)-s.expDir;
    case ce::PH_READY: case ce::PH_KNIT:
      if (carMoving() && s.dir) return s.dir;
      if (s.repWait) return 0;                     // 編み直しの最初のパス: 左右どちらへ動かしてもよい (rev.74)
      return s.lastDir ? (int8_t)-s.lastDir : s.expDir;
    default: return 0;
  }
}

/* 「SRパタコン接続待ち」の画面か (キャリッジ制御のとき)。アプリ (編み機コントロール) がつないでいない、起動直後か
   BYE・A+C で切ったあとの待機中 (未較正・空通し完了、空通し待ちで切れたとき)。BYE なしで切れたときは含めない (rev.37)。
   この画面では B / C で音声の音量を変える (rev.41) */
static bool appWaiting() {
  uint8_t ph = g_eng.phase;
  return g_carriage && g_mainClient < 0 && !g_linkDrop &&
         (ph == ce::PH_UNCAL || ph == ce::PH_READY || (ph == ce::PH_PLACE && g_appLost));
}

// ---- STATUS フレーム (仕様書 6.3.6) ---------------------------------------------
static void putI16(uint8_t* o, int v) { o[0] = (uint8_t)(v & 0xff); o[1] = (uint8_t)((v >> 8) & 0xff); }
static void buildStatus(uint8_t* o) {
  Snap s = snap();
  int8_t nx = nextMove(s);
  o[0]  = S2C_STATUS;
  o[1]  = s.ph;
  o[2]  = s.lastDir < 0 ? 1 : (s.lastDir > 0 ? 0 : 2);                 // キャリッジの位置 0 右端 / 1 左端 / 2 不明
  o[3]  = carMoving() ? (s.dir < 0 ? 1 : 2) : 0;                       // 今の動き 0 停止 / 1 左へ / 2 右へ (rev.71: carMoving)
  o[4]  = nx < 0 ? 1 : (nx > 0 ? 2 : 0);                               // 次に動かす向き
  o[5]  = g_eng.startSideCode();                                       // 空通しの開始側 0 右端 / 1 左端 / 2 まだ決まっていない (rev.74)
  o[6]  = s.err;
  o[7]  = s.warn;
  putI16(o + 8, s.k);
  o[10] = s.nwin;
  o[11] = (uint8_t)((s.pc3 ? 1 : 0) | (s.ok ? 2 : 0) | (g_carAsk ? 4 : 0)     // bit2 = 接続確認を尋ねている (rev.53)
                   | (s.hold ? 8 : 0) | (s.rep ? 16 : 0));                       // bit3 = 本体で一時停止 / bit4 = 編み直し中 (rev.68)
  putI16(o + 12, s.off);
  putI16(o + 14, s.nwin > 0 ? s.lo[0] : 0); putI16(o + 16, s.nwin > 0 ? s.hi[0] : 0);
  putI16(o + 18, s.nwin > 1 ? s.lo[1] : 0); putI16(o + 20, s.nwin > 1 ? s.hi[1] : 0);
  putI16(o + 22, s.trav);
  putI16(o + 24, s.qOk ? s.q : 0);                                     // キャリッジの針位置 (カーソル基準、右が +)
  o[26] = s.qOk;                                                       // bit0 = 位置が分かっている
  /* [27] 空通しで検知したカーソルの数: bit0-2 往路 / bit3-5 復路 (各 4 まで)、bit6 / bit7 = 往路 / 復路で 5 つ以上
     [28..33] 往路の 2〜4 つめ / [34..39] 復路の 2〜4 つめのカーソル。その向きで最初に検知したカーソルを 0 として、
     進行方向へ何目あとか (INP の数) (rev.34) */
  o[27] = (uint8_t)((s.curN[0] & 7) | ((s.curN[1] & 7) << 3) | (s.curOvf[0] ? 0x40 : 0) | (s.curOvf[1] ? 0x80 : 0));
  for (int p = 0; p < 2; p++)
    for (int i = 0; i < 3; i++) putI16(o + 28 + p * 6 + i * 2, s.curRel[p][i]);
}
// 変わったときだけ送る。針カウントとキャリッジの針位置だけの変化は 0.25 秒に 1 回まで
static void sendStatus(bool force) {
  if (!g_carriage || g_mainClient < 0) return;
  uint8_t o[STATUS_LEN];
  buildStatus(o);
  bool same = memcmp(o, g_lastStatus, sizeof(o)) == 0;
  if (!force && same) return;
  bool onlyCount = !same && memcmp(o, g_lastStatus, 8) == 0 && memcmp(o + 10, g_lastStatus + 10, 14) == 0
                   && memcmp(o + 26, g_lastStatus + 26, STATUS_LEN - 26) == 0;   // カーソル検知の変化はすぐ送る
  if (!force && onlyCount && millis() - g_lastStatusMs < 250) return;
  memcpy(g_lastStatus, o, sizeof(o));
  g_lastStatusMs = millis();
  webSocket.sendBIN((uint8_t)g_mainClient, o, sizeof(o));
}

// ---- 本体での一時停止と編み直し (rev.68。config.h の REWIND_AUTO_RESUME の前の説明) --------------
/* 履歴 (g_eng.hist) を段 (帯) にまとめる。1 つ前のパスと、MODE_ENTER の通し番号・デザイン段が同じで、パス番号が進んだか
   縦2倍の 2 回目なら同じ段。段の先頭のパスから編み直す。 */
static bool histNewBand(const ce::RowSlot& p, const ce::RowSlot& e) {
  int pn = p.np ? p.np : 1, en = e.np ? e.np : 1;
  return e.sess != p.sess || e.row / en != p.row / pn || e.pno < p.pno || (e.pno == p.pno && e.rpt <= p.rpt);
}
static const ce::RowSlot& histAt(uint32_t a) { return g_eng.hist[a % g_eng.histCap]; }
// 読んでよい最も古いパスの番号 (n = histN。割り込みが次に上書きするかもしれない 2 つは読まない)
static uint32_t histLo(uint32_t n) { uint32_t cap = g_eng.histCap; return (cap > 2 && n > cap - 2) ? n - (cap - 2) : 0; }
// パス a を含む段の先頭 (lo より前は見ない)
static uint32_t histBandStart(uint32_t a, uint32_t lo) {
  while (a > lo && !histNewBand(histAt(a - 1), histAt(a))) a--;
  return a;
}
// 段の数: [a, e) にある段の先頭の数 (編み直しで何段戻したか)
static int histBandsIn(uint32_t a, uint32_t e) {
  int n = 0;
  for (uint32_t i = a; i < e; i++) if (i == a || histNewBand(histAt(i - 1), histAt(i))) n++;
  return n;
}
/* 元の段から n 段戻した段の先頭 (元の段が段の途中なら、1 段目はその段の先頭)。戻せなければ元の段 (= 戻さない) */
static uint32_t rewindTargetBack(int n) {
  uint32_t N = g_eng.histN, end = g_eng.rep ? g_eng.repEnd : N, lo = histLo(N);
  if (!g_eng.histCap || n < 1 || end <= lo) return end;
  uint32_t a = end - 1, st = end;
  for (int k = 0; k < n; k++) {
    st = histBandStart(a, lo);
    if (st == lo && lo > 0) return end;          // 履歴の端で段の先頭が分からない
    if (k + 1 < n) { if (st == 0 || st <= lo) break; a = st - 1; }
  }
  return st;
}

bool g_rewDone = false;    // 編み直しが元の段まで来た (再開を待っている。表示用)

// 一時停止 (送信中だけ)。区間の途中ならその段を編み終えてから止まる
static bool devPause(const char* by) {
  if (!g_carriage || !g_sending || g_eng.hold) return false;
  portENTER_CRITICAL(&g_mux); g_eng.hold = 1; portEXIT_CRITICAL(&g_mux);
  g_rewDone = false;
  g_voice.say(V_PAUSE);
  SLOGF("[DEV] pause (%s)\n", by);
  g_dirty = true; g_t5PatDirty = true; g_t5BtnDirty = true;
  sendStatus(true);
  return true;
}
// 再開。編み直しの途中は再開できない (元の段まで編んでから)
static bool devResume(const char* by) {
  if (!g_carriage || !g_eng.hold) return false;
  if (g_eng.rep) {
    SLOGF("[DEV] resume refused (%s): re-knitting, finish up to the row first\n", by);
    M5.Speaker.tone(500, 120, 1);
    return false;
  }
  portENTER_CRITICAL(&g_mux); g_eng.hold = 0; portEXIT_CRITICAL(&g_mux);
  g_rewDone = false;
  if (g_sending) g_voice.say(V_RESUME);
  SLOGF("[DEV] resume (%s)\n", by);
  g_dirty = true; g_t5PatDirty = true; g_t5BtnDirty = true;
  sendStatus(true);
  return true;
}
/* 戻す段を決めたとき: 音声 36「キャリッジをポイントカムの外に置いて、編み直してください。」(rev.74)。キャリッジの位置・端は
   決めず、動かした向きで編む。戻す段を変えるたびに、まだ鳴らしていない前の案内は捨てる。rev.72・73 は編み直し側 (右側 / 左側) の
   端にいなければ音声 28／29 で知らせた */
static void announceRewind() {
  g_voice.drop(V_REW_PLACE);
  g_voice.say(V_REW_PLACE);
}
// 履歴のパス a (段の先頭) から編み直す。送信中で一時停止していなければ先に一時停止する
static bool devRewindTo(uint32_t a, const char* by) {
  if (!g_carriage || !g_eng.cal.ok || !g_eng.histCap) return false;
  if (g_sending && !g_eng.hold) devPause(by);
  bool ok, busy;
  uint32_t end;
  portENTER_CRITICAL(&g_mux);
  busy = g_eng.bound;
  ok = g_eng.rewindTo(a);                                  // 端は決めず、キャリッジが進む向きで編む (rev.74)
  end = g_eng.repEnd;
  portEXIT_CRITICAL(&g_mux);
  if (!ok) {
    SLOGF("[REW] refused (%s): %s\n", by, busy ? "carriage in the window" : "no such row");
    M5.Speaker.tone(500, 120, 1);
    return false;
  }
  if (busy) SLOGF("[REW] the pass in the window was abandoned (%s)\n", by);   // ポイントカムの間でリリースした (rev.73)
  g_rewDone = false;
  SLOGF("[REW] to hist %lu (%d rows back, %lu passes, end %lu) (%s)\n", (unsigned long)a,
                histBandsIn(a, end), (unsigned long)(end - a), (unsigned long)end, by);
  M5.Speaker.tone(1500, 50, 1);
  announceRewind();                                        // 音声 36 (rev.74)
  g_dirty = true; g_t5PatDirty = true; g_t5BtnDirty = true;
  sendStatus(true);
  return true;
}
// 編み直しをやめる (元の段に戻す)
static bool devRewindCancel(const char* by) {
  if (!g_eng.rep) return false;
  portENTER_CRITICAL(&g_mux);
  bool ok = g_eng.rewindCancel();
  portEXIT_CRITICAL(&g_mux);
  if (!ok) { SLOGF("[REW] cancel refused (%s): carriage in the window\n", by); M5.Speaker.tone(500, 120, 1); return false; }
  g_voice.drop(V_REW_PLACE);
  SLOGF("[REW] canceled (%s)\n", by);
  g_dirty = true; g_t5PatDirty = true; g_t5BtnDirty = true;
  sendStatus(true);
  return true;
}
// シリアルの hist: 履歴の段 (新しいほうから 8 段) を出す
static void printHist() {
  uint32_t N = g_eng.histN, lo = histLo(N);
  SLOGF("[HIST] passes %lu (keep %u) hold=%u rep=%u pos=%lu end=%lu\n", (unsigned long)N, (unsigned)g_eng.histCap,
                g_eng.hold, g_eng.rep, (unsigned long)g_eng.repPos, (unsigned long)g_eng.repEnd);
  uint32_t e = N;
  for (int k = 0; k < 8 && e > lo; k++) {
    uint32_t st = histBandStart(e - 1, lo);
    const ce::RowSlot& h = histAt(st);
    SLOGF("[HIST] -%d: hist %lu..%lu row %u pass %u/%u\n", k + 1, (unsigned long)st, (unsigned long)(e - 1),
                  (unsigned)h.row, (unsigned)h.pno, (unsigned)(h.np ? h.np : 1));
    e = st;
  }
}

// ---- 画面: ヘッダ + 案内 -------------------------------------------------------
static const char* ctrlSym(uint8_t c) {   // 付録B (＊ は ASCII の * で代用)
  switch (c & 7) { case 4: return "<"; case 2: return "*"; case 6: return "{";
                   case 1: return ">"; case 3: return "}"; default: return " "; }
}

// 空通しの不一致の理由 (表示用)
static const char* calErrText(uint8_t e) {
  if (e & ce::E_WRONG_DIR)    return TR(T_E_WRONG_DIR);
  if (e & ce::E_NO_CURSOR)    return TR(T_E_NO_CURSOR);
  if (e & ce::E_MULTI_CURSOR) return TR(T_E_MULTI_CURSOR);
  if (e & ce::E_NO_CAM)       return TR(T_E_NO_CAM);
  if (e & ce::E_CAM_COUNT)    return TR(T_E_CAM_COUNT);
  if (e & ce::E_TOO_MANY)     return TR(T_E_TOO_MANY);
  if (e & ce::E_OFF)          return TR(T_E_OFF);
  if (e & ce::E_OVERFLOW)     return TR(T_E_OVERFLOW);
  return "";
}

// 案内領域の文字 (日本語: efont 16px、size 2 で 32px)
static void gdJ(int x, int y, uint16_t col, uint8_t size, const char* s) {
  gdCanvas.setFont(&fonts::efontJA_16); gdCanvas.setTextSize(size);
  gdCanvas.setTextColor(col); gdCanvas.setCursor(x, y); gdCanvas.print(s);
}
static void gdA(int x, int y, uint16_t col) {   // 以降 printf で ASCII 小文字 (6x8)
  gdCanvas.setFont(&fonts::Font0); gdCanvas.setTextSize(1);
  gdCanvas.setTextColor(col); gdCanvas.setCursor(x, y);
}
// 太い矢印。dir < 0 = ←、dir > 0 = →
static void gdArrow(int x, int y, int w, int h, int8_t dir, uint16_t col) {
  if (!dir) return;
  int head = h * 3 / 4, bar = h / 3;
  if (dir < 0) {
    gdCanvas.fillTriangle(x, y + h / 2, x + head, y, x + head, y + h - 1, col);
    gdCanvas.fillRect(x + head, y + (h - bar) / 2, w - head, bar, col);
  } else {
    gdCanvas.fillTriangle(x + w - 1, y + h / 2, x + w - 1 - head, y, x + w - 1 - head, y + h - 1, col);
    gdCanvas.fillRect(x, y + (h - bar) / 2, w - head, bar, col);
  }
}

// 文字の幅 (efontJA_16、倍率 size)
static int gdW(uint8_t size, const char* t) {
  gdCanvas.setFont(&fonts::efontJA_16); gdCanvas.setTextSize(size);
  return gdCanvas.textWidth(t);
}

// 右上: 現在パスの糸色見本 (「パス 色n」と パス番号を 3 倍で) + パス順の色チップ (案内領域の座標。rev.38)
static void drawPassPanel() {
  int n = g_passes;
  bool have = g_lastPass > 0;
  uint16_t bg = have ? g_pal565[g_lastColor & 7] : COL_BG, fg = have ? textOn(g_lastColor) : COL_TXT;
  gdCanvas.fillRect(SW_X, SW_Y, SW_W, SW_H, bg);
  gdCanvas.drawRect(SW_X, SW_Y, SW_W, SW_H, COL_LINE);
  char b[24];
  if (!have)                 snprintf(b, sizeof(b), "%s", TR(T_PASS));
  else if (g_lastColor == 0) snprintf(b, sizeof(b), "%s", TR(T_PASS_BG));
  else                       snprintf(b, sizeof(b), TR(T_PASS_COLOR), g_lastColor);
  gdJ(SW_X + 6, SW_Y + 3, fg, 1, b);
  if (have) snprintf(b, sizeof(b), "%d/%d", g_lastPass, n < 1 ? 1 : n);
  else      snprintf(b, sizeof(b), "-/%d", n < 1 ? 1 : n);
  uint8_t sz = gdW(3, b) <= SW_W - 8 ? 3 : 2;
  gdJ(SW_X + (SW_W - gdW(sz, b)) / 2, SW_Y + (sz == 3 ? 20 : 30), fg, sz, b);
  // チップはパスの順 (1パスは 色1 / 地色(非選針) の 2 つ)
  int cnt = (n < 2) ? 2 : n;
  for (int i = 0; i < cnt; i++) {
    int cno = (n < 2) ? (i == 0 ? 1 : 0) : passColorNo(i + 1, n);
    int x0 = SW_X + i * SW_W / cnt, x1 = SW_X + (i + 1) * SW_W / cnt;
    gdCanvas.fillRect(x0, CH_Y, x1 - x0, CH_H, g_pal565[cno]);
    bool cur = (g_lastPass > 0) && ((n < 2) ? (i == 0) : (g_lastPass == i + 1));
    gdCanvas.drawRect(x0, CH_Y, x1 - x0, CH_H, cur ? COL_CUR : COL_LINE);
    if (cur && x1 - x0 > 4) gdCanvas.drawRect(x0 + 1, CH_Y + 1, x1 - x0 - 2, CH_H - 2, COL_CUR);
  }
}

// 段を大きく: 「段」+ 今のデザイン段 (3 倍、黄) + 「/全段」。y = 3 倍の文字の上端。入らなければ 2 倍 (rev.38)
// 数字は「段」(英語は Row) の幅の右から置く。日本語は 6 + 32 + 4 = 42 で以前と同じ (rev.49)
static void drawRowBig(int y) {
  int designRows = g_passes > 0 ? g_rows / g_passes : 0;
  char cur[12], tot[12];
  if (g_lastPass > 0) snprintf(cur, sizeof(cur), "%d", g_lastDesignNo); else snprintf(cur, sizeof(cur), "-");
  snprintf(tot, sizeof(tot), "/%d", designRows);
  int nx = 6 + gdW(2, TR(T_ROW_BIG)) + 4;                     // 数字の左端
  int room = SW_X - 6 - nx;                                   // 「段」の右から糸色見本まで
  uint8_t sz = (gdW(3, cur) + 4 + gdW(2, tot) <= room) ? 3 : 2;
  gdJ(6, y + 16, COL_TXT, 2, TR(T_ROW_BIG));
  gdJ(nx, sz == 3 ? y : y + 16, COL_CUR, sz, cur);
  gdJ(nx + gdW(sz, cur) + 4, y + 16, COL_TXT, 2, tot);
}

// 制御ニブル・keyFlags・送出段の 1 行 (ASCII)
static void drawCtrlLine(int y) {
  gdA(6, y, COL_LINE);
  if (g_lastRow >= 0) gdCanvas.printf("IDX %d/%d %s ", g_lastRow, g_rows, g_lastDir ? "UP" : "DOWN");
  gdCanvas.printf("CTRL:%d%d%d%d %s%s ", (g_lastCtrl >> 3) & 1, (g_lastCtrl >> 2) & 1, (g_lastCtrl >> 1) & 1, g_lastCtrl & 1,
                  ctrlSym(g_lastCtrl), (g_lastCtrl & 8) ? " BZ" : "");
  gdCanvas.printf("%s%s%s%s%s%s", (g_flags & KF_INVERT) ? "INV " : "", (g_flags & KF_FLIP) ? "FLP " : "",
                  (g_flags & KF_MIRROR) ? "MIR " : "", (g_flags & KF_CHEVRON) ? "CHV " : "",
                  (g_flags & KF_V2) ? "V2 " : "", (g_flags & KF_H2) ? "H2" : "");
}

// 表示専用 (キャリッジなし) の案内領域: 従来の状態表示
static void drawLegacyBody() {
  const char* st = "WAIT"; uint16_t stc = COL_TXT;
  switch (g_state) {
    case S_WAIT:    st = "WAIT";  stc = COL_TXT;  break;
    case S_READY:   st = "READY"; stc = COL_RDY;  break;
    case S_RUN:     st = "RUN";   stc = COL_RUN;  break;
    case S_STOPPED: st = "STOP";  stc = COL_STOP; break;
  }
  gdCanvas.setFont(&fonts::Font0);
  gdCanvas.setTextSize(2); gdCanvas.setTextColor(stc); gdCanvas.setCursor(6, 6); gdCanvas.printf("%-5s", st);
  gdA(78, 6, COL_TXT);  gdCanvas.printf("%dx%d DISPLAY ONLY", g_width, g_rows);
  gdA(78, 16, COL_TXT);
  /* PAL:APP = アプリから受け取った糸色で描いている / PAL:DEF = 内蔵の既定色 (パレット未受信) */
  gdCanvas.printf("%dCOL %dPASS PAL:%s %dpx", g_passes < 2 ? 2 : g_passes, g_passes, g_hasPal ? "APP" : "DEF", markPx(g_width, g_flags));
  drawRowBig(38);                                  // 段を大きく (パスは右上の糸色見本、rev.38)
  drawCtrlLine(133);
  drawPassPanel();
}

/* 音量の表示 (接続待ちの画面。rev.41): 「音量」+ 10 段のバー + 「n/10」。y = 案内領域の座標 */
static void drawVolume(int y) {
  gdJ(6, y, COL_TXT, 1, TR(T_VOLUME));
  const int x0 = 46, cw = 14, gap = 3, ch = 14;
  for (int i = 0; i < VOL_LEVELS; i++) {
    int x = x0 + i * (cw + gap);
    if (i < g_volLv) gdCanvas.fillRect(x, y + 1, cw, ch, COL_RUN);
    else             gdCanvas.drawRect(x, y + 1, cw, ch, COL_LINE);
  }
  char b[12];
  snprintf(b, sizeof(b), "%u/%u", g_volLv, VOL_LEVELS);
  gdJ(x0 + VOL_LEVELS * (cw + gap) + 6, y, COL_TXT, 1, b);
}
/* 案内の領域に出すボタンの割当 (Core2。画面の下のボタンの位置に合わせて 3 つに分ける。rev.41) */
static void drawBtnRow(int y, const char* const lab[3]) {
  for (int i = 0; i < 3; i++) {
    if (!lab[i][0]) continue;
    int x0 = i * SCR_W / 3, x1 = (i + 1) * SCR_W / 3;
    gdCanvas.drawRect(x0 + 2, y, x1 - x0 - 4, 20, i ? COL_RDY : COL_LINE);
    gdJ(x0 + (x1 - x0 - gdW(1, lab[i])) / 2, y + 2, i ? COL_RDY : COL_TXT, 1, lab[i]);
  }
}

static void drawGuide() {
  gdCanvas.fillSprite(COL_BG);
  if (!g_carriage) { drawLegacyBody(); gdCanvas.pushSprite(0, GD_Y); return; }
  Snap s = snap();
  int8_t nx = nextMove(s);
  const char* lr  = nx < 0 ? TR(T_DIR_L) : TR(T_DIR_R);
  char b[96];
  /* キャリッジ未確認 (rev.53): 空通しを始めようとしたが、INP と IN1 が H にならない。
     A = 接続確認を無視して空通し / B = やめる。アプリにも同じ問い合わせ (STATUS [11] bit2) を出す */
  if (g_carAsk) {
    gdJ(6, 4, COL_CLIP, 2, TR(T_C_TITLE));
    gdJ(6, 44, COL_TXT, 1, TR(IN_PULL_ENABLE ? T_C_L1 : T_C_L1P));   // 判定に合わせる (rev.58)
    gdJ(6, 64, COL_TXT, 1, TR(T_C_L2));
    gdJ(6, 88, COL_RDY, 1, TR(T_C_L3));
    const char* lab[3] = { TR(T_BTN_A_IGNORE), TR(T_BTN_B_CANCEL), "" };
    if (!g_btnBarH) drawBtnRow(GD_H - 21, lab);
    gdCanvas.pushSprite(0, GD_Y);
    return;
  }
  /* SRパタコン接続待ち: アプリ (編み機コントロール) がまだつないでいない。空通し待ちより前に出す。
     空通しが済んだあとに切れたときもここへ戻り、済んでいることを添える。
     空通し待ち (置いて動かす前) の間に切れたときもここへ戻る (rev.35)。つなぎ直すと空通し待ちの案内に戻る。
     本体の A・B ボタンで始めた空通し (アプリなし) と、往路・復路の途中はその案内を出す。
     接続待ちにするのは、起動直後と、SRパタコンの「切断」(BYE) か本体の A+C で切ったときだけ。
     BYE なしで切れたとき (ネットワーク等) は画面を変えず、その段階の案内のままにする (rev.37)。 */
  if (appWaiting()) {
    gdJ(6, 4, COL_RDY, 2, TR(T_W_TITLE));
    gdJ(6, 40, COL_TXT, 1, TR(T_W_L1));
    gdJ(6, 57, COL_TXT, 1, TR(T_W_L2));
    if (s.ok)                      gdJ(6, 73, COL_RUN, 1, TR(T_W_CALDONE));
    else if (s.ph == ce::PH_PLACE) gdJ(6, 73, COL_STOP, 1, TR(T_W_CALCUT));
    else                           gdJ(6, 73, COL_LINE, 1, TR(T_W_CALLATER));
    gdA(6, 91, COL_LINE);
    if (WiFi.status() == WL_CONNECTED) gdCanvas.printf("ws://%s:%u  %s", WiFi.localIP().toString().c_str(), WS_PORT, g_cfg.host);
    else                               gdCanvas.print("WiFi disconnected");
    drawVolume(102);
    const char* lab[3] = { TR(T_BTN_A_CAL), TR(T_BTN_B_VOLDN), TR(T_BTN_C_VOLUP) };
    if (!g_btnBarH) drawBtnRow(GD_H - 21, lab);       // Core2: 画面の下のボタン A・B・C の割当 (CoreS3 は下のタッチボタンに出す)
    gdCanvas.pushSprite(0, GD_Y);
    return;
  }
  switch (s.ph) {
    case ce::PH_UNCAL:
      gdJ(6, 4, COL_RDY, 2, TR(T_U_TITLE));
      gdJ(6, 44, COL_TXT, 1, TR(T_U_L1));
      gdJ(6, 64, COL_TXT, 1, TR(T_U_L2));
      gdA(6, 88, COL_LINE); gdCanvas.print("A:CALIBRATE C(hold):WiFi A+C(hold):BYE");
      break;
    case ce::PH_PLACE:
      /* 開始側は指定しない (rev.74): ポイントカムの外に置いて、左右どちらへ動かしてもよい (矢印も両方) */
      gdJ(6, 4, COL_STOP, 2, TR(T_P_TITLE));
      gdArrow(214, 6, 46, 30, -1, COL_STOP);
      gdArrow(268, 6, 46, 30, +1, COL_STOP);
      gdJ(6, 44, COL_TXT, 1, TR(T_P_L1));
      gdJ(6, 64, COL_TXT, 1, TR(T_P_L2));
      if (s.err) { snprintf(b, sizeof(b), TR(T_P_ERR), calErrText(s.err)); gdJ(6, 84, COL_CLIP, 1, b); }
      break;
    case ce::PH_OUT: case ce::PH_BACK:
      gdJ(6, 4, COL_RUN, 2, s.ph == ce::PH_OUT ? TR(T_O_TITLE) : TR(T_B_TITLE));
      gdArrow(222, 6, 92, 30, nx, COL_RUN);
      snprintf(b, sizeof(b), s.ph == ce::PH_OUT ? TR(T_O_L1) : TR(T_B_L1),
               s.ph == ce::PH_OUT ? (nx < 0 ? TR(T_SIDE_L) : TR(T_SIDE_R)) : lr);
      gdJ(6, 44, COL_TXT, 1, b);
      snprintf(b, sizeof(b), TR(T_O_L2), s.recN, s.recE, s.recC);
      gdJ(6, 64, COL_TXT, 1, b);
      break;
    case ce::PH_READY:
      gdJ(6, 4, COL_RUN, 2, TR(T_R_TITLE));
      gdJ(6, 44, COL_TXT, 1, TR(T_R_L1));
      if (s.nwin > 1) snprintf(b, sizeof(b), TR(T_R_ZONE2), s.lo[0], s.hi[0], s.lo[1], s.hi[1]);
      else            snprintf(b, sizeof(b), TR(T_R_ZONE1), s.lo[0], s.hi[0], s.hi[0] - s.lo[0] + 1, lr);
      gdJ(6, 64, COL_TXT, 1, b);
      gdA(6, 88, COL_LINE);
      gdCanvas.printf("OFF %d  CAM", s.off);
      for (int i = 0; i < s.ncam; i++) gdCanvas.printf(" %d", s.cam[i]);
      if (s.pc3) gdCanvas.print("  (PC3 ignored)");
      gdA(6, 100, COL_LINE);                       // 区間ごとの基準目 (目1 の針。c = カーソル / m = 区間の中央。rev.64)
      gdCanvas.print("ST1");
      for (int i = 0; i < s.nwin; i++) gdCanvas.printf(" %s%c%d", i ? "/ " : "", s.refMid[i] ? 'm' : 'c', s.ref[i]);
      break;
    case ce::PH_KNIT: {
      /* 編み込み中 (rev.38): 向き (矢印と「左へ／右へ」) を上に、段を大きく (今の段は 3 倍)。
         パスは右上の糸色見本に 3 倍で出す。その下に状態・目数、最下行に制御ビット (ASCII) */
      uint16_t dc = g_moving ? COL_RUN : COL_RDY;
      if (nx) { gdArrow(6, 6, 64, 30, nx, dc); gdJ(80, 4, dc, 2, nx < 0 ? TR(T_DIR_L_BIG) : TR(T_DIR_R_BIG)); }
      else { gdArrow(6, 6, 32, 30, -1, dc); gdArrow(40, 6, 32, 30, +1, dc); gdJ(80, 4, dc, 2, TR(T_DIR_EITHER_BIG)); }   // 編み直しの最初のパス: 左右どちらへでも (rev.74)
      drawRowBig(38);
      if (s.rep) { snprintf(b, sizeof(b), TR(T_K_REWIND), (unsigned long)(s.repEnd - s.repPos)); gdJ(6, 96, COL_CUR, 1, b); }   // rev.68
      else if (s.hold)                 gdJ(6, 96, COL_STOP, 1, g_rewDone ? TR(T_K_REWDONE) : TR(T_K_PAUSED));
      else if (s.warn & ce::W_SYNC)    gdJ(6, 96, COL_CLIP, 1, TR(T_K_SYNC));
      else if (s.warn & ce::W_NODATA)  gdJ(6, 96, COL_CLIP, 1, TR(T_K_NODATA));
      else if (s.warn & ce::W_PARTIAL) gdJ(6, 96, COL_CLIP, 1, TR(T_K_PARTIAL));
      else                             gdJ(6, 96, COL_RUN, 1, g_sending ? TR(T_K_KNITTING) : TR(T_K_WAITSEND));
      int w = g_width * ((g_flags & KF_H2) ? 2 : 1);
      snprintf(b, sizeof(b), TR(T_K_INFO), w, s.k, (unsigned)s.trav, (unsigned)s.qn);   // 先読み = キューのパス数 (rev.65)
      gdJ(6, 114, COL_TXT, 1, b);
      drawCtrlLine(133);
      drawPassPanel();
      break;
    }
    default:
      gdJ(6, 4, COL_TXT, 2, TR(T_JUDGING));
      break;
  }
  gdCanvas.pushSprite(0, GD_Y);
}

static void drawHeader() {
  M5.Display.fillRect(0, 0, SCR_W, HDR_H, COL_BG);
  M5.Display.setFont(&fonts::Font0);
  M5.Display.setTextColor(COL_TXT, COL_BG);
  M5.Display.setTextSize(1);
  M5.Display.setCursor(4, 4);
  M5.Display.print("KNIT CTRL");
  M5.Display.setCursor(64, 4);
  if (WiFi.status() == WL_CONNECTED) M5.Display.printf("%s:%u %s", WiFi.localIP().toString().c_str(), WS_PORT, g_cfg.host);
  else                               M5.Display.print("WiFi disconnected");
  M5.Display.setCursor(250, 4);
  M5.Display.printf("CL:%d", g_clients);             // 右の空通しの開始側 (" R " / " L ") は rev.74 でやめた
  M5.Display.drawFastHLine(0, HDR_H - 1, SCR_W, COL_LINE);
}

// CoreS3: 画面の下のタッチボタン (A・B・C) の名前
static void drawButtonBar() {
  if (!g_btnBarH) return;
  int y = SCR_H - g_btnBarH;
  const char* lab[3] = { TR(T_BTN_A_CAL), "", TR(T_BTN_C_WIFI) };   // B は使わない (rev.73 までは空通しの開始側)
  if (!g_carriage) { lab[0] = TR(T_BTN_A_CLEAR); lab[1] = ""; }
  else if (g_carAsk) { lab[0] = TR(T_BTN_A_IGNORE); lab[1] = TR(T_BTN_B_CANCEL); }       // 接続確認の問い合わせ (rev.53)
  else if (appWaiting()) { lab[1] = TR(T_BTN_B_VOLDN); lab[2] = TR(T_BTN_C_VOLUP); }   // 接続待ちの画面では音量 (rev.41)
  M5.Display.fillRect(0, y, SCR_W, g_btnBarH, 0x18E3);
  M5.Display.setFont(&fonts::efontJA_16);
  M5.Display.setTextSize(1);
  for (int i = 0; i < 3; i++) {
    int x0 = i * SCR_W / 3, x1 = (i + 1) * SCR_W / 3;
    M5.Display.drawRect(x0, y, x1 - x0, g_btnBarH, COL_LINE);
    bool off = (i < 2 && g_sending);                        // 送信中は A・B を受け付けない
    M5.Display.setTextColor(off ? COL_LINE : COL_TXT);
    M5.Display.setCursor(x0 + 6, y + (g_btnBarH - 16) / 2);
    M5.Display.print(lab[i]);
  }
  M5.Display.setFont(&fonts::Font0);
}

// ==== Tab5 の画面 (1280×720 のタッチ画面。rev.68。配置は config.h の「8.」) ====================
/* rev.68b: 上段は左にキャリッジのアニメーションか方向表示 (T5_CARRIAGE_ANIM)、右に段・パス・状態。パターンは右へ広げ
   (編み直しのボタンは右端)、ボタンを低くして段を多く出す。
   ・キャリッジの表示 (上段の左。rev.71): ベッド・選針区間・ポイントカム・カーソルの上に、キャリッジの絵を、止まっていればいる側の
     端、動いていれば中央に置き、動かす向きの矢印と文言 (矢印の上) を出す。絵の位置のアニメーションはしない (rev.70 までは針位置を
     追って動かしていたが、動き出しで行き先の端へ飛んでから戻ることがあった)。止まってから T5_REST_MS までは移動中のまま。
     選針しているときはキャリッジをそのパスの糸色で塗る。
     T5_CARRIAGE_ANIM = false では代わりに大きな矢印と「右から左へ動かす」などの文言、その下にキャリッジの位置を出す。
   ・段・パス・状態 (上段の右): 段 (3 倍)・パスの糸色見本・パスの順の色チップ・状態・目数など。編み込み前は案内の文。
   ・パターン (中段): いちばん上が次に編む段 (先読みの先頭)、その下へ編み終えた段 (履歴) を新しい順に並べ、編むたびに
     下へ流す (編み機の編み地と同じ向き。rev.69。T5_PAT_NEWEST_TOP = false なら rev.68 と同じく次に編む段がいちばん下で、
     編み終えた段を上へ積む)。次に編む段に黄色の枠 (一時停止・編み直しの間は「元の段」)、編み直している段にマゼンタの
     太い枠を描く。段に触れるとその段から編み直す (一時停止中か送信していないとき)。戻せるのは画面に出ている段まで。
   ・ボタン: 下の段 (停止／再開・空通し・空通し位置・編直し位置・消去・音量−・音量＋・切断。rev.72) と、右端の編み直し (上から 進める▲・
     戻す▼・やめる。マゼンタの枠が動く向きの矢印。rev.68 の並び (T5_PAT_NEWEST_TOP = false) は 戻す▲・進める▼・やめる)。
     消去と切断は T5_HOLD_MS の長押し (rev.72 で WiFi 設定のボタンは外した)。押せないボタンは灰色。 */
#if defined(CONFIG_IDF_TARGET_ESP32P4) || !defined(ESP_PLATFORM)
#define T5_FONT_L (&fonts::efontJA_24)     // Tab5 (とホストの試験) は 24px の日本語フォント
#else
#define T5_FONT_L (&fonts::efontJA_16)     // Tab5 の画面を使わない機種のビルドではフォントを増やさない (CoreS3 の 3MB APP に収める)
#endif
#define T5_FONT_S (&fonts::efontJA_16)
typedef decltype(&fonts::efontJA_16) T5Font;
static const int T5_GUT_W = 64;            // パターンの左の段番号の幅

M5Canvas t5Hdr(&M5.Display), t5Top(&M5.Display), t5Pat(&M5.Display), t5Inf(&M5.Display), t5Btn(&M5.Display), t5Rew(&M5.Display);

static void t5Txt(M5Canvas& c, int x, int y, uint16_t col, float sz, const char* t, T5Font f = T5_FONT_L) {
  c.setFont(f); c.setTextSize(sz); c.setTextColor(col); c.setCursor(x, y); c.print(t);
}
static int t5W(M5Canvas& c, float sz, const char* t, T5Font f = T5_FONT_L) { c.setFont(f); c.setTextSize(sz); return c.textWidth(t); }
static void t5TxtC(M5Canvas& c, int cx, int y, uint16_t col, float sz, const char* t, T5Font f = T5_FONT_L) {
  t5Txt(c, cx - t5W(c, sz, t, f) / 2, y, col, sz, t, f);
}
// maxW に収まる文字の倍率 (sz から 0.5 ずつ下げる。1 より小さくしない)
static float t5Fit(M5Canvas& c, const char* t, int maxW, float sz, T5Font f = T5_FONT_L) {
  for (; sz > 1.0f; sz -= 0.5f) if (t5W(c, sz, t, f) <= maxW) return sz;
  return 1.0f;
}
// 太い矢印。dir 1 = ← / 2 = →
static void t5Arrow(M5Canvas& c, int x, int y, int w, int h, int dir, uint16_t col) {
  if (dir != 1 && dir != 2) return;
  int head = h, bar = h * 2 / 5;
  if (dir == 1) { c.fillTriangle(x, y + h / 2, x + head, y, x + head, y + h - 1, col); c.fillRect(x + head, y + (h - bar) / 2, w - head, bar, col); }
  else { c.fillTriangle(x + w - 1, y + h / 2, x + w - 1 - head, y, x + w - 1 - head, y + h - 1, col); c.fillRect(x, y + (h - bar) / 2, w - head, bar, col); }
}
static int t5Clamp(int v, int lo, int hi) { return v < lo ? lo : (v > hi ? hi : v); }

// いまの状態の名前と色 (方向表示の右の札・情報の見出し)
static const char* t5State(const Snap& s, uint16_t& col) {
  if (!g_carriage) { col = COL_RDY; return "DISPLAY ONLY"; }
  if (g_carAsk)     { col = COL_CLIP; return TR(T_C_TITLE); }
  if (appWaiting()) { col = COL_RDY; return TR(T_W_TITLE); }
  if (s.rep)        { col = T5_COL_REW; return TR(T5_ST_REWIND); }
  if (s.hold)       { col = T5_COL_PAUSE; return TR(T5_ST_PAUSE); }
  switch (s.ph) {
    case ce::PH_KNIT:  col = g_sending ? COL_RUN : COL_RDY; return g_sending ? TR(T5_ST_KNIT) : TR(T5_ST_WAIT);
    case ce::PH_READY: col = COL_RUN; return TR(T5_ST_READY);
    case ce::PH_PLACE: case ce::PH_OUT: case ce::PH_BACK: col = T5_COL_CURSOR; return TR(T5_ST_CAL);
    default:           col = COL_RDY; return TR(T5_ST_UNCAL);
  }
}

// ---- ヘッダー
static void t5DrawHeader() {
  M5Canvas& c = t5Hdr;
  c.fillSprite(T5_COL_HDR);
  t5Txt(c, 14, 10, COL_TXT, 1, TR(T5_TITLE));
  char b[96];
  if (WiFi.status() == WL_CONNECTED) snprintf(b, sizeof(b), "%s:%u  %.16s", WiFi.localIP().toString().c_str(), WS_PORT, g_cfg.host);
  else                               snprintf(b, sizeof(b), "WiFi disconnected");
  t5Txt(c, 250, 10, T5_COL_SUB, 1, b);
  snprintf(b, sizeof(b), TR(T5_CLIENTS), g_clients);
  t5Txt(c, 740, 10, COL_TXT, 1, b);                         // 空通しの開始側の札は rev.74 でやめた
  snprintf(b, sizeof(b), TR(T5_VOL), g_volLv, VOL_LEVELS);
  t5Txt(c, 1070, 10, COL_TXT, 1, b);
  t5Txt(c, T5_W - 8 - t5W(c, 1, FW_REV, T5_FONT_S), 14, T5_COL_SUB, 1, FW_REV, T5_FONT_S);
  c.drawFastHLine(0, T5_HDR_H - 1, T5_W, COL_LINE);
  c.pushSprite(0, 0);
}

// ---- 方向表示とベッド (キャリッジのアニメーション)
struct T5Car { int8_t move; };              // 最後に動いた向き 1 左へ / 2 右へ (rev.71。位置を追うのはやめた)
T5Car    g_t5c = {};
uint32_t g_t5TopSig = 0;                   // 前に描いたときの状態 (変わらず、絵も止まっていれば描かない)

// 描いたら true。戻り値の glide = 次のコマも描くか調べる (止まってから T5_REST_MS たつまで)
static bool t5DrawTop(uint32_t now, bool force, bool& glide) {
  Snap s = snap();
  const bool ok = s.ok && (s.ph == ce::PH_READY || s.ph == ce::PH_KNIT);
  const int nwin = ok ? s.nwin : 0;
  int d0 = -60, d1 = 60;                                   // 描く針の範囲 (カーソル基準)。区間があれば区間とカーソルが入るように
  if (nwin) {
    int lo = 0, hi = 0;
    for (int w = 0; w < nwin; w++) { if (s.lo[w] < lo) lo = s.lo[w]; if (s.hi[w] > hi) hi = s.hi[w]; }
    int pad = (hi - lo) * 15 / 100; if (pad < 6) pad = 6;
    d0 = lo - pad; d1 = hi + pad;
  }
  const int W = T5_TOP_W, mx = 60;                          // 上段の左 (rev.68b: 横いっぱいから左側へ縮めた)
  const float span = (float)(W - 2 * mx), step = span / (float)(d1 - d0);
  auto X = [&](float v) { return mx + (v - d0) * step; };
  const bool startL = s.outDir > 0;                         // 空通しを左端から始めた (PC1.. は往路で出会った順。rev.74 から動かした向きで決まる)
  T5Car& T = g_t5c;
  /* rev.71: キャリッジの絵は動かさない (位置のアニメーションをやめた)。止まっていればいる側の端、動いていればベッドの中央に置き、
     向きは矢印と文言だけで出す。止まってから T5_REST_MS までは移動中のまま (一息ついただけで端へ飛ばない)。
     rev.70 までは針位置を追って絵を動かしていたが、動き出した直後や途中で止まったときに行き先の端へ飛び、針位置が分かると
     途中へ戻る、というように左右へ飛んでいた */
  const bool movNow = carMoving();
  const bool busy = movNow || (g_lastMoveMs && now - g_lastMoveMs < T5_REST_MS);
  if (movNow) T.move = s.dir < 0 ? 1 : 2;                   // 最後に動いた向き (止まった直後もこの向きで出す)
  const int move = busy ? T.move : 0;                       // 今の動き 0 停止 / 1 左へ / 2 右へ
  const int8_t nm = nextMove(s);
  const int next = nm < 0 ? 1 : (nm > 0 ? 2 : 0);           // 次に動かす向き (STATUS [4])
  const int sideN = s.lastDir < 0 ? 1 : (s.lastDir > 0 ? 0 : 2);   // いる側 0 右端 / 1 左端 / 2 不明 (STATUS [2])
  const int ph = s.ph, cnt = s.k > 0 ? s.k : 0;
  const bool moving = move > 0;
  const bool calStop = !moving && cnt > 0 && (ph == ce::PH_OUT || ph == ce::PH_BACK);
  /* 左右どちらへ動かしてもよい (rev.74): 空通し待ちと、編み直しの最初のパスを待っている間 (止まっているとき) */
  const bool eitherWay = !moving && !calStop && (ph == ce::PH_PLACE || (ph >= ce::PH_READY && s.repWait));
  const int dirN = moving ? move : calStop ? (ph == ce::PH_OUT ? 3 - (next ? next : 1) : 0) : next;
  const int cw = 116, ch = 42;
  float tx = moving || sideN == 2 ? X((d0 + d1) / 2.0f) : X(sideN == 1 ? d0 : d1);
  if (tx < cw / 2 + 2) tx = cw / 2 + 2;
  if (tx > W - cw / 2 - 2) tx = W - cw / 2 - 2;
  glide = busy && !movNow;                                  // 止まって T5_REST_MS たつまで描き直しの判定を続ける
  const int cx = (int)(tx + 0.5f);
  // 文言 (SRパタコンの bed.* と同じ)
  char lab[96];
  auto lrW = [&](bool left) { return left ? TR(T_SIDE_L) : TR(T_SIDE_R); };
  if (moving)                    snprintf(lab, sizeof(lab), TR(T5_BED_MOVING), lrW(dirN == 1));
  else if (calStop)              { if (ph == ce::PH_OUT) snprintf(lab, sizeof(lab), TR(T5_BED_OUTSTOP), lrW(dirN != 1), lrW(dirN == 1));
                                   else snprintf(lab, sizeof(lab), "%s", TR(T5_BED_RETSTOP)); }
  else if (ph == ce::PH_PLACE)   snprintf(lab, sizeof(lab), "%s", TR(T5_BED_CAL1));     // 左右どちらからでも (rev.74)
  else if (ph == ce::PH_OUT)     snprintf(lab, sizeof(lab), TR(T5_BED_CALOUT), lrW(dirN == 1));
  else if (ph == ce::PH_BACK)    snprintf(lab, sizeof(lab), TR(T5_BED_CALRET), lrW(dirN == 1));
  else if (ph >= ce::PH_READY && s.repWait) snprintf(lab, sizeof(lab), "%s", TR(T5_BED_REWANY));   // 編み直し: 左右どちらからでも (rev.74)
  else if (ph >= ce::PH_READY)   snprintf(lab, sizeof(lab), TR(T5_BED_MOVE), dirN == 1 ? TR(T5_BED_RL) : dirN == 2 ? TR(T5_BED_LR) : "");
  else                           snprintf(lab, sizeof(lab), "%s", TR(T5_BED_START));
  const uint16_t col = moving ? T5_COL_MOVE : (ph >= ce::PH_PLACE && ph <= ce::PH_BACK) ? T5_COL_CURSOR : T5_COL_CAM;
  char sub[48] = "";                                        // 方向表示の 2 行目: キャリッジの位置
  if (!T5_CARRIAGE_ANIM) {
    if (ok && s.qOk) snprintf(sub, sizeof(sub), TR(T5_POS_N), (int)s.q);
    else if (sideN < 2) snprintf(sub, sizeof(sub), TR(T5_POS_END), sideN == 1 ? TR(T_END_L) : TR(T_END_R));
  }
  // 変わっていなければ描かない
  uint32_t sig = 2166136261UL;
  auto mix = [&](int32_t v) { sig = (sig ^ (uint32_t)v) * 16777619UL; };
  if (T5_CARRIAGE_ANIM) { mix(cx); mix(nwin); mix(s.lo[0]); mix(s.hi[0]); mix(s.lo[1]); mix(s.hi[1]); mix(s.bound); mix(s.bcno); mix(startL); }
  mix(dirN); mix(ph); mix(moving); mix(ok); mix(calStop); mix(g_lang);
  for (const char* p = lab; *p; p++) mix(*p);
  for (const char* p = sub; *p; p++) mix(*p);
  if (!force && !glide && sig == g_t5TopSig) return false;
  g_t5TopSig = sig;

  M5Canvas& c = t5Top;
  c.fillSprite(T5_COL_PANEL);
  if (!T5_CARRIAGE_ANIM) {
    // 方向表示: 大きな矢印と文言、その下にキャリッジの位置
    const int ah = 84, ay0 = 18;
    if (dirN == 1 || dirN == 2) t5Arrow(c, 16, ay0, 240, ah, dirN, col);
    else if (eitherWay) { t5Arrow(c, 16, ay0, 112, ah, 1, col); t5Arrow(c, 144, ay0, 112, ah, 2, col); }   // 左右どちらへでも (rev.74)
    else c.fillRoundRect(96, ay0 + 14, 72, ah - 28, 10, col);   // 動かさない (判定待ち)
    float lsz = t5Fit(c, lab, W - 280 - 8, 2.0f);
    t5Txt(c, 276, ay0 + (ah - (int)(24 * lsz)) / 2, col, lsz, lab);
    if (sub[0]) t5Txt(c, 276, T5_TOP_H - 34, T5_COL_SUB, 1, sub);
    c.pushSprite(0, T5_TOP_Y);
    return true;
  }
  // キャリッジのアニメーション (SRパタコンの CarriageBed と同じ配置を縮めたもの)
  const int cy = 34;                                        // キャリッジの上端 (上に動かす向きの文言)
  const int yb = 112;                                       // ベッドの上端
  t5Txt(c, 6, T5_TOP_H - 22, T5_COL_SUB, 1, TR(T5_BED_LEFT), T5_FONT_S);
  t5Txt(c, W - 6 - t5W(c, 1, TR(T5_BED_RIGHT), T5_FONT_S), T5_TOP_H - 22, T5_COL_SUB, 1, TR(T5_BED_RIGHT), T5_FONT_S);
  c.fillRoundRect((int)X(d0), yb, (int)span, 12, 3, T5_COL_BED);
  c.drawRoundRect((int)X(d0), yb, (int)span, 12, 3, T5_COL_BEDLN);
  const int tickStep = d1 - d0 > 160 ? 20 : 10;
  for (int v = ((d0 + (d0 < 0 ? 0 : tickStep - 1)) / tickStep) * tickStep; v <= d1; v += tickStep)
    if (v >= d0) c.drawFastVLine((int)X(v), yb + 12, 5, T5_COL_TICK);
  char b[16];
  for (int w = 0; w < nwin; w++) {                           // 選針区間とポイントカム (PC1.. は往路で出会った順)
    int xa = (int)(X(s.lo[w]) - step / 2), ww = (int)((s.hi[w] - s.lo[w] + 1) * step);
    if (ww < 2) ww = 2;
    c.fillRect(xa, yb - 4, ww, 20, T5_COL_WIN);
    c.drawRect(xa, yb - 4, ww, 20, T5_COL_CAM);
    for (int e = 0; e < 2; e++) {
      int v = e == 0 ? (startL ? s.lo[w] : s.hi[w]) : (startL ? s.hi[w] : s.lo[w]);
      int xv = (int)X(v);
      c.fillRect(xv - 1, yb - 18, 3, 14, T5_COL_CAM);
      snprintf(b, sizeof(b), "PC%d", 2 * w + e + 1);
      t5TxtC(c, xv, yb - 36, T5_COL_CAM, 1, b, T5_FONT_S);
      snprintf(b, sizeof(b), "%+d", v);
      t5TxtC(c, xv, yb + 18, 0xAD97, 1, b, T5_FONT_S);
    }
  }
  if (ok) {                                                 // カーソル (パターンの目1)
    int xc = (int)X(0);
    c.fillTriangle(xc - 7, yb - 16, xc + 7, yb - 16, xc, yb - 4, T5_COL_CURSOR);
    c.fillRect(xc - 1, yb - 4, 2, 20, T5_COL_CURSOR);
    t5TxtC(c, xc, yb + 18, T5_COL_CURSOR, 1, TR(T5_BED_CURSOR), T5_FONT_S);
  } else {
    t5TxtC(c, W / 2, yb + 18, 0x5B4E, 1, TR(T5_BED_HINT), T5_FONT_S);
  }
  // キャリッジと動かす向き (文言は矢印の上。矢印がないときはキャリッジの横、ベッドの中央の側)
  const bool paint = s.bound && g_carriage;                 // 選針している: そのパスの糸色で塗る
  const uint16_t cfill = paint ? g_pal565[s.bcno & 7] : T5_COL_CARR;
  c.fillRoundRect(cx - cw / 2, cy, cw, ch, 6, cfill);
  for (int k = 0; k < 3; k++) c.drawRoundRect(cx - cw / 2 + k, cy + k, cw - 2 * k, ch - 2 * k, 6 - k, col);
  t5TxtC(c, cx, cy + (ch - 24) / 2, paint ? textOn(s.bcno) : COL_TXT, 1, TR(T5_BED_CAR));
  const float lsz = t5Fit(c, lab, W - 16, 1.0f);
  const int lw = t5W(c, lsz, lab);
  if (dirN == 1 || dirN == 2) {
    int room = dirN == 1 ? cx - cw / 2 - 12 : W - (cx + cw / 2) - 12;
    int L = t5Clamp(room, 48, 260);
    int ax0 = dirN == 1 ? cx - cw / 2 - 8 : cx + cw / 2 + 8;
    int axl = dirN == 1 ? ax0 - L : ax0;
    t5Arrow(c, axl, cy + ch / 2 - 12, L, 24, dirN, col);
    int lx = t5Clamp(axl + L / 2 - lw / 2, 4, W - 4 - lw);
    t5Txt(c, lx, 4, col, lsz, lab);
  } else if (eitherWay) {
    /* 空通し待ち・編み直しの最初のパス (rev.74): 左右どちらへ動かしてもよいので、場所のある側に矢印を出し、文言はキャリッジの上の中央に置く
       (いる側が分からないとキャリッジはベッドの中央) */
    for (int dn = 1; dn <= 2; dn++) {
      int room = dn == 1 ? cx - cw / 2 - 12 : W - (cx + cw / 2) - 12;
      if (room < 40) continue;
      int L = t5Clamp(room, 40, 200), ax0 = dn == 1 ? cx - cw / 2 - 8 : cx + cw / 2 + 8;
      t5Arrow(c, dn == 1 ? ax0 - L : ax0, cy + ch / 2 - 12, L, 24, dn, col);
    }
    t5Txt(c, t5Clamp(cx - lw / 2, 4, W - 4 - lw), 4, col, lsz, lab);
  } else {
    bool nearR = cx > W / 2;
    int lx = nearR ? cx - cw / 2 - 10 - lw : cx + cw / 2 + 10;
    if (lx < 4 || lx + lw > W - 4) t5Txt(c, t5Clamp(cx - lw / 2, 4, W - 4 - lw), 4, col, lsz, lab);   // 横に入らなければ上の中央 (rev.74)
    else t5Txt(c, lx, cy + (ch - 24) / 2, col, lsz, lab);
  }
  c.pushSprite(0, T5_TOP_Y);
  return true;
}

// ---- パターン (編み終えた段・次の段・編み直しの枠)
/* 段 i (0 = 次に編む段、大きいほど古い) の帯の上端 (パターンの領域の中の y)。rev.69: T5_PAT_NEWEST_TOP なら上から下へ
   (いちばん上が次に編む段。上に T5_PAT_PAD の余白)、そうでなければ rev.68 と同じく下から上へ */
static int t5BandY(int i, int bh) { return T5_PAT_NEWEST_TOP ? T5_PAT_PAD + i * bh : T5_MID_H - (i + 1) * bh; }
// 領域の中の y にある段の番号 (帯の外は −1。段があるかは呼ぶ側で n と比べる)
static int t5BandAt(int ly, int bh) {
  if (T5_PAT_NEWEST_TOP) return ly < T5_PAT_PAD ? -1 : (ly - T5_PAT_PAD) / bh;
  return ly >= T5_MID_H ? -1 : (T5_MID_H - 1 - ly) / bh;
}
/* 段を新しいほうから並べる。b[0] は次に編む段 (編み直しのあとに続ける「元の段」): 先読みの先頭が最後に編んだ段の続きなら
   その段 (head = 1)、そうでなければ先頭だけの段 (先読みがなければ空の枠)。画面に入るぶんだけ並べる。 */
static void t5BuildBands(T5Bands& B) {
  portENTER_CRITICAL(&g_mux);
  B.N = g_eng.histN; B.rep = g_eng.rep; B.hold = g_eng.hold; B.repPos = g_eng.repPos; B.repEnd = g_eng.repEnd;
  B.hasHead = g_eng.head(B.head) ? 1 : 0;
  portEXIT_CRITICAL(&g_mux);
  int width = g_width; uint8_t flags = g_flags;
  if (width <= 0) {
    if (B.hasHead) { width = B.head.width; flags = B.head.kf; }
    else if (g_eng.histHas(B.N - 1)) { width = histAt(B.N - 1).width; flags = histAt(B.N - 1).kf; }
  }
  if (width <= 0) width = 1;
  B.width = width; B.flags = flags;
  const int aw = T5_PAT_W - T5_GUT_W - 8;
  B.marks = markCount(width, flags);
  int px = aw / (B.marks > 0 ? B.marks : 1);
  B.px = t5Clamp(px, 1, T5_MARK_MAX);
  int bh = B.px * ((flags & KF_V2) ? 2 : 1);
  B.bh = bh < T5_ROW_MIN ? T5_ROW_MIN : bh;
  int rows = (T5_MID_H - (T5_PAT_NEWEST_TOP ? T5_PAT_PAD : 0)) / B.bh;
  if (rows > T5_MAXBANDS) rows = T5_MAXBANDS;
  B.n = 0; B.iRep = -1;
  const uint32_t lo = g_eng.histCap ? histLo(B.N) : B.N;
  const bool knitting = B.N > 0 || B.hasHead || g_sending;
  const bool headCont = B.hasHead && B.N > lo && !histNewBand(histAt(B.N - 1), B.head);
  if (knitting && !headCont) B.b[B.n++] = { B.N, B.N, B.hasHead };
  uint32_t e = B.N;
  bool first = true;
  while (B.n < rows && e > lo) {
    uint32_t st = histBandStart(e - 1, lo);
    if (st == lo && lo > 0) break;                          // 先頭が履歴から消えた段は出さない (戻せない)
    B.b[B.n++] = { st, e, (uint8_t)(first && headCont) };
    first = false; e = st;
  }
  if (B.rep) for (int i = 0; i < B.n; i++) if (B.b[i].s <= B.repPos && B.repPos < B.b[i].e) { B.iRep = i; break; }
}

static void t5DrawPattern() {
  M5Canvas& c = t5Pat;
  c.fillSprite(T5_COL_BED);                                  // 黒い糸色の目が地に溶けないよう、黒ではなく紺の地
  static T5Bands B;
  t5BuildBands(B);
  if (B.n == 0) {
    t5TxtC(c, T5_PAT_W / 2, T5_MID_H / 2 - 8, T5_COL_SUB, 1, TR(T5_PAT_EMPTY), T5_FONT_S);
    c.drawRect(0, 0, T5_PAT_W, T5_MID_H, T5_COL_BEDLN);
    c.pushSprite(T5_PAT_X, T5_MID_Y);
    return;
  }
  const int gx = T5_GUT_W, aw = T5_PAT_W - T5_GUT_W - 8, px = B.px, bh = B.bh;
  const int shown = B.marks < aw / px ? B.marks : aw / px;
  const int x0 = gx + (aw - shown * px) / 2;
  const int designRows = g_passes > 0 ? g_rows / g_passes : 0;
  const int labEvery = bh >= 16 ? 1 : (16 + bh - 1) / bh;
  static uint8_t comp[MAX_STITCH];
  for (int i = 0; i < B.n; i++) {
    const T5Band& bd = B.b[i];
    const int y = t5BandY(i, bh);
    for (int x = 0; x < MAX_STITCH; x++) comp[x] = COMPO_EMPTY;
    int np = 1, w = B.width, row0 = -1, sess = -1; bool h2 = (B.flags & KF_H2) != 0; uint8_t have = 0;
    auto addPass = [&](const ce::RowSlot& h) {               // drawDesignBand と同じ合成 (2色は非選針 = 地色)
      np = h.np ? h.np : 1; w = h.width; h2 = h.h2 != 0; row0 = h.row; sess = h.sess;
      for (int x = 0; x < h.width && x < MAX_STITCH; x++) {
        if (stitchMarked(h.bits, h.width, x)) comp[x] = h.cno;
        else if (np < 2)                      comp[x] = 0;
      }
      if (h.pno >= 1 && h.pno <= MAX_PASS) have |= (uint8_t)(1 << (h.pno - 1));
    };
    for (uint32_t a = bd.s; a < bd.e; a++) addPass(histAt(a));
    if (bd.head) addPass(B.head);
    if (np >= 2 && have == (uint8_t)((1u << np) - 1)) for (int x = 0; x < w && x < MAX_STITCH; x++) if (comp[x] == COMPO_EMPTY) comp[x] = 0;
    const int mk = w * (h2 ? 2 : 1), sh = mk < shown ? mk : shown;
    const int hh = bh > 9 ? bh - 1 : bh;                     // 太い段は 1 px あけて段を見分けやすく
    c.fillRect(x0, y, sh * px, hh, T5_COL_PATBG);            // 段の地 (黒い糸色の目も見えるように灰色。まだ編んでいない目もこの色)
    for (int j = 0; j < sh;) {
      uint8_t cc = comp[h2 ? (j >> 1) : j];
      int e2 = j + 1;
      while (e2 < sh && comp[h2 ? (e2 >> 1) : e2] == cc) e2++;
      if (cc != COMPO_EMPTY) c.fillRect(x0 + j * px, y, (e2 - j) * px, hh, g_pal565[cc & 7]);
      j = e2;
    }
    if (mk > shown) c.fillRect(x0 + shown * px - 1, y, 1, hh, COL_CLIP);   // 右側を切った段の印
    // 段番号 (今の柄の段だけ)
    if (i % labEvery == 0 && row0 >= 0 && sess == g_eng.armSess && designRows > 0 && i != 0 && i != B.iRep) {
      char b[12]; snprintf(b, sizeof(b), "%d", designRows - row0 / np);
      t5Txt(c, gx - 8 - t5W(c, 1, b, T5_FONT_S), y + (bh - 16) / 2, T5_COL_SUB, 1, b, T5_FONT_S);
    }
    if (B.rep && B.iRep > 0 && i > 0 && i < B.iRep) c.fillRect(gx - 6, y, 4, hh, T5_COL_REW);   // これから編み直す段
  }
  // 次の段 (元の段) の枠: いちばん上 (T5_PAT_NEWEST_TOP = false ならいちばん下)
  {
    const int y = t5BandY(0, bh);
    const bool org = B.hold || B.rep;
    c.drawRect(x0 - 4, y - 3, shown * px + 8, bh + 3, COL_CUR);
    c.drawRect(x0 - 3, y - 2, shown * px + 6, bh + 1, COL_CUR);
    const char* t = org ? TR(T5_REW_ORG) : TR(T5_REW_NEXT);
    t5Txt(c, 2, y + (bh - 16) / 2, COL_CUR, 1, t, T5_FONT_S);
  }
  // 編み直している段の枠 (マゼンタ・太い)
  if (B.rep && B.iRep >= 0) {
    const int y = t5BandY(B.iRep, bh);
    for (int k = 0; k < 3; k++) c.drawRect(x0 - 7 + k, y - 5 + k, shown * px + 14 - 2 * k, bh + 9 - 2 * k, T5_COL_REW);
    char b[12]; snprintf(b, sizeof(b), "-%d", histBandsIn(B.b[B.iRep].s, B.repEnd));
    if (B.iRep != 0) t5Txt(c, 2, y + (bh - 16) / 2, T5_COL_REW, 1, b, T5_FONT_S);
  }
  c.pushSprite(T5_PAT_X, T5_MID_Y);
}

// ---- 段・パス・状態 (上段の右。rev.68b: 中段の右から上段へ移した)
static void t5DrawInfo(const Snap& s) {
  M5Canvas& c = t5Inf;
  const int W = T5_INF_W, H = T5_TOP_H;
  c.fillSprite(COL_BG);
  char b[96], b2[24];
  const bool knitView = !g_carriage || ((s.ph == ce::PH_KNIT || s.rep) && !g_carAsk && !appWaiting());
  if (knitView) {
    // 段とパス (編み直しの間は編み直しているパス、それ以外は次に編む / 編んでいるパス)
    int designNo = g_lastPass > 0 ? g_lastDesignNo : 0, pass = g_lastPass, color = g_lastColor, np = g_passes;
    const int designRows = g_passes > 0 ? g_rows / g_passes : 0;
    if (s.rep && g_eng.histHas(s.repPos)) {
      const ce::RowSlot& h = histAt(s.repPos);
      np = h.np ? h.np : 1; pass = h.pno; color = h.cno;
      designNo = (h.sess == g_eng.armSess && designRows > 0) ? designRows - h.row / np : 0;
    }
    char cur[12], tot[12];
    if (pass > 0 && designNo > 0) snprintf(cur, sizeof(cur), "%d", designNo); else snprintf(cur, sizeof(cur), "-");
    snprintf(tot, sizeof(tot), "/%d", designRows);
    const int SW_X = W - 212;                                // 糸色見本の左端
    t5Txt(c, 2, 30, COL_TXT, 1.5f, TR(T_ROW_BIG));
    int nx = 2 + t5W(c, 1.5f, TR(T_ROW_BIG)) + 6;
    float csz = (nx + t5W(c, 3, cur) + 6 + t5W(c, 1.5f, tot) <= SW_X - 8) ? 3.0f : 2.0f;
    t5Txt(c, nx, csz == 3.0f ? 0 : 20, s.rep ? T5_COL_REW : COL_CUR, csz, cur);
    t5Txt(c, nx + t5W(c, csz, cur) + 6, 30, COL_TXT, 1.5f, tot);
    // パスの糸色
    const bool have = pass > 0;
    const uint16_t bg = have ? g_pal565[color & 7] : T5_COL_PANEL, fg = have ? textOn(color) : COL_TXT;
    c.fillRect(SW_X, 0, W - SW_X, 74, bg);
    c.drawRect(SW_X, 0, W - SW_X, 74, COL_LINE);
    if (!have)           snprintf(b, sizeof(b), "%s", TR(T_PASS));
    else if (color == 0) snprintf(b, sizeof(b), "%s", TR(T_PASS_BG));
    else                 snprintf(b, sizeof(b), TR(T_PASS_COLOR), color);
    t5Txt(c, SW_X + 8, 6, fg, 1, b);
    if (have) snprintf(b, sizeof(b), "%d/%d", pass, np < 1 ? 1 : np); else snprintf(b, sizeof(b), "-/%d", np < 1 ? 1 : np);
    t5Txt(c, W - 10 - t5W(c, 2, b), 26, fg, 2, b);
    int cnt = np < 2 ? 2 : np;                                // パスの順の色チップ
    for (int i = 0; i < cnt; i++) {
      int cno = np < 2 ? (i == 0 ? 1 : 0) : passColorNo(i + 1, np);
      int xa = i * W / cnt, xb = (i + 1) * W / cnt;
      c.fillRect(xa, 80, xb - xa, 20, g_pal565[cno]);
      bool cu = have && (np < 2 ? i == 0 : pass == i + 1);
      c.drawRect(xa, 80, xb - xa, 20, cu ? COL_CUR : COL_LINE);
      if (cu) c.drawRect(xa + 1, 81, xb - xa - 2, 18, COL_CUR);
    }
    // 状態 (1 行。長ければ小さい字)
    const char* l1 = ""; uint16_t c1 = COL_RUN;
    if (!g_carriage) {
      l1 = g_state == S_RUN ? "RUN" : g_state == S_READY ? "READY" : g_state == S_STOPPED ? "STOP" : "WAIT"; c1 = COL_RDY;
    } else if (s.rep) {
      snprintf(b2, sizeof(b2), TR(T5_REW_BACK), histBandsIn(s.repPos, s.repEnd));
      snprintf(b, sizeof(b), "%s  %s  ", TR(T5_ST_REWIND), b2);
      snprintf(b + strlen(b), sizeof(b) - strlen(b), TR(T5_REW_LEFT), (unsigned long)(s.repEnd - s.repPos));
      l1 = b; c1 = T5_COL_REW;
    } else if (s.hold)                { l1 = g_rewDone ? TR(T_K_REWDONE) : TR(T_K_PAUSED); c1 = T5_COL_PAUSE; }
    else if (s.warn & ce::W_SYNC)     { l1 = TR(T_K_SYNC); c1 = COL_CLIP; }
    else if (s.warn & ce::W_NODATA)   { l1 = TR(T_K_NODATA); c1 = COL_CLIP; }
    else if (s.warn & ce::W_PARTIAL)  { l1 = TR(T_K_PARTIAL); c1 = COL_CLIP; }
    else                              { l1 = g_sending ? TR(T_K_KNITTING) : TR(T_K_WAITSEND); c1 = COL_RUN; }
    t5Txt(c, 2, 106, c1, 1, l1, t5W(c, 1, l1) <= W - 4 ? T5_FONT_L : T5_FONT_S);
    int w = g_width * ((g_flags & KF_H2) ? 2 : 1);
    if (g_carriage) snprintf(b, sizeof(b), TR(T_K_INFO), w, s.k, (unsigned)s.trav, (unsigned)s.qn);
    else            snprintf(b, sizeof(b), "%dx%d %dPASS PAL:%s", g_width, g_rows, g_passes, g_hasPal ? "APP" : "DEF");
    t5Txt(c, 2, H - 20, T5_COL_SUB, 1, b, T5_FONT_S);
  } else {
    // 空通しまでの案内 (Core2 の案内と同じ文。見出しと 4 行)
    uint16_t stc; const char* st = t5State(s, stc);
    t5Txt(c, 2, 0, stc, t5Fit(c, st, W - 4, 1.5f), st);
    const char* L[4] = { "", "", "", "" };
    uint16_t C[4] = { COL_TXT, COL_TXT, COL_TXT, COL_LINE };
    const int8_t nx = nextMove(s);
    char x1[96], x2[96], x3[128];
    if (g_carAsk) {
      L[0] = TR(IN_PULL_ENABLE ? T_C_L1 : T_C_L1P); L[1] = TR(T_C_L2);
    } else if (appWaiting()) {
      L[0] = TR(T_W_L1); L[1] = TR(T_W_L2);
      if (s.ok)                      { L[2] = TR(T_W_CALDONE); C[2] = COL_RUN; }
      else if (s.ph == ce::PH_PLACE) { L[2] = TR(T_W_CALCUT); C[2] = COL_STOP; }
      else                           { L[2] = TR(T_W_CALLATER); C[2] = COL_LINE; }
      if (WiFi.status() == WL_CONNECTED) snprintf(x1, sizeof(x1), "ws://%s:%u  %.20s", WiFi.localIP().toString().c_str(), WS_PORT, g_cfg.host);
      else snprintf(x1, sizeof(x1), "WiFi disconnected");
      L[3] = x1;
    } else switch (s.ph) {
      case ce::PH_UNCAL:
        L[0] = TR(T_U_L1); L[1] = TR(T5_U_L2); break;
      case ce::PH_PLACE:                                   // 左右どちらからでも (rev.74)
        L[0] = TR(T_P_L1); L[1] = TR(T_P_L2);
        if (s.err) { snprintf(x3, sizeof(x3), TR(T_P_ERR), calErrText(s.err)); L[2] = x3; C[2] = COL_CLIP; }
        break;
      case ce::PH_OUT: case ce::PH_BACK:
        snprintf(x1, sizeof(x1), s.ph == ce::PH_OUT ? TR(T_O_L1) : TR(T_B_L1),
                 s.ph == ce::PH_OUT ? (nx < 0 ? TR(T_SIDE_L) : TR(T_SIDE_R)) : (nx < 0 ? TR(T_DIR_L) : TR(T_DIR_R)));
        L[0] = x1; snprintf(x2, sizeof(x2), TR(T_O_L2), s.recN, s.recE, s.recC); L[1] = x2; break;
      case ce::PH_READY: {
        L[0] = TR(T_R_L1);
        if (s.nwin > 1) snprintf(x1, sizeof(x1), TR(T_R_ZONE2), s.lo[0], s.hi[0], s.lo[1], s.hi[1]);
        else snprintf(x1, sizeof(x1), TR(T_R_ZONE1), s.lo[0], s.hi[0], s.hi[0] - s.lo[0] + 1, nx < 0 ? TR(T_DIR_L) : TR(T_DIR_R));
        L[1] = x1;
        if (s.hold) { L[2] = g_rewDone ? TR(T_K_REWDONE) : TR(T_K_PAUSED); C[2] = T5_COL_PAUSE; }
        int n = snprintf(x3, sizeof(x3), "CAM");                // ポイントカムと区間ごとの基準目 (1 行にまとめる)
        for (int i = 0; i < s.ncam && n < 60; i++) n += snprintf(x3 + n, sizeof(x3) - n, " %d", s.cam[i]);
        if (s.pc3 && n < 80) n += snprintf(x3 + n, sizeof(x3) - n, " (PC3 ignored)");
        n += snprintf(x3 + n, sizeof(x3) - n, "  ST1");
        for (int i = 0; i < s.nwin && n < 110; i++) n += snprintf(x3 + n, sizeof(x3) - n, " %s%c%d", i ? "/ " : "", s.refMid[i] ? 'm' : 'c', s.ref[i]);
        L[3] = x3;
        break;
      }
      default: L[0] = TR(T_JUDGING); break;
    }
    for (int i = 0; i < 4; i++) if (L[i][0]) t5Txt(c, 2, 44 + i * 28, C[i], 1, L[i], t5W(c, 1, L[i]) <= W - 4 ? T5_FONT_L : T5_FONT_S);
  }
  c.pushSprite(T5_INF_X, T5_TOP_Y);
}

// ---- ボタン
/* B5_REWBACK = 戻す (1 段古い段から編み直す)、B5_REWFWD = 進める (1 段新しい段へ)。番号はシリアルの [T5] btn と同じ (7・8・9)。
   B5_PATCLR = 覚えているパターンと表示の消去 (長押し。rev.70)。番号 10 で、画面では音量−の左 (rev.72。rev.70・71 は音量＋の右)。
   B5_WIFI (5) は rev.72 で、B5_SIDE (2 = 空通し位置) と B5_REWSIDE (11 = 編直し位置) は rev.74 で画面から外した (WiFi 設定は起動時に
   画面を押したまま・シリアルの setup。空通しの開始側と編み直しの端は決めず、キャリッジを動かした向きで決める)。番号はほかのボタンの
   ためにそのまま残し、幅 0 (出さない・押せない) にする */
enum : uint8_t { B5_MAIN, B5_CAL, B5_SIDE, B5_VOLDN, B5_VOLUP, B5_WIFI, B5_BYE, B5_REWBACK, B5_REWFWD, B5_REWCANCEL, B5_PATCLR, B5_REWSIDE, B5_N };
struct T5BtnGeo { int16_t x, y, w, h; uint8_t lp; };       // lp = 長押しで働く
static const int T5_BTN_TOP = T5_BTN_Y + 4, T5_BTN_HH = T5_BTN_H - 10;
static const int T5_REW_BH = (T5_MID_H - 24) / 3;          // 編み直しのボタン 1 つの高さ (= 136)
static const int T5_REW_Y1 = T5_MID_Y, T5_REW_Y2 = T5_MID_Y + T5_REW_BH + 12;   // 編み直しのボタンの上・中の段
/* 編み直しのボタンの矢印はマゼンタの枠が動く向き (rev.69)。最新の段を上にすると (T5_PAT_NEWEST_TOP) 古い段は下にあるので、
   戻す = ▼ (中の段)、進める = ▲ (上の段)。rev.68 の並び (false) は 戻す = ▲ (上)、進める = ▼ (中) */
static const int T5_REWBACK_Y = T5_PAT_NEWEST_TOP ? T5_REW_Y2 : T5_REW_Y1, T5_REWFWD_Y = T5_PAT_NEWEST_TOP ? T5_REW_Y1 : T5_REW_Y2;
static const uint8_t T5_ICON_UP = 3, T5_ICON_DN = 4;
static const uint8_t T5_REWBACK_ICON = T5_PAT_NEWEST_TOP ? T5_ICON_DN : T5_ICON_UP, T5_REWFWD_ICON = T5_PAT_NEWEST_TOP ? T5_ICON_UP : T5_ICON_DN;
/* 下の段 (rev.74): 停止／再開 264 px、ほかは 192 px を 8 px あけて並べる (停止／再開・空通し・消去・音量−・音量＋・切断の 6 個)。
   rev.74 で「空通し位置」と「編直し位置」を外した。rev.72・73 は停止／再開 196 px・ほか 144 px の 8 個 (空通しの右に空通し位置・編直し位置)。
   rev.72 で「編直し位置」を足し、「WiFi 設定」を外し、「消去」を音量−の左へ移した。rev.70・71 は同じ幅で 音量＋ の右に消去、
   その右に WiFi 設定があり、rev.69 までは停止／再開 284 px・ほか 152 px の 7 個 */
static const int T5_BW = 192, T5_MAIN_W = 264;
#define T5_BX(k) ((int16_t)(8 + T5_MAIN_W + 8 + (k) * (T5_BW + 8)))   // 停止／再開の右の k 番めのボタンの左端
static const T5BtnGeo T5_BTNS[B5_N] = {
  {    8, T5_BTN_TOP, T5_MAIN_W, T5_BTN_HH, 0 }, { T5_BX(0), T5_BTN_TOP, T5_BW, T5_BTN_HH, 0 }, { 0, 0, 0, 0, 0 },
  { T5_BX(2), T5_BTN_TOP, T5_BW, T5_BTN_HH, 0 }, { T5_BX(3), T5_BTN_TOP, T5_BW, T5_BTN_HH, 0 }, { 0, 0, 0, 0, 0 },
  { T5_BX(4), T5_BTN_TOP, T5_BW, T5_BTN_HH, 1 },
  { T5_REW_X, T5_REWBACK_Y, T5_REW_W, T5_REW_BH, 0 }, { T5_REW_X, T5_REWFWD_Y, T5_REW_W, T5_REW_BH, 0 },
  { T5_REW_X, T5_MID_Y + 2 * (T5_REW_BH + 12), T5_REW_W, T5_MID_H - 2 * (T5_REW_BH + 12), 0 },
  { T5_BX(1), T5_BTN_TOP, T5_BW, T5_BTN_HH, 1 },
  { 0, 0, 0, 0, 0 },
};
int8_t   g_t5Down = -1;                     // 押しているボタン
uint32_t g_t5DownMs = 0;
bool     g_t5LongFired = false;
int16_t  g_t5DownX = 0, g_t5DownY = 0;

// 編み直しで「戻す」のときの行き先。なければ −1
static int t5RewBackIndex(const T5Bands& B) {
  int i = B.rep ? B.iRep + 1 : ((B.n > 0 && B.b[0].s < B.b[0].e) ? 0 : 1);   // 元の段が途中まで編んだ段なら、まずその先頭
  return (B.rep && B.iRep < 0) || i >= B.n || B.b[i].s >= B.b[i].e ? -1 : i;
}
static void t5BtnView(uint8_t id, const Snap& s, const T5Bands& B, T5BtnView& v) {
  static char volBuf[16];
  v = { "", "", true, COL_RDY, 0 };
  switch (id) {
    case B5_MAIN:
      if (!g_carriage)      { v = { TR(T5_B_PAUSE), "", false, COL_LINE, 1 }; }
      else if (g_carAsk)    { v = { TR(T5_B_IGNORE), "", true, COL_CLIP, 0 }; }
      else if (s.rep)       { v = { TR(T5_B_RESUME), TR(T5_B_RESUME_WAIT), false, COL_RUN, 2 }; }
      else if (s.hold)      { v = { TR(T5_B_RESUME), "", true, COL_RUN, 2 }; }
      else if (g_sending)   { v = { TR(T5_B_PAUSE), "", true, T5_COL_PAUSE, 1 }; }
      else                  { v = { TR(T5_B_PAUSE), TR(T5_B_SENDWAIT), false, COL_LINE, 1 }; }
      break;
    case B5_CAL:
      if (!g_carriage)      v = { TR(T5_B_CLEAR), "", true, COL_RDY, 0 };
      else if (g_carAsk)    v = { TR(T5_B_CANCEL), "", true, COL_RDY, 0 };
      else                  v = { TR(T5_B_CAL), "", !g_sending, COL_RDY, 0 };
      break;
    case B5_VOLDN: case B5_VOLUP:
      snprintf(volBuf, sizeof(volBuf), "%u/%u", g_volLv, VOL_LEVELS);
      v = { TR(id == B5_VOLDN ? T5_B_VOLDN : T5_B_VOLUP), volBuf, true, COL_RDY, 0 };
      break;
    case B5_BYE:  v = { TR(T5_B_BYE), TR(T5_B_HOLD), true, COL_CLIP, 0 }; break;
    case B5_PATCLR:                                        // 覚えているパターンと表示を消す (長押し。rev.70)
      v = { TR(T5_B_PATCLR), TR(T5_B_PATCLR2), !s.bound || s.hold, COL_CLIP, 0 };   // 送信中も押せる (編んだ段だけ消す。rev.72)。一時停止中は区間の中でも (rev.73)
      break;
    case B5_REWBACK: {
      /* 一時停止中は、キャリッジが区間の中で止まっていても (ポイントカムの間でリリースした) 押せる。選針していたパスはやめる (rev.73。
         rev.72 までは区間を抜けるまで押せず、リリースして数えずに外へ出すと押せないままだった) */
      bool en = g_carriage && s.ok && (s.hold || !g_sending) && t5RewBackIndex(B) >= 0;
      v = { TR(T5_B_REWBACK), (g_sending && !s.hold) ? TR(T5_B_REWHINT) : "", en, T5_COL_REW, T5_REWBACK_ICON };   // 送信中は「停止してから」
      break;
    }
    case B5_REWFWD:    v = { TR(T5_B_REWFWD), "", g_carriage && s.rep, T5_COL_REW, T5_REWFWD_ICON }; break;   // 編み直しの間は一時停止中 (rev.73)
    case B5_REWCANCEL: v = { TR(T5_B_REWCANCEL), "", g_carriage && s.rep, T5_COL_REW, 0 }; break;
    default: break;
  }
}
static void t5DrawBtn(M5Canvas& c, int x, int y, int w, int h, const T5BtnView& v, bool down, float prog, bool big) {
  const uint16_t ac = v.en ? v.accent : T5_COL_OFF, tc = v.en ? COL_TXT : T5_COL_OFF;
  c.fillRoundRect(x, y, w, h, 10, down && v.en ? T5_COL_BTNON : T5_COL_BTN);
  c.drawRoundRect(x, y, w, h, 10, ac);
  c.drawRoundRect(x + 1, y + 1, w - 2, h - 2, 9, ac);
  if (prog > 0) c.fillRect(x + 6, y + h - 10, (int)((w - 12) * (prog > 1 ? 1 : prog)), 5, ac);   // 長押しの進み
  const bool two = (v.l2 && v.l2[0]) || v.mk >= 0;
  const float sz = big ? (two ? 1.25f : 1.75f) : 1.0f;      // 停止／再開は大きく (ボタンを低くしたので 1.75 倍)
  int iconW = 0;
  if (v.icon == 1 || v.icon == 2) iconW = big ? 44 : 28;
  if (v.icon == 3 || v.icon == 4) {                        // 編み直しの ▲ ▼ は上に大きく、下に名前 (と説明)
    int cx = x + w / 2, ty = y + 18;
    if (v.icon == 3) c.fillTriangle(cx, ty, cx - 28, ty + 36, cx + 28, ty + 36, ac);
    else             c.fillTriangle(cx - 28, ty, cx + 28, ty, cx, ty + 36, ac);
    t5TxtC(c, cx, ty + 50, tc, 1, v.l1);
    if (two) t5TxtC(c, cx, ty + 80, v.en ? T5_COL_SUB : T5_COL_OFF, 1, v.l2, T5_FONT_S);
    return;
  }
  const float fz = t5Fit(c, v.l1, w - 16 - iconW, sz);
  const int tw = t5W(c, fz, v.l1), th = (int)(24 * fz);
  const int ty = two ? y + (h - th - 20) / 2 : y + (h - th) / 2;
  int tx = x + (w - tw - iconW) / 2 + iconW;
  if (v.icon == 1) {                                       // 停止 (2 本の縦棒)
    int bh = big ? 40 : 24, bx = tx - iconW, by = ty + (th - bh) / 2;
    c.fillRect(bx, by, bh / 3, bh, ac); c.fillRect(bx + bh / 3 + bh / 4, by, bh / 3, bh, ac);
  } else if (v.icon == 2) {                                // 再開 (右向きの三角)
    int bh = big ? 40 : 24, bx = tx - iconW, by = ty + (th - bh) / 2;
    c.fillTriangle(bx, by, bx, by + bh, bx + bh * 3 / 4, by + bh / 2, ac);
  }
  t5Txt(c, tx, ty, tc, fz, v.l1);
  const uint16_t sc = v.en ? T5_COL_SUB : T5_COL_OFF;
  if (v.mk >= 0) {                                         // 「l2 ■ l2b」(■ は押せないときも色のまま。位置が一目で分かるように。rev.72)
    const char* a = v.l2 ? v.l2 : ""; const char* b2 = v.l2b ? v.l2b : "";
    const int sq = 16, gp = 4, wa = a[0] ? t5W(c, 1, a, T5_FONT_S) : 0, wb = b2[0] ? t5W(c, 1, b2, T5_FONT_S) : 0;
    const int tot = wa + (wa ? gp : 0) + sq + (wb ? gp : 0) + wb, sy = ty + th + 2;
    int sx = x + (w - tot) / 2;
    if (wa) { t5Txt(c, sx, sy, sc, 1, a, T5_FONT_S); sx += wa + gp; }
    c.fillRect(sx, sy + 1, sq, sq, (uint16_t)v.mk);
    sx += sq + gp;
    if (wb) t5Txt(c, sx, sy, sc, 1, b2, T5_FONT_S);
  } else if (two) t5TxtC(c, x + w / 2, ty + th + 2, sc, 1, v.l2, T5_FONT_S);
}
static void t5DrawButtons(const Snap& s) {
  static T5Bands B;
  t5BuildBands(B);
  uint32_t now = millis();
  t5Btn.fillSprite(COL_BG);
  t5Rew.fillSprite(COL_BG);
  for (uint8_t i = 0; i < B5_N; i++) {
    T5BtnView v; t5BtnView(i, s, B, v);
    const T5BtnGeo& g = T5_BTNS[i];
    if (g.w <= 0) continue;                                // 外したボタン (WiFi 設定。rev.72)
    bool down = g_t5Down == (int8_t)i;
    float prog = (down && g.lp && !g_t5LongFired) ? (float)(now - g_t5DownMs) / (float)T5_HOLD_MS : 0.0f;
    if (i >= B5_REWBACK && i <= B5_REWCANCEL) t5DrawBtn(t5Rew, g.x - T5_REW_X, g.y - T5_MID_Y, g.w, g.h, v, down, prog, false);
    else               t5DrawBtn(t5Btn, g.x, g.y - T5_BTN_Y, g.w, g.h, v, down, prog, i == B5_MAIN);
  }
  t5Btn.pushSprite(0, T5_BTN_Y);
  t5Rew.pushSprite(T5_REW_X, T5_MID_Y);
  g_t5BtnDirty = false;
}

// Tab5 の画面をすべて描き直す (方向表示とベッドは次のコマで)
static void t5DrawAll() {
  Snap s = snap();
  t5DrawHeader();
  t5DrawInfo(s);
  t5DrawButtons(s);
  g_t5TopDirty = true;
}

void drawStatus() {
  if (g_ui == UI_TAB5) { t5DrawAll(); return; }
  drawHeader();
  drawGuide();
  M5.Display.drawFastHLine(0, PAT_Y - 2, SCR_W, COL_LINE);
  drawButtonBar();
}

// Tab5: 方向表示とベッドのアニメーション・ボタン・パターンを必要なときだけ描く (loop)
static void t5Tick() {
  static uint32_t last = 0;
  static bool glide = false;
  uint32_t now = millis();
  if (g_t5PatDirty) { g_t5PatDirty = false; t5DrawPattern(); g_t5BtnDirty = true; }
  if (g_t5BtnDirty) { Snap s = snap(); t5DrawButtons(s); }
  if (now - last < T5_ANIM_MS) return;
  last = now;
  if (g_t5TopDirty || glide || g_moving) {
    bool force = g_t5TopDirty;
    g_t5TopDirty = false;
    t5DrawTop(now, force, glide);
  }
}

// ---- 空通しと編み込みの制御 -----------------------------------------------------
/* 空通しを始める。開始側は指定しない (rev.74): キャリッジをポイントカムの外に置いて、左右どちらかへ動かした向きが往路。
   案内は音声 35「キャリッジをポイントカムの外に置いて、空通ししてください。」(rev.73 までは開始側を言う 01／02) */
static void startCalibration() {
  g_carAsk = false;                                      // 接続確認の問い合わせは終わり (rev.53)
  g_appLost = false;                                     // 本体のボタンで始めたときはアプリなしで案内する
  portENTER_CRITICAL(&g_mux);
  g_eng.stopKnit();
  g_eng.startCal();
  portEXIT_CRITICAL(&g_mux);
  onsOff();
  g_sending = false;
  g_voice.clear();
  g_voice.say(V_PLACE);
  g_dirty = true;
  sendStatus(true);
  SLOGLN("[CAL] start (from either end)");
}

/* 空通しを始める前にキャリッジの接続を確かめる (rev.53)。確かめられれば (または ignore なら) 始めて true。
   確かめられなければ「接続確認を無視して空通しするか」を LCD とアプリ (STATUS [11] bit2) で尋ねて false。
   尋ねている間にキャリッジを確かめられたら、そのまま空通しを始める (watchCarriage)。 */
static bool requestCalibration(bool ignore) {
  if (!CARRIAGE_CHECK || ignore || g_carOk) {
    if (ignore && !g_carOk) SLOGLN("[CAR] not detected: calibration started anyway (ignored)");
    startCalibration();
    return true;
  }
  bool first = !g_carAsk;
  g_carAsk = true;
  if (first) {
    M5.Speaker.tone(500, 250, 1);
    SLOGF("[CAR] not detected (%s): ask to ignore (A = ignore / B = cancel)\n",   // 判定に合わせる (rev.64)
                  IN_PULL_ENABLE ? "INP/IN1 not H" : "ICD/IPC not L");
  }
  g_dirty = true;
  sendStatus(true);
  return false;
}
static void cancelCarAsk(const char* by) {
  if (!g_carAsk) return;
  g_carAsk = false; g_dirty = true;
  sendStatus(true);
  SLOGF("[CAR] calibration canceled (%s)\n", by);
}

// 空通しで検知したカーソル ("0 +1" のように、最初を 0 とした進行方向の目数) をシリアルへ
static void printCursors(const Snap& s) {
  for (int p = 0; p < 2; p++) {
    SLOGF("%s", p ? " back:" : "[CAL] cursors out:");
    if (!s.curN[p]) SLOGP(" none");
    for (int i = 0; i < s.curN[p]; i++) { if (i) SLOGF(" %+d", s.curRel[p][i - 1]); else SLOGP(" 0"); }
    if (s.curOvf[p]) SLOGP(" ...");
  }
  SLOGLN();
}

static void evaluateCal() {
  portENTER_CRITICAL(&g_mux);
  uint8_t e = g_eng.evaluate();
  portEXIT_CRITICAL(&g_mux);
  Snap s = snap();
  printCursors(s);
  if (g_eng.uCurDiff != 32767) {               // 左へ動いたパスのカーソル (46 目の遅れを引いた値) の照合 (rev.52)
    int ud = g_eng.curDir > 0 ? -1 : 1;
    SLOGF("[CAL] %s cursor check: %+d (lag %d)\n", ud < 0 ? "left" : "right",
                  g_eng.uCurDiff, g_eng.curLag[ud < 0 ? 0 : 1]);
  }
  if (e == 0) {
    SLOGF("[CAL] OK off=%d cams=%u win=%u pc3=%u st1=%c%d", s.off, s.ncam, s.nwin, s.pc3,
                  s.refMid[0] ? 'm' : 'c', s.ref[0]);      // 区間ごとの基準目 (rev.64)
    if (s.nwin > 1) SLOGF("/%c%d", s.refMid[1] ? 'm' : 'c', s.ref[1]);
    SLOGLN();
    g_voice.say(V_CAL_OK);
    if (s.pc3) g_voice.say(V_PC3);
  } else {
    SLOGF("[CAL] NG err=0x%02X\n", e);
    if (e & ce::E_NO_CURSOR)    g_voice.say(V_NO_CURSOR);
    if (e & ce::E_MULTI_CURSOR) g_voice.say(V_MULTI_CURSOR);
    if (e & ce::E_NO_CAM)       g_voice.say(V_NO_CAM);
    g_voice.say(V_CAL_NG);                     // 06「…もう一度、空通ししてください。」(rev.74 から置き場所の案内は続けない)
  }
  g_dirty = true;
  sendStatus(true);
}

static void stopKnitting(bool say) {
  portENTER_CRITICAL(&g_mux);
  g_eng.stopKnit();
  portEXIT_CRITICAL(&g_mux);
  onsOff();
  if (g_sending && say) g_voice.say(V_STOPPED);
  g_sending = false;
  g_dirty = true;
}

/* SRパタコンとの接続を解除した (BYE のあとの切断・本体の A+C／Tab5 の「切断」) ときに、空通しの結果 (ポイントカム・カーソルの
   位置) を消す (rev.69)。覚えているパターンと表示も消す (rev.70。clearPatternMem)。次につないだら空通しからやり直す。つないでいる間は覚えておき、ストップしても消さない (空通しを押すと
   やり直す)。BYE なしの切断 (ネットワーク・応答が 10 分途絶えた) は解除ではないので消さない。空通しの途中なら、まだ鳴らして
   いない案内を捨てる。キャリッジ未確認の問い合わせもやめる */
/* M5キャリコンが覚えているパターン (編み直しの履歴・先読みのキュー・LCD の合成図に使うパス) を消し、表示しているパターンも
   消す (rev.70)。SRパタコンとの接続を解除したとき (releaseCal) と、本体の「消去」(Tab5 の長押しのボタン・シリアルの patclear。
   表示専用の機種は Tab5 の「表示クリア」・Core2 の A も)。キャリッジが区間で選針している間は消さない。送信中は編んだ段だけ消す (rev.72) */
static bool clearPatternMem(const char* by) {
  if (g_sending) {
    /* 送信中 (一時停止中を含む。rev.72): 編んだ段 (履歴) だけを消す。先読みのキューは SRパタコンが ACK を待っているので残し、
       次に編む段は表示に残る。rev.70・71 は送信中は消さなかった (ボタンが灰色で、押しても画面のパターンが残った) */
    portENTER_CRITICAL(&g_mux);
    bool ok = g_eng.clearHist();
    portEXIT_CRITICAL(&g_mux);
    if (!ok) { SLOGF("[PAT] clear refused (%s): carriage in the window\n", by); M5.Speaker.tone(500, 120, 1); return false; }
    g_rewDone = false;
    g_voice.drop(V_REW_PLACE);
    resetPattern();
    g_dirty = true; g_t5PatDirty = true; g_t5BtnDirty = true;
    SLOGF("[PAT] cleared knitted rows (%s): sending, queue kept\n", by);
    sendStatus(true);
    return true;
  }
  portENTER_CRITICAL(&g_mux);
  bool ok = g_eng.clearPatterns();
  portEXIT_CRITICAL(&g_mux);
  if (!ok) { SLOGF("[PAT] clear refused (%s): carriage in the window\n", by); M5.Speaker.tone(500, 120, 1); return false; }
  clearPassBuf();
  g_lastRow = -1; g_lastPass = 0; g_lastColor = 0; g_lastDesignNo = 0; g_rewDone = false;
  g_voice.drop(V_REW_PLACE);
  resetPattern();
  g_dirty = true; g_t5PatDirty = true; g_t5BtnDirty = true;
  SLOGF("[PAT] cleared (%s)\n", by);
  sendStatus(true);
  return true;
}

static void releaseCal(const char* by) {
  if (!g_carriage) { clearPatternMem(by); return; }       // 表示専用: 覚えているパターンだけ消す (rev.70)
  uint8_t ph = g_eng.phase;
  bool had = g_eng.cal.ok || ph != ce::PH_UNCAL;
  if (ph == ce::PH_PLACE || ph == ce::PH_OUT || ph == ce::PH_BACK || ph == ce::PH_EVAL) g_voice.clear();
  portENTER_CRITICAL(&g_mux);
  g_eng.uncal();
  portEXIT_CRITICAL(&g_mux);
  onsOff();
  g_sending = false; g_carAsk = false; g_rewDone = false;
  g_dirty = true; g_t5PatDirty = true; g_t5BtnDirty = true; g_t5TopDirty = true;
  SLOGF("[CAL] cleared: link released (%s)%s\n", by, had ? "" : " (was not calibrated)");
  clearPatternMem(by);                                     // 覚えているパターンも消す (rev.70)
}

static void sendAck(int row) {
  if (g_mainClient < 0) return;
  uint8_t ack[3] = { S2C_ACK, (uint8_t)(row & 0xff), (uint8_t)((row >> 8) & 0xff) };
  webSocket.sendBIN((uint8_t)g_mainClient, ack, sizeof(ack));
}

/* LCD に出すパスを切り替える (表示段・パス・糸色・合成図)。表示専用は受け取ったとき、キャリッジ制御は
   先読みキューの先頭 (次に編む / 編んでいるパス) が変わったときに呼ぶ (rev.65。rev.64 までは受け取ったときに描いていた)。 */
static void showRow(int row, uint8_t kf, uint8_t ctrl, uint8_t dir, int width, const uint8_t* bits, int pno, int cno) {
  int n          = g_passes;
  int design     = row / n;                                  // デザイン段の内部添字 (上端 = 0)
  int designRows = g_rows > 0 ? g_rows / n : 0;
  bool colorChanged = (g_lastPass > 0 && cno != g_lastColor);
  g_lastRow = row; g_lastCtrl = ctrl; g_lastDir = dir; g_flags = kf; g_width = width;
  g_lastPass = pno; g_lastColor = cno;
  g_lastDesignNo = designRows > 0 ? designRows - design : 0; // 表示段 = R − i (段1 = 最下段)
  // パスバッファ (合成図用)。パス1 か別のデザイン段が来たら貯め直す。
  if (pno == 1 || design != g_bufDesign || width != g_bufWidth) {
    clearPassBuf(); g_bufDesign = design; g_bufWidth = width;
  }
  memcpy(g_passBits[pno - 1], bits, (width + 7) >> 3);
  g_passHave[pno - 1] = true;
  if (g_ui == UI_TAB5) g_t5PatDirty = true;                 // Tab5 は履歴と先読みの先頭から描く (rev.68)
  else drawDesignBand(design, width, pno, kf);
  if (BEEP_ON_COLOR_CHANGE && n >= 2 && colorChanged) M5.Speaker.tone(2000, 60, 1);
  g_dirty = true;
}
// 先読みキューの先頭を LCD に出す (編み終えて、次に先読みしてあったパスが先頭になったとき)
static void showHead() {
  ce::RowSlot h;
  portENTER_CRITICAL(&g_mux);
  bool have = g_eng.head(h);
  portEXIT_CRITICAL(&g_mux);
  if (have) showRow(h.row, h.kf, h.ctrl, h.sdir, h.width, h.bits, h.pno, h.cno);
}

// 割り込みからのイベントを処理する (loop)
static void processEvents() {
  ce::Ev e;
  for (;;) {
    portENTER_CRITICAL(&g_mux);
    bool got = g_eng.pop(e);
    uint8_t ctrl = (got && (e.type == ce::EV_BIND || e.type == ce::EV_BIND_REP) && g_eng.bs) ? g_eng.bs->ctrl : 0;
    uint32_t rp = g_eng.repPos, re = g_eng.repEnd;
    portEXIT_CRITICAL(&g_mux);
    if (!got) break;
    switch (e.type) {
      case ce::EV_OUT_START:                                  // 往路を動かし始めた (向きが変わってやり直したときも。rev.74)
        SLOGF("[CAL] out: from the %s end\n", e.arg < 0 ? "right" : "left"); break;
      case ce::EV_BACK_START: g_voice.say(e.arg < 0 ? V_BACK_L : V_BACK_R); break;
      case ce::EV_CAL_END:    evaluateCal(); break;
      case ce::EV_TRAV:       if (VOICE_EACH_PASS && g_sending) g_voice.say(e.arg < 0 ? V_LEFT : V_RIGHT); break;
      case ce::EV_BIND:                                       // 選針区間に入った: 先頭のパスで選針を始める
        if (ctrl & 8) M5.Speaker.tone(2000, 150, 1);          // ブザー (制御 bit3)
        SLOGF("[KNIT] bind row %d\n", e.arg);
        break;
      case ce::EV_NODATA:     g_voice.say(V_NODATA); SLOGLN("[KNIT] no data (entered the window before ROW_DATA)"); break;
      case ce::EV_DONE:                                       // 編み終えた: ACK を返し、先読みしてあった次のパスを LCD へ (rev.65)
        sendAck(e.arg); SLOGF("[KNIT] done row %d -> ACK\n", e.arg);
        showHead();
        break;
      case ce::EV_DONE_HALF:  SLOGF("[KNIT] row %d (V2 1st)\n", e.arg); break;
      case ce::EV_PARTIAL:    g_voice.say(V_PARTIAL); break;
      case ce::EV_SYNC:       g_voice.say(V_SYNC); SLOGF("[KNIT] position off (j=%d) -> voice 15\n", e.arg); break;   // 送信中だけ (rev.69)
      case ce::EV_BIND_REP:                                   // 編み直し: 履歴のパスで選針を始めた (rev.68)
        if (ctrl & 8) M5.Speaker.tone(2000, 150, 1);
        {                                                     // 進む向きと、前に編んだ向き (違ってもそのまま編む。rev.72)
          int8_t was = g_eng.histHas(rp) ? histAt(rp).tdir : 0, now = g_eng.dir;
          SLOGF("[REW] bind hist %lu row %d %s%s\n", (unsigned long)rp, e.arg, now < 0 ? "LEFT" : "RIGHT",
                was && was != now ? " (was knit the other way)" : "");
        }
        break;
      case ce::EV_REP_DONE:   SLOGF("[REW] done row %d -> next hist %lu (end %lu)\n", e.arg, (unsigned long)rp, (unsigned long)re); break;
      case ce::EV_RETRAV:                                     // 区間の外で止まってから同じ向き (rev.73)
        SLOGF("[KNIT] new pass in the same direction (%s): position set again at the point cam\n", e.arg < 0 ? "LEFT" : "RIGHT");
        break;
      case ce::EV_REP_END:                                    // 元の段まで編み直した
        SLOGF("[REW] caught up at hist %lu: back at the row\n", (unsigned long)re);
        /* REWIND_AUTO_RESUME (rev.71 から既定): 送信中ならそのまま再開する (音声 26「パターン送信を再開します」だけ。27 の
           「再開できます」は言わない)。送信していないとき (SRパタコンでストップしてから編み直した) は、一時停止を解いて音声 27 */
        if (REWIND_AUTO_RESUME && g_sending) devResume("auto");
        else {
          g_rewDone = true;
          g_voice.say(V_REW_DONE);
          if (REWIND_AUTO_RESUME) devResume("auto");
        }
        sendStatus(true);
        break;
      default: break;
    }
    g_dirty = true; g_t5PatDirty = true; g_t5BtnDirty = true;
  }
}

/* キャリッジの接続を見る (loop。rev.53・58)。動いて INP が来たときは、どちらの基板でも確かめたとする。
   ・IN_PULL_ENABLE = false (AE-LCNV4-MOSFET の基板。入力 4 本とも 10 kΩ でプルアップ。rev.58): ICD (キャリッジ方向) と
     IPC (ポイントカム) がともに L なら確かめたとする。入力 4 本とも H (キャリッジがないときのプルアップのまま) が
     CAR_LOST_MS 続いたら (INP も来ない) 外れたとする。一度確かめたら、それ以外のレベルの間は確かめたままにする
     (左へ動いて止まると ICD は H、ポイントカムの間で止まると IPC は H になるため)。
   ・IN_PULL_ENABLE = true (INP・IN1 はプルダウン。rev.53): 電源が入ったキャリッジは INP と IN1 を H にするので、2 本とも H なら
     確かめたとする。IN1 が CAR_LOST_MS の間 L のまま (INP も来ない) なら外れたとする。
   問い合わせ中に確かめられたら、そのまま空通しを始める。 */
static void watchCarriage() {
  if (!g_carriage) return;
  static uint32_t lastMs = 0, goneSince = 0, lastTot = 0;
  static bool first = true;
  uint32_t now = millis();
  if (!first && now - lastMs < 20) return;
  lastMs = now;
  uint32_t tot = g_eng.inpTotal;
  bool moved = !first && tot != lastTot;
  lastTot = tot;
  bool inpH = pinLevel(g_io.inp), in1H = pinLevel(g_io.in1);
  bool icdH = pinLevel(g_io.icd), ipcH = pinLevel(g_io.ipc);
  bool present, gone;
  if (IN_PULL_ENABLE) { present = inpH && in1H;  gone = !in1H; }                      // rev.53
  else                { present = !icdH && !ipcH; gone = icdH && ipcH && inpH && in1H; } // rev.58
  bool ok = g_carOk;
  if (present || moved) { ok = true; goneSince = 0; }
  else if (gone) { if (!goneSince) goneSince = now | 1; else if (now - goneSince >= CAR_LOST_MS) ok = false; }
  else goneSince = 0;
  if (ok != g_carOk || first) {
    g_carOk = ok;
    SLOGF("[CAR] %s (INP=%d IN1=%d ICD=%d IPC=%d)\n", ok ? "detected" : "not detected", inpH, in1H, icdH, ipcH);
    g_dirty = true;
  }
  first = false;
  if (g_carOk && g_carAsk) {                          // 問い合わせ中につながった: そのまま空通しを始める
    SLOGLN("[CAR] detected while asking: start calibration");
    startCalibration();
  }
}

// キャリッジの動き (止まった / 空通しの復路の終わり) を見る (loop)
static void watchMotion() {
  if (!g_carriage) return;
  uint32_t now = millis(), tot = g_eng.inpTotal;
  if (tot != g_lastTot) {
    g_lastTot = tot; g_lastMoveMs = now;
    if (!g_moving) { g_moving = true; g_dirty = true; }
  } else if (g_moving && now - g_lastMoveMs > MOVE_IDLE_MS) {
    g_moving = false; g_dirty = true;
    portENTER_CRITICAL(&g_mux); g_eng.idle(); portEXIT_CRITICAL(&g_mux);
  }
  if (!g_moving && g_eng.phase == ce::PH_BACK && now - g_lastMoveMs > CAL_END_IDLE_MS) {
    portENTER_CRITICAL(&g_mux);
    bool ev = g_eng.endBackByIdle();
    portEXIT_CRITICAL(&g_mux);
    if (ev) evaluateCal();
  }
}

// ---- フレーム処理 -----------------------------------------------------------
static void sendNak(uint8_t num, int row, uint8_t code) {
  uint8_t nak[4] = { S2C_NAK, (uint8_t)(row & 0xff), (uint8_t)((row >> 8) & 0xff), code };
  webSocket.sendBIN(num, nak, sizeof(nak));
}

static void setMainClient(uint8_t num) {
  if (g_mainClient != (int)num) {
    bool lost = g_appLost;
    g_mainClient = num;
    g_appLost = false; g_linkDrop = false; g_byeClient = -1; g_lostWait = false;
    memset(g_lastStatus, 0xFF, sizeof(g_lastStatus));      // 新しい相手には必ず STATUS を送る
    if (g_carriage) {
      g_voice.say(V_CONNECT);                              // rev.72・73 はこのあとに空通し位置・編直し位置 (音声 30〜34) を続けた (rev.74 でやめた)
      if (lost && g_eng.phase == ce::PH_PLACE) g_voice.say(V_PLACE);   // 空通し待ちの続き
    }
    g_dirty = true;
  }
}

static void onModeEnter(uint8_t num, const uint8_t* p, size_t len) {
  if (len < MODE_ENTER_V1_LEN) { sendNak(num, NAK_NO_ROW, NAK_MODE_BAD); return; }
  int     w  = p[1] | (p[2] << 8);
  int     r  = p[3] | (p[4] << 8);
  uint8_t kf = p[5];
  int     n  = (len >= 7) ? p[6] : 1;                        // v1 は 1パス
  if (!validPassCount(n) || r < n || r % n != 0 || r > MAX_ROW * n) {
    sendNak(num, NAK_NO_ROW, NAK_MODE_BAD);
    SLOGF("[MODE_ENTER] NAK rows=%d passes=%d\n", r, n);
    return;
  }
  if (w > MAX_STITCH) w = MAX_STITCH;
  setMainClient(num);
  /* 送信中に MODE_ENTER が来た = アプリがスタートし直した。編み込みはいったん止め、
     次の ROW_DATA で改めて始める (送信開始の案内もそこで出す) */
  if (g_carriage && g_sending) stopKnitting(false);

  // 寸法・パス数・変換が変わったら、パスバッファは使えない。編み直しの履歴は別の柄として段を分ける (rev.68)
  bool changed = (w != g_width || r != g_rows || n != g_passes || kf != g_flags);
  if (changed) clearPassBuf();
  portENTER_CRITICAL(&g_mux);
  g_eng.armNp = (uint8_t)n;
  if (changed) g_eng.armSess++;
  portEXIT_CRITICAL(&g_mux);

  g_width = w; g_rows = r; g_flags = kf; g_passes = n;
  setPalette(len >= MODE_ENTER_V2_LEN ? p + 7 : nullptr);
  g_state = S_READY; g_lastRow = -1; g_lastPass = 0;
  resetPattern(); g_dirty = true;
  /* READY の版: キャリッジ制御 (CALIB / STATUS) があるときだけ 3。アプリは 3 以上なら空通しを求める */
  /* [2] 先読みの段数 (rev.65): SRパタコンは ACK を待たずにこの数のパスまで先へ送ってよい。表示専用は即 ACK なので 1 */
  uint8_t out[3] = { S2C_READY, g_carriage ? PROTO_VER : PROTO_VER_DISPLAY, g_carriage ? PREFETCH_DEPTH : (uint8_t)1 };
  webSocket.sendBIN(num, out, sizeof(out));
  sendStatus(true);
  SLOGF("[MODE_ENTER] %dx%d passes=%d pal=%s flags=0x%02X -> READY v%u prefetch %u\n",
                g_width, g_rows, g_passes, g_hasPal ? "yes" : "no", g_flags, out[1], out[2]);
}

static void onRowData(uint8_t num, const uint8_t* p, size_t len) {
  if (len < 8) return;
  int     row   = p[1] | (p[2] << 8);
  uint8_t kf    = p[3];
  uint8_t ctrl  = p[4] & 0x0f;
  uint8_t dir   = p[5];
  int     width = p[6] | (p[7] << 8);
  const uint8_t* bits = p + 8;
  int need = (width + 7) >> 3;
  int n    = g_passes;

  if (width < 1 || width > MAX_STITCH || row < 0 || row >= MAX_ROW * n ||
      (g_rows > 0 && row >= g_rows) || (int)len < 8 + need) {  // 破損 / 範囲外 → NAK
    sendNak(num, row, NAK_ROW_BAD);
    SLOGF("[ROW_DATA] NAK row=%d width=%d len=%u\n", row, width, (unsigned)len);
    return;
  }

  // パス番号・色番号: 段位置から求め、v2 の追記があれば照合する
  int pno = passOfIdx(row, n, dir), cno = passColorNo(pno, n);
  if ((int)len >= 8 + need + 2) {
    int rp = p[8 + need], rc = p[9 + need];
    if (rp != pno || rc != cno) {
      sendNak(num, row, NAK_PASS_BAD);
      SLOGF("[ROW_DATA] NAK row=%d pass=%d/%d color=%d (expected pass=%d color=%d)\n",
                    row, rp, n, rc, pno, cno);
      return;
    }
  }

  /* キャリッジ制御: 空通しが済んでいなければ編めない (NAK 4)。アプリは空通しが済むまでスタートさせない */
  if (g_carriage) {
    setMainClient(num);
    uint8_t ph = g_eng.phase;
    if (!g_eng.cal.ok || (ph != ce::PH_READY && ph != ce::PH_KNIT)) {
      sendNak(num, row, NAK_UNCAL);
      if (millis() - g_needCalSaidMs > 5000) { g_needCalSaidMs = millis(); g_voice.say(V_NEED_CAL); }
      SLOGF("[ROW_DATA] NAK row=%d (not calibrated)\n", row);
      return;
    }
  }

  g_state = S_RUN;

  if (g_carriage) {
    /* 先読みキューの末尾へ積む (rev.65)。ACK は編み終えたとき (processEvents の EV_DONE)。
       縦2倍は同じパスで 2 回編んでから ACK (多色も パス1×2 → パス2×2 … → パスN×2)。
       SRパタコンは READY [2] の段数 (PREFETCH_DEPTH) まで ACK を待たずに先へ送ってくる。
       LCD は届いたパスではなく先頭 (次に編む / 編んでいるパス) を出すので、先頭になったときに描く。 */
    bool first = !g_sending;
    portENTER_CRITICAL(&g_mux);
    if (first) g_eng.startKnit();
    bool wasEmpty = g_eng.qCnt == 0;
    bool ok = g_eng.qCnt < PREFETCH_DEPTH &&
              g_eng.arm(bits, width, (kf & KF_H2) ? 1 : 0, (kf & KF_V2) ? 2 : 1, (uint16_t)row, ctrl, (uint8_t)pno, (uint8_t)cno, kf, dir);
    uint8_t qn = g_eng.qCnt;
    portEXIT_CRITICAL(&g_mux);
    if (!ok) {                                               // 先読みの段数を超えた (アプリの不具合)
      sendNak(num, row, NAK_QUEUE_FULL);
      SLOGF("[ROW_DATA] NAK row=%d (queue full %u/%u)\n", row, (unsigned)qn, (unsigned)PREFETCH_DEPTH);
      return;
    }
    SLOGF("[KNIT] queue row %d (%u/%u)\n", row, (unsigned)qn, (unsigned)PREFETCH_DEPTH);
    if (wasEmpty) showRow(row, kf, ctrl, dir, width, bits, pno, cno);   // 届いたパスがそのまま次に編むパス
    if (first) {                                             // 送信開始 → 編み込みの開始を案内
      g_sending = true;
      Snap s = snap();
      g_voice.say(nextMove(s) < 0 ? V_START_L : V_START_R);
      SLOGF("[KNIT] start (row %d)\n", row);
    }
    g_dirty = true;
    sendStatus(true);
    return;
  }

  {                                                          // 表示専用も履歴に入れる (Tab5 のパターン表示。rev.68)
    ce::RowSlot h;
    memset(&h, 0, sizeof(h));
    memcpy(h.bits, bits, need < ROW_BYTES ? need : ROW_BYTES);
    h.width = (int16_t)width; h.h2 = (kf & KF_H2) ? 1 : 0; h.row = (uint16_t)row; h.ctrl = ctrl;
    h.pno = (uint8_t)pno; h.cno = (uint8_t)cno; h.kf = kf; h.sdir = dir; h.np = (uint8_t)n; h.sess = g_eng.armSess;
    portENTER_CRITICAL(&g_mux);
    g_eng.histAdd(h, 1);
    if (kf & KF_V2) g_eng.histAdd(h, 2);
    portEXIT_CRITICAL(&g_mux);
  }
  showRow(row, kf, ctrl, dir, width, bits, pno, cno);       // ← 受信データを LCD へ
  knitPass(bits, width, ctrl, pno, cno, kf, false);
  if (kf & KF_V2)                                            // 縦2倍: 同じパスをもう一度編んでから ACK
    knitPass(bits, width, ctrl, pno, cno, kf, true);         //   (多色も パス1×2 → パス2×2 … → パスN×2)

  // 表示専用は即 ACK。段番号は受信値をそのまま返す。
  uint8_t ack[3] = { S2C_ACK, (uint8_t)(row & 0xff), (uint8_t)(row >> 8) };
  webSocket.sendBIN(num, ack, sizeof(ack));
}

static void onStop(uint8_t num) {
  g_state = S_STOPPED; g_dirty = true;
  if (g_carriage) { setMainClient(num); stopKnitting(true); }
  uint8_t out[1] = { S2C_STOPPED };
  webSocket.sendBIN(num, out, sizeof(out));
  sendStatus(true);
  SLOGLN("[STOP] -> STOPPED");
}

// CALIB [04][開始側][フラグ]: 空通しを始める (proto v3)。開始側のバイトは rev.74 から読まない (古いアプリとの互換のため残す。
// キャリッジを動かした向きで決まり、STATUS [5] で返す)
static void onCalib(uint8_t num, const uint8_t* p, size_t len) {
  if (!g_carriage) return;                                   // 表示専用 (v2) では使わない
  setMainClient(num);
  uint8_t flags = len >= 3 ? p[2] : 0;                      // rev.53: bit0 = 接続確認を無視 / bit1 = 問い合わせをやめる
  if (flags & CALIB_CANCEL_CAR) { cancelCarAsk("app"); return; }
  if (!requestCalibration((flags & CALIB_IGNORE_CAR) != 0)) sendNak(num, NAK_NO_ROW, NAK_NO_CAR);
}

static void onHello(uint8_t num) {
  IPAddress ip = webSocket.remoteIP(num);   // 接続元 = ブラウザの LAN IP
  uint8_t buf[5 + 40]; int n = 0;
  buf[n++] = S2C_INFO;
  buf[n++] = ip[0]; buf[n++] = ip[1]; buf[n++] = ip[2]; buf[n++] = ip[3];
  for (const char* h = g_cfg.host; *h && n < (int)sizeof(buf); ++h) buf[n++] = (uint8_t)*h;
  webSocket.sendBIN(num, buf, n);
  SLOGF("[HELLO] -> INFO client=%s host=%s\n", ip.toString().c_str(), g_cfg.host);
}

/* 生存確認 (rev.42。仕様書 7.4)。WS_PING_INTERVAL_MS ごとに全クライアントへ ping を送り、
   最後に応答 (pong・フレーム) があった時刻から、送信相手は LINK_TIMEOUT_MS (10 分)、それ以外は
   PROBE_TIMEOUT_MS で切る。切ると WStype_DISCONNECTED が来て、BYE なしの切断として扱う
   (送信中なら編み込みを止める。警告の音声 24)。ブラウザは ping に自動で pong を返すので、
   タブを裏にしていても応答する。タブレットがスリープすると応答がなくなる。 */
bool     g_wsOn[WS_SLOTS];             // つながっている
bool     g_wsKill[WS_SLOTS];           // 応答がなくてこちらから切った (続く切断の通知で使う)
uint32_t g_wsSeen[WS_SLOTS];           // 最後に応答があった時刻
static void wsSeen(uint8_t num) { if (num < WS_SLOTS) g_wsSeen[num] = millis(); }
static void wsHeartbeat() {
  static uint32_t lastPing = 0;
  uint32_t now = millis();
  /* BYE なしで切れたまま (タブレットのブラウザが接続を閉じた等) LINK_TIMEOUT_MS たったら警告する */
  if (g_lostWait && now - g_lostMs >= LINK_TIMEOUT_MS) {
    g_lostWait = false;
    if (g_carriage && g_mainClient < 0) { g_voice.say(V_LINK_LOST); SLOGLN("[WS] SR-PataCon not back -> warn (voice 24)"); }
  }
  for (uint8_t i = 0; i < WS_SLOTS; i++) {
    if (!g_wsOn[i]) continue;
    bool isMain = ((int)i == g_mainClient);
    if (now - g_wsSeen[i] > (isMain ? LINK_TIMEOUT_MS : PROBE_TIMEOUT_MS)) {
      SLOGF("[WS] #%u no response for %lus -> disconnect%s\n", i, (unsigned long)((now - g_wsSeen[i]) / 1000),
                    isMain ? " (SR-PataCon)" : "");
      g_wsOn[i] = false;                           // 切断の通知が来なくても二度は切らない
      g_wsKill[i] = true;
      webSocket.disconnect(i);
    }
  }
  if (now - lastPing < WS_PING_INTERVAL_MS) return;
  lastPing = now;
  for (uint8_t i = 0; i < WS_SLOTS; i++) if (g_wsOn[i]) webSocket.sendPing(i);
}

// BYE [05]: SRパタコンの「切断」・閉じる。続く切断は意図したもの (「SRパタコン接続待ち」にする)
static void onBye(uint8_t num) {
  if ((int)num == g_mainClient) g_byeClient = num;
  SLOGF("[BYE] #%u\n", num);
}

void webSocketEvent(uint8_t num, WStype_t type, uint8_t* payload, size_t length) {
  switch (type) {
    case WStype_CONNECTED:
      g_clients++; g_dirty = true;
      if (num < WS_SLOTS) { g_wsOn[num] = true; g_wsKill[num] = false; wsSeen(num); }
      if (!g_sending) g_state = S_WAIT;
      SLOGF("[WS] connected #%u (clients=%d)\n", num, g_clients);
      break;
    case WStype_DISCONNECTED: {
      if (g_clients > 0) g_clients--;
      bool timedOut = num < WS_SLOTS && g_wsKill[num];
      if (num < WS_SLOTS) { g_wsOn[num] = false; g_wsKill[num] = false; }
      /* 送信相手が切れたら編み込みを止める (古いデータで選針し続けないため)。
         ・BYE のあとの切断 (SRパタコンの「切断」・閉じる): 空通し待ち・空通し完了などの待機中は
           「SRパタコン接続待ち」の画面にする (rev.35)。空通し待ちなら、まだ鳴らしていない置き場所の案内を
           捨てる (つなぎ直したらもう一度案内する)。接続待ちになったら音声 23 で知らせる (rev.42)。
         ・BYE なしの切断 (ネットワーク等): 画面は変えず、再接続を促す表示も出さない (rev.37)。
           応答が LINK_TIMEOUT_MS (10 分) 途絶えてこちらから切ったときは音声 24 で警告する。
           相手が閉じたとき (タブレットのブラウザが閉じた等) は、そこから 10 分つなぎ直さなければ警告する (rev.42) */
      if ((int)num == g_mainClient) {
        bool bye = (g_byeClient == (int)num);
        g_mainClient = -1; g_byeClient = -1; g_lostWait = false;
        if (g_carriage && !bye && timedOut) g_voice.say(V_LINK_LOST);
        if (g_carriage && g_sending) stopKnitting(true);
        if (bye) {
          g_appLost = true; g_linkDrop = false;
          releaseCal("BYE");                                 // 接続の解除: 空通しの結果を消す (rev.69)
          if (appWaiting()) g_voice.say(V_WAIT_APP);
        } else {
          g_linkDrop = true;
          if (!timedOut) { g_lostWait = true; g_lostMs = millis(); }
        }
        SLOGF("[WS] app %s (phase %u)\n", bye ? "closed (BYE) -> waiting for SR-PataCon"
                      : timedOut ? "timed out (no BYE) -> keep screen, warn" : "link dropped (no BYE) -> keep screen",
                      (unsigned)g_eng.phase);
      }
      if (g_clients == 0) g_state = S_WAIT;
      g_dirty = true;
      SLOGF("[WS] disconnected #%u (clients=%d)\n", num, g_clients);
      break;
    }
    case WStype_PING:
    case WStype_PONG:
    case WStype_TEXT:
      wsSeen(num);
      break;
    case WStype_BIN:
      wsSeen(num);
      if (length < 1) break;
      switch (payload[0]) {
        case C2S_MODE_ENTER: onModeEnter(num, payload, length); break;
        case C2S_ROW_DATA:   onRowData(num, payload, length);   break;
        case C2S_STOP:       onStop(num);                        break;
        case C2S_CALIB:      onCalib(num, payload, length);      break;
        case C2S_HELLO:      onHello(num);                       break;
        case C2S_BYE:        onBye(num);                         break;
        default: break;
      }
      break;
    default: break;
  }
}

// ---- WiFi 設定ポータル --------------------------------------------------------
// 本体を AP にして設定ページを出す。保存またはタイムアウトで再起動するので戻らない。
static String htmlEsc(const String& in) {
  String o; o.reserve(in.length() + 8);
  for (size_t i = 0; i < in.length(); i++) {
    char c = in[i];
    if      (c == '&')  o += "&amp;";
    else if (c == '<')  o += "&lt;";
    else if (c == '>')  o += "&gt;";
    else if (c == '"')  o += "&quot;";
    else if (c == '\'') o += "&#39;";
    else                o += c;
  }
  return o;
}

static bool validHost(const char* h) {
  size_t n = strlen(h);
  if (n < 1 || n > 32 || h[0] == '-' || h[n - 1] == '-') return false;
  for (size_t i = 0; i < n; i++) {
    char c = h[i];
    if (!((c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || c == '-')) return false;
  }
  return true;
}

static String g_netOptions;                         // 検索した SSID の <option> 群
static String g_scanSsids[PORTAL_MAX_NETS];         // 一覧に出した SSID (入力した SSID の照合用。rev.75)
static int    g_nScan = 0;

static void scanNetworks() {
  // AP を保ったままでも検索できるが、接続中の端末が一瞬切れることがある
  int n = WiFi.scanNetworks();
  String opts; int shown = 0;
  g_nScan = 0;
  for (int i = 0; i < n && shown < PORTAL_MAX_NETS; i++) {
    String ssid = WiFi.SSID(i);
    if (!ssid.length()) continue;                   // ステルス
    bool dup = false;                               // 同名 (メッシュ等) は最初の 1 件 = 最強のみ
    for (int j = 0; j < i; j++) if (WiFi.SSID(j) == ssid && WiFi.RSSI(j) >= WiFi.RSSI(i)) { dup = true; break; }
    if (dup) continue;
    String e = htmlEsc(ssid);
    opts += "<option value=\"" + e + "\">" + e + " (" + String(WiFi.RSSI(i)) + "dBm" +
            (WiFi.encryptionType(i) == WIFI_AUTH_OPEN ? ", open" : "") + ")</option>";
    g_scanSsids[g_nScan++] = ssid;
    shown++;
  }
  WiFi.scanDelete();
  g_netOptions = opts;
}

/* 入力した SSID が一覧にない名前で、前後の空白と大文字・小文字の違いを除くと一覧の 1 件だけに合うときは、一覧の名前にする (rev.75)。
   スマホのキーボードは入力欄の先頭を大文字にしたり、候補の確定で後ろに空白を入れたりするため、手で打った SSID が
   一文字違いになって接続できなかった。一覧にない名前 (ステルス・圏外) はそのまま使う */
static String matchScanned(const String& in) {
  for (int i = 0; i < g_nScan; i++) if (g_scanSsids[i] == in) return in;
  String t = in; t.trim();
  int hit = -1;
  for (int i = 0; i < g_nScan; i++) {
    if (!g_scanSsids[i].equalsIgnoreCase(t)) continue;
    if (hit >= 0) return in;                        // 大文字・小文字だけ違う名前が 2 つ以上 → 決められない
    hit = i;
  }
  return hit >= 0 ? g_scanSsids[hit] : in;
}

// ---- WiFi の接続に失敗した理由 (rev.75) ----------------------------------------
/* ESP32 コアの出来事 ARDUINO_EVENT_WIFI_STA_DISCONNECTED で届く理由 (wifi_err_reason_t。番号は ESP-IDF の値で、
   コアの版 (2.0.x・3.x・4.x) によらず同じ) を受け取り、起動中の LCD と設定ポータル (LCD・設定ページ) に出す。
   rev.74 までは理由を見ず、1 回 6 秒で切り直していたので、繋がらない原因が分からなかった。 */
static volatile uint16_t g_wifiReason  = 0;          // この試行で届いた最後の理由 (0 = まだない)
static volatile uint8_t  g_wifiReasonN = 0;          // この試行で届いた数
static WifiFail g_candFail[2]   = { WF_NONE, WF_NONE };   // 候補 (g_cands) ごとの最後の試行の結果
static uint16_t g_candReason[2] = { 0, 0 };

static void onWifiDisc(arduino_event_id_t, arduino_event_info_t info) {
  uint16_t r = info.wifi_sta_disconnected.reason;
  if (r == 8) return;                                // WIFI_REASON_ASSOC_LEAVE: こちらから切った (試行の切り替え)
  g_wifiReason = r ? r : 1;
  if (g_wifiReasonN < 255) g_wifiReasonN = g_wifiReasonN + 1;
}

static WifiFail wifiFailKind(uint16_t r) {
  switch (r) {
    case 0:   return WF_TIMEOUT;                     // 理由が届かないまま時間切れ
    case 201: case 212: return WF_NO_AP;             // NO_AP_FOUND・NO_AP_FOUND_IN_RSSI_THRESHOLD
    case 210: case 211: return WF_SECURITY;          // NO_AP_FOUND_W_COMPATIBLE_SECURITY・NO_AP_FOUND_IN_AUTHMODE_THRESHOLD (WPA・WEP)
    case 2: case 15: case 23: case 202: case 204:    // AUTH_EXPIRE・4WAY_HANDSHAKE_TIMEOUT・802_1X_AUTH_FAILED・AUTH_FAIL・HANDSHAKE_TIMEOUT
              return WF_AUTH;
    default:  return WF_OTHER;
  }
}
// 待たずに次の試行へ進む理由か。コアが繰り返さない理由 (210・211・202) は 1 回、コアが 1 回やり直す理由は 2 回で決める
static bool wifiFailFinal(uint16_t r, uint8_t n) {
  if (!n) return false;
  WifiFail k = wifiFailKind(r);
  if (k == WF_SECURITY || r == 202) return true;
  return (k == WF_NO_AP || k == WF_AUTH) && n >= 2;
}
static const char* wifiFailLcd(WifiFail k) {         // LCD は英数字だけ (Font0)
  switch (k) {
    case WF_NO_AP:    return "SSID not found (2.4GHz?)";
    case WF_SECURITY: return "security not supported";
    case WF_AUTH:     return "auth failed (password?)";
    case WF_TIMEOUT:  return "no answer (timeout)";
    case WF_OTHER:    return "connect failed";
    default:          return "";
  }
}
static const char* wifiFailMsg(WifiFail k) {         // 設定ページ (表示言語)
  switch (k) {
    case WF_NO_AP:    return TR(P_WF_NO_AP);
    case WF_SECURITY: return TR(P_WF_SECURITY);
    case WF_AUTH:     return TR(P_WF_AUTH);
    case WF_TIMEOUT:  return TR(P_WF_TIMEOUT);
    default:          return TR(P_WF_OTHER);
  }
}

static const char PORTAL_CSS[] PROGMEM =
  "body{font-family:system-ui,sans-serif;background:#12141a;color:#d7dbe2;margin:0;padding:16px}"
  "main{max-width:420px;margin:auto}h1{font-size:18px;color:#f5a623;margin:4px 0 12px}"
  "label{display:block;margin:14px 0 4px;font-size:13px;color:#aab2bf}"
  "input,select,button{width:100%;box-sizing:border-box;padding:10px;font-size:16px;border-radius:6px;"
  "border:1px solid #333a46;background:#232833;color:#e6e9ee}"
  "button{background:#2fa968;border:0;color:#fff;font-weight:bold;margin-top:18px}"
  ".sub{background:#333a46;font-weight:normal;margin-top:10px}"
  ".chk{display:flex;gap:8px;align-items:center;margin-top:8px;font-size:13px}.chk input{width:auto}"
  ".note{font-size:12px;color:#8b93a1}.err{color:#ff6b6b;font-size:14px}.ok{color:#2fa968;font-size:15px}";

static String portalPage(const String& msg, bool isErr) {
  String h;
  h.reserve(3000 + g_netOptions.length());
  /* 文字列は表 (TEXTS) から引く。ページの言語は表示言語 (g_lang) に合わせる (rev.49) */
  h += F("<!doctype html><html lang=");
  h += g_lang == LANG_EN ? "en" : "ja";
  h += F("><meta charset=utf-8>"
         "<meta name=viewport content='width=device-width,initial-scale=1'>"
         "<title>");
  h += TR(P_TITLE);
  h += F("</title><style>");
  h += FPSTR(PORTAL_CSS);
  h += F("</style><main><h1>&#9626; ");
  h += TR(P_H1);
  h += F("</h1>");
  if (msg.length()) h += String("<p class=") + (isErr ? "err" : "ok") + ">" + htmlEsc(msg) + "</p>";
  /* 起動時に試して繋がらなかった接続先と理由 (rev.75) */
  for (int i = 0; i < g_nCands && i < 2; i++) {
    if (g_candFail[i] == WF_NONE) continue;
    h += F("<p class=err>");
    h += TR(P_LAST_FAIL);
    h += htmlEsc(g_cands[i].ssid);
    h += F(" &mdash; ");
    h += wifiFailMsg(g_candFail[i]);
    if (g_candReason[i]) { h += TR(P_WF_CODE); h += String((unsigned)g_candReason[i]); h += F(")"); }
    h += F("</p>");
  }
  h += F("<p class=note>");
  h += TR(P_SAVED_NET);
  h += g_cfg.ssid[0] ? htmlEsc(g_cfg.ssid) : String(TR(P_NONE));
  h += F("<br>");
  h += TR(P_SD_CNF);
  if (g_sd.state == SDW_OK)          h += htmlEsc(g_sd.ssid);
  else if (g_sd.state == SDW_BAD)    h += TR(P_SD_BAD);
  else if (g_sd.state == SDW_NO_FILE) h += TR(P_SD_NOFILE);
  else                               h += TR(P_SD_NOCARD);
  h += F("<br>");
  h += TR(P_ORDER);
  h += F("</p><form method=post action=/save><label>");
  h += TR(P_SSID);
  h += F("</label><select onchange=\"if(this.value)document.getElementById('s').value=this.value\">"
         "<option value=''>");
  h += TR(P_PICK);
  h += F("</option>");
  h += g_netOptions;
  /* スマホのキーボードが先頭を大文字にしたり綴りを直したりしないようにする (rev.75。SSID・パスワード・ホスト名) */
  h += F("</select><input id=s name=ssid maxlength=32 required autocapitalize=off autocorrect=off spellcheck=false "
         "autocomplete=off placeholder='");
  h += TR(P_SSID_PH);
  h += F("' value=\"");
  h += htmlEsc(g_cfg.ssid);
  h += F("\"><label>");
  h += TR(P_PASS);
  h += F("</label><input name=pass type=password maxlength=63 autocomplete=off autocapitalize=off autocorrect=off "
         "spellcheck=false placeholder='");
  h += g_cfg.pass[0] ? TR(P_PASS_KEEP) : TR(P_PASS_LEN);
  h += F("'><div class=chk><input type=checkbox name=open id=o><label for=o style='margin:0'>");
  h += TR(P_OPEN);
  h += F("</label></div><label>");
  h += TR(P_HOST);
  h += F("</label><input name=host maxlength=32 required autocapitalize=off autocorrect=off spellcheck=false autocomplete=off "
         "pattern='[A-Za-z0-9]([A-Za-z0-9\\-]*[A-Za-z0-9])?' value=\"");
  h += htmlEsc(g_cfg.host);
  h += F("\"><button>");
  h += TR(P_SAVE_BTN);
  h += F("</button></form><form method=post action=/rescan><button class=sub>");
  h += TR(P_RESCAN);
  h += F("</button></form><form method=post action=/clear onsubmit=\"return confirm('");
  h += TR(P_CLEAR_Q);
  h += F("')\"><button class=sub>");
  h += TR(P_CLEAR_BTN);
  h += F("</button></form>");
  /* 表示言語。切り替えると NVS に保存し、このページと本体の画面をその言語にする (再起動しない) */
  h += F("<form method=post action=/lang><label>");
  h += TR(P_LANG);
  h += F("</label><select name=lang onchange='this.form.submit()'>");
  h += g_lang == LANG_EN ? F("<option value=ja>日本語</option><option value=en selected>English</option>")
                         : F("<option value=ja selected>日本語</option><option value=en>English</option>");
  h += F("</select><button class=sub>");
  h += TR(P_LANG_BTN);
  h += F("</button></form><p class=note>");
  h += TR(P_FOOT);
  h += F("</p></main>");
  return h;
}

/* 起動画面と設定ポータルの文字の倍率 (rev.68): Core2・CoreS3 は 1 (320×240)、Tab5 は 3 (960×720 の範囲に同じ配置で描く) */
static int scrK() { return g_ui == UI_TAB5 ? 3 : 1; }

static void drawPortalScreen(const char* apSsid, const char* apPass, const char* reason) {
  const int k = scrK();
  auto at = [&](int x, int y, int sz) { M5.Display.setTextSize(sz * k); M5.Display.setCursor(x * k, y * k); };
  M5.Display.fillScreen(COL_BG);
  M5.Display.setFont(&fonts::Font0);
  M5.Display.setTextColor(COL_STOP, COL_BG);
  at(6, 6, 2);    M5.Display.print("WiFi SETUP");
  M5.Display.setTextColor(COL_LINE, COL_BG);
  at(6, 28, 1);   M5.Display.print(reason);

  M5.Display.setTextColor(COL_TXT, COL_BG);
  at(6, 50, 1);   M5.Display.print("1. Join this WiFi:");
  at(6, 62, 2);   M5.Display.print(apSsid);
  at(6, 84, 1);   M5.Display.print("   password:");
  at(6, 96, 2);   M5.Display.print(apPass);
  at(6, 122, 1);  M5.Display.print("2. Setup page opens.");
  at(6, 134, 1);  M5.Display.print("   If not, browse:");
  at(6, 146, 2);  M5.Display.print("192.168.4.1");
  M5.Display.setTextColor(COL_LINE, COL_BG);
  at(6, 184, 1);  M5.Display.printf("SD: %s", sdStateText());
  at(6, 196, 1);  M5.Display.print(g_ui == UI_TAB5 ? "touch the screen: retry" : g_btnBarH ? "touch bottom-left (A): retry" : "BtnA: retry connect");
  at(6, 208, 1);  M5.Display.printf("auto retry in %lu min", (unsigned long)(PORTAL_IDLE_RESTART_MS / 60000));
  // スマホのカメラで読むと AP に接続できる QR (WIFI:T:WPA;S:..;P:..;;)
  char qr[96];
  snprintf(qr, sizeof(qr), "WIFI:T:WPA;S:%s;P:%s;;", apSsid, apPass);
  M5.Display.fillRect(170 * k, 36 * k, 148 * k, 148 * k, COL_TXT);   // 白い余白 (クワイエットゾーン 4 セル以上)
  M5.Display.qrcode(qr, 180 * k, 46 * k, 128 * k);
  M5.Display.setTextColor(COL_TXT, COL_BG);
  at(208, 190, 1); M5.Display.print("scan to join");
}

static void portalMessage(const char* line) {
  const int k = scrK();
  M5.Display.fillRect(0, 222 * k, SCR_W * k, 18 * k, COL_BG);
  M5.Display.setFont(&fonts::Font0);
  M5.Display.setTextColor(COL_RUN, COL_BG);
  M5.Display.setTextSize(k);
  M5.Display.setCursor(6 * k, 228 * k);
  M5.Display.print(line);
}

// ボタン A を押している (Tab5 は画面のどこかを押している)。起動時と WiFi の接続待ちに設定ポータルを出す
static bool bootHoldPressed() {
  if (g_ui == UI_TAB5) return M5.Touch.getCount() && M5.Touch.getDetail(0).isPressed();
  return M5.BtnA.isPressed();
}
static bool portalRetryPressed() {
  if (g_ui == UI_TAB5) return M5.Touch.getCount() && M5.Touch.getDetail(0).wasPressed();
  return M5.BtnA.wasPressed();
}

static void runPortal(const char* reason) {
  SLOGF("[PORTAL] %s\n", reason);

  WiFi.disconnect(true);
  WiFi.mode(WIFI_AP_STA);                           // STA は検索用
  delay(100);

  uint64_t mac = ESP.getEfuseMac();
  char apSsid[20], apPass[9];
  snprintf(apSsid, sizeof(apSsid), "KnitCtrl-%02X%02X", (uint8_t)(mac >> 32), (uint8_t)(mac >> 40));
  snprintf(apPass, sizeof(apPass), "%08lu", (unsigned long)(esp_random() % 100000000UL)); // 起動ごとに変わる

  scanNetworks();
  WiFi.softAP(apSsid, apPass);
  delay(100);
  IPAddress apIP = WiFi.softAPIP();                 // 192.168.4.1

  DNSServer dns;
  dns.setErrorReplyCode(DNSReplyCode::NoError);
  dns.start(53, "*", apIP);                         // どの名前も本体へ = キャプティブポータル
  WebServer server(80);

  uint32_t lastActive = millis();
  uint32_t restartAt  = 0;

  server.on("/", HTTP_GET, [&]() {
    lastActive = millis();
    server.send(200, "text/html; charset=utf-8", portalPage("", false));
  });
  server.on("/save", HTTP_POST, [&]() {
    lastActive = millis();
    NetConfig c = g_cfg;
    String ssid = server.arg("ssid"), pass = server.arg("pass"), host = server.arg("host");
    String typed = ssid;
    ssid = matchScanned(ssid);                      // 大文字・小文字と前後の空白だけ違えば一覧の名前にする (rev.75)
    if (ssid != typed) SLOGF("[PORTAL] ssid \"%s\" -> \"%s\" (scan list)\n", typed.c_str(), ssid.c_str());
    bool open = server.hasArg("open");
    host.trim(); host.toLowerCase();
    String err;
    if (ssid.length() < 1 || ssid.length() > 32)            err = TR(P_E_SSID);
    else if (!open && pass.length() == 0 && ssid != g_cfg.ssid) err = TR(P_E_PASS_REQ);
    else if (!open && pass.length() > 0 && (pass.length() < 8 || pass.length() > 63))
                                                              err = TR(P_E_PASS_LEN);
    else if (!validHost(host.c_str()))                        err = TR(P_E_HOST);
    if (err.length()) { server.send(200, "text/html; charset=utf-8", portalPage(err, true)); return; }

    strlcpy(c.ssid, ssid.c_str(), sizeof(c.ssid));
    if (open)                  c.pass[0] = 0;
    else if (pass.length() > 0) strlcpy(c.pass, pass.c_str(), sizeof(c.pass));
    // パスワード空 & 同じ SSID → 保存済みのパスワードをそのまま使う
    strlcpy(c.host, host.c_str(), sizeof(c.host));
    if (!saveConfig(c)) { server.send(200, "text/html; charset=utf-8", portalPage(TR(P_E_SAVE), true)); return; }
    g_cfg = c;
    server.send(200, "text/html; charset=utf-8",
                portalPage(String(TR(P_SAVED_A)) + c.ssid + TR(P_SAVED_B), false));
    portalMessage("SAVED. restarting...");
    SLOGF("[PORTAL] saved ssid=%s host=%s\n", c.ssid, c.host);
    restartAt = millis() + 1500;
  });
  server.on("/rescan", HTTP_POST, [&]() {
    lastActive = millis();
    scanNetworks();
    server.sendHeader("Location", "/");
    server.send(303);
  });
  server.on("/clear", HTTP_POST, [&]() {
    clearConfig();
    loadConfig();
    server.send(200, "text/html; charset=utf-8", portalPage(TR(P_CLEARED), false));
    portalMessage("CLEARED. restarting...");
    restartAt = millis() + 1500;
  });
  server.on("/lang", HTTP_POST, [&]() {              // 表示言語 (rev.49)。保存してこのページを描き直す
    lastActive = millis();
    String l = server.arg("lang");
    setLang(l == "en" ? LANG_EN : LANG_JA);
    server.send(200, "text/html; charset=utf-8", portalPage(TR(P_LANG_DONE), false));
  });
  server.onNotFound([&]() {                         // OS の接続確認 URL などはすべて設定ページへ
    server.sendHeader("Location", String("http://") + apIP.toString() + "/");
    server.send(302, "text/plain", "");
  });
  server.begin();

  drawPortalScreen(apSsid, apPass, reason);

  for (;;) {
    dns.processNextRequest();
    server.handleClient();
    M5.update();
    onsIdleCheck();                                 // 選針出力の待機 (rev.67)
    if (WiFi.softAPgetStationNum() > 0) lastActive = millis();
    if (restartAt && (int32_t)(millis() - restartAt) >= 0) break;
    if (!restartAt) {
      if (portalRetryPressed()) { portalMessage("retry connect..."); delay(300); break; }
      if (millis() - lastActive > PORTAL_IDLE_RESTART_MS) break;   // 放置 → 再起動して再接続
    }
    delay(2);
  }
  server.stop();
  dns.stop();
  ESP.restart();
}

// USB シリアルで "setup" を受けたらポータル。"lang ja" / "lang en" で表示言語を変える (rev.49)。
// "seladj <左行き> <右行き>" で選針の補正を一時的に変える (保存しない。実機の調整用。rev.66)
// "onsidle <ms>" で選針出力を L にするまでの時間を一時的に変える (0 = 使わない。保存しない。rev.67)
// "pause" / "resume" で本体の一時停止と再開、"rewind <段>" で元の段からその段数戻して編み直す、"rewind cancel" でやめる、
// "hist" で履歴を出す (rev.68。Tab5 は画面のボタンでも同じことができる)
// (rev.72・73 の "rside" (編み直し側)・"cside" (空通しの開始側) は rev.74 でなくした)
static bool serialSetupRequested() {
  static char line[32]; static int n = 0;
  /* 開いていない USB シリアル (HWCDC。SERIAL_BAUD = 0 や M5Unified 0.3.x の既定) の available() は -1 を返すので、
     「> 0」で比べる。while (Serial.available()) のままだと抜けられず、Tab5 で loop が止まってタッチも探索の応答も
     効かなかった (rev.68) */
  while (Serial.available() > 0) {
    char c = (char)Serial.read();
    g_serCmd = false;
    if (c == '\r' || c == '\n') {
      line[n] = 0; n = 0;
      g_serCmd = true;                               // このコマンドの返事は SERIAL_LOG によらず出す
      if (strcmp(line, "setup") == 0) return true;
      if (strcmp(line, "lang ja") == 0) setLang(LANG_JA);
      if (strcmp(line, "lang en") == 0) setLang(LANG_EN);
      int aL, aR;
      if (sscanf(line, "seladj %d %d", &aL, &aR) == 2) {
        if (aL >= -SEL_ADJ_MAX && aL <= SEL_ADJ_MAX && aR >= -SEL_ADJ_MAX && aR <= SEL_ADJ_MAX) {
          g_eng.selAdj[0] = (int8_t)aL; g_eng.selAdj[1] = (int8_t)aR;   // 1 バイトの書き込み (割り込みは次の INP から使う)
        }
        SLOGF("[SEL] adj L=%d R=%d\n", g_eng.selAdj[0], g_eng.selAdj[1]);
      }
      unsigned long ms;
      if (sscanf(line, "onsidle %lu", &ms) == 1) {   // 次の待ちから使う。0 にしたとき待機の L なら平編みの H に戻す
        g_onsIdleMs = (uint32_t)ms;
        if (!ms && g_onsIdle) onsOff();
      }
      if (strncmp(line, "onsidle", 7) == 0) printOnsIdle();
      if (strcmp(line, "pause") == 0 && !devPause("serial")) SLOGLN("[DEV] pause: not sending or already paused");
      if (strcmp(line, "resume") == 0 && !g_eng.hold) SLOGLN("[DEV] resume: not paused");
      if (strcmp(line, "resume") == 0) devResume("serial");
      int nb;
      if (strcmp(line, "rewind cancel") == 0) devRewindCancel("serial");
      else if (sscanf(line, "rewind %d", &nb) == 1) {
        uint32_t end = g_eng.rep ? g_eng.repEnd : g_eng.histN, a = rewindTargetBack(nb);
        if (a < end) devRewindTo(a, "serial"); else SLOGF("[REW] cannot go back %d rows\n", nb);
      }
      if (strcmp(line, "hist") == 0) printHist();
      if (strcmp(line, "patclear") == 0) clearPatternMem("serial");   // 覚えているパターンと表示を消す (rev.70)
    } else if (n < (int)sizeof(line) - 1) {
      line[n++] = c;
    }
  }
  g_serCmd = false;
  return false;
}

// ---- setup / loop -----------------------------------------------------------
void setup() {
  auto cfg = M5.config();
  cfg.serial_baudrate = SERIAL_BAUD;               // 0 ならシリアルを使わない。M5Unified 0.3.x は既定 0 で Serial.begin を呼ばない
  /* 電源は M-Bus の 5V からインタフェース基板と共有で受ける。本体の 5V 出力 (Core2: AXP の昇圧と
     EXTEN / Core2 v1.1: BLDO2 / CoreS3: AW9523 の BUS_OUT_EN) を切り、外からの 5V を入力にする。 */
  cfg.output_power = !MBUS_5V_INPUT;
  /* ポート A (CoreS3 G1・G2 / Core2 G32・G33) は IPC の入力に使う (rev.55)。M5Unified が外付けの IMU・RTC を探して
     ポート A の I2C を動かさないよう、既定の false のままにすることを明示する。 */
  cfg.external_imu = false;
  cfg.external_rtc = false;
  M5.begin(cfg);
#if ARDUINO_USB_CDC_ON_BOOT && ARDUINO_USB_MODE
  /* USB シリアル (HWCDC。Tab5・CoreS3 の USB CDC On Boot) は、USB がつながっていてシリアルモニタが読んでいないと、
     1 回の書き込みで最大 2 秒 (100 ms × 20) 待つ。ログで接続や探索の応答が遅れないよう、送信では待たない (rev.68) */
  Serial.setTxTimeoutMs(0);
#endif
  /* 表示と操作のモード (rev.68): Tab5 は 1280×720 のタッチ画面、それ以外は 320×240 とボタン */
  g_ui = isTab5(M5.getBoard()) ? UI_TAB5 : UI_SMALL;
  /* Tab5 の M5-Bus の 5V (28 番) の出力 (ロードスイッチ U26 の EN)。M132 から 5V を受けるので既定は切る
     (TAB5_EXT5V_OUT = false。切っていれば 28 番からの逆流を止める) */
  if (g_ui == UI_TAB5) M5.Power.setExtOutput(TAB5_EXT5V_OUT);
  M5.Speaker.begin();
  g_volLv = loadVol();                               // 保存した音量 (なければ 8/10。rev.41)
  g_lang = loadLang();                               // 表示言語 (なければ日本語。rev.49)
  applyVol();
  /* CoreS3 には A・B・C のボタンがない。画面の下 BTNBAR_H を左・中・右のタッチボタンにする
     (M5Unified が BtnA/B/C として扱う)。Core2 は画面の外のタッチボタンをそのまま使う。 */
  {
    auto bd = M5.getBoard();
    if (isCoreS3Family(bd)) {                        // StackChan を含む (rev.55)
      g_btnBarH = BTNBAR_H;
      M5.setTouchButtonHeight(BTNBAR_H);
      PAT_H = SCR_H - PAT_Y - BTNBAR_H;
    }
  }
  g_carriage = setupCarriageIo();                    // 選針出力は最初に平編み (H) にする
  {                                                  // 編み直しの履歴 (rev.68)。PSRAM があれば PSRAM に置く
    int cap = psramFound() ? ce::HIST_PASSES : ce::HIST_PASSES_NOPSRAM;
    size_t bytes = (size_t)cap * sizeof(ce::RowSlot);
    void* m = psramFound() ? ps_malloc(bytes) : malloc(bytes);
    if (m) { memset(m, 0, bytes); g_eng.hist = (ce::RowSlot*)m; g_eng.histCap = (uint16_t)cap; }
    SLOGF("[HIST] keep %d passes (%u bytes, %s)\n", m ? cap : 0, (unsigned)(m ? bytes : 0), psramFound() ? "PSRAM" : "internal");
  }
  /* 画面は横長 320×240 (Core2 の丸ボタン・CoreS3 のタッチボタンの側が下) で使う (rev.62)。M5GFX の回転の番号は
     版で意味が違い、0.2.x までは 1、0.3.0 (2026-11) からは 0 が横長で、どちらも M5.begin のあとの既定が横長になる。
     rev.58 までの setRotation(1) は 0.3.0 以降で縦長 240×320 になり、画面が 90 度回っていた。番号は決め打ちせず
     既定のまま使い、万一縦長なら 1 つ回す。 */
  if (M5.Display.width() < M5.Display.height()) M5.Display.setRotation((M5.Display.getRotation() + 1) & 3);
  /* Tab5 の画面は縦長 720×1280 が既定なので、上と同じく横長 1280×720 にする。スタンドの向きで上下が逆なら TAB5_FLIP (rev.68) */
  if (g_ui == UI_TAB5 && TAB5_FLIP) M5.Display.setRotation((M5.Display.getRotation() + 2) & 3);
  SLOGF("[UI] %s %dx%d rot %d touch %s %s\n", g_ui == UI_TAB5 ? "tab5" : "small", M5.Display.width(), M5.Display.height(),
                M5.Display.getRotation(), M5.Touch.isEnabled() ? "on" : "off", FW_REV);
  const int k = scrK();                              // 起動画面の倍率 (Tab5 は 3)
  M5.Display.fillScreen(COL_BG);
  M5.Display.setFont(&fonts::Font0);
  M5.Display.setTextColor(COL_TXT, COL_BG);
  M5.Display.setTextSize(2 * k);
  M5.Display.setCursor(6 * k, 8 * k);
  M5.Display.print("KNIT CTRL");
  if (g_ui == UI_TAB5) { M5.Display.setTextSize(k); M5.Display.setCursor(130 * k, 14 * k); M5.Display.print(FW_REV); }

  setPalette(nullptr);
  clearPassBuf();
  for (int x = 0; x < MAX_STITCH; x++) g_compo[x] = COMPO_EMPTY;

  // 接続先: SD の wifi.cnf を読み、NVS の保存値と合わせて候補を作る
  readSdWifi();
  applySdChange();                                   // wifi.cnf が書き換わっていれば NVS の接続先を消す
  loadConfig();
  buildCandidates();

  // 起動時に A ボタンを押していれば設定ポータル (CoreS3 は画面の左下、Tab5 は画面のどこかを押したまま)
  if (g_btnBarH) {
    M5.Display.setTextSize(1);
    M5.Display.setCursor(6, SCR_H - 12);
    M5.Display.print("hold bottom-left (A): WiFi setup");
  }
  if (g_ui == UI_TAB5) {
    M5.Display.setFont(T5_FONT_L); M5.Display.setTextSize(1);
    M5.Display.setCursor(18, T5_H - 40); M5.Display.print(TR(T5_BOOT_HOLD));
    M5.Display.setFont(&fonts::Font0);
  }
  const int bootN = g_ui == UI_TAB5 ? (int)(T5_BOOT_HOLD_MS / 30) : 10;
  int held = 0;
  for (int i = 0; i < bootN; i++) {
    M5.update();
    if (bootHoldPressed()) { if (g_ui != UI_TAB5 || ++held >= bootN / 2) runPortal("requested: BtnA at boot"); }
    else if (g_ui == UI_TAB5 && held) break;         // Tab5: 押し続けていなければ普通に起動
    delay(30);
  }

  if (g_ui == UI_TAB5) {
    // Tab5 のスプライト (rev.68。PSRAM に置く。合計 約 1.8 MB)
    auto mk = [](M5Canvas& c, int w, int h) {
      if (psramFound()) c.setPsram(true);
      c.setColorDepth(16);
      if (!c.createSprite(w, h)) SLOGF("[UI] sprite %dx%d failed\n", w, h);
    };
    mk(t5Hdr, T5_W, T5_HDR_H);
    mk(t5Top, T5_TOP_W, T5_TOP_H);
    mk(t5Pat, T5_PAT_W, T5_MID_H);
    mk(t5Inf, T5_INF_W, T5_TOP_H);
    mk(t5Btn, T5_W, T5_BTN_H);
    mk(t5Rew, T5_REW_W, T5_MID_H);
    for (uint8_t i = 0; i < B5_N; i++)                 // ボタンの位置 (回帰試験がタッチする場所。幅 0 は外したボタン)
      if (T5_BTNS[i].w > 0) SLOGF("[T5] btn %u %d %d %d %d\n", (unsigned)i, T5_BTNS[i].x, T5_BTNS[i].y, T5_BTNS[i].w, T5_BTNS[i].h);
    /* パターン: x y 幅 高さ 段番号の幅 マークの最大 段の最低 並び (1 = 最新の段が上・0 = 下。rev.69) 上の余白 */
    SLOGF("[T5] pat %d %d %d %d %d %d %d %d %d\n", T5_PAT_X, T5_MID_Y, T5_PAT_W, T5_MID_H, T5_GUT_W, T5_MARK_MAX, T5_ROW_MIN,
          T5_PAT_NEWEST_TOP ? 1 : 0, T5_PAT_NEWEST_TOP ? T5_PAT_PAD : 0);
  } else {
    // パターン用スプライト (PSRAM 搭載機は PSRAM を使用)
    if (psramFound()) patCanvas.setPsram(true);
    patCanvas.setColorDepth(16);
    patCanvas.setBaseColor(COL_BG);
    if (!patCanvas.createSprite(SCR_W, PAT_H)) {
      // 低 RAM 機で確保失敗した場合は色深度を落とす
      patCanvas.setColorDepth(8);
      patCanvas.createSprite(SCR_W, PAT_H);
    }
    // 案内用スプライト
    if (psramFound()) gdCanvas.setPsram(true);
    gdCanvas.setColorDepth(16);
    if (!gdCanvas.createSprite(SCR_W, GD_H)) {
      gdCanvas.setColorDepth(8);
      gdCanvas.createSprite(SCR_W, GD_H);
    }
  }

  M5.Display.setTextSize(k);
  M5.Display.setCursor(6 * k, 34 * k);
  M5.Display.printf("SD: %s", sdStateText());
  if (g_ui != UI_TAB5) { M5.Display.setCursor(6, 76); M5.Display.print("hold A: WiFi setup"); }

#if defined(CONFIG_IDF_TARGET_ESP32P4) && CONFIG_ESP_HOSTED_ENABLED && defined(BOARD_HAS_SDIO_ESP_HOSTED)
  /* Tab5: WiFi は ESP32-C6 (SDIO の ESP-Hosted)。ボード M5Tab5 の既定のピンを指定する (新しい M5Unified は M5.begin でも
     指定する。すでに指定・起動していれば何もしない) (rev.68) */
  WiFi.setPins(BOARD_SDIO_ESP_HOSTED_CLK, BOARD_SDIO_ESP_HOSTED_CMD, BOARD_SDIO_ESP_HOSTED_D0, BOARD_SDIO_ESP_HOSTED_D1,
               BOARD_SDIO_ESP_HOSTED_D2, BOARD_SDIO_ESP_HOSTED_D3, BOARD_SDIO_ESP_HOSTED_RESET);
#endif
  /* WiFi の接続 (rev.75)
     ・ホスト名は STA を有効にする WiFi.mode の前に渡す。ESP32 コア (2.0.x・3.x・4.x) は mode で STA を有効にするときに
       ホスト名を DHCP へ渡すので、mode のあとの setHostname は効かない (rev.74 まではルーターに esp32-XXXXXX と出ていた)。
     ・接続先は ESP32 コアの NVS に書かない (persistent(false))。接続先は本体の NVS (knitctrl) と wifi.cnf で持つ。
     ・切断の理由 (onWifiDisc) を受け取り、SSID が見つからない・パスワードが違うなどがはっきりしたら待たずに次へ進む。
       理由は LCD と設定ポータル (LCD・設定ページ) に出す。1 回の待ち時間は 12 秒 (WIFI_TRY_TIMEOUT_MS。rev.74 は 6 秒) */
  WiFi.persistent(false);
  WiFi.setHostname(g_cfg.host);
  WiFi.mode(WIFI_STA);
  WiFi.onEvent(onWifiDisc, ARDUINO_EVENT_WIFI_STA_DISCONNECTED);
  bool connected = false;
  for (int t = 0; t < WIFI_TRIES && !connected; t++) {
    const int ci = t % g_nCands;                     // 候補が 2 つなら交互
    const WifiCand& c = g_cands[ci];
    M5.Display.fillRect(0, 48 * k, SCR_W * k, 24 * k, COL_BG);
    M5.Display.setCursor(6 * k, 48 * k);
    M5.Display.printf("WiFi try %d/%d [%s]", t + 1, WIFI_TRIES, c.src);
    M5.Display.setCursor(6 * k, 60 * k);
    M5.Display.printf("%.40s ", c.ssid);
    SLOGF("[WiFi] try %d/%d %s (%s) host=%s\n", t + 1, WIFI_TRIES, c.ssid, c.src, g_cfg.host);

    WiFi.disconnect();
    delay(200);                                      // こちらから切った出来事 (ASSOC_LEAVE) を先に済ませる
    g_wifiReason = 0; g_wifiReasonN = 0;
    WiFi.begin(c.ssid, c.pass[0] ? c.pass : nullptr);
    uint32_t t0 = millis();
    while (millis() - t0 < WIFI_TRY_TIMEOUT_MS) {
      if (WiFi.status() == WL_CONNECTED) { connected = true; break; }
      if (wifiFailFinal(g_wifiReason, g_wifiReasonN)) break;   // 繋がらないことがはっきりした
      M5.update();
      onsIdleCheck();                                // 選針出力の待機 (rev.67)
      if (bootHoldPressed()) runPortal("requested: BtnA");
      if ((millis() - t0) % 500 < 50) M5.Display.print(".");
      delay(50);
    }
    if (!connected) {
      uint16_t r = g_wifiReason;
      g_candFail[ci] = wifiFailKind(r);
      g_candReason[ci] = r;
      SLOGF("[WiFi] failed %s: %s (reason %u, %u events)\n", c.ssid, wifiFailLcd(g_candFail[ci]), (unsigned)r, (unsigned)g_wifiReasonN);
      M5.Display.fillRect(0, 90 * k, SCR_W * k, 10 * k, COL_BG);   // 理由 (rev.75)
      M5.Display.setTextColor(COL_STOP, COL_BG);
      M5.Display.setCursor(6 * k, 90 * k);
      M5.Display.printf("%s r=%u", wifiFailLcd(g_candFail[ci]), (unsigned)r);
      M5.Display.setTextColor(COL_TXT, COL_BG);
    }
  }

  if (!connected) {
    SLOGF("[WiFi] connect failed (%d tries)\n", WIFI_TRIES);
    /* ポータルの LCD に、最初の候補 (本体に保存した接続先があればそれ) の理由を出す */
    static char why[64];
    snprintf(why, sizeof(why), "WiFi failed: %s r=%u", wifiFailLcd(g_candFail[0]), (unsigned)g_candReason[0]);
    runPortal(why);                                  // 戻らない
  }
  WiFi.setAutoReconnect(true);
  /* Tab5 の WiFi は ESP32-C6 を SDIO でつなぐ ESP-Hosted。省電力 (modem sleep) を切って、接続の受け付けを遅らせない
     (TAB5_WIFI_SLEEP)。rev.68 */
  if (g_ui == UI_TAB5) WiFi.setSleep(TAB5_WIFI_SLEEP);
  MDNS.begin(g_cfg.host);
  MDNS.addService("ws", "tcp", WS_PORT);
  SLOGF("[WiFi] %s  ws://%s.local:%u\n",
                WiFi.localIP().toString().c_str(), g_cfg.host, WS_PORT);

  M5.Display.fillScreen(COL_BG);
  if (g_ui != UI_TAB5) { patCanvas.fillSprite(COL_BG); patCanvas.pushSprite(0, PAT_Y); }

  webSocket.begin();
  /* 応答のない古いクライアントスロットは wsHeartbeat (loop) が回収する (仕様書 7.4)。
     回収しないと WebSocketsServer はスロットを自動解放せず、アプリが /24 探索を
     繰り返したあとに本接続できなくなる。rev.41 まではライブラリのハートビート
     (ping 15s / pong 待ち 3s / 連続失敗 2 回で切断) を全クライアントに使っていた。 */
  webSocket.onEvent(webSocketEvent);

  g_dirty = true;
  drawStatus();
  if (g_ui == UI_TAB5) { g_t5PatDirty = true; t5Tick(); }
  if (g_carriage) g_voice.say(V_BOOT);
  SLOGF("[BOOT] carriage=%s sd=%s lang=%s\n", g_carriage ? "on" : "off (display only)",
                g_sdMounted ? "yes" : "no", g_lang == LANG_EN ? "en" : "ja");
}

/* 本体の A+C 長押し: SRパタコンとのリンクを切る (rev.37)。切断要求 [85] を送り、すぐ「SRパタコン接続待ち」にする。
   SRパタコンは [85] を受けると BYE を返して閉じ、パターン表示に戻る。閉じない相手 (古いアプリ・探索のプローブ) は
   KICK_WAIT_MS 後にこちらから切る。送信中なら編み込みを止める。 */
static void kickApp() {
  bool had = g_mainClient >= 0, was = appWaiting();
  bool session = had || g_linkDrop;                // SRパタコンとつないでいた (BYE なしで切れて、つなぎ直しを待っている間も)
  if (g_carriage && g_sending) stopKnitting(true);
  uint8_t f[1] = { S2C_BYE };
  webSocket.broadcastBIN(f, sizeof(f));
  g_byeClient = -1;
  g_mainClient = -1;                               // 以後の切断は送信相手の切断として扱わない
  g_appLost = true; g_linkDrop = false;
  g_lostWait = false;
  if (session) releaseCal("kick");                 // 接続の解除: 空通しの結果を消す (rev.69。つないでいなければ本体で済ませた空通しは残す)
  else if (g_carriage && g_eng.phase == ce::PH_PLACE) g_voice.clear();
  if (g_carriage && (had || !was) && appWaiting()) g_voice.say(V_WAIT_APP);   // 接続待ちになった (rev.42)
  g_kick = true; g_kickMs = millis();
  M5.Speaker.tone(1200, 80, 1);
  g_dirty = true;
  SLOGF("[KICK] A+C: disconnect request sent (clients=%d)\n", g_clients);
}

// ---- Tab5 のタッチ (rev.68) ----------------------------------------------------------
static int8_t t5HitBtn(int x, int y) {
  for (uint8_t i = 0; i < B5_N; i++) {
    const T5BtnGeo& g = T5_BTNS[i];
    if (x >= g.x && x < g.x + g.w && y >= g.y && y < g.y + g.h) return (int8_t)i;
  }
  return -1;
}
static bool t5InPattern(int x, int y) {
  return x >= T5_PAT_X && x < T5_PAT_X + T5_PAT_W && y >= T5_MID_Y && y < T5_MID_Y + T5_MID_H;
}
// 編み直し: d > 0 = 戻す (1 段古い段へ) / d < 0 = 進める (1 段新しい段へ。元の段まで来たらやめる)
static void t5RewStep(int d) {
  static T5Bands B;
  t5BuildBands(B);
  if (d > 0) {
    int i = t5RewBackIndex(B);
    if (i < 0) { M5.Speaker.tone(500, 80, 1); SLOGLN("[REW] no older row on the screen"); return; }
    devRewindTo(B.b[i].s, "touch");
  } else {
    if (!B.rep || B.iRep < 0) { M5.Speaker.tone(500, 80, 1); return; }
    int i = B.iRep - 1;
    if (i < 0 || B.b[i].s >= B.b[i].e) devRewindCancel("touch"); else devRewindTo(B.b[i].s, "touch");
  }
}
// パターンの段に触れた: その段から編み直す (元の段に触れたら編み直しをやめる)。送信中は一時停止してから
static void t5PatTap(int y) {
  static T5Bands B;
  t5BuildBands(B);
  int i = t5BandAt(y - T5_MID_Y, B.bh);                     // rev.69: 上から並べたときは上が次の段
  if (i < 0 || i >= B.n || !g_carriage || !g_eng.cal.ok) return;
  if (g_sending && !g_eng.hold) { M5.Speaker.tone(500, 80, 1); SLOGLN("[REW] pause first to pick a row"); return; }
  if (B.b[i].s < B.b[i].e) devRewindTo(B.b[i].s, "touch");
  else if (B.rep) devRewindCancel("touch");
}
static void t5Fire(uint8_t id) {
  Snap s = snap();
  static T5Bands B;
  t5BuildBands(B);
  T5BtnView v; t5BtnView(id, s, B, v);
  SLOGF("[T5] button %u%s\n", (unsigned)id, v.en ? "" : " (disabled)");
  if (!v.en) { M5.Speaker.tone(500, 60, 1); return; }
  switch (id) {
    case B5_MAIN:
      if (g_carAsk) requestCalibration(true);
      else if (s.hold) devResume("touch");
      else devPause("touch");
      break;
    case B5_CAL:
      if (!g_carriage) clearPatternMem("touch");          // 表示専用: 表示 (履歴) を消す
      else if (g_carAsk) cancelCarAsk("touch");
      else requestCalibration(false);
      break;
    case B5_VOLDN: stepVol(-1); break;
    case B5_VOLUP: stepVol(+1); break;
    case B5_BYE:   kickApp(); break;
    case B5_REWBACK: t5RewStep(+1); break;
    case B5_REWFWD:  t5RewStep(-1); break;
    case B5_REWCANCEL: devRewindCancel("touch"); break;
    case B5_PATCLR:    clearPatternMem("touch"); break;
    default: break;
  }
  g_dirty = true; g_t5BtnDirty = true;
}
/* タッチ: ボタンは離したときに働く (押した場所と同じボタンの上で離したとき)。消去と切断は T5_HOLD_MS 押し続けたとき。
   パターンの段は、押した場所からあまり動かさずに離したとき */
static void t5HandleTouch() {
  if (!M5.Touch.getCount()) return;
  const auto& t = M5.Touch.getDetail(0);
  uint32_t now = millis();
  if (t.wasPressed()) {
    g_t5Down = t5HitBtn(t.x, t.y); g_t5DownMs = now; g_t5LongFired = false; g_t5DownX = t.x; g_t5DownY = t.y;
    if (g_t5Down >= 0) g_t5BtnDirty = true;
    SLOGF("[TOUCH] down %d,%d btn %d\n", t.x, t.y, g_t5Down);   // Tab5 のタッチの確認用 (rev.68)
  }
  if (t.isPressed() && g_t5Down >= 0 && T5_BTNS[g_t5Down].lp && !g_t5LongFired) {
    if (now - g_t5DownMs >= T5_HOLD_MS) { g_t5LongFired = true; t5Fire((uint8_t)g_t5Down); }
    else g_t5BtnDirty = true;                              // 長押しの進みを描く
  }
  if (t.wasReleased()) {
    int8_t up = t5HitBtn(t.x, t.y);
    SLOGF("[TOUCH] up %d,%d btn %d\n", t.x, t.y, up);
    if (g_t5Down >= 0 && up == g_t5Down && !T5_BTNS[up].lp) t5Fire((uint8_t)up);
    else if (g_t5Down < 0 && t5InPattern(g_t5DownX, g_t5DownY) && t5InPattern(t.x, t.y) &&
             abs(t.y - g_t5DownY) < 24 && abs(t.x - g_t5DownX) < 60) t5PatTap(t.y);
    g_t5Down = -1; g_t5BtnDirty = true;
  }
}

/* 本体のボタン。A は離したときに働く (C と同時に押したときは働かない)。A+C 長押しでリンクを切る。
   C 長押し (A を押していない) は設定ポータル。 */
static void handleButtons() {
  static uint32_t comboMs = 0, cDownMs = 0;
  static bool combo = false, comboUsed = false, comboFired = false;
  bool a = M5.BtnA.isPressed(), c = M5.BtnC.isPressed();
  if (M5.BtnC.wasPressed()) cDownMs = millis();
  if (a && c) {
    if (!combo) { combo = true; comboMs = millis(); }
    comboUsed = true;
    if (!comboFired && millis() - comboMs >= KICK_HOLD_MS) { comboFired = true; kickApp(); }
  } else combo = false;
  bool aClick = M5.BtnA.wasReleased() && !comboUsed;
  /* C を短く押して離した (長押しのポータル・A+C ではない) */
  bool cClick = M5.BtnC.wasReleased() && !comboUsed && millis() - cDownMs < PORTAL_HOLD_MS;
  bool waiting = appWaiting();
  if (g_carriage && g_carAsk) {
    /* キャリッジ未確認の問い合わせ (rev.53): A = 接続確認を無視して空通し / B = やめる */
    if (aClick) requestCalibration(true);
    if (M5.BtnB.wasPressed()) cancelCarAsk("button B");
  } else if (g_carriage && waiting) {
    /* SRパタコン接続待ち: A = 空通し / B = 音量を下げる / C = 音量を上げる (rev.41) */
    if (aClick) requestCalibration(false);
    if (M5.BtnB.wasPressed()) stepVol(-1);
    if (cClick) stepVol(+1);
  } else if (g_carriage) {
    // A: 空通しを始める (キャリッジの接続を確かめてから。rev.53)。B は使わない (rev.73 までは空通しの開始側の切り替え)
    if (aClick && !g_sending) requestCalibration(false);
  } else if (aClick) {
    clearPatternMem("button A");                   // 表示専用: A = 表示クリア (覚えているパターンも消す。rev.70)
  }
  bool portal = (M5.BtnC.pressedFor(PORTAL_HOLD_MS) && !comboUsed) || serialSetupRequested();
  if (!a && !c) { comboUsed = false; comboFired = false; }
  // C 長押し / シリアル "setup": 設定ポータル (転送中は受け付けない)
  if (portal && g_state != S_RUN && !g_sending) {
    onsOff();
    webSocket.close();
    runPortal("requested");
  }
}

void loop() {
  /* Tab5: loop 1 回の最長時間を 5 秒ごとにシリアルへ出す (タッチや探索の応答が遅いときの切り分け。rev.68) */
  static uint32_t loopT0 = 0, loopMax = 0, loopRep = 0;
  if (g_ui == UI_TAB5) {
    uint32_t n = millis();
    if (loopT0 && n - loopT0 > loopMax) loopMax = n - loopT0;
    loopT0 = n;
    if (n - loopRep >= 5000) { SLOGF("[LOOP] max %u ms\n", (unsigned)loopMax); loopMax = 0; loopRep = n; }
  }
  M5.update();
  webSocket.loop();
  wsHeartbeat();                                   // 生存確認 (送信相手は 10 分待つ。rev.42)
  processEvents();                                 // 割り込みからのイベント (ACK・案内)
  watchMotion();                                   // 止まった / 空通しの復路の終わり
  watchCarriage();                                 // キャリッジの接続確認 (rev.53)
  onsIdleCheck();                                  // INP が来ないとき選針出力を L にする (rev.67)
  voiceUpdate();
  static uint32_t lastLive = 0;
  if (g_moving && millis() - lastLive > 200) { lastLive = millis(); g_dirty = true; }   // 針カウントを更新
  if (g_dirty) { drawStatus(); g_dirty = false; }
  sendStatus(false);
  if (g_ui == UI_TAB5) {                           // Tab5: タッチと画面の描き直し (rev.68)
    t5HandleTouch();
    t5Tick();
    if (serialSetupRequested() && g_state != S_RUN && !g_sending) { onsOff(); webSocket.close(); runPortal("requested"); }
  } else {
    handleButtons();
  }
  if (g_kick && millis() - g_kickMs >= KICK_WAIT_MS) {     // 切断要求のあと閉じない相手はこちらから切る
    g_kick = false;
    webSocket.disconnect();
  }
  delay(1);                                        // WS ループへ時間を渡す
}
