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

**What it has to beat.** (1) Always stay. (2) The best simple rule: leave when your side gets thin against the other side, or when more than some share of the line is still ahead. Both cut-offs are tuned on the building days.

## Predictions, written on December 27, 2026, before any final day was downloaded

What I saw on four building days changed the question, so I am replacing the first main score (kept below) before opening anything.

On those days a fill lost money before the exchange's rebate, and how much depended on the place. Joining a brand-new line within 1 millisecond lost 0.28 cents a share (0.24 to 0.32). NASDAQ's best published rebates were 0.29 to 0.305 cents in 2019, 2021 and 2025 ([2019](https://www.nasdaqtrader.com/TraderNews.aspx?id=ETA2019-89), [2021](https://www.nasdaqtrader.com/TraderNews.aspx?id=ETA2021-38), [2025](https://classic.nasdaqtrader.com/TraderNews.aspx?id=ETA2025-13)). Theory says people keep joining until the last place is worth nothing to the best-placed trader. So:

1. **Main prediction: the last place in a new line breaks even at the best rebate.** Orders that join a new line 1 millisecond after it forms, held until filled or the price moves away, lose between 0.25 and 0.35 cents per filled share before rebate on the final days, and the 95% interval includes 0.30.
2. **The front pays.** With a 0.20 cent rebate, the front of the line earns more than zero, interval above zero.
3. **The place is what you pay for.** Front minus end, same stock and same moment, is above zero, interval above zero.
4. **The model.** Its average over front, middle and end beats the best simple rule. On building days they were about equal, so I expect this one to be close and it may fail.

A new line counts when the best price improves and the gap is one cent, at most once every 5 seconds per side. Price 10 seconds after the fill. Intervals resample whole stock-days, 10,000 times.

## The first main score, replaced

Average cents per share per test order starting at the end of the line, model minus the thin-side rule. On building days every simple rule for the end of the line did best by never joining, so this only asked whether the model could beat zero there.

## A second round, written on December 27, 2026, before any 2026 day was downloaded

On the four final days the cost of joining a new line rose from 0.29 cents in 2021 to 0.40 in 2025. Two days in one week of December 2025 are a thin base for that. NASDAQ has also published three days from 2026: May 15, May 18 and June 12. I have not opened them. Same code, same stocks, same rules, no refitting. If a day has no stock that qualifies, it counts as no data.

5. **The higher cost is here to stay.** Orders joining a new line 1 millisecond after it forms, over the three 2026 days together, lose more than 0.305 cents per filled share before rebate (the best published rebate in 2025), with the whole 95% interval above it.
6. **The front still wins.** Front minus end, same stock and same moment, is above zero with its interval above zero.
7. **The model still wins at a 0.20 cent rebate.** Its average over front, middle and end beats the simple rule. The model learned on 2019, seven years earlier, so I would not be surprised if this one fails.

## Standing in both lines, written before the 2026 days were opened

If a place in line is worth about nothing, a market maker who stands in both lines all day should make about nothing too. This one does what a real one does, on real days: 100 shares in each line from 10:00 to 15:50, always joining at the back, a millisecond late on every decision, at most 500 shares held, and it pays to get out of whatever it still holds at the end. It pays 0.30 cents a share when it crosses the gap (`engine/maker.cpp`).

I tried 720 rule settings on the ten opened days (60 stock-days): when to sit out, how long a line to accept, how to lean against what it already holds, when to give up. Always quoting lost $28 a stock-day at a 0.30 cent rebate ($56 to $0), 0.031 cents a share. The best setting made $32, with a range from −$26 to $100. A setting picked on some days and used on the others lost $50.

8. **About nothing, with the best rebate.** Always quoting earns between −0.15 and +0.05 cents a share traded at a 0.30 cent rebate, over the three 2026 days.
9. **A loss without it.** At 0.20 cents it loses money, with the whole interval below zero.
10. **Tuning does not rescue it.** The best setting (sit out below 30% of the shares, join lines under half their usual size, hold up to 2,000) does not earn a profit whose whole interval is above zero at a 0.30 cent rebate.
