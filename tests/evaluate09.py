"""Fit on calibration only. Both tests use frozen features and regularization."""
from pathlib import Path
import sys
import numpy as np
import pandas as pd

src = Path(sys.argv[1])
dst = Path(sys.argv[2])
dst.mkdir(exist_ok=True,parents=True)
data = pd.read_csv(src/'population.csv')
assert len(data)==2880 and data.groupby(['count','adaptive']).size().eq(240).all()
if (src/'floor.csv').exists():
    data = pd.concat([data,pd.read_csv(src/'floor.csv')])
data['ms'] = data.us/1000
data['met'] = data.us.le(2500)*100
perf=data.groupby(['count','adaptive']).agg(n=('ms','size'),median_ms=('ms','median'),p95_ms=('ms',lambda x:x.quantile(.95)),mean_ms=('ms','mean'),met_pct=('met','mean'),poses=('updates','mean'))
perf.to_csv(dst/'timing.csv',float_format='%.4f')
print(perf.round(3))
frames=[]
for key in ['calibration','heldout','confirm']:
    d=pd.read_csv(src/(key+'.csv'))
    assert len(d)==216 and d.policy.eq(0).all()
    d['speed']=np.sqrt(sum(d[f'v{a}_{leg}']**2 for a in 'xyz' for leg in 'lr')/2)
    d['radial']=(d.radial_l+d.radial_r)/2
    d['lift']=(d.vy_l+d.vy_r)/2
    d['set']=key
    frames.append(d)
d=pd.concat(frames)
keys=['terrain','gait','set','phase_id']
p=d.groupby(keys).mean(numeric_only=True).reset_index()
assert p.groupby(keys[:2]).start_tick.nunique().eq(36).all()
results=[]
for (terrain,gait),g in p.groupby(keys[:2]):
    train=g[g.set=='calibration']
    for name,cols in [('radius',['radius_m']),('motion',['radius_m','speed','radial','lift'])]:
        x=train[cols]
        mu=x.mean()
        scale=x.std().clip(lower=1e-7)
        z=((x-mu)/scale).to_numpy()
        y=train.ankle_accel_rms
        weights=np.linalg.solve(z.T@z+4*np.eye(len(cols)),z.T@(y-y.mean()))
        for key in ['heldout','confirm']:
            test=g[g.set==key]
            predicted=y.mean()+((test[cols]-mu)/scale).to_numpy()@weights
            actual=test.ankle_accel_rms
            results.append((terrain,gait,key,name,np.mean(abs(predicted-actual)),pd.Series(predicted,index=test.index).rank().corr(actual.rank())))
            p.loc[test.index,name+'_prediction']=predicted
out=pd.DataFrame(results,columns=['terrain','gait','set','model','mae','rank'])
out.to_csv(dst/'velocity.csv',index=False,float_format='%.5f')
p[keys+['start_tick','phase','radius_m','speed','radial','lift','ankle_accel_rms','radius_prediction','motion_prediction']].to_csv(dst/'predictions.csv',index=False,float_format='%.6f')
print(out.round(3))
print(out.groupby(['set','model']).mean(numeric_only=True))
