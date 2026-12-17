"""Build an offline Fieldlab pose inspector from a capture, using only Python 3."""
import argparse
import csv
import json
import math
from pathlib import Path

POINTS = 'pelvis chest head lt lk la lh lb rt rk ra rh rb le lw re rw'.split()
ACTIONS = 'forward stop left right reverse jump'.split()
GAPS = 'lh_gap lb_gap rh_gap rb_gap'.split()
POLICIES = ('0', '1', '2')
FORK_POLICIES = ('0', '1', '2', '4', '5')
CONDITIONS = ('flat_walk', 'flat_jog', 'stairs_walk')


def encode(row):
    def number(key):
        value = float(row[key])
        if not math.isfinite(value):
            raise ValueError(f'Non-finite {key} at frame {row["frame"]}')
        return value

    def vector(name):
        return [number(f'{name}_{axis}') for axis in 'xyz']

    root = vector('root')

    def relative(name):
        return [round(a - b, 5) for a, b in zip(vector(name), root)]

    values = [number(name) for name in ['score', *ACTIONS]]
    if any(v < -0.001 or v > 100.001 for v in values):
        raise ValueError('Score outside 0–100')
    return [
        int(row['frame']), round(number('time'), 6), row['clip'],
        row['left_phase'], row['right_phase'],
        [round(v, 4) for v in values], [relative(p) for p in POINTS],
        [round(number(g), 5) for g in GAPS], [relative(a) for a in ACTIONS],
        [round(v, 6) for v in vector('adjust')],
    ]


def read_poses(source):
    """Keep measured confirmation runs separate from the continuous capture."""
    groups = {c: {p: [] for p in FORK_POLICIES} for c in CONDITIONS}
    with source.open(encoding='utf-8-sig', newline='') as stream:
        for row in csv.DictReader(stream):
            policy = row['policy']
            if row['dataset'] != 'confirm' or policy not in FORK_POLICIES:
                continue
            condition = row['terrain'] + '_' + row['gait']
            if condition not in groups:
                continue
            phase = float(row['phase'])
            score = float(row['score'])
            radius = float(row['radius_m'])
            count = int(row['p75'])
            margins = [float(row[name]) for name in ACTIONS]
            if not (0 <= phase <= 1 and 0 <= score <= 100 and radius >= 0):
                raise ValueError(f'Invalid confirmation pose in {condition}')
            if count != sum(m >= 0 for m in margins):
                raise ValueError(f'Budget count disagrees with margins in {condition}')
            groups[condition][policy].append(dict(
                id=int(row['phase_id']), phase=phase, score=score,
                radius=radius, count=count, margins=margins))
    for condition, runs in groups.items():
        for policy, poses in runs.items():
            if sorted(p['id'] for p in poses) != list(range(12)):
                raise ValueError(f'Expected 12 distinct poses for {condition}, policy {policy}')
            poses.sort(key=lambda p: p['phase'])
    return groups


def build(source, target, poses=None):
    data = {}
    with source.open(encoding='utf-8-sig', newline='') as stream:
        for row in csv.DictReader(stream):
            if row['policy'] not in POLICIES:
                raise ValueError('Expected policy 0, 1 or 2')
            case = data.setdefault(row['case'], {k: [] for k in POLICIES})
            case[row['policy']].append(encode(row))
    if not data:
        raise ValueError('Empty capture')
    for name, case in data.items():
        for frames in case.values():
            frames.sort(key=lambda f: f[0])
        index = [(f[0], f[1]) for f in case['0']]
        if len(index) < 2 or any(a[0] >= b[0] or a[1] >= b[1] for a,b in zip(index,index[1:])):
            raise ValueError(f'{name} needs distinct, increasing frames and times')
        for policy in POLICIES[1:]:
            if [(f[0], f[1]) for f in case[policy]] != index:
                raise ValueError(f'Mismatched policy frames in {name}')
    def encode_json(obj):
        return json.dumps(obj, allow_nan=False, separators=(',', ':')).replace('<', r'\u003c')

    template = Path(__file__).with_name('potential.html').read_text(encoding='utf-8')
    forks = read_poses(poses) if poses else None
    html = template.replace('/*FORKS*/', encode_json(forks)).replace('/*CAPTURE*/', encode_json(data))
    target.write_text(html, encoding='utf-8')
    count = sum(len(frames) for case in data.values() for frames in case.values())
    print(f'Built {target} with {count} pose records across {len(data)} courses')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('capture', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--poses', type=Path, help='Optional poses.csv from breadth.py')
    args = parser.parse_args()
    build(args.capture, args.output, args.poses)
