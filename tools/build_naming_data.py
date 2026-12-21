#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""由《通用规范汉字表》公开数据生成 games/naming/data.js。

用法：
    python3 tools/build_naming_data.py

数据来源：https://github.com/ben-hua/general_standard_chinese
授权：Apache License 2.0（见 games/naming/source/LICENSE-APACHE-2.0.txt）
"""

import csv
import gzip
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'games', 'naming', 'source')
OUT = os.path.join(ROOT, 'games', 'naming', 'data.js')
IDIOM_OUT = os.path.join(ROOT, 'games', 'naming', 'idiom-data.js')
POETRY_OUT = os.path.join(ROOT, 'games', 'naming', 'poetry-data.js')
IDIOM_SOURCE = {
    'name': 'chinese-xinhua 成语',
    'repo': 'pwxcoo/chinese-xinhua',
    'url': 'https://github.com/pwxcoo/chinese-xinhua',
    'commit': 'fe6d6c2e8baa82187f4c96bbe042e43f96c05666',
    'license': 'MIT',
    'note': '成语词条来自 chinese-xinhua；取字位置、负面词过滤与释义截断由本项目处理，仅作起名参考。',
}
POETRY_SOURCE = {
    'name': 'chinese-poetry',
    'repo': 'chinese-poetry/chinese-poetry',
    'url': 'https://github.com/chinese-poetry/chinese-poetry',
    'commit': 'b8594f81a89752241442f2ce267d6f66f96704ee',
    'license': 'MIT',
    'note': '诗文原文来自 chinese-poetry；繁体篇目使用 OpenCC TSPhrases/TSCharacters（Apache-2.0）转为简体；仅保留原文、篇名与作者，不含今译与赏析。',
}
# 明显负面、暴力、情色、死亡或疾病相关的字不用于诗文起名搭配。
BAD_POETRY_CHARS = set('死丧哭泣泪血杀屠戮尸坟墓狱刑囚奴盗贼奸淫娼妓赌毒恶邪魔鬼妖灾祸凶悲愁怨恨痛苦疾病伤痛残废孤寡鳏殇战兵戈乱罪骂詈诛斩砍刺殴诈骗贪污贿赂渎')
# 虚词、句末语气词和常见连接词会制造大量无意义搭配。
POETRY_PARTICLES = set('之乎者也矣焉哉兮而其于与及乃则且夫盖故所以被把将未莫勿弗毋不曰')
POETRY_MAX_OCCURRENCES = 3
# 与 engine.js / app.js 的 IDIOM_PATTERNS 顺序保持一致。
IDIOM_PATTERNS = [
    {'key': 'first2', 'label': '首两字', 'indices': [0, 1], 'example': '春暖'},
    {'key': 'last2', 'label': '末两字', 'indices': [2, 3], 'example': '花开'},
    {'key': 'first3', 'label': '首三字', 'indices': [0, 2], 'example': '春花'},
    {'key': 'second4', 'label': '二四字', 'indices': [1, 3], 'example': '暖开'},
    {'key': 'firstLast', 'label': '首尾字', 'indices': [0, 3], 'example': '春开'},
    {'key': 'middle2', 'label': '中两字', 'indices': [1, 2], 'example': '暖花'},
]
# 同一条搭配优先保留更自然的取字位置：首三字 > 二四字 > 首两字 > 末两字 > 首尾字 > 中两字。
IDIOM_PATTERN_PRIORITY = [2, 3, 0, 1, 4, 5]
# 明显负面、情色、暴力或贬损的成语不进入候选；其余条目保留原成语与释义，由用户自行判断。
BAD_IDIOM_WORDS = {
    '劳思逸淫', '明知故犯', '泰山鸿毛', '予智予雄', '断香零玉', '负德背义', '负恩昧良',
    '伯玉知非', '暗送秋波', '巫山云雨', '春梦一场', '一枕黄粱', '南柯一梦', '黄粱美梦',
    '狼心狗肺', '口蜜腹剑', '笑里藏刀', '两面三刀', '同流合污', '助纣为虐', '为虎作伥',
    '丧心病狂', '草菅人命', '偷鸡摸狗', '鼠窃狗盗', '男盗女娼', '卖身投靠', '认贼作父',
    '奴颜婢膝', '卑躬屈膝', '阿谀奉承', '溜须拍马', '趋炎附势', '见利忘义', '背信弃义',
    '忘恩负义', '恩将仇报', '过河拆桥', '落井下石', '幸灾乐祸', '嫁祸于人', '栽赃陷害',
    '颠倒是非', '混淆黑白', '指鹿为马', '自欺欺人', '掩耳盗铃', '画饼充饥', '饮鸩止渴',
    '剜肉补疮', '苟且偷生', '醉生梦死', '纸醉金迷', '灯红酒绿', '花天酒地', '骄奢淫逸',
    '穷奢极欲', '贪得无厌', '利欲熏心', '见钱眼开', '唯利是图', '财迷心窍', '为富不仁',
    '鱼肉乡里', '横行霸道', '耀武扬威', '盛气凌人', '不可一世', '目空一切', '狂妄自大',
    '自吹自擂', '自命不凡', '刚愎自用', '一意孤行', '怙恶不悛', '罪大恶极', '十恶不赦',
    '恶贯满盈', '罄竹难书', '臭名昭著', '声名狼藉', '遗臭万年', '身败名裂', '一败涂地',
    '萎靡不振', '垂头丧气', '心灰意冷', '万念俱灰', '自暴自弃', '自甘堕落', '破罐破摔',
    '苟延残喘', '奄奄一息', '朝不保夕', '危在旦夕', '断子绝孙', '家破人亡', '妻离子散',
    '流离失所', '颠沛流离', '饥寒交迫', '民不聊生', '生灵涂炭', '血流成河', '尸横遍野',
    '惨不忍睹', '惨绝人寰', '灭绝人性', '丧尽天良', '天理难容', '人神共愤', '罪该万死',
    '死有余辜', '男欢女爱', '露水夫妻', '烟花柳巷', '寻花问柳', '拈花惹草', '招蜂引蝶',
}

TAGS = [
    '安宁', '品德', '智慧', '文采', '草木', '山水', '星辰', '光明',
    '美玉', '福泽', '志向', '美好', '温柔', '纯真', '包容', '声音',
    '时光', '坚韧', '快乐', '自然', '希望', '健康', '自由',
]
STRUCTURES = {'左右', '上下', '独体', '半包围', '全包围', '品字'}
GENDERS = {'m', 'f', 'n'}
MAX_STROKES = 15
# 人名中读音稳定的多音字：按约定读音收录，降低被叫错的概率。
NAME_READINGS = {
    '若': 'ruò', '信': 'xìn', '思': 'sī', '知': 'zhī', '语': 'yǔ',
    '淳': 'chún', '通': 'tōng', '雨': 'yǔ', '风': 'fēng', '泽': 'zé',
    '雅': 'yǎ', '倩': 'qiàn', '丽': 'lì', '远': 'yuǎn', '可': 'kě',
    '净': 'jìng', '宁': 'níng',
}

TONE_MAP = {
    'ā': ('a', 1), 'á': ('a', 2), 'ǎ': ('a', 3), 'à': ('a', 4),
    'ē': ('e', 1), 'é': ('e', 2), 'ě': ('e', 3), 'è': ('e', 4),
    'ī': ('i', 1), 'í': ('i', 2), 'ǐ': ('i', 3), 'ì': ('i', 4),
    'ō': ('o', 1), 'ó': ('o', 2), 'ǒ': ('o', 3), 'ò': ('o', 4),
    'ū': ('u', 1), 'ú': ('u', 2), 'ǔ': ('u', 3), 'ù': ('u', 4),
    'ǖ': ('v', 1), 'ǘ': ('v', 2), 'ǚ': ('v', 3), 'ǜ': ('v', 4),
    'ü': ('v', 0),
}


def parse_pinyin(text):
    base = []
    tone = 0
    for ch in text.strip().lower():
        if ch in TONE_MAP:
            base.append(TONE_MAP[ch][0])
            if TONE_MAP[ch][1]:
                tone = TONE_MAP[ch][1]
        else:
            base.append(ch)
    py = ''.join(base).replace('ü', 'v')
    py = re.sub(r'[^a-z]', '', py)
    return py, tone


def clean_wuxing(value):
    text = (value or '').strip()
    if text.upper() in ('', 'NULL', 'NONE', 'N/A', '无'):
        return None
    return text


def parse_readings(items):
    result = []
    seen = set()
    for item in items:
        py, tone = parse_pinyin(item)
        if not py or tone not in (1, 2, 3, 4) or py in seen:
            continue
        seen.add(py)
        result.append({'p': item.strip(), 'py': py, 't': tone})
    return result


def read_csv_rows():
    path = os.path.join(SRC, 'gsc_pinyin_with_tone.csv')
    rows = {}
    with open(path, encoding='utf-8-sig', newline='') as fh:
        for row in csv.DictReader(fh):
            word = (row.get('word') or '').strip()
            if word:
                rows[word] = row
    return rows


def read_levels():
    levels = {}
    for level in (1, 2):
        path = os.path.join(SRC, f'gsc_level_{level}.txt')
        with open(path, encoding='utf-8-sig') as fh:
            for line in fh:
                parts = line.strip().split()
                if len(parts) == 2 and len(parts[1]) == 1:
                    levels[parts[1]] = level
    return levels


def load_json(name):
    with open(os.path.join(SRC, name), encoding='utf-8') as fh:
        return json.load(fh)

def read_engine_extra_chars():
    path = os.path.join(ROOT, 'games', 'naming', 'engine.js')
    with open(path, encoding='utf-8') as fh:
        text = fh.read()
    match = re.search(r"var EXTRA_DEFS = \[(.*?)\];", text, re.S)
    if not match:
        return set()
    return set(re.findall(r"'([\u3400-\u9fff])\|", match.group(1)))


def load_idioms():
    path = os.path.join(SRC, 'idioms.json.gz')
    with gzip.open(path, 'rt', encoding='utf-8') as fh:
        return json.load(fh)


def valid_idiom_pinyin(text, word):
    tokens = str(text or '').strip().split()
    if len(tokens) != len(word):
        return False
    for token in tokens:
        py, tone = parse_pinyin(token)
        if not py or tone not in (1, 2, 3, 4):
            return False
    return True


def build_idiom_dataset(items, allowed_chars, bad_pairs, multi_chars):
    rank = {pattern_index: pos for pos, pattern_index in enumerate(IDIOM_PATTERN_PRIORITY)}
    best = {}
    for item in items:
        word = item.get('word') or ''
        if len(word) != 4 or word in BAD_IDIOM_WORDS:
            continue
        chars = list(word)
        for pattern_index in IDIOM_PATTERN_PRIORITY:
            i, j = IDIOM_PATTERNS[pattern_index]['indices']
            a, b = chars[i], chars[j]
            if a not in allowed_chars or b not in allowed_chars:
                continue
            pair = a + b
            if pair in bad_pairs:
                continue
            current = best.get(pair)
            if current is None or rank[pattern_index] < rank[current[1]]:
                best[pair] = (item, pattern_index)

    idioms = []
    idiom_index = {}
    pairs = []
    for pair, (item, pattern_index) in best.items():
        word = item['word']
        idx = idiom_index.get(word)
        if idx is None:
            pinyin = item.get('pinyin') or ''
            if not any(ch in multi_chars for ch in word) or not valid_idiom_pinyin(pinyin, word):
                pinyin = ''
            explanation = (item.get('explanation') or '').strip()
            if len(explanation) > 64:
                explanation = explanation[:64]
            idx = len(idioms)
            idiom_index[word] = idx
            idioms.append([word, pinyin, explanation])
        pairs.append(f'{pair}:{idx}:{pattern_index}')
    return {
        'version': '1.0.0',
        'source': IDIOM_SOURCE,
        'patterns': IDIOM_PATTERNS,
        'idioms': idioms,
        'pairs': '|'.join(pairs),
    }


def load_poetry():
    path = os.path.join(SRC, 'poetry.json.gz')
    with gzip.open(path, 'rt', encoding='utf-8') as fh:
        return json.load(fh)


def _poetry_clauses(text):
    for clause in re.split(r'[^\u4e00-\u9fff]+', text or ''):
        if len(clause) >= 2:
            yield clause


def build_poetry_dataset(source, allowed_chars, bad_pairs):
    books = [{'id': book['id'], 'name': book['name']} for book in source['books']]
    raw_works = []
    raw_lines = []
    pair_occ = {}
    total_works = 0
    for bi, book in enumerate(source['books']):
        for work in book.get('works') or []:
            total_works += 1
            work_idx = len(raw_works)
            raw_works.append((bi, work.get('title') or '', work.get('author') or ''))
            for para in work.get('paragraphs') or []:
                for clause in _poetry_clauses(para):
                    cand = []
                    for k in range(len(clause) - 1):
                        a, b = clause[k], clause[k + 1]
                        if a == b or a not in allowed_chars or b not in allowed_chars:
                            continue
                        if a in BAD_POETRY_CHARS or b in BAD_POETRY_CHARS:
                            continue
                        if a in POETRY_PARTICLES or b in POETRY_PARTICLES:
                            continue
                        pair = a + b
                        if pair in bad_pairs:
                            continue
                        cand.append((pair, k))
                    if not cand:
                        continue
                    line_idx = len(raw_lines)
                    raw_lines.append((work_idx, clause))
                    for pair, k in cand:
                        occs = pair_occ.setdefault(pair, [])
                        if len(occs) >= POETRY_MAX_OCCURRENCES:
                            continue
                        if occs and occs[-1][0] == line_idx:
                            continue
                        occs.append((line_idx, k))

    used_works = sorted({work_idx for work_idx, _ in raw_lines})
    work_map = {old: new for new, old in enumerate(used_works)}
    works = [[raw_works[old][0], raw_works[old][1], raw_works[old][2]] for old in used_works]
    lines = [[work_map[work_idx], clause] for work_idx, clause in raw_lines]
    pairs = []
    for pair, occs in pair_occ.items():
        for line_idx, pos in occs:
            pairs.append(f'{pair}:{line_idx}:{pos}')
    return {
        'version': '1.0.0',
        'source': POETRY_SOURCE,
        'books': books,
        'works': works,
        'lines': lines,
        'pairs': '|'.join(pairs),
        'stats': {
            'sourceWorks': total_works,
            'sourceLines': sum(len(work.get('paragraphs') or []) for book in source['books'] for work in (book.get('works') or [])),
            'books': len(books),
            'works': len(works),
            'lines': len(lines),
            'pairs': len(pair_occ),
        },
    }


def main():
    rows = read_csv_rows()
    levels = read_levels()
    meta = load_json('chars_meta.json')
    names = load_json('names.json')

    errors = []
    char_set = set()
    chars = []

    for item in meta:
        c = item.get('c', '')
        if not c or len(c) != 1:
            errors.append(f'单字元数据格式错误：{c!r}')
            continue
        if c in char_set:
            errors.append(f'单字重复：{c}')
            continue
        row = rows.get(c)
        if not row:
            errors.append(f'{c} 不在通用规范汉字表中')
            continue
        level = levels.get(c)
        if level not in (1, 2):
            errors.append(f'{c} 不是一、二级字（实际：{level}）')
            continue
        raw_readings = [x.strip() for x in (row.get('pinyin') or '').split(',') if x.strip()]
        parsed = parse_readings(raw_readings)
        if not parsed:
            errors.append(f'{c} 拼音解析失败：{row.get("pinyin")}')
            continue
        fixed = NAME_READINGS.get(c)
        primary = next((item for item in parsed if item['p'] == fixed), None) if fixed else None
        primary = primary or parsed[0]
        try:
            strokes = int(row.get('stroke_count') or 0)
        except ValueError:
            strokes = 0
        if strokes <= 0 or strokes > MAX_STROKES:
            errors.append(f'{c} 笔画不合规：{strokes}')
            continue
        py, tone = primary['py'], primary['t']
        if item.get('st') not in STRUCTURES:
            errors.append(f'{c} 结构不合规：{item.get("st")!r}')
            continue
        if item.get('g') not in GENDERS:
            errors.append(f'{c} 气质标记不合规：{item.get("g")!r}')
            continue
        tags = item.get('tags') or []
        if not tags or any(t not in TAGS for t in tags):
            errors.append(f'{c} 标签不合规：{tags}')
            continue
        try:
            sc = int(item.get('sc') or 0)
        except ValueError:
            sc = 0
        if sc < 3 or sc > 5:
            errors.append(f'{c} 寓意分不合规：{sc}')
            continue
        for key, label in (('m', '释义'), ('u', '用法')):
            if not str(item.get(key) or '').strip():
                errors.append(f'{c} 缺少{label}')
        if errors and errors[-1].startswith(f'{c} '):
            continue
        char_set.add(c)
        char_data = {
            'c': c,
            'p': primary['p'],
            'py': py,
            't': tone,
            's': strokes,
            'st': item['st'],
            'g': item['g'],
            'tags': tags,
            'sc': sc,
            'm': item['m'].strip(),
            'u': item['u'].strip(),
            'wx': clean_wuxing(row.get('wuxing')),
            'rad': (row.get('radical') or '').strip() or None,
            'trad': (row.get('traditional') or c).strip(),
            'lv': level,
        }
        if len(parsed) > 1:
            char_data['readings'] = parsed
        chars.append(char_data)

    # 避雷字不得混入字库
    avoid = names.get('avoid') or []
    avoid_single = {x['c'] for x in avoid if len(x.get('c', '')) == 1}
    overlap = sorted(char_set & avoid_single)
    if overlap:
        errors.append('避雷字仍在字库中：' + '、'.join(overlap))

    # 姓氏：单姓读音可覆盖，多音姓氏按传统姓氏读音
    readings_map = names.get('surnameReadings') or {}
    surnames = []
    seen_surnames = set()
    for name in names.get('singleSurnames') or []:
        name = name.strip()
        if not name or name in seen_surnames:
            continue
        row = rows.get(name)
        if not row:
            errors.append(f'姓氏 {name} 不在字表中，已跳过')
            continue
        pinyin = readings_map.get(name) or (row.get('pinyin') or '').split(',')[0].strip()
        py, tone = parse_pinyin(pinyin)
        if not py or tone not in (1, 2, 3, 4):
            errors.append(f'姓氏 {name} 读音解析失败：{pinyin}')
            continue
        seen_surnames.add(name)
        surnames.append({
            'n': name,
            'p': pinyin,
            'py': py,
            'tones': [tone],
            'tone': tone,
            's': int(row.get('stroke_count') or 0),
            'lv': levels.get(name),
        })
    for pair in names.get('compoundSurnames') or []:
        name, pinyin = pair[0].strip(), pair[1].strip()
        if not name or name in seen_surnames:
            continue
        parts = pinyin.split()
        if len(parts) != len(name):
            errors.append(f'复姓 {name} 拼音音节数不匹配：{pinyin}')
            continue
        tones = []
        py_parts = []
        total_strokes = 0
        ok = True
        for ch, syl in zip(name, parts):
            row = rows.get(ch)
            py, tone = parse_pinyin(syl)
            if not row or not py or tone not in (1, 2, 3, 4):
                errors.append(f'复姓 {name} 的字 {ch} 数据缺失')
                ok = False
                break
            tones.append(tone)
            py_parts.append(py)
            total_strokes += int(row.get('stroke_count') or 0)
        if not ok:
            continue
        seen_surnames.add(name)
        surnames.append({
            'n': name,
            'p': pinyin,
            'py': ''.join(py_parts),
            'tones': tones,
            'tone': tones[-1],
            's': total_strokes,
            'lv': None,
        })

    # 名人库去重
    famous = []
    seen_famous = set()
    for item in names.get('famous') or []:
        if len(item) < 2:
            continue
        name, cat = item[0].strip(), item[1].strip()
        note = item[2].strip() if len(item) > 2 and item[2] else f'{cat}领域名人。'
        if not name or name in seen_famous:
            continue
        seen_famous.add(name)
        famous.append({'n': name, 'cat': cat, 'note': note})
    famous.sort(key=lambda x: (x['cat'], x['n']))

    # 高频名与谐音
    common = {
        'given': sorted(set(x.strip() for x in names.get('commonGiven') or [] if x.strip())),
        'full': [],
        'surnames': sorted(set(x.strip() for x in names.get('commonSurnames') or [] if x.strip())),
        'source': 'project-curated',
        'confidence': 'low',
        'note': '常见名与常见姓氏为项目人工整理的参考表，不是户籍统计或真实频率数据。',
        'fullNote': '原 commonFull 是常见姓氏与常见名字的人工交叉组合，不能当作真实高频全名，已停用；风险仅按常见姓氏与常见名参考叠加提示。',
    }
    good_given_raw = names.get('goodGiven') or []
    good_given = []
    seen_good = set()
    good_char_set = read_engine_extra_chars() | char_set
    for item in good_given_raw:
        name = str(item).strip()
        if not name or name in seen_good:
            continue
        if len(name) < 2 or len(name) > 3 or any(c not in good_char_set for c in name):
            errors.append(f'佳名搭配参考不合规：{name}')
            continue
        seen_good.add(name)
        good_given.append(name)
    good_given.sort()
    good_given_note = str(names.get('goodGivenNote') or '').strip() or '佳名搭配参考为项目人工整理，不是户籍统计或真实频率数据。'
    bad_given = []
    seen_bad = set()
    for item in names.get('badGiven') or []:
        if isinstance(item, str):
            raw = {'name': item}
        elif isinstance(item, dict):
            raw = item
        else:
            errors.append('不宜搭配数据格式错误')
            continue
        name = str(raw.get('name') or '').strip()
        level = raw.get('level') if raw.get('level') in ('bad', 'warn') else 'warn'
        reason = str(raw.get('reason') or '搭配风险').strip()
        note = str(raw.get('note') or '').strip()
        if len(name) != 2 or any(c not in char_set for c in name):
            errors.append(f'不宜搭配参考不合规：{name}')
            continue
        key = name
        if key in seen_bad:
            errors.append(f'不宜搭配参考重复：{name}')
            continue
        seen_bad.add(key)
        bad_given.append({'name': name, 'level': level, 'reason': reason, 'note': note})
    bad_given.sort(key=lambda x: x['name'])

    homophones = []
    seen_hp = set()
    for item in names.get('homophones') or []:
        if len(item) < 2:
            continue
        py = re.sub(r'[^a-z]', '', item[0].lower())
        text = item[1].strip()
        note = item[2].strip() if len(item) > 2 else ''
        if not py or not text or py in seen_hp:
            continue
        seen_hp.add(py)
        homophones.append({'py': py, 'text': text, 'note': note})

    positive_homophones = []
    seen_pos = set()
    for item in names.get('positiveHomophones') or []:
        if len(item) < 2:
            continue
        py = re.sub(r'[^a-z]', '', item[0].lower())
        text = item[1].strip()
        note = item[2].strip() if len(item) > 2 else ''
        if not py or not text or py in seen_pos:
            continue
        if py in seen_hp:
            errors.append(f'正面谐音与负面谐音拼音冲突：{py}')
            continue
        seen_pos.add(py)
        positive_homophones.append({'py': py, 'text': text, 'note': note})

    # 姓氏专属提示：目前用于“介”等罕见姓氏的同音词/联想提示。
    surname_profiles = {}
    profiles_raw = names.get('surnameProfiles') or {}
    if not isinstance(profiles_raw, dict):
        errors.append('surnameProfiles 必须是对象')
        profiles_raw = {}
    for surname, profile in profiles_raw.items():
        surname = str(surname).strip()
        if surname not in seen_surnames:
            errors.append(f'姓氏画像 {surname} 不在姓氏库中')
            continue
        if not isinstance(profile, dict):
            errors.append(f'姓氏画像 {surname} 格式错误')
            continue
        note = str(profile.get('note') or '').strip()
        if not note:
            errors.append(f'姓氏画像 {surname} 缺少说明')
        entries_ok = True
        parsed_groups = {}
        seen_words = set()
        seen_near = set()
        for group in ('badWords', 'cautionWords', 'nearWords'):
            raw_words = profile.get(group) or []
            if not isinstance(raw_words, list):
                errors.append(f'姓氏画像 {surname} 的 {group} 必须是数组')
                entries_ok = False
                continue
            words = []
            for entry in raw_words:
                if not isinstance(entry, dict):
                    errors.append(f'姓氏画像 {surname} 的 {group} 条目格式错误')
                    entries_ok = False
                    continue
                py = re.sub(r'[^a-z]', '', str(entry.get('py') or '').lower())
                text = str(entry.get('text') or '').strip()
                word_note = str(entry.get('note') or '').strip()
                tones_raw = entry.get('tones')
                if not py or not text or not word_note or not isinstance(tones_raw, list):
                    errors.append(f'姓氏画像 {surname} 的同音词条目缺少字段：{text or py or entry!r}')
                    entries_ok = False
                    continue
                if len(tones_raw) < 2 or len(tones_raw) > 4:
                    errors.append(f'姓氏画像 {surname} 的同音词“{text}”声调数量不合规')
                    entries_ok = False
                    continue
                try:
                    tones = [int(t) for t in tones_raw]
                except (TypeError, ValueError):
                    errors.append(f'姓氏画像 {surname} 的同音词“{text}”声调不合规')
                    entries_ok = False
                    continue
                if any(t not in (1, 2, 3, 4) for t in tones):
                    errors.append(f'姓氏画像 {surname} 的同音词“{text}”声调不合规')
                    entries_ok = False
                    continue
                key = py + '|' + ''.join(str(t) for t in tones)
                if group == 'nearWords':
                    if key in seen_near:
                        errors.append(f'姓氏画像 {surname} 存在重复近音词：{text}')
                        entries_ok = False
                        continue
                    seen_near.add(key)
                else:
                    if key in seen_words:
                        errors.append(f'姓氏画像 {surname} 存在重复同音词：{text}')
                        entries_ok = False
                        continue
                    seen_words.add(key)
                words.append({'py': py, 'tones': tones, 'text': text, 'note': word_note})
            parsed_groups[group] = words
        if entries_ok and not parsed_groups.get('badWords') and not parsed_groups.get('cautionWords'):
            errors.append(f'姓氏画像 {surname} 至少需要一条同音词提示')
            continue
        tips = []
        raw_tips = profile.get('tips') or []
        if not isinstance(raw_tips, list):
            errors.append(f'姓氏画像 {surname} 的 tips 必须是数组')
            entries_ok = False
        else:
            for item in raw_tips:
                text_item = str(item).strip() if isinstance(item, str) else ''
                if not text_item:
                    errors.append(f'姓氏画像 {surname} 的 tips 存在空条目')
                    entries_ok = False
                    continue
                tips.append(text_item)
            if len(tips) > 8:
                errors.append(f'姓氏画像 {surname} 的 tips 建议不超过 8 条')
                entries_ok = False
        examples = []
        raw_examples = profile.get('examples') or []
        if not isinstance(raw_examples, list):
            errors.append(f'姓氏画像 {surname} 的 examples 必须是数组')
            entries_ok = False
        else:
            for item in raw_examples:
                text_item = str(item).strip() if isinstance(item, str) else ''
                if not text_item:
                    errors.append(f'姓氏画像 {surname} 的 examples 存在空条目')
                    entries_ok = False
                    continue
                if not text_item.startswith(surname) or len(text_item) < len(surname) + 1 or len(text_item) > len(surname) + 3:
                    errors.append(f'姓氏画像 {surname} 的示例“{text_item}”需以姓氏开头且为 1–3 字名')
                    entries_ok = False
                    continue
                if text_item in examples:
                    errors.append(f'姓氏画像 {surname} 的示例重复：{text_item}')
                    entries_ok = False
                    continue
                examples.append(text_item)
            if len(examples) > 12:
                errors.append(f'姓氏画像 {surname} 的 examples 建议不超过 12 条')
                entries_ok = False
        if entries_ok:
            surname_profiles[surname] = {
                'note': note,
                'badWords': parsed_groups.get('badWords') or [],
                'cautionWords': parsed_groups.get('cautionWords') or [],
                'nearWords': parsed_groups.get('nearWords') or [],
                'tips': tips,
                'examples': examples,
            }

    if errors:
        print('构建失败：', file=sys.stderr)
        for e in errors:
            print(' -', e, file=sys.stderr)
        return 1

    # 测名用的补充字表：只提供读音、笔画、五行等客观字段，不含人工释义。
    lookup = {}
    for word, row in rows.items():
        level = levels.get(word)
        if level not in (1, 2):
            continue
        raw_readings = [x.strip() for x in (row.get('pinyin') or '').split(',') if x.strip()]
        parsed = parse_readings(raw_readings)
        if not parsed:
            continue
        fixed = NAME_READINGS.get(word)
        primary = next((entry for entry in parsed if entry['p'] == fixed), None) if fixed else None
        primary = primary or parsed[0]
        try:
            strokes = int(row.get('stroke_count') or 0)
        except ValueError:
            strokes = 0
        if strokes <= 0:
            continue
        item = {
            'p': primary['p'],
            'py': primary['py'],
            't': primary['t'],
            's': strokes,
            'wx': clean_wuxing(row.get('wuxing')),
            'rad': (row.get('radical') or '').strip() or None,
            'trad': (row.get('traditional') or word).strip(),
            'lv': level,
            'multi': len(parsed) > 1,
        }
        if len(parsed) > 1:
            item['readings'] = parsed
        lookup[word] = item

    # 成语搭配：主包只放 500 字库内组合，完整版写入按需加载的 idiom-data.js。
    idiom_items = load_idioms()
    bad_pair_set = {item['name'] for item in bad_given if len(item['name']) == 2}
    multi_chars = {word for word, item in lookup.items() if item.get('multi')}
    idiom_in500 = build_idiom_dataset(idiom_items, char_set, bad_pair_set, multi_chars)
    idiom_full = build_idiom_dataset(idiom_items, set(lookup.keys()), bad_pair_set, multi_chars)
    idiom_in500_pairs = [x for x in idiom_in500['pairs'].split('|') if x]
    idiom_full_pairs = [x for x in idiom_full['pairs'].split('|') if x]

    # 诗文搭配：主包只放 500 字库内组合，完整版写入按需加载的 poetry-data.js。
    poetry_source = load_poetry()
    poetry_in500 = build_poetry_dataset(poetry_source, char_set, bad_pair_set)
    poetry_full = build_poetry_dataset(poetry_source, set(lookup.keys()), bad_pair_set)
    poetry_in500_pairs = [x for x in poetry_in500['pairs'].split('|') if x]
    poetry_full_pairs = [x for x in poetry_full['pairs'].split('|') if x]

    stats = {
        'chars': len(chars),
        'level1': sum(1 for c in chars if c['lv'] == 1),
        'level2': sum(1 for c in chars if c['lv'] == 2),
        'combos': len(chars) * (len(chars) - 1),
        'famous': len(famous),
        'surnames': len(surnames),
        'tags': len(TAGS),
        'lookup': len(lookup),
        'multiReadings': sum(1 for item in chars if len(item.get('readings') or []) > 1),
        'positiveHomophones': len(positive_homophones),
        'goodGiven': len(good_given),
        'badGiven': len(bad_given),
        'surnameProfiles': len(surname_profiles),
        'idiomPairs': len(idiom_in500_pairs),
        'idiomIdioms': len(idiom_in500['idioms']),
        'poetryPairs': len(poetry_in500_pairs),
        'poetryWorks': poetry_in500['stats']['works'],
        'poetryLines': poetry_in500['stats']['lines'],
        'poetrySourceWorks': sum(len(book.get('works') or []) for book in poetry_source['books']),
    }
    data = {
        'version': '1.4.0',
        'source': {
            'name': '通用规范汉字表',
            'repo': 'ben-hua/general_standard_chinese',
            'url': 'https://github.com/ben-hua/general_standard_chinese',
            'license': 'Apache-2.0',
            'note': '拼音、部首、笔画、五行、繁体来自原数据；结构、气质、标签、释义、用法、常见名参考由本项目人工整理。',
            'readingsNote': '多音字读音列表来自原数据；名字场景默认读音优先采用项目人工约定，可在测名页手动切换。',
            'referenceNote': '常见名、佳名搭配、姓氏专属提示、谐音、避雷与名人库均为项目人工参考，不构成户籍统计、命理判断或姓名优劣结论。',
        },
        'stats': stats,
        'tags': TAGS,
        'chars': chars,
        'lookup': lookup,
        'surnames': surnames,
        'famous': famous,
        'common': common,
        'goodGiven': good_given,
        'goodGivenNote': good_given_note,
        'badGiven': bad_given,
        'surnameProfiles': surname_profiles,
        'homophones': homophones,
        'positiveHomophones': positive_homophones,
        'avoid': avoid,
        'idiomGiven': idiom_in500,
        'poetryGiven': poetry_in500,
    }

    body = json.dumps(data, ensure_ascii=False, separators=(',', ':'))
    banner = (
        '/* 自动生成，请勿直接修改。\n'
        ' * 生成命令：python3 tools/build_naming_data.py\n'
        ' * 数据来源：通用规范汉字表（ben-hua/general_standard_chinese，Apache-2.0）\n'
        ' */\n'
    )
    with open(OUT, 'w', encoding='utf-8') as fh:
        fh.write(banner)
        fh.write("(typeof self !== 'undefined' ? self : window).NAMING_DATA = ")
        fh.write(body)
        fh.write(';\n')

    idiom_body = json.dumps(idiom_full, ensure_ascii=False, separators=(',', ':'))
    idiom_banner = (
        '/* 自动生成，请勿直接修改。\n'
        ' * 生成命令：python3 tools/build_naming_data.py\n'
        ' * 数据来源：chinese-xinhua（pwxcoo/chinese-xinhua，MIT）\n'
        ' */\n'
    )
    with open(IDIOM_OUT, 'w', encoding='utf-8') as fh:
        fh.write(idiom_banner)
        fh.write("(typeof self !== 'undefined' ? self : window).NAMING_IDIOM_DATA = ")
        fh.write(idiom_body)
        fh.write(';\n')

    print('已生成', os.path.relpath(OUT, ROOT))
    print('已生成', os.path.relpath(IDIOM_OUT, ROOT), f"（{len(idiom_full['idioms'])} 条成语，{len(idiom_full_pairs)} 个搭配）")
    poetry_body = json.dumps(poetry_full, ensure_ascii=False, separators=(',', ':'))
    poetry_banner = (
        '/* 自动生成，请勿直接修改。\n'
        ' * 生成命令：python3 tools/build_naming_data.py\n'
        ' * 数据来源：chinese-poetry/chinese-poetry（MIT）；繁体篇目经 OpenCC 转为简体\n'
        ' */\n'
    )
    with open(POETRY_OUT, 'w', encoding='utf-8') as fh:
        fh.write(poetry_banner)
        fh.write("(typeof self !== 'undefined' ? self : window).NAMING_POETRY_DATA = ")
        fh.write(poetry_body)
        fh.write(';\n')

    print('已生成', os.path.relpath(POETRY_OUT, ROOT), f"（{poetry_full['stats']['works']} 篇作品，{len(poetry_full_pairs)} 个搭配）")
    print(json.dumps(stats, ensure_ascii=False))
    return 0


if __name__ == '__main__':
    sys.exit(main())
