<h1 align="center">Zhehe user guide</h1>

<p align="center">
  <a href="README_EN.md">Home</a> ·
  <a href="GUIDE.md">简体中文</a>
</p>

## View prices in yuan

Open a page with foreign prices and press `Alt+Shift+Y`, or click **折合** in the Chrome toolbar and select **开启换算** (enable conversion).

When there is too little space for a CNY label, Zhehe adds a dotted underline to the original price. Hover over the price to see the amount in yuan, the rate source and the time of the last update. Press `Esc` to dismiss the details.

To show conversions only on hover, click the gear in the upper right of the popup and set **显示方式** (display mode) to **悬停时** (on hover).

### Move or hide the floating icon

Drag the icon to reposition it. Hover over it to move it to the other side of the page or hide it. To bring it back, click **折合** in the toolbar and select **显示浮球** (show floating icon).

Hiding the icon leaves the CNY labels in place. To turn off conversion, press `Alt+Shift+Y` again.

### Enable automatic conversion on a site

Turn on **本站自动开启** (enable automatically on this site) and confirm site access when Chrome prompts you. Conversion starts automatically on your next visit. The current page keeps its existing setting. To enable conversion immediately, click **开启换算**.

To disable automatic conversion, find the site under **自动开启的网站** in Settings and click **移除** (remove).

## Convert a single amount

Click **折合** in the toolbar, choose a currency and enter an amount. Using the calculator alone leaves the page unchanged.

When conversion is enabled and Zhehe has found prices on the page, click **选价格** (pick a price) to use one of them. If eight plans each have a service fee of 0.15 USDT, the list shows `0.15 USDT` only once. The count at the top of the popup still includes each occurrence.

## Set a purchase rate

Enter the amount in yuan you paid for one unit of the currency. For example, if you spent ¥680 on 100 USDT, your purchase rate is ¥6.80 per USDT.

1. Select USDT in the popup and click **改汇率** (edit rate).
2. Enter `6.80` after **1 USDT = ¥** and click **保存** (save).
3. Back in the calculator, enter `100`. The result should read `≈ ¥680.00` with the **自定义** (custom) label.

<p align="center">
  <img src="docs/images/edit.png" width="340" alt="Entering 6.80 yuan per USDT in the rate editor">
</p>

USD and USDT have separate purchase rates. Changing the USDT rate leaves USD conversions unchanged.

<p align="center">
  <img src="docs/images/settings-live.png" width="340" alt="Settings show the USD reference rate and the custom USDT rate displayed as ¥6.8">
</p>

Your purchase rates apply across all sites. To switch a currency back to its reference rate, select it and click **改汇率** → **恢复参考** (restore reference rate).

## Missing or unexpected conversions

- **The price only has a `$` sign.** Zhehe assumes USD by default. If the symbol means CAD, AUD or another currency, change **$ 默认按** in Settings. This preference applies across sites.
- **The price is in an image.** Zhehe reads text. Prices in form fields, code, editable areas, embedded pages and some page components may also be unavailable. Enter the amount manually in the calculator.
- **The page shows several amounts.** Zhehe converts prices, balances, service fees and amounts due separately. It does not add them together or include fees automatically.
- **No rate is available.** Click **重试** (retry) in the popup to request a new quote. For USD and USDT, you can also enter a purchase rate.

The calculator accepts up to 12 digits before the decimal point and 18 after it. It rounds the final result to the nearest fen. Positive amounts below one fen appear as `< ¥0.01`.

## Rates and expiry

| Marker | Meaning |
| --- | --- |
| `*` | Your purchase rate applies until you change it or restore the reference rate. |
| 日 | A daily reference rate. |
| 旧 | A previous quote. Hover over the price to see when it was last updated. |

Zhehe checks for rate updates every minute while the popup is open or a page with conversion enabled is visible. It stops using regular quotes after 24 hours and daily rates after 72 hours.

The primary source is [Coinbase](https://api.coinbase.com/v2/exchange-rates?currency=USD). If the USD quote is unavailable, Zhehe tries the daily rate from [Rates By Exchange Rate API](https://www.exchangerate-api.com) and caches it separately. For missing USDT or USDC quotes, Zhehe tries [CoinGecko](https://www.coingecko.com/).

Supported currencies include USD, EUR, JPY, HKD, PHP, USDT and USDC. See the [full list in core.js](extension/core.js).

## Update the extension

Back up the existing extension folder, extract the new version to the same location, open `chrome://extensions` and click **Reload** for **折合**. Save any unfinished forms and check for pending orders before refreshing a page.

To [report an issue](CONTRIBUTING.md) with a missing, incorrect or misplaced label, include the original price text, expected result, actual result and Chrome version. Remove account details, order numbers, credentials and private links. Do not post payment screenshots publicly.

<p align="center">
  <a href="PRIVACY.md">Privacy</a> ·
  <a href="SECURITY.md">Security</a>
</p>
