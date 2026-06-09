/*
 * Smart Dual Door Access Control – Door 2 Controller
 * Hardware : AI Thinker ESP32-CAM
 * Framework: Arduino (PlatformIO)
 *
 * Pin mapping (DO NOT CHANGE):
 *   GREEN_LED  = GPIO 2   (onboard small LED)
 *   RED_LED    = GPIO 4   (onboard flash LED)
 *   BUZZER     = GPIO 12
 *   SERVO      = GPIO 14
 *
 * UART2 to/from STM32 Blue Pill:
 *   UART2 RX = GPIO 13  ← STM32 PA9 (STM32 UART1 TX)
 *   UART2 TX = GPIO 15  → STM32 PA10 (STM32 UART1 RX)
 *   Baud: 115200
 *
 * HTTP endpoints served on port 80:
 *   GET /cam-lo.jpg  – JPEG snapshot for Python QR scanner
 *   GET /open        – open QR door (servo + LED + buzzer)
 *   GET /invalid     – play error feedback
 *   GET /health      – JSON status
 *
 * On UART message from STM32:
 *   RFID_GRANTED:<uid>          → POST /api/rfid/event  (backend)
 *   RFID_DENIED:<uid>           → POST /api/rfid/event  (backend)
 *   ALARM:RFID:3_WRONG_ATTEMPTS → POST /api/alarms      (backend)
 */

#include <Arduino.h>
#include <WiFi.h>
#include <WebServer.h>
#include <HTTPClient.h>
#include <ESP32Servo.h>
#include "esp_camera.h"

// ── WiFi credentials ────────────────────────────────────────────────────────
#define WIFI_SSID "O"
#define WIFI_PASS "12345678"

// ── Backend base URL (no trailing slash) ───────────────────────────────────
#define BACKEND_URL "http://172.20.10.2:8000"

// ── User-facing pin definitions (DO NOT CHANGE) ────────────────────────────
#define GREEN_LED  2
#define RED_LED    4
#define BUZZER    12
#define SERVO_PIN 14

// ── UART2 pins for STM32 communication ────────────────────────────────────
#define UART2_RX  13   // receives from STM32 PA9 (TX)
#define UART2_TX  15   // sends to STM32 PA10 (RX)

// ── AI Thinker camera pin map ──────────────────────────────────────────────
#define PWDN_GPIO_NUM    32
#define RESET_GPIO_NUM   -1
#define XCLK_GPIO_NUM     0
#define SIOD_GPIO_NUM    26
#define SIOC_GPIO_NUM    27
#define Y9_GPIO_NUM      35
#define Y8_GPIO_NUM      34
#define Y7_GPIO_NUM      39
#define Y6_GPIO_NUM      36
#define Y5_GPIO_NUM      21
#define Y4_GPIO_NUM      19
#define Y3_GPIO_NUM      18
#define Y2_GPIO_NUM       5
#define VSYNC_GPIO_NUM   25
#define HREF_GPIO_NUM    23
#define PCLK_GPIO_NUM    22

// ── Objects ────────────────────────────────────────────────────────────────
WebServer server(80);
Servo     doorServo;
bool      doorBusy = false;   // prevent concurrent /open calls

// ── Camera init ────────────────────────────────────────────────────────────
bool initCamera() {
  camera_config_t cfg;
  cfg.ledc_channel = LEDC_CHANNEL_0;
  cfg.ledc_timer   = LEDC_TIMER_0;
  cfg.pin_d0       = Y2_GPIO_NUM;
  cfg.pin_d1       = Y3_GPIO_NUM;
  cfg.pin_d2       = Y4_GPIO_NUM;
  cfg.pin_d3       = Y5_GPIO_NUM;
  cfg.pin_d4       = Y6_GPIO_NUM;
  cfg.pin_d5       = Y7_GPIO_NUM;
  cfg.pin_d6       = Y8_GPIO_NUM;
  cfg.pin_d7       = Y9_GPIO_NUM;
  cfg.pin_xclk     = XCLK_GPIO_NUM;
  cfg.pin_pclk     = PCLK_GPIO_NUM;
  cfg.pin_vsync    = VSYNC_GPIO_NUM;
  cfg.pin_href     = HREF_GPIO_NUM;
  cfg.pin_sscb_sda = SIOD_GPIO_NUM;
  cfg.pin_sscb_scl = SIOC_GPIO_NUM;
  cfg.pin_pwdn     = PWDN_GPIO_NUM;
  cfg.pin_reset    = RESET_GPIO_NUM;
  cfg.xclk_freq_hz = 20000000;
  cfg.pixel_format = PIXFORMAT_JPEG;
  cfg.frame_size   = FRAMESIZE_VGA;   // 640×480
  cfg.jpeg_quality = 10;              // 0–63 lower = better
  cfg.fb_count     = 1;

  esp_err_t err = esp_camera_init(&cfg);
  if (err != ESP_OK) {
    Serial.printf("[CAM] Init failed: 0x%x\n", err);
    return false;
  }
  Serial.println("[CAM] Initialised OK");
  return true;
}

