// ESP32 の GPIO レジスタの代わり: host のピンを読み書きする
#pragma once
#include <Arduino.h>
#define GPIO_IN_REG 1
#define GPIO_IN1_REG 2
#define GPIO_OUT_W1TS_REG 3
#define GPIO_OUT_W1TC_REG 4
#define GPIO_OUT1_W1TS_REG 5
#define GPIO_OUT1_W1TC_REG 6
inline uint32_t host_reg_read(int r) {
  uint32_t v = 0; int base = r == GPIO_IN_REG ? 0 : 32;
  for (int i = 0; i < 32; i++) if (host_pin_read(DEV_ID, base + i)) v |= 1UL << i;
  return v;
}
inline void host_reg_write(int r, uint32_t m) {
  int base = (r == GPIO_OUT1_W1TS_REG || r == GPIO_OUT1_W1TC_REG) ? 32 : 0;
  int v = (r == GPIO_OUT_W1TS_REG || r == GPIO_OUT1_W1TS_REG) ? 1 : 0;
  for (int i = 0; i < 32; i++) if (m & (1UL << i)) host_pin_write(DEV_ID, base + i, v);
}
#define REG_READ(r) host_reg_read(r)
#define REG_WRITE(r, v) host_reg_write(r, v)
