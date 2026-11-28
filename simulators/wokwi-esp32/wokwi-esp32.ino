#include <Arduino.h>
#include <DHTesp.h>
#include <PubSubClient.h>
#include <WiFi.h>
#include <time.h>

#include "src/telemetry_model.h"

namespace {

constexpr uint8_t kDhtPin = 17;
constexpr uint8_t kSoilAdcPin = 33;
constexpr uint8_t kLightAdcPin = 32;
constexpr uint16_t kMqttBufferSize = 512;
constexpr uint32_t kPublishIntervalMs = 10000;
constexpr uint32_t kWifiRetryIntervalMs = 10000;
constexpr uint32_t kMqttRetryIntervalMs = 5000;
constexpr char kWifiSsid[] = "Wokwi-GUEST";
constexpr char kWifiPassword[] = "";
constexpr char kMqttHost[] = "broker.hivemq.com";
constexpr uint16_t kMqttPort = 1883;
constexpr char kGreenhouseCode[] = "SIM-TOMATO-01";
constexpr char kDeviceCode[] = "SIM-ESP32-01";
constexpr char kTelemetryTopic[] =
    "wokwi-demo/yc-tomato/SIM-TOMATO-01/devices/SIM-ESP32-01/telemetry";

DHTesp dht;
WiFiClient networkClient;
PubSubClient mqttClient(networkClient);
uint32_t lastPublishAt = 0;
uint32_t lastWifiAttemptAt = 0;
uint32_t lastMqttAttemptAt = 0;
uint32_t messageSequence = 0;
char mqttClientId[64]{};
bool wifiSessionInitialized = false;
bool mqttBufferReady = false;

bool getUtcTimestamp(char* output, size_t outputSize, time_t* epochSeconds = nullptr) {
  const time_t now = time(nullptr);
  if (now < 1700000000) return false;

  struct tm utcTime {};
  if (gmtime_r(&now, &utcTime) == nullptr ||
      strftime(output, outputSize, "%Y-%m-%dT%H:%M:%SZ", &utcTime) == 0) {
    return false;
  }
  if (epochSeconds != nullptr) *epochSeconds = now;
  return true;
}

void beginWifi() {
  lastWifiAttemptAt = millis();
  Serial.println("Wi-Fi: 正在连接 Wokwi-GUEST（模拟网络）");
  WiFi.mode(WIFI_STA);
  WiFi.begin(kWifiSsid, kWifiPassword, 6);
}

void beginMqtt() {
  lastMqttAttemptAt = millis();
  if (!mqttBufferReady) return;

  if (mqttClient.connect(mqttClientId)) {
    Serial.println("MQTT: 已连接公共测试 Broker（非项目网关）");
  } else {
    Serial.printf("MQTT: 连接失败，state=%d；稍后重试\n", mqttClient.state());
  }
}

bool publishSample() {
  TempAndHumidity air = dht.getTempAndHumidity();
  const SensorSample sample{air.temperature, air.humidity, analogRead(kSoilAdcPin),
                            analogRead(kLightAdcPin)};
  const DHTesp::DHT_ERROR_t dhtStatus = dht.getStatus();
  if (dhtStatus != DHTesp::ERROR_NONE || !std::isfinite(sample.airTemperatureC) ||
      !std::isfinite(sample.airHumidityPercent)) {
    Serial.printf("采样跳过：DHT22 无效（%s）\n", dht.getStatusString());
    return false;
  }

  char recordedAt[24]{};
  time_t epochSeconds = 0;
  if (!getUtcTimestamp(recordedAt, sizeof(recordedAt), &epochSeconds)) {
    Serial.println("采样跳过：NTP 时间尚未就绪");
    return false;
  }

  char messageId[96]{};
  ++messageSequence;
  snprintf(messageId, sizeof(messageId), "%s-%lu-%lu", kDeviceCode,
           static_cast<unsigned long>(epochSeconds), static_cast<unsigned long>(messageSequence));

  char payload[512]{};
  if (!buildTelemetryJson(sample, messageId, recordedAt, payload, sizeof(payload))) {
    Serial.println("采样跳过：数据校验或 JSON 序列化失败");
    return false;
  }

  const bool published = mqttClient.publish(kTelemetryTopic, payload, false);
  if (published) {
    Serial.printf("模拟 MQTT 上报 %s/%s：%s\n", kGreenhouseCode, kDeviceCode, payload);
  } else {
    Serial.println("MQTT: 上报失败；本次数据未确认发布");
  }
  return published;
}

void configureMqttClientId() {
  String mac = WiFi.macAddress();
  mac.replace(":", "");
  snprintf(mqttClientId, sizeof(mqttClientId), "wokwi-tomato-%s-%s", kDeviceCode, mac.c_str());
}

void initializeWifiSession() {
  configureMqttClientId();
  configTime(0, 0, "pool.ntp.org", "time.nist.gov");
  wifiSessionInitialized = true;
  Serial.println("NTP: 已启动 UTC 时间同步");
}

}  // namespace

void setup() {
  Serial.begin(115200);
  analogReadResolution(12);
  dht.setup(kDhtPin, DHTesp::DHT22);
  mqttBufferReady = mqttClient.setBufferSize(kMqttBufferSize);
  if (!mqttBufferReady) {
    Serial.println("MQTT: 发布缓冲区分配失败，暂停连接");
  }
  mqttClient.setServer(kMqttHost, kMqttPort);
  mqttClient.setSocketTimeout(5);

  beginWifi();
  const uint32_t waitStartedAt = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - waitStartedAt < 15000) {
    delay(250);
  }

  if (WiFi.status() == WL_CONNECTED) {
    Serial.println("Wi-Fi: 已连接 Wokwi 虚拟网络");
  } else {
    Serial.println("Wi-Fi: 暂未连接，运行中将按间隔重试");
  }
}

void loop() {
  const uint32_t now = millis();
  mqttClient.loop();

  if (WiFi.status() != WL_CONNECTED) {
    wifiSessionInitialized = false;
    if (now - lastWifiAttemptAt >= kWifiRetryIntervalMs) beginWifi();
    delay(20);
    return;
  }

  if (!wifiSessionInitialized) initializeWifiSession();

  if (!mqttClient.connected()) {
    if (now - lastMqttAttemptAt >= kMqttRetryIntervalMs) beginMqtt();
    delay(20);
    return;
  }

  if (now - lastPublishAt >= kPublishIntervalMs) {
    lastPublishAt = now;
    publishSample();
  }
  delay(10);
}
