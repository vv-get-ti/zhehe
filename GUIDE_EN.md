<h1 align="center">Zhehe user guide</h1>

<p align="center">
  <a href="README_EN.md">Home</a> ·
  <a href="GUIDE.md">简体中文</a>
</p>

## View converted prices

This guide covers Zhehe 1.4.7. The interface is in Simplified Chinese.

The calculator accepts decimal commas and grouped prices such as `1 234,56`, `1.234,56` and `1,234.56`. A comma in `1,234` groups thousands. In dense views, Zhehe attempts direct placement for up to 512 quoted amounts. Additional prices remain available on hover and in the price picker.

If an authorized site's automatic script failed to register, open settings and choose **重试** (retry) or **移除** (remove). Save unfinished forms before reloading an outdated extension or refreshing a page.

Open a page with foreign prices and press `Alt+Shift+Y`, or click **折合** in the Chrome toolbar and turn on **网页换算** (enable conversion).

Select the currency beside **网页换算** to set the target for all websites. Search by Chinese name, code or symbol, such as `JPY`. Each price is converted separately. Prices already in the target currency are skipped. Choosing a currency alone leaves conversion off if it was off.

In a price table, Zhehe tries to show the conversion below the original price in the same cell. If a price is a button or link, Zhehe can also use free space in the surrounding cell, row or card. You can still click the original price.

When there is too little space for a label, Zhehe adds a dotted underline to the original price. Hover over the price to see the converted amount, the rate source and the time of the last update. Press `Esc` to dismiss the details.

To show conversions only on hover, click the gear in the upper right of the popup and set **显示方式** (display mode) to **悬停时** (on hover).

### Move or hide the floating icon

Drag the icon and release it to snap it to the nearest edge. Hover over it to switch sides or hide it. To bring it back, click **折合** in the toolbar and select **显示浮球** (show floating icon).

When the icon first appears, it avoids existing toolbars and prices. It stays in place when you scroll, open a sidebar or hover over it. If neither edge has space, use the browser toolbar to toggle conversion.

Hiding the icon leaves the labels in place. To turn off conversion, press `Alt+Shift+Y` again.

### Enable automatic conversion on a site

Turn on **本站自动启用** (enable automatically on this site) and confirm site access when Chrome prompts you. Conversion starts automatically on your next visit. The current page keeps its existing setting. To enable conversion immediately, turn on **网页换算**.

The setting covers all paths with the same protocol and hostname. Enable subdomains separately. Zhehe saves your choices locally and restores them after updates if the corresponding permissions remain active. If an older version lost a site's setting, turn on **本站自动启用** again for that site.

For a site listed under **已授权，未自动开启** (access granted, automatic conversion off) in Settings, click **开启** (enable). To disable automatic conversion, find the site under **自动开启的网站** and click **移除** (remove).

## Convert a single amount

Click **折合** in the toolbar, choose a currency on each row and enter an amount on either side. The arrows swap the rows. Click the copy icon beside the result to copy the number. Changing currencies in the calculator leaves the page and its target currency unchanged.

The currency picker, price list and rate editor expand below the calculator. Press `Esc` to close them. Click **选价格** (pick a price) to compare original and converted prices. Select a row to load the amount and page target into the calculator. The list shows each price once. The count at the top includes every occurrence.

## Set a purchase rate

Enter the amount in yuan you paid for one unit of the currency. For example, if you spent ¥680 on 100 USDT, your purchase rate is ¥6.80 per USDT.

1. Select USDT in the popup and click **改汇率** (edit rate).
2. Enter `6.80` after **1 USDT = ¥** and click **保存** (save).
3. Enter `100` in the top row. The result should read `680.00` in the CNY row with the **自定义** (custom) label.

<p align="center">
  <img src="docs/images/edit.png" width="340" alt="Entering 6.80 yuan per USDT in the rate editor">
</p>

USD and USDT have separate purchase rates. For two non-CNY currencies, Zhehe divides their CNY rates. To override this calculation for a specific pair, select both currencies and click **改汇率**. The reverse direction uses the reciprocal.

<p align="center">
  <img src="docs/images/settings-live.png" width="340" alt="Settings show the USD reference rate and the custom USDT rate displayed as ¥6.8">
</p>

Custom rates apply in the calculator and on all sites. To switch a currency back to its reference rate, select it and click **改汇率** → **恢复参考** (restore reference rate).

## Missing or unexpected conversions

- **Several currencies in one table.** In a row labeled `CL · CLP`, Zhehe reads `$ 86,365` as Chilean pesos and `US$ 84.37` as US dollars. For a bare `$` without a clear currency, it uses **$ 默认按** in Settings, initially USD.
- **A bare `¥`, `￥` or `kr` sign.** Zhehe recognizes explicit prices like `JPY ¥15,273` and checks for row labels like `JP · JPY` or `SE · SEK`. It skips these shared symbols when the currency is unclear.
- **The price is in an image.** Zhehe reads text. Prices in form fields, code, editable areas, embedded pages and some page components may also be unavailable. Enter the amount manually in the calculator.
- **The page shows several amounts.** Zhehe converts prices, balances, service fees and amounts due separately. It does not add them together or include fees automatically.
- **No rate is available.** Click **重试** (retry) in the popup to request a new quote. You can also set a manual rate for the pair.

The calculator accepts up to 12 digits before the decimal point and 18 after it. JPY, KRW, CLP and VND results use whole units. USDT and USDC use up to six decimal places. Other results use two. Values smaller in magnitude than the smallest display unit appear as a bound such as `< ¥0.01` and cannot be copied with the button.

## Rates and expiry

| Marker | Meaning |
| --- | --- |
| `*` | Your custom rate applies until you change it or restore the reference rate. |
| 日 | A daily reference rate. |
| 旧 | A previous quote. Hover over the price to see when it was last updated. |

Zhehe checks for rate updates every minute while the popup is open or a page with conversion enabled is visible. It stops using regular quotes after 24 hours and daily rates after 72 hours. A cross conversion pauses if either required rate expires.

The primary source is [Coinbase](https://api.coinbase.com/v2/exchange-rates?currency=USD). If the USD quote is unavailable, Zhehe tries the daily rate from [Rates By Exchange Rate API](https://www.exchangerate-api.com) and caches it separately. For missing USDT or USDC quotes, Zhehe tries [CoinGecko](https://www.coingecko.com/).

Supported currencies include USD, EUR, JPY, HKD, PHP, USDT and USDC. See the [full list in core.js](extension/core.js).

## Update the extension

Back up the extension folder and extract the new version to the same location. Click **重新加载折合** in the popup to preserve auto-enable settings for sites that still have permission. If the prompt is missing, reload **折合** in `chrome://extensions` and check the site switch. Save unfinished forms and check for pending orders before refreshing pages.

To [report an issue](CONTRIBUTING.md) with a missing, incorrect or misplaced label, include the original price text, expected result, actual result and Chrome version. Remove account details, order numbers, credentials and private links. Do not post payment screenshots publicly.

<p align="center">
  <a href="PRIVACY.md">Privacy</a> ·
  <a href="SECURITY.md">Security</a>
</p>
