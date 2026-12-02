# Nuxt Minimal Starter

Look at the [Nuxt documentation](https://nuxt.com/docs/getting-started/introduction) to learn more.

## Setup
查询进程：
netstat -ano | findstr :3000
netstat -ano | findstr LISTENING | findstr :3000
结束进程：
taskkill /PID 进程号 /F

```bash
# npm
npm install
# pnpm
pnpm install
```

## Development Server

Start the development server on `http://localhost:3000`:

```bash
# npm
npm run dev

# pnpm
pnpm dev

# yarn
yarn dev

# bun
bun run dev
```

## Production

Build the application for production:

```bash
# npm
npm run build

# pnpm
pnpm build

# yarn
yarn build

# bun
bun run build
```

Locally preview production build:

```bash
# npm
npm run preview

# pnpm
pnpm preview

# yarn
yarn preview

# bun
bun run preview

feat      新增功能
fix       修复 bug
docs      仅文档变更
style     代码格式（空格、分号等）
refactor  代码重构（非 bug 也非功能）
perf      性能优化
test      测试相关
chore     构建/辅助工具变动
build     构建系统或外部依赖
ci        持续集成配置
revert    回滚提交
```

Check out the [deployment documentation](https://nuxt.com/docs/getting-started/deployment) for more information.

## 服务器部署指南 (Linux/CentOS/Ubuntu)

本指南适用于 4核 4G 内存服务器的生产环境部署。我们将使用 Node.js + PM2 + Nginx 的组合。

### 1. 环境准备

确保服务器已安装以下软件：
- **Node.js** (推荐 v18 或 v20 LTS 版本)
- **PNPM** (推荐使用 pnpm 管理依赖)
- **Nginx** (用于反向代理)
- **PM2** (用于进程守护)

```bash
# 安装 PM2
npm install pm2 -g
```

### 2. 项目构建

在本地或服务器上进行构建。如果服务器网络较差，建议在本地构建后上传 `.output` 目录。

```bash
# 安装依赖
pnpm install

# 构建生产环境代码
pnpm run build
```

构建完成后，会生成 `.output` 目录，这是 Nuxt 3 的构建产物。

### 3. 部署运行

将 `.output` 目录上传到服务器（如果是在本地构建）。

#### 3.1 上传文件 (命令参考)

**Linux / macOS (使用 rsync):**
```bash
# 替换 ip 和路径
rsync -avz --progress .output/ root@111.123.11.33:/data/www/nuxt-web/.output/
scp package.json ecosystem.config.js root@111.123.11.33:/data/www/nuxt-web/
```

**Windows (PowerShell 使用 scp):**
```powershell
# 替换 ip 和路径
scp -r .output root@111.123.11.33:/data/www/nuxt-web/
scp package.json ecosystem.config.js root@111.123.11.33:/data/www/nuxt-web/
```

#### 3.2 启动服务

##### 使用 Node 直接运行测试
```bash
node .output/server/index.mjs
```
如果看到 `Listening on http://localhost:3000` 说明运行成功。

#### 使用 PM2 守护进程 (推荐)

在项目根目录下创建 `ecosystem.config.js` 文件：

```javascript
module.exports = {
  apps: [
    {
      name: 'NuxtWeb',
      port: '3000',
      exec_mode: 'cluster',
      instances: 'max', // 利用 4核 CPU
      script: './.output/server/index.mjs',
      env: {
          NITRO_PORT: 3000,
          NITRO_HOST: '127.0.0.1' // 仅监听本地，配合 Nginx 使用
      }
    }
  ]
}
```

启动服务：
```bash
pm2 start ecosystem.config.js
pm2 save 已保存进程列表（pm2 save）
pm2 startup 已设置开机自启（pm2 startup）
```

### 4. Nginx 配置

配置 Nginx 反向代理到本地 3000 端口。

编辑 Nginx 配置文件 (通常在 `/etc/nginx/conf.d/nuxtweb.conf` 或 `/etc/nginx/sites-available/default`)：

```nginx
server {
    listen 80;
    server_name your_domain.com; # 替换为你的域名或 IP

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        # 公网直接入口覆盖客户端伪造的转发头；有 CDN 时先配置可信 real_ip。
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_cache_bypass $http_upgrade;
    }
}
```

重启 Nginx：
```bash
nginx -t # 检查配置
systemctl reload nginx
```

### 5. Docker 部署 (可选)

如果你更喜欢使用 Docker，可以创建 `Dockerfile`：

```dockerfile
FROM node:18-alpine

WORKDIR /app

# 复制构建产物 (确保先执行了 pnpm run build)
COPY .output ./.output

EXPOSE 3000

ENV NITRO_PORT=3000
ENV NITRO_HOST=0.0.0.0

CMD ["node", ".output/server/index.mjs"]
```

构建并运行：
```bash
docker build -t nuxt-web .
docker run -d -p 3000:3000 --name nuxt-web nuxt-web
```



### 登录日志真实 IP 透传

请求链为浏览器 → 入口 Nginx → Nuxt BFF → Flask。BFF 保留已有 X-Forwarded-For 并追加实际连接对端，原始 User-Agent 继续从当前请求转发。
Flask 需配置 CLIENT_IP_TRUSTED_PROXIES，只列出真实中间代理的精确 IP/最小 CIDR，从链的右侧逐层剥离可信代理，不直接信任第一个值。
例如 Nginx 从本机 127.0.0.1 连接 Nuxt，Flask 看到 Docker 网关 172.23.0.1，则按实际网络核对后配置 CLIENT_IP_TRUSTED_PROXIES=172.23.0.1/32,127.0.0.1/32。

入口 Nginx 的 IP 转发头配置见上方示例。有 CDN/负载均衡时，只对其官方出口启用 Nginx real_ip，再覆盖转发头，不能直接采信公网请求自带的值。
若 NUXT_API_SECRET_BASE 指向另一层 Nginx 的 /uapi，则该内部代理应保留链并追加对端（$proxy_add_x_forwarded_for），且只允许可信服务访问；否则覆盖会再次丢失用户 IP。
同机且网络可达时，可将 Nuxt 私有后端地址指向 Flask 的本机映射 http://127.0.0.1:5000/api/v1，减少 /uapi 二次代理；容器内 127.0.0.1 指自身，不能照搬该地址。

部署后使用手机网络新登录一次核验；历史网关 IP 记录无法倒推出真实用户地址。公网 IP 归属地是大致运营商出口位置，不是 GPS，地理服务失败时位置仍可能为空。
