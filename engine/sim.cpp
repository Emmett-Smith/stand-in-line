// sim mid   RAW.bin.gz OUT.mid                       price path of a stock (used for the QQQ signal)
// sim probe RAW.bin.gz QQQ.mid OUTPREFIX [every_s] [places 0-4] [keep states 0/1] [min seconds between new
// lines]   puts imaginary 100-share orders in the real line
#include <cstring>

#include "book.h"
constexpr int NF = 26;
const char* NAMES =
    "ahead_log,ahead_frac,behind_log,opp_log,imbalance,ahead_vs_usual,opp_vs_usual,next_level_log,opp_next_"
    "level_log,spread,"
    "hit_1s,hit_10s,lift_1s,lift_10s,add_1s,cancel_1s,opp_cancel_1s,ret_1s,ret_10s,ret_60s,qqq_01s,qqq_1s,"
    "qqq_10s,since_move,vol_5m,waited";
struct Decay {
  double v = 0;
  uint64_t t = 0;
  double tau;
  Decay(double s) : tau(s * 1e9) {}
  void add(uint64_t n, double x) {
    v = get(n) + x;
    t = n;
  }
  double get(uint64_t n) const { return v * exp(-double(n - t) / tau); }
};
struct Probe {
  uint32_t join;
  int sd, px, place;
  int64_t ahead, need;
  uint64_t t0, last;
  bool dirty, live;
  int moment;
  int64_t la, lo, lb;
  int lq;
  uint32_t rec;
};
#pragma pack(push, 1)
struct OutO {
  int32_t moment;
  uint8_t side, place, end;
  int32_t px;
  uint64_t t0, t1;
  float pay1, pay10, pay60;
  uint32_t first, n;
  int32_t ahead0, level0;
};
#pragma pack(pop)
int main(int c, char** v) {
  std::string mode = v[1];
  auto R = load(v[2]);
  Book b;
  MidSeries mids;
  int sd, px;
  if (mode == "mid") {
    for (auto& r : R) {
      if (r.type == 'P' || r.type == 'Q' || r.type == 'H') continue;
      b.apply(r, sd, px);
      if (r.t > hm(9, 25) && r.t < hm(16, 0) && b.ok()) mids.push(r.t, b.mid());
    }
    mids.save(v[3]);
    printf("%zu price changes, last %.2f\n", mids.t.size(), mids.m.empty() ? 0 : mids.m.back() / 100);
    return 0;
  }
  MidSeries q;
  if (!q.read(v[3])) {
    fprintf(stderr, "no QQQ path\n");
    return 2;
  }
  std::string out = v[4];
  uint64_t every = (c > 5 ? atoi(v[5]) : 60) * SEC;
  const char* places = c > 6 ? v[6] : "01234";
  bool keep = c <= 7 || atoi(v[7]);
  std::vector<Probe> P;
  std::vector<OutO> O;
  std::vector<_Float16> F;
  std::vector<uint64_t> T;
  std::vector<uint32_t> W;
  std::vector<int> live;
  uint64_t lt = 0, next = hm(10, 0) + 7 * SEC;
  const uint64_t stop = hm(15, 50), life = 300 * SEC;
  int moment = 0;
  double tot = 0, tight = 0;
  std::vector<std::pair<float, float>> sizes;
  uint64_t ex = 0, exhead = 0, bad = 0;
  bool elig = false, checked = false, halted = false;
  Decay hit1[2] = {1, 1}, hit10[2] = {10, 10}, add1[2] = {1, 1}, can1[2] = {1, 1};
  Decay usual[2] = {600, 600};
  Decay usualw(600);
  uint64_t lastmove = 0;
  float lastmid = 0;
  Decay var(300);
  auto record = [&](Probe& p, uint64_t t) {
    int s = p.sd, z = 1 - s;
    double lvl = b.L[s][p.px].sh;
    int64_t behind = std::max<int64_t>(0, (int64_t)lvl - p.ahead);
    int ob = b.best[z];
    double opp = b.L[z][ob].sh;
    int dir = s == 0 ? 1 : -1;
    double us = std::max(100.0, usual[s].get(t) / std::max(1e-9, usualw.get(t))),
           uo = std::max(100.0, usual[z].get(t) / std::max(1e-9, usualw.get(t)));
    float m = b.mid();
    auto rel = [&](uint64_t d) {
      float a = mids.at(t - d);
      return std::isnan(a) ? 0.f : dir * (m - a);
    };
    float qm = q.at(t);
    auto qr = [&](uint64_t d) {
      float a = q.at(t - d);
      return (std::isnan(a) || std::isnan(qm)) ? 0.f : float(dir * 1e4 * (qm - a) / a);
    };
    auto lg = [](double x) { return (float)log1p(std::max(0.0, x) / 100); };
    float f[NF] = {lg(p.ahead),
                   (float)(p.ahead / std::max(1.0, lvl + 100)),
                   lg(behind),
                   lg(opp),
                   (float)((lvl + 100) / (lvl + 100 + opp)),
                   (float)log((p.ahead + 100) / us),
                   (float)log((opp + 100) / uo),
                   lg(b.L[s][p.px - dir].sh),
                   lg(b.L[z][ob + (z == 1 ? 1 : -1)].sh),
                   (float)b.spread(),
                   lg(hit1[s].get(t)),
                   lg(hit10[s].get(t)),
                   lg(hit1[z].get(t)),
                   lg(hit10[z].get(t)),
                   lg(add1[s].get(t)),
                   lg(can1[s].get(t)),
                   lg(can1[z].get(t)),
                   rel(SEC),
                   rel(10 * SEC),
                   rel(60 * SEC),
                   qr(SEC / 10),
                   qr(SEC),
                   qr(10 * SEC),
                   (float)log1p((t - lastmove) / 1e9),
                   (float)sqrt(var.get(t)),
                   (float)log1p((t - p.t0) / 1e9)};
    F.insert(F.end(), f, f + NF);
    T.push_back(t);
    W.push_back(p.rec);
    O[p.rec].n++;
    p.last = t;
    p.la = p.ahead;
    p.lo = opp;
    p.lb = behind;
    p.lq = ob;
    p.dirty = false;
  };
  auto finish = [&](Probe& p, uint64_t t, int how) {
    p.live = false;
    O[p.rec].end = how;
    O[p.rec].t1 = t;
  };

  auto place = [&](int s, int bp, int pl, int64_t acc, uint32_t j, uint64_t t) {
    Level& l = b.L[s][bp];
    Probe p{};
    p.join = j;
    p.sd = s;
    p.px = bp;
    p.place = pl;
    p.ahead = acc;
    p.need = 100;
    p.t0 = t;
    p.live = true;
    p.moment = moment;
    p.rec = O.size();
    O.push_back(
        {moment, (uint8_t)s, (uint8_t)pl, 0, bp, t, 0, NAN, NAN, NAN, 0, 0, (int32_t)acc, (int32_t)l.sh});
    P.push_back(p);
    live.push_back(P.size() - 1);
    if (keep) record(P.back(), t);
  };
  // places 5-9: a new line has just formed at a better price; join its end after 0.1 ms, 1 ms, 0.01 ms, 100
  // ms or 1 s (in that order)
  struct Late {
    uint64_t t;
    int s, px, moment;
  };
  std::vector<Late> wait[5];
  size_t wp[5] = {0};
  const uint64_t delay[5] = {100000, 1000000, 10000, 100000000, SEC};
  int was[2] = {0, 0};
  uint64_t lastborn[2] = {0, 0};
  const uint64_t gap = (c > 8 ? atoi(v[8]) : 5) * SEC;
  for (size_t i = 0; i < R.size(); i++) {
    const Rec& r = R[i];
    if (r.t > lt) {  // everything at the last instant is known: look at it now
      if (b.ok()) {
        double m = b.mid();
        if (m != lastmid) {
          if (lastmid) var.add(lt, (m - lastmid) * (m - lastmid));
          lastmid = m;
          lastmove = lt;
          mids.push(lt, m);
        }
        if (lt > hm(9, 35) && lt < hm(16, 0)) {
          double dt = std::min(r.t, hm(16, 0)) - lt;
          usualw.add(lt, dt * 1e-6);
          for (int s : {0, 1}) usual[s].add(lt, dt * 1e-6 * b.L[s][b.best[s]].sh);
          if (lt < hm(10, 0)) {
            tot += dt;
            if (b.spread() == 1) tight += dt;
            sizes.push_back({(float)b.L[0][b.best[0]].sh, (float)dt});
          }
        }
      }
      if (!checked && lt >= hm(10, 0)) {
        checked = true;
        std::sort(sizes.begin(), sizes.end());
        double w = 0, h = 0;
        float med = 0;
        for (auto& x : sizes) w += x.second;
        for (auto& x : sizes) {
          h += x.second;
          if (h >= w / 2) {
            med = x.first;
            break;
          }
        }
        double fr = tot ? tight / tot : 0;
        elig = fr >= 0.9 && med >= 1000 && !halted && lastmid >= 500;
        printf("{\"file\":\"%s\",\"tight\":%.4f,\"line\":%.0f,\"price\":%.2f,\"used\":%s}\n", v[2], fr, med,
               lastmid / 100, elig ? "true" : "false");
        if (!elig) return 0;
      }
      if (elig && b.ok()) {
        for (int k : live) {
          Probe& p = P[k];
          if (!p.live) continue;
          int s = p.sd;
          bool away = s == 0 ? b.best[0] > p.px : b.best[1] < p.px;
          if (away) {
            finish(p, lt, 2);
            continue;
          }
          if (lt - p.t0 > life || lt >= hm(15, 58)) {
            finish(p, lt, 3);
            continue;
          }
          int64_t opp = b.L[1 - s][b.best[1 - s]].sh, beh = std::max<int64_t>(0, b.L[s][p.px].sh - p.ahead);
          auto ch = [](int64_t a, int64_t z, double f) {
            return std::llabs(a - z) > f * std::max<int64_t>(200, z);
          };
          if (keep && (lt - p.last >= 3 * SEC || b.best[1 - s] != p.lq ||
                       ch(p.ahead, p.la, p.dirty ? .1 : .2) || ch(opp, p.lo, .2) || ch(beh, p.lb, .35)))
            record(p, lt);
        }
        live.erase(std::remove_if(live.begin(), live.end(), [&](int k) { return !P[k].live; }), live.end());
        if (lt >= next && lt < stop && !halted) {
          while (next <= lt) next += every;
          if (b.spread() == 1) {
            for (int s : {0, 1})
              for (int pl = 0; pl < 5; pl++)
                if (strchr(places, '0' + pl)) {
                  int bp = b.best[s];
                  Level& l = b.L[s][bp];
                  int64_t want = l.sh * pl / 4, acc = 0;
                  uint32_t id = l.head, j = 0;
                  while (id != ~0u && acc < want) {
                    acc += b.o[id].sh;
                    j = id + 1;
                    id = b.o[id].next;
                  }
                  if (pl == 4) {
                    acc = l.sh;
                    j = b.o.size();
                  }
                  place(s, bp, pl, acc, j, lt);
                }
            moment++;
          }
        }
      }
      if (elig && b.ok() && !halted) {  // new lines
        for (int s : {0, 1}) {
          bool born = was[s] && (s == 0 ? b.best[0] > was[0] : b.best[1] < was[1]);
          was[s] = b.best[s];
          if (born && lt < stop && lt - lastborn[s] >= gap && b.spread() == 1) {
            lastborn[s] = lt;
            bool any = false;
            for (int k = 0; k < 5; k++)
              if (strchr(places, '5' + k)) {
                wait[k].push_back({lt + delay[k], s, b.best[s], moment});
                any = true;
              }
            moment += any;
          }
        }
        for (int k = 0; k < 5; k++)
          while (wp[k] < wait[k].size() && wait[k][wp[k]].t < r.t) {
            Late w = wait[k][wp[k]++];
            if (b.best[w.s] != w.px || b.spread() != 1) continue;
            int keepm = moment;
            moment = w.moment;
            place(w.s, w.px, 5 + k, b.L[w.s][w.px].sh, b.o.size(), std::max(w.t, lt));
            moment = keepm;
          }
      }
      lt = r.t;
    }
    if (r.type == 'H') {
      if (r.t > hm(9, 30) && r.side != 'T') halted = true;
      continue;
    }
    if (r.type == 'P' || r.type == 'Q') {
      if (r.type == 'P' && elig) {
        px = r.px / 100;
        for (int k : live) {
          Probe& p = P[k]; if(p.live&&(p.sd==0?r.px<(uint32_t)p.px*100:r.px>(uint32_t)p.px*100))
            finish(p, r.t, 1);
        }
      }
      continue;
    }
    // 'C' trades happen at a hidden better price, so they skip the visible line: treated as an order leaving,
    // not as the line moving
    if (r.type == 'E' && r.t > hm(9, 30) && r.t < hm(16, 0)) {
      int s0 = Book::s(r.side);
      int p0 = b.o[r.id].px;
      ex++;
      if (b.in(p0) && b.L[s0][p0].head == r.id) exhead++;
      if (p0 != b.best[s0]) bad++;
    }
    int k = b.apply(r, sd, px);
    if (r.t > hm(9, 30)) {
      if (r.type == 'E') {
        hit1[sd].add(r.t, k);
        hit10[sd].add(r.t, k);
      } else if (r.type == 'A') {
        if (px == b.best[sd]) add1[sd].add(r.t, r.sh);
      } else if ((sd == 0 ? px >= b.best[0] : px <= b.best[1]))
        can1[sd].add(r.t, k);
    }
    if (!live.empty())
      for (int kk : live) {
        Probe& p = P[kk];
        if (!p.live) continue;
        int dir = p.sd == 0 ? 1 : -1;
        if (r.type == 'A') {
          if (sd != p.sd && dir * (p.px - px) >= 0) finish(p, r.t, 1);
        }  // a new opposite order that would have traded with us
        else if (sd == p.sd) {
          bool exec = r.type == 'E';
          if (px == p.px) {
            if (r.id < p.join)
              p.ahead -= k;
            else if (exec && p.ahead <= 0) {
              p.need -= k;
              if (p.need <= 0) finish(p, r.t, 1);
            }
            if (exec) p.dirty = true;
          } else if (exec && dir * (p.px - px) > 0)
            finish(p, r.t, 1);
        }
      }  // someone traded at a worse price, so we traded first
  }
  for (int k : live)
    if (P[k].live) finish(P[k], lt, 3);
  int n[4] = {0};
  for (auto& x : O) {
    n[x.end]++;
    if (x.end == 1) {
      int d = x.side == 0 ? 1 : -1;
      auto pay = [&](uint64_t h) { return float(d * (mids.at(std::min(x.t1 + h, hm(15, 59))) - x.px)); };
      x.pay1 = pay(SEC);
      x.pay10 = pay(10 * SEC);
      x.pay60 = pay(60 * SEC);
    }
  }
  FILE* g = fopen((out + ".orders").c_str(), "wb");
  fwrite(O.data(), sizeof(OutO), O.size(), g);
  fclose(g);
  g = fopen((out + ".states").c_str(), "wb");
  fwrite(F.data(), 2, F.size(), g);
  fclose(g);
  g = fopen((out + ".times").c_str(), "wb");
  fwrite(T.data(), 8, T.size(), g);
  fclose(g);
  g = fopen((out + ".owner").c_str(), "wb");
  fwrite(W.data(), 4, W.size(), g);
  fclose(g);
  printf(
      "{\"file\":\"%s\",\"orders\":%zu,\"filled\":%d,\"left_behind\":%d,\"timed_out\":%d,\"states\":%zu,"
      "\"executions\":%llu,\"at_head_of_line\":%.5f,\"off_best\":%llu}\n",
      v[2], O.size(), n[1], n[2], n[3], T.size(), ex, ex ? double(exhead) / ex : 0, bad);
  (void)NAMES;
}
