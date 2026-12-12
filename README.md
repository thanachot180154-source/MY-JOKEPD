# MY JUKEPD

เว็บขอเพลงผ่าน QR Code: เจ้าของสร้างห้องและแสดง QR, ผู้ร่วมงานสแกนเพื่อค้นหาเพลง YouTube แล้วเพิ่มเข้าคิวแบบเรียลไทม์

## สิ่งที่ต้องเตรียม
- บัญชี Google
- Firebase project (Realtime Database + Hosting)
- YouTube Data API v3 key จาก Google Cloud

## ขั้นตอนที่ 1 — สร้าง Firebase
1. เข้า https://console.firebase.google.com/ แล้วกด Add project
2. ตั้งชื่อโปรเจกต์ เช่น `my-jukepd` และสร้างโปรเจกต์
3. ในหน้า Project Overview กดไอคอนเว็บ `</>` เพื่อ Register app แล้วคัดลอก `firebaseConfig`
4. ไปที่ Build → Realtime Database → Create Database
5. เลือก location ที่ใกล้ประเทศไทยที่สุดที่มีให้เลือก และเริ่มในโหมด Test ชั่วคราวเพื่อทดลองเท่านั้น

## ขั้นตอนที่ 2 — ใส่ค่าตั้งค่า
เปิด `app.js` แล้วแทนค่าตัวอย่างใน `firebaseConfig` ด้วยค่าจริงจาก Firebase
อย่าเผยแพร่ค่า Admin SDK หรือ service account key ในเว็บไซต์

## ขั้นตอนที่ 3 — เปิด YouTube Search API
1. เข้า https://console.cloud.google.com/
2. เลือกโปรเจกต์เดียวกับ Firebase (หรือสร้าง Google Cloud project)
3. APIs & Services → Library → เปิด YouTube Data API v3
4. Credentials → Create Credentials → API key
5. นำ key มาใส่ใน `YOUTUBE_API_KEY` ใน `app.js`
6. จำกัด API key ให้ใช้ได้เฉพาะ YouTube Data API v3 และตั้ง HTTP referrer restriction หลัง deploy

## ขั้นตอนที่ 4 — ทดสอบและเผยแพร่
ใช้ Firebase Hosting หรือโฮสต์ static site ที่รองรับ HTTPS เพื่อให้กล้องสแกน QR ทำงานได้
ถ้าใช้ Firebase CLI บนคอมพิวเตอร์:
```bash
npm install -g firebase-tools
firebase login
firebase init hosting
# เลือก Use an existing project และโฟลเดอร์ public
# คัดลอกไฟล์ index.html, style.css, app.js ไปไว้ใน public
firebase deploy
```
จากนั้นเปิด URL ที่ได้ สร้างห้อง และลองสแกน QR ด้วยมือถืออีกเครื่อง

## ข้อควรรู้ก่อนใช้งานจริง
- Firebase Realtime Database Rules ต้องตั้งให้ปลอดภัยก่อนเปิดให้สาธารณะ โหมด Test มีวันหมดอายุและไม่เหมาะกับการใช้งานจริง
- โค้ดตัวอย่างนี้ยังไม่มีระบบยืนยันตัวตนเจ้าของห้อง/รหัส PIN, จำกัดจำนวนคำขอ, กรองเนื้อหา หรือป้องกันสแปม ควรเพิ่มก่อนเปิดใช้สาธารณะ
- YouTube playback ทำผ่าน YouTube IFrame Player; ไม่ดาวน์โหลดหรือแยกเสียงจาก YouTube และต้องปฏิบัติตามข้อกำหนดของ YouTube
- QR Code ในตัวอย่างสร้างจากบริการ QR ภายนอก ต้องมีอินเทอร์เน็ต
- API key ฝั่งเว็บมองเห็นได้ จึงต้องตั้งข้อจำกัด API key และโควตาให้เหมาะสม


## ขั้นตอนที่ 5 — เปิด Anonymous Authentication และใส่ Rules
1. Firebase Console → Authentication → Sign-in method → Anonymous ต้องขึ้นว่า Enabled (ทำแล้ว)
2. Realtime Database → Rules
3. แทนที่กฎทั้งหมดด้วยเนื้อหาในไฟล์ `database.rules.json` แล้วกด Publish
4. กฎนี้อนุญาตให้ผู้ใช้ที่ลงชื่อเข้าใช้แบบ anonymous อ่านข้อมูลห้องและเพิ่มเพลงของตนเองได้ เจ้าของห้องเท่านั้นที่แก้ข้อมูลห้อง/ลบเพลง/เปลี่ยนเพลงที่กำลังเล่นได้

ข้อจำกัด: นี่เป็นกฎเริ่มต้นสำหรับต้นแบบ ยังไม่มี rate limit หรือระบบตรวจสอบสแปม และการสร้างห้องผ่าน client ยังต้องเสริมมาตรการป้องกันการสร้างห้องจำนวนมากก่อนเปิดสาธารณะ
