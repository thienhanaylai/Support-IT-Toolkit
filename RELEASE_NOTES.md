# IT Support Toolkit v0.3.3.1 — Theo dõi, Record và nhóm tab Portal

**Tải về:** dùng `ITSupportToolkit-Windows.exe` để cài hoặc cập nhật bằng một file, hoặc giải nén `ITSupportToolkit-Windows.zip` rồi chạy `Install.cmd`.

Gói `ITSupportToolkit-Edge-Store.zip` dùng để cập nhật Microsoft Edge Add-ons và được đính kèm trong GitHub Release này.

## Thay đổi từ v0.3.2

- Sửa Record TXT và SOA khi Check-Host.cc trả `checks.data` dạng object thay vì mảng.
- Hiển thị TXT sạch dạng `TXT google-site-verification=...`.
- Thêm nút **Thử lại** khi tra cứu WHOIS thất bại hoặc hết thời gian chờ.
- Badge icon nền đỏ chữ trắng, hiển thị đếm ngược `mm:ss` khi đang mở đúng tab Portal đã ghim; tab khác hiển thị số thông báo chưa đọc.
- Mỗi tab Portal đang ghim tự hiển thị `mm:ss` trên tiêu đề tab.
- Sửa chu kỳ Theo dõi 10–29 giây bằng cách lấy thiết lập qua background thay vì đọc storage trực tiếp.
- Thêm nhóm tab **Portal Long Vân** màu xanh cho tab Ticket/Computing đang theo dõi, tự cập nhật khi chọn/gỡ tab.
- Thêm tùy chọn bật/tắt nhóm tab và tự thu gọn trong Cài đặt.
- Bổ sung quyền `tabGroups`.
- Giữ kiến trúc Browser-only; extension không tự nhấn Lưu, Tạo VM hoặc Deploy.

## Xác nhận đóng gói

- Manifest trong các gói là phiên bản **0.3.3.1**, Manifest V3 và không có `nativeMessaging`.
- Gói Edge Add-ons có `manifest.json` nằm ngay ở gốc ZIP, không chứa installer, mã nguồn hoặc Agent.
- Bộ cài Windows dùng launcher Go thuần, có kiểm tra `--verify`, cài mới và cập nhật đè.
- Bộ test **235/235** và production build đã đạt trước khi phát hành.
- Endpoint Whois được lưu dưới dạng Base64; gói không chứa API key, dữ liệu lịch sử hoặc dữ liệu Portal của người dùng.

## SHA-256

SHA-256 được công bố trong `SHA256SUMS.txt` đính kèm GitHub Release.

## Ghi chú

- GitHub Release đính kèm bộ cài Windows, gói Edge Add-ons và `SHA256SUMS.txt`.
- Gói Edge Add-ons cần được tải thủ công lên Microsoft Partner Center và vẫn phải qua quy trình xét duyệt của Microsoft.
