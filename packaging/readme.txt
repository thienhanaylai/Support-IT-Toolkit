IT SUPPORT TOOLKIT - GÓI NỘP MICROSOFT EDGE ADD-ONS
==================================================

Đây là gói ZIP để tải lên Microsoft Partner Center, không phải bộ cài Windows.
Tải lên nguyên file ITSupportToolkit-Edge-Store.zip; không cần giải nén.

Cấu trúc gói:
- manifest.json nằm ngay ở thư mục gốc của ZIP.
- popup.html, options.html, sidepanel.html, background.js là các trang/tiến trình của extension.
- assets/ chứa mã và giao diện đã build; icons/ chứa biểu tượng.
- readme.txt là hướng dẫn này. Gói không chứa file EXE, CMD, PS1 hay Agent.

Đây là bản Browser-only. Không cần cài Windows Local Agent, không đăng ký
Native Messaging và không chạy chương trình mạng riêng trên máy người dùng.
Các công cụ mạng gồm Ping, HTTP, TCP, UDP, DNS Record, IP Info và Whois.
Ping/HTTP/TCP/UDP dùng Check-Host.net; Record dùng Check-Host.cc; IP Info
dùng IPGeolocation.io với API key do người dùng tự cấu hình và lưu cục bộ.
Quyền HTTP/HTTPS và Portal chỉ được dùng sau khi người dùng chủ động cấp.

Gói ZIP không chứa API key hay dữ liệu lịch sử/Portal của người dùng.

Tạo lại gói từ mã nguồn:
  .\packaging\build-edge-store.ps1 -Force

Lưu ý: Cần hoàn thành mô tả, quyền truy cập, tài sản hình ảnh và
chính sách quyền riêng tư trên Partner Center. Không tải lên gói
ITSupportToolkit-Windows.zip để thay cho gói Edge Add-ons này.
