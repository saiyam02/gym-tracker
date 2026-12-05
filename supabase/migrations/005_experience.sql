-- Add training experience level to settings for more accurate muscle-gain modelling
alter table public.settings
  add column if not exists experience text;
