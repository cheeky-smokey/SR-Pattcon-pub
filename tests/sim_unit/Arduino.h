// キャリッジシミュレータの単体試験用の Arduino API の代わり (ピンは g_pin、時計は g_us)
#pragma once
#include <stdint.h>
#include <string.h>
#include <stdio.h>
#include <string>
#include <deque>
#define HIGH 1
#define LOW 0
#define OUTPUT 1
#define INPUT 0
#define INPUT_PULLUP 2
#define LED_BUILTIN 13
extern uint8_t g_pin[32]; extern uint32_t g_us;
extern int g_ins;   // INS (D7) に返すレベル。既定 1 (平編み)。試験が模擬コントローラとして変える (1118)
inline void pinMode(uint8_t, uint8_t){}
inline void digitalWrite(uint8_t p, uint8_t v){ g_pin[p]=v; }
inline int digitalRead(uint8_t p){ return p==7?g_ins:(p==2||p==3?1:g_pin[p]); }
inline uint32_t micros(){ return g_us; }
inline uint32_t millis(){ return g_us/1000; }
struct SerialT {
  std::string out; std::deque<char> in;
  void begin(long){} explicit operator bool() const { return true; }
  void println(const char* s){ out += s; out += "\n"; }
  void print(const char* s){ out += s; }
  int available(){ return (int)in.size(); }
  int read(){ if(in.empty()) return -1; char c=in.front(); in.pop_front(); return (unsigned char)c; }
};
extern SerialT Serial;
