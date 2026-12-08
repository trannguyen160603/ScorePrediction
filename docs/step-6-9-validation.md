# Bước 6–9 — Đồng bộ và luồng vận hành sau đăng nhập

Phạm vi theo **codex_vibe_code_flow.md**: đồng bộ (6), giải/trận (7), ScoreOdd (8), Player/BetEntry (9). Spec có mục lộ trình được đánh số khác; báo cáo này dùng số của file flow, tiếp nối Bước 5. Chưa thực hiện settlement/payout của Bước 10, dashboard, báo cáo XLSX hoặc OCR.

## Luồng dùng trên Simulator

1. Đăng nhập bằng tài khoản đã tạo. Phiên được khôi phục từ Keychain; không seed tài khoản mới.
2. Tạo workspace nếu chưa có, hoặc chọn workspace. Workspace mới dùng timezone của thiết bị lúc tạo; workspace cũ mặc định UTC. Vai trò và dữ liệu luôn được backend kiểm tra lại.
3. App có bốn tab **Trận đấu**, **Giải đấu**, **Người chơi**, **Tài khoản**. Đổi workspace ở Tài khoản; đổi Anh/Việt trong Settings.
4. Tab Giải đấu: bấm đồng bộ, chờ worker, chọn sao để theo dõi Mock Cup. Worker chỉ nhập lịch/đội/kết quả cho giải theo dõi. Nhãn MOCK xuất hiện rõ; không gọi API bóng đá thật.
5. Mock cố định từ Bước 5 có trận ngày 06/12 và 08/12/2026 UTC; không tự dời lịch giả về hôm nay. Dùng date rail hoặc date picker để xem. Trận mock live/finished có cảnh báo dữ liệu cũ.
6. Để nhập lượt xu: tạo trận thủ công có kickoff tương lai → mở chi tiết → tạo bộ tỷ số hoặc thêm ô thủ công → nhập multiplier → mở nhận cược.
7. Chọn ô → tìm/tạo Player → nhập xu nguyên hoặc +50/+100/+500/+1000 → Lưu hoặc Lưu và nhập tiếp. Có tổng xu Player trong trận, danh sách theo Player và sửa/xóa lượt.
8. Sửa multiplier không đổi snapshot lượt cũ. Ô có lượt hiển thị cảnh báo. Tắt `isActive` để ngừng nhận, không xóa cứng lịch sử.
9. Khi đã khóa, không thêm lượt mới; owner/admin vẫn được sửa/xóa lượt kèm cảnh báo/xác nhận. Trận settled chặn sửa. Viewer chỉ xem.

## Bước 6

- `FixtureSyncService` dùng FootballDataProvider qua dependency injection; không có SDK/provider trong iOS.
- Worker poll PostgreSQL, lập lịch mỗi phút và claim job trong transaction Serializable. Đồng bộ competitions, followed leagues/season, teams/logos, fixtures, live và final scores; đọc hết pagination.
- Upsert theo `(workspaceId, provider, externalId)`, không nhân bản hoặc reset dữ liệu nhập tay. Snapshot cũ hơn không ghi đè kết quả mới; provider không ghi đè manualOverride/settled.
- Lưu provider timestamp, raw period/raw score, regulation score, extra-time/shootout, confidence, sync status/error và last sync. Match mới mặc định locked; chuyển khỏi upcoming sẽ tự khóa nếu đang open.
- Regulation score chỉ được ghi khi provider xác nhận đủ thời gian chính thức. Không suy ra từ raw score.
- Timeout 10 giây/request, exponential backoff 1s → tối đa 5 phút, tôn trọng Retry-After kể cả dài hơn; cooldown provider chặn các job khác vượt rate limit. Tối đa 5 attempts; lỗi vĩnh viễn/hết attempts vào deadLetter. Lease quá 10 phút được trả về queue.
- Log JSON theo job/type/attempt/code, không ghi upstream body/token. Provider lỗi giữ dữ liệu cũ, đánh dấu lỗi. Dữ liệu quá 15 phút/không có timestamp được đánh dấu stale.
- Finished + regulation complete + confidence ≥ 0.9 + source mới tạo **job settlement queued có unique key**, không chạy settlement. Dữ liệu stale không tạo job settlement. Bước 10 sẽ thực hiện settlement transaction/guard riêng.

## Bước 7

- API theo `/v1/workspaces/:workspaceId`: leagues/follow, teams/search, matches/date/status/league/followed/search/cursor, detail, sync/status và enqueue sync.
- Tạo/sửa giải và trận thủ công. Không sửa danh tính/lịch của trận nhập từ provider bằng form thủ công.
- iOS dark UI: nhóm theo giải, date rail, filter All/Live/Upcoming/Finished/Following, tìm đội/trận, badge/logo fallback, hai trạng thái trận/nhận cược riêng.
- Loading/empty/error/retry, pull-to-refresh, polling khi đang mở app, dữ liệu cũ và offline read-only.
- SwiftData lưu response snapshot theo tài khoản + workspace + URL. Chỉ fallback cache khi lỗi mạng; không fallback sau 401/403/404. Không lưu token vào cache. Mutation offline queue là Bước 14.
- Query string được giữ đúng qua URLComponents; có iOS regression test.

## Bước 8

- Template 0–0…4–4 và Other chỉ thêm ô thiếu, không thay multiplier hiện tại. Multiplier template phải do admin nhập.
- Chặn tỷ số trùng (kể cả Other), invalid multiplier/scale. Scale 100; giới hạn multiplier scaled 100,000,000 (1,000,000×); nhập tối đa hai chữ số thập phân. Không dùng Double.
- Source manual/template được server gán, source ocr chỉ là enum để Bước 13 dùng.
- Sửa có expectedVersion; 409 trả current/submitted và iOS hiển thị cả hai. Không tự ghi đè, phải đóng/mở lại form để sửa bản mới.
- Không có endpoint xóa cứng ScoreOdd; dùng active flag. Bets vẫn gắn với ô cũ.

