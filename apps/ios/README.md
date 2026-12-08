# iOS — Bước 4

Mở `ScorePrediction.xcodeproj`, shared scheme `ScorePrediction`. App có login, khôi phục session, danh sách workspace, logout và Settings chọn ngôn ngữ. Source nằm trong `ScorePrediction/Auth`; token lưu duy nhất ở Keychain, không lưu vào UserDefaults hoặc SwiftData.

Debug dùng `API_BASE_URL=http://localhost:3000` cho Simulator; chạy `pnpm dev:api` tại root trước khi login. Release yêu cầu HTTPS và hiện có URL placeholder, cần thay trong Xcode build settings trước khi triển khai thực tế. `Config/*-Info.plist` đưa URL vào app bundle.

Hosted tests trong `ScorePredictionTests` kiểm tra Keychain thực tế, device-only protection, refresh/restore, login/logout và giữ session khi server lỗi. Chạy test với signing Simulator mặc định; không dùng `CODE_SIGNING_ALLOWED=NO` vì Keychain cần application entitlement. Xem README root và `docs/step-2-validation.md` để có command và kết quả kiểm tra.

Settings chọn Theo hệ thống / English / Tiếng Việt, đổi tức thời và lưu lựa chọn cục bộ. String Catalog ở `ScorePrediction/Resources/Localizable.xcstrings`; LanguageManager và typed keys ở `ScorePrediction/Localization`. Không thay đổi AppleLanguages hoặc khởi tạo lại AuthViewModel khi đổi ngôn ngữ.

Thêm/sửa key ở cả JSON catalogs trong packages/contracts và String Catalog, sau đó chạy `pnpm i18n:generate`, `pnpm i18n:check`. Không sửa file generated trực tiếp. Tests mới kiểm tra đủ key trong bundle, persistence, ngày/số/timezone và đổi ngôn ngữ lỗi đang hiển thị.

Chưa có UI tạo workspace, invitation, role management hoặc các màn hình bóng đá. Xem `docs/step-3-validation.md` cho kết quả localization; kết quả schema/cache mới nhất ở `docs/step-4-validation.md`.

## DTO và cache

`Models/DomainDTOs.swift` có DTO cho 13 entity, enum và request bodies; `WireCodec` đọc timestamp UTC có/không có fractional seconds, xử lý Int64 dưới dạng JSON string và encode optional fields thành null tường minh. Các trường tiền không dùng Double.

`Cache/ServerCache.swift` chứa 13 SwiftData models, mapping theo workspace/serverId/version, giữ tombstone và báo conflict snapshot cùng version. Factory persistent yêu cầu accountId, dùng file riêng trong Caches và tắt CloudKit. Test dùng in-memory. Cache chỉ là bản chụp có thể dựng lại; chưa nối nghiệp vụ vào UI hoặc tự sync. SessionInfo cache không chứa access/refresh token.

`DomainMappingTests` dùng đúng `packages/contracts/fixtures/domain.json` được tham chiếu vào test target, không copy fixture vào app Release. Tests kiểm tra mọi DTO/cache model, Int64.max, encode null, version/conflict/tombstone và scope tài khoản/workspace. Xem `docs/step-4-validation.md`.
