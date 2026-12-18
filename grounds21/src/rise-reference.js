// Derived by tests/mocap.cjs from CMU Graphics Lab subject 140, cgspeed BVH.
// NSF EIA-0196217. See reports/mocap.md for sources, methods and limitations.
// Fraction of hip elevation at 0, 10, ... 100 percent of each lift interval.
const RISE_REFERENCE={
  front:[0,0.1387,0.3077,0.448,0.5242,0.5539,0.5705,0.6101,0.6818,0.8543,1],
  back:[0,0.0402,0.0776,0.0991,0.1906,0.2805,0.3564,0.3653,0.4787,0.7645,1],
  side:[0,0.0275,0.0651,0.1283,0.2209,0.2562,0.3604,0.3717,0.3756,0.6974,1]
}
const RISE_SECONDS={front:2.2666,back:2.8333,side:2.9666}
