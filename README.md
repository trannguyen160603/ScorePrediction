# ScorePrediction

Monorepo iOS SwiftUI + backend trung tâm. Đã triển khai **Bước 1–13 (auth/workspace, dữ liệu bóng đá, bảng tỷ số/cược, settlement, thống kê, báo cáo XLSX và OCR preview)** trong `codex_vibe_code_flow.md`. Tài liệu sản phẩm ở `spec_ScorePrediction_enhanced.md`; cả hai tài liệu gốc được giữ nguyên tại root.

## Cấu trúc

```text
apps/
  ios/
    ScorePrediction.xcodeproj/   # shared scheme + hosted unit tests
    ScorePrediction/Auth/       # AuthClient, KeychainTokenStore, AuthViewModel
    ScorePrediction/Localization/ # LanguageManager, Settings, generated keys
    ScorePrediction/Resources/  # Localizable.xcstrings (en/vi)
    ScorePrediction/Models/     # DTO typed, WireCodec, Int64 string values
    ScorePrediction/Cache/      # SwiftData cache models + mapping
    ScorePrediction/Features/   # workspace, tabs, matches, odds và bet entry
    ScorePredictionTests/
    Config/                     # Info.plist Debug/Release
  api/src/auth/                 # routes và auth/workspace/role guards
  api/src/operations/           # leagues, matches, odds, players, bets, sync
  worker/                       # FixtureSyncService và PostgreSQL job runner
packages/
  domain/                       # role permission policy
  db/                           # Prisma models, migrations, repository, password/token hashing
  contracts/                    # Zod DTOs, catalogs en/vi, typed translation keys
  config/                       # environment validation
  football-provider/            # interface, normalization, mock, typed errors
  report/                       # ExcelJS XLSX 6 sheets + CSV fallback
infra/docker-compose.yml
docs/
  openapi.yaml
  architecture.md
  step-1-validation.md
  step-2-validation.md
  step-3-validation.md
  step-4-validation.md
  step-5-validation.md
  step-6-9-validation.md
  step-10-13-validation.md
```

## Máy mới và database

Cần Node.js **22.13+**, pnpm **11.25.0** (`npm install --global pnpm@11.25.0` sau khi cài Node), Docker Desktop/Engine với Compose. iOS cần macOS và Xcode phù hợp; project gốc hiện dùng iOS deployment target **26.5**, được kiểm tra với Xcode 26.6. Chưa đổi deployment target ở bước này.

