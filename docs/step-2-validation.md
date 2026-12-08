# Bước 2 — Auth, workspace và phân quyền

Kiểm tra ngày 07/12/2026 (Asia/Ho_Chi_Minh). Phạm vi theo **Bước 2 của codex_vibe_code_flow.md**; không dùng số bước trùng tên trong phần lộ trình của spec. Đã đọc lại tài liệu yêu cầu.

## Đã triển khai

- Đăng nhập bằng password hash scrypt có salt; không có public registration hoặc tài khoản mặc định.
- Opaque access/refresh tokens; database chỉ lưu SHA-256 digest, không lưu plaintext. Access 15 phút, session 30 ngày cố định.
- Refresh token rotation một lần, vô hiệu access cũ, phát hiện replay/concurrent reuse và revoke toàn bộ session.
- Logout/revoke session ngay lập tức; list/revoke chỉ với session thuộc chính admin.
- Current admin, tạo/liệt kê/đọc workspace, xem members.
- Owner mời admin/viewer, token mời 24 giờ được trả một lần để chia sẻ thủ công; accept invitation tạo account hoặc kiểm tra password của account đã có. Chưa gửi email.
- Membership guards, role policy owner/admin/viewer; kiểm tra quyền hiện tại tại mỗi request. Owner được bảo vệ, role update có expectedVersion/409.
- Audit trong transaction cho login, invite/accept, role change, refresh/replay và revoke; không chứa password/token.
- CLI tạo admin đầu tiên qua environment variables, không log password.
- SwiftUI login, current admin/workspaces/logout, AuthClient/URLSession, AuthViewModel, KeychainTokenStore với WhenUnlockedThisDeviceOnly. Refresh/restore và xử lý server error.
- Prisma migration chỉ thêm 7 bảng auth/workspace; chưa có League/Match/BetEntry hoặc schema nghiệp vụ Bước 4.
- OpenAPI cập nhật với 13 paths/14 operations, README và tài liệu kiến trúc cập nhật.

## Acceptance criteria và bằng chứng

| Yêu cầu                                           | Bằng chứng                                                                                                               |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Hai admin cùng workspace thấy cùng dữ liệu        | Integration test owner/admin/viewer đọc cùng workspace và danh sách 3 members                                            |
| Admin workspace khác bị chặn                      | Integration tests 404 cho workspace/member list và workspace của tenant khác                                             |
| Viewer không được lock/settle/reopen/sửa nhạy cảm | 15 role policy cases và API tests chạy cùng middleware qua test-only routes; production chưa có endpoint settlement      |
| Quyền mới có hiệu lực khi session vẫn hoạt động   | Downgrade admin sang viewer, request tiếp theo bị 403                                                                    |
| Mật khẩu/token không lưu plaintext                | Password/hash tests và kiểm tra bản ghi Session/RefreshToken/Audit trên PostgreSQL                                       |
| Rotation/revoke hoạt động                         | Integration tests rotation, old access invalid, replay, concurrent refresh, own-session revoke, logout, expired sessions |
| Invitations an toàn                               | Test owner-only, expiry, reissue invalidates old token, one-time accept, existing account requires correct password      |
| Token iOS trong Keychain                          | Simulator test đọc/ghi/update/delete item thật, kiểm tra accessible WhenUnlockedThisDeviceOnly                           |
| iOS auth lifecycle                                | Tests restore/refresh + persist, invalid refresh clears session, login/logout, server failure preserves tokens           |

## Lệnh và kết quả cuối

| Lệnh                               | Kết quả                                                                        |
| ---------------------------------- | ------------------------------------------------------------------------------ |
| `pnpm install`                     | Pass; Prisma CLI/Client 6.19.3 và rate-limit dependency được cài               |
| `pnpm format`, `pnpm format:check` | Pass                                                                           |
| `pnpm lint`                        | Pass                                                                           |
| `pnpm typecheck`                   | Pass, gồm cả admin bootstrap script                                            |
| `pnpm test`                        | 27 unit tests pass; 11 PostgreSQL tests được skip ở command unit theo thiết kế |
| `pnpm test:integration`            | 11 tests pass trên PostgreSQL thật, có kiểm tra admin bootstrap CLI            |
| `pnpm build:backend`               | Pass                                                                           |
| `pnpm db:up`                       | Pass, PostgreSQL healthy                                                       |
| `pnpm db:validate`                 | Pass                                                                           |
| `pnpm db:migrate`                  | Auth migration áp dụng thành công; chạy lại không có pending migrations        |
| Xcode Debug Simulator build/test   | 6 tests pass, TEST SUCCEEDED                                                   |
| Xcode Release Simulator build      | BUILD SUCCEEDED                                                                |
| `pnpm start:api` và HTTP `/health` | HTTP 200, status ok/service api                                                |
| HTTP `/v1/me` không có token       | HTTP 401, code UNAUTHENTICATED, Cache-Control no-store                         |
| Kiểm tra OpenAPI YAML              | Parse được; 13 paths, 14 operations                                            |
| `git diff --check`                 | Pass                                                                           |

