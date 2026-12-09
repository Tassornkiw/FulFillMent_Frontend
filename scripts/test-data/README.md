# ข้อมูลทดสอบหลังรับออเดอร์ Amaze / Mirakl

ใช้กับ MySQL 8.0.16+ และ schema ปัจจุบันของระบบ Fulfillment โดยจำลองข้อมูล **หลังนำเข้า** ลงตาราง normalized ไม่ใช่ payload ของ provider หรือสคริปต์เรียก API ภายนอก

## ชุดล่าสุด: 14 วันนับจากวันที่รัน

ใช้ [20261027_imported_orders_535.sql](20261027_imported_orders_535.sql) สำหรับชุดทดสอบใหม่ **535 ออเดอร์**: Unconfirmed 35 รายการ และ Pending 500 รายการ กระจายเวลา 08:00–19:59 ใน **14 วันปฏิทิน** เริ่มจากวันที่ของ MySQL server ขณะรัน (`CURRENT_DATE()`) ถึงอีก 13 วัน โดยมี Amaze/AXTRA_MALL 18 Unconfirmed + 250 Pending และ Mirakl/MAKRO 17 Unconfirmed + 250 Pending

1. ตรวจ `USE fulfillment` ใน seed และ verify ให้เป็นฐานข้อมูลทดสอบเป้าหมาย แล้วรัน seed ทั้งไฟล์ใน connection แยกที่ไม่มี transaction ค้างอยู่
2. รัน [20261027_verify_imported_orders.sql](20261027_verify_imported_orders.sql) ก่อนทำ workflow ผ่าน UI; ค่า `outside_date_range_expected_0` และทุกค่า `bad_*` ต้องเป็น 0
3. ดูวันแรกและวันสุดท้ายจากผล verify (`fixture_start_date`, `fixture_end_date`) แล้วตั้ง date filter ในหน้า Orders ตามช่วงนั้น และค้นหา **`QA261027-`** เพื่อแยกชุดนี้ออกจากข้อมูลเดิม

ชุดล่าสุดเพิ่มข้อมูลเท่านั้นและปฏิเสธการรันซ้ำ ไม่ล้างหรือเขียนทับข้อมูลเดิม, ไม่สร้าง Pick List/PDF/API log/mutation operation และไม่เรียก Amaze หรือ Mirakl. ใช้สินค้าทดสอบ 5 SKU ที่ขึ้นต้น `QA261027-`, มี order item รวม 1,605 บรรทัด และ Pending ทุกออเดอร์มี shipment/tracking จำลอง; Unconfirmed ไม่มี shipment. ใช้สิทธิ์เดียวกับ seed เดิมด้านล่าง (`SELECT`, `INSERT`, `UPDATE`, `CREATE ROUTINE`, `EXECUTE`, `ALTER ROUTINE`).

ใช้ [20261027_clear_imported_orders_plain.sql](20261027_clear_imported_orders_plain.sql) เพื่อล้างเฉพาะชุด `QA261027-` หลังจบการทดสอบ สคริปต์เป็น SQL ปกติและใช้ temporary table โดยไม่สร้าง Stored Procedure เริ่มด้วย `SET @qa_apply := FALSE` เพื่อ preview; ให้เปลี่ยนเป็น `TRUE` แล้วรันใหม่ใน connection แยกเมื่อต้องการลบจริง หลัง guard ทุกข้อผ่าน สคริปต์จะปิด `SQL_SAFE_UPDATES` เฉพาะ connection ชั่วคราวระหว่าง `DELETE` แล้วคืนค่าเดิมท้ายไฟล์ จึงไม่ต้องเปลี่ยน Preferences ของ Workbench สคริปต์จะปฏิเสธเมื่อพบ Pick List หรือสินค้าที่ใช้ร่วมกับข้อมูลอื่น, operation สถานะ `Running`/`Unknown` หรือรายงานที่กำลังสร้าง และไม่ลบไฟล์ PDF ที่อยู่บนดิสก์

## จำนวนและวันที่

