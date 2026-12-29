-- Normalize document JSON written as a JSONB string by an earlier driver configuration.
UPDATE documents
SET content = (content #>> '{}')::jsonb
WHERE jsonb_typeof(content) = 'string';
