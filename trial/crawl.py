# What Common Crawl's newest crawl has from Greek websites: how many pages, in which language, from whom. Reads only the parts of its table where addresses that end in .gr stand.
# Usage: python trial/crawl.py [ending=gr] [number of the crawl, 0 is the newest]
import sys, gzip, json, time, urllib.request, duckdb
tld, n = (sys.argv[1:] + ['gr'])[0], int((sys.argv[2:] + ['0'])[0]); HOST = 'https://data.commoncrawl.org/'; T = time.time()
def get(u):
    for k in range(5):
        try: return urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'static-index/1.0'}), timeout=60).read()
        except Exception as e: print('again', u[-60:], e, flush=True); time.sleep(5 * (k + 1))
    raise SystemExit('no answer')
crawls = json.loads(get('https://index.commoncrawl.org/collinfo.json')); print([c['id'] for c in crawls[:6]], crawls[0].get('from'), crawls[0].get('to')); crawl = crawls[n]['id']
paths = [p for p in gzip.decompress(get(f'{HOST}crawl-data/{crawl}/cc-index-table.paths.gz')).decode().split() if '/subset=warc/' in p]; print(crawl, len(paths), 'parts')
db = duckdb.connect(config={'custom_user_agent': 'static-index/1.0'}); db.execute('install httpfs; load httpfs; set http_retries=8; set http_retry_wait_ms=2000; set threads=4')
def span(p):
    r = db.execute("select min(stats_min_value), max(stats_max_value), sum(row_group_num_rows) from (select stats_min_value, stats_max_value, row_group_num_rows from parquet_metadata(?) where path_in_schema='url_surtkey')", [HOST + p]).fetchone(); return r
# The table is sorted by address from its end, as "gr,example)/". A search by halves would need files in order, and they are.
lo, hi = 0, len(paths) - 1; first = {}
def at(i):
    if i not in first: first[i] = span(paths[i]); print(i, first[i], round(time.time() - T), 's', flush=True)
    return first[i]
a, b = 0, len(paths) - 1; key = tld + ','; end = tld + '-'
while a < b:
    m = (a + b) // 2
    if (at(m)[1] or '') < key: a = m + 1
    else: b = m
files = []; i = a
while i < len(paths) and (at(i)[0] or '~') < end: files.append(HOST + paths[i]); i += 1
print(len(files), 'parts have', tld, flush=True)
db.execute(f"create table t as select url, url_host_name h, url_host_registered_domain d, url_path p, fetch_status s, content_languages l, content_mime_detected m, warc_record_length n, fetch_time from read_parquet({files!r}) where url_host_tld = '{tld}'"); print(round(time.time() - T), 's', flush=True)
def show(q): print('\n' + q[:150]); [print('  ', *r, sep=' | ') for r in db.execute(q).fetchall()]; sys.stdout.flush()
show("select count(*), count(distinct h), count(distinct d), round(avg(n)), min(fetch_time), max(fetch_time) from t")
show("select s, count(*) from t group by 1 order by 2 desc limit 5"); show("select split_part(l, ',', 1), count(*) c from t where s=200 group by 1 order by 2 desc limit 8"); show("select m, count(*) from t where s=200 group by 1 order by 2 desc limit 5")
G = "s=200 and l like 'ell%' and m like '%html%'"
show(f"select count(*), count(distinct h), count(distinct d), round(avg(n)) from t where {G}"); show(f"select d, count(*) c from t where {G} group by 1 order by 2 desc limit 60")
show(f"select count(*), count(distinct h) from t where {G} and (d in ('gov.gr','mil.gr','edu.gr') or h like '%.gov.gr' or h like '%.edu.gr' or h like '%.mil.gr')")
show(f"select h, count(*) c from t where {G} and (h like '%gov.gr' or h like '%.edu.gr' or h like '%.mil.gr') group by 1 order by 2 desc limit 60")
show("select h, count(*) c from t where s=200 and h similar to '.*(uoa|auth|ntua|upatras|uoi|uoc|aueb|unipi|uth|duth|aegean|panteion|tuc|hua|uop|uowm|ihu|uniwa|hmu|eap|asfa|aua|ionio|minedu|efka|aade|oaed|dypa|eody|eopyy|opeka|kep|elstat|bankofgreece|hellenicparliament|et|sch|ert|amna|namuseum|nlg|dei|eydap|oasa|ktel|cityofathens|thessaloniki)[.]gr' group by 1 order by 2 desc limit 60")
show(f"select h, p from t where {G} using sample 25 rows")
