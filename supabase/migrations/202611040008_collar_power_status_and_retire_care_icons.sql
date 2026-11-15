-- Administrative Night Mode configuration only. It does not control physical PawLink hardware yet.
alter table public.collars
  add column if not exists night_mode_enabled boolean not null default false;

-- Retire catalog entries that are no longer assignable. Preserve the iOS fallback assets;
-- this affects only database records and active dog-to-icon relations.
delete from public.dog_care_icons
where care_icon_id in (
  select id from public.care_icons where icon_key in ('other', 'regular_checkup')
);

delete from public.care_icons
where icon_key in ('other', 'regular_checkup');
