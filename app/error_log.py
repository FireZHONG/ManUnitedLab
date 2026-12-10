import json
import os
import sys
import threading
from datetime import datetime, timezone
from pathlib import Path

from app import storage

ROOT = Path(__file__).resolve().parent.parent
MAX_BYTES = 1024 * 1024
BACKUP_COUNT = 3
LOCK = threading.Lock()
_WARNED = False
EVENTS = {'model_http', 'model_network', 'model_response', 'request_error', 'chat_error', 'player_refresh', 'startup_error'}
PHASES = {'web', 'local_tools', 'chat', 'vision'}
PROVIDERS = {'local', 'openai', 'deepseek', 'online'}
REASONS = {'unknown', 'thinking_tools', 'reasoning_context', 'content_risk', 'context_length', 'web_tool_parameters', 'tools_unsupported', 'insufficient_quota', 'rate_limit', 'invalid_response', 'network', 'timeout', 'handled', 'validation', 'unexpected', 'stale_cache'}
ROUTES = {'/api/squad', '/api/players', '/api/player-search', '/api/player-detail', '/api/conversations', '/api/conversation', '/api/config', '/api/secrets', '/api/sync', '/api/coach-window', '/api/sync/export', '/api/sync/import', '/api/player', '/api/vision', '/api/conversation/create', '/api/conversation/rename', '/api/conversation/delete', '/api/conversation/reset', '/api/conversation/stop', '/api/conversation/chat', '/api/chat', '/api/session', '/api/lan', '/api/lan/login', '/api/lan/logout', '/api/lan/pin'}
SOURCE_FILES = {'server.py', 'app/agent.py', 'app/analysis.py', 'app/conversations.py', 'app/data_source.py', 'app/error_log.py', 'app/knowledge.py', 'app/lan.py', 'app/player_tools.py', 'app/secrets.py', 'app/storage.py', 'app/sync.py', 'app/vision.py'}
EXCEPTION_TYPES = {ValueError: 'ValueError', TypeError: 'TypeError', KeyError: 'KeyError', OSError: 'OSError', TimeoutError: 'TimeoutError', RuntimeError: 'RuntimeError', UnicodeDecodeError: 'UnicodeDecodeError', json.JSONDecodeError: 'JSONDecodeError'}
ERROR_SHAPES = {'error_object', 'error_string', 'top_level_object', 'other_json', 'invalid_json', 'empty', 'unreadable'}
ERROR_TYPES = {'invalid_request_error', 'invalid_request', 'api_error', 'server_error', 'authentication_error', 'permission_error', 'rate_limit_error'}
ERROR_CODES = {'invalid_request_error', 'invalid_request', 'invalid_model', 'model_not_found', 'context_length_exceeded', 'context_window_exceeded', 'insufficient_quota', 'rate_limit_exceeded', 'content_filter'}
ERROR_FIELDS = {'messages', 'tools', 'tool_choice', 'model', 'thinking', 'temperature', 'max_tokens', 'response_format', 'web_search_options', 'allowed_domains', 'blocked_domains', 'user_location', 'safety_check', 'reasoning_content'}


def record(event, *, phase=None, provider=None, reason=None, status=None, route=None, request_bytes=None, message_count=None, tool_count=None, exception=None, error_shape=None, error_type=None, error_code=None, error_fields=None):
    global _WARNED
    if not isinstance(event, str) or event not in EVENTS:
        return
    entry = {'time': datetime.now(timezone.utc).isoformat(timespec='seconds'), 'event': event}
    for key, value, allowed in (('phase', phase, PHASES), ('provider', provider, PROVIDERS), ('reason', reason, REASONS), ('route', route, ROUTES), ('error_shape', error_shape, ERROR_SHAPES), ('error_type', error_type, ERROR_TYPES), ('error_code', error_code, ERROR_CODES)):
        if isinstance(value, str) and value in allowed:
            entry[key] = value
    if isinstance(error_fields, (tuple, list, set)):
        fields = sorted({field for field in error_fields if isinstance(field, str) and field in ERROR_FIELDS})
        if fields:
            entry['error_fields'] = fields
    for key, value, upper in (('status', status, 599), ('request_bytes', request_bytes, 100000000), ('message_count', message_count, 1000), ('tool_count', tool_count, 1000)):
        if type(value) is int and 0 <= value <= upper:
            entry[key] = value
    if exception is not None:
        entry['exception_type'] = EXCEPTION_TYPES.get(type(exception), 'other')
        frames = []
        traceback = exception.__traceback__
        while traceback:
            try:
                source = Path(traceback.tb_frame.f_code.co_filename).resolve().relative_to(ROOT).as_posix()
            except (OSError, ValueError):
                source = ''
            if source in SOURCE_FILES:
                frames.append({'file': source, 'line': traceback.tb_lineno})
            traceback = traceback.tb_next
        if frames:
            entry['frames'] = frames[-12:]
    line = json.dumps(entry, ensure_ascii=True, separators=(',', ':')) + '\n'
    try:
        with LOCK:
            storage.DATA_DIR.mkdir(exist_ok=True)
            log = storage.DATA_DIR / 'errors.jsonl'
            if log.exists() and log.stat().st_size + len(line.encode('utf-8')) > MAX_BYTES:
                for index in range(BACKUP_COUNT - 1, 0, -1):
                    source = storage.DATA_DIR / f'errors.jsonl.{index}'
                    if source.exists():
                        os.replace(source, storage.DATA_DIR / f'errors.jsonl.{index + 1}')
                os.replace(log, storage.DATA_DIR / 'errors.jsonl.1')
            with log.open('a', encoding='utf-8') as handle:
                handle.write(line)
    except OSError:
        if not _WARNED:
            _WARNED = True
            try:
                print('无法写入本机错误日志，请检查 data 目录权限和磁盘空间。', file=sys.stderr, flush=True)
            except (AttributeError, OSError, ValueError):
                pass
