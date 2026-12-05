void setup(); void loop();
extern "C" __attribute__((visibility("default"))) void dev_setup() { setup(); }
extern "C" __attribute__((visibility("default"))) void dev_loop() { loop(); }
