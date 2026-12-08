# Kiến trúc sau Bước 13

Backend là nguồn dữ liệu chính. iOS gọi API bằng URLSession, token lưu trong Keychain. SwiftData cache đọc đã nối vào các màn hình workspace/giải/trận/Player; chưa có offline mutation queue. iOS chỉ gọi API backend, không gọi football provider.

| Module                     | Hiện thực                                                                                  |
| -------------------------- | ------------------------------------------------------------------------------------------ |
| apps/ios                   | SwiftUI auth/workspace, tabs, match/odds/Player/BetEntry, vi/en và SwiftData offline reads |
| apps/api                   | Fastify HTTP transport, Zod input, auth/membership/permission middleware, auth rate limits |
| apps/worker                | FixtureSyncService, DI provider, PostgreSQL jobs, retry/backoff/timeout và scheduler       |
| packages/domain            | Role policy và provider-neutral football models                                            |
| packages/db                | Prisma, Auth/Operations/FixtureSync repositories, transaction, audit và MutationReceipt    |
| packages/contracts         | Zod auth/workspace/error DTOs; catalogs và typed translation keys                          |
| packages/config            | API environment và database URL validation                                                 |
| packages/football-provider | Provider interface, normalization boundary, mock và errors                                 |
| packages/report            | ExcelJS XLSX + CSV fallback                                                                |

Mọi Prisma query nằm trong packages/db. Routes chỉ parse input, dùng guards/repository và serialize output. Integration tests có quyền truy vấn trực tiếp database để tạo namespace tạm, kiểm tra persistence và cleanup.

AdminAccount tồn tại độc lập với workspace; Membership là khóa ghép workspace/admin, role không được nhúng vào token. Guard đọc membership hiện tại. Mutations membership/invitation kiểm tra owner lại trong cùng transaction serializable, retry khi Prisma báo serialization conflict. Role update dùng expectedVersion; owner không bị downgrade nên workspace không mất owner.

Session giữ hash access token, hạn access và hạn session. RefreshToken lưu lịch sử hash và consumedAt. Rotation dùng conditional update để claim token một lần, tạo hash mới và thay access hash trong cùng transaction. Refresh replay commit việc revoke session trước khi API trả 401. Access token cũng được tra database nên revoke có hiệu lực ngay. Không lưu token hoặc mật khẩu dạng plaintext. Access TTL 15 phút, session 30 ngày cố định, invite 24 giờ.

