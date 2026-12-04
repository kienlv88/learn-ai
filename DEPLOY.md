# Hướng dẫn Triển khai Learn AI lên VPS Ubuntu 24.04 LTS

> **Kiến trúc Production:** `Người dùng (HTTPS 443)` → `Nginx + SSL Let's Encrypt` → `Docker Container Learn AI (127.0.0.1:3000)` → `Supabase Cloud & Gemini AI`.

---

## Bước 1: Chuẩn bị VPS Ubuntu & Bảo mật cơ bản
Kết nối SSH vào VPS Ubuntu 24.04 của bạn và chạy:

```bash
# 1. Cập nhật hệ thống & cài đặt Docker, Nginx, Certbot, Fail2ban, PostgreSQL Client (cho backup)
sudo apt update && sudo apt upgrade -y
sudo apt install -y git curl ufw fail2ban nginx certbot python3-certbot-nginx postgresql-client

# Cài Docker chính thức
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER

# 2. Bật tường lửa UFW (chỉ mở SSH 22, HTTP 80, HTTPS 443 — ẩn cổng 3000)
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw --force enable

# 3. Bật Fail2ban chống dò mật khẩu SSH
sudo systemctl enable --now fail2ban
```
*(Đăng xuất SSH rồi đăng nhập lại để quyền `docker` có hiệu lực.)*

---

## Bước 2: Đưa mã nguồn lên VPS & Cấu hình `.env.production`
```bash
sudo mkdir -p /opt/learn-ai
sudo chown -R $USER:$USER /opt/learn-ai
git clone https://github.com/<TEN_GITHUB_CUA_BAN>/learn-ai.git /opt/learn-ai
cd /opt/learn-ai

# Tạo file biến môi trường production từ file mẫu
cp .env.example .env.production
nano .env.production
```
Điền đầy đủ các biến trong `.env.production`:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `GEMINI_API_KEY`
- `GRADING_ENGINE_SECRET`
- `NEXT_PUBLIC_APP_URL=https://learnai.yourdomain.com`
- `NEXT_PUBLIC_ALLOW_PUBLIC_SIGNUP=false` *(chỉ Giáo viên cấp tài khoản học sinh)*
- `SUPABASE_SERVICE_ROLE_KEY` *(khuyên dùng để cấp tài khoản học sinh không giới hạn)*

Bảo vệ file bí mật chỉ cho chủ sở hữu đọc:
```bash
chmod 600 .env.production
```

---

## Bước 3: Khởi chạy Learn AI bằng Docker (có tự động kiểm tra & Rollback)
```bash
chmod +x deploy/scripts/deploy-vps.sh deploy/scripts/backup-db.sh
./deploy/scripts/deploy-vps.sh
```
Kiểm tra trực tiếp trên VPS:
```bash
curl http://127.0.0.1:3000/api/health
```
Nếu trả về `"status":"ok"` là ứng dụng đã chạy hoàn hảo!

---

## Bước 4: Gắn Tên miền & Bật HTTPS (SSL miễn phí)
1. Trỏ bản ghi DNS **A Record** của tên miền (`learnai.yourdomain.com`) về **địa chỉ IP của VPS**.
2. Cài đặt cấu hình Nginx đã chuẩn bị sẵn:
```bash
sudo cp deploy/nginx-learnai.conf /etc/nginx/sites-available/learnai
sudo sed -i 's/learnai.yourdomain.com/TEN_MIEN_THAT_CUA_BAN/g' /etc/nginx/sites-available/learnai
sudo ln -sf /etc/nginx/sites-available/learnai /etc/nginx/sites-enabled/learnai
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx

# Cấp chứng chỉ SSL HTTPS tự động gia hạn
sudo certbot --nginx -d TEN_MIEN_THAT_CUA_BAN
```
3. Cập nhật **Supabase Dashboard → Authentication → URL Configuration**:
   - **Site URL:** `https://TEN_MIEN_THAT_CUA_BAN`
   - **Redirect URLs:** thêm `https://TEN_MIEN_THAT_CUA_BAN/**` và `https://TEN_MIEN_THAT_CUA_BAN/auth/callback`

---

## Bước 5: Bật Sao lưu Database tự động hằng đêm (2:00 sáng)
1. Lấy chuỗi kết nối PostgreSQL tại **Supabase Dashboard → Project Settings → Database → Connection string (URI)** và lưu vào `/root/.learnai-backup.env`:
```bash
sudo bash -c 'cat > /root/.learnai-backup.env <<EOF
SUPABASE_DB_URL="postgresql://postgres:<MAT_KHAU_DB>@db.<PROJECT_REF>.supabase.co:5432/postgres"
EOF'
sudo chmod 600 /root/.learnai-backup.env
```
2. Chạy thử backup lần đầu:
```bash
sudo /opt/learn-ai/deploy/scripts/backup-db.sh
ls -lh /var/backups/learn-ai/
```
3. Đặt lịch chạy tự động 2:00 sáng mỗi ngày (tự giữ 14 ngày gần nhất):
```bash
(sudo crontab -l 2>/dev/null; echo "0 2 * * * /opt/learn-ai/deploy/scripts/backup-db.sh >> /var/log/learnai-backup.log 2>&1") | sudo crontab -
```

---

## Nâng cấp phiên bản mới & Khôi phục khi lỗi
Mỗi khi bạn cập nhật code mới trên GitHub, chỉ cần SSH vào VPS chạy 2 lệnh:
```bash
cd /opt/learn-ai
git pull origin main
./deploy/scripts/deploy-vps.sh
```
> Script `deploy-vps.sh` sẽ tự gắn thẻ bản cũ `learn-ai:previous`, build bản mới và kiểm tra `/api/health`. Nếu bản mới bị lỗi, hệ thống sẽ **tự động rollback về bản cũ ngay lập tức** mà không làm gián đoạn lớp học.
