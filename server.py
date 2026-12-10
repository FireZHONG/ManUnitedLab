import ctypes
import json
import mimetypes
import os
import socket
import subprocess
import sys
import threading
import time
import uuid
from ctypes import wintypes
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

from app import agent, conversations, data_source, error_log, lan, secrets, storage, sync, vision
from app.analysis import conversation_changes, conversation_snapshot, summarize

ROOT = Path(__file__).resolve().parent
STATIC = ROOT / 'static'
PORT = int(os.environ.get('FC_PORT', '8765'))
LAN = {'server': None, 'address': None, 'error': None}
LAN_LOCK = threading.Lock()
PAGE_CSP = "default-src 'self'; img-src 'self' data: https://s1.fifaaddict.com https://fifaaddict.com; style-src 'self'; script-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'"
LOGIN_CSP = "default-src 'none'; style-src 'self'; script-src 'self'; connect-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'"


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
    lan_mode = False

    def handle_error(self, request, client_address):
        error_log.record('request_error', reason='unexpected', exception=sys.exc_info()[1])


class LanHTTPServer(LocalHTTPServer):
    lan_mode = True


def lan_status():
    address = LAN['address']
    return {'enabled': LAN['server'] is not None,
            'address': f'http://{address}:{PORT}' if address else None,
            'pin_set': lan.pin_set(),
            'error': LAN['error']}


def start_lan():
    with LAN_LOCK:
        if LAN['server'] is not None:
            return lan_status()
        address = lan.default_ip()
        if not address:
            raise ValueError('未找到可用的局域网 IPv4 地址，请检查网络连接或设置 FC_LAN_IP。')
        try:
            server = LanHTTPServer((address, PORT), Handler)
        except OSError as exc:
            error_log.record('startup_error', reason='unexpected', exception=exc)
            LAN['error'] = '无法在局域网地址启动服务，端口可能被占用或被防火墙拦截。'
            raise ValueError(LAN['error']) from exc
        LAN['address'] = address
        LAN['error'] = None
        LAN['server'] = server
        threading.Thread(target=server.serve_forever, daemon=True).start()
        storage.set_setting('lan_enabled', '1')
        return lan_status()


def stop_lan(persist=True):
    with LAN_LOCK:
        server = LAN['server']
        LAN['server'] = None
        LAN['address'] = None
        if persist:
            storage.set_setting('lan_enabled', '0')
        lan.SESSIONS.clear()
    if server is not None:
        server.shutdown()
        server.server_close()


