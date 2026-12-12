/* =============================================================================
 *  config.h ― M5キャリコン (KnitCtrl_M5) の設定値と固定値 (rev.65。rev.66 で SEL_ADJ を向きごとに、rev.67 で選針出力の待機、
 *              rev.68 で M5Stack Tab5 と本体での一時停止・編み直し)
 * -----------------------------------------------------------------------------
 *  KnitCtrl_M5.ino に散らばっていた定数をここにまとめた。配線・キャリッジの調整・通信・表示の値は
 *  このファイルだけを書き換えればよい。KnitCtrl_M5.ino と同じフォルダに置く (Arduino IDE はタブで開く)。
 *    1. ネットワークとリンク (WiFi の既定値・ポート・リンク監視・先読み・ボタン長押し)
 *    2. キャリッジ制御の調整 (論理・向き・補正・時間・音声。★ は実機で確かめていない前提)
 *    3. 配線 (機種ごとの GPIO)
 *    4. 選針エンジン (ce::Engine) の上限と許容値
 *    5. プロトコル定数 (SRパタコンと一致させること)
 *    6. 制約とビット並び
 *    7. 表示 (LCD のレイアウトと色)
 *    8. M5Stack Tab5 の表示と操作 (1280×720 のタッチ画面。rev.68)
 *  ・関数は置かない (Arduino IDE は .ino の最初の関数の前に自動でプロトタイプを入れるため、型と定数だけにする)。
 *  ・WiFi の接続先は SD カードの /wifi.cnf か設定ポータルで決める。ここにあるのは wifi.cnf がないときの既定値で、
 *    実際のネットワークの SSID・パスワードは書かないこと (公開リポジトリにも同じファイルが入る)。
 * ========================================================================== */
#pragma once
#include <stdint.h>
#include <stddef.h>

// ==== 1. ネットワークとリンク ================================================
// WiFi の接続先は SD カードの /wifi.cnf (1行目 SSID / 2行目 パスワード) から読む。
static const char*    WIFI_CNF_PATH     = "/wifi.cnf";
static const char*    WIFI_SSID_DEFAULT = "SilverReed";  // wifi.cnf がないときの接続先
static const char*    WIFI_PASS_DEFAULT = "12345678";
/* ホスト名の既定値 (WiFi (DHCP) のホスト名・mDNS 名・INFO 応答。ポータルで変更可)。rev.75 で機種ごとにした。
   本体に保存したホスト名が rev.74 までの既定 "knit-m5" (HOSTNAME_DEFAULT) のままなら、変えていないものとして機種の既定を使う */
static const char*    HOSTNAME_CORE2    = "knit-m5-core2";   // Core2 (v1.1 を含む)
static const char*    HOSTNAME_CORES3   = "knit-m5-core3";   // CoreS3 (Lite・SE・StackChan を含む)
static const char*    HOSTNAME_TAB5     = "knit-m5-tab5";    // Tab5 (Tab5X を含む)
static const char*    HOSTNAME_DEFAULT  = "knit-m5";         // 上のどれでもない機種 (表示専用)。rev.74 までは全機種この名前
static const uint16_t WS_PORT       = 21075;             // "SR" LE = Silver Reed
/* WebSocket の生存確認 (仕様書 7.4)。古いクライアントスロットの自動回収に必須。
   rev.42: ライブラリのハートビート (全クライアント共通) をやめ、自前で ping を送ってクライアントごとに待つ時間を変える。
   送信相手 (SRパタコン) は糸処理などでタブレットがスリープしても LINK_TIMEOUT_MS (10 分) まではつないだままにする。 */
static const uint32_t WS_PING_INTERVAL_MS = 15000;       // この間隔で全クライアントへ ping を送る
static const uint32_t PROBE_TIMEOUT_MS    = 36000;       // 送信相手以外 (探索のプローブ・閉じ残し) は応答がこの時間なければ切る
static const uint32_t LINK_TIMEOUT_MS     = 10UL * 60 * 1000;   // 送信相手は応答 (pong・フレーム) がこの時間なければ切る (rev.42)
static const uint8_t  WS_SLOTS            = 8;           // 見張るクライアント番号の数 (ライブラリの上限 5 より多め)
static const int      WIFI_TRIES              = 5;       // この回数試して繋がらなければ設定ポータル
/* 1 回の接続試行の待ち時間 (rev.75 で 6 秒から延ばした。WPA3 (SAE) のルーターや DHCP が遅いと 6 秒では足りず、
   毎回途中で切り直して繋がらないことがある)。SSID が見つからない・パスワードが違うなどの理由が届いたら待たずに次へ進む */
