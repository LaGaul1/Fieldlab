"""Measure realized breadth using the baseline calibration poses only for budgets."""
import argparse
from pathlib import Path
import pandas as pd
from summarize import COSTS, POSE, POLICIES, read

BY_ACTION = ['terrain', 'gait', 'action']
ORDER = ['forward','stop','left','right','reverse','jump']


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('calibration', type=Path)
    parser.add_argument('tests', type=Path, nargs='+')
    parser.add_argument('--out', type=Path, required=True)
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    train = read(args.calibration)
    reference = train[train.policy == 0].groupby(BY_ACTION)[COSTS[0]]
    limits = reference.quantile([.5, .75, .9]).unstack().set_axis(['p50','p75','p90'],axis=1)
    limits.to_csv(args.out / 'budgets.csv', float_format='%.6f')
    tables = []
    for path in args.tests:
        rows = read(path).join(pd.read_csv(path, usecols=['phase','start_tick'])).join(limits, on=BY_ACTION, validate='many_to_one')
        if rows.p75.isna().any():
            raise ValueError('Missing reference condition')
        rows['dataset'] = path.stem
        # Count within-budget responses, retaining individual margins (m/s²).
        keys = ['dataset','policy',*POSE]
        for cut in limits:
            rows[cut] = rows[COSTS[0]] <= rows[cut]
        margins = (rows.join(limits.p75.rename('limit'),on=BY_ACTION)
                   .assign(margin=lambda x: x.limit - x[COSTS[0]])
                   .pivot(index=keys,columns='action',values='margin')[ORDER])
        by_pose = rows.groupby(keys)
        costs = by_pose[COSTS].mean()
        results = by_pose[['start_tick','phase','score','radius_m']].first().join(costs).join(by_pose[list(limits)].sum())
        tables.append(results.join(margins))
    poses = pd.concat(tables, verify_integrity=True).reset_index()
    poses.insert(2,'mode',poses.policy.map(POLICIES))
    assert (poses[ORDER].ge(0).sum(axis=1) == poses.p75).all()
    poses.to_csv(args.out / 'poses.csv',index=False,float_format='%.6f')
    ranks = []
    base = poses[poses.policy == 0]
    for (dataset,terrain,gait), subset in base.groupby(['dataset','terrain','gait']):
        corr = subset[['score','radius_m','p75']].rank().corr()
        ranks.append(dict(dataset=dataset,terrain=terrain,gait=gait,poses=len(subset),
                          score_breadth=corr.loc['score','p75'],inv_radius_breadth=-corr.loc['radius_m','p75']))
    pd.DataFrame(ranks).to_csv(args.out / 'breadth_ranks.csv',index=False,float_format='%.6f')
    counts = poses.assign(all_six=poses.p75.eq(6).astype(int), at_most_two=poses.p75.le(2).astype(int))
    sums = counts.groupby(['dataset','mode']).agg(poses=('p75','size'),p50=('p50','mean'),
        p75=('p75','mean'),p90=('p90','mean'),all_six=('all_six','sum'),at_most_two=('at_most_two','sum'))
    sums.to_csv(args.out / 'breadth.csv',float_format='%.6f')
    print(sums.round(3).to_string())


if __name__ == '__main__':
    main()