## Bước 9

- Player tìm bằng normalizedName bỏ dấu/case; nhiều BetEntry độc lập cho cùng Player/trận/ô.
- Coins và multiplier wire là Int64 decimal string, server lấy snapshot/author, không nhận snapshot từ client. Snapshot label Other dùng code `otherScore` và được dịch ở iOS.
- iOS gửi expectedOddVersion để không âm thầm lưu tỷ lệ khác tỷ lệ đang xem. Client cũ có thể bỏ field này và sẽ lấy tỷ lệ hiện tại trên server.
- Mọi mutation mới yêu cầu UUID Idempotency-Key; receipt có actor, thao tác, target và fingerprint body. Retry cùng nội dung trả cùng kết quả; đổi target/body/actor với key cũ trả conflict. UI giữ key khi lỗi, chặn double tap và chỉ cấp key mới sau thành công.
- Bet create/read/update/delete và kiểm tra trạng thái trận chạy cùng transaction với receipt/audit. Soft-delete BetEntry. Sửa lượt giữ nguyên multiplier/label snapshot.

## Kiểm tra

Các kiểm tra có dùng database chạy trong schema tạm UUID và được dọn sau khi xong, không reset database phát triển.

| Lệnh                                                 | Kết quả                                                                               |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `pnpm install --offline`                             | PASS, chỉ thêm liên kết workspace worker→db/domain, không tải dependency mới          |
| `pnpm exec prettier --write …` / `pnpm format:check` | PASS                                                                                  |
| `pnpm lint`                                          | PASS                                                                                  |
| `pnpm typecheck`                                     | PASS                                                                                  |
| `pnpm test`                                          | PASS: 58 unit tests; integration được chạy riêng                                      |
| `pnpm test:integration`                              | PASS: 10 database + 11 auth + 6 operations + 2 worker tests                           |
| `pnpm build:backend`                                 | PASS                                                                                  |
| `pnpm openapi:generate` / `pnpm openapi:check`       | PASS: DTO/input schemas và workspace operation paths                                  |
| `pnpm db:migrate`                                    | PASS trên database local, migration additive `20261207060000_operations`; không reset |
| Xcode Debug build và `xcodebuild … test`             | PASS, 21 kiểm tra trên iPhone 17 Pro iOS 26.5                                         |
| `GET http://localhost:3000/health`                   | 200, `{"status":"ok","service":"api"}`                                                |
| `pnpm start:api` / `pnpm start:worker`               | Khởi động thành công; worker provider=mock                                            |
| `git diff --check`                                   | PASS                                                                                  |

Kiểm tra operations gồm: hai request đồng thời cùng key, conflict sửa cùng version, tỷ số trùng/hệ số lỗi, số xu lỗi/overflow, nhiều ô cho cùng Player, snapshot bất biến, khóa nhận cược, soft delete/audit, viewer/cross-workspace/cross-reference và key reuse qua target khác; sync lặp không duplicate, regulation khác raw, chống out-of-order và giữ dữ liệu khi provider lỗi. Worker unit tests bao phủ retry/rate-limit/timeout/stale; integration chạy thật MockFootballDataProvider → service → job queue → PostgreSQL, lặp sync và kiểm tra cooldown toàn provider.

Simulator đã được cài/mở bản Debug mới, xác nhận khôi phục phiên đã đăng nhập, onboarding tạo/chọn workspace và hiển thị form tạo trận sau khi workspace được tạo. Không tạo dữ liệu nghiệp vụ tự động cho tài khoản thật để chụp màn hình. Các thao tác nghiệp vụ kiểm tra tự động qua API/schema tạm; không tuyên bố đã bấm tay toàn bộ màn hình hoặc kiểm thử nhỏ màn hình/accessibility đầy đủ. Xcode chỉ có warning metadata AppIntents không sử dụng, không có compile error.

## File chính

- `packages/db/prisma/schema.prisma`, migration operations: sync metadata Match, timezone Workspace, MutationReceipt.
- `packages/db/src/operations-repository.ts`, `fixture-sync-repository.ts`, `domain-mappers.ts`, `repository.ts`, `index.ts`.
- `packages/contracts/src/operations.ts`, `domain.ts`, `auth.ts`, `errors.ts`, `openapi-domain.ts`, `index.ts`; catalogs en/vi/api-errors và generated keys.
- `apps/api/src/app.ts`, `auth/routes.ts`, `operations/routes.ts`, test operations và package script integration.
- `apps/worker/src/fixture-sync-service.ts`, `index.ts`, worker dependencies, worker unit/integration tests và root integration script.
- `apps/ios/ScorePrediction/ContentView.swift`, AuthClient/AuthViewModel/AuthModels, cache, DTOs, `Features/*.swift`, String Catalog/generated keys và tests.
- `scripts/domain-openapi.mjs`, `docs/openapi.yaml`, README, architecture và báo cáo này; pnpm lockfile liên kết workspace.

## Giới hạn và bước tiếp

Chưa chọn provider thật. Mock dùng fixture nhỏ/cố định của Bước 5; stale warning là có chủ đích. Chưa chạy settlement/payout, dashboard/leaderboard, report/OCR hoặc offline mutation queue. Bước tiếp theo là Bước 10: settlement idempotent, payout Int64/scale và preview/reopen. Để dùng dữ liệu bóng đá thật cần adapter riêng sau khi chọn nhà cung cấp.
