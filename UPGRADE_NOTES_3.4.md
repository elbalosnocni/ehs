# EHS Manager 3.4.0 – Giai đoạn 2: Mục tiêu KPI, Kế hoạch kiểm tra, Theo dõi khắc phục

## Cách nâng cấp
1. Chép các file mới/đổi trong `backend/` vào Apps Script (mới: PlanEngine.gs, KpiTarget.gs, InspectionPlan.gs, Remediation.gs; đổi: Api.gs, Config.gs, Kpi.gs, Setup.gs). Chép toàn bộ `frontend/` lên GitHub Pages.
2. Chạy `setupEHS()` một lần: nạp 23 khu vực kiểm tra (LOOKUP nhóm INSPECTION_AREA, bản dịch ở trạng thái DRAFT), 6 mục tiêu KPI đề xuất (DRAFT) và 2 SETTING mới.
3. Triển khai lại Web App (New version).
4. Vào **Mục tiêu KPI**: rà soát, sửa theo dữ liệu thực tế và chính sách công ty, rồi bấm Duyệt. Chỉ mục tiêu ĐÃ DUYỆT mới tô màu Đạt/Cảnh báo/Không đạt trên Dashboard.
5. Vào **Kế hoạch kiểm tra**: chọn năm + nhà máy, bấm "Tạo kế hoạch từ bộ khu vực đề xuất", bỏ khu vực không có, chỉnh tần suất. Bấm số trong ô tháng để sửa số lượt (0 = bỏ).
6. Duyệt bản dịch EN/ZH của khu vực ở trang Bản dịch.

## SETTING mới
- `KPI_TARGET_APPROVER_ROLES` (mặc định `Administrator,Manager`): giám đốc bộ phận (vai trò Manager) duyệt mục tiêu KPI; Administrator giữ lại để khôi phục. Người duyệt bị giới hạn theo phạm vi tài khoản (nhà máy/phân xưởng/bộ phận): chỉ duyệt được mục tiêu nằm trong phạm vi của mình. Mục tiêu cấp công ty (bộ đề xuất ban đầu) cần tài khoản Manager không giới hạn phạm vi hoặc Administrator duyệt.
- `TRANSLATION_APPROVER_ROLES` (mặc định mới `Administrator,Manager`): giám đốc bộ phận duyệt bản dịch. **Hệ thống đã cài từ 3.3 vẫn giữ giá trị cũ `Administrator,HSE`: hãy sửa tay ô Value trong sheet SETTING.** Tài khoản giám đốc bộ phận phải có Role = Manager.
- `ESCALATION_DAYS` (mặc định `7,30`): mức leo thang quá hạn 1 = 1–7 ngày, 2 = 8–30, 3 = trên 30.

## Quy tắc tính
- Tỷ lệ hoàn thành kiểm tra: chỉ các tháng đã kết thúc; mỗi lượt kiểm tra chỉ tính cho một dòng kế hoạch; không có kế hoạch thì hiển thị "—".
- Quá hạn tính theo ngày (hạn hôm nay chưa quá hạn).
- Đóng đúng hạn = hoàn thành đúng hạn / hoàn thành trong kỳ (chỉ mục có đủ ngày hạn và ngày hoàn thành). Unsafe Act/Condition không lưu ngày hoàn thành nên không vào tỷ lệ này; CAPA dùng CompletedDate/ClosedDate/VerifiedDate, Inspection dùng VerifiedDate.

## Căn cứ của bộ đề xuất – ĐỌC TRƯỚC KHI DUYỆT
| Chỉ số | Đề xuất (xanh/vàng) | Căn cứ | Độ tin cậy |
|---|---|---|---|
| TRIR | 2,0 / 3,0 | BLS Mỹ 2024: chế biến thực phẩm ≈3,0; đồ uống ≈3,4; tư nhân 2,3 | Trung bình – số liệu Mỹ, không phải Việt Nam |
| FR | 3,0 / 6,0 | BLS: ca nghỉ làm ≈1,2/100 lao động ≈6/1 triệu giờ | Trung bình |
| SR | 25 / 50 | Ước tính FR × 8 ngày (trung vị BLS) | THẤP |
| Tử vong | 0 | Chính sách tuyệt đối | — |
| Đóng đúng hạn | 90% / 80% | Thực hành tốt theo ISO 45001 (9.1, 10.2); không có ngưỡng chuẩn | Thực hành |
| Hoàn thành kiểm tra | 95% / 85% | Thực hành tốt | Thực hành |

Không có ngưỡng bắt buộc nào của Việt Nam cho FR/TRIR/SR. Hiệu chỉnh lại sau tối thiểu 6 tháng dữ liệu thật của công ty. Nếu khách hàng yêu cầu ngưỡng riêng, thêm dòng mới với căn cứ "Yêu cầu khách hàng".

## Giới hạn quan trọng
- **Các căn cứ pháp lý Việt Nam chưa được đối chiếu với văn bản gốc** (chỉ từ kết quả tìm kiếm/nguồn thứ cấp): Luật 57/2026/QH16 sửa đổi Luật ATVSLĐ (hiệu lực 01/3/2027), TT 27/2026/TT-BNV, TT 58/2026/TT-BYT, TT 36/2019/TT-BLĐTBXH, Luật PCCC 55/2024/QH15, NĐ 105/2025/NĐ-CP. Nhãn "Pháp luật" ở khu vực kiểm tra chỉ là gợi ý. Cần cán bộ pháp chế/ATVSLĐ xác nhận.
- Luật An toàn thực phẩm sửa đổi vẫn là dự thảo; hiện áp dụng Luật ATTP 2010.
- NFPA 61/652 (bụi cháy nổ) và ISO 45001/45004 là tham chiếu quốc tế, không bắt buộc tại Việt Nam.
- Bản dịch EN/ZH là bản máy, giám đốc bộ phận duyệt.
- Tồn đọng từ giai đoạn 1: `DRIVE_FOLDER_ID` thật còn nằm trong Config.gs và tài khoản mặc định `admin/Admin@123` trong Setup.gs. Nên chuyển ID sang Script Properties và đổi mật khẩu ngay sau cài đặt.
