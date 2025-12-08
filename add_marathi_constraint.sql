-- Migration: Add Marathi ('mr') to language constraints
-- CORRECT ORDER: Drop constraints FIRST, then update data, then add new constraints

-- Step 1: Drop existing constraints FIRST (before any updates)
ALTER TABLE user_profiles DROP CONSTRAINT IF EXISTS valid_native_language;
ALTER TABLE user_profiles DROP CONSTRAINT IF EXISTS valid_learning_language;
ALTER TABLE user_profiles DROP CONSTRAINT IF EXISTS valid_ui_language;

-- Step 2: Now update any existing 'ma' values to 'mr' (no constraints blocking this now)
UPDATE user_profiles SET native_language = 'mr' WHERE native_language = 'ma';
UPDATE user_profiles SET learning_language = 'mr' WHERE learning_language = 'ma';
UPDATE user_profiles SET ui_language = 'mr' WHERE ui_language = 'ma';

-- Step 3: Add new constraints with Marathi ('mr') included
ALTER TABLE user_profiles ADD CONSTRAINT valid_native_language 
  CHECK (native_language IN ('en', 'de', 'ru', 'fr', 'es', 'it', 'pt', 'pl', 'zh', 'ja', 'ar', 'hi', 'mr'));

ALTER TABLE user_profiles ADD CONSTRAINT valid_learning_language 
  CHECK (learning_language IN ('en', 'de', 'ru', 'fr', 'es', 'it', 'pt', 'pl', 'zh', 'ja', 'ar', 'hi', 'mr'));

ALTER TABLE user_profiles ADD CONSTRAINT valid_ui_language 
  CHECK (ui_language IN ('en', 'de', 'ru', 'fr', 'es', 'it', 'pt', 'pl', 'zh', 'ja', 'ar', 'hi', 'mr'));

-- Step 4: Verify constraints were created
SELECT conname, pg_get_constraintdef(oid) 
FROM pg_constraint 
WHERE conrelid = 'user_profiles'::regclass 
  AND conname LIKE 'valid_%_language';
