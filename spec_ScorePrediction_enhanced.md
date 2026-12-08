# Score Admin — PRD và lộ trình Vibe Code

## 1. Nhận xét nhanh về bản spec hiện tại

Bản spec đã có nền tảng tốt: phạm vi sản phẩm rõ, chọn native stack phù hợp, mô hình dữ liệu đã bao phủ luồng giải đấu → trận đấu → tỷ số → lượt vào xu, và đã nghĩ đến các vấn đề thực tế như OCR, đối soát, backup và exposure.

Các điểm cần hoàn thiện trước khi bắt đầu code:

- Đây là hệ thống **multi-admin, multi-device**, cần backend trung tâm, xác thực và đồng bộ dữ liệu; không còn là single-admin/offline-only.
- Cần tách “trạng thái trận” và “trạng thái nhận cược”. Trận có thể sắp đá nhưng đã khóa cược; vì vậy nên có `matchStatus` và `bettingStatus` riêng.
- Xu đặt là số nguyên. Tỷ lệ có thể là số thập phân, nên payout phải dùng Decimal/Decimal128 hoặc số nguyên theo scale, tuyệt đối không dùng Double cho phép tính tài chính.
- Cần lưu snapshot tỷ lệ tại thời điểm đặt. Nếu Admin sửa hệ số sau khi đã có lượt vào, lượt cũ không được thay đổi.
- Cần có lịch sử thao tác, soft delete, optimistic locking và conflict handling khi nhiều Admin cùng sửa.
- Lịch đấu và kết quả lấy tự động qua `FootballDataProvider`; API phải là abstraction để thay nhà cung cấp mà không đổi UI/domain.
- Kết quả chính thức chỉ lấy 90 phút + bù giờ trong thời gian thi đấu chính; không tính hiệp phụ, penalty shootout hoặc kết quả luân lưu vào tỷ số settlement MVP.
- OCR vẫn là luồng hỗ trợ; luôn có preview, confidence, log lỗi và bước xác nhận.
- Cần định nghĩa timezone, làm tròn payout, trận hủy/hoãn, retry API, rate limit và thời điểm chốt dữ liệu.
- Cần phân biệt tổng xu đặt, tổng payout, lợi nhuận gộp, điều chỉnh và lợi nhuận ròng trong báo cáo.

## 2. Mục tiêu sản phẩm

Score Admin là ứng dụng iOS nội bộ giúp nhiều Admin trên nhiều thiết bị cùng quản lý các trận đấu, bảng tỷ lệ, lượt vào xu, kết quả và báo cáo vận hành. App có một backend trung tâm làm nguồn dữ liệu chính; mọi thay đổi được đồng bộ và ghi audit.

Mục tiêu của MVP là giảm tối đa thời gian nhập liệu, giảm sai sót đối soát và tự động hóa lịch đấu/kết quả từ nguồn dữ liệu bóng đá bên ngoài. Người chơi không trực tiếp đăng nhập hay đặt cược trong app.

### Không nằm trong MVP

Không xây dựng ví tiền thật, cổng thanh toán, đăng nhập người chơi, chat, livestream, dự đoán bằng machine learning hoặc kết nối trực tiếp nhà cái. API bóng đá được thiết kế qua abstraction; chỉ chọn nhà cung cấp cụ thể sau khi đánh giá bản quyền, độ phủ giải và giới hạn request.

## 3. Người dùng và nguyên tắc UX

Có nhiều Admin, tối thiểu gồm `owner`, `admin` và có thể mở rộng `viewer`. Admin thường thao tác nhanh trên điện thoại, có thể đang nhập nhiều lượt liên tiếp. Vì vậy giao diện cần ưu tiên thao tác một tay, nút hành động chính cố định, keyboard số, tìm kiếm tức thời, ít màn hình chuyển tiếp và xác nhận rõ ở các thao tác không thể hoàn tác. Mọi màn hình cần hiển thị trạng thái đồng bộ và Admin nào vừa thay đổi dữ liệu khi cần.

Thiết kế đề xuất: giao diện “bảng điều khiển phòng điều hành”, nền trung tính tối hoặc sáng tùy hệ thống, màu trạng thái dùng có chủ đích: xanh cho đã chốt/thắng, vàng cho đang mở/cần chú ý, đỏ cho cảnh báo exposure hoặc lỗi dữ liệu. Tránh biến mọi nội dung thành card bo tròn giống nhau; bảng tỷ số nên có cấu trúc lưới rõ như một bảng điều khiển thể thao.

Typography nên ưu tiên một sans-serif dễ đọc như SF Pro/ system font, dùng cỡ lớn cho tỷ số và KPI, cỡ vừa cho tên đội, cỡ nhỏ cho metadata. Tỷ số là điểm nhấn thị giác chính, không phải biểu đồ.

## 4. Phạm vi MVP đề xuất

MVP nên được triển khai theo thứ tự:

1. Backend, xác thực multi-admin, database trung tâm và cơ chế đồng bộ.
2. Tích hợp `FootballDataProvider` để đồng bộ giải đấu, lịch đấu, đội bóng và kết quả.
3. Tạo bảng tỷ số thủ công và bộ tỷ số mẫu.
4. Quản lý Player và cho phép một Player có nhiều BetEntry ở nhiều ScoreOdd trong cùng một Match.
5. Khóa/mở nhận cược và settlement tự động theo kết quả 90 phút.
6. Dashboard cơ bản, leaderboard và trạng thái đồng bộ.
7. Báo cáo Excel theo ngày, export thủ công và lịch sử export.
8. Backup/restore JSON và audit log.
9. OCR import ảnh và preview đối soát.
10. Cảnh báo exposure, retry API, conflict resolution và hardening.

Lý do: dữ liệu trung tâm và kết quả API là nền móng của multi-admin; OCR vẫn là phần nhiều rủi ro nhất nên làm sau luồng vận hành chính.

## 5. Mô hình dữ liệu hoàn thiện

### League

- `id: UUID`
- `externalID: String?` — ID từ FootballDataProvider
- `name: String`
- `season: String?`
- `sport: SportType` — MVP có thể chỉ dùng football nhưng nên mở rộng được
- `isFollowed: Bool` — giải được chọn để tự động đồng bộ
- `iconName: String?`
- `isArchived: Bool`
- `createdAt: Date`
- `updatedAt: Date`

### Match

- `id: UUID`
- `externalID: String` — ID ổn định từ API, unique theo provider
- `homeTeam: String`
- `awayTeam: String`
- `homeTeamExternalID: String?`
- `awayTeamExternalID: String?`
- `matchDate: Date` — lưu UTC, hiển thị theo timezone workspace
- `matchStatus: upcoming | live | finished | postponed | cancelled`
- `providerPeriod: notStarted | firstHalf | halftime | secondHalf | finished`
- `providerLastUpdatedAt: Date?`
- `isExtraTime: Bool`
- `isPenaltyShootout: Bool`
- `bettingStatus: open | locked | suspended | settled`
- `actualHomeScore: Int?` — regulation time score dùng cho settlement
- `actualAwayScore: Int?` — regulation time score dùng cho settlement
- `providerHomeScoreRaw: Int?` — raw score từ provider để đối chiếu
- `providerAwayScoreRaw: Int?`
- `providerResultConfidence: Double?`
- `resultSource: api | manualOverride`
- `resultSyncedAt: Date?`
- `resultType: exactScore | otherScore | cancelled | undecided`
- `league: League?`
- `createdAt: Date`
- `updatedAt: Date`
- `settledAt: Date?`
- `notes: String?`

Quy tắc: chỉ trận có `bettingStatus = open` mới nhận BetEntry mới. Khi đã settled, sửa kết quả phải tạo audit event và tính toán lại từ dữ liệu gốc.

### ScoreOdd

- `id: UUID`
- `homeScore: Int?`
- `awayScore: Int?`
- `isOtherScore: Bool`
- `multiplier: Decimal hoặc Int theo scale`
- `displayOrder: Int`
- `source: manual | template | ocr`
- `sourceConfidence: Double?`
- `isActive: Bool`
- `match: Match?`

Không xóa cứng ScoreOdd đã có BetEntry. Nếu cần loại bỏ, đánh dấu `isActive = false`.

### Player

- `id: UUID`
- `name: String`
- `normalizedName: String` để tìm kiếm không phân biệt hoa thường
- `note: String?`
- `isArchived: Bool`
- `createdAt: Date`
- `updatedAt: Date`

### DailyReportExport

- `id: UUID`
- `workspaceID: UUID`
- `reportDate: Date`
- `timezone: String`
- `fileFormat: xlsx | csv`
- `generatedAt: Date`
- `generatedByAdminID: UUID`
- `snapshotVersion: String`
- `fileChecksum: String?`
- `status: queued | generating | completed | failed`

### BetEntry

- `id: UUID`
- `coins: Int64` — xu luôn là số nguyên
- `multiplierSnapshot: Int64` — tỷ lệ lưu theo scale, ví dụ `7.30` lưu thành `730` với `multiplierScale = 100`
- `multiplierScale: Int32`
- `payoutRoundingMode: halfUp | down | up`
- `scoreLabelSnapshot: String`
- `createdAt: Date`
- `updatedAt: Date`
- `player: Player?`
- `scoreOdd: ScoreOdd?`
- `match: Match?` — nên lưu trực tiếp để query và backup ổn định
- `status: pending | won | lost | voided`
- `settledPayout: Int64?`
- `note: String?`

`multiplierSnapshot` là bắt buộc khi tạo BetEntry. Sửa hệ số về sau chỉ áp dụng cho lượt mới, trừ khi Admin chủ động chạy thao tác điều chỉnh có xác nhận.

### AdminAccount và Workspace

- `workspaceID: UUID`
- `adminID: UUID`
- `email: String`
- `displayName: String`
- `role: owner | admin | viewer`
- `createdAt: Date`
- `lastSeenAt: Date?`

Mỗi workspace có backend trung tâm. SwiftData chỉ là local cache/offline queue, không phải nguồn dữ liệu cuối cùng. Access token phải lưu trong Keychain, không lưu trong SwiftData.

### Sync metadata