| Order date (2026) | Unconfirmed | Pending | รวม |
| --- | ---: | ---: | ---: |
| 8 ตุลาคม | 12 | 117 | 129 |
| 9 ตุลาคม | 12 | 117 | 129 |
| 10 ตุลาคม | 11 | 116 | 127 |
| **รวม** | **35** | **350** | **385** |

เวลาของออเดอร์กระจายในช่วง 08:00–19:59 ของแต่ละวัน เป็น local DATETIME ตามระบบ ไม่มีการแปลง timezone

| Integration / Channel | Unconfirmed | Pending | รวม |
| --- | ---: | ---: | ---: |
| Amaze / AXTRA_MALL | 18 | 175 | 193 |
| Mirakl / MAKRO | 17 | 175 | 192 |

Unconfirmed ใน UI ใช้ค่า `Awaiting Confirmation` ใน `t_orders` ส่วน Amaze ใช้ source status `waiting_confirmed` / `confirmed` ตาม master ปัจจุบัน Mirakl ใช้ `QA_UNCONFIRMED` / `QA_CONFIRMED` ซึ่งเป็น placeholder สำหรับทดสอบเท่านั้น ไม่เพิ่ม mapping หรืออ้างว่าเป็น status จริงจาก Mirakl

## วิธีรัน

1. เปิด [20261010_imported_orders_385.sql](20261010_imported_orders_385.sql) ใน MySQL Workbench หรือ SQL client ที่รองรับ `DELIMITER`
2. ตรวจ `USE fulfillment` ให้เป็นฐานข้อมูลทดสอบที่ต้องการ ถ้าใช้ schema อื่นต้องเปลี่ยนในทั้ง seed และ verify script
3. ใช้ connection แยกที่ไม่มี transaction ค้างอยู่ ตั้ง client ให้หยุดเมื่อพบ error แล้วรันทั้งไฟล์ Seed ใช้สิทธิ์ `SELECT`, `INSERT`, `UPDATE`, `CREATE ROUTINE`, `EXECUTE`, `ALTER ROUTINE` สำหรับสร้าง/ลบ helper ของ fixture
4. รัน [20261010_verify_imported_orders.sql](20261010_verify_imported_orders.sql) ก่อนเริ่มเปลี่ยนสถานะผ่าน UI ค่าที่ลงท้าย `expected_0` และค่า `bad_*` ต้องเป็น 0
5. เปิดหน้า Orders เปลี่ยน date filter จากค่าปริยายวันนี้เป็น **8–10 ตุลาคม 2026** แล้วค้นหา **`QA261010-`** เพื่อแยกข้อมูลชุดนี้ออกจากข้อมูลเดิม

สคริปต์เพิ่มข้อมูลโดยไม่ล้างข้อมูลเดิม ดังนั้นจำนวนทั้งระบบอาจมากกว่า 385 ต้องใช้ตัวกรองข้างต้นเพื่อเทียบจำนวนชุดนี้ สามารถค้นด้วย source order number `QA-AMZ-261010-xxxx` / `QA-MRK-261010-xxxx` ได้ด้วย

ก่อนเพิ่มข้อมูลจะตรวจ warehouse ที่ active, integration/channel ทั้งสองคู่, status master และ InnoDB ของตารางปลายทาง ใช้ warehouse ที่ active ซึ่งมี ID ต่ำสุดโดยไม่แก้ไข warehouse เดิม

ถ้ารันซ้ำจะปฏิเสธทั้งชุดโดยไม่ reset ออเดอร์ที่ทดสอบไปแล้ว ใช้ transaction และ rollback เมื่อเกิดข้อผิดพลาดระหว่างเพิ่มข้อมูล การสร้าง/ลบ helper procedure เป็น DDL นอก transaction หาก client หยุดหลัง error และเหลือ helper สามารถลบเฉพาะ `qa_seed_imported_orders_20261010` ได้ ไม่มีการแตะ application procedures

## ข้อมูลประกอบที่สร้าง