static const uint32_t WIFI_TRY_TIMEOUT_MS     = 12000;
static const uint32_t PORTAL_IDLE_RESTART_MS  = 5UL * 60 * 1000; // ポータル放置で再起動→再接続
static const uint32_t PORTAL_HOLD_MS          = 2000;    // 動作中に C ボタンをこの時間押すとポータル
static const uint32_t KICK_HOLD_MS            = 2000;    // A と C を同時にこの時間押すと SRパタコンとのリンクを切る (rev.37)
static const uint32_t KICK_WAIT_MS            = 1000;    // 切断要求 [85] を送ってから、SRパタコンが閉じるのを待つ時間
static const bool     BEEP_ON_COLOR_CHANGE = false; // 糸色が変わるパスで短く鳴らす (多色のみ)
/* 先読み (rev.65): 編んでいるパスを含めて、SRパタコンからこの数のパスまで先に受け取っておく (READY [2] で知らせる)。
   次のパスはすでに手元にあるので、ACK のあとの ROW_DATA が通信の遅れ・途切れで届かなくても、
   先読みしたパスの分だけ編み続けられる (データ待ちで平編みにならない)。1 = 先読みしない (rev.64 までと同じ)。
   ce::QUEUE_LEN 以下にすること。 */
static const uint8_t  PREFETCH_DEPTH      = 4;
static const char*    NVS_NS              = "knitctrl";  // NVS の名前空間 (ポータルの接続先・ホスト名・音量・言語。空通しの開始側 cside と編み直し側 rside は rev.74 で使わなくなった)
static const int      PORTAL_MAX_NETS     = 20;          // 設定ポータルの SSID 一覧に出す数

// ==== 2. キャリッジ制御の調整 (仕様書 6.9.7) ====================================
static const bool     CARRIAGE_ENABLE   = true;   // false = 表示専用 (キャリッジを使わず、受信したら即 ACK / proto v2)
/* シリアル (ログとコマンド) の速さ。0 = シリアルを使わない (ログもコマンドも出入りしない)。
   M5Unified 0.3.x は M5.begin の既定 (serial_baudrate = 0) で Serial.begin を呼ばないので、スケッチで指定する。
   Tab5 (USB CDC) は値によらず出る (USB CDC On Boot: Enabled が要る) */
static const uint32_t SERIAL_BAUD       = 115200;
/* シリアルのログ ([WiFi]・[KNIT]・[CAL] など)。false = 出さない (コマンドとその返事だけ)。調べるときは true にする。
   ホストの試験はログを読むので -DSERIAL_LOG_DEFAULT=true でビルドする */
#ifndef SERIAL_LOG_DEFAULT
#define SERIAL_LOG_DEFAULT false
#endif
static const bool     SERIAL_LOG        = SERIAL_LOG_DEFAULT;
static const bool     MBUS_5V_INPUT     = true;   // true = M-Bus の 5V から給電を受ける (本体から M-Bus へ 5V を出さない)
static const bool     IN_PULL_ENABLE    = false;  // 入力 (INP・ICD・IN1・IPC) の内部プル。false = 使わない (rev.57 から。AE-LCNV4-MOSFET の
                                                  //   10 kΩ プルアップを使う)。true = rev.56 まで (INP・IN1 はプルダウン、ICD・IPC はプルアップ)
static const bool     BUS_PINS_LEGACY   = false;  // 基板のピン配置。false = rev.55 から (ICD = M5-Bus 10 番、IPC = 20 番。StackChan のボディと同居できる)。
                                                  //   true = rev.54 まで (ICD = 21 番、IPC = 22 番。CoreS3 では StackChan のサーボの線 G6・G7 とぶつかる)
static const bool     ONS_ACTIVE_HIGH   = false;  // 選針出力の論理。false = L (GND) で選針・H (5V) で平編み (INS と同じ。rev.46)。true = H で選針
/* 選針出力の待機 (rev.67): INP (針パルス) が ONS_IDLE_MS 来ないときは ONS を L にする。平編みの H を出し続けると
   選針ソレノイドに電流が流れ続けるため。INP が来ると割り込み (isrInp) がその目の選針のレベル (区間の外なら H = 平編み) を
   すぐ出すので、L はそこで終わる。割り込みの処理は増やさない (待ち時間は loop で INP の数を見て数える)。
   0 で使わない (rev.66 までと同じく止まっている間も H のまま)。シリアルの "onsidle <ms>" でも一時的に変えられる
   (0 = 使わない。保存しない)。ONS_ACTIVE_HIGH = true のときは平編みがもともと L なので変わらない。 */
