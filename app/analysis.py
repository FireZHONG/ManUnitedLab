import re
import unicodedata

from app.storage import get_player


COMBO_PLAYERS = {
    'ferdinand': {'name': '费迪南德', 'aliases': ['rio ferdinand', '里奥费迪南德', '费迪南德']},
    'vidic': {'name': '维迪奇', 'aliases': ['nemanja vidic', '维迪奇']},
    'ronaldo': {'name': 'C 罗', 'aliases': ['c ronaldo dos santos aveiro', 'cristiano ronaldo', 'cristiano ronaldo dos santos aveiro', 'c罗', '克里斯蒂亚诺罗纳尔多']},
    'rooney': {'name': '鲁尼', 'aliases': ['wayne rooney', '鲁尼', '韦恩鲁尼']},
    'tevez': {'name': '特维斯', 'aliases': ['carlos tevez', '特维斯', '卡洛斯特维斯']},
}
COMBO_RULES = [
    {'name': '红魔铁闸', 'members': ['ferdinand', 'vidic'], 'attributes': {'抢断': 1, '人盯人': 1}},
    {'name': '红魔三叉戟', 'members': ['ronaldo', 'rooney', 'tevez'], 'attributes': {'速度': 2, '射术': 1}},
]


def combo_identity(name):
    def normalize(value):
        decomposed = unicodedata.normalize('NFKD', value or '')
        return re.sub(r'[^a-z0-9\u4e00-\u9fff]', '', re.sub(r'[\u0300-\u036f]', '', decomposed).lower())

    normalized = normalize(name)
    return next((key for key, player in COMBO_PLAYERS.items() if any(normalize(alias) == normalized for alias in player['aliases'])), None)


