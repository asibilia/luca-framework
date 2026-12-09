-- Reads never write (round 2): the telemetry run number and the live
-- feed's tick are now derived from the clock, so the counters that every
-- page load and poll bumped are gone. Only mutations write D1 (`plans`).
DROP TABLE counters;
