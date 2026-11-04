# Piano Primary 

Website lớp học piano (tiếng Nhật) dựng lại theo phong cách của site tham chiếu
`https://piano-blog.vaon.cloud/`: tông giấy ấm, hồng phấn và rượu vang, font
Zen Maru Gothic + Cormorant Garamond.

Stack:

- **Astro 7** (server-output, Node adapter)
- **EmDash CMS 1.3** — admin panel tại `/_emdash/admin`, nội dung lưu trong PostgreSQL
- **PostgreSQL 18**
- Ảnh: hỗ trợ ảnh thật từ Media Library; khi chưa có ảnh sẽ hiển thị artwork
  gradient dựng bằng CSS (giống ảnh placeholder của site gốc)

## Yêu cầu

- Node.js ≥ 22.23 (không cần nếu chạy bằng Docker)
- PostgreSQL đang chạy ở `localhost:5432` (không cần nếu chạy bằng Docker)

## Chạy bằng Docker (local)

`docker-compose.yml` dựng app Astro (chế độ dev, hot reload) cùng PostgreSQL 18.
Cách này không cần cài Node/PostgreSQL trên máy và bỏ qua bước `db:setup`.

Điều kiện: Docker Desktop đang chạy và file `.env` đã có `EMDASH_ENCRYPTION_KEY`
(xem mục 1.1 bên dưới). Compose đọc `.env`, rồi tự thay `DATABASE_URL` bằng địa
chỉ database trong container.

```bash
docker compose up -d --build
docker compose logs -f app
```

Khi log báo `astro ... ready`:

- Website: http://localhost:4321
- Admin: http://localhost:4321/_emdash/admin
- Lần đầu, mở dev-bypass để tạo schema và nạp nội dung mẫu:
  http://localhost:4321/_emdash/api/setup/dev-bypass?redirect=/_emdash/admin

PostgreSQL mở ở cổng **5433** trên máy vì cổng 5432 thường đã có PostgreSQL local.
Database lưu trong volume `pianoblog_pgdata`; ảnh upload vẫn nằm ở `./uploads`
nhờ bind mount. Sửa file trong thư mục dự án là server tự reload. Nếu Windows
không nhận thay đổi, đặt `CHOKIDAR_USEPOLLING: "true"` trong `docker-compose.yml`.

Các lệnh thường dùng:

```bash
docker compose logs -f app              # xem log
docker compose exec app sh              # vào container
docker compose restart app              # khởi động lại app
docker compose down                     # dừng, giữ database
docker compose down -v                  # dừng, xoá database + volume node_modules
```

Lưu ý:

- Database trong container là database mới, không phải database ở `localhost:5432`.
  Muốn chuyển dữ liệu đang có sang:
  ```bash
  pg_dump --no-owner --no-privileges "postgresql://postgres:postgresql@localhost:5432/pianoblog" > pianoblog.sql
  docker compose exec -T db psql -U emdash -d pianoblog < pianoblog.sql
  ```
- Sau khi thêm/bớt dependency, cập nhật lại volume `node_modules`:
  `docker compose build app` rồi `docker compose up -d`.
- Build ảnh production:
  `docker build --target prod --build-arg DATABASE_URL=postgresql://... -t pianoblog:prod .`
  EmDash nhúng chuỗi kết nối database vào bundle lúc build, nên mỗi môi trường
  cần build ảnh riêng và thông tin đăng nhập database sẽ nằm trong image.

## Cài đặt

```bash
npm install
```

### 1. Tạo database

Cách nhanh nhất:

```bash
npm run db:setup
```

Script sẽ hỏi mật khẩu user `postgres` (không hiện trên màn hình), sau đó:

- tạo role `emdash` với mật khẩu ngẫu nhiên
- tạo database `piano_blog`
- ghi `DATABASE_URL` vào `.env`

Nếu bạn đã có role/database riêng, chỉ cần sửa `DATABASE_URL` trong `.env`:

```env
DATABASE_URL=postgres://USER:PASSWORD@localhost:5432/piano_blog
```

Role cần quyền `CONNECT` trên database, `USAGE, CREATE` trên schema `public`,
và sở hữu các bảng do EmDash tạo.

Cấu hình hiện tại trên máy này dùng user `postgres` và database `pianoblog`.

### 1.1. Encryption key

EmDash cần `EMDASH_ENCRYPTION_KEY` đúng định dạng. Nếu chưa có:

