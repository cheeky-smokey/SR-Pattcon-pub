// M5Unified の代わり (Core2 として動かす。環境変数 HOST_BOARD=tab5 なら Tab5 = 1280×720 のタッチ画面)。LCD は書いた文字を host へ渡す
#pragma once
#include <Arduino.h>
#include <functional>
#include <stdarg.h>
#include <vector>
namespace m5 {
enum class board_t : int { board_unknown = 0, board_M5Stack = 1, board_M5StackCore2 = 2, board_M5StackCoreS3 = 10, board_M5StackCoreS3SE = 17, board_M5Tab5 = 22 };
enum class pin_name_t : int { sd_spi_sclk, sd_spi_miso, sd_spi_mosi, sd_spi_cs };
struct Button_Class {
  bool pa = false, pb = false;  // 押下の状態 (試験からは押さない)
  bool isPressed() const { return false; }
  bool isReleased() const { return true; }
  bool wasPressed() const { return false; }
  bool wasReleased() const { return false; }
  bool wasClicked() const { return false; }
  bool pressedFor(uint32_t) const { return false; }
  bool wasReleaseFor(uint32_t) const { return false; }
  bool wasHold() const { return false; }
};
struct Speaker_Class {
  bool begin() { return true; }
  void setVolume(uint8_t) {}
  bool tone(float, uint32_t = 0, int = -1, bool = true) { return true; }
  bool playWav(const uint8_t*, size_t, uint32_t = 1, int = -1, bool = false) { return true; }
  bool isPlaying(int = -1) const { return false; }
  void stop(int = -1) {}
};
// タッチ (Tab5)。host の TOUCH x y / TOUCH -1 で押す・離す。M5Unified と同じく押した・押している・離したを返す
struct touch_detail_t {
  int16_t x = 0, y = 0; uint8_t st = 0;   // st: 0 なし / 1 押した / 2 押している / 3 離した
  bool wasPressed() const { return st == 1; }
  bool isPressed() const { return st == 1 || st == 2; }
  bool wasReleased() const { return st == 3; }
  bool wasClicked() const { return st == 3; }
  bool isReleased() const { return st == 0 || st == 3; }
};
struct Touch_Class {
  touch_detail_t d; bool prev = false;
  void update() {
    int x = 0, y = 0, p = host_touch(&x, &y);
    if (p) { d.st = prev ? 2 : 1; d.x = (int16_t)x; d.y = (int16_t)y; }
    else d.st = prev ? 3 : 0;
    prev = p != 0;
  }
  uint8_t getCount() const { return d.st ? 1 : 0; }
  bool isEnabled() const { return true; }
  const touch_detail_t& getDetail(size_t = 0) const { return d; }
};
struct Power_Class {
  bool setExtOutput(bool, int = 0xFF) { return true; }
};
}
namespace fonts { struct Font { int id; }; static const Font efontJA_16 = { 16 }, efontJA_24 = { 24 }, Font0 = { 0 }, Font2 = { 2 }; }
namespace lgfx { struct IFont {}; }
/* 画面の記録 (rev.68): 描いた図形と文字を覚えておき、host の SHOT で JSON に書き出す (tests/host/shot.py が PNG にする)。
   キャンバスは fillSprite で消え、pushSprite で置いた場所に重ねる。Display は fillScreen で消える */
