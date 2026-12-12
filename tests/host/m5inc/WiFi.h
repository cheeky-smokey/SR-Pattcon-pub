#pragma once
#include <Arduino.h>
enum wl_status_t { WL_IDLE_STATUS = 0, WL_NO_SSID_AVAIL, WL_SCAN_COMPLETED, WL_CONNECTED, WL_CONNECT_FAILED, WL_CONNECTION_LOST, WL_DISCONNECTED };
enum wifi_mode_t { WIFI_OFF, WIFI_STA, WIFI_AP, WIFI_AP_STA };
enum wifi_auth_mode_t { WIFI_AUTH_OPEN = 0, WIFI_AUTH_WPA2_PSK = 3 };
class IPAddress {
 public:
  uint8_t b[4] = { 0, 0, 0, 0 };
  IPAddress() {}
  IPAddress(uint8_t a, uint8_t c, uint8_t d, uint8_t e) { b[0] = a; b[1] = c; b[2] = d; b[3] = e; }
  uint8_t operator[](int i) const { return b[i]; }
  String toString() const { char s[20]; snprintf(s, sizeof s, "%u.%u.%u.%u", b[0], b[1], b[2], b[3]); return String(s); }
  operator uint32_t() const { return b[0] | (b[1] << 8) | (b[2] << 16) | ((uint32_t)b[3] << 24); }
};
// WiFi の出来事 (rev.75: 接続に失敗した理由を受け取る)
enum arduino_event_id_t { ARDUINO_EVENT_WIFI_STA_CONNECTED = 0, ARDUINO_EVENT_WIFI_STA_DISCONNECTED, ARDUINO_EVENT_MAX };
struct wifi_event_sta_disconnected_t { uint16_t reason; };
union arduino_event_info_t { wifi_event_sta_disconnected_t wifi_sta_disconnected; };
typedef void (*HostWiFiEventCb)(arduino_event_id_t, arduino_event_info_t);
class HostWiFi {
  char host_[33] = "";
 public:
  wl_status_t status() { return WL_CONNECTED; }
  IPAddress localIP() { return IPAddress(127, 0, 0, 1); }
  IPAddress softAPIP() { return IPAddress(192, 168, 4, 1); }
  /* 実機の ESP32 コアは STA を有効にするとき (mode) にホスト名を DHCP へ渡す。mode のあとの setHostname は効かないので、
     ここで mode に渡ったホスト名を出す (回帰試験のログで確かめる) */
  bool mode(wifi_mode_t m) { if (m == WIFI_STA || m == WIFI_AP_STA) fprintf(stderr, "[HOSTWIFI] mode sta hostname=%s\n", host_[0] ? host_ : "(default)"); return true; }
  bool setHostname(const char* h) { snprintf(host_, sizeof host_, "%s", h ? h : ""); return true; }
  void persistent(bool) {}
  int onEvent(HostWiFiEventCb, arduino_event_id_t = ARDUINO_EVENT_MAX) { return 1; }
  bool setAutoReconnect(bool) { return true; }
  bool setSleep(bool) { return true; }
  wl_status_t begin(const char*, const char* = nullptr) { return WL_CONNECTED; }
  bool disconnect(bool = false, bool = false) { return true; }
  int scanNetworks() { return 0; }
  void scanDelete() {}
  String SSID(int = 0) { return String("host"); }
  int RSSI(int = 0) { return -40; }
  wifi_auth_mode_t encryptionType(int) { return WIFI_AUTH_WPA2_PSK; }
  bool softAP(const char*, const char* = nullptr) { return true; }
  int softAPgetStationNum() { return 0; }
  String macAddress() { return String("00:00:00:00:00:00"); }
};
extern HostWiFi WiFi;
inline uint32_t esp_random() { return (uint32_t)rand(); }
struct HostESP { void restart() { fprintf(stderr, "ESP.restart\n"); exit(3); } uint64_t getEfuseMac() { return 0x123456789ABCULL; } uint32_t getFreeHeap() { return 200000; } };
extern HostESP ESP;
// FreeRTOS の臨界区間 (ホストは 1 スレッドなので何もしない)
typedef int portMUX_TYPE;
#define portMUX_INITIALIZER_UNLOCKED 0
#define portENTER_CRITICAL(m) ((void)(m))
#define portEXIT_CRITICAL(m) ((void)(m))
#define portENTER_CRITICAL_ISR(m) ((void)(m))
#define portEXIT_CRITICAL_ISR(m) ((void)(m))
inline bool psramFound() { return true; }
