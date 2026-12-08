# Bước 1 — Kết quả triển khai và kiểm tra

Ngày kiểm tra: 07/12/2026 (Asia/Ho_Chi_Minh).

## Phạm vi đã thực hiện

- Tạo pnpm monorepo: API, worker, sáu shared packages, infra và docs.
- Chuyển nguyên hai thư mục `ScorePrediction.xcodeproj` và `ScorePrediction` vào `apps/ios`. Không sửa nội dung iOS; checksum cả 11 file trước/sau giống nhau. Các file project, source Swift và toàn bộ assets cũng khớp byte với Git HEAD gốc.
- Giữ nguyên cả hai tài liệu yêu cầu ở root. Chưa triển khai bất kỳ bước nghiệp vụ tiếp theo nào.
- Tạo Fastify health endpoint, Zod health contract, config validation, worker lifecycle/smoke command, OpenAPI skeleton.
- Tạo Prisma PostgreSQL datasource và migration bootstrap không tạo bảng nghiệp vụ. Chưa generate Prisma Client vì chưa có business model.
- Tạo `.env` cục bộ từ `.env.example`; `.env` được Git ignore.

## Môi trường

Node có sẵn trong runtime Codex là v24.22.1, pnpm 11.25.0; đã thêm đường dẫn runtime vào PATH của các shell kiểm tra. Không cài Node toàn cục. Project yêu cầu Node >=22.13.0 để phù hợp pnpm 11. Chưa chạy bộ kiểm tra bằng Node 22 trực tiếp.

Xcode 26.6 (17F113), project gốc có deployment target iOS 26.5, được giữ nguyên. Docker Desktop 4.101.0 đã được cài tại `/Applications/Docker.app`; Docker Engine 29.10.1 và Compose v5.8.1 đang hoạt động. CLI dùng `~/.docker/bin` (symlinks trỏ tới app trong Applications), PATH đã được thêm vào `~/.zprofile`.

## Lệnh và kết quả

| Lệnh                                                                       | Kết quả                                                                                         |
| -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Đọc toàn bộ `spec_ScorePrediction_enhanced.md`, `codex_vibe_code_flow.md`  | Đã đọc, dùng thứ tự bước của flow                                                               |
| `pnpm install`                                                             | Pass; tạo lockfile, cài toàn bộ 9 workspace projects, gồm root                                  |
| `pnpm format`                                                              | Pass; không định dạng lại iOS hoặc hai tài liệu yêu cầu                                         |
| `pnpm format:check`                                                        | Pass                                                                                            |
| `pnpm lint`                                                                | Pass                                                                                            |
| `pnpm typecheck`                                                           | Pass cho cả 8 Node apps/packages                                                                |
| `pnpm test`                                                                | Pass: 9 tests (API: 1, worker: 1, config: 7)                                                    |
| Test command của các package chưa có logic                                 | Exit 0 với “No test files”, không xem là có unit test nghiệp vụ                                 |
| `pnpm build:backend`                                                       | Pass; ESM và declarations của 8 apps/packages được build                                        |
| `pnpm db:validate`                                                         | Pass, Prisma schema hợp lệ                                                                      |
| `pnpm db:up`                                                               | Pass; PostgreSQL `scoreprediction-postgres-1` healthy, bind `127.0.0.1:5432`                    |
| `pnpm db:migrate`                                                          | Pass; áp dụng `20261207000000_bootstrap`. Chạy lại trả `No pending migrations to apply`         |
| `pnpm worker:check`                                                        | Pass ngoài sandbox: `worker.started` với 0 jobs, `worker.stopped`, exit 0                       |
| `pnpm start:api`                                                           | Pass ngoài sandbox, listen `127.0.0.1:3000`                                                     |
| `curl --fail --silent --show-error --include http://127.0.0.1:3000/health` | HTTP 200, JSON `{"status":"ok","service":"api"}`                                                |
| `xcodebuild -list -project apps/ios/ScorePrediction.xcodeproj`             | Pass; nhận target/scheme ScorePrediction, Debug/Release                                         |
| Xcode Debug Simulator build, command bên dưới                              | `BUILD SUCCEEDED`, exit 0 ngoài sandbox                                                         |
| Ruby YAML parse Compose và OpenAPI                                         | Pass; đã kiểm tra thêm Compose thực tế bằng `docker compose ... config --quiet` và `pnpm db:up` |
| Kiểm tra OpenAPI skeleton                                                  | Chỉ khai báo endpoint `/health` và response 200 đã triển khai                                   |
| Checksum iOS và so sánh Git HEAD                                           | Pass, không thay đổi source/assets/project contents                                             |
| `git diff --check`                                                         | Pass                                                                                            |

```sh
xcodebuild -project apps/ios/ScorePrediction.xcodeproj \
  -scheme ScorePrediction -configuration Debug \
  -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' \
  -derivedDataPath .build/ios CODE_SIGNING_ALLOWED=NO build
```

Các lần chạy đầu trong sandbox bị chặn: npm registry DNS (`ENOTFOUND`), Xcode compiler plugin (`sandbox_apply: Operation not permitted`), tsx IPC socket và API bind (`EPERM`), curl không truy cập được server bên ngoài sandbox. Sau khi được cấp quyền, install, Xcode build, worker và HTTP check đều pass. Ở lần kiểm tra đầu, migration chưa chạy được khi chưa có PostgreSQL. Sau khi cài Docker và khởi động database, migration đã pass; không cần sửa schema hoặc migration SQL.

