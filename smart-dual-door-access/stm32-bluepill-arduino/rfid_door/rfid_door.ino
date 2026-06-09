/*
 * ============================================================
 *  Smart Dual Door – Door 1 (RFID)
 *  Board  : STM32 Blue Pill  (STM32F103C8Tx)
 *  IDE    : Arduino IDE 2.x with STM32duino core
 *  Board  : Generic STM32F1 series → Generic F103C8Tx
 * ============================================================
 *
 *  Libraries (install via Library Manager):
 *    - MFRC522  by GithubCommunity
 *    - Servo    (built-in with STM32duino)
 *
 *  Serial  → USB virtual COM  (debug,  9600 baud)
 *  Serial1 → UART1 PA9=TX / PA10=RX  (ESP32-CAM, 115200 baud)
 *            PA9  TX → ESP32-CAM GPIO13 RX
 *            PA10 RX ← ESP32-CAM GPIO15 TX
 *
 *  RFID RC522 (SPI1):
 *    SDA/SS → PA4   SCK  → PA5
 *    MISO   → PA6   MOSI → PA7
 *    RST    → PB1   VCC  → 3.3V only (NEVER 5V)
 *
 *  Actuators:
 *    Servo     → PB0   Green LED → PB12
 *    Red LED   → PB13  Buzzer    → PB11
 *
 *  All GND pins must share a common ground.
 * ============================================================
 */

#include <SPI.h>
#include <MFRC522.h>
#include <Servo.h>

// ── Pin map ────────────────────────────────────────────────
#define RFID_SS    PA4
#define RFID_RST   PB1
#define SERVO_PIN  PB0
#define GREEN_LED  PB12
#define RED_LED    PB13
#define BUZZER     PB11

// ── Authorised UID allowlist ───────────────────────────────
// Add more rows for additional authorised cards:  {0xAA, 0xBB, 0xCC, 0xDD}
const byte ALLOWED_UIDS[][4] = {
  {0x43, 0x56, 0xC5, 0xAA}
};
const int ALLOWED_COUNT = sizeof(ALLOWED_UIDS) / sizeof(ALLOWED_UIDS[0]);

// ── Objects ────────────────────────────────────────────────
MFRC522 rfid(RFID_SS, RFID_RST);
Servo   doorServo;

// ── Runtime state ──────────────────────────────────────────
int  wrongAttempts = 0;
const int MAX_WRONG = 3;
unsigned long lastCardMs = 0;
const unsigned long DEBOUNCE_MS = 2000;

// ══════════════════════════════════════════════════════════
//  BUZZER – manual PWM (compatible with all STM32 timer configs)
// ══════════════════════════════════════════════════════════
void playTone(uint32_t freq, uint32_t durationMs) {
  if (freq == 0) { delay(durationMs); return; }
  uint32_t halfUs = 500000UL / freq;
  uint32_t cycles = (uint32_t)freq * durationMs / 1000UL;
  for (uint32_t i = 0; i < cycles; i++) {
    digitalWrite(BUZZER, HIGH); delayMicroseconds(halfUs);
    digitalWrite(BUZZER, LOW);  delayMicroseconds(halfUs);
  }
}

void buzzerSuccess() {
  playTone(1000, 120); delay(40);
  playTone(1500, 120); delay(40);
  playTone(2000, 300);
}

void buzzerDenied() {
  playTone(400, 500);
}

void buzzerAlarm() {
  for (int i = 0; i < 6; i++) {
    playTone(600, 220); delay(60);
    playTone(950, 220); delay(60);
  }
}

// ══════════════════════════════════════════════════════════
//  SERVO – gradual movement for realistic door feel
// ══════════════════════════════════════════════════════════
void servoOpen() {
  for (int pos = 0; pos <= 90; pos += 3) {
    doorServo.write(pos);
    delay(20);
  }
}

void servoClose() {
  for (int pos = 90; pos >= 0; pos -= 3) {
    doorServo.write(pos);
    delay(20);
  }
}

// ══════════════════════════════════════════════════════════
//  UID HELPERS
// ══════════════════════════════════════════════════════════
String uidToString(MFRC522::Uid &uid) {
  String s = "";
  for (byte i = 0; i < uid.size; i++) {
    if (uid.uidByte[i] < 0x10) s += "0";
    s += String(uid.uidByte[i], HEX);
    if (i < uid.size - 1) s += " ";
  }
  s.toUpperCase();
  return s;
}

