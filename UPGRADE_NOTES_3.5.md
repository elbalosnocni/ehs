# EHS Manager 3.5.0 – Giai đoạn 3: Báo cáo nhà nước năm 2026

## Việc hệ thống làm / không làm
- Làm: tính sẵn số liệu cho 2 báo cáo theo mẫu Sở Nội vụ TP.HCM (Báo cáo tổng hợp TNLĐ cấp cơ sở – Phụ lục XII NĐ 39/2016; Báo cáo công tác ATVSLĐ – Phụ lục II TT 07/2016), đối chiếu logic, xuất Excel theo thứ tự nhập cổng.
- KHÔNG làm: nộp báo cáo, hay tạo bản in chính thức. Quy trình theo công văn: nhập vào cổng atld-sldtbxh.tphcm.gov.vn → in từ cổng → ký, đóng dấu → scan tải lên → "Gửi báo cáo". Có TNLĐ thì cập nhật thêm tại tnld.vieclam.gov.vn.
- Hạn (theo công văn Sở Nội vụ): nhận từ 21/12/2026 đến trước 10/01/2027; nếu phát sinh TNLĐ từ 21–31/12/2026 sau khi đã nộp phải cập nhật bổ sung trước 10/01/2027. Báo cáo bảo hiểm thất nghiệp (trước 15/01/2027) chưa có trong hệ thống.

## Nâng cấp
1. Chép backend mới (StateReportEngine.gs, StateReport.gs; đổi Api.gs, Config.gs, Setup.gs) và toàn bộ frontend.
2. Chạy `setupEHS()`: tạo sheet ANNUAL_REPORT, nạp 9 nguyên nhân TNLĐ (LOOKUP nhóm TNLD_CAUSE, bản dịch DRAFT) và các SETTING: TNLD_COUNT_RULE, COMPANY_NAME/ADDRESS/INDUSTRY/INDUSTRY_CODE/TYPE/TYPE_CODE (lấy từ biểu mẫu cổng Sở của công ty). Triển khai lại Web App.
3. Menu **Báo cáo nhà nước** (Administrator, HSE, HR; tài khoản không bị giới hạn nhà máy/phân xưởng/bộ phận).

## Số tự tính và giả định (HSE cần xác nhận)
- **Quy tắc đếm vụ TNLĐ** (SETTING `TNLD_COUNT_RULE`): mặc định chỉ tính ca nghỉ việc (LostDays > 0 hoặc phân loại "Nghỉ việc") và tử vong; sơ cứu, điều trị y tế, suýt xảy ra không tính. `WITH_MEDICAL` thêm ca điều trị y tế. Chưa xác nhận với Sở Nội vụ.
- Mỗi hồ sơ ACCIDENT = 1 người bị nạn = 1 vụ. Vụ có ≥ 2 nạn nhân và nạn nhân không thuộc quyền quản lý (nhà thầu) phải nhập tay trên cổng.
- Bị thương nặng = Severity "Nghiêm trọng" hoặc "Rất nghiêm trọng" (giả định; chưa đối chiếu định nghĩa pháp lý).
- Nguyên nhân chính: lấy từ RootCause rồi ImmediateCause, khớp LOOKUP TNLD_CAUSE qua tên/bí danh. Vụ không khớp được liệt kê là "chưa phân loại": HSE phải chọn 01 nguyên nhân chính cho từng vụ vì cổng yêu cầu.
- Tổng lao động / nữ: đếm EMPLOYEE trạng thái Active (đến cuối năm). Phải khớp số HR chốt. Chưa thành niên / dưới 15 tuổi: theo ngày sinh đến 31/12.
- Chi phí TNLĐ: sheet COST (VND) chia theo CostType (y tế, lương, bồi thường/trợ cấp, tài sản); MEDICAL.MedicalCost chỉ dùng khi vụ chưa có khoản y tế trong COST. Khoản không nhận diện được ghi vào "khác" và thể hiện trong ghi chú.
- Số yếu tố nguy hiểm nhận diện = số dòng RISK_ASSESSMENT trong năm (xác nhận).

## Chỉ tiêu nhập tay (hệ thống chưa có dữ liệu)
Người làm ATVSLĐ/y tế, lao động nặng nhọc độc hại loại IV–VI, khuyết tật, cao tuổi; bệnh nghề nghiệp; phân loại sức khỏe I–V; huấn luyện theo nhóm 1–6 và chi phí; máy thiết bị nghiêm ngặt (tổng/đã kiểm định/đã khai báo); giờ làm thêm; bồi dưỡng hiện vật; số mẫu quan trắc theo từng yếu tố; 7 khoản chi phí kế hoạch ATVSLĐ; tổ chức dịch vụ thuê; thời điểm đánh giá rủi ro; số yếu tố đã cải thiện. Ô trống KHÔNG được thay bằng 0. Dữ liệu nhập tay được lưu theo năm (sheet ANNUAL_REPORT, có nhật ký) và thắng số tự tính, kèm ghi chú nếu hai số khác nhau.

## Đối chiếu logic tự động
Nữ/ATVSLĐ/y tế/độc hại không vượt tổng lao động; tổng phân loại sức khỏe không vượt tổng lao động; số được huấn luyện ≤ số hiện có từng nhóm; tự huấn luyện + thuê = tổng nhóm 3; đã + chưa kiểm định/khai báo = đang sử dụng; mẫu không đạt ≤ tổng mẫu; giờ làm thêm tháng cao nhất ≤ tổng năm. Chỉ cảnh báo, không chặn.

## Giới hạn
- Không có biểu mẫu báo cáo bảo hiểm thất nghiệp (NĐ 374/2025) nên chưa làm.
- Công văn nói Luật ATVSLĐ sửa đổi hiệu lực 01/3/2027 và TT 19/2016/TT-BYT được thay bởi TT 58/2026/TT-BYT từ 15/01/2027; báo cáo năm 2026 vẫn theo biểu mẫu hiện hành của Sở. Chưa đối chiếu văn bản gốc của các quy định này.
- Danh mục "yếu tố gây chấn thương" và "nghề nghiệp" lấy theo chữ nhập trong hệ thống; cần đối chiếu với danh mục của cổng khi nhập.
- Cuối kỳ cần HSE rà soát số liệu trước khi người đại diện ký.