struct HostOp { char k; int x, y, w, h, x2, y2, r; uint32_t c; int fid; float ts; std::string t; };
class HostGfx;
std::vector<HostGfx*>& host_gfx_list();
class HostGfx {
 public:
  int id; int cx = 0, cy = 0, ts = 1, fid = 0, w = 320, h = 240, rot = 0;
  float tsf = 1; uint32_t tcol = 0xFFFF; int px = 0, py = 0; bool pushed = false; uint32_t pushSeq = 0;
  std::vector<HostOp> ops;
  explicit HostGfx(int i) : id(i) { host_gfx_list().push_back(this); }
  void rec(char k, int x, int y, int ww, int hh, uint32_t c, int x2 = 0, int y2 = 0, int r = 0) {
    if (ops.size() < 20000) ops.push_back(HostOp{ k, x, y, ww, hh, x2, y2, r, c, fid, tsf, std::string() });
  }
  int width() const { return (rot & 1) ? h : w; }
  int height() const { return (rot & 1) ? w : h; }
  void setRotation(int r) { rot = r & 3; }
  int getRotation() const { return rot; }
  void setFont(const fonts::Font* f) { fid = f ? f->id : 0; }
  void setTextSize(float s) { ts = (int)s; if (ts < 1) ts = 1; tsf = s; }
  void setTextColor(uint32_t c, uint32_t = 0) { tcol = c; }
  void setTextDatum(int) {}
  void setTextWrap(bool, bool = false) {}
  void setCursor(int x, int y) { cx = x; cy = y; }
  int getCursorX() const { return cx; }
  int getCursorY() const { return cy; }
  int textWidth(const char* s) const {   // ASCII 8px・それ以外 (UTF-8 の 1 文字) 16px × 倍率 (efontJA_16)。efontJA_24 は 12・24px。Font0 は 6px
    int n = 0; const unsigned char* p = (const unsigned char*)s;
    while (*p) { if (*p < 0x80) { n += fid == 16 ? 8 : fid == 24 ? 12 : 6; p++; } else { n += fid == 24 ? 24 : 16; p++; while ((*p & 0xC0) == 0x80) p++; } }
    return (int)(n * tsf);   // 倍率は実数 (M5GFX と同じく 1.5 倍などもある)
  }
  int textWidth(const String& s) const { return textWidth(s.c_str()); }
  int fontHeight() const { return (int)((fid == 16 ? 16 : fid == 24 ? 24 : 8) * tsf); }
  size_t print(const char* s) {
    // 改行で行を分ける
    std::string t(s); size_t a = 0;
    while (true) {
      size_t b = t.find('\n', a);
      std::string part = t.substr(a, b == std::string::npos ? std::string::npos : b - a);
      if (!part.empty()) {
        host_lcd_text(id, cx, cy, part.c_str());
        if (ops.size() < 20000) ops.push_back(HostOp{ 't', cx, cy, 0, 0, 0, 0, 0, tcol, fid, tsf, part });
        cx += textWidth(part.c_str());
      }
      if (b == std::string::npos) break;
      cx = 0; cy += fontHeight(); a = b + 1;
    }
    return t.size();
  }
  size_t print(const String& s) { return print(s.c_str()); }
  size_t print(char c) { char b[2] = { c, 0 }; return print(b); }
  size_t print(int v) { return print(String(v)); }
  size_t print(unsigned v) { return print(String(v)); }
  size_t print(long v) { return print(String(v)); }
  size_t print(unsigned long v) { return print(String(v)); }
  size_t print(double v, int d = 2) { return print(String(v, d)); }
  size_t println(const char* s = "") { size_t n = print(s); print("\n"); return n; }
  size_t printf(const char* fmt, ...) __attribute__((format(printf, 2, 3))) { char b[512]; va_list a; va_start(a, fmt); vsnprintf(b, sizeof b, fmt, a); va_end(a); return print(b); }
  size_t drawString(const char* s, int x, int y) { setCursor(x, y); return print(s); }
  void fillScreen(uint32_t c) { host_lcd_clear(id, 0, 0, 10000, 10000); ops.clear(); rec('f', 0, 0, width(), height(), c); }
  void fillSprite(uint32_t c) { host_lcd_clear(id, 0, 0, 10000, 10000); ops.clear(); rec('f', 0, 0, w, h, c); }
  void clear() { fillScreen(0); }
  void fillRect(int x, int y, int ww, int hh, uint32_t c) { host_lcd_clear(id, x, y, ww, hh); rec('f', x, y, ww, hh, c); }
  void drawRect(int x, int y, int ww, int hh, uint32_t c) { rec('d', x, y, ww, hh, c); }
  void fillRoundRect(int x, int y, int ww, int hh, int r, uint32_t c) { host_lcd_clear(id, x, y, ww, hh); rec('F', x, y, ww, hh, c, 0, 0, r); }
  void drawRoundRect(int x, int y, int ww, int hh, int r, uint32_t c) { rec('D', x, y, ww, hh, c, 0, 0, r); }
  void fillTriangle(int x0, int y0, int x1, int y1, int x2, int y2, uint32_t c) { rec('T', x0, y0, x1, y1, c, x2, y2); }
  void drawTriangle(int, int, int, int, int, int, uint32_t) {}
  void drawFastHLine(int x, int y, int ww, uint32_t c) { rec('f', x, y, ww, 1, c); }
  void drawFastVLine(int x, int y, int hh, uint32_t c) { rec('f', x, y, 1, hh, c); }
  void drawLine(int, int, int, int, uint32_t) {}
  void drawPixel(int, int, uint32_t) {}
  void fillCircle(int, int, int, uint32_t) {}
  void drawCircle(int, int, int, uint32_t) {}
  void qrcode(const char* s, int, int, int, int = 1) { host_lcd_text(id, 0, 0, (std::string("[QR] ") + s).c_str()); }
  void startWrite() {}
  void endWrite() {}
  void setBrightness(uint8_t) {}
  void display() {}
  void waitDisplay() {}
};
class M5Canvas : public HostGfx {
 public:
  static int next;
  explicit M5Canvas(HostGfx*) : HostGfx(next++) { w = 0; h = 0; }
  void setColorDepth(int) {}
  void setPsram(bool) {}
  void setBaseColor(uint32_t) {}
  void* createSprite(int ww, int hh) { w = ww; h = hh; return this; }
  void deleteSprite() {}
  static uint32_t seq;
  void pushSprite(int x, int y) { px = x; py = y; pushed = true; pushSeq = ++seq; host_lcd_push(id); }
  void pushSprite(HostGfx*, int x, int y) { pushSprite(x, y); }
  void scroll(int, int) {}
};
class M5Unified {
 public:
  struct config_t { uint32_t serial_baudrate = 0; bool clear_display = true; bool output_power = true; bool internal_imu = true; bool internal_rtc = true; bool internal_spk = true; bool internal_mic = true; bool external_imu = false; bool external_rtc = false; bool led_brightness = 0; };
  HostGfx Display{ 0 };
  HostGfx& Lcd = Display;
  m5::Speaker_Class Speaker;
  m5::Button_Class BtnA, BtnB, BtnC, BtnPWR;
  m5::Touch_Class Touch;
  m5::Power_Class Power;
  config_t config() const { return config_t(); }
  void begin(const config_t&) { begin(); }
  void begin() { if (host_board() == 1) { Display.w = 720; Display.h = 1280; } }   // Tab5 は縦長が既定 (スケッチが横長にする)
  void update() { Touch.update(); }
  m5::board_t getBoard() const { return host_board() == 1 ? m5::board_t::board_M5Tab5 : m5::board_t::board_M5StackCore2; }
  int getPin(m5::pin_name_t) const { return -1; }
  bool hasSD() const { return false; }
  void setTouchButtonHeight(int) {}
};
extern M5Unified M5;
#define GPIO_NUM_4 4
inline void* ps_malloc(size_t n) { return malloc(n); }
#define FPSTR(x) (x)
