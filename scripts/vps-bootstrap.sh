#!/usr/bin/env bash
# VoidLens 国内线路一键部署（Ubuntu 22.04+ / Debian 12+）
#
#   curl -fsSLO https://raw.githubusercontent.com/rchau8502/voidlens/main/scripts/vps-bootstrap.sh
#   sudo bash vps-bootstrap.sh cn.example.com
#
# 不带域名就只装 Docker + 起服务，nginx 那步自己配。
# 幂等：重复执行只会拉最新代码并重建镜像。
set -euo pipefail

DOMAIN="${1:-}"
REPO="${VOIDLENS_REPO:-https://github.com/rchau8502/voidlens.git}"
DIR="${VOIDLENS_DIR:-/opt/voidlens}"

log() { printf '\033[36m[vps]\033[0m %s\n' "$*"; }
die() { printf '\033[31m[vps] %s\033[0m\n' "$*" >&2; exit 1; }

[ "$(uname -s)" = "Linux" ] || die "只能在 Linux 上跑（本机是 $(uname -s)）"
[ "$(id -u)" -eq 0 ] || die "请用 sudo 运行"

if ! command -v docker >/dev/null 2>&1; then
  log "安装 Docker（官方脚本）"
  curl -fsSL https://get.docker.com | sh
else
  log "Docker 已存在：$(docker --version)"
fi
docker compose version >/dev/null 2>&1 || die "缺少 docker compose 插件（docker-compose-plugin）"

if [ -d "$DIR/.git" ]; then
  log "更新代码：$DIR"
  git -C "$DIR" pull --ff-only
else
  log "克隆到 $DIR"
  git clone "$REPO" "$DIR"
fi

log "构建并启动容器"
docker compose -f "$DIR/deploy/docker-compose.yml" up -d --build

log "等待 /api/health"
for i in $(seq 1 30); do
  if curl -fsS --max-time 3 http://127.0.0.1:3000/api/health >/tmp/voidlens-health.json 2>/dev/null; then
    cat /tmp/voidlens-health.json; echo
    break
  fi
  [ "$i" -eq 30 ] && die "30 次探测都没起来，看日志：docker logs voidlens"
  sleep 2
done

if [ -z "$DOMAIN" ]; then
  log "未指定域名，跳过 nginx。服务已在 127.0.0.1:3000"
  exit 0
fi

log "安装 nginx / certbot"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq nginx certbot python3-certbot-nginx >/dev/null

log "写入 nginx 配置：$DOMAIN"
sed "s/your-domain.com/$DOMAIN/g" "$DIR/deploy/nginx.voidlens.conf" > /etc/nginx/sites-available/voidlens
ln -sf /etc/nginx/sites-available/voidlens /etc/nginx/sites-enabled/voidlens
nginx -t
systemctl reload nginx

log "申请证书（需要域名已解析到本机）"
certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos --register-unsafely-without-email || \
  log "证书失败：先确认 $DOMAIN 的 A 记录指向本机，再手动跑 certbot --nginx -d $DOMAIN"

log "完成：https://$DOMAIN"
