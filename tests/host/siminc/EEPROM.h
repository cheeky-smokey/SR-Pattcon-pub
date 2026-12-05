#pragma once
#include <string.h>
struct EEPROMClass { unsigned char m[8192]; EEPROMClass() { memset(m, 0xFF, sizeof m); } template <class T> T& get(int a, T& v) { memcpy(&v, m + a, sizeof v); return v; } template <class T> const T& put(int a, const T& v) { memcpy(m + a, &v, sizeof v); return v; } uint8_t read(int a) { return m[a]; } void write(int a, uint8_t v) { m[a] = v; } };
extern EEPROMClass EEPROM;
