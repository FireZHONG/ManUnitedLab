import json
import re
import time
import uuid

from app import storage

MODES = ('openai', 'deepseek', 'online', 'local')


def now():
    return time.time_ns() // 1_000_000


def identifier(value):
    if not isinstance(value, str) or not re.fullmatch(r'[a-f0-9]{32}', value):
        raise ValueError('对话 ID 无效。')
    return value


def row_to_conversation(row):
    if not row:
        raise ValueError('对话不存在，可能已被删除。')
    return {'id': row[0], 'title': row[1], 'created_at': row[2], 'updated_at': row[3],
            'generation': row[4], 'mode': row[5], 'pending': bool(row[6]), 'messages': json.loads(row[7])}


def get_from(connection, value):
    return row_to_conversation(connection.execute('SELECT id, title, created_at, updated_at, generation, mode, pending, messages FROM conversations WHERE id = ?', (identifier(value),)).fetchone())


def list_conversations():
    with storage.connect() as connection:
        rows = connection.execute('SELECT id, title, created_at, updated_at, pending FROM conversations ORDER BY updated_at DESC, id DESC').fetchall()
    return [{'id': row[0], 'title': row[1], 'created_at': row[2], 'updated_at': row[3], 'pending': bool(row[4])} for row in rows]


def get(value):
    with storage.connect() as connection:
        return get_from(connection, value)


def create():
    value = uuid.uuid4().hex
    timestamp = now()
    with storage.connect() as connection:
        connection.execute('INSERT INTO conversations (id, title, created_at, updated_at, messages) VALUES (?, ?, ?, ?, ?)', (value, '新对话', timestamp, timestamp, '[]'))
        return get_from(connection, value)


def rename(value, title):
    identifier(value)
    if not isinstance(title, str) or not title.strip() or len(title.strip()) > 80:
        raise ValueError('对话名称须为 1–80 个字符。')
    with storage.connect() as connection:
        connection.execute('BEGIN IMMEDIATE')
        conversation = get_from(connection, value)
        connection.execute('UPDATE conversations SET title = ?, updated_at = ? WHERE id = ?', (title.strip(), now(), value))
        conversation['title'] = title.strip()
        return conversation


def delete(value):
    identifier(value)
    with storage.connect() as connection:
        connection.execute('BEGIN IMMEDIATE')
        conversation = get_from(connection, value)
        if conversation['pending']:
            raise ValueError('对话正在等待回复，请先结束等待。')
        connection.execute('DELETE FROM conversations WHERE id = ?', (value,))


def reset_context(value):
    identifier(value)
    with storage.connect() as connection:
        connection.execute('BEGIN IMMEDIATE')
        conversation = get_from(connection, value)
        if conversation['pending']:
            raise ValueError('对话正在等待回复，暂时无法切换模型。')
        connection.execute('UPDATE conversations SET generation = generation + 1 WHERE id = ?', (value,))
        return get_from(connection, value)


def start(value, text, mode, snapshot):
    identifier(value)
    if not isinstance(text, str) or not text.strip() or len(text.strip()) > 5000:
        raise ValueError('请输入 1–5000 个字符的问题。')
    if mode not in MODES:
        raise ValueError('请选择有效的模型来源。')
    text = text.strip()
    request_id = uuid.uuid4().hex
    with storage.connect() as connection:
        connection.execute('BEGIN IMMEDIATE')
        conversation = get_from(connection, value)
        if conversation['pending']:
            raise ValueError('该对话正在等待回复。')
        messages = conversation['messages']
        if len(messages) >= 1000:
            raise ValueError('该对话已达到消息数量上限，请新建对话。')
        generation = conversation['generation'] + (1 if conversation['mode'] and conversation['mode'] != mode else 0)
        previous = next((item.get('squad_snapshot') for item in reversed(messages) if item.get('generation') == generation and item.get('role') == 'user' and item.get('status') == 'complete'), None)
        messages.append({'role': 'user', 'content': text, 'mode': mode, 'generation': generation, 'status': 'pending', 'squad_snapshot': snapshot})
        title = text.replace('\n', ' ')[:40] if not conversation['messages'][:-1] and conversation['title'] == '新对话' else conversation['title']
        connection.execute('UPDATE conversations SET title = ?, updated_at = ?, generation = ?, mode = ?, pending = ?, messages = ? WHERE id = ?',
                           (title, now(), generation, mode, request_id, json.dumps(messages, ensure_ascii=False), value))
        context = [{'role': item['role'], 'content': item['content']} for item in messages if item['generation'] == generation and item.get('status') in ('complete', 'pending') and item['role'] in ('user', 'assistant')]
    return request_id, context, previous


def finish(value, request_id, reply=None, error=None):
    with storage.connect() as connection:
        connection.execute('BEGIN IMMEDIATE')
        row = connection.execute('SELECT id, title, created_at, updated_at, generation, mode, pending, messages FROM conversations WHERE id = ?', (identifier(value),)).fetchone()
        if not row or row[6] != request_id:
            return None
        conversation = row_to_conversation(row)
        messages = conversation['messages']
        pending_message = messages[-1]
        pending_message['status'] = 'failed' if error else 'complete'
        if error:
            pending_message.pop('squad_snapshot', None)
        else:
            for item in messages[:-1]:
                item.pop('squad_snapshot', None)
        messages.append({'role': 'error' if error else 'assistant', 'content': error or reply, 'mode': pending_message['mode'], 'generation': pending_message['generation'], 'status': 'failed' if error else 'complete'})
        connection.execute('UPDATE conversations SET pending = NULL, updated_at = ?, messages = ? WHERE id = ?', (now(), json.dumps(messages, ensure_ascii=False), value))
        return get_from(connection, value)


def stop_waiting(value):
    identifier(value)
    with storage.connect() as connection:
        connection.execute('BEGIN IMMEDIATE')
        row = connection.execute('SELECT id, title, created_at, updated_at, generation, mode, pending, messages FROM conversations WHERE id = ?', (value,)).fetchone()
        conversation = row_to_conversation(row)
        if row[6]:
            messages = conversation['messages']
            messages[-1]['status'] = 'failed'
            messages[-1].pop('squad_snapshot', None)
            messages.append({'role': 'error', 'content': '已结束等待；原请求可能仍在服务商处理，结果不会保存。', 'mode': conversation['mode'], 'generation': conversation['generation'], 'status': 'failed'})
            connection.execute('UPDATE conversations SET pending = NULL, updated_at = ?, messages = ? WHERE id = ?', (now(), json.dumps(messages, ensure_ascii=False), value))
        return get_from(connection, value)
