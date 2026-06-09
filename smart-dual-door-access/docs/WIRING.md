# Wiring Guide – Smart Dual Door Access Control

## Common ground rule
**All GND pins across every board (STM32, ESP32-CAM, RFID, servos, LEDs, buzzer) must share a single common GND.**
Use a breadboard rail or a star-ground connection.

---

## Door 1 – STM32 Blue Pill

### RFID RC522 ↔ STM32 (SPI1)

| RC522 Pin | STM32 Pin | Note |
|-----------|-----------|------|
| VCC       | 3.3V      | **Never 5V – it damages the RC522** |
| GND       | GND       | Common ground |
| SDA (SS)  | PA4       | Chip select |
| SCK       | PA5       | SPI clock |
| MISO      | PA6       | SPI data out |
| MOSI      | PA7       | SPI data in |
| RST       | PB1       | Reset |
| IRQ       | Not connected | |

### RFID Door Servo ↔ STM32

| Servo Wire | STM32 Pin | Note |
|------------|-----------|------|
| Signal (orange/yellow) | PB0 | PWM capable |
| VCC (red)  | 5V external supply | Do **not** power from STM32 5V |
| GND (black/brown) | GND (common) | |

> Use a separate 5V 2A power supply for servos. The STM32's on-board 5V regulator cannot supply enough current.

### LEDs ↔ STM32

| Component | STM32 Pin | Resistor |
|-----------|-----------|----------|
| Green LED anode | PB12 | 220 Ω to GND |
| Red LED anode   | PB13 | 220 Ω to GND |

### Buzzer ↔ STM32

| Component | STM32 Pin | Note |
|-----------|-----------|------|
| Buzzer + (active) | PB11 | Direct drive (passive buzzer needs NPN transistor) |
| Buzzer – | GND | |

> For a **passive buzzer**: connect PB11 → base of NPN (2N2222) via 1kΩ, collector → buzzer+ → 5V, emitter → GND.

### STM32 UART1 ↔ ESP32-CAM

| STM32 Pin | ESP32-CAM Pin | Direction |
|-----------|---------------|-----------|
| PA9 (TX1) | GPIO 13 (RX)  | STM32 → ESP32 |
| PA10 (RX1)| GPIO 15 (TX)  | ESP32 → STM32 |
| GND       | GND           | Common |

> Both boards must share GND. Logic level: both 3.3V – no level shifter needed.

---

## Door 2 – ESP32-CAM (AI Thinker)

### Power

| Source | ESP32-CAM Pin | Note |
|--------|---------------|------|
| 5V supply | 5V pin | Use dedicated 5V 2A supply |
| GND | GND | Common |

> ESP32-CAM can draw up to 300 mA during WiFi bursts. A weak USB adapter will cause resets.

### Green LED

| Component | ESP32-CAM Pin | Note |
|-----------|---------------|------|
| LED anode | GPIO 2 | 220 Ω series resistor to GND |
| LED cathode → resistor → GND | – | |

### Red / Flash LED

| Component | ESP32-CAM Pin | Note |
|-----------|---------------|------|
| GPIO 4 | Flash LED (onboard) | Extremely bright – use with caution, or replace with external red LED + 220 Ω |

### Buzzer

| Component | ESP32-CAM Pin | Note |
|-----------|---------------|------|
| Buzzer signal | GPIO 12 | ⚠️ GPIO 12 is a **boot strapping pin** – keep buzzer at GND (LOW) at boot. Use NPN transistor. |

> **GPIO 12 boot note:** If GPIO 12 is pulled HIGH at power-on, ESP32 will use a 1.8V flash voltage and refuse to boot.
> Solution: drive the buzzer via an NPN transistor (e.g. 2N2222):
> GPIO 12 → 1 kΩ → base; collector → buzzer + → 3.3V/5V; emitter → GND.
> This way GPIO 12 starts LOW (transistor off) during boot.

### QR Door Servo

| Servo Wire | ESP32-CAM Pin | Note |
|------------|---------------|------|
| Signal | GPIO 14 | PWM |
| VCC | 5V external | Separate supply |
| GND | GND (common) | |

### UART2 to STM32

| ESP32-CAM Pin | STM32 Pin | Direction |
|---------------|-----------|-----------|
| GPIO 13 (RX2) | PA9 (TX1) | STM32 → ESP32 |
| GPIO 15 (TX2) | PA10 (RX1)| ESP32 → STM32 |
| GND | GND | Common |

---

## Power Architecture

```
Mains / USB-C PD
  │
  ├─ 5V 2A regulator / adapter ──→ STM32 5V, RFID servo, QR servo
  │
  ├─ 5V 2A adapter ──────────────→ ESP32-CAM 5V pin
  │
  └─ Common GND bus ──────────────→ All boards
```

---

## Quick checklist before first power-on

- [ ] RFID RC522 connected to 3.3V (never 5V)
- [ ] All GND wires connected to common rail
- [ ] STM32 PA9 ↔ ESP32 GPIO 13 (cross-wired)
- [ ] STM32 PA10 ↔ ESP32 GPIO 15 (cross-wired)
- [ ] Servo power from external 5V, not from MCU
- [ ] GPIO 12 buzzer transistor prevents HIGH at ESP32 boot
- [ ] ESP32-CAM powered from dedicated 5V 2A supply
