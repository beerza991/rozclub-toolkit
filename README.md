# ROZ Club Multi-Platform Toolkit (macOS / Android / iPadOS)

รวมเครื่องมือและแนวทางปรับแต่งสำหรับเล่น/เปิดจอ **ROZ Club (`https://play.rozclub.com/`)** ให้ลื่น เสถียร และจัดการง่ายทั้งบน **macOS**, **Android** และ **iPadOS**

> [!NOTE]
> **ปลอดภัย 100% — ทำงานเฉพาะฝั่ง UI ของเบราว์เซอร์และการจูนระบบเครื่องเท่านั้น**
> ไม่มีการแก้ไขโค้ดเกม ไม่มีการอ่าน/เขียนหน่วยความจำเกม ไม่มี Auto-Clicker และไม่มีสคริปต์ช่วยเล่นอัตโนมัติ

---

## ตารางสรุปความสามารถแต่ละแพลตฟอร์ม

| ฟีเจอร์ | macOS (`Chrome / Brave`) | Android (`Lemur / Mises`) | iPadOS (`Safari + Userscripts`) |
|---|:---:|:---:|:---:|
| แยกโปรไฟล์ + แยก GPU Process หลายจอ | ✅ | — | — |
| แสดงเลขจอบน Title Bar + แถบ HUD | ✅ | ✅ | ✅ |
| เวลาที่เปิดจอ (`Uptime`), สถานะเน็ต, `FPS` | ✅ | ✅ | ✅ |
| ค่า RAM ฝั่งเว็บ (`JS Heap MB`) | ✅ | ✅ | ❌ *(WebKit ปิดกั้น)* |
| ปุ่ม `🔄 รีเฟรช` & `🧹 Hard Reload` | ✅ | ✅ | ✅ |
| ปุ่ม `🔊/🔇 ปิดเสียงเฉพาะจอ` | ✅ | ✅ | ❌ *(ใช้ปุ่มข้างเครื่อง)* |
| ปุ่ม `🔒 ล็อกทัชสกรีน` + `🌙 หรี่จอ` | — | ✅ | ✅ |
| บูตเข้าเกมบน Safari ได้เลยไม่เด้ง Home | — | — | ✅ (`v1.8`) |

---

## 1. macOS — แอป Dock แยกโปรไฟล์ + Title Bar Monitor + HUD

แก้ปัญหาเปิดหลายจอในเบราว์เซอร์โปรไฟล์เดียวแล้ว GPU คอขวด/กระตุกตอนเปิดข้ามคืน ด้วยการแยกสร้างเป็นแอป `.app` บน Dock ของแต่ละจอ (`$HOME/BraveGame1`, `BraveGame2`, `BraveGame3` และ `ROZ Club` สำหรับ Chrome) พร้อมไอคอนเฉพาะตัว, แฟล็ก `--disable-background-*` (ไม่ลดความเร็วเมื่อพับ/บังจอ), และ Extension **ROZ Bot HUD**

### วิธีติดตั้งบน Mac
```bash
cd macos
chmod +x install-macos-apps.sh
./install-macos-apps.sh --dock
```

**ตัวเลือกเพิ่มเติม:**
- `--dir <path>` : กำหนดโฟลเดอร์ปลายทางสำหรับเก็บไฟล์ `.app` (ค่าเริ่มต้น `$HOME/Applications`)
- `--count <N>` : จำนวนจอ Brave ที่ต้องการสร้าง (ค่าเริ่มต้น `3`)
- `--dock` : ปักหมุดแอปทั้งหมดลงบน macOS Dock อัตโนมัติ

> [!TIP]
> **คำแนะนำลดอาการกระตุกเมื่อเปิดข้ามคืน**
> - แยกจอละ 1 แอป (`ROZ Brave 1`, `2`, `3`) เพื่อแยก **GPU Process** ออกจากกัน
> - ปรับกราฟิกในเกมเป็นระดับต่ำ/ปิดเอฟเฟกต์ตอนปล่อยจอทิ้งไว้
> - กดปุ่ม `🔄 รีเฟรช` หรือ `🧹 Hard` บนแถบ HUD ทุก 6–8 ชั่วโมงเพื่อล้างหน่วยความจำสะสมของ WebGL/Texture