bool isAuthorised(MFRC522::Uid &uid) {
  for (int a = 0; a < ALLOWED_COUNT; a++) {
    bool match = (uid.size == 4);
    for (int b = 0; b < 4 && match; b++) {
      if (uid.uidByte[b] != ALLOWED_UIDS[a][b]) match = false;
    }
    if (match) return true;
  }
  return false;
}

// ══════════════════════════════════════════════════════════
//  ACCESS FLOWS
// ══════════════════════════════════════════════════════════
void grantAccess(const String &uid) {
  Serial.println(">>> ACCESS GRANTED  UID: " + uid);

  // Notify ESP32-CAM BEFORE the 5-second door hold
  Serial1.println("RFID_GRANTED:" + uid);

  digitalWrite(RED_LED,   LOW);
  digitalWrite(GREEN_LED, HIGH);
  buzzerSuccess();
  servoOpen();

  delay(5000);           // door stays open 5 seconds

  servoClose();
  digitalWrite(GREEN_LED, LOW);
  digitalWrite(RED_LED,   HIGH);   // return to standby

  wrongAttempts = 0;
}

void denyAccess(const String &uid) {
  wrongAttempts++;
  Serial.println(">>> ACCESS DENIED   UID: " + uid +
                 "  (attempt " + String(wrongAttempts) + "/" + String(MAX_WRONG) + ")");

  Serial1.println("RFID_DENIED:" + uid);

  // Triple-flash red LED
  for (int i = 0; i < 3; i++) {
    digitalWrite(RED_LED, LOW);  delay(70);
    digitalWrite(RED_LED, HIGH); delay(70);
  }
  buzzerDenied();

  if (wrongAttempts >= MAX_WRONG) triggerAlarm(uid);
}

void triggerAlarm(const String &uid) {
  Serial.println("!!! ALARM  3 consecutive wrong attempts  Last UID: " + uid);

  // Send UART line BEFORE the blocking alarm buzzer
  Serial1.println("ALARM:RFID:3_WRONG_ATTEMPTS:" + uid);

  buzzerAlarm();
  wrongAttempts = 0;
}

// ══════════════════════════════════════════════════════════
//  SETUP
// ══════════════════════════════════════════════════════════
void setup() {
  Serial.begin(9600);       // USB debug  – 9600 baud
  Serial1.begin(115200);    // UART1 PA9/PA10 → ESP32-CAM – 115200 baud

  SPI.begin();
  rfid.PCD_Init();
  rfid.PCD_DumpVersionToSerial();   // prints MFRC522 firmware version to Serial

  doorServo.attach(SERVO_PIN);
  doorServo.write(0);               // fully closed at startup

  pinMode(GREEN_LED, OUTPUT);
  pinMode(RED_LED,   OUTPUT);
  pinMode(BUZZER,    OUTPUT);
  digitalWrite(GREEN_LED, LOW);
  digitalWrite(RED_LED,   HIGH);    // standby = red on
  digitalWrite(BUZZER,    LOW);

  Serial.println("========================================");
  Serial.println("  STM32 RFID Door  –  Ready");
  Serial.println("  Authorised UIDs : " + String(ALLOWED_COUNT));
  Serial.println("  UART1 @115200   : PA9(TX)->GPIO13  PA10(RX)<-GPIO15");
  Serial.println("  Debug Serial    : 9600 baud");
  Serial.println("  Scan a card to test.");
  Serial.println("========================================");
}

// ══════════════════════════════════════════════════════════
//  MAIN LOOP
// ══════════════════════════════════════════════════════════
void loop() {
  // Debounce: skip if we just processed a card recently
  if (millis() - lastCardMs < DEBOUNCE_MS) return;

  if (!rfid.PICC_IsNewCardPresent()) return;
  if (!rfid.PICC_ReadCardSerial())   return;

  lastCardMs = millis();

  String uid = uidToString(rfid.uid);
  Serial.println("Card detected  UID: " + uid);

  if (isAuthorised(rfid.uid)) {
    grantAccess(uid);
  } else {
    denyAccess(uid);
  }

  rfid.PICC_HaltA();
  rfid.PCD_StopCrypto1();
}
