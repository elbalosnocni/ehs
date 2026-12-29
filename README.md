# EHS Manager 3.3 — Hybrid (xem UPGRADE_NOTES_3.3.md)

Hệ thống quản lý EHS đa nhà máy/bộ phận, dữ liệu Google Sheets, frontend GitHub Pages, backend Google Apps Script. Chính sách lưu trữ cấu hình 10 năm; không có job tự xóa dữ liệu.

## Thành phần
- Incident (tương thích dữ liệu ACCIDENT cũ), Near Miss, Unsafe Act, Unsafe Condition.
- Investigation + FIVE_WHY, CAPA + CAPA_VERIFICATION.
- Inspection, Training, PPE, Risk Assessment.
- Employee, Dashboard, Audit Log, System Backup, Working Hours.
- Backend authorization theo role; scope Plant/Department có thể gắn vào tài khoản USER.
- ID tăng tuần tự có khóa script; cập nhật 5 WHY theo InvestigationID + StepNo; phân trang cho module mới.
- KPI không tự ước tính giờ công. Nhập giờ công thực tế vào WORKING_HOURS hoặc SETTING key WORKING_HOURS_<YEAR>.

## 1. Chuẩn bị Google Sheets / Apps Script
1. Tạo hoặc chọn Spreadsheet hiện tại. Không xóa Sheet cũ.
2. Mở Extensions → Apps Script. Tạo/copy toàn bộ file `.gs` trong `backend/` vào project Apps Script (mỗi file giữ nguyên tên).
3. Trong `backend/Config.gs`, cấu hình `SPREADSHEET_ID` (để trống chỉ khi script bound vào Spreadsheet) và `DRIVE_FOLDER_ID` bằng ID thư mục Drive mà tài khoản triển khai có quyền truy cập. ID không hợp lệ sẽ báo lỗi; ứng dụng không tự tạo thư mục thay thế.
4. Chạy `setupEHS()` một lần bằng tài khoản quản trị triển khai. Hàm bổ sung Sheet/header còn thiếu, thêm cài đặt MULTI/HYBRID/10 năm và giữ nguyên bản ghi cũ. Nếu USER rỗng, tạo `admin / Admin@123`; bắt buộc đổi mật khẩu ở lần đăng nhập đầu.
5. Deploy → New deployment → Web app; Execute as: Me. Chọn phạm vi truy cập phù hợp chính sách tổ chức. Nếu dùng truy cập công khai, backend vẫn yêu cầu đăng nhập; nên giới hạn người dùng nếu môi trường Google Workspace cho phép.
6. Cập nhật URL Web App `/exec` vào `frontend/config.js`.

## 2. GitHub Pages
- Đưa repository lên GitHub.
- Settings → Pages → Build and deployment → Source: GitHub Actions.
- Workflow `.github/workflows/pages.yml` tự publish thư mục `frontend/`.
- Đặt `frontend/config.js` trỏ đến URL Apps Script trước khi deploy. Không commit thông tin mật khẩu, token hoặc dữ liệu cá nhân.

## 3. Cấu hình đa nhà máy / bộ phận
- Một công ty, nhiều Plant và Department. USER có cột Plant và Department; để trống nghĩa là không giới hạn theo hai trường này (quyền vẫn phụ thuộc role).
- Gán Plant/Department trực tiếp trong Sheet USER cho tài khoản bị giới hạn.
- Nếu tổ chức cần phân tách dữ liệu nghiêm ngặt theo nhiều pháp nhân, cần mở rộng tenant_id và kiểm thử quyền trước khi vận hành.

## 4. Giờ công và KPI
- Ghi giờ công thực tế vào Sheet `WORKING_HOURS`: Year, Period, Plant, Department, Hours, Source, ApprovedBy, ApprovedDate.
- Hoặc dùng SETTING `WORKING_HOURS_<YEAR>` cho tổng giờ công thực tế toàn công ty.
- Nếu chưa cấu hình giờ công, FR/TRIR/SR trả null, không tự dùng công thức 8×22×12.
- Ngày nghỉ BHXH cùng AccidentID được đối chiếu bằng giá trị lớn nhất giữa BHXH và LostDays của sự cố để tránh cộng trùng. BHXH được lọc theo năm StartDate/CreatedDate.

## 5. Sao lưu và lưu trữ
- Admin gọi action `createBackup` để sao chép Spreadsheet và các file đính kèm được đăng ký trong ATTACHMENT.
- Kiểm tra phục hồi là bước vận hành bắt buộc; backup được tạo không đồng nghĩa đã kiểm thử restore.
- Retention 10 năm là chính sách lưu trữ, không tự động xóa dữ liệu sau 10 năm. Không chạy cleanup tự động.

## 6. Lưu ý phạm vi hoàn thiện
Các module nghiệp vụ mới có CRUD cơ bản, audit, soft archive và phân trang. Các quy trình phê duyệt chuyên sâu, checklist tùy biến, import/export theo từng module, kiểm thử khôi phục tự động, SSO và phân quyền theo từng trường dữ liệu cần được cấu hình/kiểm thử tiếp theo trước khi đưa vào môi trường sản xuất có dữ liệu nhạy cảm. Không lưu hồ sơ y tế nhạy cảm trong module công khai; MEDICAL cần role/field policy chuyên biệt trước khi sử dụng.

## 7. Nâng cấp
- Sao lưu trước khi cập nhật.
- Deploy backend version mới, cập nhật frontend.
- Không chạy setup trên môi trường đang ghi dữ liệu nếu chưa có backup gần nhất.
- Version 3.0 bổ sung sheet/header; không xóa dữ liệu cũ.


