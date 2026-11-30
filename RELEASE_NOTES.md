# IT Support Toolkit v0.2.2.7 — Check-Host, Record, IP Info và Whois

**Tải về:** dùng `ITSupportToolkit-Windows.exe` để cài hoặc cập nhật bằng một file, hoặc giải nén `ITSupportToolkit-Windows.zip` rồi chạy `Install.cmd`.

Gói `ITSupportToolkit-Edge-Store.zip` dùng để cập nhật Microsoft Edge Add-ons và được đính kèm trong GitHub Release này.

## Thay đổi từ v0.2.2.6

- Hoàn thiện tab Công cụ với Ping, HTTP, TCP, UDP qua Check-Host.net; hỗ trợ tối đa 50 node và cổng TCP/UDP riêng.
- Thêm Record qua Check-Host.cc trên một node gần Việt Nam; hỗ trợ A/AAAA, A, AAAA, NS, CNAME, SOA, MX, TXT, SRV, CAA, DNSKEY, SPF, ANY và **Tất cả bản ghi**.
- Chế độ Tất cả bản ghi kiểm tra 11 loại cụ thể, hiển thị tiến độ và hợp nhất kết quả.
- Thêm IP Info qua IPGeolocation.io API v3; API key chỉ lưu cục bộ và không xuất hiện trong lịch sử hoặc kết quả.
- Thêm Whois, menu chuột phải **Tra cứu WHOIS nhanh**, chuẩn hóa ngày `DD/MM/YYYY` và giao diện kết quả gọn hơn.
- Cho phép kéo thả hoặc dùng nút lên/xuống để sắp xếp nút công cụ trong Cài đặt; thứ tự được tự động lưu.
- Thêm trang xin toàn bộ quyền cần thiết trong lần cài đầu và mục quản lý quyền trong Cài đặt.
- Theo dõi Portal tự bỏ chọn đúng nguồn khi tab ghim bị đóng hoặc chuyển URL; nguồn còn lại vẫn hoạt động.
- Lưu thời gian tự tải lại không làm thay đổi trạng thái bật/tắt, nguồn theo dõi hoặc tab đã ghim.
- Giữ kiến trúc Browser-only; extension không tự nhấn Lưu, Tạo VM hoặc Deploy.

## Xác nhận đóng gói

- Manifest trong các gói là phiên bản **0.2.2.7**, Manifest V3 và không có `nativeMessaging`.
- Gói Edge Add-ons có `manifest.json` nằm ngay ở gốc ZIP và không chứa installer, mã nguồn hoặc Agent.
- Bộ cài Windows dùng launcher Go thuần, có kiểm tra `--verify`, cài mới và cập nhật đè.
- Bộ test **215/215** và production build đã đạt trước khi phát hành.
- Endpoint Whois được lưu dưới dạng Base64; gói không chứa API key, dữ liệu lịch sử hoặc dữ liệu Portal của người dùng.

## SHA-256

SHA-256 được công bố trong `SHA256SUMS.txt` đính kèm GitHub Release.

## Ghi chú

- GitHub Release đính kèm bộ cài Windows, gói Edge Add-ons và `SHA256SUMS.txt`.
- Gói Edge Add-ons cần được tải thủ công lên Microsoft Partner Center và vẫn phải qua quy trình xét duyệt của Microsoft.
