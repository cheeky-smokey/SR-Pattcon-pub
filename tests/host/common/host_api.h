// ホスト結合試験: 2 台 (M5キャリコン = dev 0、キャリシム = dev 1) が共有する API (実体は host.cpp)
#pragma once
#include <stdint.h>
#include <stddef.h>
extern "C" {
uint32_t host_micros(void);
void     host_delay_us(int dev, uint32_t us);
void     host_pin_mode(int dev, int pin, int mode);
void     host_pin_write(int dev, int pin, int v);
int      host_pin_read(int dev, int pin);
void     host_attach_isr(int dev, int pin, void (*fn)(void), int mode);
void     host_serial_write(int dev, const char* s, size_t n);
int      host_serial_read(int dev);
int      host_serial_avail(int dev);
int      host_ws_poll(uint8_t* num, int* type, uint8_t* buf, size_t cap, size_t* len);
void     host_ws_send(uint8_t num, const uint8_t* d, size_t n);
void     host_ws_ping(uint8_t num);
void     host_ws_disconnect(uint8_t num);
void     host_lcd_text(int canvas, int x, int y, const char* s);
void     host_lcd_push(int canvas);
void     host_lcd_clear(int canvas, int x, int y, int w, int h);
int      host_touch(int* x, int* y);   // タッチの状態 (Tab5 の試験。1 = 押している、x・y = 場所)
int      host_board(void);             // 0 = Core2 / 1 = Tab5 (環境変数 HOST_BOARD=tab5)
}
