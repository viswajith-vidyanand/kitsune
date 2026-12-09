-- 002: extracted text per document (planning reads it; stays on-device).
ALTER TABLE documents ADD COLUMN text TEXT;