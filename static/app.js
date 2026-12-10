const isCoachWindow = new URLSearchParams(location.search).get('coach') === '1';
if (isCoachWindow) {
  document.body.classList.add('coach-window');
  const windowToken = new URLSearchParams(location.search).get('window');
  if (/^[a-f0-9]{32}$/.test(windowToken || '')) {
    document.title = `CoachWindow-${windowToken}`;
    history.replaceState(null, '', `${location.pathname}?coach=1${location.hash}`);
    setTimeout(() => { document.title = '战术助手 · 红魔战术室'; }, 5000);
  } else {
    document.title = '战术助手 · 红魔战术室';
  }
  document.querySelector('#coach-dialog').hidden = false;
}
const modelModes = ['openai', 'deepseek', 'online', 'local'];
const modelStorageKey = 'fc-online-model-mode';
const webSearchStorageKey = 'fc-online-web-search';
let webSearchEnabled = false;
try { webSearchEnabled = localStorage.getItem(webSearchStorageKey) === 'true'; } catch (error) { webSearchEnabled = false; }
let modelStorageAvailable = true;
function savedModelMode() {
  try {
    const mode = localStorage.getItem(modelStorageKey);
    return modelModes.includes(mode) ? mode : 'openai';
  } catch (error) {
    modelStorageAvailable = false;
    return 'openai';
  }
}
const state = { squad: null, players: [], selected: 'ST', conversation: null, busy: false, recognizing: false, mode: savedModelMode(), config: null, session: null, lan: null };
const $ = (selector) => document.querySelector(selector);
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
const coordinates = { LW: [18, 20], ST: [50, 14], RW: [82, 20], LCM: [33, 39], RCM: [67, 39], CDM: [50, 55], LB: [13, 72], LCB: [35, 72], RCB: [65, 72], RB: [87, 72], GK: [50, 90] };
const personalTacticNames = { AR: '进攻跑动', CC: '创造机会', AS: '进攻倾向', DS: '防守倾向', DP: '压迫防守', DB: '防守', IN: '拦截', PF: '自由跑动', SC: '传中', SR: '积极跑动' };
const personalTacticOptions = {
  forward: { AR: ['均衡的进攻', '前插', '禁区射手', '隐形进攻球员'], DP: ['基础防守支援', '积极参与防守', '留在前场'], IN: ['普通拦截', '积极的拦截', '稳健的拦截'], SR: ['均衡的跑动', '广阔的区域', '留在中央'] },
  wing: { CC: ['适当的创造机会', '突破防守球员', '位于边路'], DS: ['基础防守支援', '积极参与防守', '留在前场'], IN: ['普通拦截', '积极的拦截', '稳健的拦截'], SC: ['均衡的传中', '插入到对方禁区内', '伺机插入'], SR: ['均衡的渗透支援', '向前插入', '靠近队友', '禁区射手'] },
  attackingMidfield: { DS: ['基础防守支援', '积极参与防守', '留在前场'], IN: ['普通拦截', '积极的拦截', '稳健的拦截'], PF: ['维持位置', '自由人', '利用球场宽度'], SC: ['均衡的传中', '插入到对方禁区内', '伺机插入'] },
  midfield: { AS: ['均衡的进攻', '进攻时留在后场', '参与进攻', '防线肋部'], DP: ['照应边路', '照应中路'], IN: ['普通拦截', '积极的拦截', '稳健的拦截'], PF: ['维持位置', '自由人', '利用球场宽度'], SC: ['均衡的传中', '插入到对方禁区内', '伺机插入'] },
  defensiveMidfield: { AS: ['均衡的进攻', '进攻时留在后场', '参与进攻', '防线肋部'], DB: ['均衡的防守', '拦截传球', '人盯人防守'], DP: ['照应边路', '照应中路'], IN: ['普通拦截', '积极的拦截', '稳健的拦截'] },
  centerBack: { AS: ['进攻时留在后场', '参与进攻', '充当进攻球员角色'], IN: ['普通拦截', '积极的拦截', '稳健的拦截'] },
  fullBack: { AR: ['均衡的进攻', '积极叠瓦式助攻', '不参与进攻'], IN: ['普通拦截', '积极的拦截', '稳健的拦截'], SR: ['均衡的跑动', '支援中路', '叠瓦式'] },
};
personalTacticOptions.wideMidfield = { CC: personalTacticOptions.wing.CC, DS: personalTacticOptions.wing.DS, IN: personalTacticOptions.wing.IN, PF: personalTacticOptions.attackingMidfield.PF, SC: personalTacticOptions.wing.SC, SR: personalTacticOptions.wing.SR };
function optionsForPosition(position) {
  const groups = { ST: 'forward', CF: 'forward', LW: 'wing', RW: 'wing', CAM: 'attackingMidfield', LM: 'wideMidfield', RM: 'wideMidfield', CM: 'midfield', CDM: 'defensiveMidfield', CB: 'centerBack', LB: 'fullBack', RB: 'fullBack', LWB: 'fullBack', RWB: 'fullBack' };
  return personalTacticOptions[groups[position]] || {};
}
let toastTimer;
const seasonBadgeData = `
ICONTM|ICON THE MOMENT|0
ICONTMB|ICON THE MOMENT B|8
ICON|ICON|1
DR|Derby Rivals|204
26UP|26 Undroppable Player|201
UC|Untouchable Champions|200
SPT|Spartan|190
PTG|Path to Glory|186
WG|Warriors of Glory|184
FAC|Football Association Champions|175
25DP|25 Devoted Player|174
26FSL|26 FCO Super Champions League|191
FSL|25 FCO Super Champions League|173
WS|Winning Streak|171
DCB|Dramatic Comebacks|169
CH|Continental Heroes|168
LE|Legend of Europa|163
NO7|NO.7 LEGENDS (Server: th,vn,cn)|166
NO7KR|NO.7 LEGENDS (Server: kr)|162
WB|Wonderboys|159
GRU|Greatest Runner-Ups|152
BLD|Best Legend|151
BDO|Ballon d'Or|150
EEP|EVO-Energetic Player|207
24EP|Energetic Player 2024|149
ECU|EVO-Champions of Europe|208
CU|Champions of Europe|148
MDL|Medalist|146
EU24|UEFA EURO 2024|140
LD|Last Dance|143
UT|Unexpected Transfer|139
JNM|Journeyman|138
DC|Decades|129
FC|FC Ambassador|88
23HW|23 Hard Worker|89
CC|Century Club|87
HG|Home Grown|82
RTN|Returnees|83
BWC|Best of World Cup|72
WC22|World Cup 2022|73
26TY|Team Of The Year 2026|177
26TYN|Team Of The Year 2026 Nominate|178
25TY|Team Of The Year 2025|154
25TYN|Team Of The Year 2025 Nominate|155
24TY|Team Of The Year 2024|133
24TYN|Team Of The Year 2024 Nominate|134
23TY|Team Of The Year 2023|78
23TYN|Team Of The Year 2023 Nominate|79
22TY|Team Of The Year 2022|60
22TYN|Team Of The Year 2022 Nominate|61
21TY|Team Of The Year 2021|43
21TYN|Team Of The Year 2021 Nominate|44
20TY|Team Of The Year 2020|28
20TYN|Team Of The Year 2020 Nominate|30
19TY|Team Of The Year 2019|20
18TY|Team Of The Year 2018|15
26TS|Team Of The Season 2026|189
25TS|Team Of The Season 2025|167
24TS|Team Of The Season 2024|145
23TS|Team Of The Season 2023|86
22TS|Team Of The Season 2022|68
21TS|Team Of The Season 2021|52
20TS|Team Of The Season 2020|35
19TS|Team Of The Season 2019|23
NHD|National Hero Debut|13
TB|Tournament Best|16
TT|Top Transfer|17
GR|Golden Rookies|19
TC|Tournament Champions|22
HOT|Heroes of the Team|24
SPL|Spotlight|70
LN|Legendary Numbers|69
LOL|Legend of the Loan|66
FA|Free Agent|65
OTW|Ones Time Watch|26
BOE21|Best of Europe 21|55
BOE|Best of Europe 20|34
BTB|Back to Back|58
CAP|Captain|54
EBS|European Best Stars|53
UP|Unsung Player|48
MC|Multi-League Champions|40
VTR|Veteran|36
MOG|Moments of Glory|37
LH|Loyal Heroes|31
COC|Competitors of Continents|25
26HR|26 Heroes|181
25HR|25 Heroes|158
24HR|24 Heroes|137
23HR|23 Heroes|81
22HR|22 Heroes|63
23NG|2023 New Generation|130
22NG|2022 New Generation|76
21NG|2021 New Generation|64
20NG|2020 New Generation|41
19NG|2019 New Generation|27
25UCL|25-26 UEFA Champions League|179
24UCL|24-25 UEFA Champions League|157
23UCL|23-24 UEFA Champions League|136
22UCL|22-23 UEFA Champions League|80
21UCL|21-22 UEFA Champions League|62
20UCL|20-21 UEFA Champions League|45
19UCL|19–20 UEFA Champions League|29
26PL|26 Premium Live|123
25PL|25-26 Premium Live|121
24PL|24-25 Premium Live|119
23PL|23-24 Premium Live|117
22PL|22-23 Premium Live|115
21PL|21-22 Premium Live|113
20A|20-21 PLC Autumn|111
19S|19-20 PLC Spring|109
19A|19-20 PLC Autumn|108
18S|18-19 PLC Spring|107
18A|18-19 PLC Autumn|106
LIVE|2025 LIVE|96
25|25 Live|105
24|2024|104
23|2023|103
22|2022|102
21|2021|101
20|2020|100
19|2019|99
18|2018|98
17|2017|97
25IM|25 ICONS MATCH - Show & Prove|11
25IMF|25 ICONS MATCH - Fan Boost|12
ICONM|ICONS MATCH|9
NTG|Nostalgia|46
JA|Juventus Ambassador|128
RMFC|Real Madrid CF Ambassadors|74
CFA|Chelsea FC Ambassador|56
LA|Liverpool Ambassador|39
PSG|Paris Saint Germain|93
MCI|Man City ICON|21
MCC|17-18 Man City Champions|94
VLA|Volta Live Ambassador|38
26TH|26 Thai Best|199
25TH|25 Thai Best|170
THB|Thai Best|147
THL|Thai Legends|33
26LM|26 Legends Match VN|195
26VB|26 VN Best|193
25VB|25 Vietnam Best|160
24VB|24 Vietnam Best|142
23VB|23 Vietnam Best|85
22VB|22 Vietnam Best|57
VFG|Vietnam Future Generation|75
VNL|Vietnam Legends|50
VN|Viet Nam|18
PRM|Prime|161
IPRM|Infinite Prime|188
HC|Heroes Cartoon|172
TK|TEAM KOREA|187
KHD|Korea Heroes Debut|185
TKI|Team Korea Icons|14
TKL|Team K League|32
12KH|2012 KH|49
26KL|26 K League|122
25KL|25 KLeague|120
24KL|24 KLeague|118
23KL|23 KLeague|116
22KL|22 KLeague|114
21KL|21 KLeague|112
20KL|20 KLeague|110
26KB|26 K League Best|205
25KLB|25 K-League Best|176
24KLB|24 K-League Best|153
23KLB|23 K-League Best|131
22KLB|22 K-League Best|77
21KLB|21 K-League Best|59
20KLB|20 K-League Best|42
K23|Korea Football Association 2023|132
K22|Korea Football Association 2022|90
K21|Korea Football Association 2021|91
K19|Korea Football Association 2019|92
K18|Korea Football Association 2018|95
22TG|22 Totem Legendary|71
21TG|21 Totem Legendary|47
24WL|2024 World Legends|7
23WL|2023 World Legends|6
22WL|2022 World Legends|5
21WL|2021 World Legends|4
20WL|2020 World Legends|3
19WL|2019 World Legends|2
SYL|Snake Year Limitation|156
DYL|Dragon Year Limitation|141
RYL|Rabbit Year Limitation|84
TYL|Tiger Year Limitation|67
MLS|Mythical Legend|144
TKC|Three Kingdoms Legend|135
26CSL|2026 Chinese Super League|203
25CSL|2025 Chinese Super League|165
FLG|Legendary Glory|164
26FCL|26 FC Online League|192
EL|Eternal Legends|10
HYL1|Horse Year Legend: Success Arrives Swiftly|180
HYL2|Horse Year Legend: Leading the Charge|182
HYL3|Horse Year Legend: Spurring Forward at Full Speed|183
CTR|Captain Tsubasa: Rising Young Champions|194
CTT|Captain Tsubasa: Tiger Wing Showdown|197
CTK|Captain Tsubasa: Kickoff on the Green|198`.trim().split('\n').map((line) => line.split('|'));
const seasonBadges = new Map(seasonBadgeData.flatMap(([short, name, index]) => [[short.toLowerCase(), Number(index)], [name.toLowerCase(), Number(index)]]));
const seasonSearchAliases = new Map(seasonBadgeData.flatMap(([short, name]) => [[short.toLowerCase(), name.toLowerCase()], [name.toLowerCase(), short.toLowerCase()]]));

