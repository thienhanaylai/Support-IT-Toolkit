# IT Support Toolkit v0.3.5 — Công cụ subnet và cải tiến Portal

**Tải về:** dùng `ITSupportToolkit-Windows.exe` để cài/cập nhật, hoặc giải nén `ITSupportToolkit-Windows.zip` rồi chạy `Install.cmd`.

Gói `ITSupportToolkit-Edge-Store.zip` dành để tải lên Microsoft Partner Center và được đính kèm trong GitHub Release này.

## Điểm mới

- Thêm **IP Subnet** để tính IPv4/CIDR hoặc subnet mask, so sánh nhiều prefix, và sao chép kết quả.
- Thêm khả năng hủy tác vụ kiểm tra mạng đang chạy.
- Lưu lịch sử tạo mật khẩu cùng thời điểm tạo qua các phiên trình duyệt; tự chuyển dữ liệu cũ còn trong phiên hiện tại.
- Cải thiện thao tác Portal: sao chép thông tin Computing, trạng thái Copy VM và điền OTP cạnh ô nhập mã.
- Bổ sung tùy chọn giao diện sáng/tối, tinh chỉnh popup và cải thiện quy trình tự động điền Portal.
- Giữ kiến trúc Browser-only; extension không tự nhấn Lưu, Tạo VM hoặc Deploy.
## Xác nhận

- Manifest trong các gói là phiên bản **0.3.5**, Manifest V3 và không có `nativeMessaging`.
- Gói Edge Add-ons có `manifest.json` ở gốc ZIP, không chứa installer, mã nguồn hoặc Agent.
- Production build thành công; **261/261 test đạt**.
- Gói không chứa API key, lịch sử mật khẩu hoặc dữ liệu Portal của người dùng.

## SHA-256 và ghi chú

- `SHA256SUMS.txt` đính kèm checksum SHA-256 của các gói.
- Gói Edge Add-ons cần được tải thủ công lên Partner Center và vẫn phải qua quy trình xét duyệt của Microsoft.
