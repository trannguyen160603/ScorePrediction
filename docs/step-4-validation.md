# Bước 4 — Database schema và API contracts

Kiểm tra ngày 07/12/2026 (Asia/Ho_Chi_Minh). Chỉ thực hiện Bước 4 trong `codex_vibe_code_flow.md`, dựa trên spec hiện có. Không triển khai provider interface/adapter, fixture sync, HTTP CRUD, settlement, OCR hoặc report generation của các bước sau.

## Kết quả triển khai

Prisma schema hiện có đủ Workspace, AdminAccount, Membership, League, Team, Match, ScoreOdd, Player, BetEntry, AuditEvent, DailyReportExport, SyncJob và Session. RefreshToken/Invitation từ Bước 2 được giữ lại.

Migration mới `20261207020000_domain` bổ sung tám bảng nghiệp vụ và metadata cho auth. Không sửa hai migration đã áp dụng trước, không reset database. Membership giữ primary key workspace/admin để tương thích auth và có thêm UUID id được điền cho bản ghi cũ bằng gen_random_uuid().

| Yêu cầu                        | Hiện thực và kiểm tra                                                                                                                            |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Workspace isolation            | Repository bắt buộc actorId/workspaceId; FK ghép workspace/entity và workspace/actor Membership chặn liên kết chéo tenant                        |
| BetEntry đúng trận và tỷ số    | FK workspaceId/matchId/scoreOddId chặn gán ScoreOdd của trận khác, kể cả cùng workspace                                                          |
| serverID/externalID            | id là UUID server; cache iOS gọi cùng giá trị là serverId; provider/externalId riêng, unique theo workspace/provider/externalId                  |
| Chống duplicate provider match | Unique constraint và test concurrent inserts: chỉ một bản ghi thành công; khác workspace/provider vẫn hợp lệ                                     |
| Optimistic locking             | version Int32, expectedVersion, conditional update + serialization retry; test một winner và một VERSION_CONFLICT chứa snapshot hiện tại/request |
| Metadata                       | version, timestamps và nullable actor; metadata actor được ghi khi đã biết người thay đổi, nullable cho legacy/system                            |
| Soft delete                    | Domain entities/workspace/admin/membership có deletedAt; query thông thường lọc tombstone, lịch sử không bị cascade xóa                          |
| Auth/audit đặc thù             | Session dùng revokedAt, AuditEvent được tạo append-only qua repository; DTO deletedAt luôn null cho hai loại này                                 |
| Indexes                        | Match theo workspace + matchDate/status/bettingStatus/leagueId/externalId; các bảng có indexes phục vụ query/sync tương ứng                      |
| Money precision                | DB BigInt; wire canonical decimal string trong giới hạn Int64; Swift wrappers đọc chuỗi, không dùng Double cho tiền                              |
| Score/odds validity            | CHECK exact/other score shape, điểm không âm, multiplier/coins dương, scale=100; một ô other/match bằng partial unique index                     |
| Snapshot integrity             | BetEntry có multiplier/scale/score label snapshot độc lập; test sửa odd không đổi snapshot và không hard-delete odd có bet                       |
| Report/job identities          | Unique report snapshot theo workspace/date/timezone/format/version và SyncJob idempotency key theo workspace                                     |

Match mới mặc định betting locked; regulation score và raw score/cờ extra time/penalty được lưu riêng. Không có phép tính payout/settlement. Team được chuẩn hóa bằng UUID reference tùy chọn; match vẫn giữ tên hai đội như snapshot. Manual league/team/match cho phép cả provider/externalId null, provider records phải có đủ cặp.

## Contracts và iOS cache

Có Zod response DTO cho cả 13 entity, enum, request bodies tạo/cập nhật, list query/response và version conflict. Request bodies không cho client tự gán workspace, author hoặc bet snapshot. Serializers chọn field rõ ràng, đổi BigInt sang string và timestamp sang UTC; public account/session DTO không chứa hash/token.

OpenAPI có 34 generated components (gồm DTOs, requests/list/conflict và các JSON helper). Generator dùng Zod OpenAPI 3.0 output, chuyển local $ref sang component-qualified pointers. `openapi:check` phát hiện component lệch hoặc reference không resolve. Existing auth summary schemas được giữ tương thích; chỉ khai báo các HTTP paths đã triển khai, không thêm endpoint giả cho DTO nghiệp vụ.

