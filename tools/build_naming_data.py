#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""由《通用规范汉字表》公开数据生成 games/naming/data.js。

用法：
    python3 tools/build_naming_data.py

数据来源：https://github.com/ben-hua/general_standard_chinese
授权：Apache License 2.0（见 games/naming/source/LICENSE-APACHE-2.0.txt）
"""

import csv
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'games', 'naming', 'source')
OUT = os.path.join(ROOT, 'games', 'naming', 'data.js')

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
    for item in good_given_raw:
        name = str(item).strip()
        if not name or name in seen_good:
            continue
        if len(name) < 2 or len(name) > 3 or any(c not in char_set for c in name):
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
        for group in ('badWords', 'cautionWords'):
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
        if entries_ok:
            surname_profiles[surname] = {
                'note': note,
                'badWords': parsed_groups.get('badWords') or [],
                'cautionWords': parsed_groups.get('cautionWords') or [],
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
    }
    data = {
        'version': '1.2.0',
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

    print('已生成', os.path.relpath(OUT, ROOT))
    print(json.dumps(stats, ensure_ascii=False))
    return 0


if __name__ == '__main__':
    sys.exit(main())
