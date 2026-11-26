-- Public API roles never need TRUNCATE (it ignores RLS), TRIGGER or REFERENCES.
revoke truncate, references, trigger on all tables in schema public from anon, authenticated;
alter default privileges in schema public revoke truncate, references, trigger on tables from anon, authenticated;
