"""Summarize measured contacts and paired stops in the moving floor lab."""
from pathlib import Path
import numpy as np
import pandas as pd
import sys
src,dst=map(Path,sys.argv[1:])
dst.mkdir(parents=True,exist_ok=True)
d=pd.read_csv(src/'traffic.csv')
assert len(d)==3600 and d.groupby(['count','contacts']).size().eq(360).all()
assert d.query('contacts==1').overlaps.sum()==0 and d.query('contacts==0').overlaps.sum()>0
d['ms']=d.us/1000
d['met']=100*d.us.le(2500)
timing=d.groupby(['count','contacts']).agg(median_ms=('ms','median'),p95_ms=('ms',lambda x:x.quantile(.95)),met_pct=('met','mean'),pair_ticks=('overlaps','sum'),slowed_ticks=('slowed','sum'),peak_m=('worst_m','max'))
print(timing.round(3))
timing.to_csv(dst/'timing.csv',float_format='%.6f')
rides=pd.read_csv(src/'ferry.csv')
assert len(rides)==2160 and rides.aboard.eq(1).all()
print('Worst idle position change (mm)',rides.drift_mm.max())
cols=['x','y','z']
rows=[]
for name in ['original','trace']:
    data=pd.read_csv(src/(name+'.csv'))
    if name=='original':
        baseline=data
    else:
        assert np.array_equal(data[cols+['aboard','clip']],baseline[cols+['aboard','clip']])
    for mode,g in data.groupby('mode'):
        assert len(g)==480
        q=np.stack([g[[leg+'_'+c for c in cols]].values-g[cols].values for leg in ['left','right']],axis=1)
        for label,i in [('release',180),('passenger',340+np.where(g['clip'].values[340:]=='idle')[0][0])]:
            step=100*np.linalg.norm(np.diff(q[i-1:i+30],axis=0),axis=2)
            rows.append([mode,label,name,i,step.max(),g.drift_cm.values[i:i+30].max()])
s=pd.DataFrame(rows,columns=['mode','stop','run','start','peak_step_cm','marker_excursion_cm'])
print(s.round(3))
assert np.all(s.query('run=="trace"').peak_step_cm.values < s.query('run=="original"').peak_step_cm.values)
s.to_csv(dst/'stops.csv',index=False,float_format='%.5f')
