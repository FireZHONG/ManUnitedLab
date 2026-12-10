import hashlib
import hmac
import ipaddress
import json
import os
import re
import secrets
import socket
import threading
import time

from app import storage

PIN_ITERATIONS = 210_000
PIN_PATTERN = re.compile(r'[0-9]{6}')
SESSION_IDLE = 12 * 3600
SESSION_LIMIT = 8
FAILURE_LIMIT = 5
LOCK_SECONDS = (60, 300, 900)
CLIENT_LIMIT = 200
COOKIE_NAME = 'fc_lan_session'

PUBLIC_PATHS = frozenset({'/lan-login.html', '/lan-login.css', '/lan-login.js', '/api/lan/login'})

LAN_ALLOWED = frozenset({
    '/api/session', '/api/squad', '/api/players', '/api/player-search', '/api/player-detail',
    '/api/conversations', '/api/conversation', '/api/config', '/api/player',
    '/api/conversation/create', '/api/conversation/rename', '/api/conversation/delete',
    '/api/conversation/reset', '/api/conversation/stop', '/api/conversation/chat',
    '/api/lan/logout',
})

LAN_LOCAL_ONLY = frozenset({
    '/api/secrets', '/api/sync', '/api/sync/export', '/api/sync/import', '/api/coach-window',
    '/api/vision', '/api/chat', '/api/lan', '/api/lan/pin',
})


def default_ip():
    candidates = []
    override = os.environ.get('FC_LAN_IP', '').strip()
    if override:
        candidates.append(override)
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as probe:
            probe.settimeout(0.3)
            probe.connect(('223.5.5.5', 53))
            candidates.append(probe.getsockname()[0])
    except OSError:
        pass
    for candidate in candidates:
        try:
            address = ipaddress.ip_address(candidate)
        except ValueError:
            continue
        if address.version == 4 and address.is_private and not address.is_loopback and not address.is_link_local:
            return str(address)
    return None


def _read_pin():
    with storage.connect() as connection:
        row = connection.execute('SELECT value FROM settings WHERE key = ?', ('lan_pin',)).fetchone()
    if not row:
        return None
    try:
        record = json.loads(row[0])
    except ValueError:
        return None
    if not isinstance(record, dict):
        return None
    salt = record.get('salt')
    digest = record.get('hash')
    iterations = record.get('iterations')
    if not isinstance(salt, str) or not isinstance(digest, str) or type(iterations) is not int or not 100_000 <= iterations <= 1_000_000:
        return None
    return record


def pin_set():
    return _read_pin() is not None


def set_pin(value):
    if not isinstance(value, str) or not PIN_PATTERN.fullmatch(value):
        raise ValueError('访问口令必须是 6 位数字。')
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac('sha256', value.encode('utf-8'), salt, PIN_ITERATIONS)
    record = {'salt': salt.hex(), 'hash': digest.hex(), 'iterations': PIN_ITERATIONS, 'updated_at': int(time.time())}
    storage.set_setting('lan_pin', json.dumps(record, ensure_ascii=False))
    SESSIONS.clear()
    return True


def verify_pin(value):
    record = _read_pin()
    if record is None or not isinstance(value, str) or not PIN_PATTERN.fullmatch(value):
        return False
    try:
        salt = bytes.fromhex(record['salt'])
        expected = bytes.fromhex(record['hash'])
    except ValueError:
        return False
    digest = hashlib.pbkdf2_hmac('sha256', value.encode('utf-8'), salt, record['iterations'])
    return hmac.compare_digest(digest, expected)


class Sessions:
    def __init__(self):
        self._items = {}
        self._lock = threading.Lock()

    def create(self, client):
        token = secrets.token_urlsafe(32)
        now = time.monotonic()
        with self._lock:
            self._prune(now)
            if len(self._items) >= SESSION_LIMIT:
                oldest = min(self._items, key=lambda item: self._items[item]['expires'])
                self._items.pop(oldest, None)
            self._items[token] = {'expires': now + SESSION_IDLE, 'client': client}
        return token

    def valid(self, token, client):
        if not isinstance(token, str) or not token:
            return False
        now = time.monotonic()
        with self._lock:
            entry = self._items.get(token)
            if entry is None:
                return False
            if entry['expires'] <= now:
                self._items.pop(token, None)
                return False
            if entry['client'] != client:
                return False
            entry['expires'] = now + SESSION_IDLE
            return True

    def drop(self, token):
        if isinstance(token, str) and token:
            with self._lock:
                self._items.pop(token, None)

    def clear(self):
        with self._lock:
            self._items.clear()

    def _prune(self, now):
        for token in [token for token, entry in self._items.items() if entry['expires'] <= now]:
            self._items.pop(token, None)


class Limiter:
    def __init__(self):
        self._state = {}
        self._lock = threading.Lock()

    def check(self, client):
        now = time.monotonic()
        with self._lock:
            entry = self._state.get(client)
            if not entry:
                return True, 0
            remaining = entry.get('locked_until', 0) - now
            if remaining > 0:
                return False, int(remaining) + 1
            return True, 0

    def fail(self, client):
        now = time.monotonic()
        with self._lock:
            if len(self._state) >= CLIENT_LIMIT:
                self._state.pop(next(iter(self._state)), None)
            entry = self._state.setdefault(client, {'count': 0, 'locked_until': 0})
            entry['count'] += 1
            if entry['count'] >= FAILURE_LIMIT:
                level = min(entry['count'] - FAILURE_LIMIT, len(LOCK_SECONDS) - 1)
                entry['locked_until'] = now + LOCK_SECONDS[level]

    def clear(self, client):
        with self._lock:
            self._state.pop(client, None)


SESSIONS = Sessions()
LIMITER = Limiter()