```bash
npx emdash secrets generate
```

Copy giá trị `emdash_enc_v1_...` vào `.env`. Giữ key này cố định — mất key là
mất các secret đã mã hoá.

### 2. Chạy dev server

```bash
npm run dev
```

Mở:

- Website: http://localhost:4321
- Admin: http://localhost:4321/_emdash/admin

Lần chạy đầu tiên EmDash tự chạy migration và tạo schema từ seed. Nội dung mẫu
được áp khi hoàn tất setup wizard, hoặc mở link dev-bypass mà server in ra:

```text
http://localhost:4321/_emdash/api/setup/dev-bypass?redirect=/_emdash/admin
```

Sau đó kiểm tra 9 bài blog, 4 khoá học, 6 FAQ, 9 ảnh gallery và 6 dòng lịch học
đã xuất hiện trong admin. Nếu database đã có sẵn schema nhưng thiếu nội dung,
gọi lại link dev-bypass là đủ. Link này cũng đăng nhập sẵn một tài khoản dev
admin; khi triển khai thật, hãy tạo tài khoản và passkey qua setup wizard.

### 2.1. Đăng nhập admin bằng passkey

Tài khoản do dev-bypass tạo **chưa có passkey**, nên màn hình đăng nhập passkey sẽ
báo lỗi cho đến khi bạn đăng ký một passkey:

1. Mở link dev-bypass ở trên để vào admin.
2. Vào **Settings → Security → Add Passkey → Register Passkey**.
3. Xác nhận bằng Windows Hello / Touch ID / PIN.
4. Đăng xuất, sau đó đăng nhập lại bằng passkey.

Passkey gắn với đúng origin. Hãy luôn dùng `http://localhost:4321` (không đổi
sang `127.0.0.1` hay IP LAN) — passkey tạo ở origin này sẽ không dùng được ở
origin khác.

## Cấu trúc

```text
seed/seed.json            Schema + toàn bộ nội dung mẫu
src/layouts/Base.astro    Header, footer, SEO, menu, font
src/styles/global.css     Design tokens + toàn bộ giao diện
src/components/           Artwork, Media, PostCard, PageHeader, Breadcrumbs, Pagination
src/pages/                Các route công khai
plugins/piano-inquiries/  Plugin EmDash: nhận form + trang admin xem đơn
scripts/setup-db.mjs      Tạo role/database
scripts/migrate-inquiries.mjs  Chuyển đơn cũ từ piano_inquiries sang plugin
```

### Các collection trong CMS

| Collection | Dùng cho | Trang |
| --- | --- | --- |
| `posts` | Bài blog | `/blog`, `/blog/[slug]`, `/category/[slug]` |
| `lessons` | 4 khoá học | `/`, `/lessons` |
| `faqs` | Câu hỏi thường gặp | `/faq` |
| `gallery` | Ảnh lớp học | `/gallery` |
| `schedule` | Thời khoá biểu | `/schedule` |

Category của blog là taxonomy `category` gồm: お知らせ, イベント, リトミック, 発表会.
Menu chính và menu footer được quản lý trong EmDash (Menus).

Mỗi mục có trường `art` để chọn tông gradient khi chưa upload ảnh. Khi có ảnh
(`featured_image` / `image`), ảnh sẽ thay thế gradient và giữ nguyên tỉ lệ crop.

## Form liên hệ / học thử

`/trial` và `/contact` gửi POST tới plugin `piano-inquiries`
(`/_emdash/api/plugins/piano-inquiries/intake`). Dữ liệu lưu trong EmDash
plugin storage (`_plugin_storage`, plugin_id = `piano-inquiries`), không còn
bảng `piano_inquiries` riêng.

Xem và xử lý đơn trong admin:

```text
http://localhost:4321/_emdash/admin/plugins/piano-inquiries/inquiries
```

Trang này có số liệu tổng / mới / đã xử lý, bộ lọc, và nút **Mark as
processed** (hoặc **Move back to new**) cho từng đơn. Phần giao diện khai báo
bằng Block Kit trong `plugins/piano-inquiries/src/plugin.js`.

Đơn cũ đã được chuyển bằng `npm run db:migrate-inquiries`; script chạy lại
nhiều lần cũng không nhân đôi dữ liệu. Bảng `piano_inquiries` cũ vẫn được giữ
nguyên để đối chiếu, có thể xoá sau khi kiểm tra xong.

