-- Precise family relations, so relation days (mother's day, father's day, daughters' day...) can reach the
-- right contacts. Alone in its file: Postgres cannot use a new enum value in the transaction that adds it.
alter type public.relation_type add value if not exists 'father';
alter type public.relation_type add value if not exists 'mother';
alter type public.relation_type add value if not exists 'spouse';
alter type public.relation_type add value if not exists 'son';
alter type public.relation_type add value if not exists 'daughter';
alter type public.relation_type add value if not exists 'sibling';
