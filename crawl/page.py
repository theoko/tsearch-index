"""What one web page says: its title, its text line by line, and whether its owner allows a search engine to show it. No network here."""
import re
from resiliparse.extract.html2text import extract_plain_text
from resiliparse.parse.encoding import bytes_to_str, detect_encoding
from resiliparse.parse.html import HTMLTree
SPACE = re.compile(r'\s+')
MAIL = re.compile(r'[\w.+-]+\s?(?:@|\[at\]|\(at\))\s?[\w-]+(?:\.[\w-]+)+')
# A Greek mobile number belongs to a person, and one that begins with 2 or 8 to an office.
MOBILE = re.compile(r'(?<![\d.,])(?:\(?(?:\+|00)30\)?[\s.-]?)?69\d(?:[\s.-]?\d){7}(?![\d.,]?\d)')
NO = re.compile(r'\b(?:noindex|none|nosnippet|noarchive|noai)\b|max-snippet:\s*0\b', re.I)


def tidy(s):
    return SPACE.sub(' ', s or '').strip()


def private(s):
    """Without e-mail addresses and mobile numbers, which may be those of a person."""
    return tidy(MOBILE.sub('', MAIL.sub('', s)))


def record(b):
    """The answer in one record of a WARC file: (headers of the answer with small names, bytes of the page)."""
    head, _, rest = b.partition(b'\r\n\r\n')
    if b'WARC-Type: response' not in head:
        return {}, b''
    http, _, body = rest.partition(b'\r\n\r\n')
    h = {}
    for line in http.decode('latin-1').split('\r\n')[1:]:
        k, _, v = line.partition(':')
        h[k.strip().lower()] = (h[k.strip().lower()] + ', ' if k.strip().lower() in h else '') + v.strip()
    return h, body


def refused(headers, metas):
    """Why the owner does not want the page to be shown, or ''. The signs are those that the large search engines obey, and the one for text and data mining."""
    said = [headers.get('x-robots-tag', '')] + [c for n, c in metas if n in ('robots', 'googlebot', 'ccbot')]
    if any(NO.search(re.sub(r'(?i)\b(?!googlebot|ccbot)[\w-]+bot\s*:[^,]*', '', s)) for s in said):
        return 'robots'
    if headers.get('tdm-reservation', '').strip() == '1' or any(n == 'tdm-reservation' and c.strip() == '1' for n, c in metas):
        return 'reserved'
    return ''


def read(b, address=''):
    """{ t: title, h: first heading, d: what the page says about itself, l: lines of its text, c: the address that it names as its own, site: the name of the website }, or { no: why not }."""
    headers, body = record(b)
    if not body:
        return {'no': 'empty'}
    charset = re.search(r'charset=["\']?([\w-]+)', headers.get('content-type', ''), re.I)
    html = None
    if charset:
        try:
            html = body.decode(charset.group(1))
        except (LookupError, UnicodeDecodeError):
            pass
    if html is None:
        html = bytes_to_str(body, detect_encoding(body))
    tree = HTMLTree.parse(html)
    if tree.head is None or tree.body is None:
        return {'no': 'empty'}
    metas = [((e.getattr('name') or e.getattr('property') or '').strip().lower(), e.getattr('content') or '') for e in tree.head.query_selector_all('meta')]
    why = refused(headers, metas)
    if why:
        return {'no': why}
    meta = {}
    for n, c in metas:
        if n and c and n not in meta:
            meta[n] = tidy(c)
    h1 = [tidy(e.text) for e in tree.body.query_selector_all('h1')]
    canonical = next((e.getattr('href') or '' for e in tree.head.query_selector_all('link') if (e.getattr('rel') or '').lower() == 'canonical'), '')
    text = extract_plain_text(tree, main_content=True, alt_texts=False, links=False, form_fields=False, noscript=False, list_bullets=False, comments=False)
    lines = [x for x in (private(s) for s in text.split('\n')) if x]
    return {'t': private(tree.title)[:300], 'h': private(next((x for x in h1 if x), ''))[:300], 'd': private(meta.get('description') or meta.get('og:description') or '')[:600], 'l': lines[:400], 'c': canonical.strip()[:400], 'site': meta.get('og:site_name', '')[:80], 'type': meta.get('og:type', '')[:30]}