static const uint32_t ONS_IDLE_MS       = 20000;  // L にするまでの待ち時間 (ms。INP が最後に来てから / 平編みの H を出してから)。0 = 使わない
static const bool     STITCH_RIGHTWARD  = true;   // 目番号はカーソル (目1) から右へ増える。実機で左右が逆なら false
/* 選針する針の補正 (目、進行方向へ +。rev.66 から向きごと)。+1 = 先行: INP↑ で 1 目先 (進行方向の前) の針の柄を出す。
   −1 = 遅れ: 1 目手前 (進行方向の後ろ) の針の柄を出す。
   EC1 をキャリシムにつないで PE1 の柄 (34 目 × 8 段) と比べると、右行き (左→右) は一致し、左行き (右→左) は
   キャリシム 1117 (sellag 0) で 1 目、1118b (sellag 1 = 遅れ) で 2 目右へずれた (2026-11-18)。EC1 は左行きのとき
   1 目先の針の柄を出す (左行きでは INP の数え方が 1 目ずれ、選ばれる針は左右とも同じになる)。既定を左 +1・右 0 にした。
   ★ 実機で柄を編んで確かめる。シリアルの "seladj <左行き> <右行き>" で一時的に変えられる (保存しない)。
   0 = rev.65 まで。範囲 −SEL_ADJ_MAX..SEL_ADJ_MAX */
static const int      SEL_ADJ_LEFT      = 1;      // 左へ動くとき (右→左)。EC1: 1 目先行
static const int      SEL_ADJ_RIGHT     = 0;      // 右へ動くとき (左→右)。EC1: ずれなし
static const int      SEL_ADJ_MAX       = 4;
static const bool     REF_EC1           = true;   // 基準目 (目1) を EC1 と同じに区間ごとに決める: 区間の中にカーソルがあればカーソル、
                                                  // なければ区間の中央 (rev.64)。false = いつもカーソルの針 (rev.63 まで)
static const bool     REF_CENTER_RIGHT  = true;   // 区間の中央が 2 本の針の間 (目数が偶数) のとき true = 右の針 / false = 左の針 (実機未確認)
static const bool     CURSOR_RIGHTWARD  = true;   // 空通しでカーソルの基準にするのは右へ動いたパス (右端から空通ししたときの復路。rev.51)。
                                                  //   false = 左へ動いたパス
static const int      CURSOR_LAG_LEFT   = 46;     // 左へ動くとき、カーソル (IN1) のパルスはカーソルの針から 46 目遅れて出る
                                                  //   (ロジアナ 2026-11-02、12 本で一致。rev.52)。0..120
static const int      CURSOR_LAG_RIGHT  = 0;      // 右へ動くときの遅れ (ロジアナでは 0。rev.52)。0..120
static const bool     IPC_GATE          = true;   // 選針する針で IPC が H だった目だけ選針する (PC3 を無視したときは位置だけで判定)。
                                                  //   SEL_ADJ が正 (先行。EC1 の左へ) と 0 なら今の IPC (EC1 は IPC が L の間 INS を H にする)。
                                                  //   負 (遅れ) なら、その目数前のクロックの IPC (出口側の針のクロックでも柄を出す。rev.66)
static const uint32_t CAL_END_IDLE_MS   = 1500;   // 空通しの復路のあと、止まってこの時間で判定する
static const bool     CARRIAGE_CHECK    = true;   // 空通しの前にキャリッジの接続を確かめる (rev.53)。IN_PULL_ENABLE = false なら
                                                  //   ICD と IPC がともに L (rev.58)、true なら INP と IN1 が H。false で確かめない
static const uint32_t CAR_LOST_MS       = 1000;   // 外れたとみなすまでの時間 (INP も来ないとき)。IN_PULL_ENABLE = false なら入力 4 本とも H、
                                                  //   true なら IN1 が L のままこの時間たったとき
static const uint32_t MOVE_IDLE_MS      = 400;    // INP がこの時間来なければ「止まっている」
static const uint8_t  VOL_LEVELS        = 10;     // 音声の音量の段階 (1..10)。接続待ちの画面で B / C で変える (rev.41)
static const uint8_t  VOL_DEFAULT       = 8;      // 保存した音量がないときの段階 (= 200。以前の VOICE_VOLUME と同じ)
static const uint8_t  VOL_UNIT          = 25;     // 1 段あたりの M5.Speaker の音量 (段階 × 25 = 25..250、0..255 のうち)
static const bool     VOICE_EACH_PASS   = false;  // 編み込み中、パスごとに「左へ」「右へ」と言う
static const char*    VOICE_DIR         = "/voice"; // 音声ファイルのフォルダ (SD カード)
static const char*    VOICE_DIR_EN      = "/voice/en"; // 英語の音声ファイルのフォルダ (rev.49)
static const uint8_t  VOICE_CH          = 0;      // 音声に使うスピーカーのチャンネル (ブザー音は別のチャンネル)
/* 本体での一時停止と編み直し (rev.68)。Tab5 は画面のボタン、Core2・CoreS3 はシリアルの pause / resume / rewind <段> で使う。
   ・一時停止: 本体は次の段から選針しない (平編み)。SRパタコンから先読みで届いたパスはキューに残し、ACK も返さないので、
     SRパタコンの送信もそこで止まる。区間の途中で押したときは、その段を編み終えてから止まる。
   ・編み直し: ほどいた段をもう一度編む。一時停止の間に、編み終えた段 (画面に出ている範囲) のどこまで戻すかを選ぶと、
     本体が覚えている選針 (履歴) で その段から元の段まで順に編む。ACK は返さない (SRパタコンには編み終えた段)。
     元の段まで戻ると一時停止に戻り、再開できるようになる (REWIND_AUTO_RESUME = true なら自動で再開)。 */
