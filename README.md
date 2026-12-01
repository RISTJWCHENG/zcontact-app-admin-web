# zcontact-app-admin-web

zcontact 管理界面。包含分片监控、归档状态、配额管理、封禁管理和审计日志。界面默认使用生产模式，未配置后台时进入未连接状态。

## 本地演示

复制 `public` 目录到临时目录，把副本中的 `config.js` 改为 `export const mode = "demo";`，然后在副本目录运行 `python3 -m http.server 8080`。打开 http://localhost:8080。演示可提交配额、封禁和解封，写入内存中的演示审计日志。重新加载页面后数据重置。

## 接入实际后台

将 `public/admin-client.js` 替换为由真实 Candid 声明和认证 SDK 构建的浏览器模块。SDK 依赖需随前端构建产物一并发布。模块导出 `adminClient`，实现以下前端约定。表中的方法名是前端适配器方法。

| 方法 | 前端约定 |
| --- | --- |
| `session()` | 返回 `null` 或 `{ principal, isAdmin }`。管理员资格应由后台确认。 |
| `login()` / `logout()` | 登录和注销。登录后以该身份创建后台 actor，注销时清理身份和 actor。 |
| `list(tab)` | 返回当前管理员可读取的数据。字段映射见 `app.js` 的 `pages`。时间使用 ISO 8601 字符串，负载为 0 至 100，队列数为非负安全整数。 |
| `mutate(action, data)` | 将 `setQuota`、`ban` 和 `unban` 映射到后台接口。参数包括 `target`、`reason`，配额操作还包括 `limit`。失败应抛异常。 |

`zcontact-app-admin` 负责在每次读取和写入时校验调用者权限，验证输入，记录审计日志，再按其业务协议向业务 canister 发出指令。资源 canister 的发布权限和后台管理权限应分别分配。上线前应按真实接口核对配额单位、Principal 校验及操作完成语义。

## ICP 主网目标

`hwssg-siaaa-aaaab-ahgiq-cai` 是管理界面和管理 API 共用的部署目标。当前仓库包含静态前端。待同一 Wasm 提供经过认证的网页资源、管理员鉴权与管理接口后，再部署。GitHub Actions 当前只验证前端和目标配置。

线上地址：https://hwssg-siaaa-aaaab-ahgiq-cai.icp0.io/