Swift có DTO/enum/request types, WireCodec cho ngày UTC và Int64 string, 13 concrete SwiftData cache models và CacheMapper. JSON encoder ghi nullable fields thành null tường minh để khớp wire contract. Một fixture JSON duy nhất được Node tests đọc và Xcode test target tham chiếu; không nhân bản fixture hoặc seed vào database.

Cache giữ serverId/workspace/version/deletedAt/payload, xử lý older version, same-version conflict và tombstone. Persistent factory yêu cầu accountId, dùng URL file riêng trong Caches theo account UUID, CloudKit none; test dùng in-memory. Không lưu token vào cache. Cache có thể bị xóa và dựng lại từ server, không làm nguồn dữ liệu chính. Chưa nối cache nghiệp vụ vào UI và chưa có offline mutation queue/sync.

## Lệnh và kết quả cuối

| Lệnh/kiểm tra                                               | Kết quả                                                                                             |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `pnpm install` / `pnpm install --frozen-lockfile --offline` | Pass; thêm YAML dev tooling, lockfile đồng bộ                                                       |
| `pnpm db:validate`, Prisma format/generate                  | Pass                                                                                                |
| `pnpm format`, `pnpm format:check`                          | Pass                                                                                                |
| `pnpm lint`                                                 | Pass                                                                                                |
| `pnpm typecheck`                                            | Pass                                                                                                |
| `pnpm test`                                                 | 54 unit tests pass; PostgreSQL tests skip ở command unit theo thiết kế                              |
| Contracts suite sau kiểm tra version Int32                  | 26 tests pass (17 domain + 9 localization)                                                          |
| `pnpm test:integration`                                     | 21 tests pass: 10 domain/migration + 11 auth API                                                    |
| `pnpm build:backend`                                        | Pass                                                                                                |
| `pnpm openapi:generate`, `pnpm openapi:check`               | Pass, 34 generated components, mọi $ref resolve                                                     |
| `pnpm i18n:check`                                           | Pass, 49 keys en/vi/iOS vẫn đồng bộ                                                                 |
| `pnpm db:up`                                                | Pass, PostgreSQL healthy                                                                            |
| `pnpm db:migrate`                                           | Domain migration áp dụng thành công vào database local                                              |
| `pnpm db:migrate` lần hai                                   | Không còn pending migrations                                                                        |
| Xcode Debug Simulator test                                  | 19 tests pass: auth 6, localization 7, domain/cache mapping 6                                       |
| Xcode Release Simulator build                               | BUILD SUCCEEDED                                                                                     |
| Kiểm tra fixture trong app Release                          | Không có domain.json trong app Release                                                              |
| Backend HTTP `/health`                                      | 200/status ok                                                                                       |
| Backend HTTP `/v1/me` thiếu token                           | 401/code UNAUTHENTICATED                                                                            |
| Kiểm tra database sau test                                  | Ba migration đã applied; 0 schema test còn lại; 0 League/Match/BetEntry từ test trong public schema |
| `git diff --check`                                          | Pass                                                                                                |

Integration tests dùng namespace rỗng tách riêng trong cùng PostgreSQL local. Suite migration áp dụng cả ba migration từ rỗng, rồi kiểm tra một namespace khác chỉ có hai migration auth cũ: chèn credential/session/membership tối thiểu, nâng cấp domain và xác nhận password hash/session digest/role/id được giữ. Chạy lại migration không tạo duplicate. Không reset public schema hoặc đọc/ghi dữ liệu người dùng trong schema test.

Test writes/cleanup dùng UUID namespace do test tạo, upgrade SQL được qualify namespace rõ ràng. Sau khi chạy xóa đúng domain_test_/upgrade_test_/auth_test_ của suite; không xóa database hoặc volume.

Môi trường local: Node 24.22.1, pnpm 11.25.0, Prisma CLI/Client 6.19.3, PostgreSQL 17 trong Docker Desktop, Xcode 26.6, iPhone 17 Pro Simulator iOS 26.5. CI workflow chọn Node 22 nhưng chưa chạy trên GitHub. Chưa kiểm tra iPhone thật hoặc manual UI end-to-end; phần nghiệp vụ chưa có UI ở bước này.

