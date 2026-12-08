# Bước 3 — Đa ngôn ngữ Anh/Việt

Ngày kiểm tra: 07/12/2026 (Asia/Ho_Chi_Minh). Chỉ triển khai Bước 3 trong `codex_vibe_code_flow.md`; không triển khai schema/model nghiệp vụ hoặc tính năng của Bước 4 trở đi.

## Kết quả

- String Catalog iOS có đầy đủ 49 key cho en/vi; toàn bộ màn hình hiện có (login, tài khoản/workspace summary, lỗi, loading và Settings) dùng localization.
- LanguageManager mặc định theo hệ thống, fallback English nếu ngôn ngữ không được hỗ trợ. Settings cho chọn System/English/Tiếng Việt, áp dụng ngay không restart/build lại.
- UI preference lưu riêng trong UserDefaults; token vẫn chỉ ở Keychain. Không ghi AppleLanguages và không khởi tạo lại auth state khi đổi ngôn ngữ.
- Tên admin, email và tên workspace do người dùng nhập hiển thị nguyên văn; role được dịch bằng key ổn định, role không biết có fallback rõ ràng.
- Ngày hết hạn phiên và số workspace dùng formatter theo locale. Override English dùng en_US, Tiếng Việt dùng vi_VN, System dùng locale thiết bị; timezone vẫn độc lập theo thiết bị.
- ViewModel lưu typed error key; AuthClient đọc code từ API, không hiển thị message do server gửi. Đổi ngôn ngữ cập nhật được lỗi đang hiển thị mà không gọi lại API.
- Contracts có catalogs JSON, TranslationKey union, role/status mappings và typed API error codes. Đã chuẩn hóa upcoming/live/finished, open/locked, won/lost/voided, sync error/conflict, cùng các trạng thái khác trong spec.
- API chỉ trả code và dữ liệu có cấu trúc. Catch-all 404 cũng trả NOT_FOUND thay cho câu mặc định của framework. Accept-Language không dịch API payload.
- Validator kiểm tra key parity, giá trị rỗng, bản dịch iOS thiếu/lệch/chưa translated, placeholder lệch, API mapping không tồn tại và generated Swift/TypeScript bị cũ.
- CI workflow chạy validator trên push/PR rồi lint, typecheck, unit tests, build và PostgreSQL integration tests trên Node 22.

## Acceptance criteria

| Tiêu chí                                 | Bằng chứng                                                                                                                       |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Đổi Anh/Việt không build lại             | Simulator test đổi selection trên cùng LanguageManager và đọc text mới từ bundle ngay; Settings dùng observable state            |
| Các màn hình đã tạo đều localize         | ContentView/SettingsView dùng typed keys; test đọc đủ 49 key từ cả hai ngôn ngữ đã compile vào app                               |
| Mặc định ngôn ngữ hệ thống, nhớ lựa chọn | Tests system vi-VN, unsupported fallback, persistence và quay về System                                                          |
| Ngày/số theo locale                      | Test en 1,234,567 / vi 1.234.567; Decimal 1,234.5 / 1.234,5; ngày/tháng và UTC/Asia_Ho_Chi_Minh                                  |
| Lỗi đang hiển thị đổi ngôn ngữ           | Test login thất bại lấy INVALID_CREDENTIALS, render cùng error key bằng cả en/vi                                                 |
| Có test phát hiện thiếu key              | Unit tests xóa key tiếng Việt và locale iOS, bỏ placeholder, thêm key thừa hoặc giá trị rỗng                                     |
| Thiếu key làm checker/CI fail            | Test chạy CLI thật trên bản sao riêng trong thư mục tạm: thiếu auth.login trả exit code 1; workflow không dùng continue-on-error |
| API không trả câu UI đã dịch             | API test và HTTP thật cho vi-VN/en-US cùng trả 401/code UNAUTHENTICATED; test cả invalid request và 404                          |

## Lệnh và kết quả

