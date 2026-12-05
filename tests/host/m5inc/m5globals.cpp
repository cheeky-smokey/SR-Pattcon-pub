#include <M5Unified.h>
#include <WiFi.h>
#include <ESPmDNS.h>
#include <SD.h>
M5Unified M5; HostWiFi WiFi; HostESP ESP; HostMDNS MDNS; SDClass SD; SPIClass SPI; HostSerial Serial;
int M5Canvas::next = 1;
uint32_t M5Canvas::seq = 0;
std::vector<HostGfx*>& host_gfx_list() { static std::vector<HostGfx*> v; return v; }
// SHOT: 画面 (Display と、置いたキャンバスを置いた順に) の図形と文字を JSON に書き出す (rev.68。tests/host/shot.py)
static void jstr(FILE* f, const std::string& s) {
  fputc('"', f);
  for (unsigned char c : s) { if (c == '"' || c == '\\') { fputc('\\', f); fputc(c, f); } else if (c < 0x20) fprintf(f, "\\u%04x", c); else fputc(c, f); }
  fputc('"', f);
}
extern "C" __attribute__((visibility("default"))) void dev_shot(const char* path) {
  FILE* f = fopen(path, "w");
  if (!f) return;
  std::vector<HostGfx*> v;
  for (HostGfx* g : host_gfx_list()) if (g->id == 0 || g->pushed) v.push_back(g);
  std::stable_sort(v.begin(), v.end(), [](HostGfx* a, HostGfx* b) { return (a->id ? a->pushSeq : 0) < (b->id ? b->pushSeq : 0); });
  fprintf(f, "{\"w\":%d,\"h\":%d,\"layers\":[", M5.Display.width(), M5.Display.height());
  bool fl = true;
  for (HostGfx* g : v) {
    fprintf(f, "%s{\"id\":%d,\"x\":%d,\"y\":%d,\"w\":%d,\"h\":%d,\"ops\":[", fl ? "" : ",", g->id, g->px, g->py, g->id ? g->w : g->width(), g->id ? g->h : g->height());
    fl = false;
    bool fo = true;
    for (const HostOp& o : g->ops) {
      fprintf(f, "%s[\"%c\",%d,%d,%d,%d,%d,%d,%d,%u,%d,%g,", fo ? "" : ",", o.k, o.x, o.y, o.w, o.h, o.x2, o.y2, o.r, (unsigned)o.c, o.fid, o.ts);
      jstr(f, o.t); fputc(']', f); fo = false;
    }
    fputs("]}", f);
  }
  fputs("]}\n", f);
  fclose(f);
}
