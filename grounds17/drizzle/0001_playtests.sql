CREATE TABLE playtests (
  id INTEGER PRIMARY KEY, run TEXT UNIQUE NOT NULL, session TEXT NOT NULL,
  started TEXT NOT NULL, updated TEXT NOT NULL, build TEXT NOT NULL, station TEXT NOT NULL,
  mode TEXT NOT NULL, seed INTEGER NOT NULL, config TEXT NOT NULL, devices TEXT NOT NULL,
  latest INTEGER NOT NULL, received INTEGER NOT NULL, seconds REAL NOT NULL,
  distance_m REAL NOT NULL, peak_mps REAL NOT NULL, peak_slip_mps REAL NOT NULL,
  peak_balance REAL NOT NULL, jumps INTEGER NOT NULL, shoves INTEGER NOT NULL, flags INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE intervals (
  id INTEGER PRIMARY KEY, run TEXT NOT NULL, seq INTEGER NOT NULL,
  last_tick INTEGER NOT NULL, ticks INTEGER NOT NULL, flag_tick INTEGER,
  states TEXT NOT NULL, fps INTEGER NOT NULL, events TEXT NOT NULL, controls TEXT NOT NULL, event_parts INTEGER NOT NULL, control_parts INTEGER NOT NULL,
  UNIQUE(run,seq)
);
--> statement-breakpoint
CREATE TABLE poses (
  id INTEGER PRIMARY KEY, run TEXT NOT NULL, tick INTEGER NOT NULL,
  state TEXT NOT NULL, bits INTEGER NOT NULL, speed_mm_s INTEGER NOT NULL, balance INTEGER NOT NULL,
  phase INTEGER NOT NULL, root TEXT NOT NULL, body TEXT NOT NULL, left_limb TEXT NOT NULL,
  right_limb TEXT NOT NULL, left_contact TEXT NOT NULL, right_contact TEXT NOT NULL,
  UNIQUE(run,tick)
);
--> statement-breakpoint
CREATE TABLE packet_parts (
  id INTEGER PRIMARY KEY, run TEXT NOT NULL, seq INTEGER NOT NULL,
  field TEXT NOT NULL, part INTEGER NOT NULL, data TEXT NOT NULL,
  UNIQUE(run,seq,field,part)
);
--> statement-breakpoint
CREATE INDEX marked_ticks ON intervals(run,flag_tick) WHERE flag_tick IS NOT NULL;
--> statement-breakpoint
CREATE INDEX packet_ticks ON intervals(run,last_tick);
--> statement-breakpoint
CREATE TABLE flag_traces (
  id INTEGER PRIMARY KEY, run TEXT NOT NULL, seq INTEGER NOT NULL, flag_tick INTEGER NOT NULL,
  station TEXT NOT NULL, part INTEGER NOT NULL, first_tick INTEGER NOT NULL, last_tick INTEGER NOT NULL,
  path TEXT NOT NULL, feet TEXT NOT NULL, events TEXT NOT NULL,
  UNIQUE(run,seq,part)
);
