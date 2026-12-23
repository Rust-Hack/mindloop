// «Что нового»: одна короткая строка после обновления, один раз. Новичку не показываем: для него всё новое.
import type { SaveData } from '../storage'

/** Метка в `seenHowTo`. Меняем только вместе с текстом, когда новость действительно важна игроку. */
export const NEWS_KEY = 'news-1.8'
export const NEWS_TEXT = 'После вызова можно сыграть ещё, без зачёта. А в «Настройках» включаются напоминания.'

/** Играл до обновления и новость ещё не закрывал. */
export const hasNews = (s: Pick<SaveData, 'days' | 'seenHowTo'>, date: string): boolean =>
  !s.seenHowTo[NEWS_KEY] && Object.keys(s.days).some((d) => d < date)