- สินค้าใหม่ 5 SKU ขึ้นต้น `QA261010-` มี location, unit และ weight สำหรับรายงาน
- 1,155 order item lines ออเดอร์ละ 1–5 สินค้า มีจำนวนทศนิยม `1.125`, ส่วนลด และ COD ยอดออเดอร์เท่ากับผลรวม line totals
- `t_order_sources` และ import status history ออเดอร์ละ 1 แถว ใช้ numeric `order_id` ที่ MySQL สร้างและเก็บเลขออเดอร์ต้นทางแยกต่างหาก
- Pending 350 รายการมี shipment สถานะ Pending พร้อม tracking จำลอง ส่วน Unconfirmed ยังไม่มี shipment
- ไม่สร้าง Pick List, Shipping Label PDF, API log หรือ mutation operation ปลอม `last_api_log_id` และ audit actor เป็น NULL ข้อมูลลูกค้า/เบอร์โทรเป็นข้อมูลสมมติ

## ล้างข้อมูลทดสอบเพื่อเริ่มใหม่

ใช้ [20261010_clear_imported_orders.sql](20261010_clear_imported_orders.sql) เพื่อ **ล้างเฉพาะชุด `QA261010-`** รวมสินค้าทดสอบ 5 ตัว และ Pick List / revision / report state / Shipping Label ในฐานข้อมูลที่เป็นของชุดนี้ทั้งหมด รองรับออเดอร์ที่เปลี่ยนสถานะแล้ว และเอกสารที่ถูกยกเลิกหลังย้ายสมาชิกออกครบ

1. หยุดกิจกรรมทดสอบและ API/background worker ที่อาจเขียนข้อมูลหรือสร้างรายงานในฐานข้อมูลเป้าหมายก่อนรัน จบ recovery ของคำสั่งค้างให้เรียบร้อยโดยไม่ลบ operation ledger หรือ pending state เพื่อข้ามขั้นตอน
2. ตรวจ `USE fulfillment` ให้ถูก target แล้วรันทั้งไฟล์ใน connection แยกที่ไม่มี transaction ค้างอยู่ ใช้สิทธิ์ `SELECT`, `INSERT`, `DELETE`, `CREATE TEMPORARY TABLES`, `CREATE ROUTINE`, `EXECUTE`, `ALTER ROUTINE` และให้ client หยุดเมื่อมี error
3. ท้ายไฟล์ `CALL qa_clear_imported_orders_20261010(TRUE)` จะลบจริง ถ้าต้องการดูจำนวนและตรวจเงื่อนไขก่อน ให้เปลี่ยนเป็น `FALSE` ซึ่งจะไม่แก้ข้อมูลถาวร
4. เมื่อสำเร็จจะได้ `CLEARED` และจำนวนออเดอร์/เอกสาร/สินค้าที่ลบ พร้อม remaining counts เป็น 0 จากนั้นรัน seed เดิมได้อีกครั้ง รัน clear ซ้ำจะไม่ลบข้อมูลเพิ่มเติม

สคริปต์เก็บออเดอร์อื่น, master เดิม, API logs, mutation operations และเลข running/AUTO_INCREMENT ไว้ ใช้ `DELETE` ภายใน transaction โดยไม่ปิด foreign keys หรือใช้ `TRUNCATE` หากพบ Pick List ที่เคยมีสมาชิกนอกชุดนี้ สินค้าที่ใช้ร่วมกับออเดอร์/เอกสารอื่น หรือ prefix ที่ไม่ตรงข้อมูล seed จะหยุดทั้งชุดก่อนลบ

หากมี operation สถานะ `Running` / `Unknown` ในฐานข้อมูล หรือรายงานของชุดนี้กำลัง `Generating` จะปฏิเสธการล้าง ต้องตรวจและจบงานนั้นก่อน เนื่องจาก ledger เก็บ request hash จึงระบุไม่ได้อย่างปลอดภัยว่าคำสั่งที่ไม่แน่นอนเกี่ยวข้องกับ fixture หรือไม่

**ไฟล์ PDF บนดิสก์ยังคงอยู่** สคริปต์แสดง path ของเอกสารก่อนลบ record เพื่อใช้ตรวจภายหลัง แต่ไม่ลบไฟล์เอง หากเกิด error และ client หยุดก่อน cleanup อาจเหลือ helper `qa_clear_imported_orders_20261010` ซึ่งเป็น helper ของ fixture เท่านั้น

