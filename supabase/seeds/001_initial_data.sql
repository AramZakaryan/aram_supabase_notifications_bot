-- Let PostgreSQL assign IDs and skip values already seeded.
INSERT INTO public.temp_for_del (value)
SELECT 'Message ' || n
FROM generate_series(1, 20) AS series(n)
WHERE NOT EXISTS (
  SELECT 1 FROM public.temp_for_del WHERE value = 'Message ' || n
)
ORDER BY n;

INSERT INTO public.temp_for_del_2 (value)
SELECT 'Note ' || n
FROM generate_series(1, 20) AS series(n)
WHERE NOT EXISTS (
  SELECT 1 FROM public.temp_for_del_2 WHERE value = 'Note ' || n
)
ORDER BY n;
