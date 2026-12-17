"""Regression and representation checks. Run after bake.py."""
import json
from pathlib import Path
import numpy as np
from bake import TRAIN, TEST, SPEEDS, GRIPS
from dynamics import solve, make_cells, LAND, LENGTHS, TOE, HEEL, HEIGHT, OMEGA

ROOT = Path(__file__).parent


def check_contact(run):
    x, v, p = run['x'], run['v'], run['p']
    valid = np.isfinite(p)
    n = np.arange(len(p))[:, None, None]
    assert np.array_equal(valid, n < run['end'])
    front = TOE + (n >= np.rint(LAND * run['hz'])) * LENGTHS
    assert not ((p < HEEL - 1e-10) | (p > front + 1e-10)).any()
    offset = np.maximum(abs(x[1:] - p), abs(x[:-1] - p))
    assert not (offset > HEIGHT * run['cases'][:, 1, None] + 1e-10).any()
    # Between pressure changes v² - omega² (x-p)² is constant.
    before = v[:-1]**2 - OMEGA**2 * (x[:-1] - p)**2
    after = v[1:]**2 - OMEGA**2 * (x[1:] - p)**2
    assert np.nanmax(abs(before - after)) < 1e-10
    assert np.all(np.isfinite(x)) and np.all(np.isfinite(v))


def mode(cell):
    return ('step' if cell['step'] else 'hold') if cell['ok'] else 'limit'


def nearest(axis, x):
    # Lower knot wins ties even when the floating point midpoint rounds up.
    return min(range(len(axis)), key=lambda i: (round(abs(axis[i] - x), 10), i))


def errors(mm):
    a = np.asarray(mm) * 1000
    return dict(rms=round(np.sqrt(np.mean(a*a)), 3), p95=round(np.percentile(abs(a), 95), 3),
                max=round(abs(a).max(), 3))


def main():
    table = json.loads((ROOT / 'response.json').read_text())
    run = solve(TRAIN)
    check_contact(run)
    cells = make_cells(run)
    assert cells == sum(table['rows'], [])
    assert table['speeds'] == SPEEDS and table['grips'] == GRIPS
    assert all(len(c['curve']) == 31 for c in cells)
    assert cells[0]['peak'] == 0 and cells[0]['ok']
    assert not table['rows'][0][SPEEDS.index(.95)]['ok']
    assert table['rows'][-1][SPEEDS.index(.95)]['step'] == .47

    finer = solve(TRAIN, 480)
    check_contact(finer)
    high = make_cells(finer)
    same_mode = sum(mode(a) == mode(b) for a, b in zip(cells, high))
    same_choice = sum((a['step'], a['ok']) == (b['step'], b['ok']) for a,b in zip(cells, high))
    same_error, decode_error = [], []
    for i, (a,b) in enumerate(zip(cells,high)):
        if a['ok']:
            j = run['chosen'][i]
            source = run['x'][:, i, j]
            knots = np.array(a['curve'])[:, 0]
            decoded = np.interp(np.arange(len(source)), np.arange(31)*12, knots)
            decode_error.extend(decoded-source)
            if b['ok'] and a['step'] == b['step']:
                same_error.extend(source - finer['x'][::2, i, j])

    holdout = solve(TEST)
    check_contact(holdout)
    exact = make_cells(holdout)
    approximations = [table['rows'][nearest(GRIPS, mu)][nearest(SPEEDS, speed)] for speed,mu in TEST]
    counts = {t:dict.fromkeys(['hold','step','limit'],0) for t in ['hold','step','limit']}
    position_error = []
    for a,b in zip(exact,approximations):
        counts[mode(a)][mode(b)] += 1
        if a['ok'] and b['ok']:
            position_error.extend(np.array(a['curve'])[:,0]-np.array(b['curve'])[:,0])
    correct = sum(counts[t][t] for t in counts)
    assert same_mode >= len(TRAIN) - 2 and correct >= .90 * len(TEST)
    summary = dict(grid_cases=len(TRAIN), candidate_count=len(LENGTHS), grid_settled=sum(a['ok'] for a in cells),
                   mode_match_240_480=same_mode, exact_choice_match_240_480=same_choice,
                   matching_settled_240_480_x_mm=errors(same_error),
                   grid_settled_linear_decode_x_mm=errors(decode_error),
                   holdout_cases=len(TEST), nearest_mode_match=correct,
                   truth_rows_prediction_columns=counts,
                   nearest_both_settled_x_mm=errors(position_error),
                   json_bytes=(ROOT / 'response.json').stat().st_size)
    print(json.dumps(summary, indent=2))


if __name__ == '__main__':
    main()
