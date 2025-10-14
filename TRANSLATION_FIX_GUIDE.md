# Translation Data Fix Guide

## Проблема

При первоначальной генерации данных AI заполнял поле `learning_text` транскрипцией вместо перевода на язык изучения.

### Пример проблемы (пара ES → HI):
```json
// НЕПРАВИЛЬНО:
{
  "native": "Hola",           // Испанский
  "learning": "namaste",      // ❌ Транскрипция вместо хинди!
  "transcription": "namaste"
}

// ПРАВИЛЬНО:
{
  "native": "Hola",           // Испанский
  "learning": "नमस्ते",        // ✅ Хинди в деванагари
  "transcription": "namaste"  // ✅ Латинская транскрипция
}
```

## Что было исправлено

### 1. Улучшен промпт для AI ([generateInitialDataService.js](./api/services/generateInitialDataService.js))

**Изменения:**
- Добавлены четкие примеры для каждого поля
- Явно указано, что `learning` должен быть в оригинальной письменности языка
- Добавлены примеры ПРАВИЛЬНОГО и НЕПРАВИЛЬНОГО формата
- Усилены инструкции по разделению `learning` и `transcription`

### 2. Добавлена валидация данных

**Новые функции валидации:**

```javascript
// Проверка письменности
isLatinScript(text)
// Возвращает true если текст использует латиницу

// Валидация поля learning
isValidLearningField(learningText, transcription, languageCode)
// Проверяет что для языков с нелатинской письменностью
// поле learning не содержит латиницу
```

**Языки требующие транскрипцию:**
- `hi` - Hindi (हिन्दी → Devanagari)
- `ar` - Arabic (العربية → Arabic script)
- `zh` - Chinese (中文 → Hanzi)
- `ja` - Japanese (日本語 → Kanji/Kana)
- `ru` - Russian (Русский → Cyrillic)

### 3. Созданы тесты ([__tests__/generateInitialData.test.js](./__tests__/generateInitialData.test.js))

Тесты проверяют:
- Правильность определения письменности
- Структуру переводов
- Критичные случаи (ES→HI, EN→AR, FR→JA и т.д.)
- Валидацию транскрипций

**Запуск тестов:**
```bash
npm test -- generateInitialData.test.js
```

### 4. Создан скрипт исправления данных ([scripts/fixTranslationData.js](./scripts/fixTranslationData.js))

## Как исправить существующие данные

### Вариант 1: Dry Run (без изменений БД)

Сначала проверьте что будет исправлено:

```bash
cd German-Phrase-Practice-Back
node scripts/fixTranslationData.js --dry-run
```

Для конкретного пользователя:
```bash
node scripts/fixTranslationData.js --dry-run --user-id=YOUR_USER_ID
```

### Вариант 2: Исправление данных

**⚠️ ВНИМАНИЕ: Это изменит данные в базе!**

```bash
# Для всех пользователей
node scripts/fixTranslationData.js

# Для конкретного пользователя
node scripts/fixTranslationData.js --user-id=YOUR_USER_ID
```

### Что делает скрипт:

1. **Находит проблемные фразы:**
   - Определяет языковую пару пользователя
   - Проверяет нужна ли транскрипция для языка изучения
   - Находит фразы где `learning_text` в латинице (но не должен быть)

2. **Регенерирует переводы:**
   - Использует улучшенный промпт
   - Генерирует правильные переводы через Gemini AI
   - Валидирует результат

3. **Обновляет базу данных:**
   - Обновляет `learning_text` на правильный перевод
   - Обновляет `transcription` если нужно
   - Логирует все изменения

### Пример вывода:

```
================================================================================
PHRASE TRANSLATION FIX SCRIPT
================================================================================
Mode: DRY RUN
Target: All users
================================================================================

⚠️  DRY RUN MODE: No changes will be made to the database

Found 3 users to check

================================================================================
Processing user: 550e8400-e29b-41d4-a716-446655440000
================================================================================

Language pair: Spanish → Hindi
🔍 Checking phrases for issues...

Total phrases: 140
Phrases needing fix: 87

--------------------------------------------------------------------------------
Phrase ID: 123e4567-e89b-12d3-a456-426614174000
Native: Hola
Learning (WRONG): namaste
Transcription: namaste
[DRY RUN] Would regenerate translation for this phrase
--------------------------------------------------------------------------------

================================================================================
Summary for user 550e8400-e29b-41d4-a716-446655440000:
Fixed: 87
Errors: 0
================================================================================

================================================================================
FINAL SUMMARY
================================================================================
Total phrases fixed: 87
Total errors: 0
================================================================================

✅ Dry run complete. Run without --dry-run to apply changes.
```