TACTIC_NAMES = {'AR': '进攻跑动', 'CC': '创造机会', 'AS': '进攻倾向', 'DS': '防守倾向', 'DP': '压迫防守', 'DB': '防守', 'IN': '拦截', 'PF': '自由跑动', 'SC': '传中', 'SR': '积极跑动'}
TACTIC_OPTIONS = {
    'forward': {'AR': ['均衡的进攻', '前插', '禁区射手', '隐形进攻球员'], 'DP': ['基础防守支援', '积极参与防守', '留在前场'], 'IN': ['普通拦截', '积极的拦截', '稳健的拦截'], 'SR': ['均衡的跑动', '广阔的区域', '留在中央']},
    'wing': {'CC': ['适当的创造机会', '突破防守球员', '位于边路'], 'DS': ['基础防守支援', '积极参与防守', '留在前场'], 'IN': ['普通拦截', '积极的拦截', '稳健的拦截'], 'SC': ['均衡的传中', '插入到对方禁区内', '伺机插入'], 'SR': ['均衡的渗透支援', '向前插入', '靠近队友', '禁区射手']},
    'attackingMidfield': {'DS': ['基础防守支援', '积极参与防守', '留在前场'], 'IN': ['普通拦截', '积极的拦截', '稳健的拦截'], 'PF': ['维持位置', '自由人', '利用球场宽度'], 'SC': ['均衡的传中', '插入到对方禁区内', '伺机插入']},
    'midfield': {'AS': ['均衡的进攻', '进攻时留在后场', '参与进攻', '防线肋部'], 'DP': ['照应边路', '照应中路'], 'IN': ['普通拦截', '积极的拦截', '稳健的拦截'], 'PF': ['维持位置', '自由人', '利用球场宽度'], 'SC': ['均衡的传中', '插入到对方禁区内', '伺机插入']},
    'defensiveMidfield': {'AS': ['均衡的进攻', '进攻时留在后场', '参与进攻', '防线肋部'], 'DB': ['均衡的防守', '拦截传球', '人盯人防守'], 'DP': ['照应边路', '照应中路'], 'IN': ['普通拦截', '积极的拦截', '稳健的拦截']},
    'centerBack': {'AS': ['进攻时留在后场', '参与进攻', '充当进攻球员角色'], 'IN': ['普通拦截', '积极的拦截', '稳健的拦截']},
    'fullBack': {'AR': ['均衡的进攻', '积极叠瓦式助攻', '不参与进攻'], 'IN': ['普通拦截', '积极的拦截', '稳健的拦截'], 'SR': ['均衡的跑动', '支援中路', '叠瓦式']},
}
TACTIC_OPTIONS['wideMidfield'] = {code: TACTIC_OPTIONS[group][code] for code, group in (('CC', 'wing'), ('DS', 'wing'), ('IN', 'wing'), ('PF', 'attackingMidfield'), ('SC', 'wing'), ('SR', 'wing'))}
POSITION_GROUPS = {'ST': 'forward', 'CF': 'forward', 'LW': 'wing', 'RW': 'wing', 'CAM': 'attackingMidfield', 'LM': 'wideMidfield', 'RM': 'wideMidfield', 'CM': 'midfield', 'CDM': 'defensiveMidfield', 'CB': 'centerBack', 'LB': 'fullBack', 'RB': 'fullBack', 'LWB': 'fullBack', 'RWB': 'fullBack'}
POSITION_OVR_KEYS = {'FW': 'st', 'SS': 'cf', 'ST': 'st', 'LS': 'st', 'RS': 'st', 'CF': 'cf', 'LF': 'cf', 'RF': 'rf', 'RW': 'rw', 'LW': 'rw', 'CAM': 'cam', 'LAM': 'cam', 'RAM': 'cam', 'CM': 'cm', 'MF': 'cm', 'LCM': 'cm', 'RCM': 'cm', 'CDM': 'cdm', 'LDM': 'cdm', 'RDM': 'cdm', 'RM': 'rm', 'LM': 'rm', 'RB': 'rb', 'LB': 'rb', 'RWB': 'rwb', 'LWB': 'rwb', 'CB': 'cb', 'DF': 'cb', 'LCB': 'cb', 'RCB': 'cb', 'SW': 'sw', 'GK': 'gk'}
POSITION_WEIGHTS = {
    'st': {'射术': 18, '站位': 13, '控球': 10, '射门力量': 10, '头球': 10, '反应': 8, '盘带': 7, '强壮': 5, '速度': 5, '短传': 5, '加速': 4, '远射': 3, '凌空抽射': 2},
    'cf': {'控球': 15, '盘带': 14, '站位': 13, '射术': 11, '反应': 9, '短传': 9, '视野': 8, '射门力量': 5, '速度': 5, '加速': 5, '远射': 4, '头球': 2},
    'rw': {'盘带': 16, '控球': 14, '射术': 10, '站位': 9, '短传': 9, '传中': 9, '反应': 7, '加速': 7, '视野': 6, '速度': 6, '远射': 4, '灵活': 3},
    'rm': {'盘带': 15, '控球': 13, '短传': 11, '传中': 10, '站位': 8, '反应': 7, '加速': 7, '视野': 7, '射术': 6, '速度': 6, '体力': 5, '长传': 5},
    'cam': {'短传': 16, '控球': 15, '视野': 14, '盘带': 13, '站位': 9, '反应': 7, '射术': 7, '远射': 5, '加速': 4, '长传': 4, '速度': 3, '灵活': 3},
    'cm': {'短传': 17, '控球': 14, '视野': 13, '长传': 13, '反应': 8, '盘带': 7, '站位': 6, '体力': 6, '抢断': 5, '战术意识': 5, '远射': 4, '射术': 2},
    'cdm': {'短传': 14, '战术意识': 14, '抢断': 12, '控球': 10, '长传': 10, '人盯人': 9, '反应': 7, '体力': 6, '铲断': 5, '侵略性': 5, '视野': 4, '强壮': 4},
    'rwb': {'战术意识': 12, '传中': 12, '铲断': 11, '短传': 10, '体力': 10, '抢断': 8, '控球': 8, '反应': 8, '人盯人': 7, '速度': 6, '盘带': 4, '加速': 4},
    'rb': {'铲断': 14, '战术意识': 12, '抢断': 11, '传中': 9, '体力': 8, '反应': 8, '人盯人': 8, '短传': 7, '控球': 7, '速度': 7, '加速': 5, '头球': 4},
    'cb': {'抢断': 17, '人盯人': 14, '战术意识': 13, '铲断': 10, '头球': 10, '强壮': 10, '侵略性': 7, '反应': 5, '短传': 5, '控球': 4, '弹跳': 3, '速度': 2},
    'gk': {'GK扑救': 21, 'GK手控球': 21, 'GK防守站位': 21, 'GK反应': 21, '反应': 11, 'GK大脚开球': 5},
}
ENHANCEMENT_BONUS = (None, 3, 4, 5, 7, 9, 11, 14, 18, 20, 22, 24, 27, 30)


