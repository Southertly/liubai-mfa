# 留白 MFA 1.2.0 移动端验证记录

2026-12-31 完成本地构建与发布前验证。实际分发情况请查看 GitHub Release 和华为应用市场。测试全部使用临时模拟器和专用测试账户，未连接真机执行安装。

## 构建与身份

| 平台 | 身份 | 版本号 | 本地验证 |
| --- | --- | --- | --- |
| Android | `com.mfaverifier.app` | 1.2.0（4） | 正式 APK 通过 apksigner 校验，签名证书与本地 1.1.1 正式 APK 相同 |
| HarmonyOS NEXT | `com.sediary.liubaimfa` | 1.2.0（1200000） | Hvigor 调试和发布构建通过，独立的发布 HAP 经 hap-sign-tool 验签，叶证书与本机发布证书一致，APP 内 pack.info 版本正确 |

本地产物在 `release/mobile-1.2.0/`，包含 APK、APP、HAP 和 SHA256SUMS.txt。三个压缩包均通过 CRC 检查。在该目录执行 `shasum -a 256 -c SHA256SUMS.txt` 可复核文件完整性。

## 账号图标

两个移动端使用 Windows 1.0.4 的 16 类服务图标与名称规则，保留 Apple、AWS、Cloudflare、Facebook 的移动端显示。只匹配服务名及末尾括号别名，不扫描邮箱。未知服务沿用原来的文字标记。

- Android API 36 在 1.1.1 添加 JumpServer 测试账号，邮箱使用 Gmail 域名。覆盖升级到 1.2.0 后，账号仍在、验证码可见，图标由旧的 Google 头像变成新的 28 dp 图片。补入 Devicon 许可后再次覆盖安装并复核。
- HarmonyOS 6.1.1 模拟器完成调试 HAP 安装。设置模拟器系统锁屏后成功添加同类测试账号，界面树出现 28 vp 图片与验证码。未在鸿蒙真机或应用市场验证升级。
- `node scripts/test-service-icons.mjs` 通过，检查 16 份跨端图片一致性、匹配代码一致性、别名、额外服务和误匹配。模拟器抽查一个服务，未逐一目测所有图标。
- 图标源及授权说明见仓库内 Windows 客户端的 `src/renderer/icons/SOURCES.md`。需要重新同步时，在仓库根目录使用能解析 sharp 的 Node 环境运行 `node scripts/sync-service-icons.mjs`。日常构建直接使用已生成的本地 PNG。

## Android 更新

在「设置 → 关于」手动检查。GitHub 正式版应使用 `v主.次.修订` 标签，APK 文件名为 `Liubai-MFA-Android-主.次.修订.apk`。缺少有效 SHA-256 时仅提供发布页。下载写入应用私有缓存，核对大小、摘要、包名、版本名、递增的 versionCode 和签名，再由用户通过系统安装程序确认。

- 使用 1.2.0 正式 APK 访问真实 GitHub 发布列表，显示已是最新版本。断网后提示检查失败，联网重试成功。
- 第二台 API 36 模拟器仅为测试将本次构建版本临时标为 1.0.9（1），成功识别 GitHub 正式版 1.1.1，未误选 Windows。下载到 18% 取消，重新下载 114.7 MiB 并校验通过。经系统授权和安装确认，安装后系统报告 1.1.1（3）。没有对外发布测试版本。
- AndroidReleaseTest 的 4 项 JVM 测试通过，覆盖平台、预发布和草稿过滤、版本顺序、摘要缺失、重定向限制、错误内容、截断及超长文件。
- Android Kotlin 调试编译、正式构建、移动端类型检查、安全回归以及 Expo Doctor 的 17 项检查通过。旧版升级脚本中的 monkey 启动步骤在无硬件按键的模拟器上退出，随后通过 am start 显式启动并核验。
- 新增 INTERNET 和 REQUEST_INSTALL_PACKAGES。更新仅由用户发起，GitHub 可见连接 IP。更新模块不接收账户、密钥或验证码。应用内说明已更新，未修改线上隐私政策。

## 发布前仍需验证

真机覆盖升级、厂商系统授权与安装界面、鸿蒙市场更新及 1.2.0 升到未来版本均待验证。安卓 1.1.1 没有应用内更新入口，首次升到 1.2.0 需要手动覆盖安装。请保留原应用及数据，签名冲突时停止安装。
