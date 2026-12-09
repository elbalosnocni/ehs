# Changelog

## 3.0.0
- Hybrid deployment package: GitHub Pages workflow + Google Apps Script backend.
- Added Near Miss, Unsafe Act, Unsafe Condition, Inspection, Training, PPE, Risk Assessment and WORKING_HOURS schemas.
- Added generic module CRUD, audit, soft archive, plant/department filters and pagination.
- Fixed Incident field-name normalization, 5 WHY upsert, serialized ID sequence, setup-per-request, Drive folder fallback, first-login password change, CAPA verification gating, BHXH year filtering and KPI actual-hours handling.
- Added Spreadsheet + attachment backup action.
- No migration step deletes existing records. New fields/sheets are additive.


## 3.1.0
- Thêm tab Hướng dẫn sử dụng cho nhân viên và quản lý.
- Thêm EHS Public Dashboard riêng cho toàn công ty, lọc theo năm, chỉ hiển thị dữ liệu tổng hợp không định danh.
- Bổ sung API chỉ đọc `getPublicDashboard`; không trả bản ghi chi tiết.

## 3.2.0
- Sửa lọc và tổng hợp WORKING_HOURS theo năm/nhà máy/bộ phận; không dùng giờ công tổng công ty cho phạm vi con.
- Thêm màn hình nhập/duyệt giờ công thực tế, chặn bản ghi trùng.
- Hỗ trợ kỳ tháng và ANNUAL; kỳ tháng ưu tiên, KPI lọc cùng kỳ giờ công; cảnh báo dữ liệu lũy kế chưa đủ 12 tháng.
- FR/TRIR/SR trả null khi thiếu giờ công hợp lệ; phân biệt LT cases, recordable và lost days.
- Thêm bộ lọc năm/nhà máy/bộ phận trên Dashboard.