Cài [Docker Desktop chính thức](https://docs.docker.com/desktop/setup/install/mac-install/), mở ứng dụng và chờ engine chạy. Nếu Docker CLI được cài ở thư mục người dùng, thêm `export PATH="$HOME/.docker/bin:$PATH"` vào shell profile hoặc mở terminal mới sau khi cấu hình PATH. Kiểm tra bằng `docker info` và `docker compose version`.

Tại root repository:

```sh
cp .env.example .env
pnpm install
pnpm db:up
pnpm db:validate
pnpm db:migrate
```

`pnpm db:up` tương đương `docker compose --env-file .env -f infra/docker-compose.yml up -d --wait`. PostgreSQL dùng named volume, chỉ publish localhost. Nếu đổi credentials/port, đổi cả `POSTGRES_*` và `DATABASE_URL` trong `.env`. Credentials mẫu chỉ dùng cho local.

Có năm migration: bootstrap, auth, domain, operations và settlement_reports. Migration cuối thêm previousSettledPayout và report snapshot/file bytes, không reset dữ liệu. Migration operations thêm sync metadata, timezone workspace và MutationReceipt chống gửi lặp. Schema hiện có đầy đủ Workspace, AdminAccount, Membership, League, Team, Match, ScoreOdd, Player, BetEntry, AuditEvent, DailyReportExport, SyncJob, Session (cùng RefreshToken/Invitation từ Bước 2). Migration domain bổ sung cột có default/nullable để nâng cấp dữ liệu auth cũ; không reset database. Prisma CLI/Client cùng phiên bản **6.19.3**. `build:packages` tự generate client; `pnpm db:migrate` dùng migrate deploy và không reset dữ liệu. Khi phát triển schema, dùng `pnpm db:migrate:dev --name <migration_name>` và commit migration mới.

## Admin đầu tiên

Không có endpoint đăng ký công khai hoặc tài khoản/mật khẩu mặc định. Người vận hành có quyền terminal/database tạo admin bằng lệnh này (ví dụ cho zsh):

```sh
export BOOTSTRAP_EMAIL='admin@example.com'
export BOOTSTRAP_DISPLAY_NAME='Owner'
read -s 'BOOTSTRAP_PASSWORD?Mật khẩu admin (12–128 ký tự): '
export BOOTSTRAP_PASSWORD
pnpm admin:create
unset BOOTSTRAP_PASSWORD
```

Lệnh chỉ tạo tài khoản, không tự tạo workspace; email trùng bị từ chối. Password không xuất ra log và không cần ghi vào `.env`. CLI được kiểm tra trong schema tạm của integration tests; không seed tài khoản vào database phát triển.

## Chạy backend

Các command root nạp `.env`; biến môi trường đã có trong shell được ưu tiên:

```sh
pnpm dev:api
# Terminal khác:
pnpm dev:worker
```

API dùng `DATABASE_URL`; worker nhận FootballDataProvider qua dependency injection, mặc định mock và chạy các job competitions/fixtures/live/final cho workspace/giải theo dõi. Worker xử lý settlement đủ điều kiện và tạo báo cáo ngày tự động theo timezone workspace. API dev/watch theo source app; sau khi sửa shared package, chạy lại `pnpm build:packages` hoặc khởi động lại dev command.

```sh
curl --fail http://127.0.0.1:3000/health
# {"status":"ok","service":"api"}
pnpm worker:check
```

`/health` chỉ kiểm tra API process, không phải readiness database. Để chạy bản compile:

```sh
pnpm build:backend
pnpm start:api
# Terminal khác nếu cần:
pnpm start:worker
```

## Thử dữ liệu thật — football-data.org

Đã có adapter `FootballDataProviderAdapter` và factory `football-data`. `.env.example` vẫn mặc định mock để chạy offline. Để chuyển nguồn thật, đăng ký key miễn phí tại <https://www.football-data.org/client/register> rồi cấu hình **chỉ trong `.env`**:

```dotenv
FOOTBALL_PROVIDER=football-data
FOOTBALL_DATA_API_KEY=<key-cua-ban>
```

Không đưa key vào iOS/Xcode, README hoặc Git. `.env` được ignore. Sau khi đổi cấu hình, khởi động lại API và worker:

```sh
pnpm build:backend
pnpm start:api
# Terminal khác:
pnpm start:worker
```

Kiểm tra read-only độc lập, không ghi database: `pnpm football:check`. Command in số giải/đội/trận Premier League, không in token hoặc raw upstream error. Có thể nhận RATE_LIMITED nếu đang dùng cùng key ở nhiều process.

Trong app: chọn workspace → tab Giải đấu → Đồng bộ ngay → theo dõi Premier League hoặc giải trong 12 giải thuộc gói miễn phí → chờ worker → tab Trận đấu. Nếu ngày đang chọn không có trận nguồn này, bấm **Đến ngày có trận football-data gần nhất**, hoặc chọn ngày bằng date picker. iOS hiển thị nguồn football-data.org và lưu ý độ trễ, không gọi provider trực tiếp.

Gói miễn phí có 10 request/phút và dữ liệu có độ trễ. Adapter dùng throttle 7 giây/request, cache catalog 6 giờ, teams 1 giờ, fixtures 60 giây; live/final dùng lại cùng response fixtures. Scheduler catalog 6 giờ, fixtures 30 phút, live/final 5 phút. Chạy một worker cho key miễn phí; nhiều replica dùng cùng key có thể gặp 429. iOS bấm đồng bộ enqueue job; response cache còn hạn có thể được dùng lại.

Adapter chọn các competition `TIER_ONE` (12 giải), hỗ trợ mùa hiện tại; season external ID là năm bắt đầu. Fixture có đối thủ TBD được bỏ qua thay vì tạo ID giả. Crest SVG có thể dùng shield fallback trên iOS. Thiếu key chỉ lấy được catalog công khai; teams/matches trả UNAUTHORIZED. `/sync/status` chỉ công bố provider ID, keyConfigured và delayed, không trả key.

Điểm `fullTime` chỉ dùng cho regulation khi trận FINISHED và duration=REGULAR. Nếu hiệp phụ/penalty, bắt buộc có `regularTime`; không đủ thì không tạo settlement job. Stale được xét theo từng fixture, không lấy timestamp của trận cũ nhất trong trang áp cho tất cả các trận. Settlement worker/API và UI đã có ở Bước 10.

Kết quả thử và file thay đổi: [docs/football-data-validation.md](docs/football-data-validation.md).

## Auth và workspace

Contract đầy đủ ở `docs/openapi.yaml`. Luồng sử dụng:

1. `POST /v1/auth/login` với email/password để nhận admin và token pair.
2. `POST /v1/workspaces` với bearer access token và `{ "name": "Workspace của tôi" }`. Caller trở thành owner.
3. Owner gọi `POST /v1/workspaces/:workspaceId/invitations` với email và role `admin`/`viewer`. Token mời trả về **một lần**, hết hạn sau 24 giờ; chia sẻ thủ công qua kênh riêng. Chưa gửi email.
4. Người được mời gọi `POST /v1/invitations/accept` với token, displayName và password. Với email mới, tạo account; với email đã có, bắt buộc password hiện tại, không đổi tên/password của account đó.
5. `GET /v1/me`, `GET /v1/workspaces`, `GET /v1/workspaces/:workspaceId` và `GET /v1/workspaces/:workspaceId/admins` chỉ trả dữ liệu workspace có membership.
6. Owner đổi `admin` ↔ `viewer` bằng `PATCH /v1/workspaces/:workspaceId/admins/:adminId/role` với `role`, `expectedVersion`. Owner được bảo vệ khỏi downgrade, chưa có transfer owner.

Access token opaque có hạn 15 phút; session/refresh có hạn cố định 30 ngày. Database chỉ giữ SHA-256 digests của token ngẫu nhiên 256-bit. `POST /v1/auth/refresh` đổi cả access/refresh token và vô hiệu access cũ. Refresh token dùng lại sẽ revoke cả session; client phải serialize refresh và lưu token mới trước request tiếp theo.

`POST /v1/auth/logout` revoke session hiện tại. `GET /v1/auth/sessions` liệt kê các session còn hiệu lực của chính caller; `DELETE /v1/auth/sessions/:sessionId` revoke thiết bị khác của cùng admin. Revoke có hiệu lực ngay với access và refresh.

Owner quản lý lời mời/role; admin và viewer không được thay membership. Shared policy cho phép owner/admin lock, settle, reopen và sửa dữ liệu nhạy cảm, chặn viewer. API quản lý trận/bảng tỷ số/lượt xu và mở/khóa nhận cược đã có từ Bước 6–9; settlement/reopen đã có ở Bước 10.

Auth errors dùng `code` ổn định; 401 cho thiếu/sai/hết hạn token, 403 thiếu role, 404 cho workspace/session không thuộc caller, 409 cho conflict. Response auth dùng `Cache-Control: no-store`; không log request body/token. Login/refresh/accept invitation giới hạn 10 request/phút/IP/process. Audit được ghi trong transaction cùng login, invitation, role change, refresh và revoke.

## iOS

Mở `apps/ios/ScorePrediction.xcodeproj`, scheme `ScorePrediction`. App có login, tạo/chọn workspace, năm tab Trận đấu/Giải đấu/Người chơi/Thống kê/Tài khoản và logout. Mời admin/đổi role hiện dùng API.

`AuthClient` dùng ephemeral URLSession. Token pair lưu chung một item Keychain với `WhenUnlockedThisDeviceOnly`, không dùng SwiftData/UserDefaults. Restore thử `/me`, refresh một lần khi access hết hạn rồi cập nhật Keychain. Lỗi mạng/server giữ session để có thể thử lại; refresh không hợp lệ xóa session cục bộ. Password chỉ giữ trong bộ nhớ form; xóa khi đăng nhập thành công. Shared requests serialize refresh để tránh token replay khi nhiều màn hình tải đồng thời.

Base URL nằm trong Xcode build setting `API_BASE_URL`, được đưa vào bundle qua `Config/*-Info.plist`:

- Debug trên Simulator: `API_BASE_URL=http://localhost:3000`.
- Debug trên iPhone thật: `API_DEVICE_BASE_URL=http://Mac-mini-cua-Tran.local:3000`. Đổi build setting này nếu chạy backend trên Mac khác (`scutil --get LocalHostName` để lấy tên). HTTP Debug chỉ cho loopback và host đã cấu hình này.
- Release: placeholder `https://localhost:3000`; cần đổi thành HTTPS backend thật trước khi dùng thiết bị/đóng gói. Chưa cấu hình deployment production.

Để test iPhone thật trong mạng nội bộ:

1. Mac và iPhone cùng mạng LAN/Wi-Fi (cắm USB chỉ để cài/chạy app).
2. Đặt `API_HOST=0.0.0.0` trong `.env`, khởi động Docker/PostgreSQL bằng `pnpm db:up`.
3. Chạy `pnpm start:api` và `pnpm start:worker` trong hai terminal riêng sau khi đã build backend; khởi động lại API nếu vừa đổi `.env`.
4. Mở Safari trên iPhone: `http://Mac-mini-cua-Tran.local:3000/health`, cần thấy `{"status":"ok","service":"api"}`. Nếu không phân giải tên, thử IP Mac (`ipconfig getifaddr en0`, hoặc interface đang dùng); kiểm tra hai máy cùng mạng, mạng không chặn thiết bị nội bộ và firewall cho phép Node nhận kết nối.
5. Trong Xcode chọn **Debug**, chọn iPhone, nhấn **Cmd+R** để cài cấu hình mới. Cho phép **Local Network/Mạng cục bộ** khi iOS hỏi. Nếu đã từ chối, bật lại trong Settings → Privacy & Security → Local Network → ScorePrediction.

Mac phải bật và API/worker/PostgreSQL phải chạy khi test theo cách này. Khi cần dùng app ngoài mạng này hoặc Mac tắt, triển khai backend/worker/PostgreSQL lên server và đổi URL sang HTTPS. Không cần deployment production để test nội bộ.

Đã có Settings để chọn Theo hệ thống / English / Tiếng Việt; đổi ngay khi app đang chạy, không cần restart hoặc build lại. Lựa chọn ngôn ngữ lưu cục bộ trong UserDefaults, còn token vẫn chỉ lưu Keychain. Tên admin/workspace do người dùng nhập được giữ nguyên. SwiftData đã nối cache đọc của leagues/teams/matches/detail/players theo account+workspace; mất mạng chỉ xem cache, không ghi offline.

## Quy trình localization

`packages/contracts/locales/en.json` và `vi.json` chứa cùng 245 key; bản dịch iOS tương ứng nằm trong `apps/ios/ScorePrediction/Resources/Localizable.xcstrings`. Enum/status API giữ code ổn định, gồm match/betting/bet/sync và role. `api-errors.json` ánh xạ API error code sang translation key; backend không trả câu UI đã dịch. Client đọc code và tự dịch. Request có Accept-Language Việt/Anh nhận cùng cấu trúc lỗi; tên dữ liệu do người dùng nhập không tự dịch.

Khi thêm/sửa bản dịch:

1. Sửa đầy đủ `en.json`, `vi.json` và hai locale trong String Catalog.
2. Nếu thêm error code, cập nhật schema trong `src/errors.ts` và `locales/api-errors.json`.
3. Chạy `pnpm i18n:generate` để tạo TypeScript/Swift keys; không sửa file generated trực tiếp.
4. Chạy `pnpm i18n:check`, `pnpm typecheck`, `pnpm test` và iOS tests.

Validator từ chối thiếu/thừa key, bản dịch rỗng, locale iOS chưa translated/khác giá trị, placeholder không khớp và generated keys cũ. `pnpm test`, `pnpm build:backend` chạy validator trước. `.github/workflows/checks.yml` cũng chạy validator trên push/PR, rồi kiểm tra backend và PostgreSQL integration trên Node 22. Chưa thực thi workflow trên GitHub trong phiên làm việc này.

LanguageManager dùng bundle en/vi riêng cho chuỗi, SwiftUI locale environment và Foundation FormatStyle cho ngày/số. Theo hệ thống dùng locale của thiết bị; chọn English dùng en_US, chọn Tiếng Việt dùng vi_VN; ngày/giờ trận và lọc ngày dùng timezone workspace; định dạng số/ngôn ngữ độc lập với timezone. Thông báo lỗi giữ key thay vì câu đã dịch, nên đổi ngôn ngữ vẫn cập nhật lỗi đang hiển thị. Settings có thể mở cả trước và sau đăng nhập. Workspace count và thời gian hết hạn phiên dùng formatter theo locale.

## Schema, contracts và cache (Bước 4)

- `id` là UUID server; iOS cache lưu cùng giá trị trong `serverId`. Membership vẫn giữ khóa ghép workspace/admin cho auth và có UUID riêng được migration điền cho bản ghi cũ.
- Các entity nghiệp vụ có workspaceId, version, createdAt/updatedAt, createdByAdminId/updatedByAdminId và deletedAt. Actor nullable cho import hệ thống hoặc dữ liệu cũ. AdminAccount là identity toàn server; Session dùng revokedAt, AuditEvent chỉ append qua repository, không có API sửa/xóa. Hai loại này có deletedAt=null trong DTO thay cho cơ chế xóa.
- Khóa ngoại ghép `(workspaceId, id)` ngăn liên kết chéo workspace; BetEntry → ScoreOdd còn có matchId để ngăn tham chiếu sang trận khác. Actor của entity nghiệp vụ tham chiếu Membership cùng workspace.
- `(workspaceId, provider, externalId)` unique cho league/team/match. Manual records cho phép cả provider/externalId null; provider records phải có cả hai. Soft delete không giải phóng external identity hoặc ô tỷ số đã có lịch sử.
- Tỷ số exact bắt buộc đủ hai điểm không âm; “Tỷ số khác” không có điểm và chỉ được có một ô trong mỗi trận. ScoreOdd/BetEntry lưu multiplier scaled integer với scale 100; payout và settlement dùng domain BigInt độc lập từ Bước 10.
- Coins/multiplier/snapshot/payout là PostgreSQL BigInt, wire JSON **chuỗi số thập phân** trong giới hạn Int64. Không gửi các trường này bằng JSON number. Confidence dùng số thực vì không phải tiền.
- Match giữ tên hai đội như snapshot và tham chiếu Team tùy chọn; external team IDs nằm ở Team. Regulation score tách biệt raw score và cờ extra time/penalty; worker lấy kết quả regulation và tự chốt khi đủ điều kiện. Trận mới mặc định betting locked.
- Repository nền tảng có actor/workspace guard, create/read match và compare-and-swap cho notes. Stale expectedVersion trả VERSION_CONFLICT với bản hiện tại và request đã gửi; writes ghi audit trong transaction. Routes nghiệp vụ đã được nối trong Bước 6–9.
- DTO serializers chọn field rõ ràng, không stringify raw Prisma record có BigInt hoặc auth secrets. CreateBetEntryInput nhận player/odd/coins/note và expectedOddVersion tùy chọn; iOS luôn gửi version ô đang xem. Snapshot, author và workspace do server quyết định.
- SwiftData có 13 concrete entity cache models và CachedScreenSnapshot cho offline UI, giữ typed DTO payload cùng serverId/workspace/version/tombstone. Cache dùng JSON encoder với null tường minh để khớp Zod DTO. Mapping bỏ qua version cũ, báo conflict nếu cùng version mà payload khác. Persistent store nằm trong Caches, tách URL theo account UUID, tắt CloudKit; `ServerCache.container(accountId:)` yêu cầu account, test dùng in-memory. Chưa có offline mutation queue hoặc sync tự động.

DB có CHECK constraints và partial index bổ sung bằng SQL (Prisma 6 không mô tả đầy đủ), nên giữ chúng trong migration và tránh thay thế bằng db push. Không bật PostgreSQL RLS ở bước này; cách ly ứng dụng dựa trên guards/repository và khóa ngoại. Tài khoản database của operator vẫn có quyền truy vấn trực tiếp.

Zod schemas nằm ở `packages/contracts/src/domain.ts`. `packages/contracts/fixtures/domain.json` là fixture tối thiểu dùng chung bởi Node tests và **test bundle** iOS; không được đưa vào app Release hoặc seed database. OpenAPI schemas được sinh từ Zod, tham chiếu recursive JSON được chuẩn hóa:

```sh
pnpm openapi:generate
pnpm exec prettier --write docs/openapi.yaml
pnpm openapi:check
```

Sau khi đổi schema/DTO, cập nhật fixture và Swift DTO/cache mapping rồi chạy unit/integration/iOS tests. OpenAPI check từ chối component lệch hoặc $ref không resolve; CI đã có gate này. Thông tin chi tiết và kết quả kiểm tra ở `docs/step-4-validation.md`.

## FootballDataProvider (Bước 5)

`packages/football-provider` có interface cho list competitions/seasons/teams/fixtures, live/final scores, team logos và last updated time. Các kiểu kết quả chuẩn hóa nằm ở `packages/domain/src/football.ts`; domain không import provider SDK, HTTP hoặc Prisma. Adapter map dữ liệu vendor vào shape chuẩn rồi gọi `normalizeProviderRecord`; response vendor không được đi qua interface này.

Worker `startWorker(log, { footballProvider })` nhận bất kỳ implementation nào của interface. Entry point chọn bằng `FOOTBALL_PROVIDER`, mặc định `mock`; đã có adapter football-data.org; API key chỉ nằm ở backend. Provider selector không biết sẽ làm startup fail bằng UNAVAILABLE, không âm thầm chuyển sang mock. Factory hỗ trợ registry các adapter bổ sung để thay implementation mà không sửa worker/domain/UI.

`MockFootballDataProvider` chỉ có 1 competition, 1 season, 2 team và 3 fixture cố định trong bộ nhớ. Provider không network hoặc tự ghi database. Từ Bước 6, worker có thể nhập fixture này qua sync có nhãn mock vào workspace theo dõi. Snapshot luôn có provider/source=mock, fetchedAt và lastUpdatedAt; mốc source cố định ở `2026-12-07T00:00:00.000Z`, không giả làm dữ liệu live thật. Logos hiện là null. Ví dụ finished có rawScore 3-2 sau hiệp phụ nhưng regulationScore 1-1; không dùng raw total làm tỷ số 90 phút. Finished có thể thiếu regulation score; caller phải xem regulationTimeComplete trước khi dùng kết quả. Chưa settle ở bước này.

Các query hỗ trợ filter competition/season/team, kickoff range from inclusive/to exclusive và pagination limit 1–100/cursor opaque. Season ID được scope theo competition. Unknown IDs cho kết quả rỗng. Page metadata.lastUpdatedAt là timestamp cũ nhất của các item được trả về (null nếu một item không biết thời gian); page rỗng dùng mốc dataset. getLastUpdatedTime trả mốc snapshot toàn dataset.

`ProviderRequestOptions` có AbortSignal và maxAgeMs tùy chọn. maxAgeMs kiểm tra độ mới của source timestamp, không phải fetchedAt; dữ liệu không rõ timestamp cũng bị từ chối khi yêu cầu freshness. AbortSignal đã abort được trả theo AbortError chuẩn của nền tảng. Query sai/config clock sai là validation/input error; dữ liệu trả về sai shape/provider/refs dùng INVALID_RESPONSE.

Typed provider errors gồm RATE_LIMITED (retryAfterMs), UNAUTHORIZED, TIMEOUT, STALE_DATA, INVALID_RESPONSE, UNAVAILABLE. Retryable được FixtureSyncService dùng cho retry/backoff/scheduler. Error không mang raw body, request URL hoặc API key. Mock nhận clock/dataset/failure factories tùy chọn để hỗ trợ kiểm tra trong tương lai.

Lệnh tùy chọn để người vận hành xem dữ liệu provider (lịch sử Bước 5 không chạy theo yêu cầu bỏ test):

```sh
pnpm worker:provider
```

Command build domain/provider/worker rồi in provider/source, capabilities, số lượng fixture và metadata. Nó không khởi động sync job hoặc ghi database. Bước 5 chỉ kiểm tra formatter/lint/typecheck/build theo yêu cầu lúc đó. Bước 6–9 đã chạy worker tests/integration/runtime; xem `docs/step-6-9-validation.md`.

## Dùng luồng mới sau đăng nhập (Bước 6–9)

Giữ API và worker chạy ở hai Terminal như hướng dẫn phía trên, rồi Run scheme `ScorePrediction` trong Xcode.

1. Tạo workspace nếu tài khoản chưa có; app tự lấy timezone thiết bị lúc tạo (API mặc định UTC nếu không gửi timezone).
2. Tab **Giải đấu** → **Đồng bộ ngay** → chờ worker → bấm sao để theo dõi **Mock Cup**. Lịch/đội/kết quả của giải được worker tải. Tên MOCK và cảnh báo dữ liệu cũ là có chủ đích.
3. Mock cố định có trận ngày 06/12 và 08/12/2026 UTC, không tự đổi sang hôm nay. Đổi ngày bằng date rail/date picker để xem. Không có dữ liệu bóng đá live thật.
4. Để nhập xu, tạo trận thủ công có giờ đá tương lai bằng nút **+** ở Trận đấu → mở chi tiết → **+** tạo bộ 0–0 đến 4–4 + Tỷ số khác (nhập multiplier) hoặc thêm ô thủ công.
5. **Mở nhận cược** → chọn ô tỷ số → tìm/tạo Player → nhập xu nguyên → **Lưu** hoặc **Lưu và nhập tiếp**. Một Player có nhiều lượt/ô trong cùng trận. Danh sách cuối chi tiết nhóm theo Player.
6. Sửa hệ số chỉ ảnh hưởng lượt mới. Ô đã có lượt luôn giữ lịch sử; tắt Active để ngừng nhận. Khi hai admin sửa cùng version, app hiển thị conflict hiện tại/bản vừa gửi; đóng rồi mở lại form để sửa bản mới.
7. Khóa nhận cược chặn lượt mới; owner/admin có thể sửa/xóa lượt đã có kèm cảnh báo/xác nhận. Viewer chỉ xem. Trận settled không cho sửa (dùng flow Mở lại để sửa kết quả khi đã chốt).
8. Đổi workspace trong Tài khoản, đổi vi/en trong Settings. Kéo để tải lại. Mất mạng đọc SwiftData cache; chưa có queue ghi offline.

API nghiệp vụ nằm dưới `/v1/workspaces/:workspaceId`. Các endpoint ghi mới cần `Idempotency-Key` UUID; update cần `expectedVersion`. Worker lập lịch mỗi phút, retry exponential/backoff và Retry-After, lưu error/deadLetter; `/sync/status` trả job state. Finished đủ điều kiện tạo settlement job và worker chốt đúng một lần; dữ liệu stale/thiếu regulation hoặc manual override không bị tự chốt.

Báo cáo file, lệnh chạy, kết quả và giới hạn: [docs/step-6-9-validation.md](docs/step-6-9-validation.md).

## Hoàn tất luồng vận hành — Bước 10–13

Trong chi tiết trận, owner/admin có thể:

1. Khóa nhận cược (có xác nhận), mở **Xem trước chốt trận**, chọn kết quả 90 phút từ API hoặc **Điều chỉnh thủ công** kèm lý do. Void dùng chính sách hoàn toàn bộ xu; không ghi là lost.
2. Xem tổng xu, payout từng Player, payout trước/sau, chênh lệch và lợi nhuận → xác nhận chốt. Server kiểm tra lại cả version trận và hash của bảng tỷ số/lượt xu. Nếu dữ liệu đổi sau preview, cần xem trước lại.
3. Khi đã chốt: **Mở lại để sửa kết quả** → nhập lý do/xác nhận → xem preview kết quả mới → chốt lại. Payout cũ giữ để đối chiếu; lượt về pending và trận giữ locked. Mở lại là manual override, worker không tự ghi đè/chốt lại.
4. Nhập bảng từ ảnh qua **+ → Nhập bảng tỷ số từ ảnh**. Vision nhận diện trên thiết bị; preview có raw text, confidence, pairing candidates và lỗi. Sửa các ô sai, bỏ dòng thừa, chọn merge/replace và xác nhận đã kiểm tra. Không ghi dữ liệu trước khi xác nhận; replace chỉ ngừng ô bị bỏ, không xóa lịch sử/snapshot cược.

Tab **Thống kê** có dashboard và leaderboard, lọc ngày/tuần/tháng/tất cả/giải theo timezone workspace. Tỷ lệ thắng có mẫu số; leaderboard cho chọn tiêu chí và số trận tối thiểu. Một trận Player có ít nhất một lượt thắng tính là một trận thắng; void/pending không vào mẫu số. Lợi nhuận gộp = tổng xu nhận − tổng payout, đồng thời hiển thị lợi nhuận đã chốt (loại xu pending) để không nhầm phần chưa đối soát.

**Tài khoản → Báo cáo**: chọn ngày/định dạng → tạo → chờ worker → tải và chia sẻ. XLSX có Summary, Matches, Bets, Player Settlement, Exposure, Sync Errors; CSV fallback gom sáu phần trong một file. Số nguyên vượt 15 chữ số được giữ dạng text để không mất độ chính xác trong Excel. Report là snapshot bất biến có checksum. Cùng snapshot không tạo report trùng; dữ liệu thay đổi có thể tạo bản mới.

Worker tự tạo một báo cáo cho ngày vừa kết thúc theo timezone workspace khi bắt đầu ngày mới (kiểm tra mỗi phút). Không ghi đè report cũ khi có kết quả cập nhật muộn; admin tạo lại cùng ngày để lưu snapshot mới. Job lỗi retry backoff tối đa 5 attempts, lease quá 10 phút được lấy lại. File và snapshot lưu trong PostgreSQL qua packages/db; iOS chỉ download/share.

Các API mới có prefix `/v1/workspaces/:workspaceId`:

```text
POST /matches/:id/settlement-preview
POST /matches/:id/settle
POST /matches/:id/reopen
POST /matches/:id/score-odds/import
GET  /dashboard
GET  /leaderboard
POST /reports/daily
GET  /reports
GET  /reports/:id/download[?format=csv]
```

Request ghi dùng Idempotency-Key UUID. Settlement cần expectedVersion + previewToken; OCR import cần expectedVersion + expectedGridRevision. Viewer chỉ xem/download. Payout dùng BigInt scale100, rounding của từng snapshot, mặc định halfUp; raw numerator/scale được lưu trong audit settlement. Payout vượt Int64 bị từ chối trước khi ghi.

Chi tiết kết quả kiểm tra và giới hạn: [docs/step-10-13-validation.md](docs/step-10-13-validation.md).

## Kiểm tra

```sh
pnpm i18n:check
pnpm openapi:check
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm test:integration
pnpm build:backend
```

`pnpm test` chạy unit tests; PostgreSQL suite được đánh dấu skipped ở command này. **Phải chạy thêm `pnpm test:integration`** để kiểm tra auth/database. Command đó dùng DATABASE_URL từ `.env`, chạy suite domain/auth/operations/lifecycle/worker trong các schema `domain_test_<uuid>`, `upgrade_test_<uuid>`, `auth_test_<uuid>`, `operations_test_<uuid>`, `lifecycle_test_<uuid>`, `worker_test_<uuid>` riêng. Các suite áp dụng migrations, kiểm tra nâng cấp auth và xóa đúng schema tạm sau kiểm tra; không reset public schema hoặc dữ liệu phát triển. Database user cần quyền tạo/xóa schema test. Không dùng production database để test.

Các package chưa có logic vẫn có build/typecheck/test command với `--passWithNoTests`; không tính chúng là unit test nghiệp vụ.

```sh
xcodebuild -project apps/ios/ScorePrediction.xcodeproj \
  -scheme ScorePrediction -configuration Debug \
  -destination 'platform=iOS Simulator,name=iPhone 17 Pro' \
  -derivedDataPath .build/ios -parallel-testing-enabled NO test
```

Dùng signing Simulator mặc định cho test Keychain; **không** truyền `CODE_SIGNING_ALLOWED=NO` khi chạy tests. Build thuần không chạy tests có thể dùng:

```sh
xcodebuild -project apps/ios/ScorePrediction.xcodeproj \
  -scheme ScorePrediction -configuration Release \
  -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' \
  -derivedDataPath .build/ios-release CODE_SIGNING_ALLOWED=NO build
```

Dừng database, giữ dữ liệu: `pnpm db:down`. Đã triển khai đến Bước 13 và adapter football-data.org. Offline mutation queue/audit viewer, hardening và full E2E theo Bước 14–16 chưa nằm trong phạm vi lần này.
