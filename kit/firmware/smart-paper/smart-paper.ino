// Smart Math Paper: 굽힘 센서 3개를 읽어 블루투스(BLE)와 USB로 함께 보낸다.
// 보드: ESP32 Dev Module, Arduino용 esp32 패키지 3.x
// 배선: 3V3 - 고정 저항 - (핀) - 굽힘 센서 - GND   (센서마다 하나씩)
// 영점과 곡률 계산은 화면(kit/app)에서 한다. 보드는 잰 전압을 그대로 보낸다.
#include <BLE2902.h>
#include <BLEDevice.h>
#include <BLEServer.h>

#include "paper_core.h"

// ADC1 핀만 쓴다
const int PINS[3] = {32, 33, 34};
const int LED = 2;
const uint32_t PERIOD_MS = 20;  // 1초에 50번
const size_t READS = 16;

#define SERVICE_UUID "5a3d0001-7c1e-4b6f-9a52-6d617468706c"
#define SAMPLE_UUID "5a3d0002-7c1e-4b6f-9a52-6d617468706c"  // 보드 -> 화면
#define PING_UUID "5a3d0003-7c1e-4b6f-9a52-6d617468706c"    // 화면 -> 보드

BLECharacteristic* sampleChar;
volatile bool connected = false;
volatile bool restartAdvertising = false;
volatile uint16_t echoId = 0;
uint16_t seq = 0;
uint32_t nextAt = 0;

class ServerEvents : public BLEServerCallbacks {
  void onConnect(BLEServer*) override { connected = true; }
  void onDisconnect(BLEServer*) override {
    connected = false;
    restartAdvertising = true;
  }
};

class PingEvents : public BLECharacteristicCallbacks {
  void onWrite(BLECharacteristic* c) override {
    if (c->getLength() >= 2) echoId = c->getData()[0] | (c->getData()[1] << 8);
  }
};

void setup() {
  Serial.begin(115200);
  pinMode(LED, OUTPUT);
  for (int pin : PINS) analogSetPinAttenuation(pin, ADC_11db);

  // 보드가 여러 대여도 구분되도록 고유 번호 끝 네 자리를 이름에 붙인다
  char name[20];
  snprintf(name, sizeof name, "SmartPaper-%04X", (unsigned)((ESP.getEfuseMac() >> 32) & 0xFFFF));
  BLEDevice::init(name);
  BLEServer* server = BLEDevice::createServer();
  server->setCallbacks(new ServerEvents());
  BLEService* service = server->createService(SERVICE_UUID);
  sampleChar = service->createCharacteristic(SAMPLE_UUID, BLECharacteristic::PROPERTY_NOTIFY);
  sampleChar->addDescriptor(new BLE2902());
  BLECharacteristic* ping = service->createCharacteristic(PING_UUID, BLECharacteristic::PROPERTY_WRITE | BLECharacteristic::PROPERTY_WRITE_NR);
  ping->setCallbacks(new PingEvents());
  service->start();
  BLEAdvertising* adv = BLEDevice::getAdvertising();
  adv->addServiceUUID(SERVICE_UUID);
  adv->setScanResponse(true);
  adv->setMinPreferred(0x06);  // 7.5ms 간격을 부탁한다
  BLEDevice::startAdvertising();
  nextAt = millis();
}

void readPing() {  // USB에서는 "P번호" 한 줄
  static char buf[8];
  static size_t n = 0;
  while (Serial.available()) {
    char ch = Serial.read();
    if (ch == '\n') {
      buf[n] = 0;
      if (n > 1 && buf[0] == 'P') echoId = (uint16_t)atoi(buf + 1);
      n = 0;
    } else if (n < sizeof buf - 1) {
      buf[n++] = ch;
    }
  }
}

void loop() {
  readPing();
  if (restartAdvertising) {
    restartAdvertising = false;
    delay(200);
    BLEDevice::startAdvertising();
    nextAt = millis();
  }
  if ((int32_t)(millis() - nextAt) < 0) {
    delay(1);
    return;
  }
  nextAt += PERIOD_MS;
  if ((int32_t)(millis() - nextAt) > 200) nextAt = millis();  // 밀렸으면 몰아서 보내지 않는다

  paper::Sample s;
  s.ms = millis();
  uint16_t reads[3][READS];
  for (size_t r = 0; r < READS; r++)  // 센서를 번갈아 읽어 잰 시각을 맞춘다
    for (int i = 0; i < 3; i++) reads[i][r] = analogReadMilliVolts(PINS[i]);
  for (int i = 0; i < 3; i++) s.mv[i] = paper::trimmedMean(reads[i], READS);
  s.seq = seq++;
  s.echo = echoId;

  if (connected) {
    uint8_t packet[paper::PACKET_SIZE];
    paper::encode(s, packet);
    sampleChar->setValue(packet, sizeof packet);
    sampleChar->notify();
  }
  char line[64];
  paper::formatLine(s, line, sizeof line);
  Serial.println(line);
  digitalWrite(LED, connected || (s.ms / 500) % 2);  // 기다릴 때 깜빡, 연결되면 켜짐
}
