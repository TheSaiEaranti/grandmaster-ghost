-- Add meta column to ghost_games for Franken, Era, and Mirror Coach features
ALTER TABLE ghost_games ADD COLUMN IF NOT EXISTS meta JSONB;
