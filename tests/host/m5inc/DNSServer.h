#pragma once
#include <Arduino.h>
#include <WiFi.h>
enum class DNSReplyCode { NoError = 0, ServerFailure = 2, NonExistentDomain = 3 };
class DNSServer { public: void setErrorReplyCode(DNSReplyCode) {} bool start(uint16_t, const char*, IPAddress) { return true; } void stop() {} void processNextRequest() {} };