// ── Buzzer helpers (active buzzer: digital HIGH/LOW) ─────────────────────
void buzzerBeep(int count, int onMs, int offMs) {
  for (int i = 0; i < count; i++) {
    digitalWrite(BUZZER, HIGH);
    delay(onMs);
    digitalWrite(BUZZER, LOW);
    if (i < count - 1) delay(offMs);
  }
}

void buzzerSuccess() {
  buzzerBeep(2, 100, 50);
  delay(60);
  buzzerBeep(1, 400, 0);
}

void buzzerError() {
  buzzerBeep(3, 350, 120);
}

// ── Servo helpers ──────────────────────────────────────────────────────────
void servoOpen() {
  doorServo.attach(SERVO_PIN);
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
  doorServo.detach();   // release PWM signal to prevent servo jitter
}

// ── HTTP POST helper ──────────────────────────────────────────────────────
void postToBackend(const char* path, const String& jsonBody) {
  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("[HTTP] WiFi not connected, skip POST");
    return;
  }
  HTTPClient http;
  String url = String(BACKEND_URL) + path;
  http.begin(url);
  http.addHeader("Content-Type", "application/json");
  http.setTimeout(5000);
  int code = http.POST(jsonBody);
  if (code > 0) {
    Serial.printf("[HTTP] POST %s → %d\n", path, code);
  } else {
    Serial.printf("[HTTP] POST %s failed: %s\n", path, http.errorToString(code).c_str());
  }
  http.end();
}

// ── UART message handler ─────────────────────────────────────────────────
void handleUartLine(const String& line) {
  Serial.println("[UART] Received: " + line);

  if (line.startsWith("RFID_GRANTED:")) {
    String uid = line.substring(13);
    uid.trim();
    String body = "{\"type\":\"RFID_GRANTED\",\"doorId\":\"rfid_door\",\"uidOrQr\":\"" + uid + "\",\"message\":\"RFID granted – " + uid + "\"}";
    postToBackend("/api/rfid/event", body);

  } else if (line.startsWith("RFID_DENIED:")) {
    String uid = line.substring(12);
    uid.trim();
    String body = "{\"type\":\"RFID_DENIED\",\"doorId\":\"rfid_door\",\"uidOrQr\":\"" + uid + "\",\"message\":\"RFID denied – " + uid + "\"}";
    postToBackend("/api/rfid/event", body);

  } else if (line.startsWith("ALARM:RFID:")) {
    // e.g. ALARM:RFID:3_WRONG_ATTEMPTS:43 56 C5 AA
    String body = "{\"doorId\":\"rfid_door\",\"type\":\"RFID_ALARM\",\"reason\":\"" + line + "\",\"attempts\":3,\"status\":\"active\"}";
    postToBackend("/api/alarms", body);
  }
}

// ── HTTP handlers ─────────────────────────────────────────────────────────

void handleCamLoJpg() {
  camera_fb_t* fb = esp_camera_fb_get();
  if (!fb) {
    server.send(503, "text/plain", "Camera capture failed");
    return;
  }
  server.sendHeader("Content-Type",        "image/jpeg");
  server.sendHeader("Cache-Control",       "no-cache");
  server.sendHeader("X-Content-Timestamp", String(millis()));
  server.sendHeader("Access-Control-Allow-Origin", "*");
  server.send_P(200, "image/jpeg",
                reinterpret_cast<const char*>(fb->buf),
                static_cast<int>(fb->len));
  esp_camera_fb_return(fb);
}

