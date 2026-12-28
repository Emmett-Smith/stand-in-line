// Aftershocks between stocks. Each stock's chance of moving up or down right now is a base rate plus a push
// from every recent move of every stock, depending on who moved, which way and how long ago (a Hawkes
// process, the model used for earthquake aftershocks). Pushes are free numbers per lag bin, so no curve shape
// is assumed.
//
// Fitted by expectation-maximisation: split the credit for every move between the base rate and earlier moves
// in proportion to their push, add up the credit, repeat.
//
// shock fit   MODEL mode late_ns pull DAY...    mode: all | own | none. late_ns: ignore anything newer than
// this shock score MODEL DAY OUT                     one row per move, see struct Row
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <string>
#include <thread>
#include <vector>
#pragma pack(push, 1)
struct Move {
  uint64_t t;
  int16_t s;
  int8_t dir;
  uint8_t pad;
  float bp;
};
struct Row {
  uint64_t t;
  int16_t s;     // who really moved
  int8_t dir;    // which way
  int8_t gdir;   // the model's guess for the way, had it been told who moved
  int16_t gs;    // the model's guess for who moves, with
  int8_t gsdir;  // its direction
  uint8_t pad;
  float rate;       // the model's rate for what really happened, per second
  float other;      // its rate for the same stock going the other way
  float total;      // its rate for any move at all
  float credit[4];  // share of the credit: base, own earlier moves, QQQ, other stocks
};
#pragma pack(pop)
constexpr int S = 28, K = 12, SHARED = 10,
              BASE = 38;  // stocks, lag bins, bins every stock has, ten-minute bins
