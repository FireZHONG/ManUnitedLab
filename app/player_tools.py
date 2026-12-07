import json
import re
import sqlite3
from contextlib import closing

from app import storage


TOOLS = [
    {'type': 'function', 'function': {
        'name': 'search_local_players',
        'description': '只读搜索本地已缓存的球员卡，支持姓名、赛季、来源默认位置和工资上下限组合筛选；位置支持常见缩写，工资上下限包含边界且未知工资不匹配。姓名按缓存文字匹配，赛季可按英文全称首字母推测缩写。仅匹配赛季的候选不代表姓名匹配，须核对；不访问网络。至少填写一个筛选条件。唯一匹配且从第一页开始时默认返回详情；可设置 include_details=false 仅返回列表。',
        'parameters': {'type': 'object', 'properties': {
            'name': {'type': 'string', 'description': '球员姓名的部分文字'},
            'season': {'type': 'string', 'description': '赛季的部分文字'},
            'position': {'type': 'string', 'description': '来源默认位置的部分文字或常见位置缩写，不表示其他适应位置'},
            'salary_min': {'type': 'integer', 'description': '工资下限，包含该值', 'minimum': 0, 'maximum': 1000},
            'salary_max': {'type': 'integer', 'description': '工资上限，包含该值', 'minimum': 0, 'maximum': 1000},
            'offset': {'type': 'integer', 'description': '结果起始序号，从 0 开始，每次最多返回 8 条', 'minimum': 0, 'maximum': 20000},
            'include_details': {'type': 'boolean', 'description': '是否在唯一匹配时附带缓存详情，默认 true；多于一条时仅返回列表'},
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
    {'type': 'function', 'function': {
        'name': 'compare_lineup_player',
        'description': '比较已保存首发槽位的球员与指定本地候选卡：以同一场上位置分别重算替换前后的强化、假定等级、曼联队套、军团和组合，比较细项、估算总评及工资；不修改阵容。候选强化仅在用户明确提供时填写；未提供则未知，不能猜测。',
        'parameters': {'type': 'object', 'properties': {
            'slot': {'type': 'string', 'description': '被替换的已保存首发槽位，如 LB、CDM'},
            'candidate_id': {'type': 'string', 'description': '已核对姓名和赛季的候选球员本地卡片 ID'},
            'candidate_enhancement': {'type': 'integer', 'minimum': 1, 'maximum': 13, 'description': '用户明确提供的候选卡强化等级；未知时省略'},
        }, 'required': ['slot', 'candidate_id'], 'additionalProperties': False},
    }},
    {'type': 'function', 'function': {
        'name': 'simulate_match_lineup',
        'description': '根据已保存的开场首发和用户明确的换人方案，模拟场上球员、组合及已实现的队套和强化军团加成；不读取实时比赛、不修改阵容。可用空列表分析开场阵容。每次按顺序传入从开场到目标时刻的完整换人列表；同一场上槽位可多次换人，已上场替补不能再次使用；不能猜测不明确的换人。',
        'parameters': {'type': 'object', 'properties': {
            'substitutions': {'type': 'array', 'maxItems': 7, 'items': {'type': 'object', 'properties': {
                'out': {'type': 'string', 'description': '下场球员所在的场上槽位，如 LW、ST；沿用开场槽位键'},
                'in': {'type': 'string', 'description': '上场球员的已保存替补槽位，如 SUB1'},
            }, 'required': ['out', 'in'], 'additionalProperties': False}},
        }, 'required': ['substitutions'], 'additionalProperties': False},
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


def season_matches(season, query):
    season = str(season or '').casefold()
    if query in season:
        return True
    tokens = re.findall(r'[a-z]+|[0-9]+', season)
    abbreviation = ''.join(token if token.isdigit() else token[0] for token in tokens)
    return bool(abbreviation) and query == abbreviation


POSITION_ALIASES = {
    'gk': ('守门员', '门将'), '门将': ('守门员', 'gk'),
    'cb': ('中后卫', '中卫'), '中卫': ('中后卫', 'cb'),
    'lb': ('左后卫',), 'rb': ('右后卫',), 'lwb': ('左翼卫',), 'rwb': ('右翼卫',),
    'cdm': ('防守型中场', '后腰'), '后腰': ('防守型中场', 'cdm'),
    'cm': ('中场',), 'cam': ('攻击型中场', '前腰'), '前腰': ('攻击型中场', 'cam'),
    'lm': ('左中场',), 'rm': ('右中场',), 'lw': ('左边锋',), 'rw': ('右边锋',),
    'st': ('中锋',), 'cf': ('影锋',),
}


def position_matches(position, query):
    position = str(position or '').strip().casefold()
    if query in POSITION_ALIASES:
        return position == query or position in POSITION_ALIASES[query]
    return query in position


def execute(name, arguments):
    if not isinstance(arguments, dict):
        return {'error': '查询参数必须是对象。'}
    if name == 'search_local_players':
        if not set(arguments).issubset(('name', 'season', 'position', 'salary_min', 'salary_max', 'offset', 'include_details')):
            return {'error': '不支持的查询参数。'}
        offset = arguments.get('offset', 0)
        if type(offset) is not int or not 0 <= offset <= 20000:
            return {'error': '结果起始序号须为 0 至 20000 的整数。'}
        include_details = arguments.get('include_details', True)
        if type(include_details) is not bool:
            return {'error': 'include_details 须为布尔值。'}
        criteria = {key: value for key, value in arguments.items() if key in ('name', 'season', 'position')}
        if any(not isinstance(value, str) or len(value) > 100 for value in criteria.values()):
            return {'error': '筛选条件须为不超过 100 字符的文字。'}
        filters = {key: value.strip().casefold() for key, value in criteria.items() if value.strip()}
        for key in ('salary_min', 'salary_max'):
            if key in arguments:
                value = arguments[key]
                if type(value) is not int or not 0 <= value <= 1000:
                    return {'error': '工资范围须为 0 至 1000 的整数。'}
                filters[key] = value
        if filters.get('salary_min', 0) > filters.get('salary_max', 1000):
            return {'error': '工资下限不能高于上限。'}
        if not filters:
            return {'error': '请至少提供姓名、赛季、位置或工资范围之一。'}
        all_players = read_players()
        def matches(player, selected):
            for key, value in selected.items():
                if key in ('salary_min', 'salary_max'):
                    salary = player.get('salary')
                    if type(salary) is not int or not 0 <= salary <= 1000 or (key == 'salary_min' and salary < value) or (key == 'salary_max' and salary > value):
                        return False
                elif key == 'season':
                    if not season_matches(player.get(key), value):
                        return False
                elif key == 'position':
                    if not position_matches(player.get(key), value):
                        return False
                elif value not in str(player.get(key) or '').casefold():
                    return False
            return True

        def sort_key(player):
            return (-(player.get('ovr') if type(player.get('ovr')) is int else -1), str(player.get('id', '')))

        players = sorted((player for player in all_players if matches(player, filters)), key=sort_key)
        details_included = include_details and len(players) == 1 and offset == 0
        fields, budget = (DETAIL_FIELDS, 12000) if details_included else (SEARCH_FIELDS, 800)
        result = {'players': [bounded_fields(player, fields, budget) for player in players[offset:offset + 8]], 'total': len(players), 'offset': offset, 'next_offset': offset + 8 if offset + 8 < len(players) else None, 'truncated': offset + 8 < len(players), 'details_included': details_included, 'note': '仅搜索本地缓存，位置筛选仅按来源默认位置，不代表其他适应位置；工资筛选包含边界且不包含工资未知的卡。赛季支持名称首字母缩写推测；结果按来源总评排序，须核对姓名和完整赛季。详情仅在请求且唯一匹配时返回，基础能力不包含强化或队套加成。'}
        if not players and 'name' in filters and 'season' in filters:
            relaxed_filters = {key: value for key, value in filters.items() if key != 'name'}
            candidates = sorted((player for player in all_players if matches(player, relaxed_filters)), key=sort_key)
            result['season_only_candidates'] = {'players': [bounded_fields(player, SEARCH_FIELDS, 800) for player in candidates[:8]], 'total': len(candidates), 'truncated': len(candidates) > 8, 'note': '以下仅匹配赛季及其他条件，不匹配姓名，不代表目标球员；可核对英文名并重新搜索，或不填姓名按赛季翻页。'}
        return result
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