## ขั้นตอนทดสอบ workflow ผ่าน UI

| ขั้นตอน | ผลที่ควรได้ |
| --- | --- |
| All และ date/search filter ตามข้างต้น | 385 ออเดอร์ โดยแสดงเลขต้นทางและ channel Axtra Mall / Makro |
| Unconfirmed | 35 ออเดอร์ ไม่มี checkbox หรือปุ่มสร้าง Pick List / Shipping Label; รายละเอียดแสดง source status และ last sync |
| Pending | 350 ออเดอร์ เลือกรายการ Preview แล้วสร้าง Pick List ได้; สินค้าและจำนวนต้องตรงกับข้อมูล |
| สร้าง Pick List จาก Pending 50 รายการ | Pending เหลือ 300, Picking มีสมาชิก 50, Unconfirmed ยังคง 35; Picking tab นับกลุ่มเอกสาร จึงไม่จำเป็นต้องแสดงเลข 50 |
| สร้าง Shipping Label จาก Picking | เลือกได้ตาม server limit ปัจจุบันไม่เกิน 50 ออเดอร์ต่อ batch; PDF แสดง tracking, COD และจำนวนสินค้า; สำเร็จแล้วออเดอร์ไป Shipping |
| Shipping → Complete | เฉพาะออเดอร์ที่เลือกไป Completed และจำนวน tab อัปเดต |
| อีกชุด Pending → Pick List → Move back / Cancel สมาชิก | สถานะและสมาชิกเอกสารถูกปรับ; Reprint ใช้เอกสาร revision ปัจจุบันทั้งฉบับ |

การยืนยันจาก provider และการ intake/upsert จริงยังไม่เปิดใช้งาน จึงไม่มีขั้นตอนใน UI ที่ยืนยัน 35 ออเดอร์นี้ผ่าน provider ได้ สคริปต์นี้ครอบคลุมข้อมูลหลังนำเข้าและ workflow คลังสินค้า

## ผลตรวจเมื่อ 10 ตุลาคม 2026

ตรวจด้วย table definitions และ masters จาก local database ใน scratch schema แยก: จำนวน/status/date/channel ถูกต้อง, 1,155 lines และ totals ถูกต้อง, tracking ครบ 350, รันซ้ำไม่เพิ่มข้อมูล, warehouse ขาดแล้วปฏิเสธ, จำลอง error หลังเริ่ม insert แล้ว rollback ทั้งชุด

ใช้ procedures ปัจจุบันที่คัดลอกไป scratch schema ตรวจ list/pagination/tab counts, ปฏิเสธ Unconfirmed ใน Picking และสร้าง Pick List จาก Pending 50 รายการสำเร็จ ลบ scratch schema แล้ว และ checksum ของ 17 ตารางในฐานข้อมูล local เดิมไม่เปลี่ยน

ยังไม่ได้ seed ฐานข้อมูลใช้งานจริง ไม่ได้ deploy และไม่ได้ทดสอบ UI/PDF/provider API จริงในงานนี้ ไม่ได้แก้ application source จึงไม่รัน application test/lint/build ทั้งชุด

การเพิ่ม clear script ตรวจ seed+clear รวม **31 assertions ผ่าน** ใน scratch schema: preview ไม่เปลี่ยนข้อมูล, ป้องกัน operation ที่ไม่แน่นอน/รายงานกำลังสร้าง, เอกสารผสมและสินค้าที่ใช้ร่วมกับข้อมูลอื่นถูกปฏิเสธ, error ระหว่างลบ rollback ทั้งชุด, ล้างเอกสารปัจจุบันและเอกสารว่างที่เคยเป็นของ fixture ได้, เก็บข้อมูล sentinel ที่ไม่ใช่ fixture/logs/ledger/เลข running ไว้, clear ซ้ำได้ และ seed ใหม่สำเร็จ ลบ scratch schema แล้ว checksum ของ 21 ตารางใน local database เดิมไม่เปลี่ยน ยังไม่ได้รัน clear กับฐานข้อมูลใช้งานจริง
