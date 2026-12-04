#!/usr/bin/env bash
# ==========================================================
# Learn AI — One-Command Ubuntu 24.04 VPS Auto-Installer
# Usage:
#   With domain + free HTTPS SSL:
#     sudo bash deploy/scripts/setup-ubuntu-vps.sh learnai.yourdomain.com admin@yourdomain.com
#   With raw VPS IP (HTTP only, upgrade to domain/HTTPS later):
#     sudo bash deploy/scripts/setup-ubuntu-vps.sh 103.x.x.x
# ==========================================================

set -euo pipefail

DOMAIN_OR_IP="${1:-}"
SSL_EMAIL="${2:-}"
APP_DIR="$(cd "$(dirname "$0")/../.." && pwd)"

if [[ -z "$DOMAIN_OR_IP" ]]; then
  echo "Cach dung:"
  echo "  Co ten mien (tu dong cai HTTPS): sudo bash deploy/scripts/setup-ubuntu-vps.sh learnai.yourdomain.com email@yourdomain.com"
  echo "  Chi dung IP VPS (tam thoi HTTP): sudo bash deploy/scripts/setup-ubuntu-vps.sh 103.x.x.x"
  exit 1
fi

if [[ "$EUID" -ne 0 ]]; then
  echo "Vui long chay script bang quyen root (sudo bash ...)."
  exit 1
fi

cd "$APP_DIR"

if [[ ! -f ".env.production" ]]; then
  echo "LOI: Chua co file .env.production trong $APP_DIR"
  echo "Hay chay prepare-vps-env.ps1 tren may tinh cua ban roi copy .env.production len VPS truoc."
  exit 1
fi

chmod 600 .env.production

echo "==> [1/6] Tao 2GB Swap (tranh thieu RAM khi build tren VPS 2GB)..."
if ! swapon --show | grep -q "/swapfile"; then
  if [[ ! -f /swapfile ]]; then
    fallocate -l 2G /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=2048
    chmod 600 /swapfile
    mkswap /swapfile
  fi
  swapon /swapfile
  grep -q "/swapfile" /etc/fstab || echo "/swapfile none swap sw 0 0" >> /etc/fstab
fi

echo "==> [2/6] Cai dat goi he thong (Nginx, Certbot, UFW, Fail2ban, PostgreSQL Client)..."
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y git curl ufw fail2ban nginx certbot python3-certbot-nginx postgresql-client

echo "==> [3/6] Cai dat Docker..."
if ! command -v docker >/dev/null 2>&1; then
  curl -fsSL https://get.docker.com | sh
fi
systemctl enable --now docker

echo "==> [4/6] Bat tuong lua UFW & Fail2ban..."
ufw allow OpenSSH
ufw allow 'Nginx Full'
ufw --force enable
systemctl enable --now fail2ban

echo "==> [5/6] Build va khoi chay Learn AI bang Docker (tu dong kiem tra /api/health)..."
chmod +x deploy/scripts/deploy-vps.sh deploy/scripts/backup-db.sh
./deploy/scripts/deploy-vps.sh

echo "==> [6/6] Cau hinh Nginx cho $DOMAIN_OR_IP..."
cp deploy/nginx-learnai.conf /etc/nginx/sites-available/learnai
sed -i "s/learnai.yourdomain.com/${DOMAIN_OR_IP}/g" /etc/nginx/sites-available/learnai
ln -sf /etc/nginx/sites-available/learnai /etc/nginx/sites-enabled/learnai
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl enable --now nginx
systemctl reload nginx

# Detect if DOMAIN_OR_IP is a domain name (not raw IPv4) and email was supplied -> auto issue SSL
if [[ -n "$SSL_EMAIL" && ! "$DOMAIN_OR_IP" =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  echo "==> Dang cap chung chi SSL HTTPS mien phi qua Let's Encrypt cho $DOMAIN_OR_IP..."
  certbot --nginx -d "$DOMAIN_OR_IP" --non-interactive --agree-tos -m "$SSL_EMAIL" --redirect
  FINAL_URL="https://${DOMAIN_OR_IP}"
else
  FINAL_URL="http://${DOMAIN_OR_IP}"
fi

echo ""
echo "=========================================================="
echo " HOAN TAT TRIEN KHAI LEARN AI LEN VPS!"
echo " Truy cap ngay tai: ${FINAL_URL}"
echo " Kiem tra suc khoe: ${FINAL_URL}/api/health"
echo ""
echo " NHO CAP NHAT SUPABASE AUTH -> URL CONFIGURATION:"
echo "   Site URL:      ${FINAL_URL}"
echo "   Redirect URLs: ${FINAL_URL}/**"
echo "=========================================================="
