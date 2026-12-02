from app.storage import get_player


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

    def entry(slot, include_tactics=False):
        player = get_player(slot['player_id']) if slot.get('player_id') else None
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

    return {
        'formation': squad.get('formation') or None,
        'players': players,
        'substitutes': substitutes,
        'salary_summary': salary_summary,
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
        'notes': squad.get('notes') or None,
        'limitations': ['空值表示未设置或未知；个人战术仅包含已保存项，界面默认值不代表已确认。替补不保存个人战术，不能假定继承首发指令。战术含义按本工具界面选项对应，可能随游戏版本变化；未知旧值不能推断。', '工资及查询结果来自第三方缓存，可能过期或与游戏不同；不得推断国服上架、价格或加成。球场估算和浏览器中的队套资格未发送给模型；第三方缓存基础值未计强化、等级、队套及军团，不等于场上估算或游戏实际数值。'],
    }