Mỗi entity đồng bộ cần có `serverID`, `version`, `updatedAt`, `updatedByAdminID`, `deletedAt?`. Khi hai Admin cùng sửa, API trả conflict; client không tự âm thầm ghi đè. Với nghiệp vụ nhạy cảm như lock/settle, server phải dùng transaction và idempotency key.

### AuditEvent

- `id: UUID`
- `createdAt: Date`
- `action: create | update | delete | lock | settle | reopen | import | restore`
- `entityType: String`
- `entityId: UUID?`
- `summary: String`
- `beforeJSON: String?`
- `afterJSON: String?`

## 6. Quy tắc nghiệp vụ phải chốt trước khi code

- Tỷ số chính xác khớp khi cả điểm chủ nhà và đội khách đều bằng kết quả thực tế.
- “Tỷ số khác” thắng khi kết quả không khớp bất kỳ ScoreOdd chính xác nào và `resultType = otherScore`.
- Trận bị hủy hoặc hoãn vô thời hạn không phải thắng/thua; BetEntry chuyển sang `voided` hoặc `refunded` theo chính sách được chọn.
- Payout = round(xu đặt × multiplier snapshot, theo `payoutRoundingMode`). Ví dụ xu `100`, tỷ lệ `7.3` → payout `730`. Nếu xu `99`, tỷ lệ `7.3` → kết quả toán học `722.7`; hệ thống áp dụng quy tắc đã cấu hình, khuyến nghị `halfUp` thành `723` và lưu cả giá trị gốc nếu cần audit.
- Một Player được phép có nhiều BetEntry trên nhiều ScoreOdd khác nhau trong cùng một Match; không gộp tự động nếu Admin cần truy vết từng lượt nhập.
- Lợi nhuận gộp của trận = tổng xu nhận − tổng payout.
- Nếu có phí/điều chỉnh trong tương lai, không trộn vào công thức MVP; thêm một bảng adjustment riêng.
- Không cho nhập xu âm hoặc bằng 0.
- Không cho multiplier âm, bằng 0 hoặc vượt giới hạn cấu hình.
- Không cho tạo trùng ScoreOdd trong cùng một Match.
- Khi khóa cược, vẫn cho xem và sửa dữ liệu theo quyền Admin nhưng phải cảnh báo rõ.
- Khi settled, việc sửa kết quả phải hiển thị bản xem trước chênh lệch trước và sau.

## 7. User flow chính

### Flow A — Tạo trận và bảng tỷ số

Admin mở tab Trận đấu → chọn giải đấu → bấm Tạo trận → nhập hai đội, thời gian → lưu → chọn Tạo bộ tỷ số mẫu hoặc Thêm thủ công → kiểm tra multiplier → mở nhận cược.

Điểm kiểm soát: không cho mở nhận cược nếu chưa có ít nhất một ScoreOdd hợp lệ.

### Flow B — Nhập một hoặc nhiều lượt xu nhanh

Admin mở trận → chọn ô tỷ số → tìm Player hoặc tạo Player mới → nhập xu bằng bàn phím số → dùng nút cộng nhanh nếu cần → xem multiplier snapshot → bấm Lưu lượt vào → sheet trở về ô tỷ số.

Một Player được phép chọn nhiều ScoreOdd trong cùng một trận. Ví dụ Player A vào 100 xu ở `1-0`, 50 xu ở `2-1` và 20 xu ở `Tỷ số khác`. Mỗi lượt là một BetEntry độc lập, có multiplier snapshot riêng và được settlement độc lập. App nên hiển thị tổng xu của Player trong trận để Admin phát hiện nhầm lẫn hoặc exposure bất thường.

Nên hỗ trợ “Lưu và nhập tiếp” để nhập nhiều người liên tục mà không phải đóng sheet, cùng với màn hình “Tổng hợp cược của Player trong trận” để xem/sửa/xóa tất cả lượt của Player đó.

### Flow C — Import bảng tỷ lệ từ ảnh

Admin chọn Nhập từ ảnh → chọn ảnh → OCR nhận diện text và tọa độ → parser tạo bản nháp → preview dạng lưới → Admin sửa các ô confidence thấp → chọn Ghi đè hoặc Hợp nhất → xác nhận → ghi AuditEvent.

Nếu parser không chắc chắn về vị trí ghép cặp, không tự động áp dụng. Hiển thị lý do như “thiếu multiplier”, “tỷ số không hợp lệ” hoặc “nhiều ứng viên gần nhau”.

### Flow D — Khóa và chốt kết quả

Admin mở trận → chọn Khóa nhận cược → xác nhận → nhập tỷ số chung cuộc → chọn Chốt kết quả → xem preview tổng xu nhận, payout từng Player, lợi nhuận và cảnh báo bất thường → xác nhận → hệ thống settlement → hiển thị màn hình kết quả.

### Flow E — Sửa kết quả đã chốt

Admin chọn Mở lại → xem cảnh báo ảnh hưởng → nhập kết quả mới → xem bảng chênh lệch payout trước/sau → xác nhận → cập nhật BetEntry và AuditEvent.

## 8. Màn hình đề xuất

### Matches

