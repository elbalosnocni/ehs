# Nâng cấp EHS Manager 3.2 → 3.3 (Giai đoạn 1)

## Trước khi làm
1. Chạy backup hệ thống (action backup) và tạo bản sao Spreadsheet.
2. Giữ nguyên toàn bộ dữ liệu cũ: các cột/sheet mới chỉ được thêm, không ghi đè.

## Các bước
1. Chép toàn bộ `backend/*.gs` (có file mới: KpiEngine, Kpi, Lookup, Org, Headcount) vào Apps Script.
2. Chạy `setupEHS()`: thêm sheet/cột mới, nạp danh mục mẫu (LOOKUP) và tự suy ra danh sách đơn vị (ORG_UNIT) từ dữ liệu hiện có.
3. Chạy `installKpiTriggers()` một lần (trigger dựng KPI lúc 02:00).
4. Deploy phiên bản mới của Web App; kiểm tra URL `/exec` trong `frontend/config.js`.
5. Đăng nhập Admin → **Danh mục & bản dịch**: rà soát đơn vị (gán `ParentCode` Nhà máy→Phân xưởng→Bộ phận), kiểm tra bản dịch Anh/Trung rồi duyệt.
6. Nhập giờ công theo phân xưởng (**Giờ công thực tế**) và số người BHXH (**Số người tham gia BHXH**).
7. Gọi `rebuildKpi` một lần (hoặc mở Dashboard — hệ thống tự dựng khi dữ liệu đổi).
8. Điền cột `Workshop` cho hồ sơ cũ để chúng xuất hiện ở cấp phân xưởng (Dashboard có cảnh báo số vụ thiếu phân xưởng).

## Cần xử lý ngay (tồn tại từ 3.2, chưa sửa)
- `DRIVE_FOLDER_ID` thật đang ghi cứng trong `Config.gs`: chuyển sang Script Properties.
- Tài khoản mặc định `admin / Admin@123` trong `Setup.gs`: đổi ngay sau lần chạy đầu.

## Cần xác nhận
- **Người duyệt bản dịch:** chưa có tên cụ thể; hệ thống dùng vai trò theo SETTING `TRANSLATION_APPROVER_ROLES` (mặc định `Administrator,HSE`). Hãy chỉ định người/vai trò.
- **Công thức tần suất TNLĐ / 1.000 người BHXH** = số vụ recordable × 1000 / số người BHXH bình quân. Cần xác nhận với HSE và biểu mẫu báo cáo nhà nước (giai đoạn 3).
- Các căn cứ pháp lý nêu trong tài liệu đề xuất (TT 58/2026/TT-BYT, NĐ 39/2016…) mới đọc ở mức kết quả tìm kiếm, **chưa đối chiếu văn bản gốc**.
- Mục tiêu/ngưỡng KPI (KPI_TARGET) và kế hoạch kiểm tra (INSPECTION_PLAN): mới có sheet khung, nội dung thuộc giai đoạn 2–3.

## Kiểm thử
- `node tests/kpi_parity.test.js <thư-mục-backend-3.2>`: so khớp FR/TRIR/SR, recordable, lost days với 3.2 trên dữ liệu mẫu; test quy tắc giờ công/BHXH mới.
- `NODE_PATH=<jsdom> node tests/frontend_smoke.test.js`: từ điển 3 ngôn ngữ đủ khoá, dashboard V2, đổi ngôn ngữ, trang mới.
- Chưa chạy được trên Google Apps Script thật (không có môi trường): hãy thử trên bản sao Spreadsheet trước.

## Rollback
Frontend 3.2 vẫn gọi `getDashboard` (còn nguyên). Các cột/sheet mới vô hại với 3.2.