## Вариант 3: Полная очистка и регенерация

Если вы хотите полностью очистить и регенерировать данные:

### Шаг 1: Удалить существующие данные (через Supabase Dashboard)

```sql
-- Удалить все фразы для конкретного пользователя
DELETE FROM phrases WHERE user_id = 'YOUR_USER_ID';

-- Удалить все категории для конкретного пользователя
DELETE FROM categories WHERE user_id = 'YOUR_USER_ID';
```

### Шаг 2: Регенерировать через API

```bash
curl -X POST https://your-api-url/api/initial-data/load \
  -H "Authorization: Bearer YOUR_TOKEN"
```

Или через фронтенд приложения - просто нажмите кнопку "Load Initial Data" снова.

## Проверка результатов

После исправления данных, проверьте несколько фраз вручную:

```sql
-- Проверить фразы для языков с нелатинской письменностью
SELECT
  id,
  native_text,
  learning_text,
  transcription
FROM phrases
WHERE user_id = 'YOUR_USER_ID'
LIMIT 10;
```

**Правильный результат для ES→HI:**
```
| native_text | learning_text | transcription |
|-------------|---------------|---------------|
| Hola        | नमस्ते         | namaste      |
| Adiós       | अलविदा         | alvida       |
| Por favor   | कृपया          | kripya       |
```

**НЕправильный результат (если еще не исправлено):**
```
| native_text | learning_text | transcription |
|-------------|---------------|---------------|
| Hola        | namaste       | namaste      | ❌
| Adiós       | alvida        | alvida       | ❌
| Por favor   | kripya        | kripya       | ❌
```

## Предотвращение проблемы в будущем

### 1. Тесты перед деплоем

```bash
npm test
```

### 2. Ревью сгенерированных данных

После генерации новых данных, выборочно проверьте несколько фраз в UI.

### 3. Мониторинг

Добавьте в CI/CD проверку:
```bash
# В GitHub Actions или другой CI
npm run test:translation-validation
```

## Технические детали

### Определение письменности

```javascript
function isLatinScript(text) {
  const cleanText = text.replace(/[\s\d\p{P}]/gu, "");
  const latinChars = (cleanText.match(/[\p{Script=Latin}]/gu) || []).length;
  return latinChars / cleanText.length > 0.8;
}
```

### Языки с нелатинской письменностью

```javascript
const NEEDS_TRANSCRIPTION = ["zh", "ja", "ar", "ru", "hi"];
```

### Структура данных

```typescript
interface Phrase {
  id: string;
  user_id: string;
  native_text: string;        // На родном языке пользователя
  learning_text: string;      // На языке изучения (в оригинальной письменности!)
  transcription?: string;     // Латинская транскрипция (только для нелатинских языков)
  category_id: string;
  context?: string;
  // ... другие поля SRS
}
```

## FAQ

**Q: Можно ли запустить скрипт несколько раз?**
A: Да, скрипт идемпотентный - он пропустит уже исправленные фразы.

**Q: Что если у меня нет GEMINI_API_KEY?**
A: Вам нужен API ключ Google Gemini. Получите его на https://makersuite.google.com/app/apikey

**Q: Скрипт долго работает, это нормально?**
A: Да, между запросами к AI есть задержка 1 секунда для избежания rate limiting. Для 100 фраз это займет ~2 минуты.

**Q: Можно ли откатить изменения?**
A: Создайте бэкап БД перед запуском:
```bash
# В Supabase Dashboard: Database → Backups
```

**Q: Как проверить что все исправлено?**
A: Запустите скрипт с `--dry-run` - если выводит "0 phrases needing fix", значит все исправлено.

## Поддержка

Если возникли проблемы:
1. Проверьте логи скрипта
2. Проверьте `.env` файл (SUPABASE_URL, SUPABASE_ANON_KEY, GEMINI_API_KEY)
3. Убедитесь что Supabase доступен
4. Проверьте квоты Gemini API

## Changelog

**2025-10-14:**
- Создан улучшенный промпт с явными инструкциями
- Добавлена валидация письменности
- Созданы тесты для предотвращения регрессии
- Создан скрипт автоматического исправления данных