Màn hình đầu tiên nên tập trung vào “hôm nay”: nhóm theo ngày, hiển thị trạng thái nhận cược riêng với trạng thái trận, tổng xu và cảnh báo exposure. Bộ lọc cần giữ được trong phiên hiện tại nhưng không cần browser storage.

### Match detail

Phần đầu: hai đội, thời gian, trạng thái, nút khóa/mở. Phần giữa: bảng tỷ số dạng lưới, ô có xu được nhấn mạnh bằng số liệu chứ không chỉ màu. Phần cuối: tổng quan tài chính, cảnh báo và lịch sử thao tác.

### Bet entry sheet

Tìm kiếm Player ở đầu, ô nhập xu lớn, quick-add, nút “Lưu và nhập tiếp”, danh sách lượt đã nhập trong ô tỷ số và tổng payout tiềm năng.

### Dashboard

KPI cần ghi rõ phạm vi lọc và trạng thái dữ liệu. Biểu đồ chỉ xuất hiện khi có đủ dữ liệu; trạng thái rỗng cần hướng dẫn tạo trận hoặc nhập lượt đầu tiên.

### Leaderboard

Cho chọn tiêu chí và ngưỡng tối thiểu số trận. Luôn hiển thị mẫu số bên cạnh phần trăm, ví dụ `60% — 3/5 trận`, tránh hiểu sai tỷ lệ.

### Settings / Admin tools

Quản lý Player, bộ tỷ số mẫu, backup/restore, dữ liệu mẫu, audit log, thiết lập đơn vị xu, timezone, payout rounding mode, tài khoản Admin, vai trò và quyền truy cập.

### UI direction theo ảnh tham khảo

Lấy cảm hứng từ Uniscore nhưng không sao chép thương hiệu, icon hoặc bố cục độc quyền. Dùng dark UI hiện đại với nền gần đen, thanh điều hướng dưới, bộ lọc ngày dạng ngang, giải đấu làm section header và các trận đấu dạng row/card gọn. Màn hình chính ưu tiên danh sách trận thay vì dashboard nặng.

Định hướng màu đề xuất: nền `#070707`, surface `#151515`, surface phụ `#202020`, chữ chính `#F5F5F5`, chữ phụ `#8F8F8F`, accent xanh điện `#2D5BFF`, vàng cho theo dõi/cảnh báo `#F5C542`, xanh kết quả `#36C98F`, đỏ lỗi `#FF5C5C`. Dùng màu accent cho trạng thái và hành động, không tô mọi card.

Bố cục mobile: top bar cho ngày/giải đang chọn, horizontal date rail, danh sách trận theo giải, bottom tab bar gồm `Tất cả`, `Live`, `Sắp diễn ra`, `Kết thúc`, `Theo dõi`. Với Admin, thêm hành động quản lý thông qua nút context trong match detail thay vì làm màn hình đầu tiên quá dày.

Mỗi match row nên có giờ ở cột trái, logo hai đội ở giữa, nút theo dõi ở phải; live match có score và phút thi đấu, finished match có tỷ số 90 phút và trạng thái hiển thị rõ. Không dùng “Live” nếu API chỉ mới cập nhật trạng thái cũ; hiển thị thời điểm đồng bộ gần nhất khi dữ liệu có độ trễ.

## 9. Chức năng nên bổ sung

### Nên có trong MVP hoặc ngay sau MVP

- Duplicate một trận để tạo nhanh trận mới cùng giải.
- Bộ tỷ số mẫu có thể chỉnh sửa: 0-0 đến 4-4, kèm “Tỷ số khác”.
- Undo trong thời gian ngắn sau khi xóa hoặc nhập nhầm.
- Tìm kiếm toàn cục Player, đội bóng và trận đấu.
- Copy báo cáo theo ba mẫu: kết quả trận, danh sách người thắng, leaderboard.
- Export XLSX hằng ngày theo timezone workspace, kèm CSV fallback.
- Cảnh báo khi đổi multiplier ở ô đã có xu.
- Cho phép đặt lịch tạo báo cáo sau khi ngày kết thúc và gửi thông báo khi file sẵn sàng.
- Hiển thị last sync và lỗi API trên màn hình “Cần xử lý”.
- Màn hình “Cần xử lý”: trận sắp bắt đầu nhưng chưa khóa, trận đã đá nhưng chưa chốt, OCR còn lỗi, backup lâu chưa tạo.

### Có thể để phase 2

- Widget hiển thị các trận đang mở hoặc cần chốt.
- Live Activity cho trận đang diễn ra, nếu sau này có nguồn dữ liệu live.
- Đồng bộ iCloud không cần thiết nếu backend trung tâm đã là nguồn dữ liệu chính.
- Import danh sách trận từ CSV/API ngoài provider.
- Preset báo cáo theo ngày/tuần/tháng.
- Phân quyền nâng cao theo workspace và audit approval.
- Push notification khi có kết quả, conflict hoặc báo cáo sẵn sàng.

Không nên thêm “dự đoán AI” khi chưa có lịch sử dữ liệu sạch; nó dễ làm tăng độ phức tạp nhưng chưa giải quyết vấn đề nhập và đối soát cốt lõi.