static const bool     REWIND_AUTO_RESUME = true;  // 元の段まで編み直したら自動でパターン送信を再開する (false = 再開ボタンを待つ。rev.71 で true に)
/* 編み直しのキャリッジの向き (rev.74): 端は決めない。戻す段を決めたら、キャリッジをポイントカムの外に置いて左右どちらへ動かしてもよく
   (音声 36)、キャリッジが進む向きで編み直す (戻した段数によっては元の編み込みと逆向きになるが、選針は向きによらず同じ段の柄になる)。
   編み直しのあとの再開も、キャリッジが進む向きで次のパスを編む。rev.72・73 は Tab5 の「編直し位置」(最後の位置 / 右側 / 左側。
   REWIND_SIDE_DEFAULT・NVS の rside) で端を決められ、右側 / 左側ではその端へ移すトラバースを選針しなかった。
   rev.70・71 は、パスを編んだ向きと違うトラバースでは選針しなかった (REWIND_DIR_CHECK。rev.72 で廃止) */

// ==== 3. 配線 ====================================================================
// キャリッジの配線 (GPIO 番号。-1 = なし)
struct IoPins { int8_t ons, inp, icd, in1, ipc; };
// 機種ごとのピン (M5BUS の同じ位置)。{ 選針 ONS, INP, ICD, IN1, IPC }
//   rev.55: ICD = M5-Bus 10 番 (Core2 G26 / CoreS3 G9)、IPC = 20 番 (Core2 G33 / CoreS3 G1)。
//   IPC を 19 番 (ポート A の SDA) につないだ基板なら、最後の値を Core2 32 / CoreS3 2 にする。
static const IoPins PINS_CORE2         = { 14, 13, 26, 36, 33 };
static const IoPins PINS_CORES3        = { 17, 18,  9,  8,  1 };   // CoreS3 / CoreS3 Lite / CoreS3 SE / StackChan
static const IoPins PINS_CORE2_LEGACY  = { 14, 13, 27, 36, 19 };   // rev.54 までの配置 (BUS_PINS_LEGACY = true)
static const IoPins PINS_CORES3_LEGACY = { 17, 18,  6,  8,  7 };
/* M5Stack Tab5 (rev.68): 背面の M5-Bus (30 ピン) の同じ位置を使う。ONS = 16 番 G6、INP = 15 番 G7、ICD = 10 番 G52、
   IN1 = 4 番 G17、IPC = 20 番 G4 (M5Unified では G17・G52 がポート B、G7・G6 がポート C の名前)。
   Tab5 の 12 番は 3V3、17・18 番は内部 I2C (G31・G32: タッチ・音声・IMU など) なので信号をつながないこと。
   実機の Tab5 で確認済み (2026-12)。Tab5 の M5-Bus の 25・27・29 番は HVIN (外部電源の入力。Core2 の HPWR の位置。
   Core2 と同じく M5STACK-M132 から入れる)、28 番は 5V (EXT_5V_BUS)。 */
static const IoPins PINS_TAB5          = {  6,  7, 52, 17,  4 };
static const IoPins PINS_TAB5_LEGACY   = {  6,  7,  2, 17, 48 };   // rev.54 までの配置の基板 (ICD = 21 番 G2、IPC = 22 番 G48。BUS_PINS_LEGACY = true)
static const int    BOARD_TAB5         = 22;   // m5::board_t::board_M5Tab5 (古い M5GFX にない名前があるので番号で比べる)
static const int    BOARD_TAB5X        = 35;   // board_M5Tab5X (新しい版の Tab5。M5Unified は Tab5 と同じに扱う)
/* Tab5 の M5-Bus の 5V (28 番) は、本体のロードスイッチ U26 (LPW5209AB5F。VIN = SYS_INT5V、EN = EXT5V_EN、
   R83 5.1 kΩ で電流制限は 1.4 A 前後) を通して出る。スイッチは入っている間は双方向なので、28 番に外から来る 5V と
   Tab5 内部の 5V がつながる。切っていれば 28 番からの逆流を止める。
   Core2・CoreS3 (MBUS_5V_INPUT) と同じく M5STACK-M132 のベースから 28 番に 5V が来るので、本体からは出さない (false)。
   インタフェース基板とキャリッジのロジックは M132 の 5V で動く。M132 をつながず Tab5 から 5V を出すときだけ true。
   (rev.68 は true。2026-12 に false にし、実機で安定して動くことを確かめた) */
