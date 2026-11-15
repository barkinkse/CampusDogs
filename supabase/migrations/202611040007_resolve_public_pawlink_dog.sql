-- Resolve a physical PawLink advertisement to its currently assigned public dog.
-- This deliberately exposes neither collar nor assignment metadata to member clients.
create or replace function public.resolve_public_pawlink_dog(input_advertisement_identifier text)
returns table (dog_id uuid, dog_name text)
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select d.id, d.name
  from public.collars as c
  join public.dog_collar_assignments as dca
    on dca.collar_id = c.id
    and dca.unassigned_at is null
  join public.dogs as d
    on d.id = dca.dog_id
  where input_advertisement_identifier is not null
    and char_length(input_advertisement_identifier) between 5 and 100
    and input_advertisement_identifier ~ '^DOG-[A-Za-z0-9_-]+$'
    and c.advertisement_identifier = input_advertisement_identifier
    and c.is_active
    and d.is_active
  limit 1;
$$;

revoke all on function public.resolve_public_pawlink_dog(text) from public;
grant execute on function public.resolve_public_pawlink_dog(text) to anon, authenticated;
