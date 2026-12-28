# Stand in line

On a stock exchange, orders at the same price wait in line, first come, first served. This project measures what a place in that line is worth, using every order on thirteen real NASDAQ days. A second half, **Shockwave**, asks what happens next: when one stock moves, which others follow, and how fast?

**[Stand in line](https://emmett-smith.github.io/stand-in-line/web/)** · **[Shockwave](https://emmett-smith.github.io/stand-in-line/web/shock/)** (both run in your browser)

![An order joins the line, moves up as people ahead trade or leave, and trades](screenshots/hall.gif)

## What I found

I built the method on six days from 2019. Then I wrote down four predictions, downloaded four new days from 2021 and 2025, and locked the code before opening them.

| Prediction, written before opening the new days | Result on the new days | |
| --- | --- | --- |
| Joining a new line within 1 ms costs 0.25 to 0.35¢ a share per trade, about NASDAQ's best rebate (0.30¢) | 0.337¢ (0.292 to 0.390) | Held |
| The front of the line makes money with a 0.20¢ rebate | −0.011¢ per order (−0.038 to 0.018) | **Failed** |
| The front is worth more than the end, same stock and same moment | +0.068¢ (0.055 to 0.084) | Held |
| A model that decides when to join and leave beats the best simple rule | +0.009¢ (0.003 to 0.015) | Held |

Ranges are 95%, from resampling whole stock-days. There are 18 stock-days in the test, from 9 stocks.

- **The front beat the end on 60 of 60 stock-days**, 18 of them new. It then did so on all 8 in 2026.
- **2025 looks different.** Joining a new line cost 0.40¢ there (0.33 to 0.44), more than the best published rebate. The first prediction held for the four days together, not for each year.
- **The race lasts 30 microseconds.** On the new days a fresh line was about 15% full after 10 microseconds and 98% full after 30.

![What a trade earned from each place in line](screenshots/places.jpg)

### Second round: three days from 2026

2025 made me think the higher cost was here to stay. NASDAQ had also published three days from 2026, so I wrote down more predictions, pushed them, and only then opened those days. Nothing was refitted. Only 8 stock-days qualified, from 5 stocks, so the ranges are rough.

| Prediction | Result in 2026 | |
| --- | --- | --- |
| Joining a new line costs more than 0.305¢, the best 2025 rebate, whole range above it | 0.313¢ (0.289 to 0.336) | **Failed** |
| The front is worth more than the end | +0.070¢ (0.038 to 0.106) | Held |
| The model beats the best simple rule again | +0.004¢ (−0.009 to 0.014) | **Failed** |
| A market maker in both lines all day earns between −0.15 and +0.05¢ a share with a 0.30¢ rebate | −0.001¢ (−0.145 to 0.090) | Held |
| It loses money with a 0.20¢ rebate | −0.101¢ (−0.245 to −0.010) | Held |
| The best of 720 tuned settings does not earn a clear profit | −0.018¢ (−1.65 to 0.97) | Held |

The first failure is good news for the theory: the cost went back to about what the rebate pays.

## Shockwave

![Forty pushes on the Nasdaq-100 fund, and what they set off](screenshots/shock.gif)

Every time one of 28 stocks moves, others become more likely to move. I fitted that with a Hawkes process, the model used for earthquake aftershocks, written from scratch in C++. It was fitted on two days in December 2025 and scored once on the 2026 days (1.3 million moves).

| Prediction, pushed before opening the days | Result | |
| --- | --- | --- |
| Watching other stocks improves the forecast by at least 0.2 bits a move, every day | 0.34, 0.43, 0.53 | Held |
| Told which stock moves next, it gets the direction right at least 60% of the time and beats five simple rules | 63.9% against 59.7% | Held |
| With news 100 ms old, still at least 55% and still better | 56.8% against 55.0% | Held |
| Expected number of moves within 25%, every day | −8%, −9%, −11% | Held |
| Who follows whom lasts from 2025 to 2026 (rank correlation at least 0.6) | 0.81 | Held |
| Timing alone puts at least 9 of 12 stocks next to one from their own industry | 11 of 12 | Held |

- **It finds industries it was never told about.** Chips, banks, phone companies and food companies group together from timing alone.
- **Two checks to fool it.** With each stock's clock shifted by minutes, the gain vanished. On a made-up day with known links, it found them (correlation 0.98).
- **It is not a trading signal.** Once the news is a second old, a simple rule does slightly better than the model. Most of these moves are smaller than the cost of trading them. Following is also not the same as being caused: futures in Chicago often move first, and they are not in these files.

![Who follows whom, sorted by timing alone](screenshots/industries.jpg)

## The model
A place in line is like an American option: you can walk away at any moment. The model is priced the way Longstaff and Schwartz price those options. It works backwards along real paths and learns what staying was worth, using boosted trees written from scratch in C++.

![The model's forecasts against what orders really earned](screenshots/model.jpg)

At the front of the line it traded on 18% of orders instead of 52%, and earned 0.015¢ a share per order instead of roughly nothing. In the middle and at the end, the right answer was almost always not to join, and the simple rule knew that too.

How firm is that win? These checks change one setting and refit nothing.

| Change | Model minus simple rule, ¢ a share |
| --- | ---: |
| As planned (0.20¢ rebate, priced after 10 seconds, 1 ms to react) | +0.009 (0.003 to 0.015) |
| 100 ms to react | +0.008 (0.002 to 0.014) |
| Priced after 1 second | +0.004 (−0.001 to 0.009) |
| Priced after 60 seconds | +0.013 (0.004 to 0.022) |
| No rebate | +0.031 (0.023 to 0.040) |
| 0.30¢ rebate | −0.002 (−0.008 to 0.003) |

With the biggest rebate the win disappears, because staying in line pays most of the time.

## How it works

1. **Rebuild the line.** NASDAQ publishes sample files with every order, cancel and trade of a day. `engine/book.h` replays them into the exact line at each price. As a check, 99.6% of 659,000 ordinary trades hit the order at the very front.
2. **Stand in it.** Every 60 seconds an imaginary 100-share order joins at each place. Shares ahead of it fall only when real orders ahead trade or cancel.
3. **Price the trade.** The middle price 10 seconds later against the price paid, plus the rebate.
4. **Learn when to leave.** 26 numbers describe each moment: the line ahead and behind, the other side, recent trades, and the QQQ fund's last move.

The hall on the page is a simulated exchange. It copies how often people joined, left and traded in Bank of America stock, given how long the lines were. Over 10,800 orders in it, the front earned 0.053¢ a share more than the end, against 0.068¢ on the new real days. NASDAQ's order data is not in this repository.

## What it leaves out

- The orders are imaginary, so nobody reacts to them. That is fair for 100 shares, not for 100,000.
- Trades are priced at the middle. Getting out again costs something too.
- Only stocks with a one-cent gap and long lines count. That is a small part of the market.
- NASDAQ is one of more than a dozen exchanges. A price can move elsewhere first.
- Seven test days is few, and only 8 stock-days in 2026 had lines long enough to count.

The full plans, with the predictions as written, are in [RULES.md](RULES.md) and [SHOCKWAVE_RULES.md](SHOCKWAVE_RULES.md). Not trading advice.

## Run it

```bash
python3 -m http.server      # then open localhost:8000/web/
```

To redo the study you need a C++ compiler, Python with NumPy and Numba, and patience: the files are large downloads, streamed so that only 28 stocks are kept (about 4 GB).

```bash
make -C engine
engine/all.sh               # download and keep 28 stocks
python tests/test_line.py   # a tiny made-up day with a known answer
python tests/test_gbm.py
python tests/test_features.py
engine/final.sh             # score everything
python study/late.py        # the checks in the model table
engine/more.sh              # the three 2026 days
engine/second.sh            # second round, market maker and Shockwave
```

Built with AI assistance. Ideas from [Moallemi and Yuan (2016)](https://moallemi.com/ciamac/papers/queue-value-2016.pdf) on what a queue position is worth, [Sandås (2001)](https://doi.org/10.1093/rfs/14.3.705) on the last place breaking even, and [Longstaff and Schwartz (2001)](https://doi.org/10.1093/rfs/14.1.113) on American options. [three.js](https://threejs.org) draws the blocks.