static const bool   TAB5_EXT5V_OUT     = false;
/* StackChan (K151) のボディに載せた CoreS3 を、新しい M5GFX / M5Unified は board_M5StackChan (= 27) として返す。
   本体は CoreS3 と同じなので同じに扱う。古い M5GFX にはこの名前がないので、番号で比べる (rev.55)。 */
static const int    BOARD_STACKCHAN    = 27;
static const int    BTNBAR_H    = 24;    // CoreS3: 画面の下のこの高さを A・B・C のタッチボタンにする

// ==== 4. 選針エンジン (ce::Engine。仕様書 6.9) ==================================
namespace ce {
static const int MAX_EDGE    = 12;  // 1 パスで記録する IPC の変化の数 (ポイントカム 4 個 + 余裕)
static const int MAX_CUR     = 4;   // 1 パスで記録するカーソル (IN1) の数
static const int MAX_CAM     = 4;   // ポイントカムの最大数
static const int MAX_WIN     = 2;   // 選針区間の最大数 (PC1–PC2 / PC3–PC4)
static const int ROW_BYTES_CE = 30; // 240目 / 8
static const int MIN_SEG     = 2;   // これより短い IPC の H は無視 (ノイズ)
static const int OFF_TOL     = 1;   // 往路と復路のポイントカムの間隔のずれの許容 (目)
static const int SYNC_TOL    = 2;   // 編成中、基準 (IPC の変化・カーソル) と数えた位置の差の許容 (目)
static const int QUEUE_LEN   = 8;   // 先読みキューの長さ (パス)。PREFETCH_DEPTH 以上 (rev.65)
/* 編み直しの履歴 (rev.68): 編み終えたパス (縦2倍の 1 回目・2 回目も別に) を新しいほうからこの数だけ覚える。
   Tab5 の画面に出る段 (1 段が細いときで約 72 段 × 8 パス × 縦2倍) より多くしておく。1 パス 46 バイト程度で、
   PSRAM のある機種は PSRAM に置く。PSRAM がなければ HIST_PASSES_NOPSRAM。 */
static const int HIST_PASSES        = 1536;
static const int HIST_PASSES_NOPSRAM = 96;
}  // namespace ce
static_assert(PREFETCH_DEPTH >= 1 && PREFETCH_DEPTH <= ce::QUEUE_LEN, "PREFETCH_DEPTH は 1..ce::QUEUE_LEN");
static_assert(SEL_ADJ_MAX >= 0 && SEL_ADJ_MAX <= 7, "SEL_ADJ_MAX は 0..7 (IPC の履歴は 8 クロック)");
static_assert(SEL_ADJ_LEFT >= -SEL_ADJ_MAX && SEL_ADJ_LEFT <= SEL_ADJ_MAX &&
              SEL_ADJ_RIGHT >= -SEL_ADJ_MAX && SEL_ADJ_RIGHT <= SEL_ADJ_MAX, "SEL_ADJ_LEFT / RIGHT は ±SEL_ADJ_MAX");

// ==== 5. プロトコル定数 (SRパタコンと一致させること。仕様書 6.2〜6.3) =============
// クライアント → サーバ
static const uint8_t C2S_MODE_ENTER = 0x01; // v1:[01][目数LE][段数LE][keyFlags]
                                            // v2:v1 +[パス数N][パレット 8色×RGB 24byte]
static const uint8_t C2S_ROW_DATA   = 0x02; // v1:[02][段番号LE][keyFlags][ctrl4][dir][目数LE][bits...]
                                            // v2:v1 +[パス番号 1..N][色番号 0..7]