def enhancement_level(value):
    match = re.fullmatch(r'\s*\+?\s*(\d{1,2})\s*(?:强)?\s*', value or '') if isinstance(value, str) else None
    return int(match.group(1)) if match and 1 <= int(match.group(1)) <= 13 else None


TEAM_TACTICS_MAPPING = {
    'defense_width': '数值越大防守站位越宽，边路覆盖增加、中路间距可能增大；越小则相反。',
    'defense_depth': '数值越大防线越靠前，需结合防守偏好分析。',
    'attack_width': '数值越大进攻时横向站位越宽。',
    'players_in_box': '数值越大，传中时倾向于有更多球员进入禁区；这是刻度，不是实际人数。',
    'corners': '数值越大，角球时倾向于有更多球员参与进攻，可能减少后场保护。',
    'free_kicks': '数值越大，任意球时倾向于有更多球员参与进攻，可能减少后场保护。',
    'mentality': '从防守到进攻的顺序：全线防守型、极度防守型、防守型、一般、进攻型、极度进攻型、全线进攻型。',
    'interpretation': '仅对已保存且含义可识别的值使用方向性解释；宽度和深度常见刻度为 1–10，超出范围可能是旧数据，不推断高低。界面允许 0–100 不代表游戏刻度。选项和效果可能随版本变化，具体以游戏为准。',
}


def combo_results(field_entries, bench_entries):
    results = []
    for rule in COMBO_RULES:
        field = [item for item in field_entries if item['identity'] in rule['members']]
        bench = [item for item in bench_entries if item['identity'] in rule['members']]
        counts = {member: sum(item['identity'] == member for item in field) for member in rule['members']}
        if all(count == 1 for count in counts.values()):
            status = 'active'
        elif any(count > 1 for count in counts.values()) or any(item['unresolved'] for item in field_entries):
            status = 'unknown'
        else:
            status = 'inactive'
        results.append({
            'name': rule['name'],
            'members': [COMBO_PLAYERS[member]['name'] for member in rule['members']],
            'attributes_per_member': rule['attributes'],
            'field_matches': [{'member': COMBO_PLAYERS[item['identity']]['name'], 'slot': item['slot']} for item in field],
            'bench_matches': [{'member': COMBO_PLAYERS[item['identity']]['name'], 'slot': item['slot']} for item in bench],
            'missing_field_members': [COMBO_PLAYERS[member]['name'] for member, count in counts.items() if count == 0],
            'status': status,
        })
    return results


def conversation_snapshot(summary):
    def players(entries):
        fields = ('slot', 'position', 'name', 'season', 'enhancement', 'player_id', 'personal_tactics_user_entered')
        return {entry['slot']: {field: entry[field] for field in fields if field in entry} for entry in entries}

    return {
        'formation': summary['formation'],
        'players': players(summary['players']),
        'substitutes': players(summary['substitutes']),
        'team_tactics': summary['team_tactics_user_entered'],
    }


