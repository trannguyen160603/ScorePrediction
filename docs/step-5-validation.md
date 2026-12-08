# Bước 5 — FootballDataProvider abstraction

Thực hiện ngày 07/12/2026 (Asia/Ho_Chi_Minh). Theo yêu cầu mới của người dùng: **không thực hiện test**. Chỉ kiểm tra formatter, lint, typecheck và build các package liên quan; không chạy unit/integration/iOS tests, worker smoke check hoặc provider-info command.

## Đã triển khai

| Thành phần             | Hiện thực                                                                                                                                                                           |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Provider interface     | FootballDataProvider với đủ 8 operations: competitions, seasons, teams, fixtures, live scores, final scores, logos, last-updated time                                               |
| Domain model chuẩn     | FootballCompetition/Season/Team/Fixture/ScoreUpdate/TeamLogo, score và snapshot/page metadata trong packages/domain; không phụ thuộc SDK/API cụ thể                                 |
| Normalization boundary | Zod schemas kiểm tra shape, IDs, UTC timestamps, scores, confidence, HTTP(S) logo URL, regulation completeness; normalizeProviderRecord từ chối field vendor chưa map/khác provider |
| Mock provider          | Fixture cố định: 1 competition, 1 season, 2 team, 3 trận upcoming/live/finished; trong bộ nhớ, không network/DB/seed                                                                |
| Queries                | Filter competition/season/team, kickoff from inclusive/to exclusive, pagination cursor/limit, nullable logos                                                                        |
| Source metadata        | provider/source/fetchedAt/lastUpdatedAt; phân biệt thời điểm fetch với thời điểm dữ liệu nguồn                                                                                      |
| Freshness/cancellation | maxAgeMs tùy chọn dựa vào source timestamp, không biết timestamp thì từ chối nếu yêu cầu freshness; AbortSignal đã abort được propagate                                             |
| Typed errors           | RATE_LIMITED, UNAUTHORIZED, TIMEOUT, STALE_DATA, INVALID_RESPONSE, UNAVAILABLE; rate-limit có retryAfterMs, retryable chỉ là metadata                                               |
| Worker DI              | startWorker nhận FootballDataProvider; entry point chọn bằng FOOTBALL_PROVIDER, default mock; không đăng ký job sync                                                                |
| Factory                | Hỗ trợ registry adapter bổ sung; selector không biết trả UNAVAILABLE, không tự fallback sang dữ liệu giả                                                                            |
| Manual diagnostics     | Có pnpm worker:provider để in provider/source/capabilities/counts/metadata; chưa thực thi trong lần này                                                                             |

Domain không import provider. Provider phụ thuộc domain và Zod, không phụ thuộc Prisma hoặc vendor SDK. Core worker có thể nhận adapter khác mà không đổi domain/UI; composition root chịu trách nhiệm đăng ký factory/adapter thật sau này.

## Quy ước kết quả và fixture

Fixtures công khai tại packages/football-provider/src/fixtures.ts, được đóng băng và copy riêng khi tạo instance. Custom dataset/clock/failure factories có thể truyền qua constructor cho việc kiểm tra sau này. Không tạo file *.test.ts mới trong Bước 5.

Regulation score, raw total, regulationTimeComplete, extra-time và penalty-shootout flags là các trường độc lập. Trận finished mẫu có rawScore 3-2 sau hiệp phụ và regulationScore 1-1; không sao chép raw score sang regulation score. Khi provider chưa biết tỷ số 90 phút, giữ null và complete=false. Chưa tính settlement.

Team participation chứa cặp competition/season; season external ID được scope theo competition. Dataset validator kiểm tra duplicate identity và references tồn tại. Tên mock thể hiện rõ dữ liệu giả, không dùng thương hiệu hoặc logo thật. Logos mẫu là null; không có tải ảnh.

Source mốc fixture cố định ở 2026-12-07T00:00:00.000Z. Page lastUpdatedAt dùng timestamp cũ nhất trong các item trả về (null nếu có item không biết thời điểm); page rỗng dùng mốc dataset. getLastUpdatedTime dùng mốc snapshot toàn dataset. Mock không tự đổi source timestamp để làm dữ liệu trông như mới. Clock/freshness hợp lệ được kiểm tra khi gọi operation. Dùng cursor với cùng query/filter khi đọc trang tiếp theo.

Error messages chỉ chứa code, không chứa upstream body/URL/API key. Lỗi query, cursor hoặc clock do caller truyền sai là input/validation error; upstream result sai shape/provider hoặc fixture references sai dùng INVALID_RESPONSE. AbortSignal dùng lỗi abort chuẩn của nền tảng. Retry/backoff và timeout HTTP thật chưa được triển khai vì chưa có adapter mạng/job runner.

## Lệnh đã chạy

| Lệnh                                                                                  | Kết quả                                                             |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `pnpm install --offline`                                                              | Pass; cập nhật workspace links/lockfile, dùng Zod đã có trong cache |
| Prettier trên source/package/docs thay đổi                                            | Pass                                                                |
| `pnpm exec eslint packages/domain/src packages/football-provider/src apps/worker/src` | Pass                                                                |
| `pnpm --filter '@scoreprediction/worker...' -r build`                                 | Pass cho domain, football-provider, worker                          |
| `pnpm --filter '@scoreprediction/worker...' -r typecheck`                             | Pass cho ba package liên quan                                       |
| `git diff --check`                                                                    | Pass                                                                |
| Unit/integration/iOS tests                                                            | **Không chạy theo yêu cầu**                                         |
| Worker/provider smoke/runtime commands                                                | **Không chạy theo yêu cầu**                                         |

Typecheck bao gồm source và các file test cũ trong tsconfig nhưng không thực thi test. Build chỉ dùng tsc, không khởi động worker/provider hoặc truy cập database. Kết quả trên chứng minh compile/static checks, **chưa chứng minh hành vi runtime** của mock/worker. Không lấy số test pass từ Bước 4 làm kết quả Bước 5.

## File tạo/thay đổi

- packages/domain/src/football.ts và src/index.ts.
- packages/football-provider/src/provider.ts, errors.ts, normalization.ts, fixtures.ts, mock.ts, factory.ts, index.ts; package.json.
- apps/worker/src/worker.ts, index.ts, provider-info.ts; package.json.
- Root package.json, pnpm-lock.yaml, .env.example.
- README.md, docs/architecture.md và docs/step-5-validation.md.

Không đổi iOS, API routes, Prisma schema/migrations hoặc hai tài liệu spec/flow gốc. Không ghi dữ liệu vào PostgreSQL. Không sửa/xóa test cũ hoặc tắt CI tests; chỉ bỏ việc chạy chúng trong lần triển khai này.

## Giới hạn và bước tiếp theo

Không có lỗi formatter/lint/typecheck/build còn lại. Runtime và acceptance criteria “worker chạy được với mock” mới được wiring/typecheck, chưa xác nhận bằng execution do yêu cầu không test. Chưa chọn/cài nhà cung cấp thật hoặc API key.

Bước kế tiếp là Bước 6: FixtureSyncService, upsert, retry/backoff, job log và đồng bộ kết quả. Chưa triển khai các phần đó. Lệnh `pnpm worker:provider` chỉ là lựa chọn kiểm tra thủ công về sau, chưa được chạy trong phiên này.
