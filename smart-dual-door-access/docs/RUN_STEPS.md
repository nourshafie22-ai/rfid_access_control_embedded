# Run Steps – Windows VS Code
## Smart Dual Door Access Control System

> All terminal commands use **PowerShell** or **Git Bash** inside VS Code.
> Every component runs simultaneously during normal operation.

---

## Prerequisites (install once)

| Tool | Download |
|------|---------|
| VS Code | https://code.visualstudio.com |
| VS Code PlatformIO extension | PlatformIO IDE in VS Code marketplace |
| Arduino IDE 2.x | https://www.arduino.cc/en/software |
| Python 3.11+ | https://www.python.org/downloads |
| Node.js 20 LTS | https://nodejs.org |
| Expo CLI | `npm install -g expo-cli` |
| Git | https://git-scm.com |

---

## Step 1 – Firebase Setup

1. Go to https://console.firebase.google.com
2. Create a new project (e.g. `smart-dual-door`)
3. Enable **Authentication** → Sign-in method → **Email/Password**
4. Enable **Firestore Database** → Start in production mode → choose a region
5. Go to **Project Settings** → Service accounts → **Generate new private key**
   - Save the downloaded JSON as:
     `smart-dual-door-access/backend/serviceAccountKey.json`
6. Go to **Project Settings** → Your apps → Add a **Web app**
   - Copy the `firebaseConfig` object
   - Paste it into `mobile-app/src/services/firebase.ts` (replace the placeholder `apiKey` and `appId` values)
7. Create your first admin user:
   - Authentication → Users → Add user → enter email + password
   - Note the UID
   - Firestore → Create collection `users` → Add document (ID = the UID):
     ```
     uid:    "THE_UID"
     name:   "Admin"
     email:  "admin@yourdomain.com"
     role:   "admin"
     active: true
     ```

---

## Step 2 – Python FastAPI Backend

Open a new VS Code terminal (`Ctrl+\``):

```powershell
cd smart-dual-door-access\backend

# Create virtual environment
python -m venv venv
.\venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt

# Configure environment
copy .env.example .env
# Edit .env with your SMTP credentials and ESP32-CAM IP
notepad .env

# Run server (keeps running – leave this terminal open)
uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

**Verify:** Open `http://localhost:8000/health` in your browser.
You should see: `{"status":"ok","service":"smart-dual-door-backend"}`

---

## Step 3 – Python QR Scanner

Open a **second** VS Code terminal:

```powershell
cd smart-dual-door-access\python-qr-scanner

# Create virtual environment
python -m venv venv
.\venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt

# Configure (uses config.json, NOT .env)
copy config.example.json config.json
notepad config.json
# Set esp32_base_url to http://<YOUR_ESP32_CAM_IP>
# Set backend_base_url to http://<YOUR_PC_IP>:8000

# Run scanner (keep running – leave this terminal open)
python scanner.py
```

The scanner will print errors until the ESP32-CAM is online. That is expected.

---

## Step 4 – ESP32-CAM Firmware (PlatformIO)

1. Open VS Code → PlatformIO icon in sidebar → **Open Project**
   - Navigate to `smart-dual-door-access\esp32cam-platformio`

2. Edit `src/main.cpp`:
   - Set `WIFI_SSID` and `WIFI_PASS`
   - Set `BACKEND_URL` to your PC's local IP + port (e.g. `http://192.168.1.50:8000`)
     > Find your PC IP: run `ipconfig` in PowerShell, look for IPv4 Address

3. **Wire for upload:**
   - Connect FTDI adapter (3.3V logic): TX→RX, RX→TX, GND→GND, 3.3V→3.3V
   - Bridge **GPIO 0 → GND** to enter boot mode
   - Power the ESP32-CAM

4. In PlatformIO sidebar → **Upload** (or press `Ctrl+Alt+U`)

5. After upload:
   - **Remove** the GPIO 0 → GND bridge
   - Press RST button (or power cycle)
   - Open PlatformIO Serial Monitor → select 115200 baud
   - You should see: `WiFi connected: 192.168.1.XXX` and `HTTP server started`

6. Note the IP address printed. Update `ESP32_IP` in `python-qr-scanner/.env` and update
   `ESP32_CAM_BASE_URL` in `backend/.env`.

---

## Step 5 – STM32 Blue Pill Firmware (Arduino IDE)

1. Open **Arduino IDE 2.x**

2. Install STM32 board support:
   - File → Preferences → Additional Board Manager URLs:
     ```
     https://github.com/stm32duino/BoardManagerFiles/raw/main/package_stmicroelectronics_index.json
     ```
   - Tools → Board Manager → search **STM32** → install **STM32 MCU based boards**

