<h1 align="center">Zhehe · 折合</h1>

<p align="center">Zhehe is a Chrome extension that shows converted amounts next to original prices. The default currency is Chinese yuan.</p>

<p align="center">
  <a href="#install">Install</a> ·
  <a href="GUIDE_EN.md">User guide</a> ·
  <a href="README.md">简体中文</a>
</p>

![Click the floating button to see yuan estimates next to HKD and USD prices on Apple’s stores and next to USDT, USDC, USD, EUR and GBP amounts on Crypto Bubbles.](docs/images/zhehe.gif)

Click the floating button on the right to turn on Zhehe. When you browse headphones on Apple’s Hong Kong store or phone cases on its US store, the original prices stay visible alongside their value in yuan.

Zhehe can convert several currencies on the same page at once. The example shows USDT, USDC, USD, EUR and GBP amounts in yuan. Hover over an amount to check the rate, its source and when it was last updated.

When shopping overseas, you can compare products in yuan and see how much each discount saves you.

The two keyboards below cost about ¥695 and ¥795 on sale.

![Sale and list prices for two keyboards with the corresponding CNY amounts underneath](docs/images/shopping.png)

For AI subscriptions, you can compare prices in yuan across plans and see how monthly and annual billing differ.

![Claude Pro, Max and Ultra subscription prices and billing terms](docs/images/plans.png)

## Custom exchange rates

I earn in yuan, but I often pay for digital products from overseas in US dollars or USDT.

The rate I paid when I bought the currency can differ from today’s rate. Converting at today’s rate may give me a different figure from what I actually spent.

For example, 100 USDT was worth about ¥668.33 at the reference rate at the time. If I paid ¥6.80 per USDT, those 100 USDT cost me ¥680, or ¥11.67 more than the estimate.

![100 USDT converts to ¥668.33 at the reference rate and ¥680.00 at a sample purchase rate of ¥6.80](docs/images/cost.png)

Zhehe lets you set separate rates for USD and USDT based on what you paid for each.

## Install

Use desktop Chrome 114 or later. The extension interface is in Simplified Chinese.

Zhehe converts prices to CNY by default. Click the currency beside **网页换算** to switch to JPY, USD or another currency. You can select a currency and enter an amount on either calculator row.

1. Download [zhehe-1.4.2.zip](https://github.com/vv-get-ti/zhehe/releases/download/v1.4.2/zhehe-1.4.2.zip) and extract it to a folder you plan to keep. If you have the source code, use the [extension](extension/) folder directly.
2. Open `chrome://extensions` and turn on **Developer mode** in the upper right.
3. Click **Load unpacked** and select the folder that directly contains `manifest.json`.

Open a page with foreign prices and press `Alt+Shift+Y` to enable conversion. Use the floating icon at the edge of the page or press the shortcut again to toggle price labels.

If you already have Zhehe installed, follow the [update instructions](GUIDE_EN.md#update-the-extension) to keep your settings.

<p align="center">
  <a href="GUIDE_EN.md">User guide</a> ·
  <a href="GUIDE_EN.md#set-a-purchase-rate">Purchase rates</a> ·
  <a href="GUIDE_EN.md#enable-automatic-conversion-on-a-site">Automatic conversion</a>
</p>

## Privacy and permissions

Zhehe detects prices and converts amounts locally. It does not send your page URL, page content, prices or custom rates to exchange rate providers. It requests ongoing access to a site only when you enable **本站自动启用** (automatic conversion for this site).

<p align="center">
  <a href="PRIVACY.md">Privacy (Chinese)</a> ·
  <a href="CHANGELOG.md">Changes</a> ·
  <a href="CONTRIBUTING.md">Contributing</a> ·
  <a href="SECURITY.md">Security</a>
</p>

<p align="center">
  <strong>Contact the author</strong><br>
  <a href="https://x.com/RONGLing99">X&nbsp;@RONGLing99</a> ·
  <a href="https://t.me/WeiLingAi">Telegram&nbsp;@WeiLingAi</a>
</p>

Zhehe uses the [MIT + NO CLAUDE license (MITNC-1.0)](LICENSE), identified as `LicenseRef-MITNC-1.0`. The license excludes Anthropic and related parties as defined in its terms and places conditions on redistribution. Independent users may choose their own tools for their own purposes unrelated to Anthropic. This license falls outside the OSI Open Source Definition. See the [upstream license text](https://github.com/the-shop/mitnc/blob/v1.1/versions/MITNC-1.0/LICENSE).