## 10. Kiến trúc kỹ thuật

Đây là **monorepo**, gồm iOS client và backend Node.js/TypeScript. Backend là nguồn dữ liệu chính; iOS dùng SwiftData làm local cache và hàng đợi thao tác tạm thời, không dùng SwiftData để đồng bộ trực tiếp giữa các Admin.

Stack mặc định cho Codex:

- iOS: SwiftUI, SwiftData, Swift Charts, Vision, PhotosUI, URLSession, Keychain.
- Backend API: Node.js 22+, TypeScript, Fastify, Zod, Prisma và PostgreSQL.
- Worker: Node.js worker riêng dùng chung package domain; xử lý sync football API, settlement, báo cáo XLSX và retry jobs.
- Auth: access/refresh token, password hashing ở backend, role-based access theo workspace. Token phía iOS lưu trong Keychain.
- Local development: Docker Compose cho PostgreSQL và backend dependencies.
- API contract: OpenAPI là nguồn tham chiếu; tạo generated Swift API client hoặc typed client thủ công sau khi contract ổn định.

### Vị trí code backend

Backend không đặt trong thư mục iOS. Codex phải tạo các thư mục sau ngay từ bước khởi tạo:

```text
score-admin/
├── apps/
│   ├── ios/                         # Xcode project SwiftUI
│   ├── api/                         # Fastify HTTP API
│   └── worker/                      # background jobs và scheduler
├── packages/
│   ├── domain/                      # business rules dùng chung phía server
│   ├── db/                          # Prisma schema, migrations, repositories
│   ├── contracts/                   # Zod schemas, OpenAPI DTOs
│   ├── football-provider/           # provider interface + mock + adapter thật
│   ├── report/                      # XLSX/CSV generation
│   └── config/                      # env validation và shared config
├── infra/
│   ├── docker-compose.yml
│   └── migrations/
├── docs/
│   ├── openapi.yaml
│   └── architecture.md
├── .env.example
├── package.json
├── pnpm-workspace.yaml
└── README.md
```

### Backend modules

`apps/api` cung cấp authentication, workspace/admin management, leagues, fixtures, matches, score odds, players, bets, settlement, dashboard, exports và audit logs. `apps/worker` chạy các job: `sync:fixtures`, `sync:live-scores`, `settle:finished-matches`, `reports:daily`, `cleanup:tokens`. Mọi job phải có idempotency key, retry với exponential backoff, dead-letter/error state và log có thể xem từ Admin.

`packages/db` là nơi duy nhất truy cập PostgreSQL. Không viết SQL/Prisma query trực tiếp trong route handler. `packages/domain` không phụ thuộc Fastify hay SwiftUI và phải chứa các phép tính payout, settlement, exposure và conflict rules. `packages/contracts` đảm bảo request/response của API nhất quán giữa backend và iOS.

### Các API endpoint tối thiểu

```text
POST   /v1/auth/login
POST   /v1/auth/refresh
GET    /v1/me
GET    /v1/workspaces/:workspaceId/admins
GET    /v1/leagues
POST   /v1/leagues/:leagueId/follow
GET    /v1/matches?from=&to=&status=&leagueId=
GET    /v1/matches/:matchId
PATCH  /v1/matches/:matchId/betting-status
GET    /v1/matches/:matchId/score-odds
POST   /v1/matches/:matchId/bets
PATCH  /v1/bets/:betId
POST   /v1/matches/:matchId/settle
POST   /v1/matches/:matchId/reopen
GET    /v1/dashboard
GET    /v1/leaderboard
POST   /v1/reports/daily
GET    /v1/reports/:reportId/download
GET    /v1/sync/status
GET    /v1/audit-events
```

Các endpoint ghi dữ liệu phải kiểm tra role, workspace, `expectedVersion` và `Idempotency-Key`. Nếu version đã thay đổi, trả HTTP 409 kèm bản hiện tại và bản Admin đang sửa để UI hiển thị conflict resolution. Lock, settle, reopen và restore phải chạy trong transaction ở backend.

### Đa ngôn ngữ Anh/Việt

App hỗ trợ `vi` và `en` ngay từ MVP. Không hard-code text trong View hoặc backend response. Dùng Swift `Localizable.xcstrings`/String Catalog cho iOS và catalog JSON/TypeScript typed keys cho backend nếu cần message hiển thị.

```text
apps/ios/Resources/Localization.xcstrings
apps/ios/Resources/vi.lproj/
apps/ios/Resources/en.lproj/
packages/contracts/locales/vi.json
packages/contracts/locales/en.json
```

Mặc định lấy ngôn ngữ hệ thống, cho phép Admin chọn ngôn ngữ trong Settings. Persist lựa chọn theo user/workspace trên backend hoặc user defaults cục bộ tùy loại setting. Date, number, payout và timezone phải format theo locale; dữ liệu API không được trả về câu đã dịch, chỉ trả enum/code và parameters để client dịch. Tất cả key cần có cả tiếng Việt và tiếng Anh; thiếu key phải fail CI hoặc hiển thị fallback rõ ràng.

