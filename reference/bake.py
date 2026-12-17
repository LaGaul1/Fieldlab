"""Bake tables and export observations for controller imitation and evaluation."""
import csv
import json
import sys
from pathlib import Path
import numpy as np
from dynamics import solve, make_cells, MASS, OMEGA, LAND, LENGTHS, GOAL, TOE

GRIPS = [.25, .50, .75]
SPEEDS = [i / 20 for i in range(23)] + [1.25, 1.5, 2., 2.5]
TRAIN = [(s, g) for g in GRIPS for s in SPEEDS]
TEST = [((a+b)/2, g) for g in [.25, .375, .50, .625, .75]
        for a, b in zip(SPEEDS, SPEEDS[1:])]


def export(run, folder, name):
    hz = run['hz']
    with (folder / (name + '_actions.csv')).open('w', newline='') as actions, (
            folder / (name + '_states.csv')).open('w', newline='') as states:
        a, t = csv.writer(actions), csv.writer(states)
        a.writerow('case speed_m_s mu step_m landing_s chosen outcome last_tick final_x_m final_v_m_s'.split())
        t.writerow('case tick t_s x_m v_m_s cop_m fx_N support_front_m'.split())
        for i, j in enumerate(run['chosen']):
            for k, step in enumerate(LENGTHS):
                end = run['end'][i, k]
                outcome = 'settled' if run['success'][i, k] else (
                    'contact_limit' if end < len(run['p']) else 'unsettled')
                a.writerow([i, *run['cases'][i], step, round(LAND[k], 7), int(k == j), outcome,
                            end, round(run['x'][end, i, k], 8), round(run['v'][end, i, k], 8)])
            for n in range(run['end'][i, j] + 1):
                x, v = run['x'][n, i, j], run['v'][n, i, j]
                p = run['p'][n, i, j] if n < run['end'][i, j] else np.nan
                force = MASS * OMEGA**2 * (x - p)
                front = TOE + (LENGTHS[j] if n >= round(hz * LAND[j]) else 0)
                t.writerow([i, n, round(n / hz, 7), round(x, 8), round(v, 8),
                            round(p, 8) if np.isfinite(p) else '',
                            round(force, 6) if np.isfinite(p) else '', round(front, 3)])


def main(folder):
    folder.mkdir(parents=True, exist_ok=True)
    run = solve(TRAIN)
    cells = make_cells(run)
    size = len(SPEEDS)
    table = dict(speeds=SPEEDS, grips=GRIPS, rows=[cells[i:i+size] for i in range(0, len(cells), size)])
    Path(__file__).with_name("response.json").write_text(json.dumps(table, separators=(',', ':')) + '\n')
    for g, row in zip(GRIPS, table['rows']):
        print(g, [(s, r['step'], r['time']) for s, r in zip(SPEEDS, row) if r['ok']])
    export(run, folder, 'grid')
    export(solve(TEST), folder, 'holdout')


if __name__ == '__main__':
    main(Path(sys.argv[1]) if len(sys.argv) > 1 else Path('traces'))