class Handler(BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        pass

    def host_names(self):
        names = {f'localhost:{PORT}', f'127.0.0.1:{PORT}'}
        if not self.server.lan_mode:
            return names
        if LAN['address']:
            names.add(f"{LAN['address']}:{PORT}")
        hostname = socket.gethostname().strip().lower()
        if hostname:
            names.add(f'{hostname}:{PORT}')
        return names

    def allowed(self):
        host = self.headers.get('Host', '').lower()
        names = self.host_names()
        if host not in names:
            return False
        origin = self.headers.get('Origin')
        if origin and origin not in {f'http://{name}' for name in names}:
            return False
        return True

    def cookie_value(self, name):
        raw = self.headers.get('Cookie')
        if not raw:
            return ''
        try:
            jar = SimpleCookie(raw)
        except ValueError:
            return ''
        morsel = jar.get(name)
        return morsel.value if morsel else ''

    def authorized(self):
        if not self.server.lan_mode:
            return True
        if urlparse(self.path).path in lan.PUBLIC_PATHS:
            return True
        return lan.SESSIONS.valid(self.cookie_value(lan.COOKIE_NAME), self.client_address[0])

    def route_blocked(self):
        return self.server.lan_mode and urlparse(self.path).path in lan.LAN_LOCAL_ONLY

    def redirect(self, location):
        self.send_response(303)
        self.send_header('Location', location)
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Length', '0')
        self.end_headers()

    def respond(self, status, payload, headers=None):
        if status >= 400:
            error_log.record('request_error', status=status, route=self.path.partition('?')[0])
        body = json.dumps(payload, ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        for header, value in (headers or {}).items():
            self.send_header(header, value)
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if not self.allowed():
            return self.respond(403, {'error': '访问来源无效。'})
        parsed = urlparse(self.path)
        if not self.authorized():
            if parsed.path == '/':
                return self.redirect('/lan-login.html')
            return self.respond(401, {'error': '请先输入本机 6 位访问口令。'})
        if self.route_blocked():
            return self.respond(403, {'error': '此功能仅限本机使用。'})
        if parsed.path == '/api/session':
            return self.respond(200, {'local': not self.server.lan_mode, 'lan': self.server.lan_mode})
        if parsed.path == '/api/lan':
            return self.respond(200, lan_status())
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
        files = {'/': ('index.html', PAGE_CSP), '/app.js': ('app.js', PAGE_CSP), '/styles.css': ('styles.css', PAGE_CSP),
                 '/lan-login.html': ('lan-login.html', LOGIN_CSP), '/lan-login.css': ('lan-login.css', LOGIN_CSP),
                 '/lan-login.js': ('lan-login.js', LOGIN_CSP)}
        if parsed.path not in files:
            return self.respond(404, {'error': '页面不存在。'})
        name, csp = files[parsed.path]
        file = STATIC / name
        content = file.read_bytes()
        self.send_response(200)
        self.send_header('Content-Type', (mimetypes.guess_type(file.name)[0] or 'text/plain') + '; charset=utf-8')
        self.send_header('Content-Length', str(len(content)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Content-Security-Policy', csp)
        self.end_headers()
        self.wfile.write(content)

    def do_POST(self):
        if not self.allowed():
            return self.respond(403, {'error': '访问来源无效。'})
        if not self.authorized():
            return self.respond(401, {'error': '请先输入本机 6 位访问口令。'})
        if self.route_blocked():
            return self.respond(403, {'error': '此功能仅限本机使用。'})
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
            if path in ('/api/coach-window', '/api/secrets', '/api/sync/export', '/api/sync/import', '/api/conversation/create', '/api/conversation/rename', '/api/conversation/delete', '/api/conversation/reset', '/api/conversation/stop', '/api/conversation/chat', '/api/lan/login', '/api/lan/logout', '/api/lan/pin'):
                if self.headers.get('Origin') != 'http://' + self.headers.get('Host', '').lower():
                    return self.respond(403, {'error': '此操作需要本机同源页面。'})
            if path == '/api/lan/login':
                client = self.client_address[0]
                ready, retry = lan.LIMITER.check(client)
                if not ready:
                    return self.respond(429, {'error': f'尝试次数过多，请在 {retry} 秒后重试。'}, {'Retry-After': str(retry)})
                pin = body.get('pin')
                if not isinstance(pin, str) or not lan.PIN_PATTERN.fullmatch(pin):
                    lan.LIMITER.fail(client)
                    return self.respond(400, {'error': '请输入 6 位数字访问口令。'})
                if not lan.verify_pin(pin):
                    lan.LIMITER.fail(client)
                    return self.respond(401, {'error': '访问口令不正确。'})
                lan.LIMITER.clear(client)
                token = lan.SESSIONS.create(client)
                cookie = f'{lan.COOKIE_NAME}={token}; HttpOnly; SameSite=Strict; Path=/; Max-Age={lan.SESSION_IDLE}'
                return self.respond(200, {'ok': True}, {'Set-Cookie': cookie})
            if path == '/api/lan/logout':
                lan.SESSIONS.drop(self.cookie_value(lan.COOKIE_NAME))
                cookie = f'{lan.COOKIE_NAME}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0'
                return self.respond(200, {'ok': True}, {'Set-Cookie': cookie})
            if path == '/api/lan':
                if body.get('action') == 'enable':
                    if not lan.pin_set():
                        raise ValueError('请先设置 6 位访问口令。')
                    result = start_lan()
                elif body.get('action') == 'disable':
                    stop_lan()
                    result = lan_status()
                else:
                    raise ValueError('无效的局域网操作。')
            elif path == '/api/lan/pin':
                lan.set_pin(body.get('pin'))
                result = lan_status()
            elif path == '/api/coach-window':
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
        if storage.get_setting('lan_enabled') == '1' and lan.pin_set():
            try:
                status = start_lan()
                print(f"局域网访问已恢复：{status['address']}", flush=True)
            except ValueError as exc:
                LAN['error'] = str(exc)
                print(f'局域网访问未能启动：{exc}', flush=True)
        print('按 Ctrl+C 停止服务。', flush=True)
        server.serve_forever()
    except KeyboardInterrupt:
        print('\n服务已停止。')
    except OSError as exc:
        error_log.record('startup_error', reason='unexpected', exception=exc)
        print(f'服务启动失败：{exc}', file=sys.stderr)
        sys.exit(1)
    finally:
        if LAN['server'] is not None:
            try:
                stop_lan(persist=False)
            except OSError:
                pass
