// clip RAW.bin.gz HH:MM MINUTES OUT.js "Name"   A stretch of a real day for the 3D page. For private use: the
// file is not published.
#include "book.h"
int main(int c, char** v) {
  auto R = load(v[1]);
  int h = 0, m = 0;
  sscanf(v[2], "%d:%d", &h, &m);
  uint64_t a = hm(h, m), z = a + atoi(v[3]) * 60 * SEC;
  Book b;
  int sd, px;
  size_t i = 0;
  for (; i < R.size() && R[i].t < a; i++)
    if (R[i].type != 'P' && R[i].type != 'Q' && R[i].type != 'H') b.apply(R[i], sd, px);
  FILE* g = fopen(v[4], "w");
  int mid = b.best[0], W = 40;
  fprintf(g, "window.TAPE={name:\"%s\",start:%llu,best:[%d,%d],\nbook:[", v[5], a / SEC, b.best[0],
          b.best[1]);
  bool f = true;
  std::vector<char> in(b.o.size() + 4000000);
  for (int s : {0, 1})
    for (int p = mid - W; p <= mid + W; p++)
      for (uint32_t x = b.L[s][p].head; x != ~0u; x = b.o[x].next) {
        fprintf(g, "%s[%d,%u,%d,%d]", f ? "" : ",", s, x, b.o[x].sh, p);
        f = false;
        in[x] = 1;
      }
  fprintf(g, "],\nev:[");
  f = true;
  uint64_t pt = a;
  for (; i < R.size() && R[i].t < z; i++) {
    auto& r = R[i];
    if (r.type == 'P' || r.type == 'Q' || r.type == 'H') continue;
    int s = Book::s(r.side);
    int k = b.apply(r, sd, px);
    if (r.type == 'A') {
      if (std::abs(px - mid) > W) continue;
      in[r.id] = 1;
    } else if (!in[r.id])
      continue;
    uint64_t us = (r.t - a) / 1000;
    fprintf(g, "%s[%llu,%d,%d,%u,%d%s", f ? "" : ",", us - (pt - a) / 1000,
            r.type == 'A'   ? 0
            : r.type == 'E' ? 1
                            : 2,
            s, r.id, r.type == 'A' ? (int)r.sh : k, r.type == 'A' ? "" : "]");
    if (r.type == 'A') fprintf(g, ",%d]", px);
    pt = a + us * 1000;
    f = false;
  }
  fprintf(g, "]};\n");
  fclose(g);
}
