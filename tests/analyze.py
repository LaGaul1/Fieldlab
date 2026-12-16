"""Offline diagnostics. Usage: python tests/analyze.py path/to/mechanics.csv output_directory"""
import sys
from pathlib import Path
import numpy as np
import pandas as pd

HZ = 60
G = 9.81
MARKS = ['lh','lb','rh','rb']
def norm(a):
    return np.linalg.norm(a,axis=-1)

def smooth(a):
    # Centered binomial filter with edge replication. Never cross trial boundaries.
    pad = np.pad(a,((3,3),)+( (0,0), )*(a.ndim-1),mode='edge')
    return sum(w*pad[i:i+len(a)] for i,w in enumerate([1,6,15,20,15,6,1]))/64

def rate(a):
    return np.gradient(a,axis=0)*HZ

def windows(gap):
    armed = False
    start = None
    for i in range(24,len(gap)):
        if -.04 <= gap[i] <= (.025 if start is None else .04):
            if start is None:
                start = i
        else:
            if armed and start is not None and i-start >= 7:
                yield start,i
            armed,start = True,None

def xyz(df,name):
    return df[[name+'_'+a for a in 'xyz']].to_numpy()

def mechanics(df):
    p = {k:xyz(df,k) for k in 'pelvis chest head lt lk la lh lb rt rk ra rh rb le lw re rw'.split()}
    # Tunable unit-mass point approximation, deliberately symmetric.
    masses = [(.50,(p['pelvis']+p['chest'])/2),(.08,p['head'])]
    for s in 'lr':
        for mass,a,b in [(.10,'t','k'),(.045,'k','a'),(.015,'h','b'),(.02,'e','w')]:
            masses.append((mass,(p[s+a]+p[s+b])/2))
        masses.append((.03,(p['chest']+p[s+'e'])/2))
    assert abs(sum(m for m,_ in masses)-1)<1e-9
    center = sum(m*x for m,x in masses)
    vel = rate(smooth(center))
    acc = rate(vel)
    inertia = sum(m*norm((x-center)[:,[0,2]])**2 for m,x in masses)
    angular = sum(m*np.cross(x-center,rate(smooth(x-center))) for m,x in masses)
    gaps = df[[k+'_gap' for k in MARKS]].to_numpy()
    support = (gaps >= -.04)&(gaps<=.04)
    contacts = []
    for j in [0,2]:
        weights = support[:,j:j+2].astype(float)
        contacts.append(sum(p[MARKS[j+i]]*weights[:,i:i+1] for i in range(2))/weights.sum(1,keepdims=True).clip(1))
    l,r = [x[:,[0,2]] for x in contacts]
    span = r-l
    c = center[:,[0,2]]
    right = (((c-l)*span).sum(1)/(norm(span)**2).clip(1e-9)).clip(0,1)
    has_l,has_r = support[:,:2].any(1), support[:,2:].any(1)
    right = np.where(has_r,np.where(has_l,right,1),np.where(has_l,0,np.nan))
    air = df['clip'].isin(['takeoff','air']).to_numpy()
    right[air] = np.nan
    point = l + span*right[:,None]
    knee = {}
    for s,load,contact in [('l',1-right,l),('r',right,r)]:
        a,b = p[s+'t']-p[s+'k'],p[s+'a']-p[s+'k']
        knee[s+'_bend_deg'] = np.degrees(np.arccos((-np.sum(a*b,1)/(norm(a)*norm(b))).clip(-1,1)))
        knee[s+'_moment_Nm_kg'] = G * load * norm(p[s+'k'][:,[0,2]]-contact)
    friction = norm(acc[:,[0,2]])/np.where(G+acc[:,1] > G*.2,G+acc[:,1],np.nan)
    friction[np.isnan(right)] = np.nan
    jerk = np.maximum(*[norm(rate(rate(rate(smooth(p[s+'a']))))) for s in 'lr'])
    # Sum the absolute per-segment changes so opposite limbs cannot cancel.
    energy = sum(np.abs(rate(G*smooth(x)[:,1] + 0.5*norm(rate(smooth(x)))**2))*m for m,x in masses)
    return pd.DataFrame(dict(ankle_jerk=jerk,angular_rate=norm(rate(angular)),energy_rate=energy,com_x=center[:,0],com_y=center[:,1],com_z=center[:,2],
        speed_m_s=norm(vel),accel_m_s2=norm(acc),yaw_inertia_m2=inertia,
        angular_momentum_m2_s=norm(angular),right_fraction=right,balance_offset_m=norm(c-point),
        level_friction_demand=friction,ankle_accel_m_s2=np.maximum(*[norm(rate(rate(smooth(p[s+'a'])))) for s in 'lr']),
        **knee))

def analyze(src,dest):
    dest.mkdir(exist_ok=True,parents=True)
    data = pd.read_csv(src)
    control = pd.read_csv(Path(__file__).resolve().parents[1]/"reports"/"control06.csv")
    summaries,events,frames = [],[],[]
    for case,trial in data.groupby('case',sort=False):
        pair = [trial[trial['mode']==mode].reset_index(drop=True) for mode in ['off','on']]
        assert np.array_equal(xyz(pair[0],'root'),xyz(pair[1],'root'))
        slips = []
        if case!='stop_turn_jump':
            for mark in MARKS:
                for entry in control[(control["case"]==case)&(control["marker"]==mark)].itertuples():
                    i,j = entry.start,entry.end+1
                    distances = []
                    for df in pair:
                        x = xyz(df.iloc[i:j],mark)[:,[0,2]]
                        distances.append(100*norm(x-x[0]).max())
                    events.append([case,mark,i,j-1,*distances])
                    slips.append(distances)
        for mode,df in enumerate(pair):
            values = mechanics(df)
            frames.append(pd.concat([df[['case','mode','frame']],values],axis=1))
            subset = values.iloc[24:-4]
            q = np.percentile(np.array(slips)[:,mode],[50,95]) if slips else [np.nan]*2
            gaps = df[[m+'_gap' for m in MARKS]].to_numpy()[24:]
            summaries.append([case,('off','on')[mode],len(slips),*q,max(0,-gaps.min()*100),
                100*(np.abs(gaps)<=.04).any(1).mean(),100*df.reach_error.max(),
                subset.ankle_accel_m_s2.quantile(.95),subset.ankle_accel_m_s2.max(),
                subset.balance_offset_m.median()*100,subset.ankle_jerk.quantile(.95),
                subset.angular_rate.quantile(.95),subset.energy_rate.mean()])
    report = pd.DataFrame(summaries,columns='case mode windows median_cm p95_cm burial_cm near_pct reach_error_cm ankle_a95 ankle_peak balance_cm jerk95 angular_rate95 mean_energy_rate'.split())
    print(report.round(2).to_string(index=False))
    report.to_csv(dest/'summary.csv',index=False,float_format='%.5f')
    pd.DataFrame(events,columns='case marker start end reactive_cm predictive_cm'.split()).to_csv(dest/'matched.csv',index=False,float_format='%.5f')
    pd.concat(frames).to_csv(dest/'mechanics.csv',index=False,float_format='%.6f')
    for role in ['walk','jog','slow','fast']:
        a,b = report[report['case']==role].itertuples(index=False)
        assert b.windows>=10 and b.median_cm<3,role
        if role != 'jog':
            assert b.jerk95<a.jerk95 and b.ankle_a95<a.ankle_a95,role
    assert data.stride_bias_cm.abs().max()>0
    assert data.forecast_ms.max()<=260.01

if __name__=='__main__':
    analyze(sys.argv[1],Path(sys.argv[2]))