## 8. EHS Manager 3.1 – Hướng dẫn & Public Dashboard
- Menu **Hướng dẫn sử dụng** chứa quy trình thao tác cho 10 module và nguyên tắc bảo mật/dữ liệu.
- Menu **Dashboard công khai** mở `frontend/public-dashboard.html` trong tab mới. Trang này gọi action `getPublicDashboard` không cần đăng nhập và CHỈ trả số liệu tổng hợp (KPI, số lượng theo module, Incident theo tháng); không trả tên nhân viên, mã hồ sơ, mô tả, hồ sơ y tế, bằng chứng hoặc nội dung điều tra.
- Dashboard công khai là công khai theo URL GitHub Pages. Chỉ đưa URL này lên mạng nội bộ/trang công ty sau khi bộ phận EHS và IT duyệt chính sách công bố. Nếu không muốn công khai Internet, giới hạn quyền truy cập ở lớp hosting/proxy hoặc không chia sẻ URL; GitHub Pages public repository không phải cơ chế xác thực.
- API `getPublicDashboard` được thiết kế chỉ đọc và tổng hợp. Trước vận hành, rà soát các chỉ số tổng hợp có thể nhạy cảm theo quy định công ty và kiểm tra CORS/deployment thực tế.


## 9. EHS Manager 3.2 – Giờ công thực tế và KPI có kiểm soát
- `WORKING_HOURS` bổ sung `Status`, `Notes`, `UpdatedDate`; `setupEHS()` sẽ thêm cột còn thiếu mà không xóa dữ liệu cũ.
- Menu **Giờ công thực tế** (Administrator) cho phép nhập/cập nhật giờ công theo Năm + Kỳ (`01`–`12` hoặc `ANNUAL`) + Nhà máy + Bộ phận. Dòng trùng cùng khóa bị chặn.
- Chỉ dòng `APPROVED` (hoặc dữ liệu cũ chưa có cột Status) mới được tính. Dòng `DRAFT` được hiển thị là chờ duyệt, không đưa vào mẫu số.
- Khi có dữ liệu theo tháng, hệ thống ưu tiên cộng các tháng và không cộng thêm dòng `ANNUAL`; các tháng có giờ công được dùng để lọc cùng kỳ tai nạn, tránh chia số vụ cả năm cho giờ công một vài tháng.
- Nếu dữ liệu tháng chưa đủ 12 tháng, Dashboard hiển thị trạng thái `PARTIAL` và thông báo rõ các tháng đã có; KPI là số liệu lũy kế theo các tháng có giờ công, không phải kết quả đủ năm.
- Lọc Dashboard theo năm/nhà máy/bộ phận. Không dùng tổng công ty để tính KPI của riêng một nhà máy/bộ phận.
- Công thức quản trị đang dùng: FR = số vụ mất thời gian lao động × 1.000.000 / giờ công; TRIR = số vụ recordable × 200.000 / giờ công; SR = ngày công mất × 1.000.000 / giờ công. Cần thống nhất định nghĩa nội bộ và đối chiếu yêu cầu khách hàng/chuẩn ngành trước khi phát hành.
- FR/TRIR/SR là KPI quản trị; không thay thế các chỉ tiêu, trường thông tin và biểu mẫu báo cáo bắt buộc theo văn bản pháp luật. Báo cáo ATVSLĐ định kỳ cần đối chiếu Phụ lục II Thông tư 07/2016/TT-BLĐTBXH và hướng dẫn địa phương đang áp dụng.
- `SETTING.WORKING_HOURS_<YEAR>` chỉ còn hỗ trợ tương thích cho phạm vi toàn công ty; không dùng khi lọc nhà máy hoặc bộ phận.


## 10. Đối chiếu biểu mẫu pháp lý (cần hoàn thiện riêng)
- Báo cáo công tác ATVSLĐ của doanh nghiệp theo Phụ lục II Thông tư 07/2016/TT-BLĐTBXH: hệ thống 3.2 hiện mới cung cấp dữ liệu sự cố/KPI và giờ công; chưa tự kết xuất đầy đủ tất cả chỉ tiêu, phần thông tin chung và biểu mẫu hành chính của Phụ lục II.
- Thông tư 58/2026/TT-BYT ban hành ngày 30/11/2026, hiệu lực từ 15/01/2027: bổ sung yêu cầu quản lý vệ sinh lao động, sức khỏe người lao động và báo cáo theo Mẫu 01 Phụ lục VII trước ngày 15/01 năm sau. Phiên bản 3.2 chưa có module xuất Mẫu 01 này; cần bổ sung dữ liệu khám sức khỏe, bệnh nghề nghiệp, yếu tố có hại/quan trắc, sơ cứu cấp cứu và sổ theo dõi theo phụ lục tương ứng trước khi tuyên bố đáp ứng đầy đủ.
- Không xem FR/TRIR/SR là trường thay thế biểu mẫu nhà nước. Các định nghĩa và hệ số nêu ở mục 9 là KPI quản trị cần được doanh nghiệp phê duyệt và đối chiếu yêu cầu của khách hàng/chuẩn áp dụng.
- Trước khi nộp báo cáo chính thức: đối chiếu số liệu với hồ sơ điều tra TNLĐ, danh sách lao động, hồ sơ y tế/BHXH, bảng công đã chốt và biểu mẫu/hướng dẫn của cơ quan tiếp nhận tại địa phương.