3. Install libraries (Tools → Manage Libraries):
   - Search **MFRC522** by GithubCommunity → Install
   - **Servo** is built-in with STM32duino

4. Open `smart-dual-door-access\stm32-bluepill-arduino\rfid_door.ino`

5. Select board:
   - Tools → Board → STM32 MCU based boards → **Generic STM32F1 series**
   - Tools → Board part number → **Generic F103C8Tx** (Blue Pill 64KB or 128KB)
   - Tools → Upload method → **STM32CubeProgrammer (Serial)** or **STLink**

6. **Wiring for serial upload:**
   - Connect USB-to-Serial adapter to PA9 (RX on adapter), PA10 (TX on adapter), GND
   - Set BOOT0 jumper to 1 (HIGH) on Blue Pill

7. Select the correct COM port → Upload

8. After upload: set BOOT0 back to 0, press RST
   - Open Serial Monitor at 9600 baud
   - You should see: `=== RFID Door System Ready ===`

9. Scan an RFID card → watch Serial Monitor output

---

## Step 6 – Mobile App (Expo React Native)

Open a **third** VS Code terminal:

```powershell
cd smart-dual-door-access\mobile-app

# Install dependencies
npm install

# Start Expo development server
npx expo start
```

**On Android:**
1. Install **Expo Go** from Google Play Store
2. Scan the QR code shown in the terminal with Expo Go
   (make sure phone and PC are on the same WiFi network)

**On Android emulator (VS Code):**
- Press `a` in the Expo terminal to open in Android emulator (requires Android Studio)

**Build standalone APK:**
```powershell
npm install -g eas-cli
eas login
eas build --platform android --profile preview
```

---

## Step 7 – Verify the full system

### Test QR door flow:
1. Open mobile app → Log in → QR Access tab
2. Press **Generate QR Code**
3. The Python scanner should detect and print: `✓ Access GRANTED – opening door`
4. Check Firebase Console → Firestore → `events` collection for a new `QR_GRANTED` document
5. Check ESP32-CAM serial monitor – servo should have moved

### Test RFID door flow:
1. Scan the authorised card (43 56 C5 AA) on the STM32 RFID reader
2. STM32 serial monitor shows `[GRANTED]`
3. ESP32-CAM serial monitor shows `[UART] Received: RFID_GRANTED:43 56 C5 AA`
4. Firebase → `events` → new `RFID_GRANTED` document

### Test alarm flow:
1. Scan 3 wrong RFID cards in a row
2. STM32 sends `ALARM:RFID:3_WRONG_ATTEMPTS:<uid>`
3. Backend creates document in `alarms` collection
4. Admin receives email alert
5. Mobile app → Alarms tab → alarm appears

---

## Port / Firewall note (Windows)

The FastAPI backend runs on port 8000. If ESP32-CAM cannot reach it, allow the port:

```powershell
# Run as Administrator
netsh advfirewall firewall add rule name="FastAPI 8000" dir=in action=allow protocol=TCP localport=8000
```

---

## Environment variables summary

### `backend/.env`
```
FIREBASE_SERVICE_ACCOUNT_PATH=serviceAccountKey.json
ADMIN_EMAIL=admin@yourdomain.com
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=you@gmail.com
SMTP_PASS=your_16_char_app_password
ESP32_CAM_BASE_URL=http://192.168.1.55
BACKEND_BASE_URL=http://192.168.1.20:8000
```

> SMTP fields are optional – if left empty the backend starts normally and skips email alerts.

### `python-qr-scanner/config.json`
```json
{
  "esp32_base_url": "http://192.168.1.55",
  "backend_base_url": "http://192.168.1.20:8000",
  "scan_cooldown_seconds": 3.0,
  "fetch_interval_seconds": 0.5,
  "http_timeout_seconds": 5.0
}
```

> Copy from `config.example.json`. Never commit `config.json` (it is gitignored).

---

## Troubleshooting

| Problem | Solution |
|---------|----------|
| ESP32-CAM won't upload | GPIO 0 must be bridged to GND before powering on for boot mode |
| ESP32 reboots randomly | Underpowered – use a 5V 2A dedicated supply |
| Camera returns 503 | Camera init failed; check pin solder joints |
| STM32 RFID not reading | Check SPI wiring, especially SDA=PA4 and RST=PB1 |
| Backend exits at startup | `serviceAccountKey.json` not found – place file in `backend/` and check `FIREBASE_SERVICE_ACCOUNT_PATH` in `.env` |
| Firestore index error | Click the link in the error message to auto-create the composite index |
| SMTP email fails | Use Gmail App Password (not account password); enable 2FA first |
| Mobile app can't reach backend | Ensure phone + PC on same WiFi, firewall rule added |
| QR scanner shows "unreachable" | Verify ESP32 IP, scanner `.env` ESP32_IP setting |
