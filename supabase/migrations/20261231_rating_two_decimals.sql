-- Widen product ratings from one decimal place to two.
-- Existing values keep their numeric value (for example 4.7 becomes 4.70).
alter table public.products
  alter column rating type numeric(3,2) using rating::numeric(3,2);
