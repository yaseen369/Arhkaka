  -- =====================================================================
  -- Sahra accounts: profiles, friends, room invites, game results,
  -- stats and leaderboards.
  --
  -- Run once in Supabase: Dashboard -> SQL Editor -> New query -> paste
  -- this whole file -> Run. Safe to run again after changes: it creates
  -- what's missing and replaces the functions.
  --
  -- Who can do what:
  --   * Anyone can see names and pictures (for leaderboards).
  --   * You can change your own name; nothing else in a profile.
  --   * Results are written only by the room server (secret key), so
  --     nobody can give themselves points. You can read your own.
  --   * Friends and invites only go through the functions below, which
  --     check who's asking.
  -- =====================================================================

  -- ---------- Profiles ----------

  create table if not exists public.profiles (
    id uuid primary key references auth.users (id) on delete cascade,
    name text not null check (char_length(name) between 1 and 16),
    -- Only Google profile pictures, so a picture can't point anywhere else.
    avatar_url text check (avatar_url is null or avatar_url ~ '^https://[a-z0-9.-]+\.googleusercontent\.com/'),
    friend_code text not null unique,
    created_at timestamptz not null default now()
  );

  -- Six letters/digits that are easy to read out loud (no 0/O, 1/I).
  create or replace function public.new_friend_code() returns text
  language plpgsql volatile set search_path = '' as $$
  declare
    alphabet constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
    code text;
  begin
    loop
      code := '';
      for i in 1..6 loop
        code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
      end loop;
      exit when not exists (select 1 from public.profiles p where p.friend_code = code);
    end loop;
    return code;
  end $$;

  alter table public.profiles alter column friend_code set default public.new_friend_code();

  -- A profile is made automatically the first time someone signs in.
  -- Name: the first word of their Google name (they can change it).
  create or replace function public.handle_new_user() returns trigger
  language plpgsql security definer set search_path = '' as $$
  declare
    full_name text := coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
      nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
      split_part(coalesce(new.email, ''), '@', 1)
    );
    picture text := coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture');
  begin
    insert into public.profiles (id, name, avatar_url)
    values (
      new.id,
      left(coalesce(nullif(split_part(full_name, ' ', 1), ''), 'Player'), 16),
      case when picture ~ '^https://[a-z0-9.-]+\.googleusercontent\.com/' then picture end
    )
    on conflict (id) do nothing;
    return new;
  end $$;

  drop trigger if exists on_auth_user_created on auth.users;
  create trigger on_auth_user_created
    after insert on auth.users
    for each row execute function public.handle_new_user();

  alter table public.profiles enable row level security;
  drop policy if exists "Profiles are public" on public.profiles;
  create policy "Profiles are public" on public.profiles
    for select to anon, authenticated using (true);
  drop policy if exists "Change your own name" on public.profiles;
  create policy "Change your own name" on public.profiles
    for update to authenticated
    using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
  -- A short line about yourself and your favourite game, shown on your profile.
  alter table public.profiles add column if not exists bio text not null default '';
  alter table public.profiles add column if not exists fav_game text;
  do $$
  begin
    alter table public.profiles add constraint profiles_bio_length check (char_length(bio) <= 80);
  exception when duplicate_object then null;
  end $$;
  do $$
  begin
    alter table public.profiles add constraint profiles_fav_game check (fav_game is null or fav_game ~ '^[a-z]{2,12}$');
  exception when duplicate_object then null;
  end $$;

  revoke insert, update, delete on public.profiles from anon, authenticated;
  grant select on public.profiles to anon, authenticated;
  grant update (name, bio, fav_game) on public.profiles to authenticated;

  -- ---------- Game results (written by the room server only) ----------

  create table if not exists public.game_results (
    id bigint generated always as identity primary key,
    user_id uuid not null references public.profiles (id) on delete cascade,
    game text not null,
    points integer not null default 0,
    won boolean not null default false,
    room text not null default '',
    played_at timestamptz not null default now()
  );
  create index if not exists game_results_user on public.game_results (user_id, played_at desc);
  create index if not exists game_results_time on public.game_results (played_at desc);
  create index if not exists game_results_round on public.game_results (room, played_at);

  alter table public.game_results enable row level security;
  drop policy if exists "Read your own results" on public.game_results;
  create policy "Read your own results" on public.game_results
    for select to authenticated using ((select auth.uid()) = user_id);
  revoke insert, update, delete on public.game_results from anon, authenticated;
  grant select on public.game_results to authenticated;

  -- ---------- Friends ----------

  create table if not exists public.friendships (
    requester uuid not null references public.profiles (id) on delete cascade,
    addressee uuid not null references public.profiles (id) on delete cascade,
    status text not null default 'pending' check (status in ('pending', 'accepted')),
    created_at timestamptz not null default now(),
    primary key (requester, addressee),
    check (requester <> addressee)
  );
  alter table public.friendships enable row level security;
  -- No direct access: everything goes through the functions below.
  revoke all on public.friendships from anon, authenticated;

  -- ---------- Room invites (live, via Realtime) ----------

  create table if not exists public.invites (
    id bigint generated always as identity primary key,
    from_user uuid not null references public.profiles (id) on delete cascade,
    to_user uuid not null references public.profiles (id) on delete cascade,
    room text not null check (room ~ '^[0-9]{4}$'),
    created_at timestamptz not null default now()
  );
  create index if not exists invites_to on public.invites (to_user, created_at desc);
  -- 'invite': come to my room. 'ask': a friend asks to join your room (no room code).
  alter table public.invites add column if not exists kind text not null default 'invite';
  alter table public.invites alter column room drop not null;
  do $$
  begin
    alter table public.invites add constraint invites_kind check (kind in ('invite', 'ask'));
  exception when duplicate_object then null;
  end $$;
  alter table public.invites enable row level security;
  drop policy if exists "See invites to you" on public.invites;
  create policy "See invites to you" on public.invites
    for select to authenticated using ((select auth.uid()) = to_user);
  drop policy if exists "Dismiss invites to you" on public.invites;
  create policy "Dismiss invites to you" on public.invites
    for delete to authenticated using ((select auth.uid()) = to_user);
  revoke insert, update on public.invites from anon, authenticated;
  grant select, delete on public.invites to authenticated;

  -- Phones listen for new invites live.
  do $$
  begin
    alter publication supabase_realtime add table public.invites;
  exception
    when duplicate_object then null; -- already added
    when undefined_object then null; -- no Realtime (local testing)
  end $$;

  -- ---------- Functions the app calls ----------

  -- Your friends, requests you received, and requests you sent.
  create or replace function public.my_friends()
  returns table (id uuid, name text, avatar_url text, friend_code text, status text)
  language sql stable security definer set search_path = '' as $$
    select p.id, p.name, p.avatar_url, p.friend_code,
      case when f.status = 'accepted' then 'friend'
          when f.addressee = (select auth.uid()) then 'incoming'
          else 'outgoing' end
    from public.friendships f
    join public.profiles p on p.id = case when f.requester = (select auth.uid()) then f.addressee else f.requester end
    where (select auth.uid()) in (f.requester, f.addressee)
    order by 5 desc, p.name;
  $$;

  -- Send a friend request (or accept theirs if they already asked you).
  -- Returns: sent, accepted, already, self, not_found.
  create or replace function public.request_friend(other uuid) returns text
  language plpgsql security definer set search_path = '' as $$
  declare
    me uuid := auth.uid();
  begin
    if me is null then raise exception 'not signed in'; end if;
    if other is null or not exists (select 1 from public.profiles where id = other) then return 'not_found'; end if;
    if other = me then return 'self'; end if;
    if exists (select 1 from public.friendships
              where status = 'accepted' and ((requester = me and addressee = other) or (requester = other and addressee = me))) then
      return 'already';
    end if;
    if exists (select 1 from public.friendships where requester = other and addressee = me) then
      update public.friendships set status = 'accepted' where requester = other and addressee = me;
      return 'accepted';
    end if;
    insert into public.friendships (requester, addressee) values (me, other) on conflict do nothing;
    return 'sent';
  end $$;

  create or replace function public.add_friend_by_code(code text) returns text
  language sql security definer set search_path = '' as $$
    select public.request_friend((select id from public.profiles where friend_code = upper(trim(code))));
  $$;

  -- Accept or decline a request someone sent you.
  create or replace function public.answer_friend(other uuid, accept boolean) returns void
  language plpgsql security definer set search_path = '' as $$
  begin
    if auth.uid() is null then raise exception 'not signed in'; end if;
    if accept then
      update public.friendships set status = 'accepted'
      where requester = other and addressee = auth.uid() and status = 'pending';
    else
      delete from public.friendships where requester = other and addressee = auth.uid() and status = 'pending';
    end if;
  end $$;

  create or replace function public.remove_friend(other uuid) returns void
  language sql security definer set search_path = '' as $$
    delete from public.friendships
    where (requester = (select auth.uid()) and addressee = other)
      or (requester = other and addressee = (select auth.uid()));
  $$;

  -- Invite a friend to your room; their phone gets it live.
  create or replace function public.invite_friend(other uuid, room_code text) returns boolean
  language plpgsql security definer set search_path = '' as $$
  declare
    me uuid := auth.uid();
  begin
    if me is null then raise exception 'not signed in'; end if;
    if room_code !~ '^[0-9]{4}$' then return false; end if;
    if not exists (select 1 from public.friendships
                  where status = 'accepted' and ((requester = me and addressee = other) or (requester = other and addressee = me))) then
      return false;
    end if;
    delete from public.invites where created_at < now() - interval '1 day';
    delete from public.invites where from_user = me and to_user = other;
    insert into public.invites (from_user, to_user, room, kind) values (me, other, room_code, 'invite');
    return true;
  end $$;

  -- Ask a friend to invite you into the room they're in; their phone gets it live.
  create or replace function public.ask_to_join(other uuid) returns boolean
  language plpgsql security definer set search_path = '' as $$
  declare
    me uuid := auth.uid();
  begin
    if me is null then raise exception 'not signed in'; end if;
    if not exists (select 1 from public.friendships
                  where status = 'accepted' and ((requester = me and addressee = other) or (requester = other and addressee = me))) then
      return false;
    end if;
    -- One ask a minute is plenty.
    if exists (select 1 from public.invites where from_user = me and to_user = other and kind = 'ask'
               and created_at > now() - interval '1 minute') then
      return true;
    end if;
    delete from public.invites where from_user = me and to_user = other and kind = 'ask';
    insert into public.invites (from_user, to_user, room, kind) values (me, other, null, 'ask');
    return true;
  end $$;

  -- Invites to you (and asks to join you) from the last hour, with who sent them.
  drop function if exists public.my_invites();
  create or replace function public.my_invites()
  returns table (id bigint, from_user uuid, name text, avatar_url text, room text, created_at timestamptz, kind text)
  language sql stable security definer set search_path = '' as $$
    select i.id, i.from_user, p.name, p.avatar_url, i.room, i.created_at, i.kind
    from public.invites i join public.profiles p on p.id = i.from_user
    where i.to_user = (select auth.uid()) and i.created_at > now() - interval '1 hour'
    order by i.created_at desc;
  $$;

  -- People you played a round with in the last 30 days who aren't your friends yet.
  create or replace function public.recent_players()
  returns table (id uuid, name text, avatar_url text, last_played timestamptz)
  language sql stable security definer set search_path = '' as $$
    select p.id, p.name, p.avatar_url, max(other.played_at)
    from public.game_results mine
    join public.game_results other
      on other.room = mine.room and other.played_at = mine.played_at and other.user_id <> mine.user_id
    join public.profiles p on p.id = other.user_id
    where mine.user_id = (select auth.uid())
      and mine.played_at > now() - interval '30 days'
      and not exists (
        select 1 from public.friendships f
        where (f.requester = mine.user_id and f.addressee = other.user_id)
          or (f.requester = other.user_id and f.addressee = mine.user_id)
      )
    group by p.id, p.name, p.avatar_url
    order by 4 desc
    limit 20;
  $$;

  -- Your stats, per game.
  create or replace function public.my_stats()
  returns table (game text, games bigint, wins bigint, points bigint, best integer, last_played timestamptz)
  language sql stable security definer set search_path = '' as $$
    select r.game, count(*), count(*) filter (where r.won), coalesce(sum(r.points), 0), max(r.points), max(r.played_at)
    from public.game_results r
    where r.user_id = (select auth.uid())
    group by r.game
    order by 2 desc;
  $$;

  -- Top players: this week ('week', from Monday) or all time ('all'),
  -- for every game (game = null) or one game.
  create or replace function public.leaderboard(period text default 'week', game_id text default null, max_rows integer default 50)
  returns table (user_id uuid, name text, avatar_url text, points bigint, wins bigint, games bigint)
  language sql stable security definer set search_path = '' as $$
    select r.user_id, p.name, p.avatar_url, coalesce(sum(r.points), 0), count(*) filter (where r.won), count(*)
    from public.game_results r
    join public.profiles p on p.id = r.user_id
    where (game_id is null or r.game = game_id)
      and (period = 'all' or r.played_at >= date_trunc('week', now()))
    group by r.user_id, p.name, p.avatar_url
    order by 4 desc, 5 desc, 6 asc
    limit least(greatest(coalesce(max_rows, 50), 1), 100);
  $$;

  -- Anyone's public profile: name, picture, bio, favourite game, totals, the
  -- games they've won (for badges), and whether you're friends.
  create or replace function public.public_profile(uid uuid)
  returns table (id uuid, name text, avatar_url text, bio text, fav_game text, joined timestamptz,
                 games bigint, wins bigint, points bigint, best integer, friends bigint,
                 won_games text[], played_games text[], relation text)
  language sql stable security definer set search_path = '' as $$
    select p.id, p.name, p.avatar_url, p.bio, p.fav_game, p.created_at,
      (select count(*) from public.game_results r where r.user_id = p.id),
      (select count(*) from public.game_results r where r.user_id = p.id and r.won),
      (select coalesce(sum(r.points), 0) from public.game_results r where r.user_id = p.id),
      (select coalesce(max(r.points), 0) from public.game_results r where r.user_id = p.id),
      (select count(*) from public.friendships f where f.status = 'accepted' and p.id in (f.requester, f.addressee)),
      coalesce((select array_agg(distinct r.game) from public.game_results r where r.user_id = p.id and r.won), '{}'),
      coalesce((select array_agg(distinct r.game) from public.game_results r where r.user_id = p.id), '{}'),
      case
        when p.id = (select auth.uid()) then 'self'
        when exists (select 1 from public.friendships f where f.status = 'accepted'
                     and ((f.requester = p.id and f.addressee = (select auth.uid())) or (f.addressee = p.id and f.requester = (select auth.uid())))) then 'friend'
        when exists (select 1 from public.friendships f where f.requester = p.id and f.addressee = (select auth.uid())) then 'incoming'
        when exists (select 1 from public.friendships f where f.requester = (select auth.uid()) and f.addressee = p.id) then 'outgoing'
        else 'none'
      end
    from public.profiles p
    where p.id = uid;
  $$;

  -- Your last 20 rounds.
  create or replace function public.my_activity()
  returns table (game text, points integer, won boolean, played_at timestamptz)
  language sql stable security definer set search_path = '' as $$
    select r.game, r.points, r.won, r.played_at
    from public.game_results r
    where r.user_id = (select auth.uid())
    order by r.played_at desc
    limit 20;
  $$;

  -- Your friends' wins from the last week.
  create or replace function public.friends_activity()
  returns table (user_id uuid, name text, avatar_url text, game text, points integer, played_at timestamptz)
  language sql stable security definer set search_path = '' as $$
    select r.user_id, p.name, p.avatar_url, r.game, r.points, r.played_at
    from public.game_results r
    join public.profiles p on p.id = r.user_id
    where r.won and r.played_at > now() - interval '7 days'
      and exists (select 1 from public.friendships f where f.status = 'accepted'
                  and ((f.requester = r.user_id and f.addressee = (select auth.uid()))
                    or (f.addressee = r.user_id and f.requester = (select auth.uid()))))
    order by r.played_at desc
    limit 20;
  $$;

  revoke execute on function public.ask_to_join(uuid), public.public_profile(uuid), public.my_activity(),
    public.friends_activity() from public, anon;
  grant execute on function public.ask_to_join(uuid), public.public_profile(uuid), public.my_activity(),
    public.friends_activity() to authenticated;

  -- Only signed-in players use the friend functions; anyone can see leaderboards.
  revoke execute on function public.my_friends(), public.request_friend(uuid), public.add_friend_by_code(text),
    public.answer_friend(uuid, boolean), public.remove_friend(uuid), public.invite_friend(uuid, text),
    public.my_invites(), public.recent_players(), public.my_stats(), public.new_friend_code()
    from public, anon;
  grant execute on function public.my_friends(), public.request_friend(uuid), public.add_friend_by_code(text),
    public.answer_friend(uuid, boolean), public.remove_friend(uuid), public.invite_friend(uuid, text),
    public.my_invites(), public.recent_players(), public.my_stats()
    to authenticated;
  grant execute on function public.leaderboard(text, text, integer) to anon, authenticated;