```sh
xcodebuild -project apps/ios/ScorePrediction.xcodeproj \
  -scheme ScorePrediction -configuration Debug \
  -destination 'platform=iOS Simulator,id=BB684F7F-9CE2-4EFF-AACC-EBDD1CEFF343' \
  -derivedDataPath .build/ios -parallel-testing-enabled NO test

xcodebuild -project apps/ios/ScorePrediction.xcodeproj \
  -scheme ScorePrediction -configuration Release -sdk iphonesimulator \
  -destination 'generic/platform=iOS Simulator' \
  -derivedDataPath .build/ios-release CODE_SIGNING_ALLOWED=NO build
```

## Lỗi phát hiện và đã sửa

- Trùng tên Zod memberRoleSchema với contract auth: tách tên membershipRoleSchema cho role bao gồm owner.
- Validation Int64 từng gọi BigInt sau regex fail: thêm guard để malformed string trả validation error thay vì ném SyntaxError.
- SwiftData initializer cần MainActor khi gọi CacheMapper: đánh dấu initializer, tests đã pass.
- Shared fixture chưa có Resources membership của test target: sửa PBXBuildFile/Resources, tests đọc đúng file gốc, Release không chứa fixture.
- Swift Codable mặc định bỏ qua optional nil: thêm explicit encoding null cho response/request DTO để giữ đúng contract.
- Fixture test upgrade từng chèn trùng account: đã sửa; kiểm tra upgrade và cleanup đều pass.
- Xcode vẫn có warning không chặn build/test: Metadata extraction skipped vì không có AppIntents.framework.

## Giới hạn rõ ràng

Không còn lỗi chặn acceptance criteria Bước 4. Không bật PostgreSQL RLS: quyền đọc tenant được enforce ở guards/repository, FK chặn liên kết chéo tenant; database operator vẫn có quyền truy vấn trực tiếp. CHECK constraints/partial index được lưu trong SQL vì Prisma 6 không mô tả đầy đủ; phải giữ khi tạo migration tiếp theo, không dùng db push để thay lịch sử migration.

Repository chỉ là nền tảng phục vụ các bước tiếp theo (scoped match create/read/notes CAS), chưa phải API CRUD hoàn chỉnh. Request/response DTO mới chưa có HTTP transport nghiệp vụ. Không chạy provider, jobs, settlement hoặc report generation. Cache mới là models/mapping/factory, chưa tự fetch hay đồng bộ. Release API URL vẫn là placeholder từ bước trước, cần cấu hình khi triển khai production.

## File tạo/thay đổi

| Nhóm      | File                                                                                                                                                                                                                 |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Database  | packages/db/prisma/schema.prisma; migrations/20261207020000_domain/migration.sql; src/domain-mappers.ts, workspace-repository.ts; src/index.ts, repository.ts; test/domain.integration.test.ts; package.json         |
| Contracts | packages/contracts/src/domain.ts, openapi-domain.ts, src/index.ts; fixtures/domain.json; test/domain.test.ts                                                                                                         |
| iOS       | ScorePrediction/Models/DomainDTOs.swift, WireCodec.swift; Cache/ServerCache.swift; ScorePredictionTests/DomainMappingTests.swift; ScorePrediction.xcodeproj/project.pbxproj (shared fixture reference/test resource) |
| Tooling   | scripts/domain-openapi.mjs; root package.json, pnpm-lock.yaml; .github/workflows/checks.yml (OpenAPI gate)                                                                                                           |
| Tài liệu  | README.md, apps/ios/README.md, docs/architecture.md, docs/openapi.yaml, docs/step-4-validation.md                                                                                                                    |

ScorePredictionApp.swift, Assets.xcassets, hai file spec/flow và hai migration cũ giữ nguyên. Không commit hoặc xóa thay đổi của người dùng. HTTP smoke server đã dừng; PostgreSQL giữ chạy.

Bước kế tiếp là Bước 5 (FootballDataProvider abstraction), chỉ làm khi được yêu cầu.
