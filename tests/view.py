"""Render the offline engineering viewer from paired captures."""
import json, sys
from pathlib import Path
import pandas as pd
import numpy as np

frames=pd.read_csv(sys.argv[1])
derived=pd.read_csv(sys.argv[2])
assert frames[['case','mode','frame']].equals(derived[['case','mode','frame']])
d=frames.join(derived.drop(columns=['case','mode','frame']))
data={}
for (case,mode),t in d.groupby(['case','mode'],sort=False):
    axis='z' if case=='strafe' else 'x'
    cols=['root_'+axis,'root_y']
    for p in ['lt','lk','la','lh','lb','rt','rk','ra','rh','rb','pelvis','chest','head','com']:
        cols.extend([p+'_'+axis,p+'_y'])
    cols+=['lh_gap','lb_gap','rh_gap','rb_gap','ankle_accel_m_s2','l_bend_deg','r_bend_deg','right_fraction','yaw_inertia_m2','l_moment_Nm_kg','r_moment_Nm_kg','level_friction_demand','reach_error','balance_offset_m','angular_momentum_m2_s','ankle_jerk','angular_rate','energy_rate','forecast_ms','stride_bias_cm','transfer_cm']
    arr=t[cols].copy()
    for col in ['lh_gap','lb_gap','rh_gap','rb_gap','reach_error','balance_offset_m']:
        arr[col]*=100
    data.setdefault(case,{})[mode]=json.loads(arr.to_json(orient='values',double_precision=5))
html=Path(__file__).with_name('trace.html').read_text()
Path(sys.argv[3]).write_text(html.replace('/*FRAMES*/',json.dumps(data,separators=(',',':'),allow_nan=False)))