constexpr double EDGE[K + 1] = {0, 1e4, 3e4, 1e5, 3e5, 1e6, 3e6, 1e7, 1e8, 1e9, 1e10, 1e11, 6e11};  // ns
constexpr double OPEN = (9 * 60 + 35) * 60e9;
constexpr int QQQ = 20;
struct Model {
  double a[S][S][2][K];  // [who moves][who moved][same way, other way][lag], per second
  double mu[S][BASE];    // base rate, per second and per direction
  double late;
};
using Moves = std::vector<Move>;
Moves load(const char* f) {
  FILE* g = fopen(f, "rb");
  if (!g) {
    perror(f);
    exit(2);
  }
  fseek(g, 0, SEEK_END);
  Moves m(ftell(g) / sizeof(Move));
  rewind(g);
  if (fread(m.data(), sizeof(Move), m.size(), g) != m.size()) exit(2);
  fclose(g);
  return m;
}
int bin(uint64_t t) { return std::clamp(int((t - OPEN) / 600e9), 0, BASE - 1); }
// How many moves of each kind lie in each lag bin before now. Slides forward in time.
struct Window {
  const Moves& m;
  std::array<size_t, K + 1> at{};
  std::vector<int> c;  // [k][stock][dir]
  Window(const Moves& m) : m(m), c(K * S * 2) {}
  int& n(int k, int s, int d) { return c[(k * S + s) * 2 + d]; }
  // edge k passes move i once the move is at least EDGE[k] old. Edge 0 needs strictly earlier.
  void to(uint64_t t) {
    for (int k = K; k >= 0; k--)
      while (at[k] < m.size() && m[at[k]].t<t&& double(t - m[at[k]].t)> EDGE[k]) {
        const Move& x = m[at[k]++];
        int d = x.dir > 0;
        if (k < K) n(k, x.s, d)++;
        if (k > 0) n(k - 1, x.s, d)--;
      }
  }
};
struct Hit {
  uint16_t who;  // stock*2 + (0 same way, 1 other way)
  uint8_t k;
  uint16_t n;
};
bool allowed(int b, int a, int k, int mode, double late) {
  if (EDGE[k] < late - 1) return false;
  if (mode == 2) return false;
  return a == b || (mode == 0 && k < SHARED);
}
int main(int argc, char** v) {
  std::string cmd = v[1];
  static Model M;
  if (cmd == "fit") {
    int mode = !strcmp(v[3], "all") ? 0 : !strcmp(v[3], "own") ? 1 : 2;
    M.late = atof(v[4]);
    double pull = atof(v[5]);
    std::vector<Moves> D;
    for (int i = 6; i < argc; i++) D.push_back(load(v[i]));
    double seen[S] = {};
    for (auto& m : D)
      for (auto& x : m) seen[x.s]++;
    // what stood in the window before each move, by the stock that moved
    struct Ev {
      uint32_t from, to;
      int b;
    };
    std::vector<Hit> H[S];
    std::vector<Ev> E[S];
    for (auto& m : D) {
      Window w(m);
      for (auto& x : m) {
        w.to(x.t);
        uint32_t f = H[x.s].size();
        int up = x.dir > 0;
        for (int k = 0; k < K; k++)
          for (int a = 0; a < S; a++)
            if (allowed(x.s, a, k, mode, M.late))
              for (int o = 0; o < 2; o++)
                if (int n = w.n(k, a, up ^ o))
                  H[x.s].push_back({uint16_t(a * 2 + o), uint8_t(k), uint16_t(n)});
        E[x.s].push_back({f, uint32_t(H[x.s].size()), bin(x.t)});
      }
    }
    double width[K], exposure = 1200.0 * D.size();
    for (int k = 0; k < K; k++) width[k] = (EDGE[k + 1] - EDGE[k]) / 1e9;
    double mean = 0;
    for (double n : seen) mean += n / S;
    for (int b = 0; b < S; b++) {
      for (double& u : M.mu[b]) u = seen[b] / (exposure * BASE) * .5 + 1e-9;
      for (int a = 0; a < S; a++)
        for (int o = 0; o < 2; o++)
          for (int k = 0; k < K; k++)
            M.a[b][a][o][k] =
                allowed(b, a, k, mode, M.late) ? .02 / width[k] * std::max(seen[b], 1.) / mean : 0;
    }
    static double C[S][S][2][K], B[S][BASE];
    double last = -1e99;
    for (int it = 0; it < 400; it++) {
      memset(C, 0, sizeof C);
      memset(B, 0, sizeof B);
      double ll[S] = {};
      auto one = [&](int b) {
        for (auto& e : E[b]) {
          double l = M.mu[b][e.b];
          for (uint32_t i = e.from; i < e.to; i++) {
            const Hit& h = H[b][i];
            l += h.n * M.a[b][h.who >> 1][h.who & 1][h.k];
          }
          ll[b] += std::log(l);
          B[b][e.b] += M.mu[b][e.b] / l;
          for (uint32_t i = e.from; i < e.to; i++) {
            const Hit& h = H[b][i];
            C[b][h.who >> 1][h.who & 1][h.k] += h.n * M.a[b][h.who >> 1][h.who & 1][h.k] / l;
          }
        }
      };
      std::vector<std::thread> T;
      for (int j = 0; j < 3; j++)
        T.emplace_back([&, j] {
          for (int b = j; b < S; b += 3) one(b);
        });
      for (auto& t : T) t.join();
      // a pair with little data is pulled towards the average pair, scaled by how busy the stock is
      double num[2][2][K] = {}, den[2][K] = {};
      for (int b = 0; b < S; b++)
        for (int a = 0; a < S; a++)
          for (int k = 0; k < K; k++) {
            den[a == b][k] += seen[a] * width[k] * seen[b] / mean;
            for (int o = 0; o < 2; o++) num[a == b][o][k] += C[b][a][o][k];
          }
      double tot = 0;
      for (int b = 0; b < S; b++) {
        tot += ll[b];
        for (int j = 0; j < BASE; j++) M.mu[b][j] = (B[b][j] + 1e-3) / exposure;
        for (int a = 0; a < S; a++)
          for (int k = 0; k < K; k++)
            for (int o = 0; o < 2; o++)
              if (allowed(b, a, k, mode, M.late)) {
                double prior = den[a == b][k] > 0 ? num[a == b][o][k] / den[a == b][k] * seen[b] / mean : 0;
                M.a[b][a][o][k] = (C[b][a][o][k] + prior * pull * width[k]) / ((seen[a] + pull) * width[k]);
              }
      }
      if (it % 20 == 19) {
        if (tot - last < 1e-5 * std::fabs(tot)) break;
        last = tot;
      }
    }
    FILE* o = fopen(v[2], "wb");
    fwrite(&M, sizeof M, 1, o);
    fclose(o);
  } else {
    FILE* g = fopen(v[2], "rb");
    if (!g || fread(&M, sizeof M, 1, g) != 1) exit(2);
    fclose(g);
    Moves m = load(v[3]);
    Window w(m);
    std::vector<Row> R;
    double width[K], comp = 0;
    for (int k = 0; k < K; k++) width[k] = (EDGE[k + 1] - EDGE[k]) / 1e9;
    double push[S] = {};
    for (int a = 0; a < S; a++)
      for (int b = 0; b < S; b++)
        for (int o = 0; o < 2; o++)
          for (int k = 0; k < K; k++) push[a] += M.a[b][a][o][k] * width[k];
    for (auto& x : m) {
      comp += push[x.s];
      w.to(x.t);
      double L[S][2], part[4];
      int j = bin(x.t), up = x.dir > 0;
      for (int b = 0; b < S; b++) L[b][0] = L[b][1] = M.mu[b][j];
      part[0] = M.mu[x.s][j];
      part[1] = part[2] = part[3] = 0;
      for (int k = 0; k < K; k++)
        for (int a = 0; a < S; a++)
          for (int d = 0; d < 2; d++)
            if (int n = w.n(k, a, d)) {
              for (int b = 0; b < S; b++) {
                L[b][d] += n * M.a[b][a][0][k];
                L[b][!d] += n * M.a[b][a][1][k];
              }
              part[a == x.s ? 1 : a == QQQ ? 2 : 3] += n * M.a[x.s][a][d == up ? 0 : 1][k];
            }
      Row r{};
      r.t = x.t;
      r.s = x.s;
      r.dir = x.dir;
      r.rate = L[x.s][up];
      r.other = L[x.s][!up];
      r.gdir = L[x.s][1] > L[x.s][0] ? 1 : L[x.s][1] < L[x.s][0] ? -1 : 0;
      double best = -1, all = 0;
      for (int b = 0; b < S; b++)
        for (int d = 0; d < 2; d++) {
          all += L[b][d];
          if (L[b][d] > best) best = L[b][d], r.gs = b, r.gsdir = d ? 1 : -1;
        }
      r.total = all;
      for (int i = 0; i < 4; i++) r.credit[i] = part[i] / r.rate;
      R.push_back(r);
    }
    for (int b = 0; b < S; b++)
      for (double u : M.mu[b]) comp += u * 1200;
    FILE* o = fopen(v[4], "wb");
    fwrite(R.data(), sizeof(Row), R.size(), o);
    fclose(o);
    printf("{\"moves\":%zu,\"expected\":%.1f}\n", R.size(), comp);
  }
}
