-- v1.2: allow extended tracking types on custom_exercises (treadmill, cardio_machine, rowing, weight_distance, etc.)
alter table public.custom_exercises drop constraint if exists custom_exercises_type_check;
