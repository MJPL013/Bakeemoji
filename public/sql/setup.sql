-- Bakeemoji Supabase Database Setup
-- Run this in your Supabase SQL Editor

-- Parents/Users profiles (extends Supabase Auth)
create table public.parent_profiles (
  id uuid references auth.users on delete cascade primary key,
  email text not null,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  subscription_tier text default 'free' not null
);

-- Child profiles
create table public.child_profiles (
  id uuid default gen_random_uuid() primary key,
  parent_id uuid references public.parent_profiles(id) on delete cascade not null,
  name text not null,
  age integer not null,
  avatar_character text not null,
  avatar_color text not null,
  story_character_name text not null,
  reading_level integer default 1 not null,
  interest_tags text[] default '{}',
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  last_active timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Stories
create table public.stories (
  id uuid default gen_random_uuid() primary key,
  child_profile_id uuid references public.child_profiles(id) on delete cascade not null,
  story_data jsonb not null,
  emojis text[] not null,
  theme text not null,
  age_group text not null,
  story_category text not null,
  completed boolean default false,
  reflection_response text,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Word Garden
create table public.word_garden (
  id uuid default gen_random_uuid() primary key,
  child_profile_id uuid references public.child_profiles(id) on delete cascade not null,
  word text not null,
  definition text not null,
  first_encountered timestamp with time zone default timezone('utc'::text, now()) not null,
  encounter_count integer default 1 not null,
  growth_stage integer default 1 not null,
  unique(child_profile_id, word)
);

-- Enable Row Level Security
alter table public.parent_profiles enable row level security;
alter table public.child_profiles enable row level security;
alter table public.stories enable row level security;
alter table public.word_garden enable row level security;

-- RLS Policies
create policy "Users can view own parent profile"
  on public.parent_profiles for select
  using (auth.uid() = id);

create policy "Users can insert own parent profile"
  on public.parent_profiles for insert
  with check (auth.uid() = id);

create policy "Users can view own child profiles"
  on public.child_profiles for select
  using (auth.uid() = parent_id);

create policy "Users can insert own child profiles"
  on public.child_profiles for insert
  with check (auth.uid() = parent_id);

create policy "Users can update own child profiles"
  on public.child_profiles for update
  using (auth.uid() = parent_id);

create policy "Users can manage stories of their children"
  on public.stories for all
  using (
    child_profile_id in (
      select id from public.child_profiles where parent_id = auth.uid()
    )
  );

create policy "Users can manage word garden of their children"
  on public.word_garden for all
  using (
    child_profile_id in (
      select id from public.child_profiles where parent_id = auth.uid()
    )
  );
