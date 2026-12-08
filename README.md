# Piano Primary

Website lớp học piano tiếng Nhật: tông giấy ấm, hồng phấn và rượu vang, font
Zen Maru Gothic + Cormorant Garamond. Nội dung quản lý bằng EmDash, chạy trên
Astro và Supabase.

## Stack

- **Astro 7** — `output: "server"`, adapter Node khi chạy local/Docker và
  adapter Vercel khi deploy.
- **EmDash 1.4** — admin tại `/_emdash/admin`, nội dung lưu trong PostgreSQL.
- **Supabase** — Postgres cho dữ liệu, Storage (S3 API) cho ảnh.
- **Upstash Redis** — session đăng nhập admin khi chạy trên Vercel.
- **Docker Compose** — tuỳ chọn cho môi trường dev local có PostgreSQL riêng.

## Yêu cầu

- Node.js **24.x** và pnpm **12.x**.
- Một project Supabase (Postgres + Storage).
- Upstash Redis nếu deploy Vercel.
- Docker Desktop nếu dùng `docker-compose.yml`.

## Cấu hình môi trường

```bash
cp .env.example .env
```

Điền các biến trong `.env`. Không commit `.env`; file này đã nằm trong
`.gitignore`.

| Biến | Bắt buộc | Ghi chú |
| --- | --- | --- |
| `DATABASE_URL` | ✅ | Supabase transaction pooler, user `postgres.<project-ref>`, cổng `6543`, kèm `?sslmode=require` |
| `EMDASH_ENCRYPTION_KEY` | ✅ | Giữ cố định; đổi key sẽ không đọc được secret đã mã hoá |
| `EMDASH_SITE_URL` | ✅ | Local: `http://localhost:4321`; Vercel: `https://<domain>` |
| `S3_ENDPOINT` | ✅ | `https://<project-ref>.supabase.co/storage/v1/s3` |
| `S3_BUCKET` | ✅ | `pianoblog` |
| `S3_REGION` | ✅ | Region của project, ví dụ `ap-southeast-2` |
| `S3_ACCESS_KEY_ID` | ✅ | S3 access key của Supabase Storage |
| `S3_SECRET_ACCESS_KEY` | ✅ | Secret key (chỉ hiện một lần khi tạo) |
| `S3_PUBLIC_URL` | ➖ | Chỉ đặt khi bucket public |
| `EMDASH_OAUTH_GOOGLE_CLIENT_ID` | ➖ | Nếu dùng đăng nhập Google |
| `EMDASH_OAUTH_GOOGLE_CLIENT_SECRET` | ➖ | |
| `UPSTASH_REDIS_REST_URL` | ✅ trên Vercel | Session admin; có thể dùng cặp `KV_REST_API_*` |
| `UPSTASH_REDIS_REST_TOKEN` | ✅ trên Vercel | |
| `CRON_SECRET` | ✅ trên Vercel | Bearer token cho `/api/cron` |

Tạo `CRON_SECRET`:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### Supabase Postgres

