# Windows 版本验证记录

## Electron 正式版 1.2.0

通过 8 项更新与安装测试、5 项核心回归。统一标签测试覆盖多个平台分批上传、仅有 Android 附件、版本不匹配、草稿、预发布和旧标签兼容。

在桌面端目录构建后运行 `node --test tests/*.test.cjs` 和 `npx --no-install electron tests/accounts-view.electron.cjs`。Electron 界面回归使用模拟核心，验证启动和解锁后的折叠状态、搜索、浅色与深色悬停、点击空白处复制、菜单、拖动和过期状态，不写系统剪贴板。

## Electron 正式版 1.0.4

用独立产品标识、包含中文和空格的 MSI 文件路径与安装目录，确认修正后的参数可由 Windows 安装程序用于覆盖升级。启动阶段退出码和更新下载回归均通过。[Windows 1.0.4 发布页](https://github.com/Southertly/liubai-mfa/releases/tag/windows-v1.0.4)

## Electron 正式版 1.0.3

用独立产品标识和临时目录验证从 1.0.2 覆盖升级。升级后桌面和开始菜单快捷方式指向新版本的独立图标资源，Windows 读取到的图标与蓝色盾牌源图一致。测试安装已卸载。[Windows 1.0.3 发布页](https://github.com/Southertly/liubai-mfa/releases/tag/windows-v1.0.3)

## Electron 正式版 1.0.1

在 Windows 11 x64 上通过临时安装验证。测试副本使用独立的产品标识和含中文的自定义目录，验证了桌面和开始菜单快捷方式、EXE 内嵌图标及「已安装的应用」列表图标。卸载测试副本后核对快捷方式已移除。[Windows 1.0.1 发布页](https://github.com/Southertly/liubai-mfa/releases/tag/windows-v1.0.1)

## Electron 正式版 1.0.0

验证日期为 2026-11-20，系统为 Windows 11 x64。发布的是未签名 MSI。[Windows 1.0.0 发布页](https://github.com/Southertly/liubai-mfa/releases/tag/windows-v1.0.0)

- 使用临时账户库验证含中文的自定义安装目录、启动与重启，并核对卸载 MSI 后账户库文件完整。
- 正式安装后验证预览版账户库迁入、重启后账户可见、验证码继续刷新。卸载预览版后再次校验正式版账户库和保留的备份副本。
- 核对正式安装包的远端 SHA-256 与本地产物一致，并确认正式版检查更新能识别已发布的 1.0.0。