Tên dữ liệu do người dùng nhập như tên đội, tên Player và tên giải đấu không tự dịch. Các enum như `upcoming`, `live`, `finished`, `open`, `locked`, `won`, `lost` phải có một bộ translation key thống nhất giữa iOS và backend.

### Cấu trúc iOS

```text
apps/ios/ScoreAdminApp/
├── App/
├── Models/                         # cache models, DTO mapping
├── API/                            # generated/manual client, auth interceptor
├── Sync/                           # sync queue, conflict UI, last-sync state
├── Domain/
├── Services/                       # OCR, backup, formatting
├── ViewModels/
├── Views/                          # Matches, Dashboard, Leaderboard, Admin
├── Components/
├── Resources/                      # String Catalog, assets, colors
└── Tests/
```

Tạo protocol cho `SettlementService`, `FootballDataProvider`, `OddsImporting`, `BackupRestoring`, `ReportExporting` và `SyncClient` để test bằng mock. Không đặt phép tính payout trực tiếp rải rác trong View.

## 11. Flow Vibe Code từng bước

Mỗi bước dưới đây nên được đưa cho AI coding agent như một prompt độc lập. Sau mỗi bước, build và chạy test trước khi sang bước tiếp theo.

### Bước 0 — Khởi tạo monorepo và backend skeleton

Prompt:

> Đọc toàn bộ PRD. Tạo monorepo pnpm gồm `apps/ios`, `apps/api`, `apps/worker`, `packages/domain`, `packages/db`, `packages/contracts`, `packages/football-provider`, `packages/report`, `packages/config`, `infra` và `docs`. Backend dùng Node.js 22+, TypeScript, Fastify, Prisma, PostgreSQL, Zod. Tạo Docker Compose, `.env.example`, health endpoint, migration đầu tiên, OpenAPI skeleton, test setup và README có lệnh chạy cụ thể. Chưa xây UI chi tiết. Không bỏ qua backend và không đặt backend code trong thư mục iOS.

Acceptance criteria: `pnpm install`, `docker compose up -d`, migration, API dev, worker dev và test command có thể chạy theo README; `/health` trả OK.

### Bước 0.5 — Auth, workspace và i18n nền tảng

Prompt:

> Implement multi-admin authentication và workspace membership với role owner/admin/viewer. Tạo login/refresh/me, password hashing, token rotation, Keychain integration placeholder cho iOS, role guard, workspace isolation và audit event. Thêm iOS String Catalog cho vi/en, locale JSON typed keys cho backend/contracts, LanguageManager và Settings chọn ngôn ngữ. Không hard-code user-facing text; enum API dùng code ổn định để client dịch.

Acceptance criteria: hai Admin cùng workspace thấy cùng dữ liệu; Admin workspace khác không truy cập được; viewer không lock/settle; có thể đổi vi/en mà không restart; CI phát hiện translation key thiếu.

### Bước 0.75 — Football provider abstraction

Prompt:

> Tạo interface `FootballDataProvider` với list competitions, fixtures, live scores, final scores, teams, logos và last updated time. Tạo `MockFootballDataProvider` cùng fixture test. Chưa khóa nhà cung cấp thật. Tạo contract mapping và provider error types để adapter thật sau này không làm thay đổi domain/UI.

Acceptance criteria: provider mock chạy được trong worker test; API provider có thể thay thế bằng dependency injection.

### Bước 0.9 — Khởi tạo iOS client và quy ước

Prompt:

> Đọc PRD Score Admin này. Trong `apps/ios`, tạo iOS SwiftUI project chạy iOS 17+, Swift 5.9+, SwiftData, URLSession và Keychain. Tạo README chứa kiến trúc, quy tắc đặt tên, quy tắc tiền xu, timezone, API base URL theo môi trường và danh sách MVP. Tạo ModelContainer/cache layer cơ bản, API client placeholder và build configuration Debug/Release. Sau đó kiểm tra project build sạch.

Acceptance criteria: project mở được, build được, có ModelContainer cơ bản và README rõ ràng.

### Bước 1 — Database schema, API contracts và migration-safe models

Prompt:

> Dựa trên domain models, tạo Prisma schema PostgreSQL cho Workspace, AdminAccount, Membership, League, Team, Match, ScoreOdd, Player, BetEntry, AuditEvent, DailyReportExport, SyncJob và Translation/Settings nếu cần. Thêm unique constraints theo workspace/provider/externalID, optimistic locking version, soft delete, createdBy/updatedBy và indexes cho matchDate/status. Tạo Zod/OpenAPI contracts. Sau đó tạo SwiftData cache models và DTO mapping tương ứng. Không để local model trở thành nguồn dữ liệu server.

Acceptance criteria: migration chạy được; two-workspace isolation có test; API contract compile được; server và iOS mapping có test.

### Bước 1.5 — Models và migration-safe schema

Prompt:

> Tạo các SwiftData models League, Match, ScoreOdd, Player, BetEntry, AuditEvent theo PRD. Dùng enum Codable rõ ràng. Thêm validation cơ bản và computed properties không gây crash khi relationship nil. Dùng Int64 hoặc Decimal theo một quy ước duy nhất cho xu. Viết unit tests cho scoreLabel, tổng xu, payout và quan hệ thắng/thua.

