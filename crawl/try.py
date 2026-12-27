"""Reads all pages of some hosts, chosen by chance, and shows what comes out of them. Usage: python crawl/try.py [one host of how many=1000] [show=40] [condition]"""
import collections, json, random, sys, time
from concurrent.futures import ProcessPoolExecutor
import page, table
from fetch import Reader
every, shown = int((sys.argv[1:] + ['1000'])[0]), int((sys.argv[2:] + ['', '40'])[1] if len(sys.argv) > 2 else 40)
where = sys.argv[3] if len(sys.argv) > 3 else 'true'


def work(x):
    row, b = x
    try:
        return row, page.read(b, row[3]) if b else {'no': 'not read'}
    except Exception as e:
        return row, {'no': f'error {type(e).__name__} {e}'[:80]}


if __name__ == '__main__':
    T = time.time()
    db = table.database()
    crawl = table.newest()
    files = table.parts(db, crawl, 'gr')
    print(crawl, len(files), table.pages(db, files, 'gr', f"({where}) and hash(url_host_name) % {every} = 0"), round(time.time() - T), 's', flush=True)
    rows = db.execute('select file, at, size, url, host, time from pages order by host, url limit 12000').fetchall()
    R, n, t = Reader(80), collections.Counter(), time.time()
    got = []
    with ProcessPoolExecutor(3) as e:
        for row, p in e.map(work, R.all(rows), chunksize=16):
            n[p.get('no', 'read')] += 1
            if 'no' not in p:
                got.append((row, p))
    s = time.time() - t
    print(json.dumps({'pages': len(rows), 'seconds': round(s), 'a second': round(len(rows) / s), 'MB': round(R.bytes / 1e6), 'slowed': R.pace.slowed, 'failed': R.failed, **n}, ensure_ascii=False))
    random.seed(1)
    for row, p in random.sample(got, min(shown, len(got))):
        print('\n' + row[3][:150], '\n  t:', p['t'][:150], '\n  h:', p['h'][:100], '| site:', p['site'], '| type:', p['type'], '\n  d:', p['d'][:200], '\n  l:', len(p['l']), ' / '.join(p['l'])[:420])