async function api(path, options = {}) {
  const response = await fetch(path, { ...options, headers: { 'Content-Type': 'application/json', ...(options.headers || {}) } });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || '请求失败，请重试。');
  return data;
}
function post(path, body) { return api(path, { method: 'POST', body: JSON.stringify(body) }); }
function notify(message) {
  const toast = $('#toast');
  toast.textContent = message;
  toast.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('visible'), 4500);
}
function allSlots(squad = state.squad) { return [...squad.slots, ...squad.substitutes]; }
function slot() { return allSlots().find((item) => item.key === state.selected); }
function isSubstitute(item) { return item.key.startsWith('SUB'); }
function playerById(id) { return state.players.find((player) => player.id === id); }
const salaryCapStorageKey = 'fc-online-salary-cap';
let salaryCapVersion = null;
let salaryCap = null;
function loadSalaryCap() {
  try {
    salaryCapVersion = localStorage.getItem(salaryCapStorageKey);
    const value = Number(salaryCapVersion);
    salaryCap = salaryCapVersion && /^\d+$/.test(salaryCapVersion) && Number.isInteger(value) && value >= 1 && value <= 100000 ? value : null;
    $('#salary-cap').value = salaryCap === null ? '' : String(salaryCap);
    $('#salary-cap-status').textContent = salaryCapVersion && salaryCap === null ? '已保存的工资帽无效，请重新设置。' : '';
  } catch (error) {
    salaryCap = null;
    $('#salary-cap-status').textContent = '浏览器存储不可用，工资帽无法保存。';
  }
}
function salaryCapIsDirty() {
  const input = $('#salary-cap');
  return input.validity.badInput || input.value !== (salaryCap === null ? '' : String(salaryCap));
}
function renderSalarySummary() {
  if (!state.squad) return;
  const totals = { starting: { salary: 0, unknown: 0, empty: 0 }, substitutes: { salary: 0, unknown: 0, empty: 0 } };
  for (const [group, slots] of [['starting', state.squad.slots], ['substitutes', state.squad.substitutes]]) {
    for (const item of slots) {
      if (!item.name && !item.player_id) { totals[group].empty += 1; continue; }
      const salary = playerById(item.player_id)?.salary;
      if (!Number.isInteger(salary) || salary < 0 || salary > 1000) totals[group].unknown += 1;
      else totals[group].salary += salary;
    }
  }
  const starting = totals.starting;
  const bench = totals.substitutes;
  const incomplete = starting.unknown > 0 || starting.empty > 0;
  const benchIncomplete = bench.unknown > 0 || bench.empty > 0;
  const total = $('#salary-total');
  total.textContent = `工资：${incomplete ? '已知 ' : ''}${starting.salary} /`;
  $('#salary-cap-display').textContent = salaryCap ?? '—';
  total.classList.toggle('over-cap', salaryCap !== null && starting.salary > salaryCap);
  const comparison = salaryCap === null ? '尚未设置工资帽。' : starting.salary > salaryCap ? `首发已知工资已超出 ${starting.salary - salaryCap}。` : incomplete ? '首发阵容或工资资料不完整，暂无法判断是否超帽。' : `首发未超帽，剩余 ${salaryCap - starting.salary}。`;
  const details = `首发${incomplete ? '已知' : ''} ${starting.salary}${starting.unknown ? ` · 工资未知 ${starting.unknown} 人` : ''}${starting.empty ? ` · 空位 ${starting.empty} 个` : ''}；替补${benchIncomplete ? '已知' : ''} ${bench.salary}${bench.unknown ? ` · 工资未知 ${bench.unknown} 人` : ''}${bench.empty ? ` · 空位 ${bench.empty} 个` : ''}（不计入工资帽）。${comparison} 工资来自 FIFA Addict 缓存，可能与游戏不同。`;
  total.title = details;
  total.setAttribute('aria-label', `${details} 工资帽 ${salaryCap ?? '未设置'}。`);
}
function shortName(name) {
  if (!name) return '添加球员';
  const parts = name.trim().split(/\s+/);
  return parts.length > 1 ? parts[parts.length - 1] : name;
}
function playerPortrait(player, eager = false) {
  const portrait = document.createElement('div');
  portrait.className = 'player-portrait';
  const fallback = document.createElement('span');
  fallback.textContent = (player.name || '?').charAt(0).toUpperCase();
  portrait.append(fallback);
  if (typeof player.id === 'string' && /^[a-z0-9]{5,20}$/.test(player.id)) {
    const image = document.createElement('img');
    image.alt = '';
    image.loading = eager ? 'eager' : 'lazy';
    image.referrerPolicy = 'no-referrer';
    image.addEventListener('load', () => fallback.hidden = true);
    image.addEventListener('error', () => image.remove());
    image.src = `https://s1.fifaaddict.com/fo4/players/${player.id}.png`;
    portrait.append(image);
  }
  return portrait;
}
function seasonBadge(season) {
  const index = seasonBadges.get(String(season || '').trim().toLowerCase());
  const badge = document.createElement('span');
  badge.className = 'season-icon';
  if (index === undefined) return badge;
  const image = document.createElement('img');
  image.alt = '';
  image.referrerPolicy = 'no-referrer';
  image.style.left = `${-(index % 18) * 20}px`;
  image.style.top = `${-Math.floor(index / 18) * 16}px`;
  image.addEventListener('load', () => badge.classList.add('loaded'));
  image.addEventListener('error', () => badge.remove());
  image.src = 'https://fifaaddict.com/ffaddv2/img/b447c38.png';
  badge.append(image);
  return badge;
}
function seasonDisplay(season) {
  const name = String(season || '').trim() || '未知赛季';
  const display = document.createElement('span');
  display.className = 'season-display';
  display.setAttribute('role', 'img');
  display.setAttribute('aria-label', `赛季：${name}`);
  display.title = `赛季：${name}`;
  const text = document.createElement('span');
  text.className = 'season-text';
  text.setAttribute('aria-hidden', 'true');
  text.textContent = name;
  display.append(seasonBadge(season), text);
  return display;
}
function playerPosition(position) {
  const value = String(position || '').trim();
  const normalized = pickerPositionAbbreviation(value);
  const groups = {
    forward: ['ST', 'LS', 'RS', 'LST', 'RST', 'CF', 'LF', 'RF', 'LW', 'RW', 'FW'],
    midfield: ['CAM', 'LAM', 'RAM', 'CM', 'LCM', 'RCM', 'CDM', 'LDM', 'RDM', 'LM', 'RM'],
    defense: ['CB', 'LCB', 'RCB', 'LB', 'RB', 'LWB', 'RWB', 'SW', 'DF'],
    goalkeeper: ['GK'],
  };
  const group = Object.keys(groups).find((key) => groups[key].includes(normalized)) || 'unknown';
  return `<div class="player-list-position position-${group}" title="位置：${escapeHtml(value || '未知')}">${escapeHtml(normalized || '—')}</div>`;
}
function footLabel(player) { return { left: '左脚', right: '右脚' }[player.preferred_foot] || '未知'; }
let footSpriteProbe;
function playerMetrics(player) {
  if (!footSpriteProbe) {
    footSpriteProbe = new Image();
    footSpriteProbe.referrerPolicy = 'no-referrer';
    footSpriteProbe.addEventListener('load', () => document.documentElement.classList.add('foot-sprite-loaded'));
    footSpriteProbe.src = 'https://fifaaddict.com/ffaddv2/img/4364840.png';
  }
  const left = player.left_foot ?? '—';
  const right = player.right_foot ?? '—';
  const salary = player.salary ?? '—';
  const ovr = player.ovr ?? '—';
  const footDescription = `左脚 ${left}，右脚 ${right}，惯用脚 ${footLabel(player)}`;
  return `<div class="player-metrics"><div class="foot-pair" role="img" aria-label="${escapeHtml(footDescription)}" title="${escapeHtml(footDescription)}"><span class="foot-value ${player.preferred_foot === 'left' ? 'preferred' : ''}" aria-hidden="true">${escapeHtml(left)}</span><span class="foot-value ${player.preferred_foot === 'right' ? 'preferred' : ''}" aria-hidden="true">${escapeHtml(right)}</span></div><span class="salary-badge" aria-label="工资 ${escapeHtml(salary)}" title="工资 ${escapeHtml(salary)}">${escapeHtml(salary)}</span><span class="player-rating" aria-label="总评 ${escapeHtml(ovr)}" title="总评 ${escapeHtml(ovr)}">${escapeHtml(ovr)}</span></div>`;
}
let detailRequest = 0;
function renderPlayerDetail(player, status) {
  const content = $('#player-detail-content');
  const attributes = Object.entries(player.attributes || {});
  const traits = Array.isArray(player.trait_details) ? player.trait_details : (player.traits || []).map((name) => ({ name }));
  const profile = player.profile || {};
  const career = Array.isArray(player.club_career) ? player.club_career : [];
  const fetched = player.fetched_at ? new Date(player.fetched_at).toLocaleString('zh-CN') : '尚未获取';
  const workrate = (value) => ({ low: '低', mid: '中', high: '高' }[value] || value || '未知');
  const fields = [['赛季', player.season || '未知'], ['位置', player.position || '未知'], ['总评 OVR', player.ovr ?? '未知'], ['工资', player.salary ?? '未知'], ['惯用脚', footLabel(player)], ['逆足', player.weak_foot ?? '未知'], ['身高', player.height_cm == null ? '未知' : `${player.height_cm} cm`], ['体重', player.weight_kg == null ? '未知' : `${player.weight_kg} kg`], ['体型', profile.bodytype_name || '未知'], ['俱乐部', player.club || '未知'], ['国籍', profile.nation_name || '未知'], ['联赛', profile.league_name || '未知'], ['出生日期', profile.birthdate || '未知'], ['年龄', profile.age || '未知'], ['球衣号码', profile.number ?? '未知'], ['花式动作', profile.skill_level ? `${profile.skill_level} 星` : '未知'], ['进攻 / 防守倾向', `${workrate(profile.workrate_att)} / ${workrate(profile.workrate_def)}`], ['名声', profile.reputation || '未知']];
  const traitHtml = traits.length ? traits.map((trait) => `<div class="detail-trait">${/^\d{1,6}$/.test(trait.id || '') ? `<img loading="lazy" src="https://s1.fifaaddict.com/fo4/traits/trait_icon_${trait.id}.png" alt="">` : ''}<div><strong>${escapeHtml(trait.name)}</strong><p>${escapeHtml(trait.effect || '效果暂未获取')}</p></div></div>`).join('') : '<p>暂无特殊能力数据</p>';
  const careerHtml = career.length ? career.map((item) => `<div class="detail-career-row"><span>${escapeHtml(item.year)}</span><strong>${escapeHtml(item.team)}${item.loan ? '（租借）' : ''}</strong></div>`).join('') : `<p>${player.club_career ? '数据源暂无俱乐部经历' : '尚未获取，请刷新球员资料'}</p>`;
  content.innerHTML = `<div class="detail-heading"><div class="detail-portrait"></div><div><h3>${escapeHtml(player.name)}</h3><p>${escapeHtml(player.season || '未知赛季')} · ${escapeHtml(player.position || '位置未知')}</p></div></div><p class="detail-status">${escapeHtml(status)}</p><div class="detail-grid">${fields.map(([label, value]) => `<div><small>${escapeHtml(label)}</small><strong>${escapeHtml(value)}</strong></div>`).join('')}</div><section class="detail-section"><h3>${player.profile ? '全部基础能力值' : '已获取的能力值'}</h3><div class="detail-attributes">${attributes.length ? attributes.map(([name, value]) => `<div><span>${escapeHtml(name)}</span><strong>${escapeHtml(value)}</strong></div>`).join('') : '<p>暂无数据</p>'}</div><small>${escapeHtml(player.attributes_note || '详情仅显示数据源已提供的部分属性。')}</small></section><section class="detail-section"><h3>特殊能力</h3><div class="detail-traits">${traitHtml}</div></section><section class="detail-section"><h3>INFO</h3><p>${escapeHtml(player.description || '暂无资料')}</p></section><section class="detail-section"><h3>俱乐部经历</h3>${careerHtml}</section><p class="detail-source">${escapeHtml(player.data_note || '第三方数据，不代表国服官方实时数据。')}<br>获取时间：${escapeHtml(fetched)} · <a href="https://cn.fifaaddict.com/fo4db/pid${escapeHtml(player.id)}" target="_blank" rel="noopener noreferrer">查看来源 ↗</a></p>`;
  content.querySelector('.detail-portrait').append(playerPortrait(player, true));
}
async function openPlayerDetail(player, local) {
  const request = ++detailRequest;
  const dialog = $('#player-detail-dialog');
  const needsFetch = !local || player.salary == null || !player.preferred_foot || !player.profile || !Array.isArray(player.trait_details) || !Array.isArray(player.club_career);
  renderPlayerDetail(player, needsFetch ? '正在获取 FIFA Addict 详情…' : '显示本地缓存；可通过球员列表中的“刷新”更新。');
  if (!dialog.open) dialog.showModal();
  if (!needsFetch) return;
  try {
    const result = await api(`/api/player-detail?id=${encodeURIComponent(player.id)}`);
    if (request === detailRequest && dialog.open) renderPlayerDetail(result.player, '已联网获取详情；仅供查看，不会自动导入或修改缓存。');
  } catch (error) {
    if (request === detailRequest && dialog.open) renderPlayerDetail(player, `详情获取失败：${error.message}${local ? ' 当前显示本地缓存。' : ''}`);
  }
}
$('#player-detail-close').addEventListener('click', () => $('#player-detail-dialog').close());
$('#player-detail-dialog').addEventListener('close', () => { detailRequest += 1; });
function tacticColor(code) {
  if (['CC', 'AR', 'AS'].includes(code)) return 'red';
  if (['SC', 'SR'].includes(code)) return 'green';
  if (['DS', 'DP', 'DB'].includes(code)) return 'blue';
  if (['IN', 'PF'].includes(code)) return 'teal';
  return 'neutral';
}
function tacticDescription(tactics = {}) {
  const parts = (tactics.instructions || []).map((item) => `${item.code} ${item.value}`);
  parts.push(`进攻倾向 ${tactics.attack_work_rate ?? '默认 2（未保存）'}`);
  parts.push(`防守倾向 ${tactics.defense_work_rate ?? '默认 2（未保存）'}`);
  parts.push('未保存的个人战术按界面默认选项显示');
  return parts.join('，');
}
function enhancementLevel(value) {
  const match = String(value || '').trim().match(/^\+?\s*(\d{1,2})\s*强?$/);
  const level = match ? Number(match[1]) : null;
  return level >= 1 && level <= 13 ? level : null;
}
function enhancementStyle(value) {
  const level = enhancementLevel(value);
  if (level == null) return { style: 'unknown', label: '卡色未识别' };
  if (level >= 1 && level <= 4) return { style: 'bronze', label: '铜卡' };
  if (level <= 7 && level >= 5) return { style: 'silver', label: '银卡' };
  if (level <= 10 && level >= 8) return { style: 'gold', label: '金卡' };
  if (level <= 13 && level >= 11) return { style: 'diamond', label: '钻石卡' };
  return { style: 'unknown', label: '卡色未识别' };
}
const fullPlayerLevelBonus = 4;
const enhancementOvrBonus = [null, 3, 4, 5, 7, 9, 11, 14, 18, 20, 22, 24, 27, 30];
const positionOvrKeys = { FW: 'st', SS: 'cf', ST: 'st', LS: 'st', RS: 'st', CF: 'cf', LF: 'cf', RF: 'rf', RW: 'rw', LW: 'rw', CAM: 'cam', LAM: 'cam', RAM: 'cam', CM: 'cm', MF: 'cm', LCM: 'cm', RCM: 'cm', CDM: 'cdm', LDM: 'cdm', RDM: 'cdm', RM: 'rm', LM: 'rm', RB: 'rb', LB: 'rb', RWB: 'rwb', LWB: 'rwb', CB: 'cb', DF: 'cb', LCB: 'cb', RCB: 'cb', SW: 'sw', GK: 'gk' };
const positionWeights = {
  st: { 射术: 18, 站位: 13, 控球: 10, 射门力量: 10, 头球: 10, 反应: 8, 盘带: 7, 强壮: 5, 速度: 5, 短传: 5, 加速: 4, 远射: 3, 凌空抽射: 2 },
  cf: { 控球: 15, 盘带: 14, 站位: 13, 射术: 11, 反应: 9, 短传: 9, 视野: 8, 射门力量: 5, 速度: 5, 加速: 5, 远射: 4, 头球: 2 },
  rw: { 盘带: 16, 控球: 14, 射术: 10, 站位: 9, 短传: 9, 传中: 9, 反应: 7, 加速: 7, 视野: 6, 速度: 6, 远射: 4, 灵活: 3 },
  rm: { 盘带: 15, 控球: 13, 短传: 11, 传中: 10, 站位: 8, 反应: 7, 加速: 7, 视野: 7, 射术: 6, 速度: 6, 体力: 5, 长传: 5 },
  cam: { 短传: 16, 控球: 15, 视野: 14, 盘带: 13, 站位: 9, 反应: 7, 射术: 7, 远射: 5, 加速: 4, 长传: 4, 速度: 3, 灵活: 3 },
  cm: { 短传: 17, 控球: 14, 视野: 13, 长传: 13, 反应: 8, 盘带: 7, 站位: 6, 体力: 6, 抢断: 5, 战术意识: 5, 远射: 4, 射术: 2 },
  cdm: { 短传: 14, 战术意识: 14, 抢断: 12, 控球: 10, 长传: 10, 人盯人: 9, 反应: 7, 体力: 6, 铲断: 5, 侵略性: 5, 视野: 4, 强壮: 4 },
  rwb: { 战术意识: 12, 传中: 12, 铲断: 11, 短传: 10, 体力: 10, 抢断: 8, 控球: 8, 反应: 8, 人盯人: 7, 速度: 6, 盘带: 4, 加速: 4 },
  rb: { 铲断: 14, 战术意识: 12, 抢断: 11, 传中: 9, 体力: 8, 反应: 8, 人盯人: 8, 短传: 7, 控球: 7, 速度: 7, 加速: 5, 头球: 4 },
  cb: { 抢断: 17, 人盯人: 14, 战术意识: 13, 铲断: 10, 头球: 10, 强壮: 10, 侵略性: 7, 反应: 5, 短传: 5, 控球: 4, 弹跳: 3, 速度: 2 },
  gk: { GK扑救: 21, GK手控球: 21, GK防守站位: 21, GK反应: 21, 反应: 11, GK大脚开球: 5 },
};
const comboPlayers = {
  ferdinand: ['rio ferdinand', '里奥费迪南德', '费迪南德'],
  vidic: ['nemanja vidic', '维迪奇'],
  ronaldo: ['c ronaldo dos santos aveiro', 'cristiano ronaldo', 'cristiano ronaldo dos santos aveiro', 'c罗', '克里斯蒂亚诺罗纳尔多'],
  rooney: ['wayne rooney', '鲁尼', '韦恩鲁尼'],
  tevez: ['carlos tevez', '特维斯', '卡洛斯特维斯'],
};
const comboRules = [
  { name: '红魔铁闸', members: ['ferdinand', 'vidic'], attributes: { 抢断: 1, 人盯人: 1 } },
  { name: '红魔三叉戟', members: ['ronaldo', 'rooney', 'tevez'], attributes: { 速度: 2, 射术: 1 } },
];
function comboIdentity(player) {
  const normalize = (value) => String(value || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]/g, '');
  const name = normalize(player?.name);
  return Object.keys(comboPlayers).find((key) => comboPlayers[key].some((alias) => normalize(alias) === name));
}
function comboBonus(item, linked, positionKey, slots, players = state.players) {
  const identity = comboIdentity(linked);
  const rule = comboRules.find((entry) => entry.members.includes(identity));
  if (!rule) return null;
  const identities = slots.filter((entry) => entry.name && entry.player_id).map((entry) => comboIdentity(players.find((player) => player.id === entry.player_id)));
  const counts = rule.members.map((member) => identities.filter((value) => value === member).length);
  if (counts.some((count) => count !== 1)) {
    const uncertain = counts.some((count) => count > 1) || slots.some((entry) => entry.name && !players.some((player) => player.id === entry.player_id));
    return { value: 0, partial: uncertain, explanation: `${rule.name}在当前战术板未激活或成员不确定；此处按已关联的开场球员模拟` };
  }
  const description = Object.entries(rule.attributes).map(([name, value]) => `${name} +${value}`).join('、');
  const weights = positionWeights[positionKey];
  const base = linked?.position_ovrs?.[positionKey];
  if (!weights || Object.keys(weights).some((name) => !Number.isInteger(linked?.attributes?.[name]) || linked.attributes[name] < 0)) {
    return { value: 0, partial: true, explanation: `${rule.name}模拟激活：${description}；缺少位置权重或基础细项，未计入总评` };
  }
  const weightedBase = Object.entries(weights).reduce((sum, [name, weight]) => sum + linked.attributes[name] * weight, 0);
  if (Math.floor(weightedBase / 100) !== base) return { value: 0, partial: true, explanation: `${rule.name}模拟激活：${description}；细项计算与来源位置总评不一致，未计入总评` };
  const weightedBonus = Object.entries(rule.attributes).reduce((sum, [name, value]) => sum + (weights[name] || 0) * value, 0);
  const value = Math.floor((weightedBase + weightedBonus) / 100) - Math.floor(weightedBase / 100);
  return { value, partial: true, explanation: `${rule.name}模拟激活：${description}，按位置权重估算总评 +${value}；卡片资格及与其他细项叠加待游戏内核对` };
}
function legionBonus(item, slots) {
  const level = enhancementLevel(item.level);
  if (level == null || level < 8) return { value: 0, explanation: '未计算其他强化军团' };
  const levels = slots.filter((slot) => slot.name).map((slot) => enhancementLevel(slot.level));
  const unknown = levels.filter((value) => value == null).length;
  const gold = levels.filter((value) => value != null && value >= 8).length;
  const diamond = levels.filter((value) => value != null && value >= 11).length;
  const tier = (count, five, eight) => count >= 8 ? eight : count >= 5 ? five : 0;
  const calculate = (extra) => {
    const goldBonus = tier(gold + extra, 2, 3);
    const diamondBonus = level >= 11 ? tier(diamond + extra, 3, 4) : 0;
    return Math.max(goldBonus, diamondBonus);
  };
  const value = calculate(0);
  if (value !== calculate(unknown)) return { value: null, explanation: '首发存在未设置或无法识别的强化等级，军团加成未知' };
  const diamondBonus = level >= 11 ? tier(diamond, 3, 4) : 0;
  return { value, explanation: value ? `${diamondBonus >= value ? '钻石军团' : '金卡军团'} +${value}（按截图估算，同类不叠加）` : '金卡及钻石军团未达门槛；其他强化军团未计算' };
}
function manchesterQualification(player) {
  if (!player) return undefined;
  const normalize = (name) => String(name || '').normalize('NFKC').toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]/g, '');
  const aliases = new Set(['曼联', '曼聯', '曼彻斯特联', '曼徹斯特聯', '曼彻斯特联队', '曼徹斯特聯隊', 'manchesterunited', 'manchesterunitedfc', 'manunited', 'manutd']);
  if (aliases.has(normalize(player.club))) return true;
  if (!Array.isArray(player.club_career) || !player.club_career.length) return undefined;
  if (player.club_career.some((entry) => aliases.has(normalize(entry?.team)))) return true;
  if (player.club_career.some((entry) => typeof entry?.team !== 'string' || !entry.team.trim())) return undefined;
  return false;
}
function manchesterBonus(item, slots, players = state.players) {
  const filled = slots.filter((entry) => entry.name);
  const ids = filled.map((entry) => entry.player_id).filter(Boolean);
  if (new Set(ids).size !== ids.length) return { value: 0, partial: true, explanation: '首发存在重复球员卡，曼联队套人数未知' };
  const qualification = (id) => manchesterQualification(id ? players.find((player) => player.id === id) : null);
  const current = qualification(item.player_id);
  if (current === false) return { value: 0, explanation: '俱乐部经历未列出曼联，此卡不计入曼联队套' };
  if (current !== true) return { value: 0, partial: true, explanation: '此卡的曼联经历未知，队套加成未计入；可刷新球员资料' };
  const confirmed = filled.filter((entry) => qualification(entry.player_id) === true).length;
  const unknown = filled.filter((entry) => qualification(entry.player_id) === undefined).length;
  const tier = (count) => count >= 11 ? 4 : count >= 10 ? 3 : count >= 8 ? 2 : count >= 3 ? 1 : 0;
  const level = tier(confirmed);
  if (level !== tier(confirmed + unknown)) return { value: 0, partial: true, explanation: `曼联经历已识别 ${confirmed} 人，另有 ${unknown} 人经历未知，门槛及加成待确认` };
  const bonus = [0, 1, 3, 3, 4][level];
  const details = level >= 3 ? '；对抗 +2、头球 +1 未计入总评' : '';
  return { value: bonus, explanation: `曼联队套${level ? ` ${level} 级` : '未达门槛'}（识别 ${confirmed} 人${unknown ? `，${unknown} 人经历未知` : ''}），全能力 +${bonus}${details}，依据俱乐部经历和用户截图估算` };
}
function estimateRating(item, linked, positionKey, positionLabel, legion = null, team = null, combo = null) {
  const level = enhancementLevel(item.level);
  if (level == null && !String(item.level || '').trim()) {
    const source = linked?.ovr;
    return Number.isInteger(source) && source >= 0
      ? { value: source, label: '来源总评', explanation: `强化未设置；显示数据源总评 ${source}，未计算位置、满级、强化或队套加成` }
      : { value: null, label: '来源总评', explanation: '缺少关联球员的来源总评' };
  }
  if (level == null) return { value: null, label: '个人估算', explanation: '强化等级无法识别，请选择 1–13 的强化等级或清除' };
  const base = positionKey && linked?.position_ovrs?.[positionKey];
  if (!Number.isInteger(base) || base <= 0) return { value: null, label: '个人估算', explanation: `缺少${positionLabel}基础总评，请在选人弹窗刷新球员资料；数据源未提供时仍为未知` };
  const enhancement = enhancementOvrBonus[level];
  if (legion && legion.value == null) return { value: null, label: '加成估算', explanation: legion.explanation };
  const bonus = (legion?.value || 0) + (team?.value || 0) + (combo?.value || 0);
  const legionExplanation = legion ? `；${legion.explanation}` : '；替补未计算军团';
  const teamExplanation = team ? `；${team.explanation}` : '；替补未计算队套';
  const comboExplanation = combo ? `；${combo.explanation}` : '';
  const partial = Boolean(team?.partial || combo?.partial);
  return { value: base + enhancement + fullPlayerLevelBonus + bonus, label: partial ? '部分估算' : '加成估算', partial, explanation: `${positionLabel}基础 ${base} + ${level} 强 ${enhancement} + 假定 5 级 ${fullPlayerLevelBonus}${legionExplanation}${teamExplanation}${comboExplanation}；完整总评未知：未计算其他队套及细项；仅参考 FIFA Addict、位置权重和截图，可能与国服不同` };
}
function estimatePitchRating(item, linked) {
  const position = String(item.position || '').trim().toUpperCase();
  const positionKey = positionOvrKeys[position];
  return estimateRating(item, linked, positionKey, `${position || '场上位置'}位置`, legionBonus(item, state.squad.slots), manchesterBonus(item, state.squad.slots), comboBonus(item, linked, positionKey, state.squad.slots));
}
function estimateSubstituteRating(item, linked) {
  return estimateRating(item, linked, 'ovr', '来源默认位置');
}
let enhancementTarget = null;
let enhancementAnchor = null;
function updateEnhancementButton(button, item, style) {
  const level = enhancementLevel(item.level);
  const display = level == null ? (item.level || '—') : `+${level}`;
  button.className = `pitch-level enhancement-button ${style.style}`;
  button.textContent = display;
  button.setAttribute('aria-label', `${item.key} ${item.name}，强化 ${display === '—' ? '未设置' : display}，点击修改`);
}
function enhancementButton(item, style) {
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.slotKey = item.key;
  updateEnhancementButton(button, item, style);
  button.setAttribute('aria-haspopup', 'dialog');
  button.setAttribute('aria-controls', 'enhancement-dialog');
  button.setAttribute('aria-expanded', 'false');
  button.title = '修改强化等级';
  button.addEventListener('click', () => openEnhancement(item.key, button));
  return button;
}
function positionEnhancement() {
  const popup = $('#enhancement-dialog');
  if (popup.hidden || !enhancementAnchor?.isConnected) return;
  const anchor = enhancementAnchor.getBoundingClientRect();
  const width = popup.offsetWidth;
  const height = popup.offsetHeight;
  const left = Math.max(8, Math.min(window.innerWidth - width - 8, anchor.left + anchor.width / 2 - width / 2));
  const above = anchor.top - height - 8;
  const top = above >= 8 ? above : Math.min(anchor.bottom + 8, window.innerHeight - height - 8);
  popup.style.left = `${left}px`;
  popup.style.top = `${Math.max(8, top)}px`;
}
function openEnhancement(key, anchor) {
  if (state.saving) return notify('正在保存阵容，请稍候。');
  if (!$('#enhancement-dialog').hidden && enhancementTarget === key) return closeEnhancement();
  closeEnhancement(false);
  const item = allSlots().find((entry) => entry.key === key);
  if (!item?.name) return;
  enhancementTarget = key;
  enhancementAnchor = anchor;
  anchor.setAttribute('aria-expanded', 'true');
  $('#enhancement-target').textContent = `${item.key} · ${item.name}${item.level ? ` · 当前 ${item.level}` : ''}`;
  $('#enhancement-status').textContent = '';
  const options = $('#enhancement-options');
  options.replaceChildren();
  const current = enhancementLevel(item.level);
  for (let level = 0; level <= 13; level += 1) {
    const value = level ? `+${level}` : '';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `pitch-level ${level ? enhancementStyle(value).style : 'unknown'}`;
    button.textContent = value || '—';
    button.dataset.value = value;
    button.setAttribute('aria-label', level ? `设为 ${level} 强` : '清除强化等级');
    button.setAttribute('aria-pressed', String(level ? current === level : !String(item.level || '').trim()));
    button.addEventListener('click', () => saveEnhancement(value));
    options.append(button);
  }
  $('#enhancement-dialog').hidden = false;
  positionEnhancement();
  (options.querySelector('[aria-pressed="true"]') || options.firstElementChild).focus();
}
function closeEnhancement(restoreFocus = true) {
  if (state.saving || $('#enhancement-dialog').hidden) return;
  $('#enhancement-dialog').hidden = true;
  enhancementAnchor?.setAttribute('aria-expanded', 'false');
  if (restoreFocus) {
    const anchor = Array.from(document.querySelectorAll('.enhancement-button')).find((button) => button.dataset.slotKey === enhancementTarget);
    anchor?.focus();
  }
  enhancementAnchor = null;
  enhancementTarget = null;
}
$('#enhancement-close').addEventListener('click', () => closeEnhancement());
document.addEventListener('pointerdown', (event) => {
  if (!$('#enhancement-dialog').hidden && !$('#enhancement-dialog').contains(event.target) && !enhancementAnchor?.contains(event.target)) closeEnhancement(false);
});
document.addEventListener('focusin', (event) => {
  if (!$('#enhancement-dialog').hidden && !$('#enhancement-dialog').contains(event.target) && !enhancementAnchor?.contains(event.target)) closeEnhancement(false);
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !$('#enhancement-dialog').hidden) {
    event.preventDefault();
    event.stopPropagation();
    closeEnhancement();
  }
});
window.addEventListener('resize', positionEnhancement);
window.addEventListener('scroll', positionEnhancement, true);
async function saveEnhancement(value) {
  if (state.saving) return;
  const candidate = copySquad();
  const target = allSlots(candidate).find((item) => item.key === enhancementTarget);
  if (!target?.name) return;
  if ((value && enhancementLevel(target.level) === enhancementLevel(value)) || (!value && !String(target.level || '').trim())) return closeEnhancement();
  target.level = value;
  $('#enhancement-status').textContent = '正在保存…';
  positionEnhancement();
  try {
    await saveSquad(candidate, false, target.key);
    renderLinkedPlayer();
    closeEnhancement();
    notify('强化等级已保存。');
  } catch (error) {
    $('#enhancement-status').textContent = `保存失败：${error.message}`;
    positionEnhancement();
    Array.from($('#enhancement-options').children).find((button) => button.dataset.value === value)?.focus();
  }
}
function pitchPlayerInfo(item) {
  const description = tacticDescription(item.personal_tactics || {});
  const linked = playerById(item.player_id);
  const rating = estimatePitchRating(item, linked);
  const salary = linked?.salary ?? null;
  const ratingStyle = enhancementStyle(item.level);
  const details = item.name ? `，${rating.label || '估算总评'} ${rating.value ?? '未知'}，工资 ${salary ?? '未知'}，强化 ${item.level || '未设置'}${item.level ? `（${ratingStyle.label}）` : ''}，赛季 ${item.season || '未知'}` : '';
  const source = linked ? `；FIFA Addict 数据获取于 ${linked.fetched_at ? new Date(linked.fetched_at).toLocaleString('zh-CN') : '未知时间'}；${rating.explanation}` : item.name ? '；未关联球员卡，头像、总评和工资未知' : '';
  return { linked, rating, salary, ratingStyle, aria: `${item.position} ${item.name || '添加球员'}${details}，${description}${source}`, title: `${item.position} ${item.name || '添加球员'}${details}；${description}${source}；点击查看或编辑` };
}
function renderPitch() {
  if (!state.saving) closeEnhancement(false);
  const pitch = $('#pitch');
  pitch.querySelectorAll('.pitch-player').forEach((element) => element.remove());
  for (const item of state.squad.slots) {
    const wrapper = document.createElement('div');
    const player = document.createElement('button');
    const position = coordinates[item.key];
    player.type = 'button';
    player.className = 'slot-activation pitch-activation';
    wrapper.className = `pitch-player ${item.key === state.selected ? 'selected' : ''} ${item.name ? 'has-player' : ''}`;
    wrapper.style.left = `${position[0]}%`;
    wrapper.style.top = `${position[1]}%`;
    const tactics = item.personal_tactics || {};
    const instructions = (tactics.instructions || []).filter((entry) => entry.value !== 0 || !Object.hasOwn(optionsForPosition(item.position), entry.code));
    const { linked, rating, salary, ratingStyle, aria, title } = pitchPlayerInfo(item);
    const ovr = rating.value;
    player.setAttribute('aria-label', aria);
    player.title = title;
    const badges = instructions.map((entry) => `<span class="pitch-instruction ${tacticColor(entry.code)}"><span>${escapeHtml(entry.code)}</span><span>${escapeHtml(entry.value)}</span></span>`).join('');
    const attack = tactics.attack_work_rate == null || tactics.attack_work_rate === 2 ? '' : `<span class="work-rate red">${escapeHtml(tactics.attack_work_rate)}</span>`;
    const defense = tactics.defense_work_rate == null || tactics.defense_work_rate === 2 ? '' : `<span class="work-rate">${escapeHtml(tactics.defense_work_rate)}</span>`;
    const face = item.name ? `<span class="pitch-player-visual"><span class="pitch-salary">${escapeHtml(salary ?? '—')}</span><span class="pitch-portrait-slot"></span><span class="pitch-ovr">${ovr == null ? '—' : escapeHtml(ovr)}</span></span>` : '<span class="player-shirt">+</span>';
    const label = item.name ? `<span class="player-name"><span class="pitch-season"><span class="pitch-season-icon"></span><span class="pitch-season-text">${escapeHtml(item.season || '?')}</span></span><span class="pitch-name-text">${escapeHtml(shortName(item.name))}</span></span>` : '<span class="player-name">添加球员</span>';
    player.innerHTML = `<span class="pitch-instructions" aria-hidden="true">${badges}</span><span class="player-position">${escapeHtml(item.position)}</span><span class="pitch-work-rates" aria-hidden="true">${attack}${defense}</span>${face}${label}`;
    if (item.name) {
      player.querySelector('.pitch-portrait-slot').append(playerPortrait(linked || { name: item.name }, true));
      player.querySelector('.pitch-season-icon').replaceWith(seasonBadge(item.season));
    }
    if (!item.name) player.setAttribute('aria-haspopup', 'dialog');
    player.addEventListener('click', () => activateSlot(item));
    wrapper.append(player);
    if (item.name) wrapper.append(enhancementButton(item, ratingStyle));
    pitch.append(wrapper);
  }
  $('#filled-count').textContent = state.squad.slots.filter((item) => item.name).length;
  $('#formation-label').textContent = state.squad.formation || '4-1-2-3';
  renderBench();
  renderSalarySummary();
}
function benchPlayerInfo(item) {
  const linked = playerById(item.player_id);
  const rating = estimateSubstituteRating(item, linked);
  const position = linked?.position || '未知';
  const salary = linked?.salary ?? '—';
  const levelStyle = enhancementStyle(item.level);
  const ratingText = rating.value == null ? '—' : String(rating.value);
  const source = linked ? `FIFA Addict 获取时间：${linked.fetched_at ? new Date(linked.fetched_at).toLocaleString('zh-CN') : '未知'}` : '未关联球员卡';
  const description = `替补 ${item.key.slice(3)}，${item.name || '添加球员'}，资料位置 ${position}，${item.position ? `已选位置 ${item.position}，` : ''}赛季 ${item.season || '未知'}，强化 ${item.level || '未设置'}，工资 ${salary}，${rating.label} ${ratingText}；${rating.explanation}；${source}`;
  return { linked, rating, position, salary, levelStyle, ratingText, description };
}
function renderBench() {
  const list = $('#bench-list');
  list.replaceChildren();
  for (const item of state.squad.substitutes) {
    const wrapper = document.createElement('div');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'slot-activation bench-activation';
    wrapper.className = `bench-player${item.key === state.selected ? ' selected' : ''}`;
    button.setAttribute('aria-pressed', String(item.key === state.selected));
    const { linked, rating, position, salary, levelStyle, ratingText, description } = benchPlayerInfo(item);
    button.setAttribute('aria-label', description);
    button.title = description;
    button.innerHTML = item.name ? `<span class="bench-slot">${escapeHtml(item.key)} · ${escapeHtml(position)}</span><span class="bench-main"><span class="bench-portrait-slot"></span><span class="bench-metrics"><span class="bench-rating-label">${escapeHtml(rating.label)}</span><span class="bench-rating">${escapeHtml(ratingText)}</span><span class="bench-salary">工资 ${escapeHtml(salary)}</span></span></span>${item.position ? `<small>已选位置 ${escapeHtml(item.position)}</small>` : ''}<span class="bench-meta"><span class="pitch-season bench-season"><span class="bench-season-icon"></span><span class="pitch-season-text">${escapeHtml(item.season || '未知赛季')}</span></span><strong class="bench-name">${escapeHtml(item.name)}</strong></span>` : `<span class="bench-slot">${escapeHtml(item.key)}</span><strong class="bench-empty">＋ 添加球员</strong><small>选择席位关联球员</small>`;
    if (item.name) {
      button.querySelector('.bench-portrait-slot').append(playerPortrait(linked || { name: item.name }, true));
      button.querySelector('.bench-season-icon').replaceWith(seasonBadge(item.season));
    }
    if (!item.name) button.setAttribute('aria-haspopup', 'dialog');
    button.addEventListener('click', () => activateSlot(item));
    wrapper.append(button);
    if (item.name) wrapper.append(enhancementButton(item, levelStyle));
    list.append(wrapper);
  }
  $('#bench-count').textContent = state.squad.substitutes.filter((item) => item.name).length;
}
function refreshEnhancementDisplay(key) {
  const target = allSlots().find((item) => item.key === key);
  if (isSubstitute(target)) {
    const index = state.squad.substitutes.findIndex((item) => item.key === key);
    const wrapper = $('#bench-list').children[index];
    const { rating, ratingText, levelStyle, description } = benchPlayerInfo(target);
    const button = wrapper.querySelector('.bench-activation');
    button.setAttribute('aria-label', description);
    button.title = description;
    wrapper.querySelector('.bench-rating-label').textContent = rating.label;
    wrapper.querySelector('.bench-rating').textContent = ratingText;
    updateEnhancementButton(wrapper.querySelector('.enhancement-button'), target, levelStyle);
  } else {
    const wrappers = $('#pitch').querySelectorAll('.pitch-player');
    state.squad.slots.forEach((item, index) => {
      if (!item.name) return;
      const wrapper = wrappers[index];
      const { rating, ratingStyle, aria, title } = pitchPlayerInfo(item);
      const button = wrapper.querySelector('.pitch-activation');
      button.setAttribute('aria-label', aria);
      button.title = title;
      wrapper.querySelector('.pitch-ovr').textContent = rating.value == null ? '—' : String(rating.value);
      if (item.key === key) updateEnhancementButton(wrapper.querySelector('.enhancement-button'), item, ratingStyle);
    });
  }
}
function renderPersonalInstructions(position, instructions = []) {
  const options = optionsForPosition(position);
  const values = new Map(instructions.map((item) => [item.code, item.value]));
  const codes = [...Object.keys(options), ...instructions.map((item) => item.code).filter((code) => !(code in options))];
  $('#personal-instructions').innerHTML = codes.map((code) => {
    const available = options[code] || [];
    const value = values.get(code) ?? 0;
    const legacy = !available[value];
    const label = personalTacticNames[code] || '旧战术';
    const choices = available.map((name, index) => `<option value="${index}"${value === index ? ' selected' : ''}>${escapeHtml(code)}${index || ''} · ${escapeHtml(name)}</option>`).join('');
    const previous = legacy ? `<option value="${value}" selected disabled>保留旧值：${escapeHtml(code)} ${value}（请核对）</option>` : '';
    const removeLegacy = available.length ? '' : '<option value="">移除旧战术</option>';
    return `<label class="instruction-row"><span class="instruction-label ${tacticColor(code)}"><strong>${escapeHtml(code)}</strong><small>${escapeHtml(label)}</small></span><select class="instruction-value" data-code="${escapeHtml(code)}" aria-label="${escapeHtml(label)} ${escapeHtml(code)}">${choices}${removeLegacy}${previous}</select></label>`;
  }).join('') || '<p class="instructions-empty">该位置暂无已核实的战术选项。</p>';
}
function updateWorkRateControl(control) {
  const select = control.querySelector('select');
  const value = select.value;
  control.querySelectorAll('input[type="radio"]').forEach((input) => { input.checked = input.value === value; });
  control.querySelector('.work-rate-status').textContent = ['1', '2', '3'].includes(value) ? '' : `保留旧值：${value}（请核对）`;
}
function renderWorkRate(selector, value) {
  const select = $(selector);
  select.innerHTML = [1, 2, 3].map((number) => `<option value="${number}">${number}</option>`).join('');
  if (value != null && ![1, 2, 3].includes(value)) select.insertAdjacentHTML('beforeend', `<option value="${value}" disabled>保留旧值：${value}（请核对）</option>`);
  select.value = value ?? 2;
  updateWorkRateControl(select.closest('.work-rate-control'));
}
document.querySelectorAll('.work-rate-control').forEach((control) => {
  control.addEventListener('change', (event) => {
    if (!event.target.matches('input[type="radio"]')) return;
    control.querySelector('select').value = event.target.value;
    updateWorkRateControl(control);
  });
});
function renderEditor() {
  const selected = slot();
  $('#selected-slot').textContent = isSubstitute(selected) ? `替补 ${selected.key.slice(3)}` : selected.key;
  $('.personal-tactics-editor').hidden = isSubstitute(selected);
  $('#save-slot').hidden = isSubstitute(selected);
  const tactics = selected.personal_tactics || {};
  renderPersonalInstructions(isSubstitute(selected) ? '' : selected.position, tactics.instructions || []);
  renderWorkRate('#attack-work-rate', tactics.attack_work_rate);
  renderWorkRate('#defense-work-rate', tactics.defense_work_rate);
  renderLinkedPlayer();
}
function renderLinkedPlayer() {
  const selected = slot();
  const linked = playerById(selected.player_id);
  const linkedDisplay = $('#linked-player');
  if (linked) {
    linkedDisplay.innerHTML = `已关联：<span class="linked-season-slot"></span> ${escapeHtml(linked.name)} · 数据源总评 ${escapeHtml(linked.ovr ?? '未知')}`;
    linkedDisplay.querySelector('.linked-season-slot').replaceWith(seasonDisplay(linked.season));
  } else {
    linkedDisplay.textContent = '尚未关联球员数据';
  }
  const explanation = $('#slot-rating-explanation');
  const rating = selected.name ? (isSubstitute(selected) ? estimateSubstituteRating(selected, linked) : estimatePitchRating(selected, linked)) : null;
  const ratingText = rating ? `${rating.label}：${rating.explanation}` : '';
  explanation.textContent = ratingText && linked ? `${ratingText}；FIFA Addict 获取时间：${linked.fetched_at ? new Date(linked.fetched_at).toLocaleString('zh-CN') : '未知'}` : ratingText;
  explanation.hidden = !explanation.textContent;
}
function selectSlot(key) {
  if (state.saving) { notify('正在保存阵容，请稍候。'); return false; }
  if (key === state.selected) return true;
  if (editorIsDirty() && !window.confirm('当前位置有未保存的修改，切换后将丢失。继续吗？')) return false;
  state.selected = key;
  renderPitch();
  renderEditor();
  return true;
}
function activateSlot(item) {
  if (!selectSlot(item.key)) return;
  if (!item.name) openPlayerPicker();
}
function editorIsDirty() {
  const selected = slot();
  const tactics = selected.personal_tactics || {};
  const savedInstructions = new Map(Object.keys(optionsForPosition(selected.position)).map((code) => [code, '0']));
  (tactics.instructions || []).forEach((item) => savedInstructions.set(item.code, String(item.value)));
  const chosen = Array.from(document.querySelectorAll('.instruction-value')).filter((input) => input.value !== '');
  const changedInstructions = chosen.length !== savedInstructions.size || chosen.some((input) => savedInstructions.get(input.dataset.code) !== input.value);
  return changedInstructions || $('#attack-work-rate').value !== String(tactics.attack_work_rate ?? 2) || $('#defense-work-rate').value !== String(tactics.defense_work_rate ?? 2);
}
function readNumber(input, max, label) {
  if (input.validity.badInput) throw new Error(`${label}必须是整数。`);
  const value = input.value.trim();
  if (!value) return null;
  if (!/^\d+$/.test(value) || Number(value) > max) throw new Error(`${label}必须是 0 至 ${max} 的整数。`);
  return Number(value);
}
function readPersonalTactics() {
  const chosen = new Map();
  const savedCodes = new Set((slot().personal_tactics?.instructions || []).map((item) => item.code));
  for (const input of document.querySelectorAll('.instruction-value')) {
    if (input.value !== '') chosen.set(input.dataset.code, Number(input.value));
  }
  if (chosen.size > 6) {
    for (const [code, value] of chosen) {
      if (value === 0 && !savedCodes.has(code)) chosen.delete(code);
    }
  }
  if (chosen.size > 6) throw new Error('每个位置最多保存 6 项个人战术，请先移除不需要的旧值。');
  const instructions = [];
  for (const item of slot().personal_tactics?.instructions || []) {
    if (chosen.has(item.code)) {
      instructions.push({ code: item.code, value: chosen.get(item.code) });
      chosen.delete(item.code);
    }
  }
  for (const [code, value] of chosen) instructions.push({ code, value });
  const tactics = {};
  if (instructions.length) tactics.instructions = instructions;
  for (const [field, selector] of [['attack_work_rate', '#attack-work-rate'], ['defense_work_rate', '#defense-work-rate']]) {
    if ($(selector).value !== '') tactics[field] = Number($(selector).value);
  }
  return tactics;
}
function renderTeamTactics() {
  const tactics = state.squad.team_tactics || {};
  $('#team-tactics-notes').value = state.squad.notes || '';
  document.querySelectorAll('[data-team-tactic]').forEach((input) => {
    const value = tactics[input.dataset.teamTactic] ?? '';
    if (input.tagName === 'SELECT') {
      input.querySelector('[data-legacy]')?.remove();
      if (value && !Array.from(input.options).some((option) => option.value === value)) {
        const legacy = new Option(`保留旧值：${value}`, value);
        legacy.dataset.legacy = 'true';
        input.add(legacy);
      }
    }
    input.value = value;
  });
  updateTeamTacticsDisplay();
}
function updateTeamTacticsDisplay() {
  document.querySelectorAll('#team-tactics input[type="number"]').forEach((input) => {
    const scale = ['corners', 'free_kicks'].includes(input.dataset.teamTactic) ? 5 : 10;
    const value = input.value === '' || !input.validity.valid ? 0 : Number(input.value);
    input.parentElement.querySelector('.tactic-meter span').style.width = `${Math.max(0, Math.min(100, value / scale * 100))}%`;
  });
  const mentality = $('[data-team-tactic="mentality"]').value;
  document.querySelectorAll('[data-mentality]').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.mentality === mentality));
  });
}
function teamTacticsIsDirty() {
  const tactics = state.squad.team_tactics || {};
  return $('#team-tactics-notes').value !== String(state.squad.notes || '').replace(/\r\n?/g, '\n') || Array.from(document.querySelectorAll('[data-team-tactic]')).some((input) => input.value !== String(tactics[input.dataset.teamTactic] ?? '') || input.validity.badInput);
}
function readTeamTactics() {
  const tactics = {};
  for (const input of document.querySelectorAll('[data-team-tactic]')) {
    const value = input.type === 'number' ? readNumber(input, 100, '球队战术数值') : input.tagName === 'SELECT' ? input.value : input.value.trim();
    if (value !== null && value !== '') tactics[input.dataset.teamTactic] = value;
  }
  return tactics;
}
async function saveSquad(candidate, resetEditor = true, enhancementKey = null) {
  if (state.saving) throw new Error('正在保存阵容，请稍候。');
  state.saving = true;
  document.querySelectorAll('#editor input, #editor select, #editor button, #team-tactics input, #team-tactics select, #team-tactics textarea, #team-tactics button, #player-picker input, #player-picker select, #player-picker button, #enhancement-dialog select, #enhancement-dialog button').forEach((element) => { element.disabled = true; });
  try {
    state.squad = await post('/api/squad', candidate);
    if (enhancementKey) refreshEnhancementDisplay(enhancementKey);
    else renderPitch();
    if (resetEditor) renderEditor();
  } finally {
    state.saving = false;
    document.querySelectorAll('#editor input, #editor select, #editor button, #team-tactics input, #team-tactics select, #team-tactics textarea, #team-tactics button, #player-picker input, #player-picker select, #player-picker button, #enhancement-dialog select, #enhancement-dialog button').forEach((element) => { element.disabled = false; });
    renderPlayers();
  }
}
function copySquad() { return JSON.parse(JSON.stringify(state.squad)); }
async function saveEditor() {
  const tactics = isSubstitute(slot()) ? {} : readPersonalTactics();
  const candidate = copySquad();
  const selected = allSlots(candidate).find((item) => item.key === state.selected);
  if (Object.keys(tactics).length) selected.personal_tactics = tactics;
  else delete selected.personal_tactics;
  await saveSquad(candidate);
  notify(isSubstitute(selected) ? '替补球员已保存。' : '球员和个人战术已保存。');
}
window.addEventListener('storage', (event) => {
  if ((event.key !== salaryCapStorageKey && event.key !== null)) return;
  if (salaryCapIsDirty()) {
    $('#salary-cap-status').textContent = '工资帽已在其他页面更改；当前输入未保存，请记录后刷新页面。';
    return;
  }
  loadSalaryCap();
  renderSalarySummary();
});
function closeSalaryCapEditor() {
  $('#salary-cap').hidden = true;
  $('#salary-cap-display').hidden = false;
  $('#salary-cap-edit').hidden = false;
}
$('#salary-cap-edit').addEventListener('click', () => {
  $('#salary-cap-display').hidden = true;
  $('#salary-cap-edit').hidden = true;
  const input = $('#salary-cap');
  input.hidden = false;
  input.focus();
  input.select();
});
$('#salary-cap').addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    event.preventDefault();
    event.currentTarget.blur();
  } else if (event.key === 'Escape') {
    event.preventDefault();
    loadSalaryCap();
    closeSalaryCapEditor();
    renderSalarySummary();
    $('#salary-cap-edit').focus();
  }
});
$('#salary-cap').addEventListener('blur', () => {
  const input = $('#salary-cap');
  if (input.hidden) return;
  const raw = input.value.trim();
  if (input.validity.badInput || (raw && (!input.validity.valid || !Number.isInteger(Number(raw)) || Number(raw) < 1 || Number(raw) > 100000))) {
    $('#salary-cap-status').textContent = '请输入 1–100000 的整数，或留空清除。';
    return;
  }
  try {
    if (localStorage.getItem(salaryCapStorageKey) !== salaryCapVersion) {
      $('#salary-cap-status').textContent = '工资帽已在其他页面更改，请记录当前输入后刷新。';
      return;
    }
    if (raw) localStorage.setItem(salaryCapStorageKey, String(Number(raw)));
    else localStorage.removeItem(salaryCapStorageKey);
    loadSalaryCap();
    closeSalaryCapEditor();
    renderSalarySummary();
  } catch (error) {
    $('#salary-cap-status').textContent = '浏览器存储不可用，工资帽未保存。';
  }
});
loadSalaryCap();

