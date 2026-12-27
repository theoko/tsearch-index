"""Reads records out of the files of Common Crawl, a piece of a file for each page.
Common Crawl asks for fewer than ten small questions a second, and for ten seconds of silence when its host answers 503: commoncrawl.org/blog/oct-nov-2023-performance-issues. So one machine reads at a time, eight pages a second, about 690,000 a day."""
import gzip, threading, time, zlib
from concurrent.futures import ThreadPoolExecutor
import urllib3
from table import AGENT, HOST

RATE = 8


class Shut(Exception):
    """The host said no, which is no reason to ask it from elsewhere."""


class Pace:
    """So many questions in a second at most, and fewer for a while after the host said that they are too many."""

    def __init__(self, rate):
        self.rate, self.most, self.next, self.lock, self.slowed = rate, rate, time.monotonic(), threading.Lock(), 0
        self.last = -9

    def wait(self):
        with self.lock:
            now = time.monotonic()
            at = self.next = max(now, self.next + 1 / self.rate)
        if at > now:
            time.sleep(at - now)

    def slower(self):
        with self.lock:
            now = time.monotonic()
            # Many questions are on their way at once. When they all come back with a no, that is one no.
            if now - self.last > 5:
                self.last, self.rate, self.slowed, self.next = now, max(1, self.rate / 2), self.slowed + 1, max(self.next, now + 10)

    def faster(self):
        with self.lock:
            self.rate = min(self.most, self.rate + self.most / 3000)


class Reader:
    def __init__(self, rate=RATE, threads=16, host=HOST):
        self.pace, self.threads, self.host = Pace(rate), threads, host
        self.pool = urllib3.PoolManager(maxsize=threads, headers={'User-Agent': AGENT}, timeout=urllib3.Timeout(connect=10, read=40), retries=False)
        self.bytes = self.failed = 0

    def one(self, file, at, size):
        for k in range(6):
            self.pace.wait()
            try:
                r = self.pool.request('GET', self.host + file, headers={'Range': f'bytes={at}-{at + size - 1}', 'User-Agent': AGENT})
                if r.status == 206 and len(r.data) == size:
                    self.pace.faster()
                    self.bytes += size
                    return gzip.decompress(r.data)
                if r.status == 403:
                    raise Shut('the host does not let this machine in: nothing more is asked today')
                if r.status in (429, 500, 502, 503, 504):
                    self.pace.slower()
                elif r.status in (404, 416):
                    break
            except (urllib3.exceptions.HTTPError, OSError):
                pass
            except (EOFError, zlib.error):
                break
            time.sleep(min(60, 2 ** k))
        self.failed += 1
        return None

    def all(self, rows):
        """(row, bytes or None) for each row (file, at, size, …), as they come. No more than a few hundred wait at a time."""
        with ThreadPoolExecutor(self.threads) as e:
            wait = []
            for r in rows:
                wait.append((r, e.submit(self.one, *r[:3])))
                if len(wait) >= self.threads * 6:
                    row, f = wait.pop(0)
                    yield row, f.result()
            for row, f in wait:
                yield row, f.result()