def conversation_changes(previous, current):
    if not isinstance(previous, dict) or not all(key in previous for key in ('formation', 'players', 'substitutes', 'team_tactics')):
        return {'status': 'unknown'}
    changes = {}
    for key in ('formation', 'team_tactics'):
        if previous[key] != current[key]:
            changes[key] = {'before': previous[key], 'after': current[key]}
    for key in ('players', 'substitutes'):
        if not isinstance(previous[key], dict):
            return {'status': 'unknown'}
        slots = {}
        for slot in sorted(previous[key].keys() | current[key].keys()):
            before, after = previous[key].get(slot), current[key].get(slot)
            if before != after:
                slots[slot] = {'before': before, 'after': after}
        if slots:
            changes[key] = slots
    return {'status': 'changed' if changes else 'unchanged', 'changes': changes}


def summarize(squad, salary_cap=None):
    if salary_cap is not None and (type(salary_cap) is not int or not 1 <= salary_cap <= 100000):
        raise ValueError('工资帽必须为 1 至 100000 的整数或未设置。')
    saved_instruction_meanings = {}
    combo_entries = {'starting': [], 'substitutes': []}

    def entry(slot, include_tactics=False):
        player = get_player(slot['player_id']) if slot.get('player_id') else None
        if slot.get('name') or include_tactics:
            combo_entries['starting' if include_tactics else 'substitutes'].append({
                'slot': slot.get('key'),
                'identity': combo_identity(player.get('name')) if player else None,
                'unresolved': not bool(slot.get('name') and player),
            })
        result = {
            'slot': slot.get('key'),
            'position': slot.get('position') or None,
            'name': slot.get('name') or None,
            'season': slot.get('season') or None,
            'enhancement': slot.get('level') or None,
            'salary': player.get('salary') if player else None,
            'player_id': slot.get('player_id') or None,
        }
        if include_tactics:
            tactics = slot.get('personal_tactics') or {}
            group = POSITION_GROUPS.get(slot.get('position'))
            result['personal_tactics_user_entered'] = tactics
            result['personal_tactics_position_group'] = group
            result['saved_instruction_ids'] = []
            for instruction in tactics.get('instructions', []):
                code, value = instruction['code'], instruction['value']
                identifier = f'{group or "unknown"}:{code}:{value}'
                options = TACTIC_OPTIONS.get(group, {}).get(code, [])
                option = options[value] if type(value) is int and 0 <= value < len(options) else None
                saved_instruction_meanings[identifier] = {'category': TACTIC_NAMES.get(code), 'option': option}
                result['saved_instruction_ids'].append(identifier)
        return result

    players = [entry(slot, True) for slot in squad.get('slots', [])]
    all_substitutes = [entry(slot) for slot in squad.get('substitutes', [])]
    substitutes = [item for item in all_substitutes if any(item.get(field) for field in ('position', 'name', 'season', 'enhancement', 'player_id'))]

    def salary_total(entries):
        total = {'known_total': 0, 'unknown_players': 0, 'empty_slots': 0}
        for item in entries:
            if not item['name'] and not item['player_id']:
                total['empty_slots'] += 1
            elif type(item['salary']) is not int or not 0 <= item['salary'] <= 1000:
                total['unknown_players'] += 1
            else:
                total['known_total'] += item['salary']
        total['complete'] = not total['unknown_players'] and not total['empty_slots']
        return total

    starting_salary = salary_total(players)
    bench_salary = salary_total(all_substitutes)
    cap_status = 'unknown'
    if salary_cap is not None:
        if starting_salary['known_total'] > salary_cap:
            cap_status = 'over_cap'
        elif starting_salary['complete']:
            cap_status = 'within_cap'
    salary_summary = {'cap': salary_cap, 'starting': starting_salary, 'substitutes': bench_salary, 'cap_status': cap_status, 'interpretation': '工资帽由用户在当前浏览器保存，仅首发计入；known_total 是已知工资之和，complete 为 false 时不能视为完整总工资。cap_status 为 unknown 时不能判断是否超帽；替补不计入工资帽。'}

    opening_combos = combo_results(combo_entries['starting'], combo_entries['substitutes'])
    playing_style_notes = squad.get('notes') or ''

    return {
        'formation': squad.get('formation') or None,
        'playing_style_notes_user_entered': playing_style_notes if playing_style_notes.strip() else None,
        'players': players,
        'substitutes': substitutes,
        'salary_summary': salary_summary,
        'combo_rules': {
            'opening_lineup_combinations': opening_combos,
            'interpretation': '按用户提供的规则，组合由同时在场的成员决定，不区分首发或替补出身；替补上场或成员被换下时重新计算。opening_lineup_combinations 仅是以已保存首发作为开场假设的模拟，不是比赛实时状态；场上情况需用户说明。active、inactive、unknown 是该假设下的模拟状态，缺失关联或重复成员可能未知。每项细项加成仅作用于组合成员，不等于总评增量，不验证实际游戏或赛季卡资格。换人方案不代表已保存或自动换人，未知换下对象时不要猜测。',
        },
        'personal_tactics_mapping': {
            'position_groups': POSITION_GROUPS,
            'category_names': TACTIC_NAMES,
            'options_by_group': TACTIC_OPTIONS,
            'saved_instruction_meanings': saved_instruction_meanings,
            'interpretation': '球员 position 是已保存的场上位置，personal_tactics_position_group 由场上位置确定，与球员卡默认位置无关。saved_instruction_ids 引用本地预解码的 saved_instruction_meanings；option 为 null 时含义未知，不能用其他位置组猜测。原始 code 和 value 保留在 personal_tactics_user_entered 中；options_by_group 用于查看对应位置可选的建议，value 是从 0 开始的数组下标。未保存的选项和攻防倾向未知，不代表默认值已确认。',
        },
        'work_rate_mapping': {'1': '低', '2': '一般', '3': '高', 'interpretation': '仅解读已保存的 attack_work_rate 和 defense_work_rate；未保存或其他数值的含义未知。来源 profile 的 workrate_att/workrate_def 是第三方卡片资料，不是用户设置。'},
        'team_tactics_mapping': TEAM_TACTICS_MAPPING,
        'position_ovr_key_mapping': {'keys': POSITION_OVR_KEYS, 'interpretation': '查询详情的 position_ovrs 使用来源位置键，先按场上位置查 keys；左右侧共享的键是本工具映射，不代表球员实际擅长两侧。映射键或数值缺失才视为未知；位置基础值与来源总评口径可能不同，不直接比较。'},
        'team_tactics_user_entered': squad.get('team_tactics') or {},
        'limitations': ['空值表示未设置或未知；个人战术仅包含已保存项，界面默认值不代表已确认。替补不保存个人战术，不能假定继承首发指令。战术含义按本工具界面选项对应，可能随游戏版本变化；未知旧值不能推断。', '工资及查询结果来自第三方缓存，可能过期或与游戏不同；不得推断国服上架、价格或未提供的加成。球场估算及自动判定的曼联队套资格未发送给模型；组合规则及状态仅为用户名单模拟，不代表已验证的游戏资格。第三方缓存基础值未计强化、等级、队套及军团，不等于场上估算或游戏实际数值。'],
    }


