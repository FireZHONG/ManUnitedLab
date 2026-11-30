import json
import sqlite3
from contextlib import closing

from app import storage


TOOLS = [
    {'type': 'function', 'function': {
        'name': 'search_local_players',
        'description': '只读搜索本地已缓存的球员卡，支持姓名、赛季、位置组合筛选；不访问网络。至少填写一个筛选条件。',
        'parameters': {'type': 'object', 'properties': {
            'name': {'type': 'string', 'description': '球员姓名的部分文字'},
            'season': {'type': 'string', 'description': '赛季的部分文字'},
            'position': {'type': 'string', 'description': '来源位置的部分文字'},
            'offset': {'type': 'integer', 'description': '结果起始序号，从 0 开始，每次最多返回 8 条', 'minimum': 0, 'maximum': 20000},
        }, 'additionalProperties': False},
    }},
    {'type': 'function', 'function': {
        'name': 'get_local_player',
        'description': '按本地球员卡 ID 读取已缓存详情；阵容中的 player_id 可直接使用，多个球员优先使用批量工具。资料来自第三方，可能不完整或过期。',
        'parameters': {'type': 'object', 'properties': {
            'id': {'type': 'string', 'description': '本地缓存球员卡 ID'},
        }, 'required': ['id'], 'additionalProperties': False},
    }},
    {'type': 'function', 'function': {
        'name': 'get_local_players',
        'description': '按球员卡 ID 批量读取本地缓存详情，每次最多 11 张；可直接使用阵容摘要中的 player_id，适合分析整套阵容。',
        'parameters': {'type': 'object', 'properties': {
            'ids': {'type': 'array', 'items': {'type': 'string'}, 'minItems': 1, 'maxItems': 11, 'description': '本地缓存球员卡 ID 列表，不要传空值'},
        }, 'required': ['ids'], 'additionalProperties': False},
    }},
]

DETAIL_FIELDS = ('id', 'name', 'season', 'position', 'ovr', 'salary', 'club', 'height_cm', 'weight_kg', 'weak_foot', 'preferred_foot', 'left_foot', 'right_foot', 'attributes', 'position_ovrs', 'traits', 'trait_details', 'profile', 'club_career', 'attributes_note', 'data_note', 'source_url', 'fetched_at')
SEARCH_FIELDS = ('id', 'name', 'season', 'position', 'ovr', 'salary', 'source_url', 'fetched_at')
BATCH_FIELDS = SEARCH_FIELDS + tuple(field for field in DETAIL_FIELDS if field not in SEARCH_FIELDS)


def read_players(identifier=None):
    if not storage.DATABASE.exists():
        return []
    with closing(sqlite3.connect(storage.DATABASE.resolve().as_uri() + '?mode=ro', uri=True, timeout=10)) as connection:
        if identifier is None:
            rows = connection.execute('SELECT data FROM players').fetchall()
        else:
            rows = connection.execute('SELECT data FROM players WHERE id = ?', (identifier,)).fetchall()
    return [json.loads(row[0]) for row in rows]


def bounded_fields(player, fields, budget):
    result = {}
    omitted = []
    for field in fields:
        if field not in player:
            continue
        candidate = {**result, field: player[field]}
        if len(json.dumps(candidate, ensure_ascii=False)) <= budget:
            result[field] = player[field]
        else:
            omitted.append(field)
    if omitted:
        result['omitted_due_to_size'] = omitted
    return result


def execute(name, arguments):
    if not isinstance(arguments, dict):
        return {'error': '查询参数必须是对象。'}
    if name == 'search_local_players':
        if not set(arguments).issubset(('name', 'season', 'position', 'offset')):
            return {'error': '不支持的查询参数。'}
        offset = arguments.get('offset', 0)
        if type(offset) is not int or not 0 <= offset <= 20000:
            return {'error': '结果起始序号须为 0 至 20000 的整数。'}
        criteria = {key: value for key, value in arguments.items() if key != 'offset'}
        if any(not isinstance(value, str) or len(value) > 100 for value in criteria.values()):
            return {'error': '筛选条件须为不超过 100 字符的文字。'}
        filters = {key: value.strip().casefold() for key, value in criteria.items() if value.strip()}
        if not filters:
            return {'error': '请至少提供姓名、赛季或位置之一。'}
        players = [player for player in read_players() if all(value in str(player.get(key) or '').casefold() for key, value in filters.items())]
        players.sort(key=lambda player: (-(player.get('ovr') if type(player.get('ovr')) is int else -1), str(player.get('id', ''))))
        return {'players': [bounded_fields(player, SEARCH_FIELDS, 800) for player in players[offset:offset + 8]], 'total': len(players), 'offset': offset, 'next_offset': offset + 8 if offset + 8 < len(players) else None, 'truncated': offset + 8 < len(players), 'note': '仅搜索本地缓存，结果按来源总评排序；可翻页或增加条件缩小范围。'}
    if name == 'get_local_player':
        identifier = arguments.get('id')
        if set(arguments) != {'id'} or not isinstance(identifier, str) or not identifier.strip() or len(identifier) > 100:
            return {'error': '请提供有效的本地球员卡 ID。'}
        players = read_players(identifier.strip())
        return {'player': bounded_fields(players[0], DETAIL_FIELDS, 12000) if players else None, 'note': '本地缓存的第三方资料，可能过期、不完整；基础能力不包含强化或队套加成。'}
    if name == 'get_local_players':
        identifiers = arguments.get('ids')
        if set(arguments) != {'ids'} or not isinstance(identifiers, list) or not 1 <= len(identifiers) <= 11 or any(not isinstance(identifier, str) or not identifier.strip() or len(identifier) > 100 for identifier in identifiers):
            return {'error': '请提供 1 至 11 个有效的本地球员卡 ID。'}
        identifiers = list(dict.fromkeys(identifier.strip() for identifier in identifiers))
        players = {}
        if storage.DATABASE.exists():
            with closing(sqlite3.connect(storage.DATABASE.resolve().as_uri() + '?mode=ro', uri=True, timeout=10)) as connection:
                placeholders = ','.join('?' for identifier in identifiers)
                rows = connection.execute(f'SELECT id, data FROM players WHERE id IN ({placeholders})', identifiers).fetchall()
            players = {row[0]: json.loads(row[1]) for row in rows}
        return {'players': [{'id': identifier, 'player': bounded_fields(players[identifier], BATCH_FIELDS, 4000) if identifier in players else None} for identifier in identifiers], 'note': '仅查询本地缓存，未找到的卡片为 null；第三方资料可能过期、不完整，省略字段见 omitted_due_to_size。基础能力不包含强化或队套加成。'}
    return {'error': '不支持的工具。'}
