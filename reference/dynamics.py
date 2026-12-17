"""Planar disturbance oracle, vectorized over scenarios and possible steps."""
import numpy as np

G = 9.81
HEIGHT = .90
MASS = 75.
OMEGA = np.sqrt(G / HEIGHT)
HEEL = -.10
TOE = .13
REACTION = .075
LENGTHS = np.r_[0., np.arange(15, 66, 2) / 100]
# Round landing UP to a shared 120 Hz clock to compare different solver rates.
LAND = np.where(LENGTHS == 0, 0.,
                np.ceil(120 * (REACTION + np.maximum(.15, LENGTHS / 2.5)) - 1e-10) / 120)
GOAL = .8 * LENGTHS
SETTLE_RATE = 5.8
HORIZON = 1.5


def solve(cases, hz=240):
    """cases is a list of (instantaneous change of speed, static friction).
    Returns trajectories, action on each interval, and first invalid tick.
    No state past a failed contact is part of the physical solution.
    """
    if hz < 120 or hz % 120:
        raise ValueError("Choose an integer multiple of 120 Hz")
    inputs = np.asarray(cases, dtype=float)
    if not np.isfinite(inputs).all() or (inputs < 0).any():
        raise ValueError("Inputs must be finite and nonnegative")
    speed, mu = inputs[:, 0, None], inputs[:, 1, None]
    n = int(HORIZON * hz)
    x = np.zeros((n + 1, len(cases), len(LENGTHS)))
    v = np.zeros_like(x)
    v[0] = speed
    pressure = np.zeros_like(x[:-1])
    valid = np.ones_like(x[0], bool)
    end = np.full(valid.shape, n)
    c, s = np.cosh(OMEGA / hz), np.sinh(OMEGA / hz)
    reach = HEIGHT * mu
    for i in range(n):
        xi, vi = x[i], v[i]
        landed = i >= np.rint(LAND * hz)
        # Constant pressure p gives x'' = omega² (x - p).
        # Enforce |x - p| <= mu*h at both endpoints, including the next
        # state under this same pressure. |x-p| is convex on the interval.
        drift = vi / OMEGA * s
        lo = np.maximum(HEEL, xi + np.maximum(-reach, (drift - reach) / c))
        hi = np.minimum(TOE + landed * LENGTHS, xi + np.minimum(reach, (drift + reach) / c))
        if i < round(REACTION * hz):
            p = np.zeros_like(xi)
        else:
            # Critical damping around the new goal, or maximal braking
            # under the original foot until the swing foot lands.
            desired = xi + (SETTLE_RATE**2 * (xi - GOAL) + 2 * SETTLE_RATE * vi) / OMEGA**2
            p = np.where(landed, np.clip(desired, lo, hi), hi)
        lost = (lo > hi + 1e-12) | (p < lo - 1e-12) | (p > hi + 1e-12)
        end[lost & valid] = i
        valid &= ~lost
        pressure[i] = np.where(valid, p, np.nan)
        x[i+1] = np.where(valid, p + (xi - p) * c + drift, xi)
        v[i+1] = np.where(valid, vi * c + (xi - p) * OMEGA * s, 0.)
    # Require a quiet final 100 ms, not a crossing of the target at t=1.5.
    tail = slice(n - hz // 10, None)
    success = valid & (np.abs(x[tail] - GOAL).max(axis=0) <= .022) & (
        np.abs(v[tail]).max(axis=0) <= .08)
    # First feasible length, or no step for failed demonstrations.
    chosen = success.argmax(axis=1)
    return dict(x=x, v=v, p=pressure, end=end, success=success, chosen=chosen,
                cases=inputs, hz=hz)


def make_cells(run):
    cells = []
    hz = run['hz']
    for i, j in enumerate(run['chosen']):
        x, v = run['x'][:, i, j], run['v'][:, i, j]
        curve = np.column_stack([x, v])[::hz // 20].round(5).tolist()
        cells.append(dict(step=float(LENGTHS[j]), time=round(float(LAND[j]), 6),
                          peak=round(float(x.max()), 5), ok=bool(run['success'][i, j]),
                          end=round(float(run['end'][i, j]) / hz, 6), curve=curve))
    return cells
