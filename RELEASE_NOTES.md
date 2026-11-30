# IT Support Toolkit v0.3.0 — Sao lưu cấu hình và Ping nhanh

**Tải về:** dùng `ITSupportToolkit-Windows.exe` để cài hoặc cập nhật bằng một file, hoặc giải nén `ITSupportToolkit-Windows.zip` rồi chạy `Install.cmd`.

Gói `ITSupportToolkit-Edge-Store.zip` dùng để cập nhật Microsoft Edge Add-ons và được đính kèm trong GitHub Release này.

## Thay đổi từ v0.2.2.7

- Thêm tab **Sao lưu cấu hình** trong Cài đặt để export và import toàn bộ thiết lập qua JSON.
- File sao lưu gồm cài đặt chung, API key IPGeolocation.io, thứ tự nút công cụ, template tin nhắn, Tag Element, cấu hình VM Portal, Theo dõi Portal và tùy chọn tạo mật khẩu.
- Import kiểm tra định dạng, phiên bản và giới hạn dữ liệu; hiển thị tóm tắt trước khi ghi đè và giữ nguyên lịch sử, Authenticator.
- Thêm **Import Auth** ngay trong Cài đặt → Authenticator để nhập file TXT chứa liên kết TOTP, tự bỏ qua tài khoản đã có và giới hạn 100 tài khoản.
- Bỏ tiêu đề lớn **Check-Host** để tab Công cụ gọn hơn.
- Chọn **Kiểm tra check host IP** từ menu chuột phải giờ tự chuyển sang **Ping** và chạy ngay với IP/domain đã chọn.
- Gọn phần liên kết báo cáo của kết quả Record.
- Giữ kiến trúc Browser-only; extension không tự nhấn Lưu, Tạo VM hoặc Deploy.

## Xác nhận đóng gói

- Manifest trong các gói là phiên bản **0.3.0**, Manifest V3 và không có `nativeMessaging`.
- Gói Edge Add-ons có `manifest.json` nằm ngay ở gốc ZIP, không chứa installer, mã nguồn hoặc Agent.
- Bộ cài Windows dùng launcher Go thuần, có kiểm tra `--verify`, cài mới và cập nhật đè.
- Bộ test **222/222** và production build đã đạt trước khi phát hành.
- Endpoint Whois được lưu dưới dạng Base64; gói không chứa API key, dữ liệu lịch sử hoặc dữ liệu Portal của người dùng.

## SHA-256

SHA-256 được công bố trong `SHA256SUMS.txt` đính kèm GitHub Release.

## Ghi chú

- GitHub Release đính kèm bộ cài Windows, gói Edge Add-ons và `SHA256SUMS.txt`.
- Gói Edge Add-ons cần được tải thủ công lên Microsoft Partner Center và vẫn phải qua quy trình xét duyệt của Microsoft.
