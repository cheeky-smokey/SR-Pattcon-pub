// M5キャリコン (dev 0) とキャリシム (dev 1) を、インタフェース基板と同じ配線・共通の仮想時計でつなぐ
// 標準入力 / 出力でブリッジ (Node) と話す:
//   入力: C n / D n / B n hex / P n (WebSocket の接続・切断・受信・pong)、SIM 行 (キャリシムのシリアルへ)、M5 行、
//         PIN d p (dev d の入力 p の線のレベルを読む。rev.67)、TOUCH x y / TOUCH -1 (Tab5 の画面を押す・離す。rev.68)、
//         SHOT ファイル (M5 の画面の図形と文字を JSON へ。tests/host/shot.py で PNG にする。rev.68)、QUIT
//   環境変数 HOST_BOARD=tab5 で M5 を Tab5 として動かす (画面 1280×720・タッチ、背面の M5-Bus のピン。rev.68)
//   出力: S n hex / G n / X n (送信・ping・切断)、Y 行 (キャリシムのシリアル)、M 行 (M5 のシリアル)、L 行 (LCD)、
//         V d p レベル (PIN の答え)
#include <dlfcn.h>
#include <fcntl.h>
#include <unistd.h>
#include <time.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>
#include <stdlib.h>
#include <string>
#include <deque>
#include <vector>
#include <map>
extern "C" {
static uint64_t g_now = 0;
struct Dev { int mode[64]; int latch[64]; int lvl[64]; void (*isr[64])(); int isrMode[64]; std::string rx, txLine; void (*setup)(); void (*loop)(); bool ready = false; };
static Dev D[2];
static const int M5 = 0, SIM = 1;
// 配線: キャリシムの出力 → M5 の入力 (レベル変換は非反転、つながっていないときは 10 kΩ で H)
//   Core2: ONP D6 → INP G13、OCD D5 → ICD G26、ON1 D9 → IN1 G36、OPC D8 → IPC G33。M5 の ONS G14 → キャリシムの INS D7
//   Tab5 (HOST_BOARD=tab5): INP G7、ICD G52、IN1 G17、IPC G4、ONS G6 (M5-Bus の同じ位置。rev.68)
static int g_board = 0;                     // 0 = Core2 / 1 = Tab5
static int M5IN[4][2] = { { 6, 13 }, { 5, 26 }, { 9, 36 }, { 8, 33 } };   // { キャリシムの出力, M5 の入力 }
static int M5ONS = 14;
static int srcOf(int dev, int pin, int* sdev) {
  if (dev == M5) { *sdev = SIM; for (auto& e : M5IN) if (e[1] == pin) return e[0]; }
  else { *sdev = M5; if (pin == 7) return M5ONS; }
  return -1;
}
static int g_carOff = 0;   // 1 = ケーブルを抜いた (M5 の入力は全部 H、INS も H)
static int wireLevel(int dev, int pin) {
  int sd, sp = srcOf(dev, pin, &sd);
  if (sp >= 0) { if (g_carOff) return 1; return D[sd].mode[sp] == 0x03 ? D[sd].latch[sp] : 1; }
  if (dev == SIM && (pin == 2 || pin == 3)) return 1;     // ボタン (押さない)
  return D[dev].mode[pin] == 0x03 ? D[dev].latch[pin] : 0;
}
static int g_isrDepth = 0;
static void refresh(int dev, int pin) {   // 入力のレベルが変わったら割り込みを呼ぶ
  int nv = wireLevel(dev, pin), ov = D[dev].lvl[pin];
  D[dev].lvl[pin] = nv;
  if (nv == ov || !D[dev].isr[pin]) return;
  int m = D[dev].isrMode[pin];
  if ((m == 1 && nv) || (m == 2 && !nv) || m == 3) { g_isrDepth++; D[dev].isr[pin](); g_isrDepth--; }
}
static void propagate(int dev, int pin) {   // dev の pin を変えた → 相手の入力を更新
  if (dev == SIM) { for (auto& e : M5IN) if (e[0] == pin) refresh(M5, e[1]); }
  else if (pin == M5ONS) refresh(SIM, 7);
}
static int g_touch = 0, g_tx = 0, g_ty = 0;   // Tab5 のタッチ (TOUCH)
int host_touch(int* x, int* y) { *x = g_tx; *y = g_ty; return g_touch; }
int host_board(void) { return g_board; }
uint32_t host_micros(void) { return (uint32_t)g_now; }
static int g_delayDepth = 0;
static void stepOther(int dev) { int o = 1 - dev; if (D[o].ready && g_delayDepth == 1) D[o].loop(); }
void host_delay_us(int dev, uint32_t us) {
  uint64_t t = g_now + us; g_delayDepth++;
  while (g_now < t) { g_now += 10; stepOther(dev); }
  g_delayDepth--;
}
void host_pin_mode(int dev, int pin, int mode) { if (pin < 0 || pin >= 64) return; D[dev].mode[pin] = mode; propagate(dev, pin); refresh(dev, pin); }
void host_pin_write(int dev, int pin, int v) { if (pin < 0 || pin >= 64) return; v = v ? 1 : 0; if (D[dev].latch[pin] == v) return; D[dev].latch[pin] = v; propagate(dev, pin); }
int host_pin_read(int dev, int pin) { if (pin < 0 || pin >= 64) return 0; return wireLevel(dev, pin); }
void host_attach_isr(int dev, int pin, void (*fn)(void), int mode) { if (pin < 0 || pin >= 64) return; D[dev].isr[pin] = fn; D[dev].isrMode[pin] = mode; D[dev].lvl[pin] = wireLevel(dev, pin); }
static void outLine(char tag, const std::string& s) { printf("%c %s\n", tag, s.c_str()); fflush(stdout); }
void host_serial_write(int dev, const char* s, size_t n) {
  for (size_t i = 0; i < n; i++) { char c = s[i]; if (c == '\r') continue; if (c == '\n') { outLine(dev == SIM ? 'Y' : 'M', D[dev].txLine); D[dev].txLine.clear(); } else D[dev].txLine += c; }
}
int host_serial_avail(int dev) { return (int)D[dev].rx.size(); }
int host_serial_read(int dev) { if (D[dev].rx.empty()) return -1; int c = (unsigned char)D[dev].rx[0]; D[dev].rx.erase(0, 1); return c; }
struct WsEv { uint8_t num; int type; std::vector<uint8_t> d; };
static std::deque<WsEv> g_ws;
int host_ws_poll(uint8_t* num, int* type, uint8_t* buf, size_t cap, size_t* len) {
  if (g_ws.empty()) return 0;
  WsEv e = g_ws.front(); g_ws.pop_front();
  *num = e.num; *type = e.type; *len = std::min(cap, e.d.size()); memcpy(buf, e.d.data(), *len); return 1;
}
static std::string hex(const uint8_t* d, size_t n) { static const char* h = "0123456789abcdef"; std::string s; for (size_t i = 0; i < n; i++) { s += h[d[i] >> 4]; s += h[d[i] & 15]; } return s; }
void host_ws_send(uint8_t num, const uint8_t* d, size_t n) { printf("S %u %s\n", num, hex(d, n).c_str()); fflush(stdout); }
void host_ws_ping(uint8_t num) { printf("G %u\n", num); fflush(stdout); }
void host_ws_disconnect(uint8_t num) { printf("X %u\n", num); fflush(stdout); }
// LCD: キャンバスごとに (x,y) → 文字。push のときに変わっていれば 1 行で出す
static std::map<int, std::map<std::pair<int, int>, std::string>> g_lcd;
static std::map<int, std::string> g_lcdLast;
void host_lcd_push(int c);
void host_lcd_text(int c, int x, int y, const char* s) { g_lcd[c][{ y, x }] = s; if (c == 0) host_lcd_push(0); }
void host_lcd_clear(int c, int x, int y, int w, int h) { auto& m = g_lcd[c]; for (auto it = m.begin(); it != m.end();) { int yy = it->first.first, xx = it->first.second; if (xx >= x && xx < x + w && yy >= y && yy < y + h) it = m.erase(it); else ++it; } }
void host_lcd_push(int c) { std::string s; for (auto& e : g_lcd[c]) { if (!s.empty()) s += " | "; s += e.second; } if (s != g_lcdLast[c]) { g_lcdLast[c] = s; outLine('L', std::to_string(c) + " " + s); } }
}
static std::vector<uint8_t> unhex(const char* s) { std::vector<uint8_t> v; while (s[0] && s[1]) { auto hv = [](char c) { return c <= '9' ? c - '0' : (c | 32) - 'a' + 10; }; v.push_back((uint8_t)(hv(s[0]) * 16 + hv(s[1]))); s += 2; } return v; }
static std::string g_in;
static void (*g_shot)(const char*) = nullptr;   // m5.so の dev_shot (SHOT)
static double g_speed = 1.0;   // 仮想時間 / 実時間
static bool handleLine(const std::string& l) {
  if (l == "QUIT") return false;
  if (l.rfind("SIM ", 0) == 0) { D[SIM].rx += l.substr(4) + "\n"; return true; }
  if (l.rfind("M5 ", 0) == 0) { D[M5].rx += l.substr(3) + "\n"; return true; }
  if (l.rfind("SPEED ", 0) == 0) { g_speed = atof(l.c_str() + 6); return true; }
  if (l.rfind("CAR ", 0) == 0) { g_carOff = l[4] == '0'; for (auto& e : M5IN) refresh(M5, e[1]); refresh(SIM, 7); return true; }
  if (l.rfind("TOUCH ", 0) == 0) { int x = -1, y = -1; sscanf(l.c_str() + 6, "%d %d", &x, &y); g_touch = x >= 0; if (x >= 0) { g_tx = x; g_ty = y; } return true; }
  if (l.rfind("PIN ", 0) == 0) { int d = 0, p = 0; sscanf(l.c_str() + 4, "%d %d", &d, &p); d = d ? 1 : 0; printf("V %d %d %d\n", d, p, (p >= 0 && p < 64) ? wireLevel(d, p) : -1); fflush(stdout); return true; }
  if (l.rfind("SHOT ", 0) == 0) { if (g_shot) g_shot(l.c_str() + 5); printf("H %s\n", l.c_str() + 5); fflush(stdout); return true; }
  if (l == "TIME") { printf("T %llu\n", (unsigned long long)g_now); fflush(stdout); return true; }
  char t = l[0]; unsigned n = 0; char hx[70000] = { 0 };
  if (sscanf(l.c_str() + 1, "%u %69999s", &n, hx) >= 1) {
    if (t == 'C') g_ws.push_back({ (uint8_t)n, 2, {} });
    else if (t == 'D') g_ws.push_back({ (uint8_t)n, 1, {} });
    else if (t == 'P') g_ws.push_back({ (uint8_t)n, 10, {} });
    else if (t == 'B') g_ws.push_back({ (uint8_t)n, 4, unhex(hx) });
  }
  return true;
}
static bool pollStdin() {
  char b[65536]; ssize_t r;
  while ((r = read(0, b, sizeof b)) > 0) g_in.append(b, r);
  if (r == 0) return false;
  size_t p;
  while ((p = g_in.find('\n')) != std::string::npos) { std::string l = g_in.substr(0, p); g_in.erase(0, p + 1); if (!handleLine(l)) return false; }
  return true;
}
static double realNow() { timespec ts; clock_gettime(CLOCK_MONOTONIC, &ts); return ts.tv_sec + ts.tv_nsec * 1e-9; }
int main(int argc, char** argv) {
  if (argc < 3) { fprintf(stderr, "usage: host m5.so sim.so [speed]\n"); return 1; }
  if (argc > 3) g_speed = atof(argv[3]);
  fcntl(0, F_SETFL, fcntl(0, F_GETFL) | O_NONBLOCK);
  const char* hb = getenv("HOST_BOARD");
  if (hb && !strcmp(hb, "tab5")) {           // Tab5: 背面の M5-Bus の同じ位置 (config.h の PINS_TAB5)
    g_board = 1;
    int t[4][2] = { { 6, 7 }, { 5, 52 }, { 9, 17 }, { 8, 4 } };
    memcpy(M5IN, t, sizeof t); M5ONS = 6;
  }
  const char* so[2] = { argv[1], argv[2] };
  for (int d = 0; d < 2; d++) {
    void* h = dlopen(so[d], RTLD_NOW | RTLD_LOCAL);
    if (!h) { fprintf(stderr, "dlopen %s: %s\n", so[d], dlerror()); return 1; }
    D[d].setup = (void (*)())dlsym(h, "dev_setup"); D[d].loop = (void (*)())dlsym(h, "dev_loop");
    if (d == M5) g_shot = (void (*)(const char*))dlsym(h, "dev_shot");
  }
  D[SIM].setup(); D[SIM].ready = true;
  D[M5].setup(); D[M5].ready = true;
  double r0 = realNow(); uint64_t v0 = g_now; uint32_t k = 0;
  while (true) {
    g_now += 10;
    D[SIM].loop();
    D[M5].loop();
    if (++k % 100 == 0) {   // 1 ms ごと
      if (!pollStdin()) break;
      double ahead = (g_now - v0) * 1e-6 / g_speed - (realNow() - r0);
      if (ahead > 0.002) { struct timespec ts = { 0, (long)(ahead * 1e9) }; nanosleep(&ts, nullptr); }
    }
  }
  return 0;
}