def simulate_match_lineup(summary, substitutions):
    if not isinstance(substitutions, list) or len(substitutions) > 7:
        raise ValueError('换人列表须包含至多 7 项。')
    starters = {item['slot']: item for item in summary['players']}
    substitutes = {item['slot']: item for item in summary['substitutes']}
    on_field = {slot: {**item, 'source_slot': slot} for slot, item in starters.items()}
    used_substitutes = set()
    for change in substitutions:
        if not isinstance(change, dict) or set(change) != {'out', 'in'} or not all(isinstance(change[key], str) for key in change):
            raise ValueError('每项换人须提供下场场上槽位 out 和上场替补槽位 in。')
        outgoing, incoming = change['out'], change['in']
        if outgoing not in on_field or incoming not in substitutes or incoming in used_substitutes:
            raise ValueError('换人槽位无效或替补重复，请核对场上和替补槽位。')
        if not on_field[outgoing].get('name') or not substitutes[incoming].get('name'):
            raise ValueError('换人涉及空槽位，请先确认上场和下场球员。')
        on_field[outgoing] = {**substitutes[incoming], 'slot': outgoing, 'position': starters[outgoing]['position'], 'source_slot': incoming}
        used_substitutes.add(incoming)

    players = list(on_field.values())
    linked = {item['slot']: get_player(item['player_id']) if item.get('player_id') else None for item in players}
    field_entries = [{'slot': item['slot'], 'identity': combo_identity(linked[item['slot']].get('name')) if linked[item['slot']] else None, 'unresolved': not bool(item.get('name') and linked[item['slot']])} for item in players]
    combos = combo_results(field_entries, [])
    ids = [item['player_id'] for item in players if item.get('name') and item.get('player_id')]
    duplicate_cards = len(set(ids)) != len(ids)

    def qualification(player):
        if not player:
            return None
        def normalize(value):
            return re.sub(r'[^a-z0-9\u4e00-\u9fff]', '', unicodedata.normalize('NFKC', value or '').lower())
        aliases = {'曼联', '曼聯', '曼彻斯特联', '曼徹斯特聯', '曼彻斯特联队', '曼徹斯特聯隊', 'manchesterunited', 'manchesterunitedfc', 'manunited', 'manutd'}
        if normalize(player.get('club')) in aliases:
            return True
        career = player.get('club_career')
        if not isinstance(career, list) or not career:
            return None
        if any(isinstance(entry, dict) and normalize(entry.get('team')) in aliases for entry in career):
            return True
        if any(not isinstance(entry, dict) or not isinstance(entry.get('team'), str) or not entry['team'].strip() for entry in career):
            return None
        return False

    qualifications = {item['slot']: qualification(linked[item['slot']]) for item in players}
    known = sum(value is True for value in qualifications.values())
    unknown = sum(value is None for value in qualifications.values())
    def team_tier(count):
        return 4 if count >= 11 else 3 if count >= 10 else 2 if count >= 8 else 1 if count >= 3 else 0
    team_bonus = [0, 1, 3, 3, 4]
    team_known = not duplicate_cards and team_tier(known) == team_tier(known + unknown)

    levels = [enhancement_level(item.get('enhancement')) for item in players]
    missing_levels = sum(value is None for value in levels)
    gold = sum(value is not None and value >= 8 for value in levels)
    diamond = sum(value is not None and value >= 11 for value in levels)
    def legion_bonus(current):
        if current is None:
            return None
        if current < 8:
            return 0
        def calculate(extra):
            gold_value = 3 if gold + extra >= 8 else 2 if gold + extra >= 5 else 0
            diamond_value = (4 if diamond + extra >= 8 else 3 if diamond + extra >= 5 else 0) if current >= 11 else 0
            return max(gold_value, diamond_value)
        return calculate(0) if calculate(0) == calculate(missing_levels) else None

    results = []
    for item, identity, current_level in zip(players, field_entries, levels):
        own_combos = [rule for rule in combos if identity['identity'] in next(entry['members'] for entry in COMBO_RULES if entry['name'] == rule['name'])]
        results.append({
            'field_slot': item['slot'], 'source_slot': item['source_slot'], 'name': item.get('name'), 'position': item.get('position'),
            'enhancement': item.get('enhancement'),
            'manchester_all_attributes': 0 if qualifications[item['slot']] is False and not duplicate_cards else team_bonus[team_tier(known)] if qualifications[item['slot']] is True and team_known else None,
            'manchester_extra_attributes': {} if qualifications[item['slot']] is False and not duplicate_cards else {'对抗': 2, '头球': 1} if qualifications[item['slot']] is True and not duplicate_cards and known >= 10 else {} if qualifications[item['slot']] is True and not duplicate_cards and known + unknown < 10 else None,
            'legion_all_attributes': legion_bonus(current_level),
            'combo_attributes': {rule['name']: rule['attributes_per_member'] for rule in own_combos if rule['status'] == 'active'},
            'uncertain_combinations': [rule['name'] for rule in own_combos if rule['status'] == 'unknown'],
        })
    return {
        'basis': '基于已保存首发及本次明确换人方案的假设，不读取实时比赛，不修改或保存阵容。',
        'substitutions': substitutions,
        'field_players': results,
        'combinations': combos,
        'note': '组合按同时在场成员计算，不区分首发或替补出身；曼联队套和金卡／钻石军团按当前场上名单模拟，null 为未知。结果不包含全部加成或总评，不验证游戏内资格或效果；工资帽仍按已保存首发核对。',
    }


