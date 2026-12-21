-- Mindloop: друзья внутри игры (версия 0.6). Только новые объекты с приставкой mindloop_. Таблицы и функции hamster_* не трогаем.
-- ПОРЯДОК ЗАПУСКА: 1) СНАЧАЛА самопроверка mindloop-проверка.sql (Run) — ответ должен быть ошибкой с текстом ALL_OK, она всё откатывает.
--                  2) потом этот файл целиком (Run). 3) потом самопроверку ещё раз: на готовой схеме она тоже даёт ALL_OK.
-- Повторный запуск безопасен: таблицы create if not exists, функции create or replace, ничего не удаляется.
-- Храним только: случайный номер игрока, хеш секрета, имя (до 24 знаков), результаты дня (квадраты, процент, серия) не дольше 60 дней,
-- связи «друзья» и «чат». Без логов и истории. Без pg_cron: чистка старых строк идёт из отправки результата раз в сутки.
-- Прямого доступа к таблицам у anon нет: RLS включён, политик нет, права отозваны; наружу — только функции security definer с проверкой секрета.

create table if not exists public.mindloop_players (
  id          uuid primary key,
  secret_hash text not null,
  name        text not null check (char_length(name) between 1 and 24),
  invite      text not null unique check (invite ~ '^[0-9a-f]{10}$'),
  rl_at       timestamptz not null default now(),   -- начало минутного окна ограничения частоты (счётчик, не журнал)
  rl_n        int not null default 0,
  created_at  timestamptz not null default now()
);

create table if not exists public.mindloop_results (
  player_id  uuid not null references public.mindloop_players (id) on delete cascade,
  day        date not null,                          -- дата дня по Минску
  squares    text not null check (squares ~ '^[gyrn]{3}$'),  -- три квадрата: g зелёный, y жёлтый, r красный, n нет
  share      int  not null check (share between 0 and 100), -- процент верных по трём заданиям
  streak     int  not null default 0 check (streak between 0 and 3650),
  primary key (player_id, day)
);
create index if not exists mindloop_results_day on public.mindloop_results (day);

create table if not exists public.mindloop_chats (
  chat      text not null check (chat ~ '^[0-9A-Za-z_-]{1,64}$'),
  player_id uuid not null references public.mindloop_players (id) on delete cascade,
  seen_at   timestamptz not null default now(),
  primary key (chat, player_id)
);
create index if not exists mindloop_chats_player on public.mindloop_chats (player_id);

