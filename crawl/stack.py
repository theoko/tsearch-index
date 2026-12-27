"""Questions with answers from the sites of Stack Exchange, out of the dump that stands at the Internet Archive (CC BY-SA 4.0). Of each question its title, and of its best answer the beginning.
Usage: python crawl/stack.py <item at the Internet Archive> list | <sites, with commas, or k/n for a part of all> <folder for the records> [show]"""
import gzip, html, json, os, re, subprocess, sys, time, urllib.request
from datetime import datetime
from xml.parsers import expat
AGENT, BASE = 'static-index/1.0', 'https://archive.org'
TAG, CODE, SPACE = re.compile(r'<[^>]+>'), re.compile(r'<pre.*?</pre>', re.S | re.I), re.compile(r'\s+')


def ask(url):
    for k in range(5):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': AGENT}), timeout=60)
        except Exception as e:
            print('again', url[-60:], e, flush=True)
            time.sleep(10 * 2 ** k)
    raise SystemExit(f'{url} did not answer')


def files(item):
    """{ site: [name of its file, bytes] } for the sites themselves, without the ones where a site is talked about."""
    out = {}
    for f in json.load(ask(f'{BASE}/metadata/{item}'))['files']:
        m = re.search(r'([\w.-]+\.(?:com|net))(-Posts)?\.7z$', f['name'])
        if m and not re.search(r'(^|\.)meta\.', m.group(1)):
            out[m.group(1)] = [f['name'], int(f['size'])]
    return out


# Stack Overflow alone is larger than all others together, and some sites are not in English.
OUT = {'stackoverflow.com', 'ru.stackoverflow.com', 'es.stackoverflow.com', 'pt.stackoverflow.com', 'ja.stackoverflow.com', 'rus.stackexchange.com'}


def part(all, k, n, have=()):
    """The sites that machine k of n reads, so that all have about as much to do. `have`: what an earlier run has read already."""
    bins = [[0, i, []] for i in range(n)]
    for name, (_, size) in sorted(all.items(), key=lambda x: (-x[1][1], x[0])):
        if name not in OUT and name not in have:
            b = min(bins)
            b[0] += size
            b[2].append(name)
    return bins[k][2]


def fetch(url, size, to):
    """A whole file. One that comes slower than 300 KB a second for a minute is asked for again from where it stopped, because the archive has more than one machine for it."""
    for k in range(40):
        have = os.path.getsize(to) if os.path.exists(to) else 0
        if have >= size:
            break
        subprocess.run(['curl', '-sSfL', '-C', str(have), '--connect-timeout', '30', '--speed-time', '60', '--speed-limit', '300000' if k < 20 else '20000', '-A', AGENT, '-o', to, url])
        if os.path.exists(to) and os.path.getsize(to) == size:
            return k
        time.sleep(min(60, 5 * (k + 1)))
    raise SystemExit(f'{url} did not come whole: {os.path.getsize(to) if os.path.exists(to) else 0} of {size}')


def plain(s, n=560):
    """The beginning of an answer as text. Lines of code are no sentences."""
    s = SPACE.sub(' ', html.unescape(TAG.sub(' ', CODE.sub(' ', s)))).strip()
    if len(s) <= n:
        return s
    s = s[:n]
    i = max(s.rfind('. '), s.rfind('? '), s.rfind('! '))
    return s[:i + 1] if i > 200 else s[:s.rfind(' ')] + '…'


def rows(path, what):
    """The rows of one file of the packed dump, as dictionaries, in the order of their numbers."""
    p, got = subprocess.Popen(['7z', 'x', '-so', path, what + '.xml'], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL), []
    x = expat.ParserCreate()
    x.buffer_text = True
    x.StartElementHandler = lambda name, a: got.append(a) if name == 'row' else None
    while True:
        b = p.stdout.read(1 << 20)
        x.Parse(b, not b)
        yield from got
        got.clear()
        if not b:
            break
    if p.wait():
        raise SystemExit(f'{path} could not be read to its end')


