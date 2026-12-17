"""Check the paired split-deck trials, write one row per treatment."""
from pathlib import Path
import sys
import pandas as pd
import numpy as np
src,dst=map(Path,sys.argv[1:])
dst.mkdir(parents=True,exist_ok=True)
rows=[]
for gate in ['instant','split']:
    d=pd.read_csv(src/(gate+'.csv'))
    assert len(d)==5400 and d.groupby(['mode','policy']).size().eq(300).all()
    assert np.isfinite(d.select_dtypes('number')).all().all()
    assert d.load.between(0.4999,1.0001).all()
    assert d.groupby(['mode','tick']).distance.nunique().eq(1).all()
    for (mode,policy),g in d.groupby(['mode','policy']):
        def event(state):
            q=g[g.state==state]
            return abs(q.distance.iloc[0])*100 if len(q) else None
        swings=g[g.state=='Step']
        assert swings.empty or (policy==2 and swings.load.min()>=.94)
        if policy==2:
            assert g[['err_l','err_r']].max().max()<0.001
            assert g.supported_margin.min()>0
        rows.append([gate,mode,policy,event('Shift'),event('Step'),g.steps.max(),g.load.max(),
                     100*g.supported_margin.min(),100*g.err_r.max(),g.us.median(),g.us.quantile(.95)])
out=pd.DataFrame(rows,columns='gate mode policy shift_cm lift_cm steps peak_fixed min_adjusted_cm max_target_error_cm median_us p95_us'.split())
final=out.query('gate=="split" and policy==2')
assert final.steps.tolist()==[0,1,2,0,0,0]
print(final.round(3).to_string(index=False))
out.to_csv(dst/'results.csv',index=False,float_format='%.6f')
s=pd.read_csv(src/'speeds.csv')
assert len(s)==16 and (s.query('policy==2').peak_error_m<.001).all()
a=s.query('policy==2').set_index('speed')
b=s.query('policy==1').set_index('speed')
assert (a.first_step_m<b.first_miss_m).all()
comp=pd.DataFrame(dict(shift_cm=100*a.first_shift_m,step_cm=100*a.first_step_m,
                       no_step_miss_cm=100*b.first_miss_m,peak_error_mm=1000*a.peak_error_m))
comp.to_csv(dst/'thresholds.csv',float_format='%.6f')
print(comp.round(3))
