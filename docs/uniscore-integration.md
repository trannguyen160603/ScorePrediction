# Nguồn dữ liệu Uniscore

Người dùng chọn Uniscore để thay nguồn mock. Tài liệu này ghi kết quả khảo sát ngày 07/12/2026; **chưa phải adapter đã triển khai**.

## Kết quả xác minh

- Website chính: https://uniscore.com/ có dữ liệu giải, lịch, live scores và kết quả. Trang giới thiệu nêu nguồn dữ liệu đầu vào gồm API-Football và Sportradar; điều đó không có nghĩa Uniscore cung cấp cùng API cho bên ngoài.
- Chưa tìm thấy developer portal, OpenAPI hoặc tài liệu API tích hợp công khai trên các trang chính thức đã kiểm tra. Không kết luận rằng họ không có private/partner API.
- HTML công khai dùng Next.js và chứa một số dữ liệu bootstrap/featured match. Đây không phải contract đầy đủ cho danh sách giải/trận. Không lấy một featured match rồi tuyên bố đã tích hợp toàn bộ dữ liệu.
- Payload hiển thị có nhiều trường điểm, gồm current/display, period1/period2, ft_score_only, extra-time và penalty. Chưa xác minh semantics đầy đủ của từng field; không được suy ra regulation score từ tên field hoặc lấy display score làm điểm 90 phút.
- Điều khoản tại https://uniscore.com/terms-of-service/261, mục 2.10–2.11, hạn chế trích xuất/tổng hợp/scrape dữ liệu khi chưa có sự đồng ý bằng văn bản, trừ trường hợp pháp luật cho phép. Liên hệ: https://uniscore.com/contact. Cần phân biệt quyền truy cập website với quyền sử dụng data feed.

## Thông tin đang cần làm rõ

Người dùng đã có API/endpoint hoặc data feed do Uniscore cấp, hay dự định đọc website công khai? Câu hỏi này đã được gửi trong cuộc trò chuyện. Không cần đưa API key hoặc token vào chat.

Nếu có API/feed, cần contract cho competitions, seasons, teams, fixtures theo giải/ngày, live/final score, pagination, authentication/rate limit và semantics điểm 90 phút. Chỉ URL trang chủ không đủ để triển khai adapter production đúng dữ liệu.

Nếu chọn hướng website, phải đánh giá riêng cách truy cập, quyền sử dụng và độ ổn định; các endpoint phục vụ frontend không được mô tả thành API chính thức. Không sử dụng dữ liệu chưa kiểm chứng để tự chốt trận.

## Kiến trúc tích hợp dự kiến

`Uniscore → adapter backend FootballDataProvider → FixtureSyncService → PostgreSQL → API → iOS`.

- Adapter ở packages/football-provider, đăng ký qua factory. iOS không gọi Uniscore trực tiếp.
- Giữ ID provider/externalId ổn định, normalize/validate trước khi ghi database.
- Bật cấu hình nguồn thật chỉ sau khi đã xác minh phản hồi thực tế; không âm thầm fallback sang mock.
- Tôn trọng timeout, pagination, rate limit, cache và freshness của nguồn. Không dùng thời gian tải làm providerLastUpdatedAt nếu nguồn không cung cấp timestamp.
- Khi không xác minh được điểm 90 phút: regulationScore=null, regulationTimeComplete=false, không tạo settlement job.
- Kiểm tra bằng response mẫu đã xác minh và smoke read-only với nguồn, rồi kiểm tra league/follow/fixtures trong workspace. Không xóa trận hoặc lượt xu hiện có khi chuyển provider.

## Trạng thái code

Ở thời điểm khảo sát này factory vẫn chỉ cấu hình mock; chưa thay .env, chưa bật crawler/poller Uniscore và chưa nhập dữ liệu Uniscore vào database. Không chạy lại build/test vì chưa thay đổi code.
