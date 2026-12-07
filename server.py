import ctypes
import json
import mimetypes
import os
import subprocess
import sys
import threading
import time
import uuid
from ctypes import wintypes
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

from app import agent, conversations, data_source, error_log, secrets, storage, sync, vision
from app.analysis import conversation_changes, conversation_snapshot, summarize

ROOT = Path(__file__).resolve().parent
STATIC = ROOT / 'static'
PORT = int(os.environ.get('FC_PORT', '8765'))


def resize_coach_window(token):
    user32 = ctypes.WinDLL('user32', use_last_error=True)
    callback_type = ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)
    user32.EnumWindows.argtypes = (callback_type, wintypes.LPARAM)
    user32.GetWindowTextW.argtypes = (wintypes.HWND, wintypes.LPWSTR, ctypes.c_int)
    user32.GetClassNameW.argtypes = (wintypes.HWND, wintypes.LPWSTR, ctypes.c_int)
    user32.IsWindowVisible.argtypes = (wintypes.HWND,)
    user32.IsZoomed.argtypes = (wintypes.HWND,)
    user32.ShowWindow.argtypes = (wintypes.HWND, ctypes.c_int)
    user32.MonitorFromWindow.argtypes = (wintypes.HWND, wintypes.DWORD)
    user32.MonitorFromWindow.restype = wintypes.HANDLE
    user32.GetMonitorInfoW.argtypes = (wintypes.HANDLE, ctypes.c_void_p)
    user32.SetWindowPos.argtypes = (wintypes.HWND, wintypes.HWND, ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_int, wintypes.UINT)

    class MonitorInfo(ctypes.Structure):
        _fields_ = [('size', wintypes.DWORD), ('monitor', wintypes.RECT), ('work', wintypes.RECT), ('flags', wintypes.DWORD)]

    deadline = time.monotonic() + 15
    while time.monotonic() < deadline:
        matches = []

        @callback_type
        def find_window(handle, unused):
            title = ctypes.create_unicode_buffer(256)
            window_class = ctypes.create_unicode_buffer(64)
            if (user32.IsWindowVisible(handle)
                    and user32.GetWindowTextW(handle, title, len(title))
                    and user32.GetClassNameW(handle, window_class, len(window_class))
                    and window_class.value == 'Chrome_WidgetWin_1'
                    and title.value.startswith(f'CoachWindow-{token}')):
                matches.append(handle)
            return True

        user32.EnumWindows(find_window, 0)
        if len(matches) == 1:
            handle = matches[0]
            info = MonitorInfo()
            info.size = ctypes.sizeof(info)
            if not user32.GetMonitorInfoW(user32.MonitorFromWindow(handle, 2), ctypes.byref(info)):
                return
            width = min(1200, info.work.right - info.work.left)
            height = min(800, info.work.bottom - info.work.top)
            left = info.work.left + (info.work.right - info.work.left - width) // 2
            top = info.work.top + (info.work.bottom - info.work.top - height) // 2
            if user32.IsZoomed(handle):
                user32.ShowWindow(handle, 9)
            user32.SetWindowPos(handle, None, left, top, width, height, 0x0014)
            return
        time.sleep(0.1)


def open_coach_window(host):
    candidates = []
    if os.name == 'nt':
        import winreg
        for root in (winreg.HKEY_CURRENT_USER, winreg.HKEY_LOCAL_MACHINE):
            for view in (winreg.KEY_WOW64_64KEY, winreg.KEY_WOW64_32KEY):
                try:
                    with winreg.OpenKey(root, r'SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe', 0, winreg.KEY_READ | view) as key:
                        candidates.append(Path(winreg.QueryValueEx(key, None)[0]))
                except OSError:
                    pass
        for name in ('PROGRAMFILES', 'PROGRAMFILES(X86)', 'LOCALAPPDATA'):
            if os.environ.get(name):
                candidates.append(Path(os.environ[name]) / 'Google' / 'Chrome' / 'Application' / 'chrome.exe')
    chrome = next((candidate for candidate in candidates if candidate.is_file()), None)
    if not chrome:
        raise ValueError('未找到 Google Chrome，请安装 Chrome 后重试。')
    token = uuid.uuid4().hex
    try:
        subprocess.Popen([str(chrome), '--new-window', '--window-size=1200,800', f'http://{host}/?coach=1&window={token}'], close_fds=True)
    except OSError as exc:
        raise ValueError('无法启动 Chrome，请检查浏览器安装。') from exc
    threading.Thread(target=resize_coach_window, args=(token,), daemon=True).start()


class LocalHTTPServer(ThreadingHTTPServer):
    def handle_error(self, request, client_address):
        error_log.record('request_error', reason='unexpected', exception=sys.exc_info()[1])


