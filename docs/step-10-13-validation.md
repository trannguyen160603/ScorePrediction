# Bước 10–13 — Hoàn thiện flow chốt trận, thống kê, báo cáo và OCR

Phạm vi dùng cách đánh số `codex_vibe_code_flow.md`, tiếp nối Bước 1–9 và nguồn thật football-data.org. Spec/flow gốc được giữ nguyên. Không triển khai trước Bước 14–16.

## Luồng trên app

- Đăng nhập → chọn workspace → xem/tạo trận → tạo bảng tỷ số → mở nhận cược → nhập nhiều lượt cho Player (các bước trước giữ nguyên).
- Chi tiết trận → Khóa → Xem trước chốt trận → chọn điểm 90 phút API hoặc điều chỉnh thủ công kèm lý do → xem payout từng Player/tổng/chênh lệch → xác nhận.
- Đã chốt → Mở lại, nhập lý do và xác nhận → sửa kết quả → preview chênh lệch từ payout cũ → chốt lại. Không tự mở nhận cược sau reopen.
- Tab Thống kê → Dashboard/Leaderboard → ngày/tuần/tháng/tất cả/giải; tiêu chí và ngưỡng số trận tối thiểu.
- Tài khoản → Báo cáo → tạo báo cáo theo ngày → worker → tải XLSX hoặc CSV → Share Sheet.
- Chi tiết trận → menu bảng tỷ số → Nhập từ ảnh → PhotosPicker → Vision trên thiết bị → preview/sửa/bỏ dòng/merge hoặc replace → xác nhận → backend import/audit.

## Bước 10

- Domain `payout`/`calculateSettlement` không phụ thuộc HTTP/Prisma/SwiftUI; BigInt/scale100, halfUp mặc định, hỗ trợ down/up theo snapshot.
- 100×7.3=730; 99×7.3=723. Raw numerator + scale và payout sau rounding lưu audit. Payout từng lượt vượt Int64 làm preview/transaction thất bại, không ghi một phần.
- Exact khớp cả home/away; Other thắng nếu không khớp bất kỳ exact ScoreOdd được giữ lại (kể cả inactive để bảo toàn định nghĩa lịch sử). Void/hoãn vô thời hạn là thao tác có xác nhận: voided + hoàn đủ coins, không tính lost.
- Preview token hash version trận, odds và bet versions + result. Admin đổi cược/hệ số trong lúc preview làm token cũ bị từ chối. Settle/reopen dùng Serializable transaction, role guard và MutationReceipt/Idempotency-Key.
- Reopen lưu previousSettledPayout, đặt current payout=null/status=pending, giữ betting locked và source manualOverride. Payout cũ vẫn có trong preview chênh lệch; worker không ghi đè/chốt lại chỉnh sửa thủ công.
- Business job runner claim settlement queued, kiểm tra provider/matchVersion/regulation complete/confidence/freshness/source/đã settled. Retry hoặc crash không nhân đôi payout; job cũ/không đủ điều kiện được skip an toàn.

## Bước 11

- StatisticsRepository và domain statistics dùng chung cho dashboard/report; lọc kickoff theo workspace timezone bằng calendar boundary, có DST tests 23/25 giờ.
- Tổng trận/lượt/xu/payout, gross profit, settled profit, pending coins, won/lost/void, win rate có mẫu số, top score, big wins, sync errors, leaderboard.
- Gross profit đúng công thức spec: coins received − payout. Settled profit được hiển thị riêng để loại coins pending. Không trộn phí/điều chỉnh vào công thức.
- Win rate dashboard là won entries / won+lost entries. Leaderboard là số trận có ít nhất một lượt thắng / số trận Player có lượt won/lost; void/pending không ở mẫu số. Có minimumMatches và tiêu chí wins/payout/rate, không chia cho 0.
- Viewer xem số liệu; không có endpoint ghi thống kê.

## Bước 12

- ExcelJS 4.4.0 tạo XLSX backend với sáu sheet: Summary, Matches, Bets, Player Settlement, Exposure, Sync Errors; frozen header/filter/column widths. Không dùng thư viện Excel ở iOS.
- Snapshot gồm regulation score, nguồn kết quả, trạng thái settlement, coins/payout/profit/Player, generatedAt, generatedBy và last sync. Capture theo match kickoff day/workspace timezone, bao gồm mọi lượt trong các trận đó.
- SnapshotVersion SHA-256 từ record identities/versions + date/timezone; unique constraint có sẵn đảm bảo request lặp không tạo report trùng. Snapshot/file bytes/checksum/status/error lưu PostgreSQL; list DTO không lộ bytes hoặc snapshot đầy đủ.
- Report manual bằng API; auto tạo một báo cáo ngày trước mỗi ngày local (scheduler kiểm tra mỗi phút). Late updates không ghi đè snapshot cũ; tạo lại thủ công sẽ lưu bản mới nếu dữ liệu đổi.
- Retry/backoff tối đa 5 attempts và reclaim lease sau 10 phút. Failed report có thể được enqueue lại qua request mới. CSV fallback một file có sáu phần, neutralize formula injection và giữ số nguyên dài dạng text; XLSX giữ số >15 chữ số là text để không mất Int64 precision.
- iOS có trạng thái queued/generating/completed/failed, download/share, CSV fallback. Viewer có thể tải file của workspace mình nhưng không tạo report.

## Bước 13

