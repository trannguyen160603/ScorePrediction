# Tích hợp thử football-data.org

## Kết quả

- Adapter thật đã đăng ký với factory bằng `football-data`. Token người dùng cấp được lưu trong `.env` local (permission 0600), không lưu trong iOS, fixture, report hoặc Git. Không in token ra log.
- Endpoint thật chấp nhận token (HTTP 200). Adapter đọc được **12 giải TIER_ONE**, **20 đội** và **380 trận Premier League** mùa hiện tại.
- Catalog được nhập vào workspace `Test`. Đã bật theo dõi Premier League bằng OperationsRepository (có kiểm tra owner/version và audit) để thử đúng flow app; enqueue sync fixtures cho worker. Không xóa giải mock, trận thủ công hoặc BetEntry hiện có.
- Worker chạy provider `football-data`, jobs competitions/fixtures/live/final hoàn thành không có lastErrorCode. PostgreSQL xác nhận **12 league, 20 team, 380 match của football-data**. Sync fixtures hoàn thành hai lượt, match vẫn 380, không tạo trùng.
- App hiển thị nhãn nguồn thật, cảnh báo gói miễn phí có độ trễ và nút tới ngày có trận khi ngày đang chọn không có trận nguồn này. Giữ date filter theo timezone workspace.

## Hiện thực

`packages/football-provider/src/football-data.ts`: Zod kiểm tra upstream, normalization, auth header X-Auth-Token, fixed HTTPS host, redirect:error, timeout 8 giây cho network, throttle 7 giây, shared cache trong một process, Retry-After/X-RequestCounter-Reset/X-RequestsAvailable, lỗi typed và không chứa upstream body/token.

- Catalog cache 6 giờ, filter free coverage TIER_ONE. Catalog không có token vẫn đọc được; teams/matches cần token.
- Teams cache 1 giờ, crest trả từ teams cache không cần request riêng. Không suy ra ISO country code từ mã 3 ký tự của nguồn (domain countryCode hiện 2 ký tự), để null.
- Fixtures cache 60 giây, API trả cả mùa; adapter phân trang nội bộ 1–100 và lọc UTC theo instant `[from,to)`. Live/final lọc trước phân trang và dùng cùng cache fixtures.
- Chỉ mùa hiện tại được liệt kê; season external ID là năm startDate, khớp query `season=YYYY`. Không crawl lịch sử nhiều năm.
- lastUpdated giữ timestamp thực của nguồn; không thay bằng fetchedAt. getLastUpdatedTime trả timestamp của page được đọc gần nhất, null trước lần đọc đầu tiên.
- Đối thủ TBD không tạo team ID giả. Status chưa nhận biết bị invalid-response, không suy đoán finished.
- FINISHED + REGULAR: có thể lấy fullTime làm score 90 phút. EXTRA_TIME/PENALTY_SHOOTOUT: chỉ lấy regularTime; thiếu thì regulationTimeComplete=false và confidence=null. AWARDED không tự xem là kết quả regulation.

`apps/worker/src/schedule.ts`: catalog 6 giờ, fixtures 30 phút, live/final 5 phút; không dùng lịch mỗi phút của mock cho nguồn thật. Timeout request của service 25 giây để gồm khoảng chờ throttle. Cảnh báo stale trên từng record; không làm trận mới thành stale chỉ vì chung trang với trận đã kết thúc từ trước.

`packages/db/src/operations-repository.ts`: sync status trả provider ID, keyConfigured, delayed, không trả API key.

`apps/ios/ScorePrediction/Features/{WorkspaceStore,MatchesView}.swift`: typed source metadata, source banner cả tab giải và trận, nút đổi tới ngày gần nhất có fixture thật. Catalog en/vi/iOS và generated keys được cập nhật.

Thêm `pnpm football:check`: đọc catalog/đội/trận Premier League, chỉ in count và code lỗi. Không ghi DB. Cấu hình trong `.env.example`, hướng dẫn trong README, metadata schema cập nhật OpenAPI.

## Kiểm tra

- Live authenticated HTTP request và adapter smoke: PASS, 12 giải / 20 đội / 380 trận. Không dùng dữ liệu giả thay nguồn thật.
- Runtime worker và kiểm đếm PostgreSQL: PASS, jobs hoàn thành, không trùng sau sync lặp.
- Provider tests: 12 PASS (regulation/extra-time/penalty/missing result, TBD, status, auth, cache, pagination/date, errors, freshness, logos).
- Worker unit tests: 6 PASS, gồm lịch cho free provider; DB integration riêng 2 PASS.
- `pnpm test:integration`: 29 PASS trong schema tạm, gồm auth/domain/API/worker. Không reset dữ liệu người dùng.
- `pnpm typecheck`, `pnpm lint`, `pnpm build:backend`: PASS. `pnpm test` PASS toàn bộ 71 unit tests; các integration suite chạy riêng.
- iOS tests: 21 PASS trên iPhone 17 Pro iOS 26.5. Debug build cuối có nút chuyển ngày PASS; đã cài/mở trên Simulator, khôi phục phiên và xác nhận source banner football-data.org cùng thời gian sync.
- `pnpm format:check`, `pnpm openapi:check`, `git diff --check`: PASS.

## Giới hạn

Gói miễn phí có dữ liệu delayed và giới hạn request. Throttle/cache chỉ chia sẻ trong một provider instance; chạy một worker cho key miễn phí. Provider cooldown database vẫn xử lý 429 nếu nhiều process dùng chung token. Crest SVG có thể hiển thị shield fallback trên iOS. Catalog/source timestamps cũ sẽ có cảnh báo stale; lịch upcoming không nhất thiết được nguồn sửa mỗi ngày.

Đây là tích hợp dữ liệu thật để thử giải/lịch, không bao gồm triển khai settlement, OCR, báo cáo hoặc các bước khác. Chưa tuyên bố chạy full UI E2E bằng thao tác tay toàn bộ màn hình. Chưa chọn Uniscore; tài liệu khảo sát Uniscore chỉ giữ làm lịch sử quyết định.

## Nguồn chính thức

- https://docs.football-data.org/general/v4/competition.html
- https://docs.football-data.org/general/v4/match.html
- https://docs.football-data.org/general/v4/overtime.html
- https://docs.football-data.org/general/v4/lookup_tables.html
- https://docs.football-data.org/general/v4/policies.html
- https://www.football-data.org/pricing

## File chính thay đổi

- `packages/football-provider/src/football-data.ts`, `factory.ts`, `index.ts` và `test/football-data.test.ts`.
- `apps/worker/src/schedule.ts`, `fixture-sync-service.ts`, `index.ts`, `football-data-check.ts`, `provider-info.ts`, scheduler test và package scripts.
- `packages/db/src/fixture-sync-repository.ts` (cho phép lịch job theo loại), `operations-repository.ts` (source metadata).
- `apps/ios/ScorePrediction/Features/WorkspaceStore.swift`, `MatchesView.swift`, catalogs en/vi/iOS và generated keys.
- API integration test bảo đảm source metadata chỉ có ba trường public; OpenAPI generator/document.
- `.env.example`, `.env` local, root package scripts, README, architecture và báo cáo này. Spec và flow gốc giữ nguyên.
