# Flow Vibe Code cho Score Admin

Tài liệu này là bộ prompt tuần tự để đưa vào Codex. Mỗi bước nên chạy độc lập. Sau khi Codex hoàn thành một bước, cần kiểm tra acceptance criteria, build và test trước khi chuyển bước tiếp theo.

## Cách dùng chung

Đặt `spec_ScorePrediction_enhanced.md` ở thư mục gốc repository. Sau đó gửi từng prompt theo thứ tự bên dưới. Không yêu cầu Codex xây toàn bộ app trong một lần.

Prompt chung nên dùng sau mỗi bước:

```text
Đọc lại spec_ScorePrediction_enhanced.md và chỉ triển khai bước hiện tại. Không làm trước các bước sau nếu chưa được yêu cầu.
Trước khi code, hãy nêu kế hoạch ngắn, các file sẽ thay đổi và các giả định.
Sau khi code, chạy formatter, lint, typecheck, unit test và build liên quan.
Nếu có lỗi, hãy tự sửa trong phạm vi bước hiện tại.
Cuối cùng báo cáo: file đã thay đổi, lệnh đã chạy, acceptance criteria đã đạt, lỗi còn lại và hướng xử lý.
```

## Bước 1 — Khởi tạo monorepo

```text
Đọc toàn bộ spec_ScorePrediction_enhanced.md. Tạo monorepo có cấu trúc:

apps/ios
apps/api
apps/worker
packages/domain
packages/db
packages/contracts
packages/football-provider
packages/report
packages/config
infra

docs

Backend dùng Node.js 22+, TypeScript, Fastify, Prisma, PostgreSQL, Zod và pnpm workspace. iOS dùng SwiftUI, SwiftData, URLSession và Keychain. Tạo pnpm-workspace.yaml, package.json ở root, Docker Compose cho PostgreSQL, .env.example, README, health endpoint và OpenAPI skeleton.

Không đặt backend vào trong thư mục iOS. Chưa triển khai nghiệp vụ chi tiết.
```

Acceptance criteria: `pnpm install`, Docker Compose, migration command, API dev command, worker dev command và test command được ghi rõ trong README; `/health` trả HTTP 200; repository có thể mở bằng Xcode.

## Bước 2 — Auth, workspace và phân quyền

```text
Triển khai authentication và multi-tenant workspace ở apps/api.

Tạo các chức năng:
- đăng nhập
- refresh token rotation
- logout/revoke session
- lấy thông tin admin hiện tại
- tạo workspace
- mời admin vào workspace
- role owner, admin, viewer
- middleware kiểm tra authentication
- middleware kiểm tra workspace membership và role

Dùng password hashing an toàn. Access token và refresh token không được lưu dạng plaintext trong database nếu không cần thiết. Tạo audit event cho login, invite, role change và revoke.

Trong iOS, tạo AuthClient, KeychainTokenStore, AuthViewModel và màn hình login cơ bản. Không lưu token trong SwiftData hoặc UserDefaults.
```

Acceptance criteria: hai admin cùng workspace nhìn thấy cùng workspace; admin workspace khác bị chặn; viewer không được lock, settle, reopen hoặc sửa dữ liệu nhạy cảm; token được lưu trong Keychain; có API test cho role guard.

## Bước 3 — Đa ngôn ngữ Anh/Việt

```text
Thêm hỗ trợ tiếng Việt và tiếng Anh ngay từ MVP.

Ở iOS:
- dùng String Catalog hoặc Localizable.xcstrings
- tạo LanguageManager
- mặc định theo ngôn ngữ hệ thống
- cho phép Admin đổi ngôn ngữ trong Settings
- không hard-code text trong View

Ở backend/contracts:
- tạo typed translation keys trong packages/contracts/locales
- tạo vi.json và en.json
- API chỉ trả enum/code và parameters, không trả câu UI đã dịch
- chuẩn hóa các key cho upcoming, live, finished, open, locked, won, lost, voided, sync error và conflict

Tạo script kiểm tra hai catalog có cùng key. Thiếu key phải làm CI fail.
```

Acceptance criteria: chuyển Anh/Việt không cần build lại app; toàn bộ màn hình đã tạo đều dùng localization; format ngày, giờ và số theo locale; test phát hiện được key bị thiếu.

## Bước 4 — Database schema và API contracts

