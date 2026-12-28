// born RAW...   How fast a brand-new line fills up. Prints, per file, median shares in line at set times
// after it forms.
#include "book.h"
int main(int c, char** v) {
  const uint64_t D[] = {0, 1000, 3000, 10000, 30000, 100000, 1000000, 10000000, 100000000, SEC};
  const int K = 10;
  for (int a = 1; a < c; a++) {
    auto R = load(v[a]);
    Book b;
    int sd, px;
    uint64_t lt = 0;
    int was[2] = {0, 0};
    uint64_t lb[2] = {0, 0};
    struct B {
      uint64_t t;
      int s, p, k;
    };
    std::vector<B> w;
    std::vector<float> S[K];
    size_t live0 = 0;
    double tot = 0, tight = 0;
    bool ok = false, ck = false;
    for (auto& r : R) {
      if (r.t > lt && lt) {
        if (b.ok() && lt > hm(9, 35) && lt < hm(10, 0)) {
          tot += r.t - lt;
          if (b.spread() == 1) tight += r.t - lt;
        }
        if (!ck && lt >= hm(10, 0)) {
          ck = true;
          ok = tight > .9 * tot;
        }
        if (ok && b.ok() && lt < hm(15, 50)) {
          for (int s : {0, 1}) {
            bool born = was[s] && (s == 0 ? b.best[0] > was[0] : b.best[1] < was[1]);
            was[s] = b.best[s];
            if (born && b.spread() == 1 && lt - lb[s] >= 5 * SEC) {
              lb[s] = lt;
              w.push_back({lt, s, b.best[s], 0});
            }
          }
          for (size_t i = live0; i < w.size(); i++) {
            auto& x = w[i];
            while (x.k < K && x.t + D[x.k] < r.t) {
              S[x.k].push_back(b.best[x.s] == x.p ? b.L[x.s][x.p].sh : -1);
              x.k++;
            }
          }
          while (live0 < w.size() && w[live0].k == K) live0++;
        }
        lt = r.t;
      } else if (!lt)
        lt = r.t;
      if (r.type != 'P' && r.type != 'Q' && r.type != 'H') b.apply(r, sd, px);
    }
    if (!ok || w.size() < 20) continue;
    printf("{\"f\":\"%s\",\"n\":%zu,\"sh\":[", v[a], w.size());
    for (int k = 0; k < K; k++) {
      auto& s = S[k];
      s.erase(std::remove(s.begin(), s.end(), -1.f), s.end());
      std::sort(s.begin(), s.end());
      printf("%s%.0f", k ? "," : "", s.empty() ? 0 : s[s.size() / 2]);
    }
    printf("]}\n");
  }
}
