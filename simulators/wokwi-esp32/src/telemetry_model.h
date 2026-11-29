#ifndef TOMATO_WOKWI_TELEMETRY_MODEL_H
#define TOMATO_WOKWI_TELEMETRY_MODEL_H

#include <cmath>
#include <cstddef>
#include <cstdio>
#include <cstring>

constexpr std::size_t kMeasurementCount = 4;
constexpr int kEsp32AdcMaximum = 4095;
constexpr float kEsp32AdcReferenceVolts = 3.3f;
constexpr float kPhotoresistorFixedResistanceOhms = 10000.0f;
constexpr float kPhotoresistorRl10Ohms = 50000.0f;
constexpr float kPhotoresistorGamma = 0.7f;
constexpr float kMaximumEstimatedLightLux = 100000.0f;

struct SensorSample {
  float airTemperatureC;
  float airHumidityPercent;
  int soilAdc;
  int lightAdc;
};

struct Measurement {
  const char* metric;
  float value;
  const char* unit;
};

inline float soilMoisturePercentFromAdc(int adc) {
  const int bounded = adc < 0 ? 0 : (adc > kEsp32AdcMaximum ? kEsp32AdcMaximum : adc);
  return static_cast<float>(bounded) * 100.0f / static_cast<float>(kEsp32AdcMaximum);
}

inline float estimatedLightLuxFromAdc(int adc) {
  const int bounded = adc < 0 ? 0 : (adc > kEsp32AdcMaximum ? kEsp32AdcMaximum : adc);
  if (bounded == 0) return kMaximumEstimatedLightLux;
  if (bounded == kEsp32AdcMaximum) return 0.0f;

  const float voltage = static_cast<float>(bounded) * kEsp32AdcReferenceVolts /
                        static_cast<float>(kEsp32AdcMaximum);
  const float resistance =
      kPhotoresistorFixedResistanceOhms * voltage / (kEsp32AdcReferenceVolts - voltage);
  if (!std::isfinite(resistance) || resistance <= 0.0f) return kMaximumEstimatedLightLux;

  const float numerator =
      kPhotoresistorRl10Ohms * std::pow(10.0f, kPhotoresistorGamma);
  const float estimate = std::pow(numerator / resistance, 1.0f / kPhotoresistorGamma);
  if (!std::isfinite(estimate)) return kMaximumEstimatedLightLux;
  return estimate < 0.0f
             ? 0.0f
             : (estimate > kMaximumEstimatedLightLux ? kMaximumEstimatedLightLux : estimate);
}

inline bool makeMeasurements(const SensorSample& sample, Measurement measurements[kMeasurementCount]) {
  if (!std::isfinite(sample.airTemperatureC) || sample.airTemperatureC < -40.0f ||
      sample.airTemperatureC > 80.0f || !std::isfinite(sample.airHumidityPercent) ||
      sample.airHumidityPercent < 0.0f || sample.airHumidityPercent > 100.0f) {
    return false;
  }

  measurements[0] = {"air_temperature", sample.airTemperatureC, "°C"};
  measurements[1] = {"air_humidity", sample.airHumidityPercent, "%"};
  measurements[2] = {"soil_moisture", soilMoisturePercentFromAdc(sample.soilAdc), "%"};
  measurements[3] = {"light_intensity", estimatedLightLuxFromAdc(sample.lightAdc), "lx"};
  return true;
}

inline bool isSafeMessageId(const char* messageId) {
  if (messageId == nullptr || messageId[0] == '\0') return false;

  for (const unsigned char* cursor = reinterpret_cast<const unsigned char*>(messageId); *cursor;
       ++cursor) {
    const bool alphaNumeric = (*cursor >= 'a' && *cursor <= 'z') ||
                              (*cursor >= 'A' && *cursor <= 'Z') ||
                              (*cursor >= '0' && *cursor <= '9');
    if (!alphaNumeric && *cursor != '-' && *cursor != '_') return false;
  }
  return true;
}

inline bool isUtcTimestamp(const char* recordedAt) {
  if (recordedAt == nullptr || std::strlen(recordedAt) != 20) return false;
  const int digitPositions[] = {0, 1, 2, 3, 5, 6, 8, 9, 11, 12, 14, 15, 17, 18};
  for (std::size_t index = 0; index < sizeof(digitPositions) / sizeof(digitPositions[0]); ++index) {
    const char character = recordedAt[digitPositions[index]];
    if (character < '0' || character > '9') return false;
  }

  if (recordedAt[4] != '-' || recordedAt[7] != '-' || recordedAt[10] != 'T' ||
      recordedAt[13] != ':' || recordedAt[16] != ':' || recordedAt[19] != 'Z') {
    return false;
  }

  const int year = (recordedAt[0] - '0') * 1000 + (recordedAt[1] - '0') * 100 +
                   (recordedAt[2] - '0') * 10 + recordedAt[3] - '0';
  const int month = (recordedAt[5] - '0') * 10 + recordedAt[6] - '0';
  const int day = (recordedAt[8] - '0') * 10 + recordedAt[9] - '0';
  const int hour = (recordedAt[11] - '0') * 10 + recordedAt[12] - '0';
  const int minute = (recordedAt[14] - '0') * 10 + recordedAt[15] - '0';
  const int second = (recordedAt[17] - '0') * 10 + recordedAt[18] - '0';
  if (month < 1 || month > 12 || hour > 23 || minute > 59 || second > 59) return false;

  const int daysInMonth[] = {31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31};
  int maximumDay = daysInMonth[month - 1];
  const bool leapYear = year % 4 == 0 && (year % 100 != 0 || year % 400 == 0);
  if (month == 2 && leapYear) maximumDay = 29;
  return day >= 1 && day <= maximumDay;
}

inline bool buildTelemetryJson(const SensorSample& sample, const char* messageId,
                               const char* recordedAt, char* output, std::size_t outputSize) {
  if (output == nullptr || outputSize == 0) return false;
  output[0] = '\0';
  if (!isSafeMessageId(messageId) || !isUtcTimestamp(recordedAt)) return false;

  Measurement measurements[kMeasurementCount]{};
  if (!makeMeasurements(sample, measurements)) return false;

  const int written = std::snprintf(
      output, outputSize,
      "{\"schema_version\":1,\"message_id\":\"%s\",\"recorded_at\":\"%s\",\"measurements\":["
      "{\"metric\":\"%s\",\"value\":%.2f,\"unit\":\"%s\",\"quality\":\"good\"},"
      "{\"metric\":\"%s\",\"value\":%.2f,\"unit\":\"%s\",\"quality\":\"good\"},"
      "{\"metric\":\"%s\",\"value\":%.2f,\"unit\":\"%s\",\"quality\":\"good\"},"
      "{\"metric\":\"%s\",\"value\":%.2f,\"unit\":\"%s\",\"quality\":\"good\"}]}",
      messageId, recordedAt, measurements[0].metric, measurements[0].value, measurements[0].unit,
      measurements[1].metric, measurements[1].value, measurements[1].unit, measurements[2].metric,
      measurements[2].value, measurements[2].unit, measurements[3].metric, measurements[3].value,
      measurements[3].unit);

  if (written < 0 || static_cast<std::size_t>(written) >= outputSize) {
    output[0] = '\0';
    return false;
  }
  return true;
}

#endif  // TOMATO_WOKWI_TELEMETRY_MODEL_H
