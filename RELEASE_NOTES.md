# IT Support Toolkit v0.3.2 — Giới hạn phạm vi can thiệp Portal

**Tải về:** dùng `ITSupportToolkit-Windows.exe` để cài hoặc cập nhật bằng một file, hoặc giải nén `ITSupportToolkit-Windows.zip` rồi chạy `Install.cmd`.

Gói `ITSupportToolkit-Edge-Store.zip` dùng để cập nhật Microsoft Edge Add-ons và được đính kèm trong GitHub Release này.

## Thay đổi từ v0.3.1

- Loại trừ hoàn toàn trang lỗi `/crm/error.xhtml` khỏi content script Portal.
- Thêm kiểm tra dừng sớm với mọi đường dẫn `*/error.xhtml` trong `portal.js`.
- Khi reload extension, đăng ký content script cũ tự cập nhật sang danh sách loại trừ mới.
- Giữ nguyên phạm vi tính năng: đọc DOM và thêm nút hỗ trợ; không đọc cookie/mật khẩu, không gọi API nội bộ và không chèn jQuery vào Portal.
- Lỗi `$ is not defined` trong `ripple.js` của Portal không do extension gây ra; extension chạy trong isolated world và không còn chạy trên trang lỗi.
- Giữ kiến trúc Browser-only; extension không tự nhấn Lưu, Tạo VM hoặc Deploy.

## Xác nhận đóng gói

- Manifest trong các gói là phiên bản **0.3.2**, Manifest V3 và không có `nativeMessaging`.
- Gói Edge Add-ons có `manifest.json` nằm ngay ở gốc ZIP, không chứa installer, mã nguồn hoặc Agent.
- Bộ cài Windows dùng launcher Go thuần, có kiểm tra `--verify`, cài mới và cập nhật đè.
- Bộ test **227/227** và production build đã đạt trước khi phát hành.
- Endpoint Whois được lưu dưới dạng Base64; gói không chứa API key, dữ liệu lịch sử hoặc dữ liệu Portal của người dùng.

## SHA-256

SHA-256 được công bố trong `SHA256SUMS.txt` đính kèm GitHub Release.

## Ghi chú

- GitHub Release đính kèm bộ cài Windows, gói Edge Add-ons và `SHA256SUMS.txt`.
- Gói Edge Add-ons cần được tải thủ công lên Microsoft Partner Center và vẫn phải qua quy trình xét duyệt của Microsoft.
