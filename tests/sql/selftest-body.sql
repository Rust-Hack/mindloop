do $$
#variable_conflict use_variable
declare
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c uuid := gen_random_uuid(); d uuid := gen_random_uuid(); z uuid := gen_random_uuid();
  sa text := 'selftest-secret-aaaaaaaa'; sb text := 'selftest-secret-bbbbbbbb'; sc text := 'selftest-secret-cccccccc';
  sd text := 'selftest-secret-dddddddd'; sz text := 'selftest-secret-zzzzzzzz';
  t date := public.mindloop_today();
  r jsonb; s text; ia text; i int; n int; prev int;
begin
  -- 1) плохие слова и чистка имени
  if not public.mindloop_bad_name('Хуй') or not public.mindloop_bad_name('fuck') or not public.mindloop_bad_name('пи3да') then raise exception 'ПРОВЕРКА 1а НЕ ПРОЙДЕНА (плохие слова не найдены)'; end if;
  if public.mindloop_bad_name('Хлебников') or public.mindloop_bad_name('Анна-Мария') or public.mindloop_bad_name('Ilya') then raise exception 'ПРОВЕРКА 1б НЕ ПРОЙДЕНА (хорошее имя отвергнуто)'; end if;
  if public.mindloop_clean_name('  Анна   Мария <b>') <> 'Анна Мария b' then raise exception 'ПРОВЕРКА 1в НЕ ПРОЙДЕНА (чистка): %', public.mindloop_clean_name('  Анна   Мария <b>'); end if;
  if public.mindloop_clean_name(repeat('я', 40)) <> repeat('я', 24) then raise exception 'ПРОВЕРКА 1г НЕ ПРОЙДЕНА (длина)'; end if;
  if public.mindloop_clean_name('') <> 'Игрок' or public.mindloop_clean_name(null) <> 'Игрок' or public.mindloop_clean_name('хуй') <> 'Игрок' then raise exception 'ПРОВЕРКА 1д НЕ ПРОЙДЕНА (запасное имя)'; end if;

  -- 2) регистрация
  r := public.mindloop_register(a, sa, 'Анна');
  if r->>'status' <> 'ok' or r->>'name' <> 'Анна' or (r->>'invite') !~ '^[0-9a-f]{10}$' then raise exception 'ПРОВЕРКА 2а НЕ ПРОЙДЕНА (регистрация): %', r; end if;
  ia := r->>'invite';
  if public.mindloop_register(a, 'selftest-secret-wrongwrong', 'Взлом')->>'status' <> 'forbidden' then raise exception 'ПРОВЕРКА 2б НЕ ПРОЙДЕНА (чужой секрет принят)'; end if;
  if (select name from mindloop_players where id = a) <> 'Анна' then raise exception 'ПРОВЕРКА 2б2 НЕ ПРОЙДЕНА (имя изменено чужим)'; end if;
  if public.mindloop_register(gen_random_uuid(), 'short', 'Имя')->>'status' <> 'bad_secret' then raise exception 'ПРОВЕРКА 2в НЕ ПРОЙДЕНА (короткий секрет)'; end if;
  r := public.mindloop_register(a, sa, 'хуй');
  if r->>'name' <> 'Игрок' or r->>'invite' <> ia then raise exception 'ПРОВЕРКА 2г НЕ ПРОЙДЕНА (плохое имя / код приглашения сменился): %', r; end if;
  r := public.mindloop_register(a, sa, 'Анна');
  r := public.mindloop_register(b, sb, 'Боря');
  r := public.mindloop_register(c, sc, 'Вера');
  r := public.mindloop_register(d, sd, 'Дима');
  if (select count(*) from mindloop_players where id in (a, b, c, d)) <> 4 then raise exception 'ПРОВЕРКА 2д НЕ ПРОЙДЕНА (игроки)'; end if;

  -- 3) результат дня
  if public.mindloop_submit(a, sa, t, 'gyr', 67, 3) <> 'ok' then raise exception 'ПРОВЕРКА 3а НЕ ПРОЙДЕНА (отправка)'; end if;
  if public.mindloop_submit(a, sa, t, 'ggg', 100, 9) <> 'exists' then raise exception 'ПРОВЕРКА 3б НЕ ПРОЙДЕНА (повтор должен быть exists)'; end if;
  if (select squares || share::text || streak::text from mindloop_results where player_id = a and day = t) <> 'gyr673' then raise exception 'ПРОВЕРКА 3в НЕ ПРОЙДЕНА (повтор перезаписал первый результат)'; end if;
  if public.mindloop_submit(a, sa, t + 1, 'gyr', 50, 1) <> 'bad_day' or public.mindloop_submit(a, sa, t - 5, 'gyr', 50, 1) <> 'bad_day' then raise exception 'ПРОВЕРКА 3г НЕ ПРОЙДЕНА (чужая дата)'; end if;
  if public.mindloop_submit(a, sa, t - 1, 'gy', 50, 1) <> 'bad_data' or public.mindloop_submit(a, sa, t - 1, 'gyr', 101, 1) <> 'bad_data' or public.mindloop_submit(a, sa, t - 1, 'gyx', 50, 1) <> 'bad_data' then raise exception 'ПРОВЕРКА 3д НЕ ПРОЙДЕНА (плохие данные приняты)'; end if;
  if public.mindloop_submit(a, 'selftest-secret-wrongwrong', t - 1, 'gyr', 50, 1) <> 'forbidden' or public.mindloop_submit(gen_random_uuid(), sa, t - 1, 'gyr', 50, 1) <> 'forbidden' then raise exception 'ПРОВЕРКА 3е НЕ ПРОЙДЕНА (чужой секрет / нет игрока)'; end if;
  if public.mindloop_submit(b, sb, t, 'ggg', 100, 1) <> 'ok' then raise exception 'ПРОВЕРКА 3ж НЕ ПРОЙДЕНА (отправка Б)'; end if;
  if public.mindloop_submit(a, sa, t - 1, 'rrr', 10, 2) <> 'ok' then raise exception 'ПРОВЕРКА 3з НЕ ПРОЙДЕНА (вчерашний день)'; end if;

  -- 4) чат
  if public.mindloop_chat_join(a, sa, 'abc_-123') <> 'ok' or public.mindloop_chat_join(a, sa, 'abc_-123') <> 'ok' then raise exception 'ПРОВЕРКА 4а НЕ ПРОЙДЕНА (вход в чат)'; end if;
  if public.mindloop_chat_join(a, sa, 'плохой чат!') <> 'bad_chat' or public.mindloop_chat_join(a, sa, null) <> 'bad_chat' then raise exception 'ПРОВЕРКА 4б НЕ ПРОЙДЕНА (плохой чат)'; end if;
  if public.mindloop_chat_join(a, 'selftest-secret-wrongwrong', 'abc_-123') <> 'forbidden' then raise exception 'ПРОВЕРКА 4в НЕ ПРОЙДЕНА (чужой секрет)'; end if;
  if (select count(*) from mindloop_chats where player_id = a) <> 1 then raise exception 'ПРОВЕРКА 4г НЕ ПРОЙДЕНА (повторный вход создал дубль)'; end if;
  insert into mindloop_chats (chat, player_id) select 'bulk' || g, d from generate_series(1, 50) g;
  if public.mindloop_chat_join(d, sd, 'one-more') <> 'too_many' then raise exception 'ПРОВЕРКА 4д НЕ ПРОЙДЕНА (больше 50 чатов)'; end if;
  delete from mindloop_chats where player_id = d;
  if public.mindloop_chat_join(c, sc, 'abc_-123') <> 'ok' then raise exception 'ПРОВЕРКА 4е НЕ ПРОЙДЕНА (вход В)'; end if;

  -- 5) приглашение и список
  r := public.mindloop_accept_invite(b, sb, ia);
  if r->>'status' <> 'ok' or r->>'name' <> 'Анна' then raise exception 'ПРОВЕРКА 5а НЕ ПРОЙДЕНА (приглашение): %', r; end if;
  if public.mindloop_accept_invite(b, sb, ia)->>'status' <> 'already' then raise exception 'ПРОВЕРКА 5б НЕ ПРОЙДЕНА (повтор)'; end if;
  if public.mindloop_accept_invite(a, sa, ia)->>'status' <> 'self' then raise exception 'ПРОВЕРКА 5в НЕ ПРОЙДЕНА (сам себя)'; end if;
  if public.mindloop_accept_invite(a, sa, 'ffffffffff')->>'status' <> 'no_code' or public.mindloop_accept_invite(a, sa, 'x')->>'status' <> 'no_code' then raise exception 'ПРОВЕРКА 5г НЕ ПРОЙДЕНА (неизвестный код)'; end if;
  if public.mindloop_accept_invite(a, 'selftest-secret-wrongwrong', ia)->>'status' <> 'forbidden' then raise exception 'ПРОВЕРКА 5д НЕ ПРОЙДЕНА (чужой секрет)'; end if;
  if (select count(*) from mindloop_friends where mindloop_friends.a in (a, b) and mindloop_friends.b in (a, b)) <> 2 then raise exception 'ПРОВЕРКА 5е НЕ ПРОЙДЕНА (дружба не двусторонняя)'; end if;

  r := public.mindloop_friends_today(a, sa);
  if r->>'status' <> 'ok' or r->>'day' <> t::text or r->>'invite' <> ia then raise exception 'ПРОВЕРКА 5ж НЕ ПРОЙДЕНА (друзья): %', r; end if;
  -- у А: он сам, друг Б (по приглашению), Вера (тот же чат). Дима — чужой.
  if jsonb_array_length(r->'rows') <> 3 then raise exception 'ПРОВЕРКА 5з НЕ ПРОЙДЕНА (должно быть 3 строки): %', r->'rows'; end if;
  if (r->'rows'->0->>'me')::boolean is not true or r->'rows'->0->>'name' <> 'Анна' or r->'rows'->0->>'squares' <> 'gyr' or (r->'rows'->0->>'share')::int <> 67 then raise exception 'ПРОВЕРКА 5и НЕ ПРОЙДЕНА (первая строка — я): %', r->'rows'->0; end if;
  if r->'rows'->1->>'name' <> 'Боря' or (r->'rows'->1->>'played')::boolean is not true or r->'rows'->1->>'squares' <> 'ggg' then raise exception 'ПРОВЕРКА 5к НЕ ПРОЙДЕНА (второй — Боря, сыграл): %', r->'rows'->1; end if;
  if r->'rows'->2->>'name' <> 'Вера' or (r->'rows'->2->>'played')::boolean is not false or (r->'rows'->2->'squares') <> 'null'::jsonb then raise exception 'ПРОВЕРКА 5л НЕ ПРОЙДЕНА (третья — Вера, не играла): %', r->'rows'->2; end if;
  if r::text like '%Дима%' or r::text like '%secret%' or r::text like '%' || b::text || '%' then raise exception 'ПРОВЕРКА 5м НЕ ПРОЙДЕНА (в ответе чужой игрок, секрет или номер)'; end if;
  -- у Б: он, А (друг); Вера не видна (Б не в чате, не друг)
  r := public.mindloop_friends_today(b, sb);
  if jsonb_array_length(r->'rows') <> 2 or r::text like '%Вера%' then raise exception 'ПРОВЕРКА 5н НЕ ПРОЙДЕНА (список Б): %', r; end if;
  if public.mindloop_friends_today(a, 'selftest-secret-wrongwrong')->>'status' <> 'forbidden' or public.mindloop_friends_today(gen_random_uuid(), sa)->>'status' <> 'forbidden' then raise exception 'ПРОВЕРКА 5о НЕ ПРОЙДЕНА (список без права)'; end if;

  -- 5п) убрать одного друга и выйти из одного чата (Вера и Дима: друзья и общий чат «двое»)
  select invite into s from mindloop_players where id = c;
  if public.mindloop_accept_invite(d, sd, s)->>'status' <> 'ok' then raise exception 'ПРОВЕРКА 5п1 НЕ ПРОЙДЕНА (Дима и Вера не подружились)'; end if;
  if public.mindloop_chat_join(d, sd, 'dvoe') <> 'ok' or public.mindloop_chat_join(c, sc, 'dvoe') <> 'ok' then raise exception 'ПРОВЕРКА 5п2 НЕ ПРОЙДЕНА (чат «двое»)'; end if;
  select e->>'ref' into s from jsonb_array_elements(public.mindloop_friends_today(d, sd)->'rows') e where e->>'name' = 'Вера';
  if s is null or s !~ '^[0-9a-f]{16}$' then raise exception 'ПРОВЕРКА 5п3 НЕ ПРОЙДЕНА (нет метки друга): %', s; end if;
  if public.mindloop_unfriend(d, 'selftest-secret-wrongwrong', s) <> 'forbidden' or public.mindloop_unfriend(d, sd, 'ffffffffffffffff') <> 'no_friend' or public.mindloop_unfriend(c, sc, s) <> 'no_friend' then raise exception 'ПРОВЕРКА 5п4 НЕ ПРОЙДЕНА (чужой секрет или чужая метка)'; end if;
  if public.mindloop_unfriend(d, sd, s) <> 'ok' then raise exception 'ПРОВЕРКА 5п5 НЕ ПРОЙДЕНА (убрать друга)'; end if;
  if exists (select 1 from mindloop_friends f where (f.a = c and f.b = d) or (f.a = d and f.b = c)) then raise exception 'ПРОВЕРКА 5п6 НЕ ПРОЙДЕНА (связь осталась)'; end if;
  select e::text into s from jsonb_array_elements(public.mindloop_friends_today(d, sd)->'rows') e where e->>'name' = 'Вера';
  if s is null or (s::jsonb->'ref') <> 'null'::jsonb then raise exception 'ПРОВЕРКА 5п7 НЕ ПРОЙДЕНА (из общего чата Вера видна, но без метки друга): %', s; end if;
  if public.mindloop_chat_leave(d, 'selftest-secret-wrongwrong', 'dvoe') <> 'forbidden' or public.mindloop_chat_leave(d, sd, 'dvoe') <> 'ok' then raise exception 'ПРОВЕРКА 5п8 НЕ ПРОЙДЕНА (выход из чата)'; end if;
  if public.mindloop_friends_today(d, sd)::text like '%Вера%' or public.mindloop_friends_today(c, sc)::text like '%Дима%' then raise exception 'ПРОВЕРКА 5п9 НЕ ПРОЙДЕНА (после выхода из чата ещё видны)'; end if;
  if public.mindloop_chat_leave(c, sc, 'dvoe') <> 'ok' or not exists (select 1 from mindloop_chats where player_id = c and chat = 'abc_-123') then raise exception 'ПРОВЕРКА 5п10 НЕ ПРОЙДЕНА (вышли не из того чата)'; end if;

  -- 6) не больше 50 строк, я первым, сыгравшие по проценту, потом не игравшие
  insert into mindloop_players (id, secret_hash, name, invite)
    select gen_random_uuid(), 'x', 'Игрок' || g, substr(md5('t' || g), 1, 10) from generate_series(1, 60) g;
  insert into mindloop_chats (chat, player_id) select 'abc_-123', id from mindloop_players where name like 'Игрок%' and name <> 'Игрок' and secret_hash = 'x';
  insert into mindloop_results (player_id, day, squares, share, streak)
    select id, t, 'gyr', (substr(name, 6)::int * 7) % 101, 1 from mindloop_players where secret_hash = 'x' and substr(name, 6)::int <= 40;
  r := public.mindloop_friends_today(a, sa);
  if jsonb_array_length(r->'rows') <> 50 then raise exception 'ПРОВЕРКА 6а НЕ ПРОЙДЕНА (не 50 строк): %', jsonb_array_length(r->'rows'); end if;
  if (r->'rows'->0->>'me')::boolean is not true then raise exception 'ПРОВЕРКА 6б НЕ ПРОЙДЕНА (я не первый)'; end if;
  prev := 1000;
  for i in 1 .. 49 loop
    if (r->'rows'->i->>'played')::boolean then
      if (r->'rows'->i->>'share')::int > prev then raise exception 'ПРОВЕРКА 6в НЕ ПРОЙДЕНА (порядок по проценту, строка %)', i; end if;
      prev := (r->'rows'->i->>'share')::int;
    else
      prev := -1;
    end if;
  end loop;
  select count(*) into n from jsonb_array_elements(r->'rows') e where (e->>'me')::boolean;
  if n <> 1 then raise exception 'ПРОВЕРКА 6г НЕ ПРОЙДЕНА (моя строка не одна)'; end if;

  -- 7) ограничение частоты: больше 30 вызовов в минуту — too_fast
  r := public.mindloop_register(z, sz, 'Зина');
  s := 'ok';
  for i in 1 .. 40 loop
    s := public.mindloop_chat_join(z, sz, 'rate');
    exit when s <> 'ok';
  end loop;
  if s <> 'too_fast' then raise exception 'ПРОВЕРКА 7 НЕ ПРОЙДЕНА (нет ограничения частоты): %', s; end if;

  -- 8) чистка: результат 70 дней назад удаляется при отправке (раз в сутки), свежие остаются
  insert into mindloop_results (player_id, day, squares, share, streak) values (c, t - 70, 'rrr', 5, 0), (c, t - 30, 'ggg', 90, 1);
  delete from mindloop_meta where k = 'cleanup';
  if public.mindloop_submit(c, sc, t, 'yyy', 70, 1) <> 'ok' then raise exception 'ПРОВЕРКА 8а НЕ ПРОЙДЕНА (отправка В)'; end if;
  if exists (select 1 from mindloop_results where day < t - 60) then raise exception 'ПРОВЕРКА 8б НЕ ПРОЙДЕНА (старое не удалено)'; end if;
  if not exists (select 1 from mindloop_results where player_id = c and day = t - 30) then raise exception 'ПРОВЕРКА 8в НЕ ПРОЙДЕНА (свежее удалено)'; end if;

  -- 9) удалить себя: Б исчез отовсюду
  if public.mindloop_delete_me(b, 'selftest-secret-wrongwrong') <> 'forbidden' then raise exception 'ПРОВЕРКА 9а НЕ ПРОЙДЕНА (чужой удалил)'; end if;
  if public.mindloop_delete_me(b, sb) <> 'ok' then raise exception 'ПРОВЕРКА 9б НЕ ПРОЙДЕНА (удаление)'; end if;
  if exists (select 1 from mindloop_players where id = b) or exists (select 1 from mindloop_results where player_id = b)
     or exists (select 1 from mindloop_friends where mindloop_friends.a = b or mindloop_friends.b = b) or exists (select 1 from mindloop_chats where player_id = b) then raise exception 'ПРОВЕРКА 9в НЕ ПРОЙДЕНА (остались данные Б)'; end if;
  r := public.mindloop_friends_today(a, sa);
  if r::text like '%Боря%' then raise exception 'ПРОВЕРКА 9г НЕ ПРОЙДЕНА (Боря в списке после удаления)'; end if;
  if public.mindloop_friends_today(b, sb)->>'status' <> 'forbidden' then raise exception 'ПРОВЕРКА 9д НЕ ПРОЙДЕНА (удалённый ещё входит)'; end if;

  -- 10) права: RLS включён, у anon нет прав на таблицы; служебные функции anon не вызвать, наружные — можно
  if (select count(*) from pg_class where oid in ('public.mindloop_players'::regclass, 'public.mindloop_results'::regclass, 'public.mindloop_chats'::regclass, 'public.mindloop_friends'::regclass, 'public.mindloop_meta'::regclass) and relrowsecurity) <> 5 then raise exception 'ПРОВЕРКА 10а НЕ ПРОЙДЕНА (RLS выключен)'; end if;
  if exists (select 1 from (values ('public.mindloop_players'), ('public.mindloop_results'), ('public.mindloop_chats'), ('public.mindloop_friends'), ('public.mindloop_meta')) t2(x),
                            (values ('anon'), ('authenticated')) ro(rl), (values ('select'), ('insert'), ('update'), ('delete')) pr(p)
             where has_table_privilege(ro.rl, t2.x, pr.p)) then raise exception 'ПРОВЕРКА 10б НЕ ПРОЙДЕНА (у anon/authenticated есть права на таблицы)'; end if;
  if exists (select 1 from (values ('public.mindloop_bad_name(text)'), ('public.mindloop_clean_name(text)'), ('public.mindloop_today()'), ('public.mindloop_gate(uuid,text,int)'), ('public.mindloop_cleanup()'), ('public.mindloop_ref(uuid,uuid)')) f(x),
                            (values ('anon'), ('authenticated')) ro(rl)
             where has_function_privilege(ro.rl, f.x, 'execute')) then raise exception 'ПРОВЕРКА 10в НЕ ПРОЙДЕНА (служебную функцию можно вызвать из сети)'; end if;
  if exists (select 1 from (values ('public.mindloop_register(uuid,text,text)'), ('public.mindloop_submit(uuid,text,date,text,int,int)'), ('public.mindloop_chat_join(uuid,text,text)'),
                                   ('public.mindloop_chat_leave(uuid,text,text)'), ('public.mindloop_unfriend(uuid,text,text)'), ('public.mindloop_accept_invite(uuid,text,text)'), ('public.mindloop_friends_today(uuid,text)'), ('public.mindloop_delete_me(uuid,text)')) f(x),
                            (values ('anon'), ('authenticated')) ro(rl)
             where not has_function_privilege(ro.rl, f.x, 'execute')) then raise exception 'ПРОВЕРКА 10г НЕ ПРОЙДЕНА (наружная функция закрыта)'; end if;
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'mindloop\_%'
               and has_function_privilege('public', p.oid, 'execute')) then raise exception 'ПРОВЕРКА 10д НЕ ПРОЙДЕНА (функцию может вызвать любая роль)'; end if;

  raise exception 'ALL_OK';
end $$;