void handleOpen() {
  if (doorBusy) {
    server.send(409, "application/json", "{\"status\":\"busy\",\"message\":\"Door already opening\"}");
    return;
  }
  doorBusy = true;
  server.send(200, "application/json", "{\"status\":\"opening\",\"message\":\"QR door opening\"}");

  Serial.println("[DOOR] /open triggered");

  // LED feedback
  digitalWrite(RED_LED,   LOW);
  digitalWrite(GREEN_LED, HIGH);

  buzzerSuccess();

  // Open servo
  servoOpen();

  // Hold open 5 seconds
  delay(5000);

  // Close servo and restore LEDs
  servoClose();
  digitalWrite(GREEN_LED, LOW);
  digitalWrite(RED_LED,   HIGH);

  doorBusy = false;
  Serial.println("[DOOR] Door closed");
}

void handleInvalid() {
  server.send(200, "application/json", "{\"status\":\"invalid\",\"message\":\"Invalid QR feedback\"}");

  Serial.println("[DOOR] /invalid triggered");

  // Red LED stays on; flash it
  for (int i = 0; i < 3; i++) {
    digitalWrite(RED_LED, LOW);
    delay(80);
    digitalWrite(RED_LED, HIGH);
    delay(80);
  }

  buzzerError();
}

void handleHealth() {
  String ip   = WiFi.localIP().toString();
  String rssi = String(WiFi.RSSI());
  String body = "{\"status\":\"ok\",\"device\":\"ESP32-CAM\","
                "\"ip\":\"" + ip + "\","
                "\"rssi\":" + rssi + ","
                "\"uptime_s\":" + String(millis() / 1000) + "}";
  server.send(200, "application/json", body);
}

void handleNotFound() {
  server.send(404, "text/plain", "Not found");
}

// ── WiFi connection ───────────────────────────────────────────────────────
void connectWiFi() {
  Serial.printf("[WiFi] Connecting to %s", WIFI_SSID);
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);

  int retries = 0;
  while (WiFi.status() != WL_CONNECTED && retries < 40) {
    delay(500);
    Serial.print(".");
    retries++;
    // Blink red LED while connecting
    digitalWrite(RED_LED, !digitalRead(RED_LED));
  }

  if (WiFi.status() == WL_CONNECTED) {
    digitalWrite(RED_LED, HIGH);
    Serial.println("\n[WiFi] Connected!");
    Serial.println("[WiFi] IP: " + WiFi.localIP().toString());
  } else {
    Serial.println("\n[WiFi] Failed – restarting in 5s");
    delay(5000);
    ESP.restart();
  }
}

// ── Setup ─────────────────────────────────────────────────────────────────
void setup() {
  Serial.begin(115200);
  delay(200);
  Serial.println("\n=== ESP32-CAM QR Door Controller ===");

  // UART2 for STM32
  Serial2.begin(115200, SERIAL_8N1, UART2_RX, UART2_TX);
  Serial.printf("[UART2] RX=GPIO%d  TX=GPIO%d  @115200\n", UART2_RX, UART2_TX);

  // GPIO init
  pinMode(GREEN_LED, OUTPUT);
  pinMode(RED_LED,   OUTPUT);
  pinMode(BUZZER,    OUTPUT);
  digitalWrite(GREEN_LED, LOW);
  digitalWrite(RED_LED,   HIGH);  // standby = red on
  digitalWrite(BUZZER,    LOW);

  // WiFi
  connectWiFi();

  // Camera
  if (!initCamera()) {
    Serial.println("[CAM] Camera init failed. Rebooting...");
    delay(2000);
    ESP.restart();
  }

  // Web server routes
  server.on("/cam-lo.jpg", HTTP_GET, handleCamLoJpg);
  server.on("/open",       HTTP_GET, handleOpen);
  server.on("/invalid",    HTTP_GET, handleInvalid);
  server.on("/health",     HTTP_GET, handleHealth);
  server.onNotFound(handleNotFound);
  server.begin();

  Serial.println("[HTTP] Server started on port 80");
  Serial.println("[HTTP] Endpoints: /cam-lo.jpg  /open  /invalid  /health");
}

// ── Loop ──────────────────────────────────────────────────────────────────
void loop() {
  // Handle HTTP clients
  server.handleClient();

  // Read UART from STM32 (non-blocking)
  if (Serial2.available()) {
    String line = Serial2.readStringUntil('\n');
    line.trim();
    if (line.length() > 0) {
      handleUartLine(line);
    }
  }

  // Reconnect WiFi if dropped
  static unsigned long lastWifiCheck = 0;
  if (millis() - lastWifiCheck > 30000) {
    lastWifiCheck = millis();
    if (WiFi.status() != WL_CONNECTED) {
      Serial.println("[WiFi] Reconnecting...");
      WiFi.reconnect();
    }
  }
}
