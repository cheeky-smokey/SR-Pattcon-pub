#pragma once
#include <Arduino.h>
#include <functional>
enum HTTPMethod { HTTP_ANY, HTTP_GET, HTTP_POST };
class WebServer {
 public:
  explicit WebServer(int = 80) {}
  void on(const char*, HTTPMethod, std::function<void()>) {}
  void on(const char*, std::function<void()>) {}
  void onNotFound(std::function<void()>) {}
  void begin() {}
  void stop() {}
  void close() {}
  void handleClient() {}
  void send(int, const char* = "", const String& = String()) {}
  void sendHeader(const char*, const char*, bool = false) {}
  void sendHeader(const char*, const String&, bool = false) {}
  String arg(const char*) { return String(); }
  bool hasArg(const char*) { return false; }
  String uri() { return String("/"); }
};