| Lệnh                                               | Kết quả cuối                                                                                 |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `pnpm install --frozen-lockfile --offline`         | Pass; không thêm dependency runtime                                                          |
| `pnpm i18n:generate`                               | Pass; sinh typed keys Swift/TypeScript từ catalog                                            |
| `pnpm i18n:check`                                  | Pass, 49 key en/vi/iOS đồng bộ                                                               |
| `pnpm format`, `pnpm format:check`                 | Pass                                                                                         |
| `pnpm lint`                                        | Pass                                                                                         |
| `pnpm typecheck`                                   | Pass, gồm TranslationKey và API codes                                                        |
| `pnpm test`                                        | 37 tests pass: worker 1, config 8, domain 15, db/security 2, contracts/localization 9, API 2 |
| `pnpm db:up`                                       | Pass, PostgreSQL healthy                                                                     |
| `pnpm test:integration`                            | 11 tests auth/workspace pass trên PostgreSQL thật                                            |
| `pnpm build:backend`                               | Pass; contracts JSON được copy vào dist/locales và ESM entry mới chạy được                   |
| `xcodebuild ... test` trên iPhone 17 Pro Simulator | 13 tests pass: auth/Keychain 6, localization 7; TEST SUCCEEDED                               |
| `xcodebuild ... Release ... build`                 | BUILD SUCCEEDED; en.lproj và vi.lproj được đóng gói                                          |
| `pnpm start:api`, HTTP `/health`                   | Pass, HTTP 200/status ok                                                                     |
| HTTP `/v1/me`, Accept-Language vi-VN/en-US         | Cùng HTTP 401, code UNAUTHENTICATED, Cache-Control no-store                                  |
| Parse CI YAML                                      | Pass; có gate pnpm i18n:check                                                                |
| `git diff --check`                                 | Pass                                                                                         |

11 PostgreSQL tests được skip ở command unit và chạy đầy đủ qua command integration riêng. Test dùng schema tạm như Bước 2, không seed dữ liệu phát triển. Không thêm bảng/migration, không đổi source SwiftUI app entry hoặc assets. Server HTTP smoke đã dừng sau kiểm tra; PostgreSQL giữ hoạt động.

Môi trường local: Node 24.22.1, pnpm 11.25.0, Xcode 26.6, iPhone 17 Pro Simulator iOS 26.5. Workflow CI chọn Node 22; chưa chạy workflow trên GitHub, chưa kiểm tra iPhone thật hoặc UI thao tác thủ công. Tests đã chạy trên Simulator với String Catalog và Keychain thật; network auth trong iOS tests dùng URLProtocol mock.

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

## Lỗi đã sửa và giới hạn

Test CLI thực tế phát hiện đường dẫn symlink /var ↔ /private/var trên macOS có thể làm điều kiện nhận diện script entry bỏ qua việc chạy checker. Đã dùng realpathSync để so sánh đường dẫn chuẩn; test bản sao thiếu key hiện trả exit 1 đúng yêu cầu.

Không còn lỗi chặn Bước 3. Xcode vẫn có warning không chặn build/test: Metadata extraction skipped do không có AppIntents.framework. CI workflow đã được viết và kiểm tra cấu trúc cục bộ, chưa push/chạy trên GitHub. Release API URL vẫn là placeholder HTTPS từ Bước 2, cần cấu hình khi triển khai production.

## File tạo/thay đổi

| Nhóm                 | File                                                                                                                                                     |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| iOS localization mới | ScorePrediction/Resources/Localizable.xcstrings; Localization/LanguageManager.swift, SettingsView.swift, L10nKey.generated.swift                         |
| iOS sửa              | ContentView.swift; Auth/AuthClient.swift, AuthModels.swift, AuthViewModel.swift; ScorePredictionTests/AuthTests.swift; project.pbxproj (knownRegions vi) |
| iOS tests mới        | ScorePredictionTests/LocalizationTests.swift                                                                                                             |
| Contracts mới        | locales/en.json, vi.json, api-errors.json, index.ts, keys.generated.ts; src/errors.ts; test/localization.test.ts                                         |
| Contracts sửa        | src/index.ts; package.json và tsconfig.json/tsconfig.build.json cho locales và dist entry                                                                |
| Backend              | apps/api/src/app.ts, test/localization.test.ts; packages/db/src/repository.ts (typed error code, không đổi schema/query)                                 |
| Validator/CI         | scripts/localization.mjs; .github/workflows/checks.yml                                                                                                   |
| Root/docs            | package.json, .prettierignore; README.md, apps/ios/README.md, docs/architecture.md, openapi.yaml, step-3-validation.md                                   |

File generated được commit cùng source khi commit repository; không tự chạy formatter lên generated TS/Swift vì checker so sánh chính xác output generator. Các JSON catalogs và validator vẫn được format/lint. Hai tài liệu yêu cầu gốc được giữ nguyên; không commit hoặc xóa thay đổi của người dùng.

Bước tiếp theo trong flow là Bước 4 (database nghiệp vụ và contracts); chưa tự thực hiện.
