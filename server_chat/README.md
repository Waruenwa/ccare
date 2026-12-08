# Shared Chat Center: LINE / ARMA

`server_chat` เป็นศูนย์กลางห้อง/ข้อความ/ไฟล์ของ LINE และ ARMA เมื่อเปิด `CHAT_CENTER_ENABLED=true` ข้อความใหม่เข้า `chat_messages_v2` เท่านั้น ประวัติ ARMA ใน `create_chatusers` อ่านอย่างเดียว ส่วน LINE ไม่มีขั้นตอน import ประวัติ

## เริ่ม Chat Center บน localhost

| บริการ | Environment ที่ต้องตั้ง |
| --- | --- |
| `server_chat` | `CHAT_CENTER_ENABLED=true`, `MONGODB_URI`, `CHAT_CENTER_INTERNAL_TOKEN`, `CHAT_CENTER_LINE_TOKEN`, `CHAT_FILE_PUBLIC_URL=http://localhost:5700`, `CHAT_LEGACY_CUTOVER_AT` เป็น UTC ISO timestamp ตอนสลับ writer |
| `server` | `CHAT_CENTER_ENABLED=true`, `CHAT_CENTER_URL=http://127.0.0.1:5700`, `CHAT_CENTER_INTERNAL_TOKEN` ค่าเดียวกับ Center |
| `server_line` | `CHAT_CENTER_ENABLED=true`, `CHAT_CENTER_URL=http://127.0.0.1:5700`, `CHAT_CENTER_LINE_TOKEN` ค่าเดียวกับ Center; คง config LINE เดิม |

ใช้ random secrets คนละชุดสำหรับ core กับ LINE ห้ามใส่ใน frontend/mobile เริ่ม `server_chat` ก่อน ตามด้วย `server` และ `server_line` แล้วเปิดเว็บ `/arma` หรือ `/line-chat` ด้วย role `callcenter` ต้องอยู่ในเวรและรับงานก่อนตอบ

`server` ยังคงดูแลเคส LINE ใน SQL และส่ง metadata ให้ Center; เคส ARMA บันทึกใน Mongo ผ่านคำสั่งที่ `server` ตรวจสิทธิ์แล้ว ไม่มี SQL message writer อีกชุดเมื่อเปิด Center ส่วน LINE webhook ที่เข้า `server` จะ forward signed raw body ไป `LINE_ADAPTER_URL` (default `http://127.0.0.1:4001`) เพื่อให้ `server_line` ประมวลผลที่เดียว

### API และ storage

- Staff: `/api/chat/conversations`, `/:id/messages`, `/:id/legacy`, `/:id/assign`, `/:id/close`, `/:id/read`, `/:id/uploads` ผ่าน `server` เท่านั้น
- Center: `/api/internal/chat/*` ตรวจ service token; LINE token ส่งข้อความ LINE/ทำ worker ได้ แต่ไม่รับเคสหรือเข้าห้อง ARMA
- Mobile: คง `/getPageMessages`, `/postmessages`, `/upload/img`, `sendMessage`, `receiveMessage` และรูปแบบ field เดิมผ่าน adapter; session เป็นบัญชีแอปเดิม ไม่เพิ่มการยืนยันตัวตนใหม่
- Legacy reader ของหน้าเว็บเรียกเมื่อเปิดห้อง ARMA/เลื่อนดูประวัติ ไม่โหลดซ้ำทุก polling และไม่คัดลอกข้อความเก่าเข้า v2
- `clientMessageId` ในเอกสารใหม่เป็น hash ของ channel/provider/identity/sender/request ID เพื่อใช้ unique index เดิม โดยเก็บ ID ที่ client ส่งไว้ใน `clientRequestId`
- LINE inbound events มี durable inbox; LINE agent/bot push มี delivery queue ใน message พร้อม lease/retry key และแสดง FAILED เมื่อเกินขีดจำกัด
- ไฟล์ JPEG/PNG/PDF สูงสุด 10 ไฟล์ ไม่เกิน 30 MB ต่อไฟล์ เก็บ metadata แยกจาก bytes ตรวจผู้เป็นเจ้าของก่อนแนบ URL ดาวน์โหลดรอบนี้ยังใช้ static host เดิม ไม่ใช่ private/signed URL
- LINE staff attachments ส่งเป็นลิงก์ดาวน์โหลด ต้องกำหนด public URL ที่ผู้รับเข้าถึงได้เมื่อทดสอบนอกเครื่อง

