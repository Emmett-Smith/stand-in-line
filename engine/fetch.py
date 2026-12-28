"""Streams one NASDAQ sample file to stdout with several range requests at once, in order."""

import sys, time, urllib.request, concurrent.futures as cf, collections

url, workers = sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 10
C = 6 << 20
size = int(
    urllib.request.urlopen(urllib.request.Request(url, method="HEAD"), timeout=60).headers["Content-Length"]
)


def part(a):
    b = min(size, a + C) - 1
    for k in range(12):
        try:
            d = urllib.request.urlopen(
                urllib.request.Request(url, headers={"Range": f"bytes={a}-{b}"}), timeout=90
            ).read()
            if len(d) == b - a + 1:
                return d
        except Exception as e:
            err = e
        time.sleep(1 + k * 2)
    raise SystemExit(f"gave up at {a}")


t0 = time.time()
q = collections.deque()
a = 0
done = 0
with cf.ThreadPoolExecutor(workers) as ex:
    while a < size or q:
        while a < size and len(q) < workers + 4:
            q.append(ex.submit(part, a))
            a += C
        d = q.popleft().result()
        sys.stdout.buffer.write(d)
        done += len(d)
        if (done // C) % 100 == 0:
            print(f"{done/size:.0%} {done/1e6/(time.time()-t0):.1f} MB/s", file=sys.stderr, flush=True)
