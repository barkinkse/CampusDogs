#include <SPI.h>
#include <Adafruit_GFX.h>
#include <Adafruit_ST7735.h>
#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEUtils.h>
#include <BLEAdvertising.h>
#include <Preferences.h>
#include "PAWLINK_Boncuk_Gorseller.h"

#define SCREEN_WIDTH 160
#define SCREEN_HEIGHT 128
#define TFT_CS   5
#define TFT_DC   16
#define TFT_RST  17
#define TFT_SCLK 18
#define TFT_MOSI 23
#define DOG_ID "DOG-001"
#define DEVICE_NAME "Boncuk"
#define SERVICE_UUID "9f8c1000-6d2b-4baf-9e81-62f4d09c0001"
#define STATUS_UUID "9f8c1001-6d2b-4baf-9e81-62f4d09c0001"

// Donanimsal SPI: sabit renk testinde kararlı çalışan yöntem.
Adafruit_ST7735 display(&SPI, TFT_CS, TFT_DC, TFT_RST);
Preferences preferences;
bool awaitingSync = true;  // Reboot sonrası kayit, henüz BLE ile dogrulanmadi
BLEServer* bleServer = nullptr;
BLECharacteristic* statusCharacteristic = nullptr;
volatile uint8_t pendingStatus = 0;
volatile bool statusReceived = false;
uint8_t currentStatus = 0;
int8_t currentScreen = -1;
unsigned long lastScreenChange = 0;

// Priority order: healing, special diet, running, vision, hearing, checkup.
const uint8_t statusBits[6] = {1, 4, 2, 8, 16, 32};
const char* statusNames[6] = {
  "IYILESME SURECI", "OZEL BESLENME", "KOSMAYI SINIRLA",
  "GORME ENGELI", "ISITME ENGELI", "DUZENLI KONTROL"
};

int activeCount() {
  int count = 0;
  for (int i = 0; i < 6; ++i) if (currentStatus & statusBits[i]) ++count;
  return count;
}

int firstActive() {
  for (int i = 0; i < 6; ++i) if (currentStatus & statusBits[i]) return i;
  return -1;
}

int nextActive(int after) {
  for (int i = after + 1; i < 6; ++i)
    if (currentStatus & statusBits[i]) return i;
  return -1; // Name page after last active status.
}

// Only redraw when the status or the active page changes.
// DOG-001 remains the backend identifier; Boncuk is the BLE/display name.
void updateTFT() {
  display.fillScreen(ST77XX_BLACK);
  // Gece modu: ekran siyah, cerceve/yazi/ikon/senkron isareti yok.
  if (currentStatus & 0x40) return;
  if (currentStatus == 0 || currentScreen < 0) {
    display.drawBitmap(0, 0, normalArt, 160, 128, ST77XX_WHITE);
  } else {
    switch (currentScreen) {
      case 0: display.drawBitmap(0, 0, statusArt0, 160, 128, ST77XX_WHITE); break;
      case 1: display.drawBitmap(0, 0, statusArt1, 160, 128, ST77XX_WHITE); break;
      case 2: display.drawBitmap(0, 0, statusArt2, 160, 128, ST77XX_WHITE); break;
      case 3: display.drawBitmap(0, 0, statusArt3, 160, 128, ST77XX_WHITE); break;
      case 4: display.drawBitmap(0, 0, statusArt4, 160, 128, ST77XX_WHITE); break;
      case 5: display.drawBitmap(0, 0, statusArt5, 160, 128, ST77XX_WHITE); break;
    }
  }
  if (awaitingSync) {
    display.setTextWrap(false);
    display.setTextSize(1);
    display.setTextColor(ST77XX_YELLOW, ST77XX_BLACK);
    display.setCursor(148, 113);
    display.print('*');
  }
}

class StatusCallbacks : public BLECharacteristicCallbacks {
  void onWrite(BLECharacteristic* characteristic) override {
    String value = characteristic->getValue();
    if (value.length() == 1) {
      uint8_t incoming = (uint8_t)value[0];
      if (incoming <= 127) {
        pendingStatus = incoming;
        statusReceived = true;
      }
    }
  }
};

class ServerCallbacks : public BLEServerCallbacks {
  void onDisconnect(BLEServer* server) override {
    BLEDevice::startAdvertising();
  }
};

void setup() {
  Serial.begin(115200);
  delay(1000);
  SPI.begin(TFT_SCLK, -1, TFT_MOSI, TFT_CS);
  display.initR(INITR_BLACKTAB);
  display.setRotation(1);  // 160x128 yatay kullanim
  preferences.begin("pawlink", false);
  currentStatus = preferences.getUChar("status", 0);
  if (currentStatus > 127) currentStatus = 0;
  currentScreen = -1;
  lastScreenChange = millis();
  Serial.print("KAYITLI DURUM: ");
  Serial.println(currentStatus);
  updateTFT();

  delay(500);
  BLEDevice::init(DEVICE_NAME);
  bleServer = BLEDevice::createServer();
  bleServer->setCallbacks(new ServerCallbacks());
  BLEService* service = bleServer->createService(SERVICE_UUID);
  statusCharacteristic = service->createCharacteristic(
    STATUS_UUID, BLECharacteristic::PROPERTY_WRITE
  );
  statusCharacteristic->setCallbacks(new StatusCallbacks());
  service->start();

  BLEAdvertisementData advData;
  advData.setFlags(0x06);
  // iPhone uygulamasinin gorecegi BLE reklam adi.
  advData.setName(DEVICE_NAME);
  String manufacturerData;
  manufacturerData += (char)0xFF;
  manufacturerData += (char)0xFF;
  manufacturerData += DOG_ID;
  advData.setManufacturerData(manufacturerData);
  BLEAdvertising* advertising = BLEDevice::getAdvertising();
  advertising->setAdvertisementData(advData);
  advertising->start();
  Serial.print("BLE REKLAM ADI: ");
  Serial.println(DEVICE_NAME);
  Serial.println("PAWLINK BONCUK YATAY TFT READY");
}

void loop() {
  if (statusReceived) {
    uint8_t newStatus = pendingStatus;
    statusReceived = false;
    Serial.print("BLE DURUM ALINDI: ");
    Serial.println(newStatus);

    bool statusChanged = (newStatus != currentStatus);
    bool wasAwaitingSync = awaitingSync;
    awaitingSync = false;

    if (statusChanged) {
      currentStatus = newStatus;
      currentScreen = -1;
      lastScreenChange = millis();
      preferences.putUChar("status", currentStatus);
      Serial.println("DURUM NVS BELLEGE KAYDEDILDI");
    }

    // Ayni durum tekrar geldiginde ikon dongusu sifirlanmaz.
    if (statusChanged || wasAwaitingSync) updateTFT();
  }

  if (!(currentStatus & 0x40) && activeCount() > 0) {
    unsigned long duration = 7500UL;
    if (millis() - lastScreenChange >= duration) {
      currentScreen = nextActive(currentScreen);
      lastScreenChange = millis();
      updateTFT();
    }
  }
  delay(20);
}