### ข้อมูล v2 ที่มีอยู่ก่อน

ไม่ลบ 58 ข้อความ/12 ห้องเดิม การ initialize เติม metadata ที่ขาดได้ แต่ไม่เดาว่า `customerId` เดิมคือเลขบัตร/บัญชีจาก mobile token ห้องที่ยังไม่มี `externalUserId` ที่ยืนยันแล้วดูประวัติตามสิทธิ์ได้ แต่รับงาน/ตอบไม่ได้ ห้องที่เกิดจาก mobile session ใหม่มี mapping ครบตั้งแต่แรก

### ทดสอบ

```powershell
$env:CHAT_CENTER_ENABLED='false'
node --test --test-isolation=none tests/*.test.js
```

Integration test เปิด Center เองใน database ชั่วคราวชื่อ `ccare_center_test_*` และลบเฉพาะ database ทดสอบหลังจบ ไม่ลบหรือเขียนข้อความทดสอบลง `Mobileapp` ไม่ติดต่อ LINE จริง

อย่าปิด flag แล้วกลับไปเขียน collection เก่าต่อหลังมีข้อความใหม่ ต้องวางแผนหยุด writer/คิวและรักษาประวัติ v2 ก่อน rollback ตาม `../FLOW.md` หัวข้อ 13

เพิ่ม acknowledgement ให้ `sendMessage` สำหรับ Flutter ที่ปรับใหม่แล้ว: callback คืน `{ ok: true, message }` หลังบันทึกสำเร็จ โดย `message` มี `_id` ของข้อความ; เมื่อบันทึกไม่สำเร็จคืน `{ ok: false, error }` แอปรุ่นเดิมที่ไม่ส่ง callback ยังรับ `receiveMessage` ได้เหมือนเดิม Ack หมายถึงบันทึกแล้ว ไม่ได้หมายถึงเจ้าหน้าที่ได้รับหรืออ่านแล้ว และยังไม่มี durable idempotency สำหรับ retry

## Legacy reader ที่เพิ่มในระยะแรก (ยังมีไว้สำหรับอ่านอย่างเดียว)

กำหนด environment ก่อนเริ่มบริการ:

| ไฟล์ | ค่า |
| --- | --- |
| `server_chat/.env` | `INTERNAL_ARMA_API_TOKEN` เป็น random secret สำหรับการเรียกระหว่างบริการ |
| `server/.env` | `INTERNAL_ARMA_API_TOKEN` ค่าเดียวกัน |
| `server/.env` | `ARMA_CHAT_API_BASE_URL=http://127.0.0.1:5700` หรือ URL ภายในของ server_chat |
| `server/.env` | `ARMA_UPLOAD_BASE_URL=http://localhost:5700/upload/img` หรือ URL ไฟล์เดิมที่ browser ของเจ้าหน้าที่เข้าถึงได้ |

ห้ามส่ง internal token ไป frontend/mobile หรือใช้ `NEXT_PUBLIC_` เก็บค่า token หากเปิด frontend ผ่าน HTTPS ให้ใช้ URL ไฟล์ HTTPS ที่เข้าถึงได้ด้วย

เริ่มแต่ละบริการจากโฟลเดอร์ของตนด้วย `npm start` สำหรับ backend และ `npm run dev` สำหรับ client แล้วเปิด `/arma` ด้วยบัญชี `callcenter` เมนู ARMA อยู่ถัดจาก LINE

## เส้นทาง Legacy reader

```text
client /arma
  → server /api/arma/threads
  → server_chat /api/internal/arma/threads
  → MongoDB เดิม (อ่านเท่านั้น)
```

