# EHS Manager 3.2 – Ghi chú nâng cấp

## Sửa lỗi WORKING_HOURS
1. Sao lưu Google Spreadsheet và thư mục Drive trước khi cập nhật.
2. Đồng bộ/thay thế toàn bộ thư mục `backend` và `frontend` theo ZIP.
3. Mở Apps Script, kiểm tra file `WorkingHours.gs` đã được thêm vào project.
4. Chạy hàm `setupEHS()` một lần bằng tài khoản quản trị. Hàm chỉ bổ sung header thiếu, không xóa dòng dữ liệu cũ.
5. Deploy Apps Script thành version mới (Web App `/exec`, quyền truy cập đúng chính sách nội bộ).
6. Giữ nguyên URL API trong `frontend/config.js`, publish lại GitHub Pages.
7. Đăng nhập bằng Administrator → **Giờ công thực tế** → nhập số giờ công thực tế từ dữ liệu chấm công đã đối soát.

## Cách nhập WORKING_HOURS
- Mỗi dòng là một phạm vi và một kỳ: `Year`, `Period`, `Plant`, `Department`, `Hours`, `Source`, `Status`.
- `Period`: `01`…`12` hoặc `ANNUAL`.
- Tổng công ty: để trống Plant và Department.
- Tổng nhà máy: nhập Plant, để trống Department.
- Bộ phận: nhập cả Plant và Department.
- `Status=APPROVED` mới tính vào KPI; `DRAFT` là chờ duyệt.
- Không nhập đồng thời tổng năm và từng tháng để cộng gộp. Nếu có dữ liệu tháng, hệ thống ưu tiên các tháng và loại dòng ANNUAL khỏi phép cộng.
- Dữ liệu tháng thiếu tháng nào thì Dashboard báo `PARTIAL`, đồng thời chỉ so sánh số vụ trong những tháng có giờ công. Đây là KPI lũy kế, không phải báo cáo đủ năm.

## Kiểm tra nhanh
- Cùng một Năm/Kỳ/Nhà máy/Bộ phận không được tạo hai dòng.
- Kiểm tra nguồn dữ liệu và trạng thái duyệt trước khi sử dụng.
- Nếu bộ phận không có giờ công thì hệ thống không tự lấy giờ công tổng nhà máy/tổng công ty để chia.
- Nếu vẫn thấy dấu `—` ở FR/TRIR/SR, kiểm tra bộ lọc Dashboard và trạng thái duyệt của WORKING_HOURS.

## Phạm vi pháp lý
Bản 3.2 tập trung sửa mẫu số giờ công và KPI; chưa phải bộ xuất báo cáo nhà nước hoàn chỉnh. Cần đối chiếu Phụ lục II Thông tư 07/2016/TT-BLĐTBXH và chuẩn bị phần báo cáo quản lý vệ sinh lao động/sức khỏe theo Thông tư 58/2026/TT-BYT (hiệu lực 15/01/2027) trước khi áp dụng.