---

## 2. Android — ROZ Bot HUD (`v1.3`) + จูนเครื่องผ่าน ADB

ไฟล์อยู่ในโฟลเดอร์ `android/`:
- `ROZ-Bot-HUD-Android.zip` (`v1.3`) — Extension สำหรับเบราว์เซอร์ Chromium ที่รองรับส่วนเสริม (เช่น **Lemur Browser**, **Mises Browser**)
- `roz-bot-hud.user.js` (`v1.3`) — Userscript สำหรับ Tampermonkey / Violentmonkey
- `optimize-android-adb.sh` — สคริปต์จูนเครื่อง Android ผ่าน `adb` (ต้องเปิด USB Debugging)

### วิธีใช้งานบน Android
1. ติดตั้ง **Lemur Browser** หรือ **Mises Browser** จาก Play Store
2. เปิด `chrome://extensions` → เปิด **Developer mode** → กด **Load unpacked / + from .zip** แล้วเลือกไฟล์ `ROZ-Bot-HUD-Android.zip`
3. เข้า `https://play.rozclub.com/` → กางแถบ **📱 ROZ** เพื่อใช้งานปุ่ม **`🔒 ล็อก`**, **`🌙 หรี่จอ`**, **`🔄`**, **`🧹 Hard`**, **`🔊/🔇`**, และ **`−`** (พับเก็บ)
   - *วิธีปลดล็อกหน้าจอ:* กดปุ่ม **`🔓 กดค้าง 1.5 วิ เพื่อปลดล็อก`** ค้างไว้ 1.5 วินาที

### จูนเครื่อง Android เพิ่มความลื่นผ่าน ADB (ไม่บังคับ)
```bash
cd android
chmod +x optimize-android-adb.sh
./optimize-android-adb.sh --scale 750x1200 150
```
- สคริปต์จะช่วยปิดอนิเมชันระบบ (`0`), ปิด `com.samsung.android.game.gos` (เฉพาะเครื่อง Samsung เพื่อไม่ให้โดนจำกัดเฟรม), เพิ่ม **Lemur Browser** เข้า Doze Whitelist, และส่ง `ROZ-Bot-HUD-Android.zip` เข้า `/sdcard/Download/`
- หากต้องการคืนค่าความละเอียดหน้าจอเดิม ใช้ `./optimize-android-adb.sh --reset-display`

---

## 3. iPadOS — Safari + Userscripts (`v1.8`)

ไฟล์อยู่ใน `ipad/roz-bot-hud-ipad.user.js` (`v1.8`):
- ฝังแถบ **ROZ HUD** พร้อม **`⏱ Uptime`**, **`FPS`**, **`🔒 ล็อกทัชสกรีน`**, **`🌙 หรี่จอ`**, **`🔄 รีเฟรช`**, **`🧹 Hard`**
- แก้ปัญหาเข้าผ่าน Safari ปกติแล้วเว็บเด้งให้เปิดจากหน้า Home โดยตั้งค่าโหมด `standalone` + `User-Agent` ใน `<head>` ตั้งแต่เริ่มโหลดหน้าเว็บ ทำให้สามารถเล่นผ่าน Safari พร้อมแถบ HUD ได้เลย

### วิธีติดตั้งบน iPad
1. ดาวน์โหลดแอป **Userscripts** (ฟรีบน App Store)
2. นำไฟล์ `ipad/roz-bot-hud-ipad.user.js` ใส่ในโฟลเดอร์ Userscripts บน iPad (เช่นผ่าน **iCloud Drive > Userscripts** หรือ AirDrop)
3. เปิด **Settings → Apps → Safari → Extensions → Userscripts** → เปิดสวิตช์และตั้งสิทธิ์ **Allow** สำหรับ `play.rozclub.com`
4. เปิด `https://play.rozclub.com/` ใน Safari (หากสร้างไอคอนหน้า Home แนะนำสร้างผ่านแอป **Shortcuts / คำสั่งลัด** → `Open URLs: https://play.rozclub.com/` เพื่อให้เปิดผ่าน Safari และโหลด HUD ทุกครั้ง)

---

## License

MIT License — ดูรายละเอียดใน [LICENSE](LICENSE)