- Vision recognize text accurate trong task nền; chọn language en/vi theo danh sách hệ điều hành hỗ trợ, không phụ thuộc cloud OCR.
- Parser tách recognition: raw text/boundingBox/confidence, score/multiplier draft, pairing candidates/warnings. Hỗ trợ dòng ghép nhiều cặp, ô ngang/dưới và Other; confidence thấp <0.8 được đánh dấu, giữ provenance khi ghép hai token.
- Inline sửa điểm/hệ số, bỏ/thêm dòng nháp; thiếu/sai/negative multiplier và duplicate score chặn Apply. Không có mutation trước bước xác nhận; ảnh không gửi lên backend.
- Apply cần acknowledged=true, expectedVersion trận và expectedGridRevision toàn bảng. Backend validate lại tối đa 100 dòng, scale100/giới hạn multiplier, duplicate exact/Other và role. Merge sửa/tạo ô trùng; replace deactivates ô bị bỏ, không hard-delete hoặc đổi snapshot BetEntry. Import ghi before/after audit và source=ocr/confidence.

## Kiểm tra đã chạy

| Kiểm tra                                                   | Kết quả                                                                                 |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Cài ExcelJS + `pnpm install --offline` cho links workspace | PASS; chỉ thêm dependency phục vụ report, không chứa secret                             |
| `pnpm lint`                                                | PASS                                                                                    |
| `pnpm typecheck`                                           | PASS                                                                                    |
| `pnpm test`                                                | PASS: 81 unit tests; DB suites chạy riêng                                               |
| `pnpm test:integration`                                    | PASS: 35 tests (10 db + 23 API/auth/lifecycle + 2 worker), schema tạm UUID được cleanup |
| `pnpm build:backend`                                       | PASS                                                                                    |
| `pnpm openapi:generate` / `pnpm openapi:check`             | PASS: 49 schemas và paths mới, references resolve                                       |
| `pnpm format:check`, `git diff --check`                    | PASS                                                                                    |
| Xcode Debug build/test trên iPhone 17 Pro iOS 26.5         | PASS: 25 tests, 0 failed; có Vision recognize ảnh test thật và parser tests             |
| `pnpm db:migrate`                                          | PASS, additive `20261207100000_settlement_reports`; không reset dữ liệu                 |
| API/worker runtime + `/health`                             | PASS; provider football-data giữ hoạt động                                              |
| Report tự động trong workspace hiện có                     | completed XLSX ngày 06/12/2026, có file bytes và job completed                          |

Integration mới kiểm tra: preview→lock guard, viewer/cross-workspace guard, stale preview sau sửa bet, settle đồng thời cùng key đúng một lần, reopen/delta/void refund, OCR replace giữ snapshot và chặn grid conflict/invalid draft, automatic settlement skip/manual/idempotency, snapshot report lặp cùng ID, worker tạo file, download XLSX/CSV và quyền tải. Unit XLSX đọc ngược bằng ExcelJS xác nhận sáu sheet, Int64 dạng text và không biến user text thành formula.

iOS gồm các kiểm tra cũ + parser combined/spatial/low confidence/missing-negative-duplicate và Vision trên ảnh text được tạo tại chỗ. Chưa tuyên bố đã mở file bằng ứng dụng Excel/Numbers GUI hoặc bấm tay đầy đủ mọi nhánh trên thiết bị thật; XLSX đã được đọc lại bằng parser workbook và download qua API test.

## File chính

- Domain: `settlement.ts`, `statistics.ts`, `report.ts` và unit tests.
- DB: `lifecycle-repository.ts`, `statistics-repository.ts`, `report-repository.ts`, `business-job-repository.ts`, operations/grid revision, fixture settlement key, schema và migration.
- Contracts: `lifecycle.ts`, errors/locales/generated keys, OpenAPI schemas/generator/document.
- API: `operations/lifecycle-routes.ts`, app composition và integration suite lifecycle.
- Worker: `business-jobs.ts`, `daily-match-report-service.ts`, entry point; report dependency.
- Report: ExcelJS generator + CSV và tests/package/lockfile.
- iOS: LifecycleModels, SettlementView/ReopenMatchView, StatisticsView, ReportsView/Share Sheet, OCR service/parser/preview, MatchDetail/WorkspaceStore/WorkspaceTabs, String Catalog và OCR tests.
- README, architecture và báo cáo này. Không thay token/backend base URL hoặc xóa tài liệu gốc.

## Giới hạn và bước tiếp

OCR là heuristics ghép ô; ảnh phức tạp có thể cần sửa/bỏ dòng. Low confidence luôn cần người dùng review; không tự apply. Template/Other/inactive history được giữ theo policy để không thay đổi định nghĩa cược cũ.

Gói football-data miễn phí có độ trễ; chỉ kết quả fresh/complete/confidence đủ mới tự chốt, còn lại admin xem/override có lý do. Báo cáo auto là snapshot ngày đã chốt lịch, không âm thầm thay đổi khi dữ liệu tới muộn. Pending và settled profit được tách rõ.

Bước 14–16 (offline mutation queue/audit viewer, hardening/security/accessibility và full UI E2E) chưa được gọi triển khai. Không đánh dấu toàn bộ Definition of Done production đã đạt chỉ vì hoàn thành Bước 10–13.

Bản Debug cuối đã được cài và mở trên Simulator; phiên đăng nhập khôi phục, source football-data.org vẫn hiển thị và tab Dashboard mới đã có. API/worker được giữ chạy sau bàn giao.
