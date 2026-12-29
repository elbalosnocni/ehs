# Changelog

## 3.5.0 – Giai đoạn 3
- Báo cáo nhà nước năm: số liệu cho Báo cáo tổng hợp TNLĐ cấp cơ sở (Phụ lục XII NĐ 39/2016) và Báo cáo công tác ATVSLĐ (Phụ lục II TT 07/2016) theo mẫu Sở Nội vụ TP.HCM; xuất Excel; đối chiếu logic.
- Sheet ANNUAL_REPORT lưu chỉ tiêu nhập tay theo năm; LOOKUP TNLD_CAUSE; SETTING TNLD_COUNT_RULE và thông tin đơn vị. Xem UPGRADE_NOTES_3.5.md.

## 3.4.0 – Giai đoạn 2
- Mục tiêu KPI (KPI_TARGET): bộ đề xuất DRAFT, duyệt theo vai trò, Dashboard tô Đạt/Cảnh báo/Không đạt chỉ với mục tiêu đã duyệt.
- Kế hoạch kiểm tra định kỳ (INSPECTION_PLAN): 23 khu vực đề xuất cho snack từ bột, nước ngọt, bao bì; tạo kế hoạch năm; tỷ lệ hoàn thành kiểm tra.
- Theo dõi khắc phục: gom CAPA, Unsafe Act/Condition, phát hiện kiểm tra; quá hạn, leo thang, tuổi quá hạn, tỷ lệ đóng đúng hạn.
- Dashboard: thẻ đóng đúng hạn, hoàn thành kiểm tra, tử vong, quá hạn; ô nhập Khu vực ở Inspection có gợi ý.
- Đa ngôn ngữ vi/en/zh: 302 khoá. Xem UPGRADE_NOTES_3.4.md.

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

## 3.3.0 — Giai đoạn 1 (nâng cấp Dashboard EHS)
- Giao diện 3 ngôn ngữ vi / en / zh-CN (`frontend/i18n/*.js`, sinh từ `tools/gen_i18n.js`). Giá trị lưu trong dữ liệu không đổi theo ngôn ngữ; nhãn hiển thị lấy từ sheet LOOKUP và ORG_UNIT. Bản en/zh là **bản dịch máy nháp**, chờ người được giao duyệt.
- Cấp tổ chức Nhà máy → Phân xưởng → Bộ phận/Phòng ban: thêm cột `Workshop` ở các sheet nghiệp vụ, USER và WORKING_HOURS; phạm vi tài khoản theo phân xưởng.
- Sheet mới: LOOKUP, ORG_UNIT, KPI_MONTHLY, HEADCOUNT; sheet khung cho giai đoạn sau: KPI_TARGET, INSPECTION_PLAN (chưa dùng).
- KPI_MONTHLY (số đếm thô theo tháng/nhà máy/phân xưởng/bộ phận) + cờ dirty, dựng lại khi dữ liệu đổi hoặc đổi `KPI_DEF_VERSION`; trigger đêm `installKpiTriggers()`.
- Dashboard V2 (`getDashboardV2`): lọc năm/tháng/nhà máy/phân xưởng/bộ phận, so sánh cùng kỳ năm trước, giờ công theo phân xưởng, tần suất TNLĐ / 1.000 người BHXH, biểu đồ theo tháng và theo cấp tổ chức kế tiếp.
- Trang mới: Số người tham gia BHXH, Danh mục & bản dịch (duyệt bản dịch theo vai trò `TRANSLATION_APPROVER_ROLES`).
- `getDashboard` (3.2) vẫn giữ để đối chiếu/rollback.
- **Khác biệt có chủ đích so với 3.2:** (1) khi lọc theo nhà máy, ngày nghỉ BHXH vẫn được tính (3.2 bỏ sót); (2) CAPA quá hạn so theo ngày (múi giờ Asia/Ho_Chi_Minh), việc đến hạn hôm nay không còn bị tính quá hạn.
- Chưa dịch trong giai đoạn này: các form/trang nghiệp vụ còn lại (sự cố, điều tra, module, hướng dẫn, quản trị) vẫn tiếng Việt, có thông báo trên trang.
