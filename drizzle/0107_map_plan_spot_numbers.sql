-- Issue 1118: each map plan spot keeps its number ("n") for the life of the plan. Plans saved before this
-- had no stored number and showed their spots numbered in reading order (the top row first, Y grows upward,
-- then left to right); this stores those same numbers, so no spot's number changes. Plans whose spots already
-- carry a number are left alone.
UPDATE "map_plans" AS p
SET "items" = (
  SELECT jsonb_agg(s.spot || jsonb_build_object('n', s.n) ORDER BY s.at)
  FROM (
    SELECT e.spot, e.at,
      row_number() OVER (ORDER BY (e.spot->>'y')::int DESC, (e.spot->>'x')::int, e.at) AS n
    FROM jsonb_array_elements(p."items") WITH ORDINALITY AS e(spot, at)
  ) AS s
)
WHERE jsonb_array_length(p."items") > 0
  AND EXISTS (SELECT 1 FROM jsonb_array_elements(p."items") AS e(spot) WHERE NOT e.spot ? 'n');
