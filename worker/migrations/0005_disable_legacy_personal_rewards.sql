-- Keep historical records intact while disabling personal reward features.
UPDATE challenges SET active = 0;
UPDATE profile_items SET active = 0;