static const uint8_t C2S_STOP       = 0x03; // [03]
static const uint8_t C2S_CALIB      = 0x04; // [04][開始側][フラグ (rev.53)]  空通しを始める (v3)。開始側は rev.74 から読まない (動かした向きで決まる)
static const uint8_t CALIB_IGNORE_CAR = 0x01; // CALIB のフラグ: キャリッジの接続確認を無視して始める (rev.53)
static const uint8_t CALIB_CANCEL_CAR = 0x02; // CALIB のフラグ: 接続確認の問い合わせをやめる (空通しは始めない。rev.53)
static const uint8_t C2S_BYE        = 0x05; // [05]  SRパタコンの「切断」・閉じる。閉じる直前に送る (rev.36)
static const uint8_t C2S_HELLO      = 0x10; // [10]                探索プローブ
// サーバ → クライアント (型タグ bit7 = 1)
static const uint8_t S2C_READY      = 0x81; // [81][ver][先読みの段数 (rev.65)]
static const uint8_t S2C_ACK        = 0x82; // [82][段番号LE]
static const uint8_t S2C_STOPPED    = 0x83; // [83]
static const uint8_t S2C_STATUS     = 0x84; // [84][39byte]   キャリッジの状態 (v3、計 40 バイト、仕様書 6.3.6)
static const uint8_t S2C_BYE        = 0x85; // [85]  切断要求。本体の A+C 長押しで送る。SRパタコンは閉じてパターン表示に戻る (rev.37)
static const uint8_t S2C_NAK        = 0x8f; // [8f][段番号LE][code]
static const uint8_t S2C_INFO       = 0x90; // [90][clientIP4][hostname...]

static const uint8_t PROTO_VER = 3;         // 3 = キャリッジ制御 (CALIB / STATUS)。2 = 多色編み拡張
static const uint8_t PROTO_VER_DISPLAY = 2; // 表示専用 (キャリッジなし) で READY に返す版

// NAK コード
static const uint8_t NAK_ROW_BAD  = 1;      // ROW_DATA 破損 / 範囲外
static const uint8_t NAK_MODE_BAD = 2;      // MODE_ENTER 不正 (パス数が 2 や 9 以上 / 段数がパス数で割り切れない 等)
static const uint8_t NAK_PASS_BAD = 3;      // ROW_DATA のパス番号・色番号が段位置と食い違う
static const uint8_t NAK_UNCAL    = 4;      // 空通しが済んでいない (編み込みに入れない)
static const uint8_t NAK_NO_CAR   = 5;      // キャリッジを確かめられない (CALIB。接続確認を無視するならフラグを付けて送り直す。rev.53)
static const uint8_t NAK_QUEUE_FULL = 6;    // 先読みの段数 (READY [2]) を超えて ROW_DATA が来た (rev.65)
static const uint16_t NAK_NO_ROW  = 0xFFFF; // 段に属さない NAK (MODE_ENTER)

// keyFlags ビット (反転1/左右2/ミラー4/シェブロン8/縦2倍16/横2倍32) ← アプリ本体の割当と一致
static const uint8_t KF_INVERT  = 0x01; // 反転       … ビット列に反映済 (多色では使われない)
static const uint8_t KF_FLIP    = 0x02; // 左右反転   … ビット列に反映済
static const uint8_t KF_MIRROR  = 0x04; // ミラー     … ビット列に反映済
static const uint8_t KF_CHEVRON = 0x08; // シェブロン … ビット列に反映済
static const uint8_t KF_V2      = 0x10; // 縦2倍      … デバイス側でデザイン段を複製
static const uint8_t KF_H2      = 0x20; // 横2倍      … デバイス側で目複製 (表示で 2 倍描画)
static const size_t STATUS_LEN = 40;   // [24..25] キャリッジの針位置 / [26] bit0 = 位置が分かっている (rev.32)
                                       // [27] [28..39] 空通しで検知したカーソル (rev.34)

// ==== 6. 制約とビット並び ========================================================
static const int MAX_STITCH = 240;
static const int MAX_ROW    = 1000;                  // デザイン段の上限 (送出段数は ×N まで)
static const int MAX_PASS   = 8;                     // n色編み = nパス
static const int MAX_COLORS = 8;                     // 色番号 0(地色)..7
static const int ROW_BYTES  = (MAX_STITCH + 7) / 8;  // 1 段の目ビット列の最大バイト数
static const size_t MODE_ENTER_V1_LEN = 6;
static const size_t MODE_ENTER_V2_LEN = 7 + MAX_COLORS * 3;  // = 31
static_assert(ce::ROW_BYTES_CE == ROW_BYTES, "ce::ROW_BYTES_CE は ROW_BYTES と同じにする");

// ---- ビット並び -------------------------------------------------------------
//   bit0 = 左端の目 (目1) / LSB→MSB / 行全体で連続 (ブロック分割しない) / 1 = 選針
//   仕様書 6.4: アプリの kcPackRow は左端 = bit0。U-BOX・PC10 とも同じ向き。
//   (旧版は true = 右端 で、アプリと左右が逆だった。実機で左右が逆に出るなら true にする)
static const bool STITCH_BIT0_AT_RIGHT = false;