Integration tests tạo schema `auth_test_<uuid>`, áp dụng cả hai migration từ rỗng, tạo fixture trong schema đó và xóa đúng schema tạm sau khi chạy. Không reset public schema, không tạo tài khoản mẫu ở database phát triển. Migration public giữ nguyên bootstrap lịch sử và chỉ bổ sung auth. HTTP smoke server đã được dừng sau kiểm tra; PostgreSQL giữ chạy.

Môi trường: Node 24.22.1, pnpm 11.25.0, Docker Desktop/PostgreSQL local, Xcode 26.6, iPhone 17 Pro Simulator iOS 26.5. Chưa chạy lại bằng Node 22 hoặc iPhone thật.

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

## Lỗi phát hiện và đã xử lý

- pnpm yêu cầu khai báo build scripts của @prisma/client; đã thêm vào allowBuilds và generate đúng schema trong build package db.
- TypeScript error handler nhận unknown; đã thu hẹp type trước khi đọc statusCode.
- Custom API URL không được đưa vào generated Info.plist bằng build key ban đầu; đã thêm Config/Debug-Info.plist, Config/Release-Info.plist và test giá trị trong bundle.
- Simulator test với CODE_SIGNING_ALLOWED=NO trả Keychain -34018; chạy tests bằng signing Simulator mặc định đã pass. Build không chạy Keychain vẫn có thể tắt signing.
- Xcode vẫn có warning không chặn build/test: Metadata extraction skipped vì không có AppIntents.framework.

## Giới hạn và phần chưa triển khai

Không còn lỗi chặn acceptance criteria Bước 2. Chưa kiểm tra thao tác UI thủ công end-to-end với backend thật; iOS network lifecycle dùng URLProtocol mock, Keychain tests dùng Keychain thật trên Simulator. Backend flow dùng database thật.

Invitations chỉ hỗ trợ chia sẻ token thủ công, chưa có email delivery. UI iOS mới gồm login/session/workspace summary/logout; tạo workspace, mời, đổi role qua API. Chưa có password reset, transfer owner, account disable, hay API audit viewer. Rate limiting hiện theo process/IP; production hardening thuộc bước sau.

Release API_BASE_URL còn placeholder HTTPS, phải cấu hình backend thật trước khi triển khai. Không tự thêm localization, football provider, settlement, OCR, report, cache/offline queue hoặc các bước tiếp theo. Bước kế tiếp trong flow là Bước 3 (đa ngôn ngữ), chỉ thực hiện khi được yêu cầu.

## File tạo/thay đổi trong Bước 2

| Nhóm                    | File                                                                                                                                                                                                                                                                               |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| API                     | apps/api/src/app.ts, src/index.ts, src/auth/guards.ts, src/auth/routes.ts; test/auth.integration.test.ts; package.json                                                                                                                                                             |
| Database                | packages/db/prisma/schema.prisma; migrations/20261207010000_auth/migration.sql; src/index.ts, src/repository.ts, src/security.ts; scripts/create-admin.ts; test/security.test.ts; package.json, tsconfig.json                                                                      |
| Domain/contracts/config | packages/domain/src/index.ts, test/permissions.test.ts; packages/contracts/src/index.ts, src/auth.ts; packages/config/src/index.ts, test/config.test.ts                                                                                                                            |
| iOS                     | ScorePrediction/ContentView.swift; Auth/AuthModels.swift, AuthClient.swift, AuthViewModel.swift, KeychainTokenStore.swift; Config/Debug-Info.plist, Release-Info.plist; ScorePredictionTests/AuthTests.swift; project.pbxproj; shared ScorePrediction.xcscheme; apps/ios/README.md |
| Root/docs               | package.json, pnpm-lock.yaml, pnpm-workspace.yaml, README.md; docs/openapi.yaml, architecture.md, step-2-validation.md                                                                                                                                                             |

ScorePredictionApp.swift và Assets.xcassets được giữ nguyên. Hai tài liệu yêu cầu ở root được giữ nguyên. Không commit hoặc xóa thay đổi của người dùng.
