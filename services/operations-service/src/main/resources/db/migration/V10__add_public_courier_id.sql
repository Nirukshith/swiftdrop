CREATE SEQUENCE IF NOT EXISTS courier_public_id_seq;

ALTER TABLE courier_profiles
    ADD COLUMN IF NOT EXISTS public_id VARCHAR(32);

WITH numbered_profiles AS (
    SELECT user_id,
           ROW_NUMBER() OVER (ORDER BY user_id) AS sequence_number
    FROM courier_profiles
    WHERE public_id IS NULL
)
UPDATE courier_profiles AS profile
SET public_id = 'CR-' || LPAD(numbered_profiles.sequence_number::text, 6, '0')
FROM numbered_profiles
WHERE profile.user_id = numbered_profiles.user_id;

SELECT setval(
    'courier_public_id_seq',
    GREATEST(COUNT(*), 1),
    COUNT(*) > 0
)
FROM courier_profiles;

ALTER TABLE courier_profiles
    ALTER COLUMN public_id SET DEFAULT ('CR-' || LPAD(nextval('courier_public_id_seq')::text, 6, '0')),
    ALTER COLUMN public_id SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_courier_profiles_public_id
    ON courier_profiles (public_id);

CREATE OR REPLACE FUNCTION prevent_courier_public_id_change()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    IF OLD.public_id IS DISTINCT FROM NEW.public_id THEN
        RAISE EXCEPTION 'courier public_id is immutable';
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS courier_public_id_immutable ON courier_profiles;

CREATE TRIGGER courier_public_id_immutable
    BEFORE UPDATE OF public_id ON courier_profiles
    FOR EACH ROW
    EXECUTE FUNCTION prevent_courier_public_id_change();
