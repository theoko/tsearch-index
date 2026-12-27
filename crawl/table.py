"""Which pages of the newest crawl of Common Crawl are read, from its table of addresses. Only the parts of the table are read where addresses with the wanted ending stand, which takes seconds."""
import gzip, json, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
HOST = 'https://data.commoncrawl.org/'
AGENT = 'static-index/1.0'


def get(url):
    for k in range(6):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': AGENT}), timeout=60).read()
        except Exception as e:
            print('again', url[-60:], e, flush=True)
            time.sleep(5 * 2 ** k)
    raise SystemExit(f'{url} did not answer')


def newest(n=0):
    """The name of the newest crawl whose table is there, or of the n-th before it."""
    names = [c['id'] for c in json.loads(get('https://index.commoncrawl.org/collinfo.json'))]
    return names[n]


def database():
    import duckdb
    db = duckdb.connect(config={'custom_user_agent': AGENT})
    db.execute('install httpfs; load httpfs; set http_retries=8; set http_retry_wait_ms=2000; set threads=4')
    return db


def parts(db, crawl, tld):
    """The files of the table that have addresses with this ending. Each says from which address to which it goes; the files themselves stand in no order."""
    paths = [HOST + p for p in gzip.decompress(get(f'{HOST}crawl-data/{crawl}/cc-index-table.paths.gz')).decode().split() if '/subset=warc/' in p]
    ask = "select min(stats_min_value), max(stats_max_value) from parquet_metadata(?) where path_in_schema='url_surtkey'"
    with ThreadPoolExecutor(8) as e:
        spans = list(e.map(lambda p: db.cursor().execute(ask, [p]).fetchone(), paths))
    return [p for p, (a, b) in zip(paths, spans) if a is None or b is None or (a < tld + '-' and b >= tld + ',')]


# A page in Greek that answered. What is asked with a question mark is mostly a list, a basket or the same page once more, but old websites have their texts there, so few of a host are let in.
GREEK = "fetch_status = 200 and content_languages like 'ell%' and content_mime_detected like '%html%' and warc_record_length < 1000000"


def pages(db, files, tld, where='true'):
    """Makes the table `pages` with an address, its host and where its record lies."""
    db.execute(f"""create or replace table pages as select url, url_host_name host, url_host_registered_domain domain, warc_filename file, warc_record_offset start, warc_record_length size, epoch(fetch_time)::bigint time
      from read_parquet({files!r}) where url_host_tld = '{tld}' and {GREEK} and ({where})""")
    return db.execute('select count(*), count(distinct host), sum(size) from pages').fetchone()
