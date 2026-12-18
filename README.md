<p align="center">
  <img src="logov2.png" alt="IT Support Toolkit" width="220">
</p>

<h1 align="center">IT Support Toolkit</h1>

<p align="center">
  Extension hỗ trợ kỹ thuật trên Chrome và Microsoft Edge, tối ưu cho quy trình vận hành Portal Long Vân.
</p>

<p align="center">
  <a href="https://github.com/thienhanaylai/Support-IT-Toolkit/releases/tag/v0.3.5"><img src="https://img.shields.io/badge/version-0.3.5-1565c0" alt="Version 0.3.5"></a>
  <img src="https://img.shields.io/badge/Manifest-V3-00a86b" alt="Manifest V3">
  <img src="https://img.shields.io/badge/runtime-Browser--only-0b3a67" alt="Browser-only">
  <img src="https://img.shields.io/badge/tests-261%20passed-f2b705" alt="261 tests passed">
</p>

---

## Giới thiệu

**IT Support Toolkit** tập hợp các thao tác hỗ trợ kỹ thuật thường dùng vào một extension duy nhất:

- Kiểm tra Ping, HTTP, TCP, UDP, DNS Record, IP Info và Whois.
- Quản lý mã TOTP Authenticator và tạo mật khẩu an toàn.
- Sao chép, đối chiếu và điền cấu hình VM trên Portal Long Vân.
- Cài đặt tự động điền VM: bật/tắt từng nhóm (bao gồm Tên VM ở cả trang Tạo Computing thường và nâng cao); kéo-thả hoặc dùng ↑/↓ để chuyển bước điền Tên VM. Các bước còn lại giữ thứ tự an toàn theo các cập nhật AJAX của Portal. Cần bấm Lưu trong Cài đặt để áp dụng.
- Theo dõi Ticket và Computing triển khai lỗi bằng lịch tự tải lại, thông báo Windows và badge chưa đọc. Mỗi tab Portal đã ghim theo dõi tự hiển thị đếm ngược `mm:ss` ngay trên tiêu đề tab. Badge nền đỏ chữ trắng chỉ hiện đếm ngược khi đang mở đúng tab ghim đó; ở tab khác hoặc khi tắt theo dõi, badge hiển thị số thông báo chưa đọc.
- Tab **Công cụ** có **IP Subnet** để tính IPv4/CIDR hoặc subnet mask: Network, Broadcast, dải host, số host, wildcard mask và lớp/phạm vi địa chỉ. Có thể nhập nhanh nhiều prefix như `24 25 26` để so sánh số IP và dải host; hỗ trợ sao chép kết quả.
- Soạn nội dung bàn giao VM bằng template và liên kết người dùng Matrix.
- Lưu lịch sử cục bộ và xuất báo cáo khi người dùng yêu cầu.
- Đổi thứ tự các nút công cụ trong trang Cài đặt.
- Xuất và nhập toàn bộ cấu hình qua JSON, gồm API key, template tin nhắn, Tag Element và cấu hình VM/Portal.

Extension chạy hoàn toàn trong trình duyệt, không cần Native Agent, backend, tài khoản riêng hoặc quyền Administrator. Dự án không thu thập telemetry.

## Tải nhanh

Tải bản mới nhất tại:

**[GitHub Releases — IT Support Toolkit v0.3.5](https://github.com/thienhanaylai/Support-IT-Toolkit/releases/tag/v0.3.5)**

| Gói | Mục đích |
|---|---|
| `ITSupportToolkit-Windows.exe` | Cài/cập nhật bằng một file trên Windows (bản 0.3.5). |
| `ITSupportToolkit-Windows.zip` | Bộ cài có mã script đọc được (bản 0.3.5). |
| `ITSupportToolkit-Edge-Store.zip` | Gói riêng để nộp/cập nhật Microsoft Edge Add-ons (bản 0.3.5). |

> [!NOTE]
> Bản **0.3.5** phát hành đồng thời bộ cài Windows và gói Edge Add-ons để nộp lên Partner Center.

> [!NOTE]
> EXE chỉ chép extension production vào `%LOCALAPPDATA%\ITSupportToolkit\extension`. Nó không gọi PowerShell/CMD, không chạy script tạm, không dùng UI Automation và không tải mã thực thi từ Internet.

> [!WARNING]
> EXE hiện chưa được ký Authenticode nên Windows SmartScreen hoặc một số engine heuristic có thể hiển thị cảnh báo.

## Tính năng chính

### Công cụ mạng

| Công cụ | Cách hoạt động | Ghi chú |
|---|---|---|
| **IP Public** | Fetch `https://ifconfig.me/ip` | Kiểm tra và xác thực IPv4/IPv6, không gửi cookie. |
| **HTTP Ping** | HEAD/GET trực tiếp từ trình duyệt | Thực hiện 1–5 lần và đo tới response headers; không phải ICMP RTT. |
| **DNS over HTTPS** | Cloudflare, Google hoặc Quad9 | Hỗ trợ A, AAAA, CNAME, MX, TXT, NS, SOA, PTR, CAA và SRV. |
| **Check-Host, Record & IP Info** | `check-host.net`, `check-host.cc`, `ipgeolocation.io` | Ping ICMP, HTTP, TCP và UDP qua Check-Host.net; kiểm tra Record DNS của domain qua một node Check-Host.cc gần Việt Nam; tra cứu vị trí, ASN, mạng, công ty và múi giờ của IPv4/IPv6. |
| **Whois** | WHOIS API | Nhập tên miền để xem ngày đăng ký/hết hạn, nhà đăng ký, trạng thái, DNSSEC và nameserver. Bôi đen tên miền rồi chuột phải → **Tra cứu WHOIS nhanh**. |
| **Thông tin VM** | Đọc DOM tab Portal hiện tại | Chỉ chạy khi người dùng chủ động nhấn nút. |

Các công cụ native cũ chạy từ máy người dùng như Traceroute, quét Port, DNS hệ điều hành, SSL/TLS và mạng LAN không còn nằm trong UI/runtime Browser-only. Ping/TCP/UDP đa điểm mới chạy trên node từ xa của Check-Host, không phản ánh trực tiếp mạng nội bộ của máy.

### Hỗ trợ Portal Long Vân

Quyền truy cập `https://portal.longvan.vn/*` là quyền tùy chọn, chỉ được yêu cầu sau khi người dùng chủ động cấp. Content script chạy trong isolated world, không chèn jQuery hay script vào trang, không đọc cookie/mật khẩu và không chạy trên trang lỗi `/crm/error.xhtml` của Portal.

| Khu vực | Chức năng |
|---|---|
| **Trang Dịch vụ** | Sao chép CORE, RAM, Internet, Storage, OS, Site Provider, loại dịch vụ, chủ sở hữu và mã dịch vụ. Nút **Copy tài nguyên** sao chép nhanh dạng `x core x gb ram x gb disk`. |
| **Tạo Computing** | Dán tài nguyên, đối chiếu OS/Site, gợi ý tên VM, hỗ trợ tạo mật khẩu và tự chuyển **Hình thức Clone** từ LINKED sang FULL sau cùng. |
| **Tạo Computing nâng cao** | Điền Tên → Template → Cấu hình triển khai → CPU → RAM → Internet → Reservation → Disk, sau đó chuyển **Hình thức Clone** sang **Full** ở bước cuối. |
| **Chi tiết Computing** | **Copy VM** sao chép thông tin VM (không gồm Password), **Copy nâng cao** cho phép chỉnh sửa trước khi sao chép. Icon cạnh Tên computing, Tên VM, VMID, Username, Password, VMP và ResourcePool sao chép riêng giá trị đang hiển thị; Password đang bị che cần bấm biểu tượng mắt để hiện trước. |
| **Dán cấu hình VM** | Điền cấu hình đã sao chép vào trang Tạo Computing; có thể bật/tắt riêng Template, Tên VM, CPU/RAM/Internet, Disk, Cấu hình triển khai và Clone Full trong Cài đặt. Khu vực chỉ được đối chiếu, không tự đổi. |
| **Nhóm tab Portal** | Gom tab Ticket và Computing đang theo dõi vào nhóm **Portal Long Vân** màu xanh; tự cập nhật khi chọn/gỡ tab và có thể tự thu gọn trong Cài đặt. Tab đang ghim trên thanh tab không thể đưa vào nhóm. |
| **Xác thực hai lớp** | Nhận diện hộp OTP và điền mã TOTP hiện tại mà không đưa secret vào content script. |

Extension không tự nhấn **Lưu** hoặc **Tạo VM**. Người dùng luôn kiểm tra và xác nhận dữ liệu trước khi gửi form.

### Copy VM, template và Matrix Tag

- Chỉnh sửa thông tin VM và thêm nội dung trước khi sao chép.
- Chọn template để chèn ngay; hỗ trợ tạo, cập nhật và xóa template.
- Template đã lưu hiển thị gọn theo từng dòng với nút chỉnh sửa và thùng rác.
- Quản lý Tag Element theo từng lĩnh vực hoặc từng thành viên.
- Tag được xuất dưới dạng liên kết Matrix chuẩn:

```text
[username](https://matrix.to/#/@iduser:domain)
```

- Giao diện dùng bảng màu xanh/vàng của Portal, hỗ trợ theme Sáng và Tối. Công tắc trong tiêu đề popup đổi theme và lưu chung với Cài đặt.

### Authenticator và Password Generator

- TOTP Authenticator: import liên kết, ảnh hoặc TXT; chọn vùng QR; tìm kiếm, sắp xếp, chỉnh sửa nhãn và export TXT.
- Secret TOTP được mã hóa AES-GCM trước khi lưu trong `chrome.storage.local`.
- Password Generator sử dụng `crypto.getRandomValues()`, hỗ trợ độ dài 4–128, nhóm ký tự, số ký tự đặc biệt và danh sách loại trừ.
- Lịch sử mật khẩu và thời điểm tạo được lưu trong `chrome.storage.local` để giữ lại qua các phiên trình duyệt; không đưa vào báo cáo hoặc dữ liệu xuất cấu hình.

## Cài đặt

### Cách 1: Dùng gói Windows

1. Tải `ITSupportToolkit-Windows.exe` từ trang Release.
2. Chạy file để chép extension vào:

   ```text
   %LOCALAPPDATA%\ITSupportToolkit\extension
   ```

3. Mở `chrome://extensions/` hoặc `edge://extensions/`.
4. Bật **Developer mode**.
5. Chọn **Load unpacked** và trỏ tới thư mục extension ở bước 2.

Bạn cũng có thể giải nén `ITSupportToolkit-Windows.zip` và chạy `Install.cmd`.

### Cách 2: Build từ mã nguồn

Yêu cầu Node.js 20+ và npm:

```powershell
git clone https://github.com/thienhanaylai/Support-IT-Toolkit.git
cd Support-IT-Toolkit\extension
npm ci
npm run build
```

Sau đó bật **Developer mode**, chọn **Load unpacked** và trỏ tới `extension/dist`.

### Cập nhật bản Load unpacked

- Nếu load từ `extension/dist`: chạy lại `npm run build`, rồi bấm **Reload/Tải lại**.
- Nếu load từ `%LOCALAPPDATA%\ITSupportToolkit\extension`: chạy bộ cài mới, rồi bấm **Reload/Tải lại**.
- Refresh các tab Portal đang mở để nạp content script mới.
- Giữ nguyên đường dẫn và Extension ID để bảo toàn dữ liệu trong `chrome.storage.local`.

## Quyền riêng tư và bảo mật

- Manifest không yêu cầu `nativeMessaging`.
- Không có backend riêng, tài khoản extension hoặc telemetry.
- IP Public gửi request tới `ifconfig.me`.
- HTTP Ping dùng quyền HTTP/HTTPS được cấp một lần trong trang thiết lập ban đầu hoặc Cài đặt.
- DNS over HTTPS gửi truy vấn tới resolver công cộng đã chọn.
- Ping/HTTP/TCP/UDP gửi domain/IP và cổng do người dùng chọn tới `check-host.net`.
- Record gửi domain và loại bản ghi tới một node gần Việt Nam của `api.check-host.cc`; hỗ trợ A/AAAA, A, AAAA, NS, CNAME, SOA, MX, TXT, SRV, CAA, DNSKEY, SPF, ANY và **Tất cả bản ghi**. Chế độ Tất cả bản ghi lần lượt kiểm tra 11 loại cụ thể rồi hợp nhất kết quả.
- IP Info gửi IPv4/IPv6 tới API v3 của `ipgeolocation.io`. API key do người dùng cấu hình, chỉ lưu trong bộ nhớ cục bộ của extension và không được ghi vào lịch sử/kết quả.
- Whois chỉ gửi tên miền do người dùng nhập tới WHOIS API đã cấu hình trong bản build, không gửi IP hay thông tin tài khoản.
- File sao lưu cấu hình do người dùng chủ động xuất có chứa API key và nội dung template dạng đọc được; không gửi file qua kênh công khai.
- Lịch sử chỉ lưu cục bộ tối đa 50 kết quả khi tùy chọn lưu được bật.
- Báo cáo HTML chỉ được tạo khi người dùng chủ động xuất.
- Các trường phổ biến như API key, authorization, password và token được loại khỏi dữ liệu lưu/xuất.

> [!IMPORTANT]
> Không dùng DNS resolver, Check-Host hoặc IPGeolocation.io cho tên miền, IP hay cổng nội bộ nhạy cảm nếu chính sách của tổ chức không cho phép gửi dữ liệu kiểm tra ra ngoài.

## Phát triển và kiểm thử

```powershell
cd extension
npm ci
npm test
npm run build
cd ..
.\packaging\test-setup.ps1
.\packaging\build-release.ps1 -Force
.\packaging\build-edge-store.ps1 -Force
```

Các script đóng gói xác minh phiên bản Manifest, file bắt buộc, cấu trúc ZIP và việc không có `nativeMessaging`.

## Tài liệu

- [Ghi chú phát hành](RELEASE_NOTES.md)
- [Hướng dẫn gói Windows](packaging/INSTALL.md)
- [Hướng dẫn Microsoft Edge Add-ons](packaging/EDGE_STORE.md)

---

<p align="center">
  <strong>IT Support Toolkit</strong> — công cụ hỗ trợ kỹ thuật nhanh, minh bạch và chạy trực tiếp trong trình duyệt.
</p>