```text
Tạo Prisma schema PostgreSQL và migration cho:
Workspace, AdminAccount, Membership, League, Team, Match, ScoreOdd, Player, BetEntry, AuditEvent, DailyReportExport, SyncJob và Session.

Áp dụng:
- workspace isolation
- serverID/externalID
- optimistic locking bằng version
- createdAt, updatedAt, updatedByAdminID
- soft delete nếu cần
- unique constraint theo workspace và external provider
- index cho matchDate, status, leagueID và externalID

Tạo Zod schemas và OpenAPI DTOs cho request/response. Tạo Swift DTO và SwiftData cache models cùng mapping layer. SwiftData chỉ là cache, không phải source of truth.
```

Acceptance criteria: migration chạy được từ database rỗng; test chống truy cập chéo workspace; không tạo duplicate match khi cùng provider/externalID; API contract compile được ở backend và iOS.

## Bước 5 — FootballDataProvider abstraction

```text
Tạo interface FootballDataProvider trong packages/football-provider với các capability:
- list competitions
- list seasons
- list teams
- list fixtures
- live scores
- final scores
- team logos
- last updated time

Tạo MockFootballDataProvider với fixture test. Chuẩn hóa provider result thành model nội bộ, không để provider-specific response lan vào domain.

Tạo error types cho rate limit, unauthorized, timeout, stale data, invalid response và provider unavailable.
```

Acceptance criteria: worker chạy được với mock provider; có thể thay provider bằng dependency injection; domain và UI không phụ thuộc API cụ thể.

## Bước 6 — Đồng bộ giải đấu, lịch đấu và kết quả

```text
Trong apps/worker, tạo FixtureSyncService và các job:
- sync competitions
- sync followed leagues
- sync fixtures
- sync live scores
- sync final scores

Thực hiện idempotent upsert theo provider/externalID. Lưu providerLastUpdatedAt, raw period, raw score, regulation score, extra-time flag, penalty-shootout flag và sync status.

Kết quả dùng cho settlement phải là regulation score sau 90 phút chính thức cộng bù giờ. Không dùng extra time hoặc penalty shootout trong MVP.

Thêm retry exponential backoff, rate-limit handling, timeout, stale-data warning, job log và error state. Khi provider báo trận finished, tạo settlement job idempotent, không settle trùng.

ÍOS không gọi trực tiếp football provider. iOS chỉ gọi backend API và hiển thị last sync, sync status và stale warning.
```

Acceptance criteria: chạy sync nhiều lần không tạo duplicate; trận finished có regulation score đúng; provider lỗi không xóa dữ liệu cũ; có test retry và stale data; settlement job không chạy hai lần cho cùng match version.

## Bước 7 — API CRUD và danh sách trận

```text
Tạo API và iOS flow cho:
- danh sách giải đấu
- chọn giải đấu theo dõi
- danh sách trận theo ngày, giải và trạng thái
- chi tiết trận
- tìm kiếm đội bóng/trận đấu
- filter Tất cả, Live, Sắp diễn ra, Kết thúc, Theo dõi

Giao diện iOS dùng dark UI hiện đại lấy cảm hứng từ ứng dụng tỷ số thể thao: nền gần đen, section theo giải, date rail ngang, match row gọn, giờ ở bên trái, logo và tên đội ở giữa, tỷ số/trạng thái rõ, nút theo dõi ở bên phải.

Không sao chép logo, thương hiệu hoặc layout độc quyền của app tham khảo.
```

Acceptance criteria: dữ liệu từ backend hiển thị đúng; loading, empty, error, offline cache và stale state đều có; giao diện hoạt động trên iPhone nhỏ và hỗ trợ dark mode.

## Bước 8 — Quản lý bảng tỷ số

```text
Tạo API và UI cho ScoreOdd.

Hỗ trợ:
- tạo bộ tỷ số mẫu 0-0 đến 4-4 và Tỷ số khác
- thêm/sửa multiplier
- kiểm tra tỷ số trùng
- multiplier phải hợp lệ
- đánh dấu source manual/template/ocr
- không xóa cứng ScoreOdd đã có BetEntry
- cảnh báo khi sửa multiplier ở ô đã có lượt xu
- optimistic locking và conflict UI nếu admin khác vừa sửa

Lưu multiplier theo scale, ví dụ 7.30 lưu thành 730 với scale 100. Không dùng Double cho phép tính payout.
```

