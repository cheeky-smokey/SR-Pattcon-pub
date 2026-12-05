#pragma once
#include <Arduino.h>
#include <map>
#include <string>
class Preferences {
  static std::map<std::string, std::string>& st() { static std::map<std::string, std::string> m; return m; }
  std::string ns; bool open = false;
  std::string k(const char* key) const { return ns + "/" + key; }
 public:
  bool begin(const char* n, bool ro = false) { ns = n; open = true; if (ro) { for (auto& e : st()) if (e.first.rfind(ns + "/", 0) == 0) return true; return false; } return true; }
  void end() { open = false; }
  bool clear() { for (auto it = st().begin(); it != st().end();) { if (it->first.rfind(ns + "/", 0) == 0) it = st().erase(it); else ++it; } return true; }
  bool remove(const char* key) { return st().erase(k(key)) > 0; }
  bool isKey(const char* key) { return st().count(k(key)) > 0; }
  size_t putString(const char* key, const char* v) { st()[k(key)] = v; return strlen(v); }
  size_t putString(const char* key, const String& v) { return putString(key, v.c_str()); }
  size_t getString(const char* key, char* b, size_t n) { auto it = st().find(k(key)); if (it == st().end()) { if (n) b[0] = 0; return 0; } strncpy(b, it->second.c_str(), n); if (n) b[n - 1] = 0; return it->second.size(); }
  String getString(const char* key, const String& d = String()) { auto it = st().find(k(key)); return it == st().end() ? d : String(it->second.c_str()); }
  size_t putUChar(const char* key, uint8_t v) { st()[k(key)] = std::to_string(v); return 1; }
  uint8_t getUChar(const char* key, uint8_t d = 0) { auto it = st().find(k(key)); return it == st().end() ? d : (uint8_t)atoi(it->second.c_str()); }
  size_t putUInt(const char* key, uint32_t v) { st()[k(key)] = std::to_string(v); return 4; }
  uint32_t getUInt(const char* key, uint32_t d = 0) { auto it = st().find(k(key)); return it == st().end() ? d : (uint32_t)strtoul(it->second.c_str(), 0, 10); }
  size_t putBool(const char* key, bool v) { return putUChar(key, v); }
  bool getBool(const char* key, bool d = false) { return getUChar(key, d) != 0; }
};