def compare_lineup_player(summary, slot, candidate_id, candidate_enhancement=None):
    if not isinstance(slot, str) or not isinstance(candidate_id, str) or not candidate_id.strip() or len(candidate_id) > 100:
        raise ValueError('请提供首发槽位和候选卡 ID。')
    if candidate_enhancement is not None and (type(candidate_enhancement) is not int or not 1 <= candidate_enhancement <= 13):
        raise ValueError('候选卡强化须为 1 至 13，未知时请省略。')
    original = next((item for item in summary['players'] if item['slot'] == slot), None)
    current = get_player(original['player_id']) if original and original.get('player_id') else None
    candidate = get_player(candidate_id.strip())
    if not original or not original.get('name') or not current or not candidate:
        raise ValueError('首发槽位或对应的缓存球员不存在。')
    replacement = {**original, 'name': candidate.get('name'), 'season': candidate.get('season'),
                   'player_id': candidate.get('id'), 'salary': candidate.get('salary'),
                   'enhancement': str(candidate_enhancement) if candidate_enhancement is not None else None}
    scenario = {**summary, 'players': [replacement if item['slot'] == slot else item for item in summary['players']]}
    current_bonuses = next(item for item in simulate_match_lineup(summary, [])['field_players'] if item['field_slot'] == slot)
    candidate_bonuses = next(item for item in simulate_match_lineup(scenario, [])['field_players'] if item['field_slot'] == slot)
    position_key = POSITION_OVR_KEYS.get(str(original.get('position') or '').strip().upper())

    def details(player, item, bonuses):
        level = enhancement_level(item.get('enhancement'))
        enhancement = ENHANCEMENT_BONUS[level] if level else None
        team = bonuses['manchester_all_attributes']
        legion = bonuses['legion_all_attributes']
        extras = bonuses['manchester_extra_attributes']
        combo = {}
        for values in bonuses['combo_attributes'].values():
            for name, value in values.items():
                combo[name] = combo.get(name, 0) + value
        uncertain_attributes = {name for rule in COMBO_RULES if rule['name'] in bonuses['uncertain_combinations'] for name in rule['attributes']}
        raw = player.get('attributes') if isinstance(player.get('attributes'), dict) else {}
        attributes = {name: value for name, value in raw.items() if isinstance(name, str) and len(name) <= 100 and type(value) is int and 0 <= value <= 1000}
        estimated = {}
        for name, value in attributes.items():
            extra = extras.get(name, 0) if extras is not None else (None if name in ('对抗', '头球') else 0)
            if enhancement is None or team is None or legion is None or extra is None or name in uncertain_attributes:
                estimated[name] = None
            else:
                estimated[name] = value + enhancement + 4 + team + legion + extra + combo.get(name, 0)
        base = player.get('position_ovrs', {}).get(position_key) if isinstance(player.get('position_ovrs'), dict) else None
        if type(base) is not int or base <= 0:
            base = None
        weights = POSITION_WEIGHTS.get(position_key)
        combo_ovr = 0
        if combo:
            if not weights or any(name not in attributes for name in weights) or base is None:
                combo_ovr = None
            else:
                weighted = sum(attributes[name] * weight for name, weight in weights.items())
                combo_ovr = ((weighted + sum(weights.get(name, 0) * value for name, value in combo.items())) // 100 - weighted // 100) if weighted // 100 == base else None
        ovr = base + enhancement + 4 + team + legion + combo_ovr if all(value is not None for value in (base, enhancement, team, legion, combo_ovr)) and not uncertain_attributes else None
        return {'id': player.get('id'), 'name': player.get('name'), 'season': player.get('season'),
                'salary': player.get('salary'), 'source_url': player.get('source_url'), 'fetched_at': player.get('fetched_at'),
                'enhancement': level, 'position_base_ovr': base, 'bonus_breakdown': {'enhancement': enhancement, 'assumed_player_level_5': 4,
                'manchester_all_attributes': team, 'legion_all_attributes': legion, 'manchester_extra_attributes': extras,
                'combo_attributes': combo, 'uncertain_combinations': bonuses['uncertain_combinations'], 'combo_ovr_increment': combo_ovr},
                'estimated_position_ovr': ovr, 'base_attributes': attributes, 'estimated_attributes': estimated,
                'traits': player.get('traits'), 'profile': player.get('profile'),
                'height_cm': player.get('height_cm'), 'weight_kg': player.get('weight_kg'),
                'preferred_foot': player.get('preferred_foot'), 'left_foot': player.get('left_foot'), 'right_foot': player.get('right_foot')}

    before = details(current, original, current_bonuses)
    after = details(candidate, replacement, candidate_bonuses)
    attribute_names = before['base_attributes'].keys() & after['base_attributes'].keys()
    differences = {name: {'base': after['base_attributes'][name] - before['base_attributes'][name],
                         'estimated': after['estimated_attributes'][name] - before['estimated_attributes'][name]
                         if after['estimated_attributes'][name] is not None and before['estimated_attributes'][name] is not None else None}
                   for name in sorted(attribute_names)}
    salary = summary['salary_summary']
    old_salary, new_salary = before['salary'], after['salary']
    valid_salary = lambda value: type(value) is int and 0 <= value <= 1000
    total = salary['starting']['known_total'] - old_salary + new_salary if salary['starting']['complete'] and valid_salary(old_salary) and valid_salary(new_salary) else None
    cap = salary['cap']
    return {'slot': slot, 'position': original.get('position'), 'position_ovr_key': position_key,
            'current': before, 'candidate': after, 'attribute_differences_candidate_minus_current': differences,
            'estimated_ovr_difference': after['estimated_position_ovr'] - before['estimated_position_ovr'] if after['estimated_position_ovr'] is not None and before['estimated_position_ovr'] is not None else None,
            'salary_scenario': {'before': salary['starting'], 'candidate_total': total, 'cap': cap,
                                'remaining': cap - total if cap is not None and total is not None else None,
                                'status': ('over_cap' if total > cap else 'within_cap') if cap is not None and total is not None else 'unknown'},
            'note': '仅模拟开场首发替换，不修改阵容；候选强化未说明时未知，不能假定为 0 或沿用原卡。基础细项及位置总评为缓存值；估算按强化、假定 5 级及当前场上队套、军团和组合计算，null 为缺失或不确定。总评遵循战术板口径，不包含曼联对抗和头球等额外细项及其他加成；细项估算亦未覆盖其他规则，均非完整游戏面板。组合赛季资格和游戏实际效果未经验证。'}