Acceptance criteria: hai admin cùng sửa nhận được conflict rõ ràng; không mất BetEntry; multiplier hiển thị đúng; test chặn dữ liệu không hợp lệ.

## Bước 9 — Quản lý Player và nhập cược

```text
Tạo API và UI nhập BetEntry nhanh.

Flow:
- chọn ô tỷ số
- tìm Player
- tạo Player mới
- nhập xu nguyên bằng keyboard số
- quick-add +50, +100, +500, +1000
- lưu lượt
- Lưu và nhập tiếp
- sửa/xóa lượt khi quyền cho phép
- xem tổng xu Player đã nhập trong trận

Một Player được phép cược nhiều ScoreOdd trong cùng một Match. Mỗi lượt là BetEntry độc lập, có multiplierSnapshot, multiplierScale, scoreLabelSnapshot và createdByAdminID riêng.

Không cho coins <= 0. Không cho nhập cược khi bettingStatus không còn open.
```

Acceptance criteria: cùng một Player có thể có nhiều tỷ số trong một trận; snapshot không đổi khi multiplier hiện tại sửa; không tạo duplicate do double tap hoặc retry request; nhập liên tiếp nhanh trên iPhone.

## Bước 10 — Payout và settlement

```text
Tạo packages/domain/settlement với unit test độc lập.

Quy tắc:
- exact score thắng khi home và away score đều khớp
- Tỷ số khác thắng khi kết quả regulation không khớp ScoreOdd exact
- trận hủy/hoãn vô thời hạn chuyển voided hoặc refunded theo policy
- payout = round(coins * multiplierSnapshot)
- coins là Int64
- multiplier lưu theo scale 100
- mặc định rounding halfUp
- lưu raw payout nếu cần audit và settled payout sau làm tròn
- lợi nhuận gộp = tổng xu nhận - tổng payout

Tạo API lock betting, preview settlement, settle, reopen và chỉnh kết quả. Lock, settle, reopen phải transaction ở backend và có Idempotency-Key.

Khi API tự cập nhật kết quả, chỉ settle nếu match đã đủ điều kiện và settlement chưa chạy. Manual override phải bị giới hạn theo role và ghi audit.
```

Acceptance criteria: settlement idempotent; sửa kết quả có preview chênh lệch trước/sau; 100 x 7.3 = 730; 99 x 7.3 = 723 với halfUp; không tính hiệp phụ/penalty; có test trận hủy, Tỷ số khác và reopen.

## Bước 11 — Dashboard và leaderboard

```text
Tạo StatisticsService ở backend và dashboard UI ở iOS.

Dashboard hỗ trợ lọc theo ngày, tuần, tháng, tất cả và giải đấu. Hiển thị:
- tổng trận
- tổng BetEntry
- tổng xu đặt
- tổng payout
- lợi nhuận gộp
- thắng/trật
- tỷ lệ thắng có mẫu số
- top tỷ số
- big wins
- sync errors

Leaderboard hỗ trợ số trận thắng, tổng xu thắng và tỷ lệ thắng. Hiển thị mẫu số, ví dụ 3/5 trận. Có ngưỡng tối thiểu số trận.
```

Acceptance criteria: số liệu khớp fixture test; không chia cho 0; empty state có hướng dẫn; filter timezone đúng; viewer chỉ xem được dữ liệu.

## Bước 12 — Báo cáo XLSX hằng ngày

```text
Tạo packages/report và DailyMatchReportService ở apps/worker.

Tự động tạo báo cáo theo ngày và timezone của workspace. Workbook XLSX gồm:
- Summary
- Matches
- Bets
- Player Settlement
- Exposure
- Sync Errors

Báo cáo phải dùng regulation score, hiển thị tổng xu, payout, lợi nhuận, số Player, settlement status, result source, generatedAt và last sync.

Tạo API:
POST /v1/reports/daily
GET /v1/reports/:reportId/download
GET /v1/reports

Lưu snapshotVersion, generatedByAdminID, checksum, status và lỗi nếu tạo thất bại. iOS chỉ tải file và dùng Share Sheet/Document Picker.
```

Acceptance criteria: file mở được bằng Excel/Numbers; số liệu khớp dashboard; tạo lại cùng snapshot không nhân đôi; job retry được; có CSV fallback.

