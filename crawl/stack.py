"""Questions with answers from the sites of Stack Exchange, out of the dump that stands at the Internet Archive (CC BY-SA 4.0). Of each question its title, and of its best answer the beginning.
Usage: python crawl/stack.py <item at the Internet Archive> list | <sites, with commas> <folder for the records> [show]"""
import gzip, html, json, os, re, subprocess, sys, time, urllib.request
import xml.etree.ElementTree as ET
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


def plain(s, n=560):
    """The beginning of an answer as text. Lines of code are no sentences."""
    s = SPACE.sub(' ', html.unescape(TAG.sub(' ', CODE.sub(' ', s)))).strip()
    if len(s) <= n:
        return s
    s = s[:n]
    i = max(s.rfind('. '), s.rfind('? '), s.rfind('! '))
    return s[:i + 1] if i > 200 else s[:s.rfind(' ')] + '…'


def posts(path):
    """The rows of Posts.xml, in the order of their numbers."""
    p = subprocess.Popen(['7z', 'x', '-so', path, 'Posts.xml'], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
    for _, e in ET.iterparse(p.stdout):
        if e.tag == 'row':
            yield e.attrib
        e.clear()
    if p.wait():
        raise SystemExit(f'{path} could not be read to its end')


def site(path, name, least=1):
    """Records { t, b, more, url, time, views, score, tags } of the questions that have an answer which somebody found good."""
    q, a, n = {}, {}, {'questions': 0, 'answers': 0}
    for r in posts(path):
        kind, score = r.get('PostTypeId'), int(r.get('Score') or 0)
        if kind == '1':
            n['questions'] += 1
            if score >= 0 and int(r.get('AnswerCount') or 0) and 'ClosedDate' not in r:
                q[r['Id']] = (r.get('Title', ''), r.get('AcceptedAnswerId'), score, int(r.get('ViewCount') or 0), r.get('Tags', ''), r.get('LastEditDate') or r.get('CreationDate', ''), plain(r.get('Body', ''), 900))
        elif kind == '2':
            n['answers'] += 1
            k = r.get('ParentId')
            if k in q:
                worth = score + (2 if q[k][1] == r['Id'] else 0)
                if worth >= least and (k not in a or worth > a[k][0]):
                    a[k] = (worth, plain(r.get('Body', '')))
    out = []
    for k, (t, _, score, views, tags, when, body) in q.items():
        if k in a and len(a[k][1]) >= 60:
            out.append({'t': html.unescape(t), 'b': a[k][1], 'more': body, 'url': f'https://{name}/q/{k}', 'time': when, 'views': views, 'score': score, 'tags': ' '.join(x for x in re.split(r'[<>|]+', tags) if x)})
    return out, {**n, 'kept': len(out)}


if __name__ == '__main__':
    item, what, rest = sys.argv[1], sys.argv[2], sys.argv[3:]
    all = files(item)
    if what == 'list':
        print(len(all), 'sites', round(sum(x[1] for x in all.values()) / 1e9, 1), 'GB', round(sum(x[1] for k, x in all.items() if 'stackoverflow.com' not in k) / 1e9, 1), 'without Stack Overflow')
        print(' '.join(f'{k}:{x[1] // 1000000}' for k, x in sorted(all.items(), key=lambda x: -x[1][1])))
        sys.exit()
    os.makedirs(rest[0], exist_ok=True)
    for name in what.split(','):
        T, (file, size) = time.time(), all[name]
        subprocess.run(['curl', '-sSfL', '--retry', '5', '--retry-delay', '20', '-A', AGENT, '-o', 'dump.7z', f'{BASE}/download/{item}/{file}'], check=True)
        got = time.time() - T
        l, n = site('dump.7z', name)
        os.remove('dump.7z')
        with gzip.open(f'{rest[0]}/{name}.gz', 'wt') as f:
            for x in l:
                f.write(json.dumps(x, ensure_ascii=False) + '\n')
        print(json.dumps({'site': name, 'MB': size // 1000000, **n, 'download s': round(got), 's': round(time.time() - T), 'gz MB': round(os.path.getsize(f'{rest[0]}/{name}.gz') / 1e6, 1)}), flush=True)
        if len(rest) > 1:
            for x in sorted(l, key=lambda x: -x['views'])[:6]:
                print('  ', x['views'], x['score'], x['url'], '|', x['t'], '|', x['b'][:260], flush=True)
