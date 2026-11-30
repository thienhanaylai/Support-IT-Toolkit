# IT Support Toolkit v0.3.1 — Tự động điền Portal theo từng nhóm

**Tải về:** dùng `ITSupportToolkit-Windows.exe` để cài hoặc cập nhật bằng một file, hoặc giải nén `ITSupportToolkit-Windows.zip` rồi chạy `Install.cmd`.

Gói `ITSupportToolkit-Edge-Store.zip` dùng để cập nhật Microsoft Edge Add-ons và được đính kèm trong GitHub Release này.

## Thay đổi từ v0.3.0

- **Template / OS không còn tự động điền mặc định.** Khi Template hiện tại khác cấu hình đã sao chép, extension chỉ cảnh báo và giữ nguyên lựa chọn trên Portal.
- **Khu vực luôn chỉ đối chiếu**, không tự chọn hoặc thay đổi giá trị.
- Thêm mục **Tự động điền khi dán cấu hình VM** trong Cài đặt → Tùy chọn với công tắc riêng cho:
  - Template / OS
  - Tên VM
  - CPU / RAM / Internet
  - Disk
  - Cấu hình triển khai (reservation, Disk pool)
  - Hình thức Clone: Full
- Các tùy chọn tự động điền được lưu vào cài đặt và đi kèm khi export/import cấu hình.
- Giữ kiến trúc Browser-only; extension không tự nhấn Lưu, Tạo VM hoặc Deploy.

## Xác nhận đóng gói

- Manifest trong các gói là phiên bản **0.3.1**, Manifest V3 và không có `nativeMessaging`.
- Gói Edge Add-ons có `manifest.json` nằm ngay ở gốc ZIP, không chứa installer, mã nguồn hoặc Agent.
- Bộ cài Windows dùng launcher Go thuần, có kiểm tra `--verify`, cài mới và cập nhật đè.
- Bộ test **227/227** và production build đã đạt trước khi phát hành.
- Endpoint Whois được lưu dưới dạng Base64; gói không chứa API key, dữ liệu lịch sử hoặc dữ liệu Portal của người dùng.

## SHA-256

SHA-256 được công bố trong `SHA256SUMS.txt` đính kèm GitHub Release.

## Ghi chú

- GitHub Release đính kèm bộ cài Windows, gói Edge Add-ons và `SHA256SUMS.txt`.
- Gói Edge Add-ons cần được tải thủ công lên Microsoft Partner Center và vẫn phải qua quy trình xét duyệt của Microsoft.