const pickerPageSize = 8;
let pickerPage = 1;
function pickerPositionAbbreviation(position) {
  const value = String(position || '').trim();
  const abbreviations = {
    '门将': 'GK', '守门员': 'GK', '后卫': 'DF', '中后卫': 'CB', '中卫': 'CB',
    '左后卫': 'LB', '右后卫': 'RB', '左边后卫': 'LB', '右边后卫': 'RB',
    '左翼卫': 'LWB', '右翼卫': 'RWB', '清道夫': 'SW',
    '防守型中场': 'CDM', '后腰': 'CDM', '中场': 'CM', '中前卫': 'CM',
    '攻击型中场': 'CAM', '前腰': 'CAM', '左中场': 'LM', '左前卫': 'LM', '右中场': 'RM', '右前卫': 'RM',
    '左边锋': 'LW', '右边锋': 'RW', '中锋': 'ST', '影锋': 'CF', '前锋': 'FW',
  };
  return Object.prototype.hasOwnProperty.call(abbreviations, value) ? abbreviations[value] : (/^[a-z]{1,5}$/i.test(value) ? value.toUpperCase() : value);
}
function updatePickerPositions() {
  const select = $('#player-picker-position');
  const selected = select.value;
  const positions = [...new Set(state.players.map((player) => typeof player.position === 'string' ? pickerPositionAbbreviation(player.position) : '').filter(Boolean))];
  if (selected && !positions.includes(selected)) positions.push(selected);
  const order = ['ST', 'LST', 'RST', 'CF', 'LF', 'RF', 'LW', 'RW', 'FW', 'CAM', 'LAM', 'RAM', 'CM', 'LCM', 'RCM', 'LM', 'RM', 'CDM', 'LDM', 'RDM', 'LWB', 'RWB', 'LB', 'RB', 'CB', 'LCB', 'RCB', 'SW', 'DF', 'GK'];
  positions.sort((first, second) => {
    const firstIndex = order.indexOf(first);
    const secondIndex = order.indexOf(second);
    return (firstIndex < 0 ? order.length : firstIndex) - (secondIndex < 0 ? order.length : secondIndex) || first.localeCompare(second, 'en');
  });
  select.replaceChildren(new Option('全部位置', ''), ...positions.map((position) => new Option(position, position)));
  select.value = selected;
}
function openPlayerPicker() {
  if (!state.squad) return notify('阵容尚未加载，请刷新页面后重试。');
  if (state.saving) return notify('正在保存阵容，请稍候。');
  pickerPage = 1;
  $('#player-picker-advanced').open = false;
  $('#player-picker-search').value = '';
  $('#player-picker-season').value = '';
  $('#player-picker-position').value = '';
  $('#player-picker-salary-min').value = '';
  $('#player-picker-salary-max').value = '';
  updatePickerPositions();
  $('#player-picker-status').textContent = '';
  $('#player-picker-target').textContent = `选择球员并关联到 ${state.selected}；选择后立即保存，请核对强化等级。`;
  $('#player-picker').showModal();
  renderPlayers();
  $('#player-picker-search').focus();
}
function renderPlayers() {
  if (!$('#player-picker').open) return;
  const query = $('#player-picker-search').value.trim().toLocaleLowerCase();
  const seasonQuery = $('#player-picker-season').value.trim().toLocaleLowerCase();
  const position = $('#player-picker-position').value;
  const salaryMinInput = $('#player-picker-salary-min');
  const salaryMaxInput = $('#player-picker-salary-max');
  const minimum = salaryMinInput.value === '' ? null : Number(salaryMinInput.value);
  const maximum = salaryMaxInput.value === '' ? null : Number(salaryMaxInput.value);
  const activeFilters = [Boolean(seasonQuery), Boolean(position), minimum !== null || salaryMinInput.validity.badInput, maximum !== null || salaryMaxInput.validity.badInput].filter(Boolean).length;
  $('#player-picker-advanced-count').textContent = activeFilters ? `已启用 ${activeFilters} 项` : '';
  const invalid = [salaryMinInput, salaryMaxInput].some((input) => input.validity.badInput || !input.validity.valid) || (minimum !== null && maximum !== null && minimum > maximum);
  $('#player-picker-filter-error').textContent = invalid ? '工资须为 0–1000 的整数，且最低工资不能高于最高工资。' : '';
  const filtered = state.players.filter((player) => {
    if (invalid || ![player.name, player.id].some((value) => String(value || '').toLocaleLowerCase().includes(query))) return false;
    const season = String(player.season || '').trim().toLocaleLowerCase();
    if (seasonQuery && !season.includes(seasonQuery) && !(seasonSearchAliases.get(season) || '').includes(seasonQuery)) return false;
    if (position && pickerPositionAbbreviation(player.position) !== position) return false;
    if (minimum !== null || maximum !== null) {
      if (!Number.isInteger(player.salary) || player.salary < 0 || player.salary > 1000) return false;
      if ((minimum !== null && player.salary < minimum) || (maximum !== null && player.salary > maximum)) return false;
    }
    return true;
  });
  const rating = (player) => Number.isInteger(player.ovr) && player.ovr >= 0 ? player.ovr : -1;
  filtered.sort((first, second) => rating(second) - rating(first) || String(first.id).localeCompare(String(second.id)));
  const totalPages = Math.max(1, Math.ceil(filtered.length / pickerPageSize));
  pickerPage = Math.min(Math.max(1, pickerPage), totalPages);
  const pagePlayers = filtered.slice((pickerPage - 1) * pickerPageSize, pickerPage * pickerPageSize);
  const list = $('#player-list');
  list.replaceChildren();
  list.scrollTop = 0;
  $('#players-empty').hidden = filtered.length > 0;
  $('#players-empty').textContent = state.players.length ? '没有找到匹配的本地球员。' : '还没有导入球员。请先在“球员资料”中在线搜索或导入详情链接。';
  $('#player-picker-page').textContent = `本页 ${pagePlayers.length} 条 / 共 ${filtered.length} 条 · 第 ${pickerPage} / ${totalPages} 页`;
  $('#player-picker-prev').disabled = pickerPage <= 1;
  $('#player-picker-next').disabled = pickerPage >= totalPages;
  for (const player of pagePlayers) {
    const row = document.createElement('article');
    row.className = 'player-row';
    const time = player.fetched_at ? new Date(player.fetched_at).toLocaleString('zh-CN') : '未知';
    const source = /^[a-z0-9]{5,20}$/.test(player.id || '') ? `<a href="https://cn.fifaaddict.com/fo4db/pid${escapeHtml(player.id)}" target="_blank" rel="noopener noreferrer">查看来源 ↗</a>` : '来源未知';
    row.innerHTML = `${playerPosition(player.position)}<div class="player-portrait-slot"></div><div class="player-information"><strong><span class="season-icon-slot"></span><button class="player-detail-link" type="button">${escapeHtml(player.name)}</button></strong>${player.club ? `<small>${escapeHtml(player.club)}</small>` : ''}<small>获取于 ${escapeHtml(time)} · ${source}</small></div>${playerMetrics(player)}<div class="player-actions"><button type="button" class="link-player">选择</button><button type="button" class="refresh-player">刷新</button></div>`;
    row.querySelector('.player-detail-link').addEventListener('click', () => openPlayerDetail(player, true));
    row.querySelector('.link-player').setAttribute('aria-label', `选择 ${player.name} · ${player.season || '未知赛季'}`);
    row.querySelector('.refresh-player').setAttribute('aria-label', `刷新 ${player.name} · ${player.season || '未知赛季'}`);
    row.querySelector('.player-portrait-slot').append(playerPortrait(player, true));
    row.querySelector('.season-icon-slot').replaceWith(seasonDisplay(player.season));
    row.querySelector('.link-player').addEventListener('click', async () => {
      if (state.saving) return;
      if (editorIsDirty() && !window.confirm('位置编辑有未保存的修改，关联后将丢失。继续吗？')) return;
      const candidate = copySquad();
      const selected = allSlots(candidate).find((item) => item.key === state.selected);
      Object.assign(selected, { player_id: player.id, name: player.name, season: player.season });
      $('#player-picker-status').textContent = '正在保存…';
      try {
        await saveSquad(candidate);
        $('#player-picker').close();
        notify(`已关联到 ${selected.key}，请核对强化等级。`);
      } catch (error) { $('#player-picker-status').textContent = error.message; }
    });
    row.querySelector('.refresh-player').addEventListener('click', async (event) => {
      const button = event.currentTarget;
      button.disabled = true;
      try { await importPlayer(player.id); } finally { button.disabled = false; }
    });
    list.append(row);
  }
}
async function reloadPlayers() {
  const result = await api('/api/players');
  state.players = result.players;
  if ($('#player-picker').open) updatePickerPositions();
  if (state.squad) renderPitch();
  renderPlayers();
  renderLinkedPlayer();
}
async function importPlayer(url) {
  const button = $('#player-form button');
  button.disabled = true;
  button.textContent = '正在获取…';
  if ($('#player-picker').open) $('#player-picker-status').textContent = '正在刷新球员资料…';
  try {
    const result = await post('/api/player', { url });
    await reloadPlayers();
    const message = result.warning || `已导入 ${result.player.name} · ${result.player.season}`;
    if ($('#player-picker').open) $('#player-picker-status').textContent = message;
    else notify(message);
    if ($('#player-url').value === url) $('#player-url').value = '';
  } catch (error) {
    if ($('#player-picker').open) $('#player-picker-status').textContent = error.message;
    else notify(error.message);
  }
  finally { button.disabled = false; button.textContent = '导入 / 刷新 ↗'; }
}
async function searchOnlinePlayers(query) {
  const button = $('#online-search-form button');
  const status = $('#online-search-status');
  const results = $('#online-search-results');
  button.disabled = true;
  status.textContent = '正在搜索 FIFA Addict…';
  results.replaceChildren();
  try {
    const result = await api(`/api/player-search?q=${encodeURIComponent(query)}`);
    status.textContent = (result.players.length ? `找到 ${result.players.length} 条结果${result.truncated ? '，仅显示前 100 条，请使用更精确的名称' : ''}。请选择对应赛季导入。` : '未找到匹配的球员，请尝试其他名称。') + (result.warning ? ` ${result.warning}` : '');
    for (const player of result.players) {
      const row = document.createElement('article');
      row.className = 'player-row';
      row.innerHTML = `${playerPosition(player.position)}<div class="player-portrait-slot"></div><div class="player-information"><strong><span class="season-icon-slot"></span><button class="player-detail-link" type="button">${escapeHtml(player.name)}</button></strong></div>${playerMetrics(player)}<div class="player-actions"><button class="import-player" type="button">导入详情</button></div>`;
      row.querySelector('.player-detail-link').addEventListener('click', () => openPlayerDetail(player, false));
      row.querySelector('.player-portrait-slot').append(playerPortrait(player, results.childElementCount < 8));
      row.querySelector('.season-icon-slot').replaceWith(seasonDisplay(player.season));
      row.querySelector('.import-player').addEventListener('click', async (event) => {
        const importButton = event.currentTarget;
        importButton.disabled = true;
        try { await importPlayer(player.id); } finally { importButton.disabled = false; }
      });
      results.append(row);
    }
  } catch (error) { status.textContent = error.message; }
  finally { results.scrollTop = 0; button.disabled = false; }
}
function renderRecognition(players) {
  const root = $('#recognition-results');
  root.replaceChildren();
  if (!players.length) { root.textContent = '未识别到球员，请尝试更清晰的截图或手动录入。'; return; }
  const title = document.createElement('h3');
  title.textContent = '识别候选 · 请逐项核对';
  root.append(title);
  for (const player of players) {
    const row = document.createElement('div');
    row.className = 'recognition-row';
    row.innerHTML = `<div class="recognition-meta">识别位置：${escapeHtml(player.position || '未知')} <span>置信度：${escapeHtml(player.confidence || '未知')}</span></div><div class="recognition-fields"><input class="recognized-name" aria-label="球员名称" placeholder="球员名称" value="${escapeHtml(player.name)}"><input class="recognized-season" aria-label="赛季" placeholder="赛季" value="${escapeHtml(player.season)}"><input class="recognized-level" aria-label="强化" placeholder="强化" value="${escapeHtml(player.level)}"></div><div class="recognition-actions"><select aria-label="选择阵容位置"><option value="">选择要写入的位置</option>${allSlots().map((item) => `<option value="${escapeHtml(item.key)}">${escapeHtml(item.key)} · ${escapeHtml(item.name || '空位')}</option>`).join('')}</select><button class="button dark" type="button">确认写入</button></div>`;
    row.querySelector('button').addEventListener('click', async () => {
      const key = row.querySelector('select').value;
      const name = row.querySelector('.recognized-name').value.trim();
      if (!key || !name) return notify('请选择位置并确认球员名称。');
      const target = allSlots().find((item) => item.key === key);
      if (editorIsDirty() && !window.confirm('位置编辑有未保存的修改，写入后将丢失。继续吗？')) return;
      if (target.name && !window.confirm(`将覆盖 ${key} 的 ${target.name}，继续吗？`)) return;
      const candidate = copySquad();
      const updated = allSlots(candidate).find((item) => item.key === key);
      Object.assign(updated, { name, season: row.querySelector('.recognized-season').value.trim(), level: row.querySelector('.recognized-level').value.trim() });
      delete updated.player_id;
      try { await saveSquad(candidate); selectSlot(key); row.querySelector('button').textContent = '已写入'; row.querySelector('button').disabled = true; notify('候选已写入，请关联对应的球员卡。'); } catch (error) { notify(error.message); }
    });
    root.append(row);
  }
}
function appendMarkdownInline(parent, value, depth = 0) {
  if (depth >= 4) {
    parent.append(document.createTextNode(value));
    return;
  }
  const tokens = /(`[^`\n]+`|\*\*[^*\n]+\*\*|__[^_\n]+__|\*[^*\n]+\*|\[[^\]\n]+\]\([^\s)]+\))/g;
  let cursor = 0;
  for (const match of value.matchAll(tokens)) {
    parent.append(document.createTextNode(value.slice(cursor, match.index)));
    const token = match[0];
    let element;
    if (token.startsWith('`')) {
      element = document.createElement('code');
      element.textContent = token.slice(1, -1);
    } else if (token.startsWith('[')) {
      const parts = /^\[([^\]]+)\]\(([^\s)]+)\)$/.exec(token);
      try {
        const url = new URL(parts[2]);
        if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Unsupported link');
        element = document.createElement('a');
        element.href = url.href;
        element.target = '_blank';
        element.rel = 'noopener noreferrer';
        appendMarkdownInline(element, parts[1], depth + 1);
      } catch (error) {
        parent.append(document.createTextNode(token));
      }
    } else {
      const strong = token.startsWith('**') || token.startsWith('__');
      element = document.createElement(strong ? 'strong' : 'em');
      appendMarkdownInline(element, token.slice(strong ? 2 : 1, strong ? -2 : -1), depth + 1);
    }
    if (element) parent.append(element);
    cursor = match.index + token.length;
  }
  parent.append(document.createTextNode(value.slice(cursor)));
}
function markdownCells(line) {
  return line.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((cell) => cell.trim().replace(/\\\|/g, '|'));
}
function renderMarkdown(value) {
  const root = document.createElement('div');
  root.className = 'markdown-content';
  const lines = value.replace(/\r\n?/g, '\n').split('\n');
  const isTableDivider = (line) => line && line.includes('|') && markdownCells(line).every((cell) => /^:?-{3,}:?$/.test(cell));
  const isBlock = (line, next) => /^\s*(?:#{1,6}\s|```|>|[-+*]\s|\d+[.)]\s)/.test(line) || /^\s*(?:-{3,}|\*{3,})\s*$/.test(line) || (line.includes('|') && isTableDivider(next));
  for (let index = 0; index < lines.length;) {
    const line = lines[index];
    if (!line.trim()) { index++; continue; }
    if (/^\s*```/.test(line)) {
      const codeLines = [];
      index++;
      while (index < lines.length && !/^\s*```\s*$/.test(lines[index])) codeLines.push(lines[index++]);
      if (index < lines.length) index++;
      const pre = document.createElement('pre');
      const code = document.createElement('code');
      code.textContent = codeLines.join('\n');
      pre.append(code);
      root.append(pre);
      continue;
    }
    const heading = /^\s*(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);
    if (heading) {
      const element = document.createElement(`h${heading[1].length}`);
      appendMarkdownInline(element, heading[2]);
      root.append(element);
      index++;
      continue;
    }
    if (/^\s*(?:-{3,}|\*{3,})\s*$/.test(line)) {
      root.append(document.createElement('hr'));
      index++;
      continue;
    }
    if (line.includes('|') && isTableDivider(lines[index + 1])) {
      const wrapper = document.createElement('div');
      wrapper.className = 'markdown-table';
      const table = document.createElement('table');
      const head = document.createElement('thead');
      const body = document.createElement('tbody');
      const addRow = (target, row, tag) => {
        const tr = document.createElement('tr');
        for (const cell of markdownCells(row)) {
          const item = document.createElement(tag);
          appendMarkdownInline(item, cell);
          tr.append(item);
        }
        target.append(tr);
      };
      addRow(head, line, 'th');
      index += 2;
      while (index < lines.length && lines[index].trim() && lines[index].includes('|')) addRow(body, lines[index++], 'td');
      table.append(head, body);
      wrapper.append(table);
      root.append(wrapper);
      continue;
    }
    const listItem = /^\s*(?:([-+*])|(\d+)[.)])\s+(.+)$/.exec(line);
    if (listItem) {
      const ordered = Boolean(listItem[2]);
      const list = document.createElement(ordered ? 'ol' : 'ul');
      if (ordered) list.start = Number(listItem[2]);
      while (index < lines.length) {
        const item = /^\s*(?:([-+*])|(\d+)[.)])\s+(.+)$/.exec(lines[index]);
        if (!item || Boolean(item[2]) !== ordered) break;
        const element = document.createElement('li');
        appendMarkdownInline(element, item[3]);
        list.append(element);
        index++;
      }
      root.append(list);
      continue;
    }
    if (/^\s*>/.test(line)) {
      const quote = [];
      while (index < lines.length && /^\s*>/.test(lines[index])) quote.push(lines[index++].replace(/^\s*>\s?/, ''));
      const element = document.createElement('blockquote');
      appendMarkdownInline(element, quote.join('\n'));
      root.append(element);
      continue;
    }
    const paragraph = [line];
    index++;
    while (index < lines.length && lines[index].trim() && !isBlock(lines[index], lines[index + 1])) paragraph.push(lines[index++]);
    const element = document.createElement('p');
    appendMarkdownInline(element, paragraph.join('\n'));
    root.append(element);
  }
  return root;
}
function renderUsage(usage, mode) {
  if (!usage || !Array.isArray(usage.calls)) return null;
  const details = document.createElement('details');
  details.className = 'chat-usage';
  const summary = document.createElement('summary');
  summary.textContent = `本轮用量 · ${usage.calls.length} 次请求尝试`;
  details.append(summary);
  const line = (text) => {
    const element = document.createElement('div');
    element.textContent = text;
    details.append(element);
  };
  const date = (value) => Number.isFinite(value) && !Number.isNaN(new Date(value).getTime()) ? new Date(value).toLocaleString('zh-CN') : '未知';
  const value = (number) => Number.isSafeInteger(number) && number >= 0 ? number.toLocaleString('zh-CN') : '未返回';
  line(`发起时间：${date(usage.started_at)} · 来源：${mode || '未知'}`);
  if (!usage.calls.length) line('未发出模型请求；模型名称和 token 用量不可用。');
  if (usage.calls.length) {
    const total = (field) => {
      const known = usage.calls.map((call) => call[field]).filter((number) => Number.isSafeInteger(number) && number >= 0);
      if (!known.length) return '未返回';
      const sum = known.reduce((result, number) => result + number, 0);
      return Number.isSafeInteger(sum) ? `${sum.toLocaleString('zh-CN')}${known.length < usage.calls.length ? '（部分）' : ''}` : '超出显示范围';
    };
    line(`本轮合计：输入 ${total('input_tokens')} · 输出 ${total('output_tokens')} · 总计 ${total('total_tokens')} · 缓存命中 ${total('cache_hit_tokens')} · 缓存未命中 ${total('cache_miss_tokens')}`);
  }
  usage.calls.forEach((call, index) => {
    const status = call.status === 'responded' ? '已收到响应' : call.status === 'unavailable' ? '未收到可用响应' : '等待或未完成';
    line(`请求 ${index + 1}：${date(call.started_at)} · 模型：${call.model || '未知'} · ${status}`);
    line(`输入 ${value(call.input_tokens)} · 输出 ${value(call.output_tokens)} · 总计 ${value(call.total_tokens)} · 缓存命中 ${value(call.cache_hit_tokens)} · 缓存未命中 ${value(call.cache_miss_tokens)}`);
  });
  if (usage.calls.length) line('仅显示服务实际返回的用量；未返回不等于零，费用以服务商账单为准。');
  return details;
}

