# 参与折合开发

如需反馈价格识别问题或提出功能建议，请[提交 Issue](https://github.com/vv-get-ti/zhehe/issues/new/choose)。请使用模拟金额，避免公开订单、账号或付款截图。安全问题请按[安全报告说明](SECURITY.md)私下反馈。

扩展无需编译。直接在 Chrome 加载 [extension](extension/) 即可。请先阅读 [LICENSE](LICENSE)，确认你有权按 MITNC-1.0 提交贡献。第三方代码、图标和素材须有明确来源与许可。

## 本地验证

推荐 Node.js 24、npm 和 Playwright 对应的 Chromium。仓库提供依赖锁文件。

```sh
npm ci --ignore-scripts
npx playwright install chromium
npm test
npm run build
```

- `npm test` 使用临时浏览器配置、模拟报价和本地路由。测试页使用已有的行情域名作为浏览器测试来源，不加载真实商户、登录状态或支付页面。输出位于 `verification/<版本>/`，不随源码提交。
- `node tests/core.cjs` 测试解析、舍入和过期边界。`node tests/rates.cjs` 在模拟时钟下测试缓存、限流、断网与恢复。
- `node tests/checkout.cjs` 核对拆分式应付金额和动态更新。`node tests/browser.cjs` 验证网页与弹窗交互。`node tests/dock.cjs` 检查浮球避让与拖动。
- `npm run test:live` 会访问三个公开行情服务，需联网，结果受网络与限流影响。仅本地按需运行。可用环境变量 `TEST_PROXY` 指定本次浏览器测试代理。
- `node tools/screenshots.cjs` 使用模拟报价生成三张本地测试图，供检查显示效果。测试图不随仓库发布。

## 修改约定

网页标注遵循[折合产品设计与体验准则](docs/折合产品设计与体验准则.md)。修改排版时先运行 `node tests/layout.cjs` 核对各场景和自动展示覆盖率，再运行完整测试。

1. 金额问题请先添加能复现问题的测试，再覆盖相近格式、误识别和拒绝场景。独立标注各笔价格，不合计或推断结算币种。
2. 网页修改不得破坏原文、布局、按钮和输入。检查浅色、深色、滚动、长金额、关闭与重新打开。
3. 变更网络请求和权限时，说明目的并更新隐私说明。公开问题请使用模拟金额与脱敏样例，安全问题见 [SECURITY.md](SECURITY.md)。

## 制作安装包

同步修改 manifest、package.json、package-lock.json、core.js 的运行版本、版本记录、中英文指南和隐私说明。运行测试与打包命令。输出为仓库根目录下的 `zhehe-<版本>.zip` 和同名 `.sha256`。压缩包包含扩展文件和许可证，可解压后直接加载。已有同版本文件内容不一致时会终止打包，保留原文件。

`npm run build` 会再次读取磁盘 ZIP，核对 SHA-256 及解压文件，并在隔离 Chromium 里加载解压目录，运行跨入口与排版检查。命令失败时不得分发生成物。单独复核可运行 `node tools/verify-package.cjs`。

用 PowerShell 的 `Get-FileHash -Algorithm SHA256 -LiteralPath '.\zhehe-1.4.2.zip'` 对照校验文件。正式分发前请从压缩包解压验证。GitHub Actions 工作流只生成测试构件，不自动发布 Release。
