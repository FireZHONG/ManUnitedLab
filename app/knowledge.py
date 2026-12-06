import re
from pathlib import Path

DIRECTORY = Path(__file__).resolve().parent.parent / 'knowledge'
MAX_FILES = 100
MAX_FILE_BYTES = 256 * 1024
MAX_TOTAL_BYTES = 2 * 1024 * 1024
MAX_CHUNK_CHARS = 1200
MAX_CONTEXT_CHARS = 6000
STOP_WORDS = ('fc', 'online', '曼联', '4123', '战术', '阵容', '球员', '打法', '怎么', '如何', '什么', '可以', '我的', '建议', '问题', '调整', '选择', '需要', '应该', '一下', '有没有', '请问', '一个', '一下', '分析')
SYNONYMS = (
    ('后腰', '防守型中场', 'cdm'),
    ('边路', '边翼', '边后卫'),
    ('边锋', '边翼', 'lw', 'rw'),
    ('反击', '快速反击', '防守反击'),
    ('高压', '逼抢', '压迫'),
)


def terms(value):
    value = value.lower().replace('4-1-2-3', '4123')
    for word in STOP_WORDS:
        value = value.replace(word, ' ')
    result = set()
    for word in re.findall(r'[\u3400-\u9fff]+|[a-z0-9]+', value):
        if re.fullmatch(r'[\u3400-\u9fff]+', word):
            result.update(word[index:index + 2] for index in range(len(word) - 1))
        elif len(word) > 1:
            result.add(word)
    return result


def query_terms(query):
    result = terms(query)
    query = query.lower()
    for group in SYNONYMS:
        if any(word in query for word in group):
            for word in group:
                result.update(terms(word))
    return result


def sections(text, filename):
    headings = []
    content = []
    result = []

    def append_section():
        body = '\n'.join(content).strip()
        if not body:
            return
        section = ' / '.join(title for _, title in headings) or '正文'
        for offset in range(0, len(body), MAX_CHUNK_CHARS):
            result.append({'file': filename, 'section': section, 'text': body[offset:offset + MAX_CHUNK_CHARS]})

    for line in text.splitlines():
        match = re.match(r'^(#{1,6})\s+(.+?)\s*#*\s*$', line)
        if match:
            append_section()
            content = []
            level = len(match.group(1))
            while headings and headings[-1][0] >= level:
                headings.pop()
            headings.append((level, match.group(2)[:160]))
        else:
            content.append(line)
    append_section()
    return result


def keyword_rank(chunks, query):
    keywords = query_terms(query)
    if not keywords:
        return []
    ranked = []
    for chunk in chunks:
        matches = keywords & terms(chunk['section'] + ' ' + chunk['text'])
        if matches:
            ranked.append((len(matches), chunk))
    ranked.sort(key=lambda item: -item[0])
    return ranked


def search(query, ranker=None):
    try:
        if not DIRECTORY.exists():
            return {'status': 'empty', 'entries': []}
        if DIRECTORY.is_symlink() or not DIRECTORY.is_dir():
            return {'status': 'error', 'entries': []}
        files = sorted((path for path in DIRECTORY.iterdir() if path.suffix.lower() == '.md'), key=lambda path: path.name.lower())
        if len(files) > MAX_FILES:
            return {'status': 'error', 'entries': []}
        chunks = []
        total = 0
        for path in files:
            if path.is_symlink() or not path.is_file():
                return {'status': 'error', 'entries': []}
            with path.open('rb') as source:
                data = source.read(MAX_FILE_BYTES + 1)
            total += len(data)
            if len(data) > MAX_FILE_BYTES or total > MAX_TOTAL_BYTES:
                return {'status': 'error', 'entries': []}
            chunks.extend(sections(data.decode('utf-8-sig'), path.name))
        if not chunks:
            return {'status': 'empty', 'entries': []}
        ranked = (ranker or keyword_rank)(chunks, query)
        if not ranked:
            return {'status': 'no_match', 'entries': []}
        threshold = max(1, (ranked[0][0] + 1) // 2)
        entries = []
        size = 0
        truncated = False
        for score, chunk in ranked:
            if score < threshold:
                break
            length = len(chunk['file']) + len(chunk['section']) + len(chunk['text'])
            if size + length > MAX_CONTEXT_CHARS:
                truncated = True
                break
            entries.append(chunk)
            size += length
        return {'status': 'found' if entries else 'no_match', 'entries': entries, 'truncated': truncated}
    except (OSError, UnicodeError, ValueError):
        return {'status': 'error', 'entries': []}