// ==== 7. 表示 (LCD 320×240) ======================================================
static const int SCR_W  = 320;
static const int SCR_H  = 240;
static const int HDR_H  = 16;              // 1 行目: タイトル・IP・接続数 (空通しの開始側は rev.74 でやめた)
static const int GD_Y   = HDR_H;           // 案内 (日本語の表示) の上端
static const int PAT_Y  = 160;             // パターン領域の上端 (画面の下 1/3。rev.38)
static const int GD_H   = PAT_Y - 2 - GD_Y; // = 142 (下の 2px は区切り線)
/* 1 マークの大きさ。既定は 2×2 px で、横に 160 マーク (=160目) まで入る。
   これを超えるパターンは全体が入らないので 1×1 px に落として 320 マークまで表示する
   (横2倍は目1つ = 2マーク、縦2倍は 2マーク高)。240目の横2倍 = 480マークだけは 1×1 でも
   入りきらないため、従来どおり右側を切って右端に印を付ける。 */
static const int MARK_PX_BIG = 2;
static const int MARK_PX_MIN = 1;
// 案内領域の右上: 現在パスの糸色パネル (案内領域の中の座標)
static const int SW_X = 214, SW_W = 104;   // 糸色見本 (パス番号を大きく出す。rev.38)
static const int SW_Y = 2,   SW_H = 70;
static const int CH_Y = 76,  CH_H = 18;    // パス順の色チップ

// 色 (RGB565 直値: TFT_* マクロ非依存)
static const uint16_t COL_BG     = 0x0000; // 黒
static const uint16_t COL_CLIP   = 0xFD20; // 橙 (幅が収まらず右側を切った段の右端の印)
static const uint16_t COL_TXT    = 0xFFFF; // 白
static const uint16_t COL_DARK   = 0x18E3; // #1D1D1D (明るい地の上の文字)
static const uint16_t COL_RUN    = 0x07E0; // 緑
static const uint16_t COL_STOP   = 0xFD20; // 橙
static const uint16_t COL_RDY    = 0x07FF; // シアン
static const uint16_t COL_LINE   = 0x7BEF; // グレー
static const uint16_t COL_CUR    = 0xFFE0; // 黄 (現在パスの枠)

// アプリの DEFAULT_PALETTE と同じ既定色 (v1 クライアント時に糸色パネルで使う)
static const uint8_t DEFAULT_PAL[MAX_COLORS][3] = {
  {0xFF,0xFF,0xFF}, {0x00,0x00,0x00}, {0xC0,0x39,0x2B}, {0x2E,0x5F,0xA3},
  {0xE8,0xC1,0x3F}, {0x3B,0x8B,0x5A}, {0x8B,0x5A,0x3B}, {0x9A,0xA3,0xAF},
};

// 暗い糸色の持ち上げ (多色のときだけ。KnitCtrl_M5.ino の liftCh の前の説明を参照)
static const int MIN_LUMA = 56;
static const bool LIFT_ALWAYS = false;     // true = 2色でも暗い糸色を持ち上げる

// ==== 8. M5Stack Tab5 の表示と操作 (1280×720 のタッチ画面。rev.68) ==============
/* 起動時に機種を見て、Tab5 なら大きな画面とタッチの操作、Core2・CoreS3 なら上の 320×240 の表示とボタンにする。
   画面 (横長 1280×720):
     ┌ ヘッダー (T5_HDR_H): 題名・IP・接続数・音量 ─────────────────────────────────────┐
     │ 上段の左 (T5_TOP_W × T5_TOP_H): キャリッジのアニメーション │ 上段の右: 段・パス・   │
     │   または方向表示 (T5_CARRIAGE_ANIM で選ぶ)                 │ 糸色・状態             │
     ├ パターン (次の段を上に、編み終えた段を下へ。編み直しの枠。右へ広い)    │ 進める▲・戻す▼・やめる ┤
     └ ボタン (T5_BTN_H): 停止／再開・空通し・消去・音量−・音量＋・切断 (rev.74) ─────────────┘ */
static const bool     TAB5_FLIP     = false;  // 画面を 180 度回す (取り付けの向きに合わせる。電源ジャックが架台に当たるので本体を逆向きに付け、false にした)
static const bool     TAB5_WIFI_SLEEP = false; // Tab5 の WiFi (ESP32-C6・ESP-Hosted) の省電力。false = 使わない (接続の受け付けを遅らせない)
/* 上段の左に出すもの: true = キャリッジの表示 (ベッド・選針区間・ポイントカム・カーソルとキャリッジの絵。絵は止まっていればいる側の端、
   動いていれば中央に置き、向きは矢印で出す。rev.71 から絵の位置のアニメーションはしない。動かす向きの文言は矢印の上) /
   false = 方向表示 (大きな矢印と「右から左へ動かす」などの文言) */
