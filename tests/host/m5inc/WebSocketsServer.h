#pragma once
#include <Arduino.h>
#include <WiFi.h>
#include <functional>
typedef enum { WStype_ERROR, WStype_DISCONNECTED, WStype_CONNECTED, WStype_TEXT, WStype_BIN, WStype_FRAGMENT_TEXT_START, WStype_FRAGMENT_BIN_START, WStype_FRAGMENT, WStype_FRAGMENT_FIN, WStype_PING, WStype_PONG } WStype_t;
class WebSocketsServer {
 public:
  typedef std::function<void(uint8_t, WStype_t, uint8_t*, size_t)> Ev;
  Ev ev;
  explicit WebSocketsServer(uint16_t, const String& = "", const String& = "arduino") {}
  void begin() {}
  void close() {}
  void onEvent(Ev e) { ev = e; }
  void loop() {
    static uint8_t buf[65536];
    uint8_t num; int type; size_t len;
    while (host_ws_poll(&num, &type, buf, sizeof buf - 1, &len)) { buf[len] = 0; if (ev) ev(num, (WStype_t)type, buf, len); }
  }
  bool sendBIN(uint8_t num, const uint8_t* p, size_t n, bool = false) { host_ws_send(num, p, n); return true; }
  bool broadcastBIN(const uint8_t* p, size_t n, bool = false) { host_ws_send(255, p, n); return true; }
  bool sendTXT(uint8_t num, const char* s) { host_ws_send(num, (const uint8_t*)s, strlen(s)); return true; }
  bool sendPing(uint8_t num, const uint8_t* = nullptr, size_t = 0) { host_ws_ping(num); return true; }
  void disconnect(uint8_t num) { host_ws_disconnect(num); }
  void disconnect() { host_ws_disconnect(255); }
  IPAddress remoteIP(uint8_t) { return IPAddress(127, 0, 0, 1); }
  void enableHeartbeat(uint32_t, uint32_t, uint8_t) {}
  int connectedClients(bool = false) { return 0; }
};