## Bước 13 — OCR import bảng tỷ số

```text
Trong iOS, tạo OCRTextRecognitionService bằng Vision và OddsGridParser.

OCR phải trả về draft rows gồm:
- text
- bounding box
- confidence
- score candidate
- multiplier candidate
- validation errors
- pairing candidates

Tạo OddsImportPreviewView cho Admin sửa inline. Chỉ áp dụng sau khi Admin xác nhận. Hỗ trợ ghi đè toàn bộ hoặc merge các ô trùng. Ghi AuditEvent cho mọi import.
```

Acceptance criteria: OCR sai không làm hỏng bảng hiện tại; low-confidence luôn được đánh dấu; thiếu multiplier có lỗi rõ; import có thể hủy trước khi apply.

## Bước 14 — Sync conflict, offline queue và audit

```text
Hoàn thiện SyncClient ở iOS.

Tạo:
- local cache
- pending mutation queue
- retry khi mạng trở lại
- last sync state
- conflict screen
- expectedVersion
- idempotency key
- audit log viewer

Không tự động ghi đè conflict ở các thao tác lock, settle, reopen, multiplier và BetEntry. Hiển thị dữ liệu hiện tại trên server, dữ liệu local và lựa chọn hợp lệ cho Admin.
```

Acceptance criteria: mất mạng không làm mất thao tác hợp lệ; retry không tạo duplicate; conflict hiển thị rõ; server authoritative sau khi đồng bộ.

## Bước 15 — Hardening, security và accessibility

```text
Rà soát toàn bộ hệ thống theo PRD.

Backend:
- workspace isolation
- role guard
- input validation
- rate limiting
- secure headers
- structured logging
- secrets từ environment
- không log token/password
- backup database
- health/readiness endpoint

IOS:
- Dynamic Type
- VoiceOver labels
- keyboard focus
- reduced motion
- dark mode
- loading/error/empty/offline/conflict states
- confirmation trước xóa, lock, settle, reopen và restore
- không lưu secret trong SwiftData/UserDefaults

Viết test cho các edge case và chạy release build.
```

Acceptance criteria: không có lỗi bảo mật nghiêm trọng; test pass; accessibility label đầy đủ; app không crash khi API timeout, response lỗi, dữ liệu rỗng hoặc token hết hạn.

## Bước 16 — Kiểm thử tích hợp và Definition of Done

```text
Tạo test plan end-to-end cho toàn bộ flow:

1. Admin đăng nhập.
2. Admin chọn workspace và giải theo dõi.
3. Worker sync lịch đấu.
4. App hiển thị trận theo ngày.
5. Admin tạo bảng ScoreOdd.
6. Admin nhập nhiều BetEntry cho cùng Player ở nhiều tỷ số.
7. Admin khóa nhận cược.
8. Provider cập nhật kết quả regulation time.
9. Worker settle đúng một lần.
10. Dashboard cập nhật.
11. Báo cáo XLSX được tạo.
12. Admin thứ hai mở báo cáo và thấy dữ liệu giống nhau.
13. Đổi ngôn ngữ Anh/Việt.
14. Kiểm tra conflict và audit log.

Chạy unit test, integration test, API test, worker test, iOS test, typecheck, lint và release build. Cập nhật README với hướng dẫn chạy từ máy mới.
```

Definition of Done: backend, worker, PostgreSQL và iOS chạy theo README; nhiều Admin trong cùng workspace đồng bộ đúng; workspace khác bị cách ly; kết quả tự động cập nhật; settlement chỉ dùng 90 phút; payout chính xác; XLSX mở được; iOS hỗ trợ Anh/Việt; test và build pass.

## Prompt cuối để Codex tự kiểm tra

```text
Bây giờ hãy audit repository so với toàn bộ spec_ScorePrediction_enhanced.md.

Không viết tính năng mới trước. Hãy lập bảng gồm:
- yêu cầu trong spec
- file/module hiện thực
- trạng thái: done/partial/missing
- test chứng minh
- rủi ro còn lại

Sau đó chỉ sửa các lỗi khiến acceptance criteria chưa đạt. Chạy lại toàn bộ test, typecheck, lint và build. Không đánh dấu hoàn thành nếu backend, worker, iOS, i18n hoặc API sync còn là placeholder.
```
