"""Usage: python tests/evaluate13.py data_folder output_folder"""
import csv, sys, math
from pathlib import Path
from collections import defaultdict
from statistics import median
src,out=map(Path,sys.argv[1:])
out.mkdir(exist_ok=True,parents=True)
def read(name):
    with (src/name).open() as f:
        yield from csv.DictReader(f)
def summary(nums):
    return [median(nums),sorted(nums)[math.ceil(.95*len(nums))-1]]
groups=defaultdict(list)
for r in read('raw.csv'):
    groups[int(r['policy']),int(r['mode'])].append(r)
assert len(groups)==56
with (out/'runs.csv').open('w') as f:
    w=csv.writer(f)
    w.writerow('policy mode kick_m response outcome first_support_ms below_5mm_ms max_ankle_mm median_us p95_us'.split())
    for (p,m),rs in sorted(groups.items()):
        assert len(rs)==273
        assert all(int(r['frame'])==i%91 and int(r['trial'])==i//91 for i,r in enumerate(rs))
        a=rs[:91]
        assert all(r['state']==a[i%91]['state'] for i,r in enumerate(rs))
        assert all(float(r['foot_error'])<.008 for r in rs)
        assert all(r['hand']=='0' or (m>=6 and float(r['wrist_error'])<.008) for r in rs)
        def first(fn,offset=0):
            return next((round((i+offset)*1000/60) for i,r in enumerate(a) if fn(r)),'')
        row=[p,m,a[0]['kick'],a[0]['plan'],a[-1]['state'],first(lambda r:'1' in (r['hand'],r['landed'])),
             first(lambda r:float(r['error'])<=.005,1),round(max(float(r['foot_error']) for r in rs)*1000,3),
             *summary([int(r['us']) for r in rs])]
        if p==6:
            print(row)
            assert (row[4]=='Recovered')==(m not in [5,7])
        w.writerow(row)
adaptive=[r for (p,m),rs in groups.items() if p==6 for r in rs]
print('adaptive',summary([int(r['us']) for r in adaptive]),'planner',summary([int(r['plan_us']) for r in adaptive if r['frame']=='0']))
# Maximum initial capture error for a single response with ideal contact timing.
def threshold(cap,delay):
    x=.005
    for i in reversed(range(60)):
        x=min(.33,x/(1-2*3.4/60),(x+(cap if i>=delay else 0)*3.4/60)/(1+3.4/60))
    return round(1000*x,2)
components=defaultdict(list)
for r in read('components.csv'):
    components[r['response']].append(int(r['us']))
with (out/'cost.csv').open('w') as f:
    w=csv.writer(f)
    w.writerow('response standalone_limit_mm median_us p95_us'.split())
    for name,cap,delay in zip('Passive Ankle Hip Spine Arms Step Brace Drop'.split(),[0,.06,.045,.032,.024,.19,.32,None],[0,0,3,4,6,15,9,0]):
        assert len(components[name])==360
        row=[name,threshold(cap,delay) if cap!=None else '',*summary(components[name])]
        print(row)
        w.writerow(row)
