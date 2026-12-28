# Shockwave: rules, written before the 2026 days were opened

**Question.** When one stock moves, which others move next, which way, and how soon? How much of a day's movement is an echo of earlier movement?

**Data.** The same NASDAQ files and 28 stocks as Stand in line. A move is when the middle price has gone at least one cent and at least 0.01% since the last move, from 9:35 to 15:55. That is 60,000 to 200,000 moves a day.

| Used for | Days |
| --- | --- |
| Building | six days in 2019, 2021-07-13, 2021-08-13, 2025-12-08, 2025-12-09 |
| Final test, opened once | 2026-05-15, 2026-05-18, 2026-06-12 |

**Model.** A Hawkes process, the model used for earthquake aftershocks. Each stock's chance of moving up or down is a base rate for the time of day plus a push from every earlier move of every stock. The push depends on who moved, which way, and how long ago (12 lag bins from 10 microseconds to 10 minutes). It is fitted by expectation-maximisation, written from scratch in C++. Pairs with little data are pulled towards the average pair, with the weight of 500 moves.

**Final fit.** On 2025-12-08 and 2025-12-09 only, then scored on the 2026 days with nothing refitted.

**What it has to beat.** The same model with only the stock's own past. And five simple rules for the direction: same way as the last move of any stock, same way as QQQ last went, back from its own last move, and the majority of all moves in the last 10 milliseconds or the last second. I compare with whichever of the five turns out best on the final days.

**Checks done while building** (`study/shock/checks.py`)

- Fit on one day, score a later one: 61% to 67% of directions right, against 54% to 60% for the best simple rule.
- Placebo: shift each stock's clock by a different number of minutes. The gain from other stocks goes from 0.47 bits a move to slightly below zero. The model still gives other stocks 6% of the credit, so that much of any share I report is noise.
- Known answer: on a simulated day the model finds the pushes between stocks with a correlation of 0.98 with the true ones.

## Predictions

1. Other stocks matter: the full model beats the own-past model by at least 0.2 bits per move on each of the three days.
2. Told which stock moves and what came before, the model gets the direction right at least 60% of the time over the three days, and beats the best simple rule with the whole 95% interval of the difference above zero.
3. Late is still useful: ignoring the last 100 milliseconds, it still gets at least 55% right and beats the best simple rule given the same delay, interval above zero.
4. The number of moves it expects is within 25% of the number that happen, on each day.
5. The map of who follows whom lasts: the strength of all pairs within 10 milliseconds, fitted on 2025 and refitted on 2026, has a rank correlation of at least 0.6. Between neighbouring days it is 0.88, and across two to six years 0.37 to 0.49.
6. The map finds industries from timing alone. Before looking at 2026 I named four groups: chips (NVDA, AMD, MU, INTC), banks (BAC, C, WFC), telecom and cable (T, VZ, CMCSA), food (KO, KHC). Refitted on the 2026 days, the closest partner of at least 9 of these 12 stocks is in its own group. Luck would give about 1. On 2025 it was 11.

"Closest" means the pushes between two stocks within 10 milliseconds, both ways, divided by what their overall activity would suggest.

Intervals resample ten-minute blocks, 10,000 times.

**What this cannot show.** Followed is not caused. Futures trade in Chicago and other exchanges trade the same stocks, and none of that is in these files. Two stocks reacting to the same unseen news look like one following the other.
