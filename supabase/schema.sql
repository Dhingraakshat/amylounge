create extension if not exists pgcrypto;

create table if not exists public.cards (
  id uuid primary key default gen_random_uuid(),
  stamps integer not null default 0 check (stamps >= 0),
  max_stamps integer not null default 9 check (max_stamps > 0),
  rewards_redeemed integer not null default 0 check (rewards_redeemed >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references public.cards(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  consent_timestamp timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table if not exists public.settings (
  id integer primary key default 1 check (id = 1),
  banner_text text not null default '',
  updated_at timestamptz not null default now()
);

create table if not exists public.stamp_logs (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references public.cards(id) on delete cascade,
  action text not null check (action in ('stamp_added', 'reward_redeemed')),
  created_at timestamptz not null default now()
);

insert into public.settings (id, banner_text)
values (1, '')
on conflict (id) do nothing;

alter table public.cards enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.settings enable row level security;
alter table public.stamp_logs enable row level security;

revoke all on public.cards, public.push_subscriptions, public.settings, public.stamp_logs
  from public, anon, authenticated;
grant all on public.cards, public.push_subscriptions, public.settings, public.stamp_logs
  to service_role;

create or replace function public.apply_card_action(p_card_id uuid, p_action text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  card_row public.cards%rowtype;
begin
  if p_action not in ('add', 'redeem') then
    raise exception 'INVALID_ACTION';
  end if;

  select * into card_row
  from public.cards
  where id = p_card_id
  for update;

  if not found then
    raise exception 'CARD_NOT_FOUND';
  end if;

  if p_action = 'add' then
    if card_row.stamps >= card_row.max_stamps then
      raise exception 'REWARD_NOT_READY';
    end if;
    update public.cards
    set stamps = stamps + 1, updated_at = now()
    where id = p_card_id
    returning * into card_row;
    insert into public.stamp_logs (card_id, action) values (p_card_id, 'stamp_added');
  else
    if card_row.stamps < card_row.max_stamps then
      raise exception 'REWARD_NOT_READY';
    end if;
    update public.cards
    set stamps = 0, rewards_redeemed = rewards_redeemed + 1, updated_at = now()
    where id = p_card_id
    returning * into card_row;
    insert into public.stamp_logs (card_id, action) values (p_card_id, 'reward_redeemed');
  end if;

  return jsonb_build_object(
    'id', card_row.id,
    'stamps', card_row.stamps,
    'max_stamps', card_row.max_stamps,
    'rewards_redeemed', card_row.rewards_redeemed
  );
end;
$$;

revoke all on function public.apply_card_action(uuid, text) from public, anon, authenticated;
grant execute on function public.apply_card_action(uuid, text) to service_role;

create or replace function public.get_admin_stats()
returns jsonb
language sql
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'active_cards', (select count(*) from public.cards),
    'push_subscribers', (select count(*) from public.push_subscriptions),
    'rewards_redeemed', coalesce((select sum(rewards_redeemed) from public.cards), 0)
  );
$$;

revoke all on function public.get_admin_stats() from public, anon, authenticated;
grant execute on function public.get_admin_stats() to service_role;
