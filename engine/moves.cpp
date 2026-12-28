// Every real move of every stock, in order. A move is when the middle price has gone at least one cent and at
// least 1 part in 10,000 from where it stood at the last move.
// usage: moves DAYDIR OUT   -> OUT holds { u64 time ns, i16 stock, i8 direction, u8 0, f32 size in bp } per
// move
#include <dirent.h>

#include <cstring>

#include "book.h"
#pragma pack(push, 1)
struct Move {
  uint64_t t;
  int16_t s;
  int8_t dir;
  uint8_t pad;
  float bp;
};
#pragma pack(pop)
int main(int c, char** v) {
  std::vector<std::string> f;
  DIR* d = opendir(v[1]);
  for (dirent* e; (e = readdir(d));) {
    std::string n = e->d_name;
    if (n.size() > 7 && n.substr(n.size() - 7) == ".bin.gz") f.push_back(n.substr(0, n.size() - 7));
  }
  closedir(d);
  std::sort(f.begin(), f.end());
  std::vector<Move> M;
  for (size_t k = 0; k < f.size(); k++) {
    auto R = load(std::string(v[1]) + "/" + f[k] + ".bin.gz");
    Book b;
    double ref = 0;
    long n = 0;
    for (size_t i = 0; i < R.size(); i++) {
      int sd, px;
      b.apply(R[i], sd, px);
      // look only once everything stamped with the same nanosecond is in
      if (i + 1 < R.size() && R[i + 1].t == R[i].t) continue;
      if (R[i].t < hm(9, 35) || R[i].t > hm(15, 55) || !b.ok()) continue;
      double m = b.mid();
      if (ref == 0) ref = m;
      double g = m - ref;
      if (std::fabs(g) < std::max(1.0, ref * 1e-4) - 1e-6) continue;
      M.push_back({R[i].t, int16_t(k), int8_t(g > 0 ? 1 : -1), 0, float(g / ref * 1e4)});
      ref = m;
      n++;
    }
    printf("%s%s %.2f %ld", k ? "  " : "", f[k].c_str(), ref / 100, n);
  }
  puts("");
  std::sort(M.begin(), M.end(),
            [](const Move& a, const Move& b) { return a.t < b.t || (a.t == b.t && a.s < b.s); });
  FILE* o = fopen(v[2], "wb");
  fwrite(M.data(), sizeof(Move), M.size(), o);
  fclose(o);
}