class Handler(BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        pass

    def allowed(self):
        host = self.headers.get('Host', '').lower()
        if host not in (f'localhost:{PORT}', f'127.0.0.1:{PORT}'):
            return False
        origin = self.headers.get('Origin')
        if origin and origin not in (f'http://localhost:{PORT}', f'http://127.0.0.1:{PORT}'):
            return False
        return True

    def respond(self, status, payload):
        if status >= 400:
            error_log.record('request_error', status=status, route=self.path.partition('?')[0])
        body = json.dumps(payload, ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if not self.allowed():
            return self.respond(403, {'error': '访问来源无效。'})
        parsed = urlparse(self.path)
        if parsed.path == '/api/squad':
            return self.respond(200, storage.get_squad())
        if parsed.path == '/api/players':
            query = parse_qs(parsed.query).get('q', [''])[0][:100]
            return self.respond(200, {'players': storage.search_players(query)})
        if parsed.path == '/api/player-search':
            query = parse_qs(parsed.query).get('q', [''])[0]
            try:
                return self.respond(200, data_source.search_players(query))
            except ValueError as exc:
                return self.respond(400, {'error': str(exc)})
        if parsed.path == '/api/player-detail':
            identifier = parse_qs(parsed.query).get('id', [''])[0]
            try:
                return self.respond(200, {'player': data_source.fetch_player(identifier)})
            except ValueError as exc:
                return self.respond(400, {'error': str(exc)})
        if parsed.path == '/api/conversations':
            return self.respond(200, {'conversations': conversations.list_conversations()})
        if parsed.path == '/api/conversation':
            try:
                return self.respond(200, {'conversation': conversations.get(parse_qs(parsed.query).get('id', [''])[0])})
            except ValueError as exc:
                return self.respond(400, {'error': str(exc)})
        if parsed.path == '/api/config':
            return self.respond(200, agent.configuration_status())
        if parsed.path == '/api/secrets':
            return self.respond(200, {provider: secrets.status(provider) for provider in secrets.PROVIDERS})
        if parsed.path == '/api/sync':
            try:
                return self.respond(200, sync.status())
            except ValueError as exc:
                return self.respond(400, {'error': str(exc)})
        files = {'/': 'index.html', '/app.js': 'app.js', '/styles.css': 'styles.css'}
        if parsed.path not in files:
            return self.respond(404, {'error': '页面不存在。'})
        file = STATIC / files[parsed.path]
        content = file.read_bytes()
        self.send_response(200)
        self.send_header('Content-Type', (mimetypes.guess_type(file.name)[0] or 'text/plain') + '; charset=utf-8')
        self.send_header('Content-Length', str(len(content)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Content-Security-Policy', "default-src 'self'; img-src 'self' data: https://s1.fifaaddict.com https://fifaaddict.com; style-src 'self'; script-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'")
        self.end_headers()
        self.wfile.write(content)

    def do_POST(self):
        if not self.allowed():
            return self.respond(403, {'error': '访问来源无效。'})
        if not self.headers.get('Content-Type', '').lower().startswith('application/json'):
            return self.respond(415, {'error': '请求格式无效。'})
        try:
            length = int(self.headers.get('Content-Length', '0'))
            if length <= 0 or length > 6 * 1024 * 1024:
                raise ValueError('请求内容为空或过大。')
            body = json.loads(self.rfile.read(length).decode('utf-8'))
            if not isinstance(body, dict):
                raise ValueError('请求格式无效。')
            path = urlparse(self.path).path
            if path in ('/api/coach-window', '/api/secrets', '/api/sync/export', '/api/sync/import', '/api/conversation/create', '/api/conversation/rename', '/api/conversation/delete', '/api/conversation/reset', '/api/conversation/stop', '/api/conversation/chat'):
                if self.headers.get('Origin') != 'http://' + self.headers.get('Host', '').lower():
                    return self.respond(403, {'error': '此操作需要本机同源页面。'})
            if path == '/api/coach-window':
                open_coach_window(self.headers.get('Host', '').lower())
                result = {'ok': True}
            elif path == '/api/secrets':
                provider = body.get('provider')
                if body.get('action') == 'save':
                    result = secrets.save(provider, body.get('key'))
                elif body.get('action') == 'delete':
                    result = secrets.delete(provider)
                else:
                    raise ValueError('无效的密钥操作。')
            elif path == '/api/sync/export':
                result = sync.export(body.get('file_hash'), body.get('data_hash'), body.get('force') is True)
            elif path == '/api/sync/import':
                result = sync.import_snapshot(body.get('file_hash'), body.get('data_hash'), body.get('allow_legacy_tactics') is True, body.get('allow_legacy_substitutes') is True, body.get('allow_legacy_position_ovrs') is True)
            elif path == '/api/player':
                value = body.get('url', '')
                if not isinstance(value, str):
                    raise ValueError('请输入球员详情链接。')
                identifier = data_source.player_id(value)
                try:
                    player = data_source.fetch_player(identifier)
                    cached = storage.get_player(identifier)
                    if cached and set(cached.get('position_ovrs', {})) - set(player.get('position_ovrs', {})):
                        raise ValueError('刷新结果缺少已缓存的位置总评。')
                    player = storage.save_player(player)
                    result = {'player': player, 'stale': False}
                except ValueError as exc:
                    player = storage.get_player(identifier)
                    if not player:
                        raise
                    error_log.record('player_refresh', route='/api/player', reason='stale_cache', exception=exc)
                    result = {'player': player, 'stale': True, 'warning': '刷新失败，当前显示的是本地缓存，请核对抓取时间。'}
            elif path == '/api/squad':
                result = storage.save_squad(body)
            elif path == '/api/vision':
                result = {'players': vision.recognize(body.get('image'), body.get('mode', 'local'))}
            elif path == '/api/conversation/create':
                result = {'conversation': conversations.create()}
            elif path == '/api/conversation/rename':
                result = {'conversation': conversations.rename(body.get('id'), body.get('title'))}
            elif path == '/api/conversation/delete':
                conversations.delete(body.get('id'))
                result = {'deleted': True}
            elif path == '/api/conversation/reset':
                result = {'conversation': conversations.reset_context(body.get('id'))}
            elif path == '/api/conversation/stop':
                result = {'conversation': conversations.stop_waiting(body.get('id'))}
            elif path == '/api/conversation/chat':
                identifier = body.get('id')
                mode = body.get('mode', 'local')
                web_search = body.get('web_search', False)
                if not isinstance(web_search, bool):
                    raise ValueError('联网搜索开关状态无效。')
                if web_search and not agent.web_search_supported(mode):
                    raise ValueError('当前模型不支持联网搜索。')
                summary = summarize(storage.get_squad(), body.get('salary_cap'))
                snapshot = conversation_snapshot(summary)
                request_id, messages, previous = conversations.start(identifier, body.get('message'), mode, snapshot)
                usage_recorder = conversations.UsageRecorder(identifier, request_id)
                web_info = {}
                try:
                    if web_search:
                        reply = agent.chat(summary, messages, mode, conversation_changes(previous, snapshot), web_search=True, web_info=web_info, usage_recorder=usage_recorder)
                    else:
                        reply = agent.chat(summary, messages, mode, conversation_changes(previous, snapshot), usage_recorder=usage_recorder)
                    error = None
                except ValueError as exc:
                    error_log.record('chat_error', route='/api/conversation/chat', provider=mode, reason='handled', exception=exc)
                    reply, error = None, str(exc)
                except Exception as exc:
                    error_log.record('chat_error', route='/api/conversation/chat', provider=mode, reason='unexpected', exception=exc)
                    reply, error = None, '本地服务发生错误，请重试。'
                conversation = conversations.finish(identifier, request_id, reply=reply, error=error)
                if conversation is None:
                    raise ValueError('已结束等待，本次回复未保存。')
                result = {'conversation': conversation, 'failed': bool(error)}
                if web_search and not error:
                    result['web_info'] = web_info
            elif path == '/api/chat':
                result = {'reply': agent.chat(summarize(storage.get_squad(), body.get('salary_cap')), body.get('messages'), body.get('mode', 'local'))}
            else:
                return self.respond(404, {'error': '接口不存在。'})
            return self.respond(200, result)
        except (ValueError, json.JSONDecodeError, UnicodeDecodeError) as exc:
            return self.respond(400, {'error': str(exc) or '请求数据无效。'})
        except (BrokenPipeError, ConnectionResetError):
            return
        except Exception as exc:
            error_log.record('request_error', route=self.path.partition('?')[0], reason='unexpected', exception=exc)
            return self.respond(500, {'error': '本地服务发生错误，请重试。'})


if __name__ == '__main__':
    try:
        server = LocalHTTPServer(('127.0.0.1', PORT), Handler)
        print(f'FC Online 助手已启动：http://127.0.0.1:{PORT}', flush=True)
        print('按 Ctrl+C 停止服务。', flush=True)
        server.serve_forever()
    except KeyboardInterrupt:
        print('\n服务已停止。')
    except OSError as exc:
        error_log.record('startup_error', reason='unexpected', exception=exc)
        print(f'服务启动失败：{exc}', file=sys.stderr)
        sys.exit(1)
