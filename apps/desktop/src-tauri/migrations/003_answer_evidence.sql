-- 003: the learner's own words on every answer — reasoning + confidence + correctness.
--
-- Right/wrong alone says THAT understanding broke; the learner's reasoning says
-- WHERE. The teacher reads these three columns to repair the exact weak spot
-- instead of re-explaining the whole module, and the planner weaves them into
-- the next lesson. theory: docs/teaching-methodology.md §5, §9 (learnharness).

ALTER TABLE progress ADD COLUMN reasoning  TEXT;
ALTER TABLE progress ADD COLUMN confidence INTEGER;  -- 0 = guessing, 1 = unsure, 2 = confident
ALTER TABLE progress ADD COLUMN correct    INTEGER;  -- 1 = right, 0 = wrong, NULL = not a quiz scene