Xcode có một warning không chặn build: `Metadata extraction skipped. No AppIntents.framework dependency found.` Chưa kiểm tra UI bằng thao tác trong cửa sổ Xcode hoặc chạy app trên Simulator; đã xác nhận Xcode đọc project và compile được. Chưa kiểm tra device signing/Release.

API kiểm tra đã được dừng sau khi nhận response; worker smoke check tự thoát. PostgreSQL hiện đang chạy healthy, được giữ hoạt động để tiếp tục phát triển. Named volume `scoreprediction_postgres_data` lưu dữ liệu. Public schema chỉ có `_prisma_migrations`, chưa có bảng nghiệp vụ.

## Kiểm tra Docker/PostgreSQL bổ sung

Đã hoàn tất phần hạ tầng còn thiếu của Bước 1, vẫn trong ngày 07/12/2026:

| Kiểm tra                                                                    | Kết quả                                            |
| --------------------------------------------------------------------------- | -------------------------------------------------- |
| Docker Desktop CLI status                                                   | `running`                                          |
| `docker info`                                                               | Docker Engine 29.10.1, Docker Desktop, aarch64     |
| `docker compose version`                                                    | v5.8.1                                             |
| `docker compose --env-file .env -f infra/docker-compose.yml config --quiet` | Pass                                               |
| `pnpm db:up`                                                                | Exit 0, container healthy                          |
| `pnpm db:migrate`                                                           | Exit 0, bootstrap được áp dụng                     |
| `pnpm db:migrate` lần hai                                                   | Exit 0, không còn migration pending                |
| `docker compose --env-file .env -f infra/docker-compose.yml ps`             | PostgreSQL healthy; chỉ publish localhost:5432     |
| Truy vấn `_prisma_migrations` bằng psql trong container                     | Một migration bootstrap, finished, không rollback  |
| Truy vấn danh sách public tables                                            | Chỉ `_prisma_migrations`, không tạo bảng nghiệp vụ |

Homebrew cask đã tải bộ cài nhưng không hoàn tất vì cố ghi `/usr/local/bin`, yêu cầu quyền quản trị. Cuối cùng đã cài trực tiếp từ Docker.dmg chính thức bằng cách chép Docker.app vào Applications, mở ứng dụng và dùng CLI trong thư mục người dùng. Bộ cài đã được unmount sau khi cài xong. Không cần thay đổi Docker Compose, Prisma schema, migration SQL hoặc code ứng dụng.

Đã sửa symlinks CLI/plugin do lần mở đầu trỏ tới thư mục AppTranslocation tạm, chuyển sang `/Applications/Docker.app`. Shell mới nhận Docker qua `~/.zprofile`; terminal đang mở có thể dùng `export PATH="$HOME/.docker/bin:$PATH"`.

## Việc còn lại và bước tiếp theo

Không còn lỗi chặn phần kiểm tra PostgreSQL/migration của Bước 1. Đã cập nhật README và báo cáo này; không thay đổi source iOS/backend và không triển khai Bước 2.

Chỉ triển khai Bước 2 (auth, workspace, phân quyền) khi có yêu cầu mới. Khi cần dừng PostgreSQL mà giữ dữ liệu, chạy `pnpm db:down`.

## Danh sách file mới

```text
.env.example
.gitignore
.node-version
.npmrc
.prettierignore
.prettierrc.json
README.md
apps/api/package.json
apps/api/src/app.ts
apps/api/src/index.ts
apps/api/test/health.test.ts
apps/api/tsconfig.build.json
apps/api/tsconfig.json
apps/ios/README.md
apps/worker/package.json
apps/worker/src/index.ts
apps/worker/src/worker.ts
apps/worker/test/worker.test.ts
apps/worker/tsconfig.build.json
apps/worker/tsconfig.json
docs/architecture.md
docs/openapi.yaml
docs/step-1-validation.md
eslint.config.mjs
infra/docker-compose.yml
package.json
packages/config/package.json
packages/config/src/index.ts
packages/config/test/config.test.ts
packages/config/tsconfig.build.json
packages/config/tsconfig.json
packages/contracts/package.json
packages/contracts/src/index.ts
packages/contracts/tsconfig.build.json
packages/contracts/tsconfig.json
packages/db/package.json
packages/db/prisma/migrations/20261207000000_bootstrap/migration.sql
packages/db/prisma/migrations/migration_lock.toml
packages/db/prisma/schema.prisma
packages/db/src/index.ts
packages/db/tsconfig.build.json
packages/db/tsconfig.json
packages/domain/package.json
packages/domain/src/index.ts
packages/domain/tsconfig.build.json
packages/domain/tsconfig.json
packages/football-provider/package.json
packages/football-provider/src/index.ts
packages/football-provider/tsconfig.build.json
packages/football-provider/tsconfig.json
packages/report/package.json
packages/report/src/index.ts
packages/report/tsconfig.build.json
packages/report/tsconfig.json
pnpm-lock.yaml
pnpm-workspace.yaml
tsconfig.base.json
```

Các file iOS được di chuyển theo nguyên thư mục từ root vào `apps/ios`, không đổi nội dung. Hai tài liệu yêu cầu ở root vốn chưa được Git track trước khi thực hiện và vẫn được giữ nguyên; chúng không phải file do bước này tạo ra. `.env` cục bộ, `node_modules`, `dist` và `.build` được ignore.