Acceptance criteria: test công thức chạy pass; không dùng Double cho tiền nếu đã chọn Int64.

### Bước 2 — Đồng bộ lịch đấu và kết quả 90 phút

Thực hiện trên `apps/worker`, không chạy provider API trực tiếp trong iOS. iOS chỉ gọi backend API và hiển thị `lastSyncAt`, `syncStatus` và stale warning.

Prompt:

> Implement `FootballDataProvider` bằng mock trước, sau đó tạo `FixtureSyncService`. Tự động đồng bộ các giải được Admin bật theo dõi, lịch đấu, đội bóng, logo, trạng thái live và kết quả. Lưu thời gian cập nhật, provider event ID, raw period và các cờ extra time/penalty. Settlement chỉ dùng `regulation score` sau 90 phút + bù giờ; không dùng extra time hoặc penalty shootout. Có retry/backoff, rate-limit handling, stale-data warning và idempotent upsert. Khi API báo finished, tạo settlement job nhưng vẫn có rule bảo vệ nếu dữ liệu chưa ổn định.

Acceptance criteria: đồng bộ lặp lại không tạo duplicate; trận kết thúc được settle đúng điểm 90 phút; API lỗi không làm mất dữ liệu cũ và UI hiển thị last sync.

### Bước 2.5 — Seed data và repository

Prompt:

> Tạo SampleDataGenerator và các query/repository helper cho giải đấu, trận đấu, Player và BetEntry. Tạo dữ liệu mẫu có một trận upcoming, một trận locked và một trận finished. Đảm bảo có thể xóa dữ liệu mẫu mà không ảnh hưởng dữ liệu thật.

Acceptance criteria: preview có dữ liệu; app khởi động không tạo duplicate seed data.

### Bước 3 — Matches list và tạo trận

Prompt:

> Xây MatchesTabView với NavigationStack, bộ lọc theo League, matchStatus và bettingStatus, nhóm trận theo ngày. Tạo form tạo/sửa League và Match với validation tên đội, thời gian và trạng thái. Tối ưu thao tác một tay, keyboard Done và empty state có hướng dẫn.

Acceptance criteria: tạo, sửa, lọc và mở chi tiết trận hoạt động trên iPhone nhỏ.

### Bước 4 — Bảng tỷ số

Prompt:

> Xây MatchDetailView và ScoreOddsGrid. Hỗ trợ tạo bộ tỷ số mẫu, thêm/sửa/xóa ScoreOdd nhưng không xóa cứng ô đã có BetEntry. Hiển thị multiplier, tổng xu, số lượt đặt và cảnh báo exposure. Thêm validation trùng tỷ số, multiplier không hợp lệ và tỷ số khác.

Acceptance criteria: dữ liệu cập nhật ngay sau khi sửa; ô có BetEntry không mất lịch sử.

### Bước 5 — Nhập BetEntry nhanh

Prompt:

> Xây BetEntrySheet từ một ScoreOdd. Cho tìm/chọn Player, tạo Player mới, nhập xu, quick-add, lưu và nhập tiếp, sửa/xóa lượt hiện có. Khi lưu BetEntry, chụp multiplier và score label vào snapshot. Chặn xu <= 0 và thao tác khi bettingStatus không cho nhận cược.

Acceptance criteria: nhập liên tiếp ít thao tác; payout tương lai không đổi khi multiplier hiện tại được sửa.

### Bước 6 — Lock, settlement và reopen

Prompt:

> Tạo SettlementService độc lập. Hỗ trợ khóa nhận cược, nhập kết quả, chốt trận, tính won/lost/voided, payout và lợi nhuận. Tạo preview trước khi settle và confirmation cho thao tác quan trọng. Hỗ trợ reopen và sửa kết quả với AuditEvent cùng bảng chênh lệch trước/sau.

Acceptance criteria: settlement idempotent, chạy lại không nhân đôi payout; sửa kết quả tính lại chính xác.

### Bước 7 — Dashboard và leaderboard

Prompt:

> Xây DashboardTabView và LeaderboardTabView với bộ lọc phạm vi thời gian/giải đấu. Tách StatisticsService khỏi UI. Hiển thị KPI, chart trúng/trật, top ScoreOdd, big wins và leaderboard có mẫu số. Xử lý empty state và zero division.

Acceptance criteria: số liệu dashboard khớp dữ liệu mẫu và được test bằng fixture cố định.

### Bước 8 — Báo cáo Excel hằng ngày

Thực hiện tạo workbook ở `packages/report` và chạy job ở `apps/worker`; không phụ thuộc vào thư viện Excel của iOS. App gọi API download report và dùng Share Sheet/Document Picker để lưu hoặc chia sẻ file.

Prompt:

> Xây `DailyMatchReportService` tạo workbook Excel-compatible cho ngày theo timezone workspace. Workbook gồm các sheet: Summary, Matches, Bets, Player Settlement, Exposure và Sync Errors. Báo cáo chỉ dùng kết quả regulation time, có tổng xu, tổng payout, lợi nhuận, số người chơi, trạng thái settlement và nguồn dữ liệu. Dùng một thư viện tạo XLSX được backend hoặc iOS hỗ trợ; nếu iOS chưa có thư viện phù hợp, backend tạo file và app tải qua document picker. Lưu lịch sử generatedAt, date range, generatedBy và checksum.

