// Gradient boosted trees, squared error, histogram splits. No libraries.
// gbm train X.f32 y.f32 NROWS NF MODEL trees depth rate minleaf [Xval yval NVAL]   |   gbm predict X.f32
// NROWS NF MODEL out.f32
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <functional>
#include <string>
#include <thread>
#include <vector>
using namespace std;
const int NT = 2;
static vector<float> rd(const char* f, size_t n) {
  vector<float> v(n);
  FILE* g = fopen(f, "rb");
  if (!g || fread(v.data(), 4, n, g) != n) {
    fprintf(stderr, "cannot read %s\n", f);
    exit(2);
  }
  fclose(g);
  return v;
}
static void par(int n, function<void(int)> f) {
  vector<thread> t;
  for (int k = 0; k < NT; k++)
    t.emplace_back([&, k] {
      for (int i = k; i < n; i += NT) f(i);
    });
  for (auto& x : t) x.join();
}
struct Node {
  int f = -1;
  float cut = 0;
  int l = -1, r = -1;
  float val = 0;
};
struct Model {
  float base = 0;
  vector<vector<Node>> t;
  void save(const char* f, int nf) {
    FILE* g = fopen(f, "w");
    fprintf(g, "%d %zu %.9g\n", nf, t.size(), base);
    for (auto& x : t) {
      fprintf(g, "%zu\n", x.size());
      for (auto& n : x) fprintf(g, "%d %.9g %d %d %.9g\n", n.f, n.cut, n.l, n.r, n.val);
    }
    fclose(g);
  }
  void read(const char* f) {
    FILE* g = fopen(f, "r");
    int nf;
    size_t k;
    if (!g || fscanf(g, "%d %zu %f", &nf, &k, &base) != 3) exit(2);
    t.resize(k);
    for (auto& x : t) {
      size_t m;
      if (fscanf(g, "%zu", &m) != 1) exit(2);
      x.resize(m);
      for (auto& n : x)
        if (fscanf(g, "%d %f %d %d %f", &n.f, &n.cut, &n.l, &n.r, &n.val) != 5) exit(2);
    }
    fclose(g);
  }
  float eval(const float* x) const {
    float s = base;
    for (auto& a : t) {
      int i = 0;
      while (a[i].f >= 0) i = x[a[i].f] < a[i].cut ? a[i].l : a[i].r;
      s += a[i].val;
    }
    return s;
  }
};
int main(int c, char** v) {
  string m = v[1];
  if (m == "predict") {
    size_t n = atoll(v[3]);
    int nf = atoi(v[4]);
    auto X = rd(v[2], n * nf);
    Model M;
    M.read(v[5]);
    vector<float> o(n);
    par(NT, [&](int k) {
      for (size_t i = n * k / NT; i < n * (k + 1) / NT; i++) o[i] = M.eval(&X[i * nf]);
    });
    FILE* g = fopen(v[6], "wb");
    fwrite(o.data(), 4, n, g);
    fclose(g);
    return 0;
  }
  size_t n = atoll(v[4]);
  int nf = atoi(v[5]);
  int trees = atoi(v[7]), depth = atoi(v[8]);
  float rate = atof(v[9]);
  double minleaf = atof(v[10]);
  vector<vector<float>> cut(nf);
  vector<vector<uint8_t>> B(nf, vector<uint8_t>(n));
  {
    auto X = rd(v[2], n * nf);
    par(nf, [&](int f) {
      vector<float> s;
      size_t st = max<size_t>(1, n / 200000);
      for (size_t i = 0; i < n; i += st) s.push_back(X[i * nf + f]);
      sort(s.begin(), s.end());
      auto& u = cut[f];
      for (int k = 1; k < 255; k++) {
        float q = s[s.size() * k / 255];
        if (u.empty() || q > u.back()) u.push_back(q);
      }
      for (size_t i = 0; i < n; i++) B[f][i] = upper_bound(u.begin(), u.end(), X[i * nf + f]) - u.begin();
    });
  }
  auto y = rd(v[3], n);
  vector<float> Xv, yv, pv;
  size_t nv = 0;
  if (c > 13) {
    nv = atoll(v[13]);
    Xv = rd(v[11], nv * nf);
    yv = rd(v[12], nv);
  }
  Model M;
  double s = 0;
  for (float a : y) s += a;
  M.base = s / n;
  for (auto& a : y) a -= M.base;
  pv.assign(nv, M.base);
  vector<int> at(n);
  for (int t = 0; t < trees; t++) {
    vector<Node> T(1);
    fill(at.begin(), at.end(), 0);
    vector<int> level = {0};
    for (int d = 0; d <= depth && !level.empty(); d++) {
      int K = level.size();
      vector<int> idx(T.size(), -1);
      for (int k = 0; k < K; k++) idx[level[k]] = k;
      struct H {
        double s = 0;
        double n = 0;
      };
      struct S {
        double g = 0;
        int f = -1, b = 0;
      };
      vector<vector<S>> best(nf, vector<S>(K));
      vector<double> gs(K), gn(K);
      for (size_t i = 0; i < n; i++) {
        int k = idx[at[i]];
        if (k >= 0) {
          gs[k] += y[i];
          gn[k]++;
        }
      }
      for (int k = 0; k < K; k++) T[level[k]].val = rate * gs[k] / (gn[k] + minleaf * 0.1);
      if (d == depth) break;
      par(nf, [&](int f) {
        vector<H> h(K * 256);
        const uint8_t* b = B[f].data();
        for (size_t i = 0; i < n; i++) {
          int k = idx[at[i]];
          if (k >= 0) {
            H& e = h[k * 256 + b[i]];
            e.s += y[i];
            e.n++;
          }
        }
        for (int k = 0; k < K; k++) {
          double ls = 0, ln = 0;
          for (size_t q = 0; q < cut[f].size(); q++) {
            ls += h[k * 256 + q].s;
            ln += h[k * 256 + q].n;
            double rs = gs[k] - ls, rn = gn[k] - ln;
            if (ln < minleaf || rn < minleaf) continue;
            double g = ls * ls / ln + rs * rs / rn - gs[k] * gs[k] / gn[k];
            if (g > best[f][k].g) best[f][k] = {g, f, (int)q};
          }
        }
      });
      vector<int> nl;
      vector<int> sf(T.size(), -1), sb(T.size());
      for (int k = 0; k < K; k++) {
        S w;
        for (int f = 0; f < nf; f++)
          if (best[f][k].g > w.g) w = best[f][k];
        if (w.f < 0) continue;
        int id = level[k];
        int a = T.size();
        T.push_back({});
        T.push_back({});
        T[id].f = w.f;
        T[id].cut = cut[w.f][w.b];
        T[id].l = a;
        T[id].r = a + 1;
        sf[id] = w.f;
        sb[id] = w.b;
        nl.push_back(a);
        nl.push_back(a + 1);
      }
      par(NT, [&](int k) {
        for (size_t i = n * k / NT; i < n * (k + 1) / NT; i++) {
          int a = at[i];
          if (a < (int)sf.size() && sf[a] >= 0) at[i] = B[sf[a]][i] <= sb[a] ? T[a].l : T[a].r;
        }
      });
      level = nl;
    }
    par(NT, [&](int k) {
      for (size_t i = n * k / NT; i < n * (k + 1) / NT; i++) y[i] -= T[at[i]].val;
    });
    M.t.push_back(T);
    if (nv && (t % 25 == 24 || t == trees - 1)) {
      Model one;
      one.t.assign(M.t.end() - (t % 25 + 1), M.t.end());
      for (size_t i = 0; i < nv; i++) pv[i] += one.eval(&Xv[i * nf]);
      double e = 0, z = 0, mv = 0;
      for (float a : yv) mv += a;
      mv /= nv;
      for (size_t i = 0; i < nv; i++) {
        e += pow(yv[i] - pv[i], 2);
        z += pow(yv[i] - mv, 2);
      }
      printf("trees %d  held-out R2 %.5f\n", t + 1, 1 - e / z);
      fflush(stdout);
    }
  }
  M.save(v[6], nf);
}