static const bool     T5_CARRIAGE_ANIM = true;
static const int      T5_W = 1280, T5_H = 720;
static const int      T5_HDR_H      = 44;     // ヘッダー
static const int      T5_TOP_Y      = T5_HDR_H;                       // 上段の上端
static const int      T5_TOP_H      = 160;    // 上段の高さ
static const int      T5_TOP_W      = 744;    // 上段の左 (アニメーションか方向表示) の幅
static const int      T5_INF_X      = 760, T5_INF_W = T5_W - 8 - 760; // 上段の右: 段・パス・状態 (= 512)
static const int      T5_MID_Y      = T5_TOP_Y + T5_TOP_H + 6;        // = 210 パターンの上端
static const int      T5_BTN_H      = 72;     // 下のボタン
static const int      T5_BTN_Y      = T5_H - T5_BTN_H;                // = 648
static const int      T5_MID_H      = T5_BTN_Y - 6 - T5_MID_Y;        // = 432 パターンの高さ
static const int      T5_REW_W      = 120, T5_REW_X = T5_W - 8 - 120; // 編み直しのボタン (右端に縦に 3 つ。x = 1152)
static const int      T5_PAT_X      = 8,   T5_PAT_W = T5_REW_X - 8 - 8; // パターン (= 1136)
/* パターンの並び (rev.69): true = 最新の段 (次に編む段) をいちばん上にして、編み終えた段を下へ流す (編み機の編み地と同じ向き。
   編み直しのボタンは上から 進める▲・戻す▼・やめる) / false = rev.68 と同じく次に編む段をいちばん下にして、編み終えた段を上へ積む
   (上から 戻す▲・進める▼・やめる) */
static const bool     T5_PAT_NEWEST_TOP = true;
static const int      T5_PAT_PAD    = 6;      // T5_PAT_NEWEST_TOP のときのパターンの上の余白 (次の段の黄色の枠・編み直しの枠を収める)
static const int      T5_MARK_MAX   = 16;     // パターンの 1 マークの最大 (px)。小さいほど多くの段が出る (16 で 26 段。rev.68 の下から積む並びは 27 段)
static const int      T5_ROW_MIN    = 6;      // 1 段の帯の最低の高さ (px)。これより細いマークでも段はこの高さで描く
static const uint32_t T5_ANIM_MS    = 33;     // キャリッジのアニメーションの間隔 (約 30 コマ/秒)
static const uint32_t T5_GLIDE_MS   = 280;    // (rev.70 まで) キャリッジの絵が新しい位置へ移る時間。rev.71 から絵は動かさない
static const uint32_t T5_REST_MS    = 1000;   // キャリッジが止まってからこの時間たったら、キャリッジの絵をいる側の端に置く (rev.71。それまでは移動中)
static const uint32_t T5_HOLD_MS    = 2000;   // 長押しのボタン (消去・切断) を押し続ける時間
static const uint32_t T5_BOOT_HOLD_MS = 1500; // 起動時に画面を押し続けると WiFi 設定ポータル
// Tab5 の色 (SRパタコンの編み機コントロールのキャリッジ表示に合わせる)
static const uint16_t T5_COL_PANEL  = 0x10C4; // #151B24 パネルの地
static const uint16_t T5_COL_BED    = 0x2988; // #2A3240 ベッド
static const uint16_t T5_COL_BEDLN  = 0x3A0A; // #3A4352 ベッドの縁
static const uint16_t T5_COL_TICK   = 0x4A8C; // #4A5262 目盛り
static const uint16_t T5_COL_CAM    = 0xF524; // #F5A623 ポイントカム・選針区間
static const uint16_t T5_COL_WIN    = 0x62A6; // 選針区間の塗り (#F5A623 を地に 30% 混ぜた色)
static const uint16_t T5_COL_CURSOR = 0x6E3F; // #6CC4FF カーソル・空通し中
static const uint16_t T5_COL_MOVE   = 0x4E91; // #4FD18B 移動中
static const uint16_t T5_COL_CARR   = 0x3A0A; // #3B4252 キャリッジ
static const uint16_t T5_COL_SUB    = 0x8C94; // #8B93A1 説明の文字
static const uint16_t T5_COL_BTN    = 0x2146; // #232833 ボタン
static const uint16_t T5_COL_BTNON  = 0x3A0A; // 押している間のボタン
static const uint16_t T5_COL_OFF    = 0x424A; // 押せないボタンの文字
static const uint16_t T5_COL_REW    = 0xF81F; // 編み直しの枠 (マゼンタ)
// 空通し位置・編直し位置の色 (SIDE_COL。左側 = 水色、右側 = 橙) は、どちらのボタンもなくした rev.74 で使わなくなった
static const uint16_t T5_COL_PAUSE  = 0xFD20; // 一時停止 (橙)
static const uint16_t T5_COL_HDR    = 0x1906; // #1D2330 ヘッダー
static const uint16_t T5_COL_PATBG  = 0x6B4D; // #6A6A6A パターンの段の地 (白と黒の糸色がどちらも見える灰色)