Acceptance criteria: xuất báo cáo một ngày cho nhiều trận, mở được bằng Excel/Numbers, số liệu khớp dashboard và export lại cùng dữ liệu cho cùng snapshot không bị nhân đôi.

### Bước 8.5 — Backup, restore và reports

Prompt:

> Xây BackupRestoreService xuất/nhập JSON versioned. Thêm file exporter/importer bằng document picker, validate schema trước khi ghi vào SwiftData, báo lỗi thân thiện và không ghi đè dữ liệu nếu import thất bại. Thêm export CSV và ReportGenerator cho clipboard.

Acceptance criteria: backup → xóa dữ liệu → restore giữ nguyên relationships, snapshots và audit log.

### Bước 9 — OCR import

Prompt:

> Xây OCRTextRecognitionService bằng Vision và OddsGridParser. Tách recognition khỏi parsing. Parser phải trả về draft rows có text, tọa độ, confidence, lỗi validation và ứng viên ghép cặp. Không tự động apply dữ liệu chưa được Admin xác nhận. Xây OddsImportPreviewView cho sửa inline, ghi đè/hợp nhất và AuditEvent.

Acceptance criteria: OCR sai không làm hỏng bảng hiện có; mọi ô low confidence đều được đánh dấu.

### Bước 10 — Hardening và polish

Prompt:

> Rà soát app theo PRD. Bổ sung accessibility label, Dynamic Type, dark mode, keyboard focus, reduced motion, error states, confirmation dialogs, duplicate prevention, audit log viewer và performance khi có nhiều BetEntry. Viết test cho các edge case: trận hủy, tỷ số khác, sửa multiplier sau khi đặt, reopen settled match, restore lỗi và timezone.

Acceptance criteria: build release không warning nghiêm trọng; test pass; không có thao tác phá hỏng dữ liệu không có confirmation.

## 12. Checklist kiểm thử nghiệp vụ

- Tạo hai ScoreOdd trùng trong cùng trận bị chặn.
- Nhập xu bằng 0 hoặc âm bị chặn.
- Sửa multiplier không thay đổi snapshot của BetEntry cũ.
- Không thêm BetEntry khi trận đã khóa.
- Chốt exact score trả đúng ô exact.
- Chốt kết quả ngoài các ô exact trả đúng ô “Tỷ số khác”.
- Trận bị hủy không tính là lost.
- Mở lại trận không tạo payout trùng.
- Xóa Player có lịch sử không làm mất BetEntry.
- Restore JSON lỗi không làm mất dữ liệu đang có.
- OCR thiếu một hệ số vẫn tạo preview có cảnh báo.
- Dashboard với dữ liệu rỗng không crash hoặc chia cho 0.
- Lọc “hôm nay” đúng theo timezone đã cấu hình.
- VoiceOver đọc được tên đội, tỷ số, multiplier và trạng thái.

## 13. Definition of Done cho MVP

MVP được xem là hoàn thành khi monorepo có thể khởi động backend, worker, PostgreSQL và iOS theo README; nhiều Admin thuộc cùng workspace nhìn thấy dữ liệu đồng bộ; Admin khác workspace bị chặn; lịch đấu và kết quả được worker đồng bộ qua provider abstraction; settlement dùng regulation time; Admin có thể tạo/import bảng tỷ số, nhập nhiều BetEntry cho cùng Player trong một trận, khóa nhận cược, xem/chỉnh settlement theo quyền, dashboard, leaderboard và báo cáo XLSX hằng ngày. Dữ liệu không bị thay đổi âm thầm; các công thức payout có unit test; giao diện chạy tốt ở iPhone nhỏ, dark mode, Dynamic Type và cả tiếng Việt/tiếng Anh; translation key không thiếu; có trạng thái lỗi/empty/sync conflict cho các luồng chính.

## 14. Quyết định cần chốt trước khi triển khai

1. API provider cụ thể nào sẽ được chọn sau khi so sánh giá, độ phủ giải và giới hạn request?
2. Workspace có những role nào và ai được quyền lock/settle/reopen?
3. Khi trận hủy, xu được void/hoàn tự động hay chỉ đánh dấu cần xử lý?
4. “Tỷ số khác” được xác định tự động hay Admin luôn phải chọn khi chốt?
5. Payout dùng `halfUp`, `down` hay `up` khi phát sinh phần lẻ?
6. Báo cáo Excel tạo tự động lúc mấy giờ theo timezone workspace?
7. Có cần nhiều loại thể thao hay chỉ football trong phiên bản đầu?
8. Backup có cần mã hóa bằng mật khẩu ngoài backend backup không?

Khuyến nghị mặc định cho MVP: API abstraction + mock trước, role `owner/admin/viewer`, xu nguyên, multiplier scale 100, làm tròn `halfUp`, void/hoàn khi trận hủy, settlement chỉ dùng regulation time, báo cáo XLSX tự tạo sau khi ngày kết thúc, và chỉ football.
