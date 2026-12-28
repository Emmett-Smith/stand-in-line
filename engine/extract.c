// Reads a NASDAQ TotalView-ITCH 5.0 file on stdin and keeps a few stocks.
// Every order gets a small number (0,1,2..) in the order it reached the exchange.
// usage: extract OUTDIR SYM SYM ...    writes OUTDIR/SYM.bin.gz of 20-byte records.
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <zlib.h>
#pragma pack(push, 1)
typedef struct {
  uint64_t t : 48, type : 8, side : 8;
  uint32_t id, sh, px;
} Rec;
#pragma pack(pop)
#define NS 64
static gzFile out[NS];
static uint32_t next_id[NS];
static uint64_t nrec[NS];
static int8_t slot[65536];
// open-addressing map: order reference -> (id, stock slot)
typedef struct {
  uint64_t k;
  uint32_t id;
  uint8_t s, side;
} Ent;
static Ent* H;
static uint64_t cap = 1u << 20, cnt = 0;
static uint64_t hsh(uint64_t k) {
  k *= 0x9E3779B97F4A7C15ull;
  return k ^ (k >> 29);
}
static void put(uint64_t k, uint32_t id, int s, int side);
static void grow(void) {
  Ent* o = H;
  uint64_t oc = cap;
  cap *= 2;
  H = calloc(cap, sizeof(Ent));
  cnt = 0;
  for (uint64_t i = 0; i < oc; i++)
    if (o[i].k) put(o[i].k, o[i].id, o[i].s, o[i].side);
  free(o);
}
static void put(uint64_t k, uint32_t id, int s, int side) {
  if (cnt * 10 > cap * 6) grow();
  uint64_t i = hsh(k) & (cap - 1);
  while (H[i].k) i = (i + 1) & (cap - 1);
  H[i] = (Ent){k, id, (uint8_t)s, (uint8_t)side};
  cnt++;
}
static Ent* get(uint64_t k) {
  uint64_t i = hsh(k) & (cap - 1);
  while (H[i].k) {
    if (H[i].k == k) return H + i;
    i = (i + 1) & (cap - 1);
  }
  return 0;
}
static void del(Ent* e) {
  uint64_t i = e - H, j = i;
  for (;;) {
    H[i].k = 0;
    uint64_t h;
    do {
      j = (j + 1) & (cap - 1);
      if (!H[j].k) {
        cnt--;
        return;
      }
      h = hsh(H[j].k) & (cap - 1);
    } while (i <= j ? (i < h && h <= j) : (i < h || h <= j));
    H[i] = H[j];
    i = j;
  }
}
static uint64_t be(const uint8_t* p, int n) {
  uint64_t v = 0;
  while (n--) v = v << 8 | *p++;
  return v;
}
static void wr(int s, uint64_t t, char ty, int side, uint32_t id, uint32_t sh, uint32_t px) {
  Rec r = {t, (uint8_t)ty, (uint8_t)side, id, sh, px};
  gzwrite(out[s], &r, sizeof r);
  nrec[s]++;
}
int main(int c, char** v) {
  int n = c - 2;
  char want[NS][9];
  H = calloc(cap, sizeof(Ent));
  memset(slot, -1, sizeof slot);
  for (int i = 0; i < n; i++) {
    snprintf(want[i], 9, "%-8s", v[i + 2]);
    char f[600];
    snprintf(f, 600, "%s/%s.bin.gz", v[1], v[i + 2]);
    out[i] = gzopen(f, "wb4");
    gzbuffer(out[i], 1 << 18);
  }
  static char ib[1 << 22];
  setvbuf(stdin, ib, _IOFBF, sizeof ib);
  uint8_t h[2], m[256];
  uint64_t tot = 0;
  int done = 0;
  while (fread(h, 1, 2, stdin) == 2) {
    int L = h[0] << 8 | h[1];
    if (!L) break;
    if (L > 255 || fread(m, 1, L, stdin) != (size_t)L) {
      fprintf(stderr, "bad length %d after %llu\n", L, tot);
      return 2;
    }
    tot++;
    int loc = m[1] << 8 | m[2];
    char ty = m[0];
    if (ty == 'R') {
      for (int i = 0; i < n; i++)
        if (!memcmp(m + 11, want[i], 8)) slot[loc] = i;
      continue;
    }
    if (ty == 'S' && m[11] == 'C') done = 1;
    int s = slot[loc];
    if (s < 0) continue;
    uint64_t t = be(m + 5, 6);
    Ent* e;
    switch (ty) {
      case 'A':
      case 'F': {
        uint32_t id = next_id[s]++;
        put(be(m + 11, 8), id, s, m[19]);
        wr(s, t, 'A', m[19], id, be(m + 20, 4), be(m + 32, 4));
        break;
      }
      case 'E':
        if ((e = get(be(m + 11, 8)))) wr(s, t, 'E', e->side, e->id, be(m + 19, 4), 0);
        break;
      case 'C':
        if ((e = get(be(m + 11, 8)))) wr(s, t, 'C', e->side, e->id, be(m + 19, 4), be(m + 32, 4));
        break;
      case 'X':
        if ((e = get(be(m + 11, 8)))) wr(s, t, 'X', e->side, e->id, be(m + 19, 4), 0);
        break;
      case 'D':
        if ((e = get(be(m + 11, 8)))) {
          wr(s, t, 'D', e->side, e->id, 0, 0);
          del(e);
        }
        break;
      case 'U':
        if ((e = get(be(m + 11, 8)))) {
          int sd = e->side;
          wr(s, t, 'D', sd, e->id, 0, 0);
          del(e);
          uint32_t id = next_id[s]++;
          put(be(m + 19, 8), id, s, sd);
          wr(s, t, 'A', sd, id, be(m + 27, 4), be(m + 31, 4));
        }
        break;
      case 'P':
        wr(s, t, 'P', m[19], 0, be(m + 20, 4), be(m + 32, 4));
        break;
      case 'Q':
        wr(s, t, 'Q', m[39], 0, (uint32_t)be(m + 11, 8), be(m + 27, 4));
        break;
      case 'H':
        wr(s, t, 'H', m[19], 0, 0, 0);
        break;
    }
  }
  for (int i = 0; i < n; i++) {
    gzclose(out[i]);
    fprintf(stderr, "%s %llu  ", v[i + 2], nrec[i]);
  }
  fprintf(stderr, "\ntotal %llu messages, end-of-day marker %s\n", tot, done ? "seen" : "MISSING");
  return done ? 0 : 3;
}