function appendMessage(role, content, status, usage, mode) {
  const intro = $('.coach-intro');
  if (intro) intro.hidden = true;
  const node = document.createElement('div');
  node.className = `chat-message ${role}`;
  const label = document.createElement('small');
  label.textContent = role === 'user' ? (status === 'failed' ? 'YOU · 未完成' : 'YOU') : '战术助手';
  node.append(label);
  if (role === 'assistant') {
    const bubble = document.createElement('div');
    bubble.className = 'chat-bubble';
    const copy = document.createElement('button');
    copy.type = 'button';
    copy.className = 'chat-copy';
    copy.textContent = '复制';
    copy.setAttribute('aria-label', '复制此条回复的原始文本');
    copy.addEventListener('click', async () => {
      try {
        if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
        await navigator.clipboard.writeText(content);
        notify('回复已复制。');
      } catch (error) { notify('复制失败，请手动选择并复制回复。'); }
    });
    bubble.append(copy, renderMarkdown(content));
    node.append(bubble);
  } else {
    const text = document.createElement('p');
    text.textContent = content;
    node.append(text);
    if (role === 'user') {
      const usageDetails = renderUsage(usage, mode);
      if (usageDetails) node.append(usageDetails);
    }
  }
  $('#chat-area').insertBefore(node, $('#chat-waiting'));
  $('#chat-area').scrollTop = $('#chat-area').scrollHeight;
}
let chatPollTimer;
let chatCallActive = false;
let chatRequestSerial = 0;
let chatCanStop = false;
let chatStopping = false;
let chatChangingMode = false;
function updateConversationControls() {
  const active = Boolean(state.conversation);
  $('#conversation-title').textContent = state.conversation?.title || '选择或新建对话';
  $('#conversation-rename').disabled = !active || state.busy || chatChangingMode;
  $('#conversation-delete').disabled = !active || state.busy || chatChangingMode;
  $('#conversation-new').disabled = state.busy || chatChangingMode;
  const sendButton = $('#chat-send');
  sendButton.type = state.busy ? 'button' : 'submit';
  sendButton.textContent = state.busy ? '■' : '↑';
  sendButton.classList.toggle('stopping', state.busy);
  sendButton.setAttribute('aria-label', state.busy ? '停止思考' : '发送');
  sendButton.title = state.busy ? '停止思考' : '发送';
  sendButton.disabled = !active || chatChangingMode || (state.busy && (!chatCanStop || chatStopping));
  $('#chat-waiting').hidden = !state.busy;
  renderModel();
}
function renderConversation() {
  $('#chat-area').querySelectorAll('.chat-message').forEach((node) => node.remove());
  const messages = state.conversation?.messages || [];
  $('.coach-intro').hidden = Boolean(messages.length);
  for (const item of messages) appendMessage(item.role, item.content, item.status, item.usage, item.mode);
  updateConversationControls();
  $('#chat-area').scrollTop = $('#chat-area').scrollHeight;
}
async function refreshConversationList() {
  const result = await api('/api/conversations');
  const list = $('#conversation-list');
  list.replaceChildren();
  for (const conversation of result.conversations) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'conversation-item';
    button.setAttribute('aria-current', String(conversation.id === state.conversation?.id));
    button.disabled = state.busy;
    button.title = conversation.title;
    button.append(document.createTextNode(conversation.title));
    const time = document.createElement('span');
    time.textContent = `${new Date(conversation.updated_at).toLocaleString('zh-CN')}${conversation.pending ? ' · 等待回复' : ''}`;
    button.append(time);
    button.addEventListener('click', () => selectConversation(conversation.id).catch((error) => notify(error.message)));
    list.append(button);
  }
  return result.conversations;
}
function discardChatDraft() {
  return !$('#chat-input').value.trim() || window.confirm('切换对话将清除当前未发送的输入，继续吗？');
}
function pollConversation(delay = 1500) {
  clearTimeout(chatPollTimer);
  if (!state.conversation || !state.busy) return;
  const identifier = state.conversation.id;
  chatPollTimer = setTimeout(async () => {
    try {
      const result = await api(`/api/conversation?id=${encodeURIComponent(identifier)}`);
      if (state.conversation?.id !== identifier || !state.busy) return;
      if (result.conversation.pending || !chatCallActive) {
        state.conversation = result.conversation;
        chatCanStop = result.conversation.pending;
        state.busy = result.conversation.pending;
        renderConversation();
        if (!state.busy) await refreshConversationList();
      }
    } catch (error) { notify('无法检查对话状态，请检查本地服务。'); }
    if (state.busy) pollConversation();
  }, delay);
}
async function selectConversation(identifier) {
  if (state.busy || chatChangingMode || identifier === state.conversation?.id || !discardChatDraft()) return;
  const result = await api(`/api/conversation?id=${encodeURIComponent(identifier)}`);
  state.conversation = result.conversation;
  $('#chat-input').value = '';
  state.busy = result.conversation.pending;
  chatCanStop = result.conversation.pending;
  renderConversation();
  await refreshConversationList();
  pollConversation();
}
async function newConversation() {
  if (state.busy || chatChangingMode || !discardChatDraft()) return;
  const result = await post('/api/conversation/create', {});
  state.conversation = result.conversation;
  $('#chat-input').value = '';
  renderConversation();
  await refreshConversationList();
  $('#chat-input').focus();
}
async function openCoach() {
  if (state.session && state.session.local === false) {
    openCoachInline();
    return;
  }
  await post('/api/coach-window', {});
}
function openCoachInline() {
  document.body.classList.add('coach-inline');
  $('#coach-dialog').hidden = false;
  $('#coach-inline-close').hidden = false;
  initializeCoach().catch((error) => notify(error.message));
}
function closeCoachInline() {
  document.body.classList.remove('coach-inline');
  $('#coach-dialog').hidden = true;
  $('#coach-inline-close').hidden = true;
}
async function initializeCoach() {
  const list = await refreshConversationList();
  if (!state.conversation) {
    if (list.length) await selectConversation(list[0].id);
    else await newConversation();
  }
}
async function sendChat(message) {
  if (state.busy || chatChangingMode || !state.conversation || !message.trim()) return;
  const clean = message.trim();
  const identifier = state.conversation.id;
  const requestWebSearch = state.mode === 'deepseek' && state.config?.deepseek?.web_search === true && webSearchEnabled;
  const serial = ++chatRequestSerial;
  state.busy = true;
  chatCallActive = true;
  chatCanStop = false;
  appendMessage('user', clean);
  $('#chat-input').value = '';
  updateConversationControls();
  $('#chat-area').scrollTop = $('#chat-area').scrollHeight;
  pollConversation(250);
  try {
    let chatSalaryCap = null;
    try {
      if (localStorage.getItem(salaryCapStorageKey) === salaryCapVersion) chatSalaryCap = salaryCap;
    } catch (error) {
      chatSalaryCap = null;
    }
    const result = await post('/api/conversation/chat', { id: identifier, message: clean, mode: state.mode, salary_cap: chatSalaryCap, web_search: requestWebSearch });
    if (serial !== chatRequestSerial) return;
    state.conversation = result.conversation;
    state.busy = false;
    if (result.failed && !$('#chat-input').value) $('#chat-input').value = clean;
    renderConversation();
    if (result.web_info) showWebInfo(result.web_info);
    await refreshConversationList().catch((error) => notify(error.message));
  } catch (error) {
    if (serial !== chatRequestSerial) return;
    chatCallActive = false;
    if (!$('#chat-input').value) $('#chat-input').value = clean;
    try {
      const result = await api(`/api/conversation?id=${encodeURIComponent(identifier)}`);
      state.conversation = result.conversation;
      state.busy = result.conversation.pending;
      chatCanStop = result.conversation.pending;
      renderConversation();
      if (state.busy) pollConversation();
      else appendMessage('error', error.message);
      await refreshConversationList();
    } catch (refreshError) {
      state.busy = false;
      updateConversationControls();
      appendMessage('error', `${error.message} 无法确认是否保存，请检查服务并重新打开对话。`);
    }
  } finally {
    if (serial === chatRequestSerial) {
      chatCallActive = false;
      if (!state.busy) clearTimeout(chatPollTimer);
      updateConversationControls();
    }
  }
}
function showWebInfo(info) {
  const bubble = [...$('#chat-area').querySelectorAll('.chat-message.assistant .chat-bubble')].at(-1);
  if (!bubble) return;
  const container = document.createElement('div');
  container.className = 'web-citations';
  const status = document.createElement('strong');
  status.textContent = info.failed ? '联网调用有失败，结果可能不完整。' : info.completed ? '本轮使用了联网工具。' : '本轮未发生联网搜索或链接读取。';
  container.append(status);
  if (info.citations?.length) {
    for (const citation of info.citations) {
      const link = document.createElement('a');
      link.href = citation.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = citation.title || citation.url;
      const excerpt = document.createElement('span');
      excerpt.textContent = `对应回答：${citation.excerpt}`;
      container.append(link, excerpt);
    }
  } else if (info.completed) {
    const note = document.createElement('span');
    note.textContent = '服务未返回可展示的引用。';
    container.append(note);
  }
  const note = document.createElement('span');
  note.textContent = '联网状态和引用仅临时显示，刷新或切换对话后不保留。';
  container.append(note);
  bubble.append(container);
}
function renderModel() {
  const local = state.mode === 'local';
  const provider = { openai: 'OpenAI', deepseek: 'DeepSeek', online: '所配置的在线服务' }[state.mode];
  const config = state.config?.[state.mode];
  $('#model-mode').value = state.mode;
  $('#model-mode').disabled = state.busy || state.recognizing || chatChangingMode;
  const webSupported = state.mode === 'deepseek' && state.config?.deepseek?.web_search === true;
  $('#web-search').disabled = !webSupported || chatChangingMode;
  $('#web-search').checked = webSupported && webSearchEnabled;
  $('#web-search-state').textContent = !state.config ? '检查模型中' : webSupported ? (webSearchEnabled ? '开启' : '关闭') : '当前模型不支持联网搜索';
  $('#web-search-warning').hidden = !(webSupported && webSearchEnabled);
  $('#model-status').textContent = !config ? '检查配置中' : config.chat ? (local ? '本地已配置 · 未验证' : '在线已配置 · 未验证') : '模型未配置';
  $('#model-status').classList.toggle('configured', Boolean(config?.chat));
  $('#model-hint').textContent = local ? '连接本机 Ollama；如使用 Ollama 云模型，阵容和战术等数据仍可能发送到远程。' : `使用 ${provider}：问题、阵容和战术摘要及主动发送的截图会传给该服务，可能产生费用。` + (config && !config.vision ? ' 视觉模型未配置。' : ' 模型能力和余额需自行确认。');
  $('#chat-privacy').textContent = local ? '问题、对话及已保存的阵容、战术和当前浏览器工资帽、按需查询的本地球员资料及本机知识库命中内容将发送至本机 Ollama；使用云模型时可能传至远程。' : `问题、对话及已保存的阵容、战术和当前浏览器工资帽、按需查询的本地球员资料及本机知识库命中内容将发送给 ${provider}，可能产生额外费用。`;
  $('#vision-privacy').textContent = local ? '当前使用本机 Ollama。点击发送后才会传送截图；使用云模型时可能传至远程。识别结果需要逐项确认。' : `当前使用 ${provider}。点击发送后截图将传给该服务；识别结果需要逐项确认。`;
}
$('#web-search').addEventListener('change', (event) => {
  webSearchEnabled = event.target.checked;
  try {
    localStorage.setItem(webSearchStorageKey, String(webSearchEnabled));
  } catch (error) {
    notify('浏览器存储不可用，联网搜索开关在重启后可能恢复关闭。');
  }
  renderModel();
});
window.addEventListener('storage', (event) => {
  if (event.key === webSearchStorageKey || event.key === null) {
    try { webSearchEnabled = localStorage.getItem(webSearchStorageKey) === 'true'; } catch (error) { webSearchEnabled = false; }
    renderModel();
  }
});
$('#model-mode').addEventListener('change', async (event) => {
  const nextMode = event.target.value;
  if (nextMode === state.mode) return;
  chatChangingMode = true;
  updateConversationControls();
  try {
    if (state.conversation) {
      const result = await post('/api/conversation/reset', { id: state.conversation.id });
      state.conversation = result.conversation;
    }
    state.mode = nextMode;
    try {
      localStorage.setItem(modelStorageKey, state.mode);
      modelStorageAvailable = true;
    } catch (error) {
      modelStorageAvailable = false;
    }
    notify(modelStorageAvailable ? '已切换模型，之前的对话不会作为上下文发送。' : '已切换模型，但浏览器存储不可用，刷新后可能恢复之前的选择。');
  } catch (error) { notify(error.message); }
  finally { chatChangingMode = false; updateConversationControls(); }
});
async function initialize() {
  try {
    const session = await api('/api/session').catch(() => ({ local: true }));
    applySession(session);
    state.squad = await api('/api/squad');
    await reloadPlayers();
    renderEditor();
    renderTeamTactics();
    state.config = await api('/api/config');
    renderModel();
  } catch (error) { notify(error.message); }
}
function applySession(session) {
  state.session = session;
  const remote = session.local === false;
  document.body.classList.toggle('lan-access', remote);
  const badge = $('#lan-badge');
  if (badge) badge.hidden = !remote;
  if (remote) {
    for (const identifier of ['settings-open', 'upload-open']) {
      const node = document.getElementById(identifier);
      if (node) node.hidden = true;
    }
  }
}
$('#save-slot').addEventListener('click', () => saveEditor().catch((error) => notify(error.message)));
$('#clear-slot').addEventListener('click', async () => {
  if (editorIsDirty() && !window.confirm(isSubstitute(slot()) ? '替补席位有未保存的修改，清空球员将丢弃这些修改。继续吗？' : '位置编辑有未保存的修改，清空球员将丢弃这些修改，已保存的个人战术会保留。继续吗？')) return;
  const candidate = copySquad();
  const selected = allSlots(candidate).find((item) => item.key === state.selected);
  Object.assign(selected, { name: '', season: '', level: '' });
  if (isSubstitute(selected)) selected.position = '';
  delete selected.player_id;
  try { await saveSquad(candidate); notify(isSubstitute(selected) ? '替补球员已清空。' : '球员已清空，位置战术保留。'); } catch (error) { notify(error.message); }
});
$('#team-tactics').addEventListener('input', updateTeamTacticsDisplay);
$('#team-tactics').addEventListener('change', updateTeamTacticsDisplay);
document.querySelectorAll('[data-tactic-step]').forEach((button) => {
  button.addEventListener('click', () => {
    const input = document.getElementById(button.dataset.tacticStep);
    if (input.validity.badInput) return;
    const current = input.value === '' ? 1 : Number(input.value) + Number(button.dataset.step);
    input.value = String(Math.max(0, Math.min(100, current)));
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
});
document.querySelectorAll('[data-mentality]').forEach((button) => {
  button.addEventListener('click', () => {
    const input = $('[data-team-tactic="mentality"]');
    input.value = button.dataset.mentality;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
});
$('#team-tactics-open').addEventListener('click', () => {
  if (!state.squad) return notify('阵容尚未加载，请刷新页面后重试。');
  if (state.saving) return notify('正在保存阵容，请稍候。');
  $('#team-tactics-status').textContent = '';
  $('#team-tactics').showModal();
});
function closeTeamTactics() {
  if (state.saving) return;
  if (teamTacticsIsDirty() && !window.confirm('球队战术有未保存的修改，关闭后将丢失。继续吗？')) return;
  renderTeamTactics();
  $('#team-tactics').close();
}
$('#team-tactics-close').addEventListener('click', closeTeamTactics);
$('#team-tactics').addEventListener('cancel', (event) => {
  event.preventDefault();
  closeTeamTactics();
});
$('#save-team-tactics').addEventListener('click', async () => {
  try {
    const tactics = readTeamTactics();
    const candidate = copySquad();
    if ($('#team-tactics-notes').value !== String(candidate.notes || '').replace(/\r\n?/g, '\n')) candidate.notes = $('#team-tactics-notes').value;
    if (Object.keys(tactics).length) candidate.team_tactics = tactics;
    else delete candidate.team_tactics;
    await saveSquad(candidate, false);
    renderTeamTactics();
    $('#team-tactics-status').textContent = '球队战术已保存。';
  } catch (error) { $('#team-tactics-status').textContent = error.message; }
});
$('#reset-team-tactics').addEventListener('click', () => {
  if (teamTacticsIsDirty() && !window.confirm('撤销球队战术中未保存的修改？')) return;
  renderTeamTactics();
});
window.addEventListener('beforeunload', (event) => {
  if (state.squad && (state.saving || editorIsDirty() || teamTacticsIsDirty() || salaryCapIsDirty())) {
    event.preventDefault();
    event.returnValue = '';
  }
});
$('#online-search-form').addEventListener('submit', (event) => { event.preventDefault(); searchOnlinePlayers($('#online-search').value.trim()); });
$('#player-form').addEventListener('submit', (event) => { event.preventDefault(); importPlayer($('#player-url').value); });
$('#choose-player').addEventListener('click', openPlayerPicker);
$('#player-picker-close').addEventListener('click', () => { if (!state.saving) $('#player-picker').close(); });
$('#player-picker').addEventListener('cancel', (event) => { if (state.saving) event.preventDefault(); });
['#player-picker-search', '#player-picker-season', '#player-picker-position', '#player-picker-salary-min', '#player-picker-salary-max'].forEach((selector) => {
  $(selector).addEventListener('input', () => { pickerPage = 1; renderPlayers(); });
});
$('#player-picker-prev').addEventListener('click', () => { pickerPage -= 1; renderPlayers(); });
$('#player-picker-next').addEventListener('click', () => { pickerPage += 1; renderPlayers(); });
const capture = { image: null, crop: null, start: null, generation: 0, stream: null, loading: false };

function resetCapture() {
  capture.generation += 1;
  if (capture.stream) capture.stream.getTracks().forEach((track) => track.stop());
  capture.stream = null;
  capture.loading = false;
  capture.image = null;
  capture.crop = null;
  capture.start = null;
  $('#capture-preview').hidden = true;
  $('#capture-canvas').width = 0;
  $('#capture-canvas').height = 0;
}
function drawCapture() {
  const canvas = $('#capture-canvas');
  const context = canvas.getContext('2d');
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.drawImage(capture.image, 0, 0, canvas.width, canvas.height);
  if (capture.crop) {
    const { x, y, width, height } = capture.crop;
    context.fillStyle = 'rgba(0, 0, 0, 0.4)';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(capture.image, x * capture.image.width, y * capture.image.height, width * capture.image.width, height * capture.image.height, x * canvas.width, y * canvas.height, width * canvas.width, height * canvas.height);
    context.strokeStyle = '#d5e99d';
    context.lineWidth = 3;
    context.strokeRect(x * canvas.width, y * canvas.height, width * canvas.width, height * canvas.height);
  }
  $('#crop-status').textContent = capture.crop ? '已选择区域，仅发送选中的内容' : '当前使用完整截图';
}
function capturePoint(event) {
  const bounds = $('#capture-canvas').getBoundingClientRect();
  return { x: Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width)), y: Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height)) };
}
function selectedImage() {
  const region = capture.crop || { x: 0, y: 0, width: 1, height: 1 };
  const source = capture.image;
  const x = Math.round(region.x * source.width);
  const y = Math.round(region.y * source.height);
  const width = Math.min(source.width - x, Math.max(1, Math.round(region.width * source.width)));
  const height = Math.min(source.height - y, Math.max(1, Math.round(region.height * source.height)));
  const canvas = document.createElement('canvas');
  let scale = 1;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    canvas.getContext('2d').drawImage(source, x, y, width, height, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.92, 0.8, 0.65, 0.5]) {
      const data = canvas.toDataURL('image/jpeg', quality);
      if (data.length < 5592000) return data;
    }
    scale *= 0.75;
  }
  throw new Error('截图过大，请重新选择较小的区域。');
}
function showCapture(image, name) {
  capture.image = image;
  capture.crop = null;
  capture.start = null;
  $('#image-input').value = '';
  $('#image-name').textContent = name;
  $('#recognition-results').replaceChildren();
  const canvas = $('#capture-canvas');
  const scale = Math.min(1, 1200 / image.width);
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  $('#capture-preview').hidden = false;
  drawCapture();
}
async function captureScreen() {
  if (!navigator.mediaDevices?.getDisplayMedia) return notify('当前浏览器不支持桌面截图，请使用 Chrome 或 Edge 打开本地页面。');
  const generation = ++capture.generation;
  if (capture.loading) $('#image-name').textContent = '';
  capture.loading = false;
  const button = $('#capture-screen');
  let stream;
  button.disabled = true;
  try {
    stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
    if (!$('#upload-dialog').open || generation !== capture.generation) return;
    capture.stream = stream;
    const video = document.createElement('video');
    video.muted = true;
    video.srcObject = stream;
    await video.play();
    if (!$('#upload-dialog').open || generation !== capture.generation) return;
    if (!video.videoWidth || !video.videoHeight) throw new Error('没有获取到画面，请重试或选择其他窗口。');
    const image = document.createElement('canvas');
    image.width = video.videoWidth;
    image.height = video.videoHeight;
    image.getContext('2d').drawImage(video, 0, 0);
    showCapture(image, '已截取桌面画面');
  } catch (error) {
    if (generation === capture.generation) notify(error.name === 'NotAllowedError' ? '已取消截图或未授予屏幕共享权限。' : (error.message || '截图失败，请尝试选择其他窗口。'));
  } finally {
    if (stream) stream.getTracks().forEach((track) => track.stop());
    if (capture.stream === stream) capture.stream = null;
    button.disabled = false;
  }
}
$('#upload-open').addEventListener('click', () => $('#upload-dialog').showModal());
$('#upload-close').addEventListener('click', () => $('#upload-dialog').close());
$('#upload-dialog').addEventListener('close', () => {
  resetCapture();
  $('#image-input').value = '';
  $('#image-name').textContent = '';
  $('#recognition-results').replaceChildren();
});
$('#capture-screen').addEventListener('click', captureScreen);
document.addEventListener('paste', (event) => {
  const items = Array.from(event.clipboardData?.items || []);
  const target = event.target;
  const editable = target instanceof Element && (target.matches('input, textarea') || target.isContentEditable);
  if (editable && items.some((item) => item.kind === 'string' && item.type === 'text/plain')) return;
  const imageItem = items.find((item) => item.kind === 'file' && item.type.startsWith('image/'));
  if (!imageItem || (document.querySelector('dialog[open]') && !$('#upload-dialog').open)) return;
  event.preventDefault();
  if (state.recognizing) return notify('截图识别进行中，请稍后粘贴。');
  const file = imageItem.getAsFile();
  if (!file || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) return notify('仅支持粘贴 PNG、JPEG 或 WebP 截图。');
  if (!file.size || file.size > 20 * 1024 * 1024) return notify('粘贴的截图为空或超过 20 MB。');
  if (!$('#upload-dialog').open) $('#upload-dialog').showModal();
  resetCapture();
  const generation = capture.generation;
  capture.loading = true;
  $('#image-input').value = '';
  $('#image-name').textContent = '正在读取粘贴的截图…';
  $('#recognition-results').replaceChildren();
  const reader = new FileReader();
  reader.onload = () => {
    if (generation !== capture.generation || !$('#upload-dialog').open) return;
    const image = new Image();
    image.onload = () => {
      if (generation !== capture.generation || !$('#upload-dialog').open) return;
      capture.loading = false;
      if (!image.width || !image.height || image.width * image.height > 40000000) {
        $('#image-name').textContent = '';
        return notify('截图尺寸无效或超过 4000 万像素，请缩小后重试。');
      }
      showCapture(image, '已粘贴截图，请预览后手动发送');
    };
    image.onerror = () => {
      if (generation !== capture.generation) return;
      capture.loading = false;
      $('#image-name').textContent = '';
      notify('粘贴的截图无法解码，请重试。');
    };
    image.src = reader.result;
  };
  reader.onerror = () => {
    if (generation !== capture.generation) return;
    capture.loading = false;
    $('#image-name').textContent = '';
    notify('无法读取粘贴的截图，请重试。');
  };
  reader.readAsDataURL(file);
});
$('#reset-crop').addEventListener('click', () => { capture.crop = null; drawCapture(); });
$('#capture-canvas').addEventListener('pointerdown', (event) => {
  if (!capture.image) return;
  event.preventDefault();
  event.currentTarget.setPointerCapture(event.pointerId);
  capture.start = capturePoint(event);
  capture.crop = null;
  drawCapture();
});
$('#capture-canvas').addEventListener('pointermove', (event) => {
  if (!capture.start) return;
  const point = capturePoint(event);
  const x = Math.min(capture.start.x, point.x);
  const y = Math.min(capture.start.y, point.y);
  const width = Math.abs(point.x - capture.start.x);
  const height = Math.abs(point.y - capture.start.y);
  capture.crop = width > 0.005 && height > 0.005 ? { x, y, width, height } : null;
  drawCapture();
});
$('#capture-canvas').addEventListener('pointerup', () => { capture.start = null; });
$('#capture-canvas').addEventListener('pointercancel', () => { capture.start = null; capture.crop = null; drawCapture(); });
$('#image-input').addEventListener('change', () => {
  const file = $('#image-input').files[0];
  if (!file) return;
  if (file.size > 4 * 1024 * 1024) { $('#image-input').value = ''; return notify('截图不能超过 4 MB。'); }
  resetCapture();
  $('#image-name').textContent = file.name;
  $('#recognition-results').replaceChildren();
});
$('#recognize').addEventListener('click', async () => {
  if (capture.loading) return notify('截图正在读取，请稍候。');
  const file = $('#image-input').files[0];
  if (!file && !capture.image) return notify('请先截取、粘贴或选择截图。');
  const button = $('#recognize');
  const generation = capture.generation;
  state.recognizing = true;
  renderModel();
  button.disabled = true;
  $('#capture-screen').disabled = true;
  $('#image-input').disabled = true;
  button.textContent = '识别中，请稍候…';
  try {
    const image = capture.image ? selectedImage() : await new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = reject; reader.readAsDataURL(file); });
    const result = await post('/api/vision', { image, mode: state.mode });
    if ($('#upload-dialog').open && generation === capture.generation) renderRecognition(result.players);
  } catch (error) { notify(error.message || '读取图片失败。'); }
  finally { state.recognizing = false; button.disabled = false; $('#capture-screen').disabled = false; $('#image-input').disabled = false; button.textContent = '发送截图并识别 ↗'; renderModel(); }
});
for (const link of document.querySelectorAll('a[href="#coach"]')) link.addEventListener('click', (event) => { event.preventDefault(); openCoach().catch((error) => notify(error.message)); });
$('#mobile-coach').addEventListener('click', () => openCoach().catch((error) => notify(error.message)));
$('#coach-inline-close').addEventListener('click', closeCoachInline);
$('#conversation-new').addEventListener('click', () => newConversation().catch((error) => notify(error.message)));
$('#conversation-rename').addEventListener('click', async () => {
  if (!state.conversation || state.busy || chatChangingMode) return;
  const title = window.prompt('输入对话名称（最多 80 字）：', state.conversation.title);
  if (title === null) return;
  try {
    const result = await post('/api/conversation/rename', { id: state.conversation.id, title });
    state.conversation = result.conversation;
    updateConversationControls();
    await refreshConversationList();
  } catch (error) { notify(error.message); }
});
$('#conversation-delete').addEventListener('click', async () => {
  if (!state.conversation || state.busy || chatChangingMode || !window.confirm('删除此对话及其所有本机记录？此操作无法撤销。') || !discardChatDraft()) return;
  try {
    await post('/api/conversation/delete', { id: state.conversation.id });
    state.conversation = null;
    $('#chat-input').value = '';
    renderConversation();
    const list = await refreshConversationList();
    if (list.length) await selectConversation(list[0].id);
    else await newConversation();
  } catch (error) { notify(error.message); }
});
$('#chat-send').addEventListener('click', async () => {
  if (!state.conversation || !state.busy || !chatCanStop || chatStopping || !window.confirm('停止等待后，服务商可能仍在处理或计费，迟到的回复不会保存。继续吗？')) return;
  const pending = state.conversation.messages.at(-1);
  const pendingIndex = state.conversation.messages.length - 1;
  chatStopping = true;
  updateConversationControls();
  try {
    const result = await post('/api/conversation/stop', { id: state.conversation.id });
    chatRequestSerial += 1;
    chatCallActive = false;
    state.conversation = result.conversation;
    state.busy = false;
    chatCanStop = false;
    clearTimeout(chatPollTimer);
    const stopped = result.conversation.messages[pendingIndex];
    if (pending?.role === 'user' && pending.status === 'pending' && stopped?.content === pending.content && stopped.status === 'failed' && !$('#chat-input').value) $('#chat-input').value = pending.content;
    renderConversation();
    await refreshConversationList();
  } catch (error) { notify(error.message); }
  finally { chatStopping = false; updateConversationControls(); }
});
$('#chat-input').addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' || event.shiftKey || event.ctrlKey || event.altKey || event.metaKey || event.isComposing || event.keyCode === 229) return;
  event.preventDefault();
  if (!event.repeat) $('#chat-form').requestSubmit();
});
$('#chat-form').addEventListener('submit', (event) => { event.preventDefault(); sendChat($('#chat-input').value); });
$('.prompt-chips').addEventListener('click', (event) => { const button = event.target.closest('button'); if (button) sendChat(button.dataset.prompt); });