Password dùng Node crypto scrypt, salt ngẫu nhiên 16 byte, N=32768/r=8/p=3, output 64 byte; comparison constant-time. Tham số nằm trong một cấu hình scrypt được [OWASP liệt kê](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#scrypt). Token dùng randomBytes(32), SHA-256 dùng để tra cứu digest. Token ngẫu nhiên không dùng cùng cơ chế hash chậm như mật khẩu.

Audit events ghi cùng transaction với login, invite, accept, role change, refresh/replay revoke và revoke; không chứa password/token. Chưa có API xem audit ở bước này. Chưa có transport email, đăng ký công khai, reset password, transfer owner hoặc phân quyền nâng cao.

OpenAPI chỉ khai báo endpoint đã triển khai. Guard tests nền tảng được bổ sung bằng integration tests của các API lock/settle/reopen production. HTTP API giải/trận/odds/Player/bets/sync đã có; settlement/statistics/reports/OCR import đã có từ Bước 10–13 trong `codex_vibe_code_flow.md`.

## Localization

Contracts locales en/vi và iOS String Catalog được đối chiếu bằng scripts/localization.mjs. Typed key enum Swift và TypeScript union/error mapping được generate từ các catalog; CI từ chối drift hoặc key thiếu. Các status keys là contract dịch độc lập với UI nghiệp vụ.

API errors là code và dữ liệu có cấu trúc, không phải UI sentence. Catch-all 404 cũng trả code NOT_FOUND. iOS map code sang L10nKey và chỉ dịch khi render, nên lỗi đang hiển thị thay ngôn ngữ ngay. User-entered names hiển thị verbatim.

LanguageManager là observable state, lưu riêng UI preference system/en/vi trong UserDefaults. Language-specific bundles chọn nội dung từ Localizable.xcstrings; locale environment và FormatStyle điều khiển ngày/số. Không thay AppleLanguages, không restart app, không recreate auth state. Theo hệ thống tôn trọng locale thiết bị; override dùng en_US/vi_VN, timezone vẫn độc lập.

## Domain persistence và wire contracts

Migration 20261207020000_domain bổ sung tám bảng nghiệp vụ cùng metadata auth. Tất cả FK nghiệp vụ và actor membership có workspaceId; ScoreOdd reference từ BetEntry còn có matchId. Guard/repository chịu trách nhiệm lọc quyền/soft delete, database chặn tham chiếu chéo tenant và duplicate provider identity. Không dùng RLS; PrismaClient chỉ dành cho package db và code test/operator.

WorkspaceRepository giữ các helper nền tảng: scoped read/create match và notes update với expectedVersion, retry serialization conflict và audit transaction. OperationsRepository cung cấp routes nghiệp vụ; FixtureSyncRepository lưu dữ liệu provider và claim/retry jobs. LifecycleRepository thực hiện preview/settle/reopen/import trong transaction; StatisticsRepository và ReportRepository phục vụ thống kê/snapshot. Schema lưu result regulation/raw riêng; domain tính payout theo snapshot bằng BigInt/scale100.

DTO có id là server UUID, wire BigInt là canonical decimal string. Serializer chỉ chọn public fields. OpenAPI DTO components sinh từ Zod bằng openapi:generate và được CI so sánh qua openapi:check. Một JSON fixture dùng chung kiểm tra cả Zod/TypeScript lẫn Swift decoding. Existing auth summaries vẫn có contract riêng; domain DTO đầy đủ được dùng ở API nghiệp vụ.

SwiftData giữ 13 concrete cache records với metadata searchable và typed DTO payload, không quan hệ local bắt buộc để có thể nhận snapshot không theo thứ tự. CacheMapper nhận bản mới hơn, giữ tombstone và từ chối khác payload cùng version. File cache tách theo account trong Caches, CloudKit none; không chứa token. SwiftData không phải nguồn dữ liệu server và chưa có queue ghi offline.

## Football provider boundary

Kiểu FootballCompetition/Season/Team/Fixture/ScoreUpdate và page metadata nằm trong domain, không có dependency ngược về provider. football-provider phụ thuộc domain, Zod và cung cấp FootballDataProvider interface, MockFootballDataProvider, normalizer, typed errors và factory. Không phụ thuộc db hoặc vendor SDK. Worker phụ thuộc interface và nhận adapter qua DI; default là mock; entry point chạy scheduler và job poller.

Regulation score, raw score và trạng thái complete/extra-time/shootout tách riêng. Worker ghi actual score chỉ khi regulationTimeComplete và tạo job settlement khi kết quả mới đủ confidence; business job runner thực thi settlement khi còn đủ điều kiện. Source timestamp và fetchedAt tách riêng; freshness kiểm tra source, không đổi timestamp source theo thời gian hiện tại.

Bước 5 trước đây chỉ lint/typecheck/build theo yêu cầu lúc đó. Bước 6–9 đã kiểm tra unit/integration/iOS/runtime; xem step-6-9-validation.md.

## Transaction, cache và job runner (Bước 6–9)

OperationsRepository kiểm tra membership trong transaction Serializable; update dùng expectedVersion, retry serialization và trả current/submitted khi conflict. MutationReceipt unique workspace+key giữ fingerprint actor/operation/target/body và response snapshot để retry không tạo bản ghi trùng. Chỉ domain data vào receipt, không token/password.

ScoreOdd multiplier và BetEntry coins/snapshot dùng BigInt/scale100. Snapshot/author được server gán, soft delete bảo toàn lịch sử. iOS gửi expectedOddVersion trước khi tạo lượt để không vô tình nhận tỷ lệ khác đang xem. Admin có thể sửa lượt sau khóa với cảnh báo; thêm lượt chỉ khi open; settled chặn sửa.

FixtureSyncService có request timeout, pagination, retry/backoff và provider cooldown theo Retry-After. Database claim bảo vệ nhiều worker, lease hết hạn được trả queue. Provider snapshot cũ không ghi đè snapshot mới; lỗi không xóa dữ liệu cũ. Kết quả manualOverride/settled được bảo vệ. BusinessJobRepository claim settlement/dailyReport với lease và retry; settlement kiểm tra version/source/freshness trong transaction, report dùng immutable snapshot.

Workspace mới có IANA timezone; default API/database là UTC, iOS gửi timezone thiết bị lúc tạo. UI lọc ngày/hiển thị kickoff theo workspace; locale en/vi chỉ ảnh hưởng chuỗi và format. Response snapshots SwiftData tách theo account và URL chứa workspace; lỗi quyền/xác thực không fallback sang cache. Auth refresh dùng một task dùng chung để tránh rotation song song.

## Nguồn thật football-data.org

Đã đăng ký adapter `football-data`, normalizer và các kiểm tra provider riêng. Key đọc từ environment ở backend; iOS chỉ nhận source ID, keyConfigured và delayed. Adapter target 12 giải free TIER_ONE; throttle/cache giảm request, scheduler dùng cadence chậm hơn mock. Các job dùng stale theo từng record. Chi tiết và kết quả runtime: football-data-validation.md.

## Bước 10–13

Domain settlement độc lập dùng BigInt, chặn payout overflow, exact/other/refund và rounding snapshot. Preview token bao gồm version trận, toàn bộ odds/bets và kết quả dự định; transaction xác nhận tính lại token để chặn thay đổi sau preview. Reopen giữ previousSettledPayout riêng và chuyển resultSource sang manualOverride để chặn tự chốt lại. Audit chứa before/after và raw payout numerator/scale.

StatisticsService được hiện thực bởi StatisticsRepository + domain statistics. Phạm vi ngày dùng calendar timezone với DST, không cộng cứng 24h. ReportRepository dùng cùng dataset/formula để snapshot thống kê khớp báo cáo; số liệu pending và settled tách rõ. Worker tạo XLSX bằng ExcelJS qua packages/report và CSV fallback; file/checksum/snapshot lưu DB. API không trả bytes/snapshot nội bộ trong list DTO.

iOS có SettlementView/ReopenMatchView, dashboard/leaderboard Charts, ReportsView/Share Sheet, OCRTextRecognitionService Vision và OddsGridParser tách biệt. OCR chỉ local draft; backend chỉ nhận rows đã được xác nhận và tự validate, kiểm tra grid revision, giữ BetEntry/snapshot khi merge/replace.