- API เจ้าหน้าที่ตรวจ bearer token และ role `callcenter` ที่ `server`
- API ภายในตรวจ `x-internal-arma-token`; หากไม่ได้ตั้ง secret จะปิดการอ่านด้วย 503
- `/threads` แสดง 30 รายการต่อหน้า; `/threads/:id/messages` แสดง 50 ข้อความต่อครั้งและมี cursor โหลดข้อความก่อนหน้า
- รหัสประวัติอ้างอิง Mongo ObjectId ของข้อความ ไม่ใช้เลขบัตรใน URL/response
- ไฟล์เก่าอ้างอิง JPEG/PNG/PDF ที่ `ARMA_UPLOAD_BASE_URL` การเปิดไฟล์ยังใช้เส้นทางไฟล์เดิม ไม่ได้เพิ่มระบบสิทธิ์ดาวน์โหลดใหม่ในงานนี้
- ไม่แก้สถานะอ่าน ไม่รับ/ปิดเคส และไม่ส่งข้อความจากหน้าใหม่ ข้อความแสดงว่าอ่านอย่างเดียวชัดเจน
- `ARMA_CHAT_API_BASE_URL` เป็นปลายทาง backend ส่วน `ARMA_UPLOAD_BASE_URL` ต้องเป็นปลายทางที่ browser ผู้ใช้งานเข้าถึงได้ จึงไม่จำเป็นต้องเป็น host เดียวกัน

## งานถัดไปหลัง Chat Center

ทดสอบกับ Android/LINE OA ที่ใช้บัญชีทดสอบจริง ยืนยัน mapping ของ v2 เดิม และเพิ่ม private downloads, หน้าจอ retry FAILED, เก็บ request ID ข้ามการปิด Flutter และ cleanup ไฟล์ที่ไม่ได้แนบ ตาม `../FLOW.md` หัวข้อ 13

## ตรวจสอบ

```powershell
node --test --test-isolation=none tests/internal-arma.test.js
```

ทดสอบ internal authentication, การกรองประวัติตามบัญชี, การแบ่งหน้า และไม่ส่งเลขบัตรใน response ด้วย model จำลอง ไม่เชื่อม MongoDB จริง


## น้อง C สำหรับ ARMA

- ห้อง ARMA ใหม่เริ่ม `AI`; `POST /chat/start` (mobile token) บันทึกคำทักทายครั้งเดียวต่อห้อง และ `GET /chat/session` ส่งสถานะ/หัวข้อให้ Flutter โดยไม่เผยตัวตนบัญชีอื่น
- เมนูชำระเงิน/ขอเอกสารเป็นคำแนะนำและการประสานงาน ยังไม่มี API ออก QR/เอกสาร/ยืนยันผลชำระจากแชท ห้ามตีความคำตอบบอทว่าทำรายการสำเร็จ
- พิมพ์คำถามทั่วไปเรียก provider ที่ตั้งใน `server/config/env.js` ผ่านโมดูล `server/services/ai.service.js` ร่วมกัน (Gemini/Ollama) ไม่ต้องเริ่ม `server_line` และไม่มีการเปลี่ยน flow LINE; deployment ต้องมีโมดูล `server` นี้ด้วย
- ใช้ `server/.env` สำหรับ provider หากไม่ได้ตั้ง override ใน process เช่น `AI_PROVIDER`, `GEMINI_API_KEY`, `GEMINI_MODEL` หรือ `OLLAMA_BASE_URL`, `OLLAMA_MODEL`; secrets อยู่ฝั่ง backend เท่านั้น
- ข้อความลูกค้าในโหมด AI มี `aiStatus=PENDING` อยู่ใน Mongo; worker ตรวจทุกวินาที ล็อกทีละห้องและใช้ request ID คงที่สำหรับคำตอบ จึงรับงานค้างต่อหลัง restart ได้ ไม่รอโมเดลก่อนตอบ ack ให้แอป
- เมื่อขอเจ้าหน้าที่ เปลี่ยนเป็น HUMAN และเก็บหัวข้อเดิม เจ้าหน้าที่รับได้เฉพาะ HUMAN; บอทไม่ตอบต่อในโหมดนี้ ห้องเดิมที่เป็น HUMAN อยู่แล้วไม่ถูกเปลี่ยนกลับ AI อัตโนมัติ ปิดเคสก่อนแล้วเปิดเรื่องใหม่เพื่อทดสอบบอท
- ข้อความเก่ายังคงอ่านอย่างเดียว ไม่มีการคัดลอกเข้าระบบใหม่
- ทดสอบ: `node --test --test-isolation=none tests/arma-bot.test.js` ใช้ MongoDB ทดสอบแยก ไม่ส่งข้อมูลลูกค้าให้ AI จริง
