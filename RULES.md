# Rules, written before any result

**Question.** On a stock exchange, orders at the same price wait in line, first come first served. What is a place in that line worth, and can a model tell when to walk away?

**Data.** NASDAQ's public TotalView-ITCH sample files: every order, cancel and trade on a full day. 28 big stocks were chosen by name before looking.

| Used for | Days |
| --- | --- |
| Building and tuning | 2019-01-30, 07-30, 08-30, 10-18, 10-30, 12-30 |
| Final test, opened once | 2021-07-13, 2021-08-13, 2025-12-08, 2025-12-09 |

**Which stocks count each day.** Decided from 9:35 to 10:00 only: spread of one cent at least 90% of the time, at least 1,000 shares typically waiting at the best price, price of $5 or more, no trading halt. The test starts after 10:00.

**The test order.** Every 60 seconds, when the spread is one cent, imagine 100 shares joining the best bid and the best ask at five places: front, a quarter back, halfway, three quarters back, and the end. Follow the real line order by order.

- Shares ahead fall only when orders ahead really trade or cancel.
- It fills after 100 more shares trade behind it, or if anyone trades at a worse price.
- It leaves, worth zero, if the price moves away from it or after 5 minutes.
- Imaginary orders change nothing about the real day. That is only fair for small orders.

**What a fill is worth.** The midpoint 10 seconds later against the fill price, plus a 0.20 cent per share rebate for waiting. Also shown at 1 and 60 seconds and with no rebate. This values shares at the midpoint; a real trader still has to get out.

**The model.** Holding a place in line is like holding an American option: at each moment, stay or walk away for zero. It is priced the way Longstaff and Schwartz (2001) price American options, by working backwards along real paths, with boosted trees written from scratch as the regression.

**Being late.** Walking away takes 1 millisecond. A fill in that gap still counts. Also shown from 0 to 100 milliseconds.

**What it has to beat.** (1) Always stay. (2) The rule traders use: leave when your side of the book gets thin compared with the other side, with the cut-off tuned on the building days.

**Main score, set in advance.** Average cents per share per test order starting at the END of the line, model minus the thin-side rule, on the four final days. It passes if the gain is above zero with a 95% interval that excludes zero, resampling whole stock-days. Orders the model never joins count as zero, for both.
