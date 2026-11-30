from app.storage import get_player


def summarize(squad):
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
            result['personal_tactics_user_entered'] = slot.get('personal_tactics') or {}
        return result

    return {
        'formation': squad.get('formation') or None,
        'players': [entry(slot, True) for slot in squad.get('slots', [])],
        'substitutes': [entry(slot) for slot in squad.get('substitutes', []) if any(slot.get(field) for field in ('position', 'name', 'season', 'level', 'player_id'))],
        'team_tactics_user_entered': squad.get('team_tactics') or {},
        'notes': squad.get('notes') or None,
        'limitations': ['空值表示未设置或未知；个人战术仅包含已保存项，界面默认值不代表已确认。', '工资及查询结果来自第三方缓存，可能过期或与游戏不同；不得推断国服上架、价格或加成。'],
    }
