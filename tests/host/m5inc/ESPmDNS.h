#pragma once
#include <Arduino.h>
struct HostMDNS { bool begin(const char*) { return true; } void addService(const char*, const char*, uint16_t) {} void end() {} };
extern HostMDNS MDNS;
