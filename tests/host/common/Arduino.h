// Arduino API の代わり。DEV_ID (0 = M5、1 = キャリシム) で host の 2 台を区別する
#pragma once
#include <stdint.h>
#include <stddef.h>
#include <string.h>
#include <stdio.h>
#include <stdlib.h>
#include <ctype.h>
#include <math.h>
#include <algorithm>
#include "host_api.h"
#include "WString.h"
#ifndef DEV_ID
#error DEV_ID
#endif
#define HIGH 1
#define LOW 0
#define INPUT 0x01
#define OUTPUT 0x03
#define INPUT_PULLUP 0x05
#define INPUT_PULLDOWN 0x09
#define RISING 0x01
#define FALLING 0x02
#define CHANGE 0x03
#define LED_BUILTIN 13
#define IRAM_ATTR
#define PROGMEM
#define F(x) (x)
typedef uint8_t byte;
typedef bool boolean;
using std::min; using std::max;
template <class T, class L, class H> T constrain(T x, L a, H b) { return x < a ? a : (x > b ? b : x); }
inline uint32_t micros() { return host_micros(); }
inline uint32_t millis() { return host_micros() / 1000; }
inline void delay(uint32_t ms) { host_delay_us(DEV_ID, ms * 1000); }
inline void delayMicroseconds(uint32_t us) { host_delay_us(DEV_ID, us); }
inline void yield() {}
inline void pinMode(int p, int m) { host_pin_mode(DEV_ID, p, m); }
inline void digitalWrite(int p, int v) { host_pin_write(DEV_ID, p, v); }
inline int digitalRead(int p) { return host_pin_read(DEV_ID, p); }
inline int digitalPinToInterrupt(int p) { return p; }
inline void attachInterrupt(int p, void (*fn)(void), int m) { host_attach_isr(DEV_ID, p, fn, m); }
inline void detachInterrupt(int p) { host_attach_isr(DEV_ID, p, nullptr, 0); }
inline void noInterrupts() {}
inline void interrupts() {}
inline long random(long a) { return a ? rand() % a : 0; }
inline long random(long a, long b) { return a + random(b - a); }
class HostSerial {
 public:
  void begin(long) {}
  void end() {}
  explicit operator bool() const { return true; }
  int available() { return host_serial_avail(DEV_ID); }
  int read() { return host_serial_read(DEV_ID); }
  size_t write(uint8_t c) { char b = (char)c; host_serial_write(DEV_ID, &b, 1); return 1; }
  size_t write(const uint8_t* b, size_t n) { host_serial_write(DEV_ID, (const char*)b, n); return n; }
  size_t print(const char* s) { host_serial_write(DEV_ID, s, strlen(s)); return strlen(s); }
  size_t print(const String& s) { return print(s.c_str()); }
  size_t print(char c) { return write((uint8_t)c); }
  size_t print(int v) { return print(String(v)); }
  size_t print(unsigned v) { return print(String(v)); }
  size_t print(long v) { return print(String(v)); }
  size_t print(unsigned long v) { return print(String(v)); }
  size_t print(double v, int d = 2) { return print(String(v, d)); }
  size_t println() { return print("\n"); }
  template <class T> size_t println(const T& v) { size_t n = print(v); return n + print("\n"); }
  size_t println(double v, int d) { size_t n = print(v, d); return n + print("\n"); }
  int printf(const char* fmt, ...) __attribute__((format(printf, 2, 3)));
  void flush() {}
  void setTimeout(long) {}
};
#include <stdarg.h>
inline int HostSerial::printf(const char* fmt, ...) { char b[1024]; va_list a; va_start(a, fmt); int n = vsnprintf(b, sizeof b, fmt, a); va_end(a); print(b); return n; }
extern HostSerial Serial;
