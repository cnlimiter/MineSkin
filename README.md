# MineSkin (极速落地版起步实现)

基于 `Project.MD` 的“极速落地版”方案，已完成第一批后端落地：

- Django + DRF 工程骨架；
- Yggdrasil 核心端点：`/api/yggdrasil/authenticate`、`/api/yggdrasil/hasJoined`；
- 游戏账号与令牌模型；
- Django Admin 管理入口；
- Docker 与 PostgreSQL/SQLite 双模式配置。
- OIDC 登录/回调骨架（Authlib）。

## 1. 本地开发

1. 创建虚拟环境并安装依赖：
```bash
python -m venv .venv
. .venv/bin/activate
pip install -r requirements.txt
```

2. 配置环境变量：
```bash
cp .env.example .env
```
将 `.env` 里的 `DB_ENGINE` 改为 `sqlite`（本地无 PostgreSQL 时）。

3. 迁移并启动：
```bash
python manage.py migrate
python manage.py createsuperuser
python manage.py runserver
```

## 2. Docker 启动

```bash
cp .env.example .env
docker compose up --build
```

## 3. 前端启动（React + MUI）

```bash
cd frontend
npm install
npm run dev
```

- 前端地址：`http://127.0.0.1:5173`
- 开发环境默认通过 Vite Proxy 转发后端 API 到 `http://127.0.0.1:8000`
- 如果后端不是本机地址，启动前可设置 `VITE_API_BASE`

## 4. 已实现接口

- `POST /api/yggdrasil/authenticate`
  - 请求体示例：
```json
{
  "username": "demo_user",
  "password": "demo_password_123",
  "clientToken": "optional-client-token",
  "requestUser": true
}
```

- `GET /api/yggdrasil/hasJoined?username=<name>&accessToken=<token>&clientToken=<optional>`
- `GET /api/yggdrasil/hasJoined?username=<name>&serverId=<server-hash>`
- `POST /api/yggdrasil/refresh`
- `POST /api/yggdrasil/validate`
- `POST /api/yggdrasil/invalidate`
- `POST /api/yggdrasil/join`
- `POST /api/yggdrasil/signout`
- `GET /api/yggdrasil/publickey`
- `GET /.well-known/yggdrasil.json`
- `GET /api/profiles/me`
- `PATCH /api/profiles/<uuid>/textures`
- `POST /session/minecraft/join`（sessionserver 兼容）
- `GET /session/minecraft/hasJoined?username=<name>&serverId=<server-hash>&ip=<optional>`
- `GET /session/minecraft/profile/<uuid>?unsigned=<true|false>`
- `POST /sessionserver/session/minecraft/join`（legacy 兼容）
- `GET /sessionserver/session/minecraft/hasJoined?username=<name>&serverId=<server-hash>`
- `GET /sessionserver/session/minecraft/profile/<uuid>`
- `GET /api/oidc/login`
- `GET /api/oidc/callback`
- `POST /api/oidc/logout`
- `GET /api/oidc/session`

## 5. OIDC 配置

在 `.env` 中配置：

```env
OIDC_CLIENT_ID=your-client-id
OIDC_CLIENT_SECRET=your-client-secret
OIDC_SERVER_METADATA_URL=https://issuer.example.com/.well-known/openid-configuration
OIDC_SCOPE=openid profile email
OIDC_REDIRECT_URI=http://localhost:8000/api/oidc/callback
OIDC_FRONTEND_SUCCESS_URL=http://127.0.0.1:5173/auth/callback
OIDC_ALLOWED_REDIRECT_ORIGINS=http://127.0.0.1:5173,http://localhost:5173
OIDC_AUTO_LINK_BY_EMAIL=true
OIDC_REQUIRE_VERIFIED_EMAIL=true
OIDC_AUTO_CREATE_USER=true
OIDC_LOGOUT_REDIRECT_URL=
```

## 6. 下一步建议

1. OIDC 完整闭环
- 完善账户绑定策略、异常回调处理、登出与会话清理（当前为骨架实现）。

2. 协议一致性补齐
- 对齐 Mojang/Yggdrasil 错误码与响应细节，补充边界场景（空参数、过期 join、错误 profile）。

3. 安全加固
- 为 authenticate/join/hasJoined 增加限流与审计日志；完善私钥管理与轮换策略。

4. 生产部署模式
- 补齐 gunicorn + nginx 生产 compose 与健康检查/日志落盘，并与开发 compose 分离。

5. 前端最小可用页
- 落地 React + MUI 登录页和角色纹理管理页，对接现有 API。
