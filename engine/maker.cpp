// A market maker on a real day: one 100-share order in each line, joined at the back like anyone else, on
// real queues. Many rule settings run side by side. Each is imaginary, so they do not see each other and the
// day does not see them.
//
// maker RAW.bin.gz OUT  < settings (one per line: thin fresh skew dump cap)
//   thin   sit in a line only while your side holds at least this share of the shares on both sides
//   fresh  join a line only while it is smaller than this times its usual size (99 = always)
//   skew   for each 100 shares already held, ask for this much more on the side that adds, less on the side
//   that sheds dump   give up and cross the gap when the side you want to leave by falls below this share (0
//   = never) cap    most shares held, in hundreds
// Every decision takes a millisecond to reach the exchange, and orders can still trade on the way.
#include "book.h"
constexpr uint64_t LAG = 1000000;
struct Rule {
  float thin, fresh, skew, dump;
  int cap;
};
struct Quote {
  bool live = false, leaving = false, joining = false;
  int px = 0, need = 100;
  uint32_t join = 0;
  int64_t ahead = 0;
  uint64_t at = 0;  // when the pending join or cancel arrives
};
struct Fill {
  uint64_t t;
  double mid;  // just before
  int dir;
};
#pragma pack(push, 1)
struct Out {
  float spread, runover, hold, cross;  // cents, summed over the day
  int32_t passive, crossed;            // shares
  int32_t most;                        // largest holding, shares
};
#pragma pack(pop)
struct Maker {
  Rule r;
  Quote q[2];
  int pos = 0, most = 0;  // hundreds of shares
  double cash = 0;        // cents, 100-share lots counted as 1
  uint64_t dumpat = 0;
  std::vector<Fill> f;
  double crossed_cost = 0;
  int crossed = 0;
  Out o{};
};
int main(int, char** v) {
  std::vector<Maker> M;
  for (Rule r; scanf("%f %f %f %f %d", &r.thin, &r.fresh, &r.skew, &r.dump, &r.cap) == 5;) {
    M.emplace_back();
    M.back().r = r;
  }
  auto R = load(v[1]);
  Book b;
  MidSeries mids;
  uint64_t lt = 0;
  double tot = 0, tight = 0, usual = 0, uw = 0, lastmid = 0;
  std::vector<std::pair<float, float>> sizes;
  bool checked = false, elig = false, halted = false, flat = false;
  const uint64_t open = hm(10, 0), stop = hm(15, 50);
  auto fill = [&](Maker& m, int s, uint64_t t) {
    int d = s == 0 ? 1 : -1;
    m.pos += d;
    m.cash -= d * m.q[s].px;
    m.f.push_back({t, lastmid, d});
    m.o.spread += d * (lastmid - m.q[s].px);
    m.q[s] = Quote{};
    m.most = std::max(m.most, std::abs(m.pos));
  };
  auto cross = [&](Maker& m, int lots) {  // sell when long, buy when short, at the other side's price
    int d = m.pos > 0 ? -1 : 1, px = d < 0 ? b.best[0] : b.best[1];
    m.pos += d * lots;
    m.cash -= double(d) * lots * px;
    m.crossed += lots;
    m.o.cross -= lots * std::fabs(px - b.mid());
  };
  for (size_t i = 0; i < R.size(); i++) {
    const Rec& r = R[i];
    if (r.t > lt) {
      if (b.ok()) {
        lastmid = b.mid();
        mids.push(lt, lastmid);
        if (lt > hm(9, 35) && lt < open) {
          double dt = r.t - lt;
          tot += dt;
          if (b.spread() == 1) tight += dt;
          sizes.push_back({float(b.L[0][b.best[0]].sh), float(dt)});
        }
        if (lt > hm(9, 35)) {  // usual size of a line, about the last ten minutes
          double dt = std::min<double>(r.t - lt, 1e10), k = std::exp(-dt / 6e11);
          usual = usual * k + (1 - k) * .5 * (b.L[0][b.best[0]].sh + b.L[1][b.best[1]].sh);
          uw = uw * k + (1 - k);
        }
      }
      if (!checked && lt >= open) {
        checked = true;
        std::sort(sizes.begin(), sizes.end());
        double w = 0, h = 0, med = 0;
        for (auto& x : sizes) w += x.second;
        for (auto& x : sizes)
          if ((h += x.second) >= w / 2) {
            med = x.first;
            break;
          }
        elig = tot && tight / tot >= 0.9 && med >= 1000 && !halted && lastmid >= 500;
        if (!elig) return 0;
      }
      if (elig && !flat && b.ok()) {
        double us = usual / std::max(uw, 1e-9);
        int64_t L[2] = {b.L[0][b.best[0]].sh, b.L[1][b.best[1]].sh};
        double all = double(L[0] + L[1]);
        for (auto& m : M) {
          if (lt >= stop || halted) {
            if (m.pos) cross(m, std::abs(m.pos));
            m.q[0] = m.q[1] = Quote{};
            continue;
          }
          if (m.dumpat && lt >= m.dumpat) {
            m.dumpat = 0;
            if (m.pos) cross(m, 1);
          }
          for (int s : {0, 1}) {
            Quote& q = m.q[s];
            int d = s == 0 ? 1 : -1;
            if (q.joining && lt >= q.at) {
              q.joining = false;
              if (b.best[s] == q.px && b.spread() >= 1) {
                q.live = true;
                q.ahead = b.L[s][q.px].sh;
                q.join = b.o.size();
                q.need = 100;
              }
            }
            if (q.leaving && lt >= q.at) q = Quote{};
            if (q.live && !q.leaving && (s == 0 ? b.best[0] > q.px : b.best[1] < q.px)) q = Quote{};
            double mine = L[s] / all, ask = m.r.thin + m.r.skew * m.pos * d;
            bool want = m.pos * d < m.r.cap && mine >= ask;
            if (q.live) {
              if (!q.leaving && !want) {
                q.leaving = true;
                q.at = lt + LAG;
              }
            } else if (!q.joining && want && L[s] < m.r.fresh * us) {
              q.joining = true;
              q.px = b.best[s];
              q.at = lt + LAG;
            }
          }
          if (m.r.dump > 0 && m.pos && !m.dumpat) {
            int s = m.pos > 0 ? 0 : 1;  // the side holding the price up, if long
            if (L[s] / all < m.r.dump) m.dumpat = lt + LAG;
          }
        }
        if (lt >= stop || halted) flat = true;
      }
      lt = r.t;
    }
    if (r.type == 'H') {
      if (r.t > hm(9, 30) && r.side != 'T') halted = true;
      continue;
    }
    int sd, px;
    if (r.type == 'P' || r.type == 'Q') {
      if (r.type == 'P' && elig && !flat)
        for (auto& m : M)
          for (int s : {0, 1}) {
            Quote& q = m.q[s];
            if (q.live && (s == 0 ? r.px < uint32_t(q.px) * 100 : r.px > uint32_t(q.px) * 100))
              fill(m, s, r.t);
          }
      continue;
    }
    int k = b.apply(r, sd, px);
    if (!elig || flat) continue;
    bool exec = r.type == 'E';
    for (auto& m : M)
      for (int s : {0, 1}) {
        Quote& q = m.q[s];
        if (!q.live) continue;
        int d = s == 0 ? 1 : -1;
        if (r.type == 'A') {
          if (sd != s && d * (q.px - px) >= 0) fill(m, s, r.t);
        } else if (sd == s) {
          if (px == q.px) {
            if (r.id < q.join)
              q.ahead -= k;
            else if (exec && q.ahead <= 0 && (q.need -= k) <= 0)
              fill(m, s, r.t);
          } else if (exec && d * (q.px - px) > 0)
            fill(m, s, r.t);
        }
      }
  }
  if (!elig) return 0;
  FILE* g = fopen(v[2], "wb");
  for (auto& m : M) {
    for (auto& f : m.f) m.o.runover += f.dir * (mids.at(std::min(f.t + 10 * SEC, stop)) - f.mid);
    m.o.hold = m.cash - m.o.spread - m.o.runover - m.o.cross;
    m.o.passive = m.f.size() * 100;
    m.o.crossed = m.crossed * 100;
    m.o.most = m.most * 100;
    for (float* x : {&m.o.spread, &m.o.runover, &m.o.hold, &m.o.cross}) *x *= 100;
    if (m.pos) fprintf(stderr, "%s not flat\n", v[1]);
    fwrite(&m.o, sizeof(Out), 1, g);
  }
  fclose(g);
}
