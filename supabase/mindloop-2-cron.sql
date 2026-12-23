-- Mindloop 2.0: расписание напоминаний. Запускать ПОСЛЕДНИМ, когда новая функция mindloop-bot уже стоит.
-- Каждые 5 минут с 19:00 до 19:55 по Минску (16 UTC) будит бота. Кому писать, решает база; дважды за день никому.
-- Секрета в вызове нет: лишний вызов ничего не меняет. Чужие расписания (hamster-*) не трогаем.
-- Выключить: select cron.unschedule('mindloop-remind');
select cron.schedule('mindloop-remind', '*/5 16 * * *',
  $$select net.http_post(url := 'https://kpeulpgrojmcxqizgdhy.supabase.co/functions/v1/mindloop-bot?tick=1', body := '{}'::jsonb)$$);
