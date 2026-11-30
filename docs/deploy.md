# 部署指南（永久地址）

目标形态：**国内外都要能快**。所以是「一个域名 + 两条线路」，不是二选一。

```
                    ┌─ 境外访客 ─→ Vercel（免费、push 即部署、全球 CDN）
voidlens.example.com ┤
                    └─ 境内访客 ─→ 香港/新加坡 VPS（Docker + nginx + 证书）
```

DNS 用支持「分线路解析」的服务（腾讯 DNSPod、阿里云 DNS、Cloudflare 的 Geo steering）：

| 记录 | 线路 | 值 |
| --- | --- | --- |
| `A @` | 默认/境外 | Vercel 给的 `76.76.21.21`（或 CNAME `cname.vercel-dns.com`） |
| `A @` | 境内 | VPS 公网 IP |
| `CNAME www` | 全部 | Vercel |

**备案提醒**：大陆机房的服务器绑定域名必须 ICP 备案（2–3 周）。香港/新加坡不需要备案，国内直连延迟约 30–60ms，是「不备案又想要国内速度」的现实解。

下面三节是三条线路各自的细节；两条都上时按「方案一 + 方案二」各做一遍。

| 方案 | 适合 | 国内访问 | 成本 | 自动化 |
| --- | --- | --- | --- | --- |
| Vercel | 境外线路、先跑起来 | 一般（免费区在美国） | 0 | push 即部署 |
| VPS（Docker + nginx） | 境内线路 | 好（香港/新加坡） | ~¥30–60/月 | GitHub Actions 或一键脚本 |
| Cloudflare Workers | 想蹭免费 CDN | 一般 | 0 | 需适配层，未验证 |

> 临时链接（`cloudflared tunnel --url http://localhost:3000`）只能应急：进程一停地址就失效，每次启动地址都变。上线前必须换成下面三种之一。

## 方案一：Vercel（最快）

1. Vercel → Add New → Project → 选 `rchau8502/voidlens`
2. **Root Directory** 填 `apps/web`，勾上 “Include files outside the Root Directory in the Build Step”（monorepo 必需）
3. Framework 自动识别 Next.js；Install Command 保持默认（会在仓库根跑 `npm ci`）
4. 环境变量：无
5. Deploy。之后每次 push main 自动部署

注意：`next.config.ts` 里的 `output: 'standalone'` 对 Vercel 无影响；`apps/web/data/*.json` 是随仓库提交的，会被一起打包。

## 方案二：VPS（境内线路）

一台 1 核 1G 的 Ubuntu 22.04+（香港/新加坡延迟最低）。**一键脚本**（幂等，重复跑只更新代码）：

```bash
# 本地把脚本推到服务器，或直接在服务器上：
curl -fsSLO https://raw.githubusercontent.com/rchau8502/voidlens/main/scripts/vps-bootstrap.sh
sudo bash vps-bootstrap.sh cn.example.com      # 不带域名就只起服务，不配 nginx
```

脚本做四件事：装 Docker（缺才装）→ 克隆/更新到 `/opt/voidlens` → `docker compose up -d --build` → 轮询 `/api/health`；给了域名就再装 nginx、申请 certbot 证书。

手动等价命令：

```bash
git clone git@github.com:rchau8502/voidlens.git /opt/voidlens && cd /opt/voidlens
docker compose -f deploy/docker-compose.yml up -d --build
docker logs -f voidlens            # 看启动
curl -s localhost:3000/api/health  # {"ok":true,"items":3893,"relics":772,...}
```

nginx 配置在 `deploy/nginx.voidlens.conf`（含 gzip、静态长缓存、反向代理），直接改域名用：

```bash
sudo cp deploy/nginx.voidlens.conf /etc/nginx/sites-available/voidlens
sudo ln -s /etc/nginx/sites-available/voidlens /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d your-domain.com     # 免费证书
```

**push 自动部署**：`.github/workflows/deploy-vps.yml` 已就绪，配好这四个 secrets 即可（Settings → Secrets → Actions）：

| Secret | 值 |
| --- | --- |
| `VPS_HOST` | 服务器 IP |
| `VPS_USER` | 登录用户（需在 docker 组） |
| `VPS_SSH_KEY` | 私钥全文 |
| `VPS_PATH` | `/opt/voidlens` |

没配 secrets 时这个工作流只打一条 notice，不会把 CI 变红。

不想用 Docker 的话，systemd 直接跑 standalone 产物：

```ini
# /etc/systemd/system/voidlens.service
[Unit]
Description=VoidLens
After=network.target

[Service]
WorkingDirectory=/opt/voidlens/apps/web
ExecStart=/usr/bin/node server.js
Environment=NODE_ENV=production PORT=3000 HOSTNAME=127.0.0.1
Restart=always
User=voidlens

[Install]
WantedBy=multi-user.target
```

> 用 systemd 时，先把 `apps/web/.next/standalone/` 整个目录放到 `/opt/voidlens`，再把 `.next/static` 拷到 `/opt/voidlens/apps/web/.next/static`（standalone 不含静态资源）。

## 方案三：Cloudflare Workers（未验证，先别用）

需要 `@opennextjs/cloudflare` 适配层。本项目的 API 路由在运行时用 `node:fs` 读 `data/*.json`，必须开 `nodejs_compat` 且确认 fs 可用；没有实测过，所以不作为首发方案。

## 部署后逐项检查

```bash
BASE=https://your-domain.com
curl -s -o /dev/null -w "%{http_code}\n" $BASE/                 # 200
curl -s -o /dev/null -w "%{http_code}\n" $BASE/relics           # 200
curl -s $BASE/api/relics | head -c 40                          # {"count":772,...
curl -s "$BASE/api/items?q=绝路" | head -c 80                   # 有中文命中
curl -s "$BASE/api/price?slug=nataruk_set" | head -c 80         # 有价格（依赖 WM 可达）
```

再手动看一眼：手机宽度（390px）五个页面无横向滚动、`/about` 三段声明在、`/xyz` 走中文 404。

## 数据更新

价格是实时代理的，不用管；物品/遗物/紫卡数据是仓库里的 JSON，更新后重新 `npm run data:*` 并重新部署即可（Vercel 自动，VPS 需重建镜像）。

## 本机已完成的验证

- `npm run build` 通过，standalone 产物里包含 `apps/web/data/*.json`
- `node apps/web/server.js`（PORT=3100）实测：`/` 200、`/relics` 200、`/api/relics` 返回 `{"count":772,...}`
- Dockerfile **未在本机验证**（macOS 上没有 Docker）：`npm ci` 与 alpine 基础镜像两处需要在第一次构建时确认