1. Tạo project tại [supabase.com](https://supabase.com).
2. **Project Settings → Database → Connection string → Transaction pooler**
   (cổng `6543`). URI có dạng:

   ```text
   postgresql://postgres.<project-ref>:<password>@<pooler-host>:6543/postgres
   ```

3. Dùng đúng host pooler dashboard hiển thị (`aws-0-...` hoặc `aws-1-...`).
   Với project region `ap-southeast-2`, host thường là
   `aws-0-ap-southeast-2.pooler.supabase.com`.
4. Thêm `?sslmode=require`. Nếu mật khẩu có ký tự đặc biệt (`@ # % / :`), phải
   URL-encode.

**CA của Supabase:** pooler dùng chứng chỉ tự ký *Supabase Root 2021 CA*.
Repo kèm `certs/supabase-root-2021-ca.crt`; `src/lib/supabase-ca.ts` nạp CA này
khi server khởi động, còn `scripts/supabase-ca.mjs` làm việc tương tự cho script
CLI. Nhờ vậy vẫn giữ xác thực TLS đầy đủ với `sslmode=require`. Không xoá file CA
hoặc module này.

Kết nối trực tiếp `db.<ref>.supabase.co:5432` chỉ dùng khi cần `pg_dump`/restore.
Nếu host này không kết nối được (IPv6 hoặc bị chặn), dùng session pooler
`...pooler.supabase.com:5432` với user `postgres.<ref>`.

### Supabase Storage

1. **Storage → New bucket** → tên `pianoblog`, để **private**.
2. **Storage → S3 access keys → New access key** → lưu Access key ID và Secret.
3. Điền `S3_ENDPOINT`, `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`,
   `S3_SECRET_ACCESS_KEY` vào `.env`.

EmDash đã bật `forcePathStyle`, đúng kiểu endpoint của Supabase. Bucket private
nên ảnh được phục vụ qua route `/_emdash/api/media/file/...`.

### Upstash Redis

Vercel không có đĩa lâu dài để Astro lưu session. Tạo Redis qua
**Vercel → Storage → Upstash Redis** (hoặc [upstash.com](https://upstash.com)),
nối cho cả Production và Preview. Code chấp nhận một trong hai cặp:

- `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN`
- `KV_REST_API_URL` + `KV_REST_API_TOKEN`

Thiếu cả hai khi build trên Vercel, `astro.config.mjs` sẽ dừng build với lỗi rõ
ràng — tránh deploy một site không đăng nhập được.

### Google OAuth

Thêm **Authorized redirect URI** trong Google Cloud Console:

```text
http://localhost:4321/_emdash/api/auth/oauth/google/callback
https://<domain>/_emdash/api/auth/oauth/google/callback
```

Site không bật tự đăng ký. Chỉ tài khoản đã có trong bảng `users` (hoặc email
khớp với user hiện có) mới đăng nhập được. Admin hiện tại dùng Google OAuth.

## Chạy local

`.env` mặc định trỏ thẳng lên Supabase online. `pnpm dev` chạy qua
`node --env-file-if-exists=.env`, nên cả `DATABASE_URL` lẫn `S3_*` có trong
`process.env` — EmDash đọc được khi khởi tạo runtime.

```bash
pnpm install
pnpm db:check     # kiểm tra kết nối DB + schema
pnpm dev          # http://localhost:4321
```

Mở:

- Website: <http://localhost:4321>
- Admin: <http://localhost:4321/_emdash/admin>

Nếu `.env` đặt `EMDASH_SITE_URL` là domain production, Google login local sẽ
redirect sang production. Khi dev local, override:

```bash
EMDASH_SITE_URL=http://localhost:4321 pnpm dev
```

Lần đầu chạy trên database trống, EmDash tự migrate và setup wizard sẽ tạo admin
+ nạp seed. Link dev-bypass (chỉ có trong `astro dev`) tạo nhanh dev admin:

```text
http://localhost:4321/_emdash/api/setup/dev-bypass?redirect=/_emdash/admin
```

Không dùng dev-bypass trên production.

### Đăng nhập bằng passkey

Tài khoản dev-bypass chưa có passkey. Nếu muốn dùng passkey:

1. Vào admin bằng dev-bypass hoặc Google.
2. **Settings → Security → Add Passkey → Register Passkey**.
3. Xác nhận bằng Windows Hello / Touch ID / PIN.
4. Đăng xuất rồi đăng nhập lại.

Passkey gắn với origin. Luôn dùng đúng `http://localhost:4321`, không đổi sang
`127.0.0.1` hoặc IP LAN.

## Docker (tuỳ chọn)

`docker-compose.yml` dựng Astro dev server + PostgreSQL 18. Cách này dùng
database **riêng trong container**, không phải Supabase:

```bash
docker compose up -d --build
docker compose logs -f app
```

- Website: <http://localhost:4321>
- PostgreSQL: cổng **5433** trên máy (tránh đụng PostgreSQL local ở 5432).
- Compose ghi đè `DATABASE_URL` sang database trong container.
- Nếu `.env` có `S3_ENDPOINT`/`S3_BUCKET`, container dùng Supabase Storage.
  Muốn dùng `./uploads`, bỏ hai biến này khỏi `.env` hoặc override trong
  `docker-compose.yml`.
- Sửa source trên máy được bind mount, server tự reload.

Các lệnh thường dùng:

```bash
docker compose logs -f app
docker compose exec app sh
docker compose restart app
docker compose down          # giữ database
docker compose down -v       # xoá database + volume node_modules
```

Sau khi thêm dependency: `docker compose build app && docker compose up -d`.

## PostgreSQL local (tuỳ chọn)

Nếu không muốn dùng Supabase khi dev:

```bash
pnpm db:setup
```

Script hỏi mật khẩu user `postgres`, tạo role `emdash`, database `piano_blog`, và
ghi `DATABASE_URL` vào `.env`. Lưu ý: thao tác này **ghi đè** URL Supabase đang
có.

## Deploy Vercel

```text
Vercel (Astro serverless) ──┬── Supabase Postgres   (nội dung, users, settings)
                            ├── Supabase Storage    (ảnh, file upload)
                            ├── Upstash Redis       (session đăng nhập admin)
                            └── /api/cron           (Vercel Cron mỗi ngày)
```

`astro.config.mjs` tự chọn adapter: có `VERCEL=1` thì dùng `@astrojs/vercel`,
còn lại dùng `@astrojs/node`.

### 1. Push code

Mọi thay đổi phải được commit và push lên GitHub trước khi deploy:

```bash
git add -A
git commit -m "Deploy to Vercel with Supabase"
git push origin main
```

Repo chỉ dùng pnpm (`pnpm-lock.yaml` + `packageManager`). Không commit
`package-lock.json`.

### 2. Cấu hình project trên Vercel

- Framework Preset: **Astro**
- Install Command: `pnpm install`
- Build Command: `pnpm build`
- **Output Directory: để trống** (adapter tạo `.vercel/output`; không đặt `dist`)
- Root Directory: thư mục repo
- Node.js Version: **24.x**
- Thêm toàn bộ biến môi trường ở bảng trên cho **Production và Preview**.
- `EMDASH_SITE_URL` phải có **trước lần build đầu tiên** vì được dùng cho URL
  OAuth và image remote patterns.

Sau khi đổi biến môi trường phải **Redeploy**.

### 3. Google OAuth trên production

Thêm redirect URI của domain thật:

```text
https://<domain>/_emdash/api/auth/oauth/google/callback
```

Tài khoản Google phải khớp với user đã có trong database. Nếu đăng nhập bằng
account khác, EmDash báo `Self-signup not allowed for this email domain`.

### 4. Cron

`vercel.json` gọi `/api/cron` mỗi ngày một lần. Route này kiểm tra
`Authorization: Bearer <CRON_SECRET>` rồi chạy `runScheduledTasks()`.

- Gói **Hobby** chỉ cho cron 1 lần/ngày (`0 0 * * *`).
- Gói **Pro** có thể đổi thành `*/5 * * * *` trong `vercel.json`.
- Vì cron chạy thưa, admin có thể hiện cảnh báo *"Scheduled publishing needs
  attention"* giữa hai lần chạy — bình thường trên Vercel.

### Checklist sau deploy

- [ ] `/` hiển thị nội dung, ảnh hero tải được.
- [ ] `/_emdash/admin` đăng nhập được bằng Google hoặc passkey.
- [ ] Session sống qua reload và cold start (Redis đã nối đúng).
- [ ] Upload media mới → file nằm trong bucket `pianoblog`.
- [ ] Sửa bài viết → lưu → trang public cập nhật.
- [ ] `/rss.xml`, `/sitemap.xml`, `/search` hoạt động.
- [ ] Cron có header trả 200; không có header trả 401.

## Chuyển nội dung giữa các môi trường

Dùng **site package** của EmDash: chứa schema, nội dung, settings, menus và
media; **không chứa users**, settings plugin (SMTP…) hay `_plugin_storage`
(inquiries).

**Export** (site nguồn):

```bash
pnpm dev
# Admin → Settings → Transfer → Export site
# hoặc:
npx emdash site export --url http://localhost:4321 --output site.emdash
```

**Import** (site đích, phải trống nội dung):

```bash
npx emdash site import site.emdash --url https://<domain> --analyze
npx emdash site import site.emdash --url https://<domain> \
  --plan <digest> --confirm
```

Hoặc upload file trong **Settings → Transfer → Import**.

### Export từ PostgreSQL Docker

Nếu nội dung nằm trong database container (cổng 5433), chạy dev server tạm trỏ
vào DB đó và dùng local storage để gói kèm ảnh trong `uploads/`:

```bash
PW=$(docker exec pianoblog-db-1 printenv POSTGRES_PASSWORD)
DATABASE_URL="postgresql://emdash:${PW}@localhost:5433/pianoblog" \
S3_ENDPOINT= S3_BUCKET= EMDASH_SITE_URL=http://localhost:4322 \
pnpm dev --port 4322
```

Ở terminal khác:

```bash
curl "http://localhost:4322/_emdash/api/setup/dev-bypass?token=1&content=0"
npx emdash site export --url http://localhost:4322 --token <token> \
  --output site.emdash
```

Site package không chứa users. Muốn giữ đăng nhập Google của admin cũ, chuyển
bản ghi tương ứng trong `users` và `oauth_accounts` sang DB đích; nếu không, tạo
admin mới trên site đích. Cấu hình lại SMTP và chuyển inquiries riêng nếu cần.

## Scripts

| Lệnh | Mô tả |
| --- | --- |
| `pnpm dev` | Astro dev server, nạp `.env` vào `process.env` |
| `pnpm build` | Build production |
| `pnpm start` | Chạy bản build Node local, nạp `.env` |
| `pnpm typecheck` | Kiểm tra Astro/TypeScript |
| `pnpm db:check` | Kiểm tra kết nối DB và schema hiện có |
| `pnpm db:setup` | Tạo role/database PostgreSQL local |
| `pnpm check:prod` | Kiểm tra DB, Redis, Storage bằng `.env.production` |
| `pnpm db:migrate-inquiries` | Chuyển inquiries cũ sang plugin storage |
| `pnpm email:google-token` | Lấy refresh token Gmail cho SMTP |

`pnpm check:prod` cần file `.env.production` (đã gitignore) chứa đúng bộ biến
sẽ đưa lên Vercel.

## Cấu trúc

```text
certs/                       CA của Supabase (không xoá)
plugins/piano-inquiries/     Plugin EmDash nhận form + trang admin inquiries
public/images/home/          Ảnh hero tĩnh
scripts/                     setup-db, check-db, check-prod-env, migrate…
seed/seed.json               Schema + nội dung mẫu
src/components/              Artwork, Media, PostCard, PageHeader, Breadcrumbs…
src/layouts/Base.astro       Header, footer, SEO, menu, font
src/lib/supabase-ca.ts       Nạp CA Supabase vào trust store
src/pages/                   Các route công khai + api/cron.ts
src/styles/global.css        Design tokens + giao diện
vercel.json                  Cron
.env.example                 Mẫu biến môi trường
```

### Collections

| Collection | Dùng cho | Trang |
| --- | --- | --- |
| `posts` | Bài blog | `/blog`, `/blog/[slug]`, `/category/[slug]` |
| `lessons` | Khoá học | `/`, `/lessons` |
| `faqs` | Câu hỏi thường gặp | `/faq` |
| `gallery` | Ảnh lớp học | `/gallery` |
| `schedule` | Thời khoá biểu | `/schedule` |

Taxonomy blog là `category` (お知らせ, イベント, リトミック, 発表会). Menu chính
và footer quản lý trong EmDash. Mỗi mục có trường `art` để chọn tông gradient
khi chưa có ảnh; ảnh thật (`featured_image` / `image`) sẽ thay thế gradient.

Ảnh hero trang chủ là file tĩnh `public/images/home/hero-main.webp` và
`hero-small.webp`, không phụ thuộc Media Library. Đổi ảnh chỉ cần thay file cùng
tên.

## Form liên hệ / học thử

`/trial` và `/contact` gửi POST tới plugin `piano-inquiries`
(`/_emdash/api/plugins/piano-inquiries/intake`). Dữ liệu lưu trong plugin
storage (`_plugin_storage`, plugin_id `piano-inquiries`).

Xem và xử lý đơn trong admin:

```text
http://localhost:4321/_emdash/admin/plugins/piano-inquiries/inquiries
```

Trang có số liệu tổng/mới/đã xử lý, bộ lọc và nút **Mark as processed** /
**Move back to new**. Giao diện khai báo bằng Block Kit trong
`plugins/piano-inquiries/src/plugin.js`.

Đơn cũ chuyển bằng `pnpm db:migrate-inquiries`; script chạy lại nhiều lần không
nhân đôi dữ liệu.

## Email / SMTP

Plugin [`emdash-smtp`](https://github.com/masonjames/emdash-smtp) cung cấp
generic SMTP, sendmail và nhiều provider (SES, Brevo, Mailgun, Postmark, Resend,
SendGrid, Zoho, Gmail…).

Cấu hình trong admin:

```text
http://localhost:4321/_emdash/admin/plugins/emdash-smtp/providers
```

1. Chọn provider, nhập thông tin xác thực → **Save Provider Settings**.
2. Bấm **Use … for delivery**.
3. Điền **Default From Email / From Name / Reply-To** → **Save Sender Settings**.
4. Dùng **Test delivery** hoặc **Settings → Email** để gửi thử.

### Gmail / Google Workspace

Provider **Google / Gmail** gửi qua Gmail API (scope `gmail.send`).

1. Google Cloud Console → bật **Gmail API**.
2. OAuth consent screen → thêm tài khoản làm **test user**.
3. Credentials → OAuth client ID → loại **Desktop app**.
4. Lấy refresh token:

   ```bash
   pnpm email:google-token -- --client-id <ID> --client-secret <SECRET>
   ```

5. Dán Client ID / Client secret / Refresh token vào provider trong admin.
6. Chọn **Use Google / Gmail for delivery**, đặt **Default From Email** đúng địa
   chỉ Gmail rồi lưu.

Lưu ý:

- OAuth app ở trạng thái **Testing** hết hạn refresh token sau 7 ngày. Publish
  app (hoặc **Internal** cho Workspace) để token dài hạn.
- Production cần cấu hình SMTP riêng; settings plugin không nằm trong site
  package.
- Client secret và refresh token do plugin lưu trong KV riêng; hãy bảo vệ quyền
  truy cập database.
- Có thể dùng **Generic SMTP** với `smtp.gmail.com`: cổng `465` (SSL/TLS) hoặc
  `587` (STARTTLS), password là App Password 16 ký tự.

## Ghi chú thiết kế

- Bảng màu: `#fdfaf7` (paper), `#f7e6e3` (blush), `#8e4f57` (wine),
  `#b26b72` (rose), `#2e2724` (ink).
- Hero, card, gallery dùng `Artwork` — gradient CSS + quầng sáng tròn khi chưa
  có ảnh.
- Responsive: container 1180px, breakpoint 899px / 599px; menu mobile có toggle.
- Font tải từ Google Fonts trong `src/layouts/Base.astro`.

## Chỉnh sửa trang dành cho người mới

Trong EmDash admin, mở **はじめての方へ** và chỉnh sửa bài có slug
`beginners`. Bạn có thể thay tiêu đề, ảnh đại diện, lời giới thiệu, chữ ký và
nút đăng ký học thử. Nút LINE dùng URL trong mục **LINE連絡先**. Với nội dung
lời chào, dùng một dòng trống để tách các đoạn;
sau khi chỉnh sửa, xuất bản để cập nhật trang `/beginners`.

Với cơ sở dữ liệu đã tồn tại nhưng chưa có mục này, đăng nhập EmDash CLI rồi
chạy `node scripts/setup-beginners-page.mjs http://localhost:4322` (thay URL
cho đúng môi trường). Script chỉ thêm các trường còn thiếu và không ghi đè
nội dung đã có. Seed chỉ tự áp dụng khi tạo cơ sở dữ liệu mới.

## Cấu hình liên kết LINE

Trong EmDash admin, mở **LINE連絡先**, chọn mục `contact` và nhập URL HTTPS của
tài khoản LINE vào trường **LINE公式アカウントのURL**, sau đó xuất bản. Nút LINE
trên trang khóa học chỉ hoạt động sau khi URL hợp lệ được cấu hình.
Với cơ sở dữ liệu khác chưa có mục này, chạy
`node scripts/setup-beginners-page.mjs http://localhost:4322 contact_settings`
với URL admin phù hợp; script không ghi đè nội dung hiện có.

## Chỉnh sửa trang Access

Trong EmDash admin, mở **アクセスページ**, chọn mục `access`, sửa nội dung rồi
xuất bản. Trường Google Maps nhận URL nhúng HTTPS bắt đầu bằng
`https://www.google.com/maps/embed`, không phải toàn bộ mã iframe.
Với cơ sở dữ liệu chưa có mục này, chạy
`node scripts/setup-beginners-page.mjs http://localhost:4322 access_page`
với URL admin phù hợp; script không ghi đè nội dung hiện có.

## Chỉnh sửa đặc điểm của lớp học

Trong EmDash admin, mở **教室の特長** để thêm hoặc sửa từng thẻ trên trang chủ.
Mỗi thẻ có tiêu đề, mô tả, ảnh và số thứ tự; chỉ thẻ đã xuất bản được hiển thị.
Để thêm collection vào cơ sở dữ liệu đã có, chạy
`node scripts/setup-beginners-page.mjs http://localhost:4322 school_features`
với URL phù hợp. Script không ghi đè các thẻ đã có.

## Xử lý sự cố

| Triệu chứng | Nguyên nhân / cách xử lý |
| --- | --- |
| `Self-signup not allowed for this email domain` | Google account chưa có trong `users` hoặc không khớp user đã liên kết. Dùng đúng tài khoản admin, hoặc mời/tạo user trước khi đăng nhập |
| `redirect_uri_mismatch` | Chưa thêm callback URI của domain vào Google Console |
| Vercel trả 404 cho mọi path, kể cả `/favicon.svg` | Deployment không có output: code chưa push, build lỗi, Output Directory bị đặt thành `dist`, hoặc thiếu env. Xem **Deployments → Build Logs** |
| `MISSING_S3_CONFIG` | App chạy mà thiếu `S3_ENDPOINT`/`S3_BUCKET` (thường do container Docker cũ). Chạy `pnpm dev` hoặc recreate container với `.env` hiện tại |
| `SELF_SIGNED_CERT_IN_CHAIN` | Thiếu CA Supabase. Kiểm tra `certs/supabase-root-2021-ca.crt` và `src/lib/supabase-ca.ts` |
| `password authentication failed for user "postgres"` | Sai mật khẩu DB. Reset trong Supabase → Project Settings → Database, cập nhật `DATABASE_URL` |
| Kết nối `db.<ref>.supabase.co:5432` timeout | Direct host có thể chỉ có IPv6 hoặc bị chặn. Dùng transaction pooler `...pooler.supabase.com:6543` |
| Build lỗi `Vercel needs a Redis session store` | Chưa thêm `UPSTASH_REDIS_REST_URL`/`TOKEN` (hoặc `KV_REST_API_*`) |
| Đăng nhập xong bị đá về login | Redis sai URL/token hoặc chưa nối đúng environment |
| Build lỗi `DATABASE_URL is required` | Chưa thêm biến, hoặc chỉ thêm cho Production mà build Preview đang chạy |
| Ảnh upload bị 404 / mất sau redeploy | `S3_ENDPOINT`/`S3_BUCKET` sai → app dùng storage local |
| Ảnh không được tối ưu | `EMDASH_SITE_URL` chưa đặt lúc build → redeploy |
| Ảnh trả 500 trên Vercel (`/_image` lỗi, trang hiện ảnh vỡ) | `sharp` không có trong function serverless. Với pnpm, `sharp` chỉ nằm trong virtual store nên Vercel không trace được. `sharp` phải là dependency trực tiếp trong `package.json` (đã có) → redeploy |
| Cron không chạy | `CRON_SECRET` khác giữa Vercel env và giá trị gọi; hoặc schedule không hợp lệ với gói Hobby |
| Supabase project bị pause | Gói free tự pause sau thời gian không hoạt động — mở dashboard để resume |

## Bảo mật

- Không commit `.env`, `.env.production` hay `.backups/`.
- Giữ `EMDASH_ENCRYPTION_KEY` ổn định và backup an toàn.
- Site không bật tự đăng ký; chỉ user đã có trong database mới đăng nhập được.
- Passkey gắn với origin; Google OAuth cần redirect URI đúng domain.
- Khi đổi key/domain, redeploy để build nhận giá trị mới.