async function refreshSettings() {
  await refreshLan().catch((error) => { $('#lan-status').textContent = error.message; });
  const [keys, config] = await Promise.all([api('/api/secrets'), api('/api/config')]);
  for (const provider of ['openai', 'deepseek']) {
    const info = keys[provider];
    const label = info.local ? (info.environment ? '本机已设置 · 环境变量备用' : '本机已设置') : (info.environment ? '使用环境变量' : '未设置');
    $(`#${provider}-key-status`).textContent = label;
    $(`.key-form[data-provider="${provider}"] .key-delete`).disabled = !info.local;
  }
  state.config = config;
  renderModel();
  try {
    renderSyncStatus(await api('/api/sync'));
    $('#sync-export').disabled = false;
  } catch (error) {
    $('#sync-status').textContent = error.message;
    $('#sync-import').disabled = true;
    $('#sync-export').disabled = true;
  }
}
async function refreshLan() {
  if (!state.session || state.session.local === false) return;
  const info = await api('/api/lan');
  state.lan = info;
  const status = $('#lan-status');
  if (info.enabled) {
    status.textContent = info.pin_set ? `运行中：${info.address}` : `运行中：${info.address}（尚未设置口令，手机无法登录）`;
  } else if (info.error) {
    status.textContent = `未能启用：${info.error}`;
  } else {
    status.textContent = info.pin_set ? '未启用，口令已设置。' : '未启用，请先设置 6 位口令。';
  }
  const toggle = $('#lan-toggle');
  toggle.textContent = info.enabled ? '停用' : '启用';
  toggle.disabled = false;
}
$('#lan-pin-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const input = $('#lan-pin');
  const button = event.target.querySelector('button[type="submit"]');
  button.disabled = true;
  try {
    await post('/api/lan/pin', { pin: input.value.trim() });
    input.value = '';
    await refreshLan();
    notify('访问口令已保存，已登录的手机需要重新输入。');
  } catch (error) { notify(error.message); }
  finally { button.disabled = false; }
});
$('#lan-toggle').addEventListener('click', async () => {
  const button = $('#lan-toggle');
  const enabled = state.lan?.enabled === true;
  button.disabled = true;
  try {
    if (!enabled && !state.lan?.pin_set) throw new Error('请先设置 6 位访问口令。');
    state.lan = await post('/api/lan', { action: enabled ? 'disable' : 'enable' });
    await refreshLan();
    notify(enabled ? '局域网访问已停用。' : `局域网访问已启用：${state.lan.address}。若手机无法打开，请检查 Windows 防火墙是否允许专用网络。`);
  } catch (error) { notify(error.message); await refreshLan().catch(() => {}); }
  finally { button.disabled = false; }
});
function renderSyncStatus(info) {
  const file = !info.exists ? '尚无同步文件' : info.file_changed ? '同步文件有尚未导入的变化' : '同步文件与上次同步一致';
  const data = !info.has_baseline ? '本机尚未建立同步基线' : info.data_changed ? '本机数据有未导出的变化' : '本机数据与上次同步一致';
  $('#sync-status').textContent = `${file}；${data}。`;
  $('#sync-import').disabled = !info.exists;
}
$('#settings-open').addEventListener('click', () => {
  $('#settings-dialog').showModal();
  refreshSettings().catch((error) => notify(error.message));
});
$('#settings-close').addEventListener('click', () => $('#settings-dialog').close());
$('#settings-dialog').addEventListener('close', () => document.querySelectorAll('.key-form').forEach((form) => form.reset()));
for (const form of document.querySelectorAll('.key-form')) {
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      await post('/api/secrets', { provider: form.dataset.provider, action: 'save', key: form.elements.key.value });
      form.reset();
      await refreshSettings();
      notify('本机密钥已加密保存，下一次请求立即生效。');
    } catch (error) { form.reset(); notify(error.message); }
    finally { button.disabled = false; }
  });
  form.querySelector('.key-delete').addEventListener('click', async (event) => {
    if (!window.confirm('删除此设备的本机密钥？若启动时配置了环境变量，将继续使用环境变量中的密钥。')) return;
    event.currentTarget.disabled = true;
    try {
      const result = await post('/api/secrets', { provider: form.dataset.provider, action: 'delete' });
      form.reset();
      await refreshSettings();
      notify(result.environment ? '本机密钥已删除；环境变量中的密钥仍然生效。' : '本机密钥已删除。');
    } catch (error) { notify(error.message); await refreshSettings().catch(() => {}); }
  });
}
async function runSync(action) {
  if (!state.squad) return notify('阵容尚未加载，请刷新页面后重试。');
  if (state.busy || chatChangingMode || state.recognizing || state.saving) return notify('请等待对话、截图识别或保存完成后再同步。');
  if (editorIsDirty() || teamTacticsIsDirty()) return notify('请先保存或撤销位置及球队战术中的修改，再进行同步。');
  const importButton = $('#sync-import');
  const exportButton = $('#sync-export');
  importButton.disabled = true;
  exportButton.disabled = true;
  try {
    const info = await api('/api/sync');
    let allowLegacyTactics = false;
    let allowLegacySubstitutes = false;
    let allowLegacyPositionOvrs = false;
    if (action === 'import') {
      if (!info.exists) throw new Error('没有同步文件，请先从 Git 拉取。');
      const warning = info.data_changed ? '本机阵容或球员可能有未导出的修改。' : '';
      if (!window.confirm(`${warning}导入将替换本机已保存的阵容和球员缓存，密钥不会改变。继续吗？`)) return;
      if (info.legacy_tactics_conflict) {
        allowLegacyTactics = window.confirm('旧版同步文件没有个人或球队战术。导入将清除本机已保存的战术；个人战术编辑器会显示默认选项，球队战术变为未设置。确认继续吗？');
        if (!allowLegacyTactics) return;
      }
      if (info.legacy_substitutes_conflict) {
        allowLegacySubstitutes = window.confirm('旧版同步文件没有替补席位。导入将清空本机已保存的替补球员，确认继续吗？');
        if (!allowLegacySubstitutes) return;
      }
      if (info.legacy_position_ovrs_conflict) {
        allowLegacyPositionOvrs = window.confirm('旧版同步文件没有位置总评。导入将清除本机已缓存的位置总评，需重新刷新球员。确认继续吗？');
        if (!allowLegacyPositionOvrs) return;
      }
    }
    let force = false;
    if (action === 'export' && info.file_changed) {
      force = window.confirm('同步文件有尚未导入的变更。导出将覆盖该文件，建议先导入或备份。仍要覆盖吗？');
      if (!force) return;
    }
    await post(`/api/sync/${action}`, { file_hash: info.file_hash, data_hash: info.data_hash, force, allow_legacy_tactics: allowLegacyTactics, allow_legacy_substitutes: allowLegacySubstitutes, allow_legacy_position_ovrs: allowLegacyPositionOvrs });
    if (action === 'import') {
      state.squad = await api('/api/squad');
      await reloadPlayers();
      renderPitch();
      renderEditor();
      renderTeamTactics();
      if (state.conversation) {
        try {
          state.conversation = (await api(`/api/conversation?id=${encodeURIComponent(state.conversation.id)}`)).conversation;
          renderConversation();
        } catch (error) { notify('同步已导入，但无法刷新对话，请重新打开页面。'); }
      }
      notify('同步数据已导入；对话上下文已清空。');
    } else notify('同步数据已导出，请检查文件后自行提交并推送。');
  } catch (error) { notify(error.message); }
  finally { exportButton.disabled = false; await refreshSettings().catch((error) => notify(error.message)); }
}
$('#sync-import').addEventListener('click', () => runSync('import'));
$('#sync-export').addEventListener('click', () => runSync('export'));
window.addEventListener('storage', (event) => {
  if (event.key === modelStorageKey) {
    state.mode = savedModelMode();
    renderModel();
  }
});
renderModel();
if (!modelStorageAvailable) notify('浏览器存储不可用，无法恢复上次的模型选择；当前默认使用 OpenAI。');
initialize();
if (isCoachWindow) initializeCoach().catch((error) => notify(error.message));
