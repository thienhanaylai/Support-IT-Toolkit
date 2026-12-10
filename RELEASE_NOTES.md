# IT Support Toolkit v0.3.4 — So sánh tài nguyên VM và sửa WHOIS

**Tải về:** dùng `ITSupportToolkit-Windows.exe` để cài hoặc cập nhật bằng một file, hoặc giải nén `ITSupportToolkit-Windows.zip` rồi chạy `Install.cmd`.

Gói `ITSupportToolkit-Edge-Store.zip` dùng để cập nhật Microsoft Edge Add-ons và được đính kèm trong GitHub Release này.

## Thay đổi từ v0.3.3.1

- Thêm nút **So sánh tài nguyên** ở hàng **Tài nguyên** trên trang Chi tiết Computing.
- Tự bấm **Đồng bộ** Computing, tự xác nhận hộp thoại nếu Portal có, chờ AJAX ổn định rồi mới đọc tài nguyên.
- Hỗ trợ cả Portal đồng bộ trực tiếp (không có hộp xác nhận) và Portal có hộp xác nhận.
- So sánh CPU, RAM, Internet, Storage và Hệ điều hành giữa gói dịch vụ đã sao chép và VM thực tế.
- Kết quả hiển thị dạng popup rộng hơn, không đẩy các dòng tài nguyên bên dưới; đóng bằng nút × hoặc bấm nền.
- Hiển thị tổng kết số trường khớp/lệch/chưa rõ, chi tiết từng Disk và Disk pool.
- Đối chiếu mã dịch vụ đúng theo mã ở phần **Dịch vụ** của trang Computing, hỗ trợ hậu tố dạng `20.291753.5321-1_10.19363696`.
- Cảnh báo khi mã dịch vụ đã sao chép không khớp mã trên VM, kèm mã thực tế để đối chiếu.
- So sánh OS theo cả dòng OS chung và dòng Template để tránh báo lệch sai với Windows.
- Sửa layout cụm nút Copy nhanh / Copy nâng cao / So sánh tài nguyên, không còn tràn hoặc ép tiêu đề xuống dòng.
- Nút **Sao chép thông số** giữ trong panel **Nhóm thuộc tính** của trang Dịch vụ.
- WHOIS: tên miền chưa đăng ký hiển thị đúng kết quả “Tên miền này chưa được đăng ký.” thay vì lỗi `Object required to be not null`.
- WHOIS: không còn hiện các dòng ngày đăng ký, nhà đăng ký, nameserver rỗng với tên miền chưa đăng ký.
- Giữ kiến trúc Browser-only; extension không tự nhấn Lưu, Tạo VM hoặc Deploy.

## Xác nhận đóng gói

- Manifest trong các gói là phiên bản **0.3.4**, Manifest V3 và không có `nativeMessaging`.
- Gói Edge Add-ons có `manifest.json` nằm ngay ở gốc ZIP, không chứa installer, mã nguồn hoặc Agent.
- Quyền `tabGroups` chỉ dùng để gom tab Portal đang theo dõi vào nhóm **Portal Long Vân**.
- Bộ cài Windows dùng launcher Go thuần, có kiểm tra `--verify`, cài mới và cập nhật đè.
- Bộ test **245/245** và production build đã đạt trước khi phát hành.
- Endpoint Whois được lưu dưới dạng Base64; gói không chứa API key, dữ liệu lịch sử hoặc dữ liệu Portal của người dùng.

## SHA-256

SHA-256 được công bố trong `SHA256SUMS.txt` đính kèm GitHub Release.

## Ghi chú

- GitHub Release đính kèm bộ cài Windows, gói Edge Add-ons và `SHA256SUMS.txt`.
- Gói Edge Add-ons cần được tải thủ công lên Microsoft Partner Center và vẫn phải qua quy trình xét duyệt của Microsoft.
