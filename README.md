<h1 align="center">折合 · Zhehe</h1>

<p align="center">折合是一款 Chrome 扩展，可在网页原价旁显示换算结果，默认对照人民币。</p>

<p align="center">
  <a href="#安装">安装</a> ·
  <a href="GUIDE.md">使用指南</a> ·
  <a href="README_EN.md">English</a>
</p>

![点击折合浮球，Apple 官网的港币和美元价格旁出现人民币参考价。Crypto Bubbles 上的 USDT、USDC、美元、欧元和英镑同时换算成人民币。](docs/images/zhehe.gif)

点击网页右侧的浮球开启折合，原价旁就会出现人民币参考价。在 Apple 香港和美国官网看耳机、手机壳时，港币和美元标价都可以直接对照人民币。

同一页有多种货币也能一起换算。图中的 USDT、USDC、美元、欧元和英镑都显示了对应的人民币金额。悬停在金额上，还能查看汇率、来源和更新时间。

海淘再也不烧心，直接查看商品对应的人民币价格，方便比较不同商品及折扣前后的价格差异。

以下面这两款键盘为例，折后价格分别约为 695 元和 795 元。

![两款键盘的折后价和划线原价下方均显示对应的人民币金额](docs/images/shopping.png)

订阅 AI 服务时，可以查看各档套餐的人民币价格，比较月付和年付的费用。

![Claude Pro、Max 和 Ultra 的订阅价格及计费方式](docs/images/plans.png)

## 支持自定义汇率

我赚的是人民币，但在购买海外数字商品时，经常需要使用美元或 USDT 付款。

买入时的汇率和当前市场汇率可能不同。直接按当前汇率换算，未必能反映我的实际成本。

以 100 USDT 为例，按当时的参考汇率约合 668.33 元。如果我以每个 6.80 元的价格买入，实际成本就是 680 元，比按参考汇率计算的金额多 11.67 元。

![同一笔 100 USDT，按参考汇率约合 668.33 元，按示例买入价 6.80 元换算为 680 元](docs/images/cost.png)

折合支持分别设置美元和 USDT 的买入价，按自己的实际买入成本进行换算。

## 安装

适用于桌面版 Chrome 114 及以上版本。

默认折合成人民币。点「网页换算」旁的币种可以换成日元、美元等其他货币。计算器上下两行都能选币和输入金额。

1. 下载 [zhehe-1.4.2.zip](https://github.com/vv-get-ti/zhehe/releases/download/v1.4.2/zhehe-1.4.2.zip)，解压到长期保留的文件夹。如果已下载仓库源码，可直接使用 [extension](extension/) 文件夹。
2. 在 Chrome 地址栏输入 `chrome://extensions`，开启右上角的「开发者模式」。
3. 点击「加载已解压的扩展程序」，选择直接包含 `manifest.json` 的文件夹。

打开有外币标价的网页，按 `Alt+Shift+Y` 开启换算。之后可点击页面边缘的浮球或使用同一快捷键开关换算。

已安装旧版的用户可按[更新扩展](GUIDE.md#更新扩展)操作，保留原有设置。

<p align="center">
  <a href="GUIDE.md">使用指南</a> ·
  <a href="GUIDE.md#设置买入价">设置买入价</a> ·
  <a href="GUIDE.md#在常用网站自动开启换算">本站自动开启</a>
</p>

## 隐私和权限

价格识别和金额换算均在本机完成。查询汇率时，折合不会将你访问的网址、网页内容、商品价格或自定义汇率发送给汇率服务商。只有打开「本站自动启用」时，折合才会申请该网站的持续访问权限。

<p align="center">
  <a href="PRIVACY.md">隐私说明</a> ·
  <a href="CHANGELOG.md">版本记录</a> ·
  <a href="CONTRIBUTING.md">反馈与贡献</a> ·
  <a href="SECURITY.md">安全报告</a>
</p>

<p align="center">
  <strong>联系作者</strong><br>
  <a href="https://x.com/RONGLing99">X&nbsp;@RONGLing99</a> ·
  <a href="https://t.me/WeiLingAi">Telegram&nbsp;@WeiLingAi</a>
</p>

本项目采用 [MIT + NO CLAUDE（MITNC-1.0）](LICENSE)，标识为 `LicenseRef-MITNC-1.0`。许可对 Anthropic 及条款定义的相关方有排除规定，并包含再分发约束。独立用户为自身、非 Anthropic 的目的可自行选择工具。该许可不符合 OSI 的开源定义。详见[上游原文](https://github.com/the-shop/mitnc/blob/v1.1/versions/MITNC-1.0/LICENSE)。
