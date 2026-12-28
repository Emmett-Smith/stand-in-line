// flow OUT.json RAW1 RAW2 ...   How often people join, leave and trade, depending on how long the lines are.
// Same idea as the queue-reactive model of Huang, Lehalle and Rosenbaum (2015). Only averages leave this
// program.
#include <map>

#include "book.h"
const int EDGE[9] = {500, 1000, 2000, 3500, 5000, 7500, 10000, 15000, 25000};
int bk(int64_t q) {
  int i = 0;
  while (i < 9 && q >= EDGE[i]) i++;
  return i;
}
int rt(int64_t own, int64_t opp) { return own < opp * 0.5 ? 0 : own <= opp * 2 ? 1 : 2; }
struct Q {
  std::vector<float> v;
  void add(float x) { v.push_back(x); }
  void out(FILE* g, const char* n, int k = 60) {
    std::sort(v.begin(), v.end());
    fprintf(g, "\"%s\":[", n);
    for (int i = 0; i < k; i++)
      fprintf(g, "%s%.0f", i ? "," : "", v.empty() ? 0 : v[size_t((i + .5) / k * v.size())]);
    fprintf(g, "],\n");
  }
};
int main(int c, char** v) {
  double T[10][12] = {}, A[10][12] = {}, C[10][12] = {}, M[10][12] = {}, T2[4][10] = {}, A2[4][10] = {},
         C2[4][10] = {};
  double gapT = 0, gapSame = 0, gapOther = 0;
  double rank[10] = {};
  Q jn, ln, ts0, ts1, ts2, sa, sc, sm, first, second, burst, line, dur;
  double secs = 0;
  long moves = 0, rev = 0;
  for (int a = 2; a < c; a++) {
    auto R = load(v[a]);
    Book b;
    int sd, px;
    uint64_t lt = 0;
    int was[2] = {0, 0}, vac = -1;
    uint64_t tradet = 0;
    int tradesd = -1;
    double tsum = 0;
    double lastmid = 0;
    int lastdir = 0;
    uint64_t hitat[2] = {0, 0};
    auto heat = [&](int s, uint64_t t) {
      uint64_t a = t - hitat[s], z = t - hitat[1 - s];
      return a < 50000000 ? 3 : a < SEC && a <= z ? 1 : z < SEC ? 2 : 0;
    };
    struct Bu {
      uint64_t t = 0;
      double n = 0, sh = 0;
      int i = 0;
      double q = 1;
    };
    Bu bu[2][3];
    auto flush = [&](int s, int k) {
      Bu& z = bu[s][k];
      if (z.n) {
        if (k == 0)
          jn.add(z.n);
        else if (k == 1)
          ln.add(z.n);
        else {
          sm.add(z.sh);
          (z.q < 2000 ? ts0 : z.q < 7500 ? ts1 : ts2).add(std::min(1000.0, 1000 * z.sh / z.q));
        }
      }
      z.n = 0;
      z.sh = 0;
    };
    auto put = [&](int s, int k, uint64_t t, double sh, double q, double (*N)[12], int i, int j) {
      Bu& z = bu[s][k];
      if (!z.n || t - z.t > 1000000) {
        flush(s, k);
        N[i][j]++;
        z.q = std::max(1.0, q);
      }
      z.t = t;
      z.n++;
      z.sh += sh;
    };
    struct Born {
      uint64_t t;
      int s, px;
    };
    std::vector<Born> bw;
    size_t bi = 0;
    for (auto& r : R) {
      bool in = r.t > hm(10, 0) && r.t < hm(15, 50);
      if (r.t > lt && lt > hm(10, 0) && r.t < hm(15, 50) && b.ok()) {
        double dt = (r.t - lt) / 1e9;
        secs += dt;
        int64_t q[2] = {b.L[0][b.best[0]].sh, b.L[1][b.best[1]].sh};
        if (b.spread() == 1) {
          for (int s : {0, 1}) {
            T[bk(q[s])][rt(q[s], q[1 - s]) + 3 * heat(s, lt)] += dt;
            for (int d = 1; d <= 3; d++) T2[d][bk(b.L[s][b.best[s] + (s ? d : -d)].sh)] += dt;
          }
          vac = -1;
        } else
          gapT += dt;
        for (int s : {0, 1}) {
          if (was[s] && b.best[s] != was[s]) {
            bool better = s == 0 ? b.best[s] > was[s] : b.best[s] < was[s];
            if (better && b.spread() == 1) bw.push_back({lt + 100000, s, b.best[s]});
            if (!better) vac = s;
          }
          was[s] = b.best[s];
        }
        while (bi < bw.size() && bw[bi].t < r.t) {
          if (b.best[bw[bi].s] == bw[bi].px) {
            burst.add(b.L[bw[bi].s][bw[bi].px].sh);
          }
          bi++;
        }
        double m = b.mid();
        if (b.spread() == 1 && m != lastmid) {
          if (lastmid) {
            int dir = m > lastmid ? 1 : -1;
            moves++;
            if (lastdir && dir != lastdir) rev++;
            lastdir = dir;
            second.add(b.L[dir > 0 ? 1 : 0][b.best[dir > 0 ? 1 : 0]].sh);
          }
          lastmid = m;
        }
      }
      if (r.type == 'P' || r.type == 'Q' || r.type == 'H') continue;
      bool ok = in && b.ok() && b.spread() == 1;
      int s = Book::s(r.side), p = r.type == 'A' ? int(r.px / 100) : b.o[r.id].px;
      int64_t own = 0, opp = 0;
      if (ok) {
        own = b.L[s][b.best[s]].sh;
        opp = b.L[1 - s][b.best[1 - s]].sh;
      }
      if (in && b.ok() && b.spread() == 2 && r.type == 'A' && (s == 0 ? p > b.best[0] : p < b.best[1]) &&
          vac >= 0) {
        (s == vac ? gapSame : gapOther)++;
        first.add(r.sh);
      }
      if (ok) {
        int d = std::abs(p - b.best[s]);
        bool deeper = s == 0 ? p <= b.best[0] : p >= b.best[1];
        if (deeper && d == 0) {
          int i = bk(own), j = rt(own, opp) + 3 * heat(s, r.t);
          if (r.type == 'A') {
            put(s, 0, r.t, r.sh, own, A, i, j);
            sa.add(r.sh);
          } else if (r.type == 'E') {
            put(s, 2, r.t, r.sh, own, M, i, j);
            hitat[s] = r.t;
          } else {
            put(s, 1, r.t, 0, own, C, i, j);
            int64_t k = r.type == 'D' ? b.o[r.id].sh : r.sh;
            sc.add(k);
            int64_t ah = 0;
            uint32_t x = b.L[s][p].head;
            int g = 0;
            while (x != r.id && x != ~0u && g++ < 4000) {
              ah += b.o[x].sh;
              x = b.o[x].next;
            }
            rank[std::min(9, int(10.0 * ah / std::max<int64_t>(1, own)))]++;
          }
        } else if (deeper && d <= 3) {
          int i = bk(b.L[s][p].sh);
          if (r.type == 'A')
            A2[d][i]++;
          else if (r.type != 'E')
            C2[d][i]++;
        }
      }
      b.apply(r, sd, px);
      lt = r.t;
      if (in && (r.id & 1023) == 0 && b.ok() && b.spread() == 1) line.add(b.L[0][b.best[0]].sh);
    }
  }
  FILE* g = fopen(v[1], "w");
  fprintf(g, "{\"edges\":[");
  for (int i = 0; i < 9; i++) fprintf(g, "%s%d", i ? "," : "", EDGE[i]);
  fprintf(g, "],\n");
  auto mat = [&](const char* n, double N[10][12]) {
    fprintf(g, "\"%s\":[", n);
    for (int i = 0; i < 10; i++) {
      fprintf(g, "%s[", i ? "," : "");
      for (int j = 0; j < 12; j++) fprintf(g, "%s%.5f", j ? "," : "", T[i][j] > 5 ? N[i][j] / T[i][j] : -1);
      fprintf(g, "]");
    }
    fprintf(g, "],\n");
  };
  mat("join", A);
  mat("leave", C);
  mat("trade", M);
  auto m2 = [&](const char* n, double N[4][10]) {
    fprintf(g, "\"%s\":[", n);
    for (int d = 1; d < 4; d++) {
      fprintf(g, "%s[", d > 1 ? "," : "");
      for (int i = 0; i < 10; i++) fprintf(g, "%s%.5f", i ? "," : "", T2[d][i] > 5 ? N[d][i] / T2[d][i] : -1);
      fprintf(g, "]");
    }
    fprintf(g, "],\n");
  };
  m2("join_deep", A2);
  m2("leave_deep", C2);
  double rs = 0;
  for (double x : rank) rs += x;
  fprintf(g, "\"leave_from\":[");
  for (int i = 0; i < 10; i++) fprintf(g, "%s%.4f", i ? "," : "", rank[i] / rs);
  fprintf(g, "],\n");
  sa.out(g, "join_size");
  sc.out(g, "leave_size");
  sm.out(g, "trade_size");
  jn.out(g, "join_count");
  ln.out(g, "leave_count");
  ts0.out(g, "trade_share_short");
  ts1.out(g, "trade_share_mid");
  ts2.out(g, "trade_share_long");
  first.out(g, "first_size");
  burst.out(g, "line_after_100us");
  second.out(g, "far_line_after_move");
  line.out(g, "line");
  fprintf(g,
          "\"gap_refill_same_per_s\":%.3f,\"gap_refill_other_per_s\":%.3f,\"gap_share\":%.4f,\"moves_per_"
          "hour\":%.1f,\"reversal\":%.3f,\"seconds\":%.0f}\n",
          gapSame / gapT, gapOther / gapT, gapT / secs, moves / secs * 3600, double(rev) / moves, secs);
  fclose(g);
}
