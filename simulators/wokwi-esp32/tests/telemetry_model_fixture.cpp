#include <cmath>
#include <cstdlib>
#include <cstring>
#include <iostream>
#include <limits>

#include "../src/telemetry_model.h"

int main(int argc, char** argv) {
  if (argc < 2) return 2;

  if (std::strcmp(argv[1], "valid") == 0) {
    const SensorSample sample{24.6f, 67.2f, 2048, 1024};
    char payload[512]{};
    if (!buildTelemetryJson(sample, "SIM-ESP32-01-0042", "2026-11-27T08:30:00Z", payload,
                            sizeof(payload))) {
      return 3;
    }
    std::cout << payload;
    return 0;
  }

  if (std::strcmp(argv[1], "convert") == 0 && argc >= 4) {
    const int soilAdc = std::atoi(argv[2]);
    const int lightAdc = std::atoi(argv[3]);
    std::cout << "{\"soilMoisture\":" << soilMoisturePercentFromAdc(soilAdc)
              << ",\"lightLux\":" << estimatedLightLuxFromAdc(lightAdc) << "}";
    return 0;
  }

  if (std::strcmp(argv[1], "edges") == 0) {
    const SensorSample invalid{std::numeric_limits<float>::quiet_NaN(), 67.2f, -25, 5000};
    const SensorSample invalidHumidity{24.6f, 100.1f, 0, 0};
    char full[512]{};
    char tooSmall[8]{};
    Measurement measurements[kMeasurementCount]{};

    const bool invalidDhtRejected = !makeMeasurements(invalid, measurements);
    const bool invalidHumidityRejected = !makeMeasurements(invalidHumidity, measurements);
    const bool invalidCalendarDateRejected = !buildTelemetryJson(
        SensorSample{24.6f, 67.2f, 2048, 1024}, "SIM-ESP32-01-0042", "2026-02-31T08:30:00Z",
        full, sizeof(full));
    const bool shortBufferRejected = !buildTelemetryJson(
        SensorSample{24.6f, 67.2f, 2048, 1024}, "SIM-ESP32-01-0042", "2026-11-27T08:30:00Z",
        tooSmall, sizeof(tooSmall));
    const bool unsafeIdRejected = !buildTelemetryJson(
        SensorSample{24.6f, 67.2f, 2048, 1024}, "SIM-ESP32\"01", "2026-11-27T08:30:00Z",
        full, sizeof(full));

    std::cout << "{\"soilMin\":" << soilMoisturePercentFromAdc(-25)
              << ",\"soilMax\":" << soilMoisturePercentFromAdc(5000)
              << ",\"lightMin\":" << estimatedLightLuxFromAdc(-25)
              << ",\"lightMax\":" << estimatedLightLuxFromAdc(5000)
              << ",\"invalidDhtRejected\":" << (invalidDhtRejected ? "true" : "false")
              << ",\"invalidHumidityRejected\":" << (invalidHumidityRejected ? "true" : "false")
              << ",\"invalidCalendarDateRejected\":"
              << (invalidCalendarDateRejected ? "true" : "false")
              << ",\"shortBufferRejected\":" << (shortBufferRejected ? "true" : "false")
              << ",\"unsafeIdRejected\":" << (unsafeIdRejected ? "true" : "false") << "}";
    return 0;
  }

  return 2;
}
