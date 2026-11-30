# 部署指南（永久地址）

三条路，按「省事 → 可控」排：

| 方案 | 适合 | 国内访问 | 成本 | 自动化 |
| --- | --- | --- | --- | --- |
| Vercel | 先跑起来、拉人测 | 一般（免费区在美国） | 0 | push 即部署 |
| VPS（Docker + nginx） | 长期、要国内速度 | 好（选香港/新加坡/上海） | ~¥30–60/月 | push 后手动/脚本重建 |
| Cloudflare Workers | 想蹭免费 CDN | 一般 | 0 | 需适配层，未验证 |

> 临时链接（`cloudflared tunnel --url http://localhost:3000`）只能应急：进程一停地址就失效，而且每次启动地址都会变。上线前必须换成下面三种之一。

## 方案一：Vercel（最快）

1. Vercel → Add New → Project → 选 `rchau8502/voidlens`
2. **Root Directory** 填 `apps/web`，勾上 “Include files outside the Root Directory in the Build Step”（monorepo 必需）
3. Framework 自动识别 Next.js；Install Command 保持默认（会在仓库根跑 `npm ci`）
4. 环境变量：无
5. Deploy。之后每次 push main 自动部署

注意：`next.config.ts` 里的 `output: 'standalone'` 对 Vercel 无影响；`apps/web/data/*.json` 是随仓库提交的，会被一起打包。

## 方案二：VPS（推荐给国内用户）

一台 1 核 1G 的 Ubuntu 22.04+（香港/新加坡延迟最低），装好 Docker：

```bash
# 服务器上
git clone git@github.com:rchau8502/voidlens.git && cd voidlens
docker build -t voidlens:latest .
docker run -d --name voidlens --restart unless-stopped \
  -p 127.0.0.1:3000:3000 voidlens:latest
```

nginx 反向代理 + HTTPS：

```nginx
server {
  listen 80;
  server_name your-domain.com;
  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}
```

```bash
sudo certbot --nginx -d your-domain.com     # 免费证书
```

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