-- дружба по приглашению хранится двумя строками (a→b и b→a)
create table if not exists public.mindloop_friends (
  a uuid not null references public.mindloop_players (id) on delete cascade,
  b uuid not null references public.mindloop_players (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (a, b),
  check (a <> b)
);
create index if not exists mindloop_friends_b on public.mindloop_friends (b);

create table if not exists public.mindloop_meta (k text primary key, v text not null);

alter table public.mindloop_players enable row level security;
alter table public.mindloop_results enable row level security;
alter table public.mindloop_chats   enable row level security;
alter table public.mindloop_friends enable row level security;
alter table public.mindloop_meta    enable row level security;
revoke all on public.mindloop_players, public.mindloop_results, public.mindloop_chats, public.mindloop_friends, public.mindloop_meta from public, anon, authenticated;

-- ---------- служебные функции (наружу закрыты) ----------

-- Плохие слова в имени (русский мат и английский); похожая латиница и цифры-подмены приводятся к буквам.
create or replace function public.mindloop_bad_name(p text)
returns boolean language sql immutable as $$
  select regexp_replace(translate(lower(coalesce(p, '')), 'aceopxykmth03', 'асеорхукмтноз'), '[^а-яё]', '', 'g')
           ~ '(хуй|хуё|хуе|хуя|пизд|ёб|ебан|ебат|ебал|ебуч|ебло|заеб|уеб|выеб|поеб|наеб|бля|сука|суки|мудак|мудил|мудо|пидор|пидар|пидр|гандон|залуп|шлюх|дроч)'
      or regexp_replace(lower(coalesce(p, '')), '[^a-z]', '', 'g') ~ '(fuck|shit|bitch|cunt|nigg|whore|fagg)'
$$;

-- Имя: только буквы, цифры, пробел, _ . - ; пробелы схлопнуты; до 24 знаков; плохое или пустое -> «Игрок».
create or replace function public.mindloop_clean_name(p text)
returns text language sql immutable as $$
  select case
    when n = '' or public.mindloop_bad_name(n) then 'Игрок'
    else n
  end
  from (select left(btrim(regexp_replace(regexp_replace(coalesce(p, ''), '[^[:alnum:] _.-]', '', 'g'), '\s+', ' ', 'g')), 24) as n) t
$$;

-- Сегодня по Минску.
create or replace function public.mindloop_today()
returns date language sql stable as $$
  select (now() at time zone 'Europe/Minsk')::date
$$;

-- Проверка секрета и простое ограничение частоты (не больше p_max вызовов в минуту на игрока): 'ok' / 'forbidden' / 'too_fast'.
create or replace function public.mindloop_gate(p_device uuid, p_secret text, p_max int default 30)
returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r mindloop_players;
begin
  if p_device is null then return 'forbidden'; end if;
  select * into r from mindloop_players where id = p_device;
  if not found then return 'no_player'; end if;
  if r.secret_hash <> encode(sha256(convert_to(coalesce(p_secret, ''), 'UTF8')), 'hex') then return 'forbidden'; end if;
  if now() - r.rl_at >= interval '1 minute' then
    update mindloop_players set rl_at = now(), rl_n = 1 where id = p_device;
  elsif r.rl_n >= p_max then
    return 'too_fast';
  else
    update mindloop_players set rl_n = rl_n + 1 where id = p_device;
  end if;
  return 'ok';
end $$;

-- Чистка: результаты старше 60 дней и чаты, где не были 60 дней. Не чаще раза в сутки (по дате в mindloop_meta).
create or replace function public.mindloop_cleanup()
returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  t date := public.mindloop_today();
begin
  if exists (select 1 from mindloop_meta where k = 'cleanup' and v = t::text) then return; end if;
  delete from mindloop_results where day < t - 60;
  delete from mindloop_chats where seen_at < now() - interval '60 days';
  insert into mindloop_meta (k, v) values ('cleanup', t::text) on conflict (k) do update set v = excluded.v;
end $$;

-- ---------- функции для игры ----------

-- Регистрация или смена имени. Новому игроку — случайный код приглашения. Ответ: {status, name, invite}.
-- status: ok / forbidden (чужой секрет) / bad_secret (короче 16 или длиннее 128 знаков).
create or replace function public.mindloop_register(p_device uuid, p_secret text, p_name text)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  nm text := public.mindloop_clean_name(p_name);
  g text;
  inv text;
begin
  if p_device is null or p_secret is null or char_length(p_secret) not between 16 and 128 then return jsonb_build_object('status', 'bad_secret'); end if;
  if not exists (select 1 from mindloop_players where id = p_device) then
    loop
      inv := substr(replace(gen_random_uuid()::text, '-', ''), 1, 10);
      exit when not exists (select 1 from mindloop_players where invite = inv);
    end loop;
    insert into mindloop_players (id, secret_hash, name, invite)
    values (p_device, encode(sha256(convert_to(p_secret, 'UTF8')), 'hex'), nm, inv)
    on conflict (id) do nothing;
  end if;
  g := public.mindloop_gate(p_device, p_secret, 30);
  if g <> 'ok' then return jsonb_build_object('status', case when g = 'no_player' then 'forbidden' else g end); end if;
  update mindloop_players set name = nm where id = p_device returning invite into inv;
  return jsonb_build_object('status', 'ok', 'name', nm, 'invite', inv);
end $$;

-- Результат дня. Только сегодня или вчера по Минску; один результат на игрока в день — первый, повтор не перезаписывает.
-- p_squares — три знака из g y r n; p_share — процент 0..100. Ответ: ok / exists / bad_day / bad_data / forbidden / too_fast.
create or replace function public.mindloop_submit(p_device uuid, p_secret text, p_day date, p_squares text, p_share int, p_streak int)
returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  g text := public.mindloop_gate(p_device, p_secret, 30);
  n int;
begin
  if g <> 'ok' then return case when g = 'no_player' then 'forbidden' else g end; end if;
  if p_day is null or p_day not between public.mindloop_today() - 1 and public.mindloop_today() then return 'bad_day'; end if;
  if p_squares is null or p_squares !~ '^[gyrn]{3}$' or p_share is null or p_share not between 0 and 100 then return 'bad_data'; end if;
  insert into mindloop_results (player_id, day, squares, share, streak)
  values (p_device, p_day, p_squares, p_share, greatest(0, least(coalesce(p_streak, 0), 3650)))
  on conflict (player_id, day) do nothing;
  get diagnostics n = row_count;
  perform public.mindloop_cleanup();
  return case when n = 1 then 'ok' else 'exists' end;
end $$;

-- Игрок открыл игру из этого чата Telegram (chat_instance), не больше 50 чатов. Ответ: ok / bad_chat / too_many / forbidden / too_fast.
create or replace function public.mindloop_chat_join(p_device uuid, p_secret text, p_chat text)
returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  g text := public.mindloop_gate(p_device, p_secret, 30);
begin
  if g <> 'ok' then return case when g = 'no_player' then 'forbidden' else g end; end if;
  if p_chat is null or p_chat !~ '^[0-9A-Za-z_-]{1,64}$' then return 'bad_chat'; end if;
  if exists (select 1 from mindloop_chats where player_id = p_device and chat = p_chat) then
    update mindloop_chats set seen_at = now() where player_id = p_device and chat = p_chat;
    return 'ok';
  end if;
  if (select count(*) from mindloop_chats where player_id = p_device) >= 50 then return 'too_many'; end if;
  insert into mindloop_chats (chat, player_id) values (p_chat, p_device) on conflict do nothing;
  return 'ok';
end $$;

-- Выйти из одного чата: участники больше не видят мой результат (если мы не друзья по приглашению). Ответ: ok / forbidden / too_fast.
create or replace function public.mindloop_chat_leave(p_device uuid, p_secret text, p_chat text)
returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  g text := public.mindloop_gate(p_device, p_secret, 30);
begin
  if g <> 'ok' then return case when g = 'no_player' then 'forbidden' else g end; end if;
  delete from mindloop_chats where player_id = p_device and chat = p_chat;
  return 'ok';
end $$;

-- Метка друга для списка: 16 знаков из sha256 пары «я:друг». По ней можно убрать друга, но нельзя узнать его номер.
create or replace function public.mindloop_ref(p_me uuid, p_other uuid)
returns text language sql immutable as $$
  select left(encode(sha256(convert_to(p_me::text || ':' || p_other::text, 'UTF8')), 'hex'), 16)
$$;

-- Убрать одного друга: связь пропадает у обоих. Ответ: ok / no_friend / forbidden / too_fast.
create or replace function public.mindloop_unfriend(p_device uuid, p_secret text, p_ref text)
returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  g text := public.mindloop_gate(p_device, p_secret, 30);
  o uuid;
begin
  if g <> 'ok' then return case when g = 'no_player' then 'forbidden' else g end; end if;
  select f.b into o from mindloop_friends f where f.a = p_device and public.mindloop_ref(p_device, f.b) = p_ref limit 1;
  if o is null then return 'no_friend'; end if;
  delete from mindloop_friends where (a = p_device and b = o) or (a = o and b = p_device);
  return 'ok';
end $$;

-- Принять приглашение по коду (10 знаков из ссылки без буквы f). Дружба двусторонняя. Не больше 200 друзей.
-- Ответ: {status, name}: ok / already / self / no_code / too_many / forbidden / too_fast.
create or replace function public.mindloop_accept_invite(p_device uuid, p_secret text, p_code text)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  g text := public.mindloop_gate(p_device, p_secret, 30);
  o mindloop_players;
begin
  if g <> 'ok' then return jsonb_build_object('status', case when g = 'no_player' then 'forbidden' else g end); end if;
  if p_code is null or p_code !~ '^[0-9a-f]{10}$' then return jsonb_build_object('status', 'no_code'); end if;
  select * into o from mindloop_players where invite = p_code;
  if not found then return jsonb_build_object('status', 'no_code'); end if;
  if o.id = p_device then return jsonb_build_object('status', 'self'); end if;
  if exists (select 1 from mindloop_friends where a = p_device and b = o.id) then return jsonb_build_object('status', 'already', 'name', o.name); end if;
  if (select count(*) from mindloop_friends where a = p_device) >= 200 or (select count(*) from mindloop_friends where a = o.id) >= 200 then
    return jsonb_build_object('status', 'too_many');
  end if;
  insert into mindloop_friends (a, b) values (p_device, o.id), (o.id, p_device) on conflict do nothing;
  return jsonb_build_object('status', 'ok', 'name', o.name);
end $$;

-- «Друзья сегодня»: ты, друзья по приглашению и все, кто открывал игру из тех же чатов. Не больше 50 строк:
-- сначала ты, потом сыгравшие сегодня (по проценту), потом остальные. Сравнивается только вызов дня.
-- Ответ: {status, day, invite, rows:[{name, squares, share, streak, played, me, ref}]}. ref — метка друга по приглашению (null — виден только из общего чата). У не сыгравших squares и share — null, streak — серия.
create or replace function public.mindloop_friends_today(p_device uuid, p_secret text)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  g text := public.mindloop_gate(p_device, p_secret, 30);
  t date := public.mindloop_today();
  inv text;
  rws jsonb;
begin
  if g <> 'ok' then return jsonb_build_object('status', case when g = 'no_player' then 'forbidden' else g end); end if;
  select invite into inv from mindloop_players where id = p_device;
  select coalesce(jsonb_agg(to_jsonb(x) - 'ord_me' - 'ord_share' order by x.ord_me, x.played desc, x.ord_share desc, x.name), '[]'::jsonb) into rws
  from (
    select p.name, case when r.day = t then r.squares end as squares, case when r.day = t then r.share end as share,
           coalesce(r.streak, 0) as streak, coalesce(r.day = t, false) as played, p.id = p_device as me,
           case when exists (select 1 from mindloop_friends fr where fr.a = p_device and fr.b = p.id) then public.mindloop_ref(p_device, p.id) end as ref,
           case when p.id = p_device then 0 else 1 end as ord_me, coalesce(case when r.day = t then r.share end, -1) as ord_share
      from mindloop_players p
      left join lateral (
        select day, squares, share, streak from mindloop_results
         where player_id = p.id and day >= t - 1 order by day desc limit 1
      ) r on true
     where p.id = p_device
        or p.id in (select f.b from mindloop_friends f where f.a = p_device)
        or p.id in (select c2.player_id from mindloop_chats c1 join mindloop_chats c2 on c2.chat = c1.chat where c1.player_id = p_device)
     order by (p.id = p_device) desc, coalesce(r.day = t, false) desc, coalesce(case when r.day = t then r.share end, -1) desc, p.name
     limit 50
  ) x;
  return jsonb_build_object('status', 'ok', 'day', t, 'invite', inv, 'rows', rws);
end $$;

-- Удалить себя: имя, результаты, связи. Ответ: ok / forbidden / too_fast.
create or replace function public.mindloop_delete_me(p_device uuid, p_secret text)
returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  g text := public.mindloop_gate(p_device, p_secret, 30);
begin
  if g <> 'ok' then return case when g = 'no_player' then 'forbidden' else g end; end if;
  delete from mindloop_players where id = p_device; -- результаты, чаты и дружбы уходят каскадом
  return 'ok';
end $$;

-- ---------- права: Supabase по умолчанию даёт EXECUTE ролям anon и authenticated; отзываем у каждой, потом открываем нужные ----------
revoke execute on function public.mindloop_bad_name(text)                                      from public, anon, authenticated;
revoke execute on function public.mindloop_clean_name(text)                                    from public, anon, authenticated;
revoke execute on function public.mindloop_today()                                             from public, anon, authenticated;
revoke execute on function public.mindloop_gate(uuid, text, int)                               from public, anon, authenticated;
revoke execute on function public.mindloop_cleanup()                                           from public, anon, authenticated;
revoke execute on function public.mindloop_register(uuid, text, text)                          from public, anon, authenticated;
revoke execute on function public.mindloop_submit(uuid, text, date, text, int, int)            from public, anon, authenticated;
revoke execute on function public.mindloop_chat_join(uuid, text, text)                         from public, anon, authenticated;
revoke execute on function public.mindloop_ref(uuid, uuid)                                     from public, anon, authenticated;
revoke execute on function public.mindloop_chat_leave(uuid, text, text)                        from public, anon, authenticated;
revoke execute on function public.mindloop_unfriend(uuid, text, text)                          from public, anon, authenticated;
revoke execute on function public.mindloop_accept_invite(uuid, text, text)                     from public, anon, authenticated;
revoke execute on function public.mindloop_friends_today(uuid, text)                           from public, anon, authenticated;
revoke execute on function public.mindloop_delete_me(uuid, text)                               from public, anon, authenticated;
grant execute on function public.mindloop_register(uuid, text, text)                           to anon, authenticated;
grant execute on function public.mindloop_submit(uuid, text, date, text, int, int)             to anon, authenticated;
grant execute on function public.mindloop_chat_join(uuid, text, text)                          to anon, authenticated;
grant execute on function public.mindloop_chat_leave(uuid, text, text)                         to anon, authenticated;
grant execute on function public.mindloop_unfriend(uuid, text, text)                           to anon, authenticated;
grant execute on function public.mindloop_accept_invite(uuid, text, text)                      to anon, authenticated;
grant execute on function public.mindloop_friends_today(uuid, text)                            to anon, authenticated;
grant execute on function public.mindloop_delete_me(uuid, text)                                to anon, authenticated;
