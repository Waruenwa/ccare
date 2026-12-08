# mobile_chaseapp

## ทดสอบ ARMA กับ backend localhost

ขอบเขตปัจจุบัน: พัฒนาเฉพาะแชท ใช้ login และข้อมูลอื่นจาก API จริงตามเดิม ส่วนประวัติแชท ข้อความใหม่ Socket และไฟล์แนบใช้ `server_chat` กับข้อมูลที่โคลนไว้บน localhost ค่าแชทจริงถูก comment ไว้ใน `lib/config/app_environment.dart`

Android Emulator ใช้ `10.0.2.2` เพื่อเข้าถึง localhost บนคอมพิวเตอร์ โดย `server_chat` รันพอร์ต 5700:

```powershell
flutter run --debug
```

โทรศัพท์จริงให้กำหนด `--dart-define=CHAT_BASE_URL=http://<LAN-IP>:5700/` หรือใช้ USB configuration ด้านล่าง ไม่ต้องกำหนด `API_BASE_URL` ใหม่ ระบบแชท local ยังคงตรวจ token จาก login ตามเดิม

มี debug network config สำหรับ HTTP อยู่แล้ว ไม่ต้องเปลี่ยน release config การเปิดรูป/ไฟล์ต้องใช้ URL ที่อุปกรณ์เข้าถึงได้ด้วย ตรวจค่า `URL` ของ `server_chat` และการ resolve ใน `BaseService` ก่อนทดสอบ

แผนล่าสุดดู [FLOW.md หัวข้อ 13](../FLOW.md#13-chat-center-สิ่งที่พัฒนาและเปิดทดสอบบน-localhost) เมื่อเปิด Chat Center หน้าเว็บ ARMA รับงาน/ตอบ/แนบไฟล์ได้แล้ว ส่วน Flutter ใช้ HTTP/Socket adapter เดิมกับ v2 และรอ acknowledgement

## เปิดจากโฟลเดอร์ Ccare เพื่อทดสอบโทรศัพท์ USB

เลือก Run and Debug → **ARMA Local (USB phone)** จาก `.vscode/launch.json` ของโฟลเดอร์หลัก แล้วเลือกโทรศัพท์ Android ที่ต่ออยู่ Task ก่อนรันจะตั้ง `adb reverse` เฉพาะพอร์ต 5700 ให้อัตโนมัติจาก SDK ใน `android/local.properties` (รองรับอุปกรณ์เดียว หรือรัน script พร้อม `-DeviceId` หากต่อหลายเครื่อง)

ต้อง Stop แล้ว Run ใหม่เมื่อเปลี่ยน URL หรือ `--dart-define`; Hot Reload ไม่เปลี่ยน environment ที่ compile ไปแล้ว หน้าแชทใน debug แสดง `Chat: URL` ใต้สถานะเชื่อมต่อ สำหรับ USB local ต้องเป็น `http://127.0.0.1:5700/` ส่วน Emulator เป็น `http://10.0.2.2:5700/` หากแสดง `cfasia.co.th` แปลว่ายังใช้แชทจริง

## Flutter chat ที่ปรับแล้ว

- เปิดเรื่องใหม่เห็นการ์ดต้อนรับ เลือกหัวข้อหรือพิมพ์ได้ทันที; เรื่องที่ค้างอยู่เปิดบทสนทนาปัจจุบัน ปุ่มประวัติด้านบนใช้ดูเรื่องเก่าแบบอ่านอย่างเดียว
- ติดต่อเจ้าหน้าที่ → ระบุเรื่อง (`DETAILS`) → ส่งข้อความแล้วเข้าคิว (`HUMAN`) → เว็บกดรับเรื่อง → แอปแสดงชื่อเจ้าหน้าที่พร้อมให้บริการ AI หยุดตอบตั้งแต่ขอเจ้าหน้าที่
- หากแก้โค้ด Flow นี้ ต้อง restart `server_chat` และ Hot Restart Flutter เพื่อให้ทั้งสองฝั่งใช้สถานะชุดเดียวกัน

- ใน VS Code เลือก **ARMA Local (Android Emulator)** เพื่อใช้แชทพอร์ต 5700 บน host `10.0.2.2` ใน debug mode ส่วน login และข้อมูลอื่นใช้ API จริง
- ถ้าใช้โทรศัพท์ Android ต่อ USB เลือก **ARMA Local (USB phone)** ซึ่งตั้ง `adb reverse tcp:5700 tcp:5700` และใช้ `127.0.0.1` ผ่าน USB tunnel
- เข้าสู่ระบบตามปกติก่อนเปิดแชท และให้ `server_chat` local ตรวจ token ด้วยค่าที่ตรงกับระบบ login เดิม
- `server_chat` ต้องรันโค้ดใหม่ที่ตอบ ack ของ `sendMessage` หลังบันทึกสำเร็จ Flutter จึงล้างช่องพิมพ์และแสดงข้อความ หากไม่มี ack จะ timeout และเก็บข้อความที่พิมพ์ไว้
- มีสถานะเชื่อมต่อ/ปุ่มเชื่อมใหม่ ป้องกันกดส่งซ้อน และเมนูแนบรูปหรือ PDF สูงสุด 10 ไฟล์ ไม่เกิน 30 MB ต่อไฟล์
- หมดเวลารอหมายถึง **ยังไม่ทราบผล** ให้ตรวจประวัติก่อนส่งซ้ำ ไม่มี automatic retry แต่ controller เก็บ `clientMessageId` เดิมสำหรับ retry เนื้อหาเดิมระหว่างยังอยู่ในแอป และ Center บังคับ unique key ฝั่งฐานข้อมูลแล้ว ยังไม่เก็บ draft/request ID ข้ามการปิดแอป
- ข้อความต้อนรับ/นอกเวลาที่แอปสร้างแสดงเฉพาะในเครื่อง ไม่ส่งในนาม `admin` เข้าฐานข้อมูล
- เมื่อเปิด `CHAT_CENTER_ENABLED=true` ทั้ง HTTP/Socket เขียน `chat_messages_v2` ไม่เขียนแชทใหม่ลง `create_chatusers`; ประวัติเก่าอ่านได้ตามต้องการ ไม่ copy ทั้งหมด
- การแบ่งหน้าเพิ่ม `historyAnchor` เพื่อไม่ให้ข้อความที่เพิ่งเข้ามาทำให้หน้าประวัติที่โหลดต่อเลื่อนตำแหน่ง

ทดสอบส่วนส่งข้อความและ URL ไฟล์:

```powershell
flutter test test/chat_flow_ui_test.dart test/chat_send_service_test.dart test/chat_asset_url_test.dart test/chat_service_menu_test.dart
```

A new Flutter project.

## Getting Started

This project is a starting point for a Flutter application.

A few resources to get you started if this is your first Flutter project:

- [Lab: Write your first Flutter app](https://docs.flutter.dev/get-started/codelab)
- [Cookbook: Useful Flutter samples](https://docs.flutter.dev/cookbook)

For help getting started with Flutter development, view the
[online documentation](https://docs.flutter.dev/), which offers tutorials,
samples, guidance on mobile development, and a full API reference.
