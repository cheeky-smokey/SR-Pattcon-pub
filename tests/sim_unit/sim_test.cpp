// キャリッジシミュレータ (SRCarriageSim.ino) の単体試験。スケッチを build/sketch.inc として読み込み、
// 仮想の µs 時計・ピン・シリアル・EEPROM で動かす (tests/run_all.sh が g++ でビルドする)
#include "Arduino.h"
#include "EEPROM.h"
uint8_t g_pin[32]; uint32_t g_us=0; int g_ins=1; SerialT Serial; EEPROMT EEPROM;
#include "sketch.inc"
#include <cassert>
#include <iostream>
static int fails=0, n=0;
#define CHECK(c,msg) do{ n++; if(!(c)){ fails++; std::cout<<"NG: "<<(msg)<<"\n"; } else std::cout<<"ok: "<<(msg)<<"\n"; }while(0)
static void cmd(const char* s){ for(const char* p=s;*p;p++) Serial.in.push_back(*p); Serial.in.push_back('\n'); }
// 模擬コントローラ (1118c): EC1 と同じく、OPC が H の間だけ柄を出し (L の間は INS H)、lead 目先の針の柄を出す
// (EC1: 左行き 1・右行き 0)。柄は OPC↑ から走行順に数えた目 k (0 = 入口側の針) が偶数のとき選針 (INS L)。
// ec1 = false なら INS はいつも H
static bool ec1 = false; static int leadL = 1, leadR = 0;
static uint8_t lastOnp = 0; static bool prevOpc = false; static int bitIdx = 0;
static void ctrl(){
  if (g_pin[6] && !lastOnp) {                     // ONP↑
    bool opc = g_pin[8] == 1;
    if (opc && !prevOpc) bitIdx = 0;              // 入口側の針
    g_ins = 1;
    if (ec1 && opc) { int lead = g_pin[5] ? leadL : leadR; g_ins = ((bitIdx + lead) % 2 == 0) ? 0 : 1; bitIdx++; }   // OCD H = 左行き
    prevOpc = opc;
  }
  lastOnp = g_pin[6];
}
// 区間 L30〜R30 (60 目) で、キャリシムの sellag s・模擬コントローラの先行 lam のときの @ROW の bits。
// 走行順の目 m に記録するのは m + s のクロックの INS (= 柄の m + s + lam 目)。そのクロックが OPC の H (0〜58) でなければ '_'
static std::string expect(int dir, int s, int lam){
  std::string r;
  for (int i = 0; i < 60; i++) { int m = dir > 0 ? i : 59 - i, c = m + s;
    r += (c < 0 || c > 58) ? '_' : ((c + lam) % 2 == 0 ? '1' : '0'); }
  return r;
}
static void run(uint32_t ms){ uint32_t end=g_us+ms*1000; while(g_us<end){ g_us+=20; loop(); ctrl(); } }
static std::string lastBits(){ auto p = Serial.out.rfind("@ROW"); auto b = Serial.out.find("bits=", p) + 5; return Serial.out.substr(b, Serial.out.find('\n', b) - b); }
static bool has(const char* s){ return Serial.out.find(s)!=std::string::npos; }
// 待機の出力: ONP=D6 H, ON1=D9 H, OCD=D5 L, OPC=D8 L
static bool idleRight(){ return g_pin[6]==1 && g_pin[9]==1 && g_pin[5]==0 && g_pin[8]==0; }
int main(){
  memset(EEPROM.m,0xFF,sizeof EEPROM.m);
  setup();
  CHECK(idleRight(), "起動直後 ONP H・ON1 H・OCD L・OPC L");
  Serial.out.clear(); cmd("speed 2000"); cmd("l"); run(1500);
  CHECK(has("@IDLE side=L"), "左行きのあと side=L");
  CHECK(g_pin[5]==1, "左行きのあと OCD H");
  CHECK(g_pin[6]==0, "最初のパスのあと待機の ONP は L");
  Serial.out.clear(); cmd("home"); run(5);
  CHECK(idleRight(), "home のあと ONP H・ON1 H・OCD L・OPC L");
  CHECK(has("@IDLE side=R") && has("右端に戻しました"), "home は @IDLE side=R を返す");
  CHECK(!has("@CLEAR"), "home は履歴を消さない");
  Serial.out.clear(); cmd("hist 8"); run(5);
  CHECK(has("@ROW n=1"), "home のあとも履歴が残る");
  Serial.out.clear(); cmd("p"); run(1500);
  CHECK(has("@PASS") && has("dir=L") && has("@IDLE side=L"), "home のあとの p は左行き (右端から)");
  CHECK(!has("右端から右行き") , "注意なし");
  // 走行中の home
  Serial.out.clear(); cmd("speed 10"); cmd("r"); run(300);
  CHECK(busy(), "走行中");
  cmd("home"); run(5);
  CHECK(!busy() && has("@ABORT") && idleRight() && has("@IDLE side=R"), "走行中の home は中断して右端の待機");
  // init
  Serial.out.clear(); cmd("speed 2000"); cmd("l"); run(1500);
  CHECK(g_pin[5]==1, "左行きのあと OCD H (2)");
  Serial.out.clear(); cmd("init"); run(5);
  CHECK(idleRight() && has("@CLEAR") && has("@IDLE side=R") && has("最初からやり直します"), "init は右端・OCD L・ONP/ON1 H・@CLEAR");
  Serial.out.clear(); cmd("p"); run(1500);
  CHECK(has("@ROW n=1 dir=L"), "init のあと段番号 1 から、左行き");
  // home L・init L (1205): 左端に置く。出力は home と同じ (OCD は右行きのレベル)、次の p は右行き
  Serial.out.clear(); cmd("speed 2000"); cmd("home L"); run(5);
  CHECK(idleRight() && has("@IDLE side=L") && has("左端に置きました") && !has("@CLEAR"), "home L は左端・OCD L・ONP/ON1 H・OPC L、履歴は残す");
  Serial.out.clear(); cmd("p"); run(1500);
  CHECK(has("dir=R") && has("@IDLE side=R") && !has("左端から左行き"), "home L のあとの p は右行き (左端から)");
  Serial.out.clear(); cmd("speed 10"); cmd("l"); run(300);
  cmd("home l"); run(5);
  CHECK(!busy() && has("@ABORT") && idleRight() && has("@IDLE side=L"), "走行中の home l (小文字) も中断して左端の待機");
  Serial.out.clear(); cmd("speed 2000"); cmd("init L"); run(5);
  CHECK(idleRight() && has("@CLEAR") && has("@IDLE side=L") && has("最初からやり直します") && has("キャリッジは左端"), "init L は左端・@CLEAR");
  Serial.out.clear(); cmd("p"); run(1500);
  CHECK(has("@ROW n=1 dir=R"), "init L のあと段番号 1 から、右行き");
  Serial.out.clear(); cmd("home X"); run(5);
  CHECK(has("home [R|L]") && has("@IDLE side=R") == false, "home の引数が R・L 以外なら使い方を返して動かない");
  cmd("home R"); run(5);
  CHECK(idleRight(), "home R は右端");
  // pol ocd 1 のとき home は右行きのレベル H
  cmd("pol ocd 1"); cmd("home"); run(5);
  CHECK(g_pin[5]==1 && g_pin[6]==1 && g_pin[9]==1 && g_pin[8]==0, "pol ocd 1 では home の OCD は右行きのレベル H");
  cmd("pol ocd 0"); cmd("home"); run(5);
  // 読まない目は '_' (1117)。sellag 0 なら出口側のポイントカムの針 (既定の左行き −1 では入口側。下の 1118c の試験)
  { cmd("init"); cmd("speed 2000"); cmd("sellag 0"); run(5); Serial.out.clear(); cmd("p"); run(1500);
    auto p = Serial.out.find("@ROW"); auto b = Serial.out.find("bits=", p) + 5; std::string bits = Serial.out.substr(b, Serial.out.find('\n', b) - b);
    CHECK(bits.size() == 60 && bits[0] == '_' && bits[59] != '_' && bits.find('_', 1) == std::string::npos, "左行きの @ROW は左端 (出口) だけ '_': " + bits);
    CHECK(has("|_"), "人向けの行も左端が '_'");
    Serial.out.clear(); cmd("p"); run(1500);
    p = Serial.out.find("@ROW"); b = Serial.out.find("bits=", p) + 5; bits = Serial.out.substr(b, Serial.out.find('\n', b) - b);
    CHECK(bits[59] == '_' && bits[0] != '_', "右行きの @ROW は右端 (出口) だけ '_'");
    cmd("cam L40 L10 R10 R40"); Serial.out.clear(); cmd("p"); run(1500);
    p = Serial.out.find("@ROW"); b = Serial.out.find("bits=", p) + 5; bits = Serial.out.substr(b, Serial.out.find('\n', b) - b);
    int n_ = 0; for (char ch : bits) n_ += ch == '_';
    CHECK(n_ == 2, "2 区間では区間ごとの出口の 2 目が '_': " + bits);
  }
  // 選針の遅れ sellag (1118、1118c で負 = 先行): EC1 は左行きのとき 1 目先の針の柄を出す。既定 −1 0 で柄が区間どおりに記録される
  { cmd("cam L30 R30"); cmd("default"); cmd("init"); cmd("speed 2000"); run(5);
    Serial.out.clear(); cmd("cfg"); run(5);
    CHECK(has("sellagl=-1 sellagr=0") && has("選針の遅れ 左行き -1・右行き 0クロック"), "既定の sellag は左行き −1 (先行)・右行き 0 (EC1。@CFG と人向けの行)");
    ec1 = true; leadL = 1; leadR = 0;
    Serial.out.clear(); cmd("p"); run(1500);                       // 右端から左行き: 入口 R30、出口 L30
    std::string b = lastBits();
    CHECK(b == expect(-1, -1, 1) && b[59] == '_' && b[0] != '_', "既定・左行き (EC1 は 1 目先行): 柄どおり、入口側の針 (R30) が '_'、L30 も記録: " + b);
    Serial.out.clear(); cmd("p"); run(1500);                       // 右行き: 入口 L30、出口 R30
    b = lastBits();
    CHECK(b == expect(1, 0, 0) && b[59] == '_', "既定・右行き (ずれなし): 柄どおり、出口側の針 (R30) が '_': " + b);
    CHECK(has("選針 30"), "右行きの選針は 30 目 (59 目のうち偶数番目)");
    cmd("sellag 0"); Serial.out.clear(); cmd("p"); run(1500);       // 1117 と同じ記録: 左行きの柄が 1 目右へずれる
    b = lastBits();
    CHECK(b == expect(-1, 0, 1) && b != expect(-1, -1, 1) && b[0] == '_', "sellag 0・左行き: 柄が 1 目ずれる (1117 と同じ。出口側の針が '_'): " + b);
    cmd("sellag 1"); Serial.out.clear(); cmd("p"); run(1500); b = lastBits();   // 右行き・遅れ 1: 柄がずれる
    CHECK(b == expect(1, 1, 0) && b.substr(58) == "__", "sellag 1・右行き (遅れ): 柄がずれ、出口側の 2 目が '_': " + b);
    Serial.out.clear(); cmd("p"); run(1500); b = lastBits();        // 左行き・遅れ 1: 1118b と同じく 2 目ずれる
    CHECK(b == expect(-1, 1, 1), "sellag 1・左行き: EC1 (先行 1) とは 2 目ずれる (1118b の既定と同じ): " + b);
    leadL = 0; leadR = 1; cmd("sellag 0 -1");                      // 向きごと: 右行きだけ先行するコントローラ
    Serial.out.clear(); cmd("cfg"); run(5);
    CHECK(has("sellagl=0 sellagr=-1"), "sellag 0 -1 で左行き 0・右行き −1");
    Serial.out.clear(); cmd("p"); run(1500); b = lastBits();
    CHECK(b == expect(1, -1, 1) && b[0] == '_', "sellag 0 -1・右行き (先行 1): 柄どおり、入口側の針 (L30) が '_': " + b);
    Serial.out.clear(); cmd("p"); run(1500); b = lastBits();
    CHECK(b == expect(-1, 0, 0) && b[0] == '_', "sellag 0 -1・左行き (ずれなし): 柄どおり: " + b);
    Serial.out.clear(); cmd("sellag 5"); cmd("sellag -5"); run(5);
    CHECK(has("sellag -4..4"), "sellag 5 / -5 は受け付けない");
    Serial.out.clear(); cmd("sellag 1 5"); cmd("cfg"); run(5);
    CHECK(has("sellag -4..4") && has("sellagl=0 sellagr=-1"), "sellag 1 5 は受け付けず、値を変えない");
    cmd("sellag -2 3"); cmd("save"); cmd("sellag 0"); cmd("load"); Serial.out.clear(); cmd("cfg"); run(5);
    CHECK(has("sellagl=-2 sellagr=3"), "向きごとの sellag (負を含む) は save / load で戻る");
    cmd("default"); Serial.out.clear(); cmd("cfg"); run(5);
    CHECK(has("sellagl=-1 sellagr=0"), "default で sellag は左行き −1・右行き 0 に戻る");
    ec1 = false; leadL = 1; leadR = 0; g_ins = 1;
  }
  Serial.out.clear(); cmd("help"); run(5);
  CHECK(has(" home ") && has(" init "), "help に home と init");
  CHECK(has(" home [R|L]") && has(" init [R|L]"), "help に home [R|L] と init [R|L] (1205)");
  CHECK(has(" sellag N "), "help に sellag");
  std::cout<<(n-fails)<<"/"<<n<<" passed\n"; return fails?1:0;
}
