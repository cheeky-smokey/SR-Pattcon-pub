#pragma once
#include <Arduino.h>
#include <SPI.h>
#define FILE_READ "r"
#define FILE_WRITE "w"
class File {
 public:
  explicit operator bool() const { return false; }
  int read() { return -1; }
  size_t read(uint8_t*, size_t) { return 0; }
  int available() { return 0; }
  size_t size() const { return 0; }
  bool isDirectory() const { return false; }
  void close() {}
  int peek() { return -1; }
  String readStringUntil(char) { return String(); }
};
struct SDClass { bool begin(int = -1, SPIClass& = SPI, uint32_t = 0) { return false; } void end() {} File open(const char*, const char* = FILE_READ) { return File(); } bool exists(const char*) { return false; } };
extern SDClass SD;
