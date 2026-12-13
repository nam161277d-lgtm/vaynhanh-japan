# Website đăng ký vay tiền tại Nhật Bản

Luồng đăng ký:

1. Bấm “Vay ngay” → chọn số tiền vay và số tháng vay, lãi suất 7%/năm, xem khoản trả hằng tháng.
2. Điền thông tin cá nhân.
3. Chụp thẻ cư trú (thẻ ngoại kiều) mặt trước và mặt sau.
4. Quay video khuôn mặt trong khung dọc 9:16, có khung oval căn mặt và kiểm tra đầu thẳng trên trình duyệt hỗ trợ nhận diện khuôn mặt.
5. Xem lại hồ sơ, xác nhận đồng ý và gửi.

## Gửi hồ sơ về Telegram an toàn

Không đặt Telegram bot token trong `index.html` hoặc GitHub. Website GitHub Pages là công khai, bất kỳ ai cũng xem được mã nguồn và lấy token để điều khiển bot.

Kiến trúc cần dùng:

```text
Website (GitHub Pages)
  → Máy chủ trung gian (ví dụ Cloudflare Worker)
      giữ bí mật: TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID
  → Telegram Bot API (sendMessage / sendPhoto / sendVideo)
```

Máy chủ trung gian cần kiểm tra dữ liệu, giới hạn dung lượng và tần suất gửi, chỉ chấp nhận ảnh/video hợp lệ, và không lưu hồ sơ lâu hơn cần thiết. Sau khi triển khai, điền địa chỉ của máy chủ trung gian vào biến `API_ENDPOINT` trong `index.html`.

Nếu bot token đã từng được chia sẻ ở nơi không an toàn, hãy thu hồi và tạo token mới trong BotFather, rồi chỉ lưu token mới trong kho bí mật của máy chủ trung gian.

## Trước khi nhận khách thật

- Bổ sung tên công ty, địa chỉ tại Nhật và số đăng ký kinh doanh cho vay (貸金業登録番号) nếu trực tiếp cho vay.
- Xác nhận lãi suất 7% là lãi suất năm và các phí, hạn mức, điều kiện thực tế.
- Bổ sung chính sách bảo mật, thời gian lưu hồ sơ và cách khách yêu cầu xóa dữ liệu.
- Kiểm tra luồng camera trên iPhone Safari và Android Chrome bằng HTTPS.