Không có email thông báo — muốn nhận mail, hãy cấu hình SMTP bên dưới rồi nối
vào route `intake`.

## Email / SMTP

Plugin email dùng [`emdash-smtp`](https://github.com/masonjames/emdash-smtp)
(bản `trusted`/native, đăng ký trong [astro.config.mjs](astro.config.mjs) bằng
`emdashSmtp()`). Plugin cung cấp generic SMTP, sendmail và nhiều nhà cung cấp
(SES, Brevo, Mailgun, Postmark, Resend, SendGrid, Zoho, Gmail…).

Cấu hình trong admin:

```text
http://localhost:4321/_emdash/admin/plugins/emdash-smtp/providers
```

1. Chọn provider, nhập thông tin xác thực → **Save Provider Settings**.
2. Bấm **Use … for delivery** để chọn provider đó làm tuyến gửi.
3. Điền **Default From Email / From Name / Reply-To** → **Save Sender Settings**.
4. Dùng form **Test delivery** trong trang này, hoặc **Settings → Email** để
   gửi mail thử.

### Gmail / Google Workspace

Provider **Google / Gmail** gửi qua Gmail API (scope `gmail.send`) và cần
`clientId`, `clientSecret`, `refreshToken`; `accessToken` để trống.

1. Google Cloud Console → bật **Gmail API**.
2. OAuth consent screen → thêm địa chỉ Gmail của bạn làm **test user**.
3. Credentials → Create credentials → OAuth client ID → loại **Desktop app**
   → lấy Client ID và Client secret.
4. Chạy script để lấy refresh token:

   ```bash
   npm run email:google-token -- --client-id <ID> --client-secret <SECRET>
   ```

   Mở URL in ra, đăng nhập, cấp quyền gửi mail. Script lắng nghe callback ở
   `127.0.0.1:4325` và in refresh token.
5. Trong Admin → SMTP Providers → **Browse every provider** → chọn
   **Google / Gmail**, dán Client ID / Client secret / Refresh token →
   **Save Provider Settings**.
6. Bấm **Use Google / Gmail for delivery**; đặt **Default From Email** đúng
   địa chỉ Gmail (hoặc alias đã verify) rồi **Save Sender Settings**.

Lưu ý:

- Ứng dụng OAuth ở trạng thái **Testing** sẽ hết hạn refresh token sau 7 ngày.
  Publish app (hoặc dùng **Internal** cho Workspace) để token dài hạn.
- Trong `astro dev`, EmDash tự chọn provider console (chỉ log ra terminal). Sau
  khi cấu hình xong, chọn provider `emdash-smtp` ở **Settings → Email**; nếu
  giao diện không có lựa chọn, gọi
  `PUT /_emdash/api/admin/hooks/exclusive/email:deliver` với
  `{ "pluginId": "emdash-smtp" }`.
- Client secret và refresh token do plugin lưu trong KV của nó (không mã hoá
  như `settings` khai báo `secret`), nên bảo vệ quyền truy cập database.
- Production cần cấu hình lại trên database của môi trường đó; đừng đặt mật
  khẩu SMTP trong `.env` trừ khi bạn tự viết code đọc biến môi trường.
- Cách thay thế nếu Workspace còn cho phép App Password: dùng **Generic SMTP**
  với `smtp.gmail.com`, port `465` (SSL/TLS) hoặc `587` (STARTTLS), username là
  địa chỉ Gmail, password là App Password 16 ký tự.

## Ghi chú thiết kế

- Bảng màu: `#fdfaf7` (paper), `#f7e6e3` (blush), `#8e4f57` (wine),
  `#b26b72` (rose), `#2e2724` (ink).
- Hero, card, gallery dùng `Artwork` — gradient CSS + quầng sáng tròn, mô phỏng
  đúng ảnh placeholder của site tham chiếu.
- Responsive: 1180px container, breakpoint 899px / 599px; menu mobile có toggle.
- Font tải từ Google Fonts trong `src/layouts/Base.astro`.

## Deploy

```bash
npm run build
npm start
```

Cần biến môi  ường: `DATABASE_URL`, `EMDASH_ENCRYPTION_KEY`, và thư mục
`uploads/` (hoặc cấu hình S3/R2 cho media). Đặt sau reverse proxy TLS thì khai
 