def site(path, name, least=1):
    """(records, pairs, counts). A record { t, b, more, url, time, pop, votes, says } for each question that has an answer which somebody found good. A pair [title, address]: a question that people closed because the other one asks the same, to try the search with."""
    q, a, asked, n = {}, {}, {}, {'questions': 0, 'answers': 0}
    for r in rows(path, 'Posts'):
        kind, score = r.get('PostTypeId'), int(r.get('Score') or 0)
        if kind == '1':
            n['questions'] += 1
            if 'ClosedDate' in r:
                asked[r['Id']] = r.get('Title', '')
            elif score >= 0 and int(r.get('AnswerCount') or 0):
                q[r['Id']] = (r.get('Title', ''), r.get('AcceptedAnswerId'), int(r.get('ViewCount') or 0), r.get('Tags', ''), plain(r.get('Body', ''), 700))
        elif kind == '2':
            n['answers'] += 1
            k = r.get('ParentId')
            if k in q:
                worth = score + (2 if q[k][1] == r['Id'] else 0)
                if worth >= least and (k not in a or worth > a[k][0]):
                    t = plain(r.get('Body', ''))
                    if len(t) >= 60:
                        a[k] = (worth, t, score, r.get('LastEditDate') or r.get('CreationDate', ''))
    out, pairs = [], []
    for k, (t, _, views, tags, body) in q.items():
        if k in a:
            _, b, votes, when = a[k]
            out.append({'t': html.unescape(t).strip(), 'b': b, 'more': body, 'url': f'https://{name}/q/{k}', 'time': int(datetime.fromisoformat(when[:19] + '+00:00').timestamp()) if when else 0, 'pop': views, 'votes': max(0, votes), 'says': ' '.join(x.replace('-', ' ') for x in re.split(r'[<>|]+', tags) if x)})
    for r in rows(path, 'PostLinks'):
        if r.get('LinkTypeId') == '3' and r['PostId'] in asked and r['RelatedPostId'] in a:
            pairs.append([html.unescape(asked[r['PostId']]).strip(), f"https://{name}/q/{r['RelatedPostId']}"])
    return out, pairs, {**n, 'kept': len(out), 'pairs': len(pairs)}


if __name__ == '__main__':
    item, what, rest = sys.argv[1], sys.argv[2], sys.argv[3:]
    all = files(item)
    if what == 'list':
        print(len(all), 'sites', round(sum(x[1] for x in all.values()) / 1e9, 1), 'GB', round(sum(x[1] for k, x in all.items() if 'stackoverflow.com' not in k) / 1e9, 1), 'without Stack Overflow')
        print(' '.join(f'{k}:{x[1] // 1000000}' for k, x in sorted(all.items(), key=lambda x: -x[1][1])))
        sys.exit()
    os.makedirs(rest[0], exist_ok=True)
    m = re.fullmatch(r'(\d+)/(\d+)', what)
    have = {f[:-3] for f in os.listdir(os.environ['HAVE']) if f.endswith('.gz') and not f.endswith('.pairs.gz')} if os.path.isdir(os.environ.get('HAVE', '')) else ()
    todo = part(all, int(m[1]), int(m[2]), have) if m else what.split(',')
    print(len(have), 'sites are read already, these come now:', ' '.join(todo), flush=True)
    for name in todo:
        T, (file, size) = time.time(), all[name]
        again = fetch(f'{BASE}/download/{item}/{file}', size, 'dump.7z')
        got = time.time() - T
        l, pairs, n = site('dump.7z', name)
        os.remove('dump.7z')
        for end, what in (('gz', l), ('pairs.gz', pairs)):
            with gzip.open(f'{rest[0]}/{name}.{end}', 'wt', 6) as f:
                for x in what:
                    f.write(json.dumps(x, ensure_ascii=False) + '\n')
        print(json.dumps({'site': name, 'MB': size // 1000000, **n, 'download s': round(got), 'again': again, 's': round(time.time() - T), 'gz MB': round(os.path.getsize(f'{rest[0]}/{name}.gz') / 1e6, 1)}), flush=True)
        if len(rest) > 1:
            for x in sorted(l, key=lambda x: -x['pop'])[:6]:
                print('  ', x['pop'], x['votes'], x['url'], '|', x['t'], '|', x['b'][:260], flush=True)
