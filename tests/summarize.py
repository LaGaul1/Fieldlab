"""Summarize checked forks. Run python tests/summarize.py calibration.csv confirm.csv --out reports/potential.

Means give each branch equal weight. Missing slip stays out of that mean.
For rank correlations each baseline pose contributes once, after averaging
its realized costs across the selected commands. Positive means higher
pre-command potential ranked with lower cost. Constant ranks leave a blank.
"""
import argparse
from pathlib import Path

import numpy as np
import pandas as pd

POLICIES = {0: 'single', 1: 'economy', 2: 'full', 3: 'fixed_damping',
            4: 'direct', 5: 'radius'}
TURNS = {'left', 'right', 'reverse'}
ACTIONS = TURNS | {'forward', 'stop', 'jump'}
POSE = ['terrain', 'gait', 'phase_id']
COSTS = ['ankle_accel_rms', 'ankle_jerk_rms']


def read(path):
    data = pd.read_csv(path)
    fields = ['policy', *POSE, 'action', 'score', 'radius_m', *COSTS, 'slip_cm',
              'slip_pairs', 'near_pct', 'burial_cm', 'reach_cm', 'yaw90_tick']
    if 'first_yaw_pct' in data:
        fields.append('first_yaw_pct')
    d = data[fields]
    if d.empty or d.drop(columns='slip_cm').isna().any().any():
        raise ValueError(f'{path}: empty table or missing required values')
    if not np.isfinite(d.select_dtypes('number').fillna(0)).all().all():
        raise ValueError(f'{path}: nonfinite metric')
    modes = set(d.policy)
    if 0 not in modes or not modes.issubset(POLICIES) or set(d.action) != ACTIONS:
        raise ValueError(f'{path}: expected baseline, known policies and six commands')
    if not (d.slip_cm.isna() == d.slip_pairs.eq(0)).all() or not d.score.between(0, 100).all():
        raise ValueError(f'{path}: inconsistent contact counts or invalid score')
    branches = d.groupby(['policy', *POSE])
    if (d.duplicated(['policy', *POSE, 'action']).any() or not branches.size().eq(6).all()
            or not d.groupby(POSE).policy.nunique().eq(len(modes)).all()
            or (branches[['score', 'radius_m']].nunique() != 1).any().any()):
        raise ValueError(f'{path}: incomplete, duplicate or inconsistent pose forks')
    return d


def summarize(path, results, correlations):
    data = read(path)
    for scope, subset in [('all', data), ('turns', data[data.action.isin(TURNS)])]:
        key = dict(dataset=path.stem, scope=scope)
        for mode, rows in subset.groupby('policy'):
            turns = rows[rows.action.isin(TURNS)]
            yaw = turns.yaw90_tick
            first_yaw = turns.first_yaw_pct.mean() if 'first_yaw_pct' in turns else np.nan
            settled = yaw[yaw > 0]
            results.append(dict(**key, policy=mode, mode=POLICIES[mode], branches=len(rows),
                score=rows.score.mean(), accel=rows.ankle_accel_rms.mean(), jerk=rows.ankle_jerk_rms.mean(),
                slip_cm=rows.slip_cm.mean(), slip_n=rows.slip_cm.count(), near_pct=rows.near_pct.mean(),
                burial_cm=rows.burial_cm.mean(), reach_cm=rows.reach_cm.mean(),
                yaw90_min=settled.min(), yaw90_max=settled.max(), yaw90_missed=len(yaw)-len(settled), first_yaw_pct=first_yaw))
        # Use only the single predictor. Every score precedes branching.
        baseline = subset[subset.policy.eq(0)]
        for (terrain, gait), rows in baseline.groupby(['terrain', 'gait']):
            poses = rows.groupby('phase_id')[['score', 'radius_m', *COSTS]].mean()
            # Descending radius ranks equal inverse-radius ranks without division.
            ranks = (poses * [1, -1, -1, -1]).rank(method='average').corr()
            correlations.append(dict(**key, terrain=terrain, gait=gait, poses=len(poses),
                score_accel=ranks.loc['score', COSTS[0]], score_jerk=ranks.loc['score', COSTS[1]],
                inv_radius_accel=ranks.loc['radius_m', COSTS[0]], inv_radius_jerk=ranks.loc['radius_m', COSTS[1]]))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('inputs', type=Path, nargs='+')
    parser.add_argument('--out', type=Path, required=True)
    args = parser.parse_args()
    if len({p.stem for p in args.inputs}) != len(args.inputs):
        parser.error('Use distinct input basenames to identify datasets')
    results, correlations = [], []
    for path in args.inputs:
        summarize(path, results, correlations)
    args.out.mkdir(parents=True, exist_ok=True)
    for name, rows in [('summary.csv', results), ('correlations.csv', correlations)]:
        pd.DataFrame(rows).to_csv(args.out / name, index=False, float_format='%.6f')
        print(f'{args.out / name} ({len(rows)} rows)')


if __name__ == '__main__':
    main()
