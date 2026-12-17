"""Build timing and visual step summaries from test captures."""
from pathlib import Path
import sys
import pandas as pd
import numpy as np
src,dst=map(Path,sys.argv[1:])
dst.mkdir(parents=True,exist_ok=True)
tables=[]
for course in ['open','mixed','live']:
    d=pd.read_csv(src/(course+'.csv'))
    assert len(d)==(4320 if course=='open' else 720)
    assert (d[['L'+str(i) for i in range(6)]].sum(axis=1)==d['count']).all()
    d['ms']=d.us/1000
    d['within']=100*d.ms.le(2.5)
    d['fast']=100*d.hits/(d['count']-1).replace(0,np.nan)
    g=d.groupby(['count','mode'])
    assert g.size().eq(240).all()
    tab=g.agg(median=('ms','median'),p95=('ms',lambda x:x.quantile(.95)),met_pct=('within','mean'),fast_pct=('fast','mean'),near=('L1','mean'),far=('L4','mean'))
    tab['course']=course
    tables.append(tab.reset_index())
timing=pd.concat(tables)
print(timing.round(3).to_string(index=False))
timing.to_csv(dst/'timing.csv',index=False,float_format='%.5f')
d=pd.read_csv(src/'smoothing.csv')
rows=[]
for key,v in d.groupby(['gait','tier','smooth']):
    assert len(v)==240
    step=100*np.linalg.norm(np.diff(v[['x','y','z']].to_numpy(),axis=0),axis=1)
    rows.append([*key,np.mean(step<.01)*100,np.quantile(step,.95),step.max()])
s=pd.DataFrame(rows,columns=['gait','tier','smooth','held_pct','step95_cm','peak_cm'])
print(s.round(2))
assert (s[s.smooth==1].peak_cm.values < s[s.smooth==0].peak_cm.values).all()
s.to_csv(dst/'steps.csv',index=False,float_format='%.5f')
