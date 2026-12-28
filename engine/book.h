// Rebuilds the real order book from the saved records, order by order.
#pragma once
#include <zlib.h>

#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <string>
#include <vector>
#pragma pack(push, 1)
struct Rec {
  uint64_t t : 48, type : 8, side : 8;
  uint32_t id, sh, px;
};
#pragma pack(pop)
constexpr uint64_t SEC = 1000000000ull;
inline uint64_t hm(int h, int m) { return (h * 3600ull + m * 60ull) * SEC; }
inline std::vector<Rec> load(const std::string& f) {
  std::vector<Rec> v;
  gzFile g = gzopen(f.c_str(), "rb");
  if (!g) {
    fprintf(stderr, "cannot open %s\n", f.c_str());
    exit(2);
  }
  gzbuffer(g, 1 << 20);
  size_t n = 0;
  for (;;) {
    v.resize(n + (1 << 18));
    int k = gzread(g, v.data() + n, (1 << 18) * sizeof(Rec));
    if (k < 0 || k % sizeof(Rec)) {
      fprintf(stderr, "damaged %s\n", f.c_str());
      exit(2);
    }
    n += k / sizeof(Rec);
    if (k < int((1 << 18) * sizeof(Rec))) break;
  }
  v.resize(n);
  gzclose(g);
  return v;
}
struct Order {
  int32_t px = 0;
  int32_t sh = 0;
  uint32_t prev = ~0u, next = ~0u;
};
struct Level {
  uint32_t head = ~0u, tail = ~0u;
  int64_t sh = 0;
  int32_t n = 0;
};
constexpr int MAXPX = 250000;  // cents
struct Book {
  std::vector<Order> o;
  std::vector<Level> L[2];  // 0 = bid, 1 = ask
  int best[2] = {0, MAXPX - 1};
  Book() {
    L[0].resize(MAXPX);
    L[1].resize(MAXPX);
    o.reserve(1 << 22);
  }
  static int s(int side) { return side == 'B' ? 0 : 1; }
  bool in(int px) const { return px > 0 && px < MAXPX - 1; }
  void add(uint32_t id, int sd, int px, int sh) {
    if (o.size() <= id) o.resize(id + 1);
    Order& x = o[id];
    x.px = px;
    x.sh = sh;
    if (!in(px)) return;
    Level& l = L[sd][px];
    x.prev = l.tail;
    x.next = ~0u;
    if (l.tail != ~0u)
      o[l.tail].next = id;
    else
      l.head = id;
    l.tail = id;
    l.sh += sh;
    l.n++;
    if (sd == 0 ? px > best[0] : px < best[1]) best[sd] = px;
  }
  void take(uint32_t id, int sd, int sh) {
    Order& x = o[id];
    if (sh > x.sh) sh = x.sh;
    x.sh -= sh;
    if (!in(x.px)) return;
    L[sd][x.px].sh -= sh;
    if (x.sh <= 0) unlink(id, sd);
  }
  void unlink(uint32_t id, int sd) {
    Order& x = o[id];
    if (!in(x.px)) return;
    Level& l = L[sd][x.px];
    l.sh -= x.sh;
    x.sh = 0;
    if (x.prev != ~0u)
      o[x.prev].next = x.next;
    else
      l.head = x.next;
    if (x.next != ~0u)
      o[x.next].prev = x.prev;
    else
      l.tail = x.prev;
    l.n--;
    x.prev = x.next = ~0u;
    if (l.n == 0 && x.px == best[sd]) fix(sd);
  }
  void fix(int sd) {
    if (sd == 0) {
      while (best[0] > 0 && L[0][best[0]].n == 0) best[0]--;
    } else {
      while (best[1] < MAXPX - 1 && L[1][best[1]].n == 0) best[1]++;
    }
  }
  bool ok() const { return best[0] > 0 && best[1] < MAXPX - 1 && best[0] < best[1]; }
  int spread() const { return best[1] - best[0]; }
  double mid() const { return 0.5 * (best[0] + best[1]); }
  // returns shares that left an order (0 for an add); px and side are filled in
  int apply(const Rec& r, int& sd, int& px) {
    sd = s(r.side);
    int k = 0;
    switch (r.type) {
      case 'A':
        px = r.px / 100;
        add(r.id, sd, px, r.sh);
        break;
      case 'E':
      case 'C':
      case 'X':
        px = o[r.id].px;
        k = std::min<int>(r.sh, o[r.id].sh);
        take(r.id, sd, r.sh);
        break;
      case 'D':
        px = o[r.id].px;
        k = o[r.id].sh;
        if (k > 0) unlink(r.id, sd);
        break;
      default:
        px = r.px / 100;
    }
    return k;
  }
};
struct MidSeries {
  std::vector<uint64_t> t;
  std::vector<float> m;
  void push(uint64_t a, float b) {
    if (m.empty() || m.back() != b) {
      t.push_back(a);
      m.push_back(b);
    }
  }
  float at(uint64_t a) const {
    auto i = std::upper_bound(t.begin(), t.end(), a) - t.begin();
    return i ? m[i - 1] : NAN;
  }
  void save(const std::string& f) const {
    FILE* g = fopen(f.c_str(), "wb");
    uint64_t n = t.size();
    fwrite(&n, 8, 1, g);
    fwrite(t.data(), 8, n, g);
    fwrite(m.data(), 4, n, g);
    fclose(g);
  }
  bool read(const std::string& f) {
    FILE* g = fopen(f.c_str(), "rb");
    if (!g) return false;
    uint64_t n;
    if (fread(&n, 8, 1, g) != 1) return false;
    t.resize(n);
    m.resize(n);
    bool k = fread(t.data(), 8, n, g) == n && fread(m.data(), 4, n, g) == n;
    fclose(g);
    return k;
  }
};
