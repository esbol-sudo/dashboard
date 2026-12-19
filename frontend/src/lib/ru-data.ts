/**
 * Built-in names that are stored in the data in English (categories, columns, badges) and
 * messages from the server. Anything that isn't here is the user's own text and stays as is.
 */
export const ruData: Record<string, string> = {
  // task columns and the first project
  Backlog: "Бэклог",
  "To do": "К выполнению",
  "In progress": "В работе",
  Done: "Готово",
  Tasks: "Задачи",

  // money
  Food: "Еда",
  Cafes: "Кафе",
  Transport: "Транспорт",
  Housing: "Жильё",
  Health: "Здоровье",
  Sport: "Спорт",
  Clothes: "Одежда",
  Entertainment: "Развлечения",
  Subscriptions: "Подписки",
  Salary: "Зарплата",
  Freelance: "Фриланс",
  Gift: "Подарок",
  Refund: "Возврат",

  // workouts
  Gym: "Зал",
  Running: "Бег",
  Walking: "Ходьба",
  Football: "Футбол",
  Swimming: "Плавание",
  Cycling: "Велосипед",
  Yoga: "Йога",

  // dhikr
  SubhanAllah: "СубханАллах",
  Alhamdulillah: "Альхамдулиллях",
  "Allahu Akbar": "Аллаху Акбар",

  // units of learning
  pages: "стр.",
  lessons: "уроков",
  chapters: "глав",
  videos: "видео",
  hours: "ч",

  // levels
  Rookie: "Новичок",
  Starter: "Первые шаги",
  Consistent: "Постоянство",
  Committed: "Настрой",
  Disciplined: "Дисциплина",
  Focused: "Фокус",
  Relentless: "Упорство",
  Unstoppable: "Не остановить",
  Master: "Мастер",
  Legend: "Легенда",

  // badges
  "Warm-up": "Разминка",
  "A 3-day streak on any habit": "Серия 3 дня в любой привычке",
  "On fire": "В ударе",
  "A 7-day streak": "Серия 7 дней",
  "Iron will": "Железная воля",
  "A 30-day streak": "Серия 30 дней",
  Centurion: "Центурион",
  "A 100-day streak": "Серия 100 дней",
  "Perfect day": "Идеальный день",
  "Every habit due today, done": "Все привычки за день выполнены",
  "Perfect week": "Идеальная неделя",
  "7 perfect days in a row": "7 идеальных дней подряд",
  Fifty: "Полсотни",
  "50 check-ins": "50 отметок",
  "Habit machine": "Машина привычек",
  "250 check-ins": "250 отметок",
  "Reach level 5": "Достигни уровня 5",

  // server messages
  "Not found": "Не найдено",
  "Question not found": "Вопрос не найден",
  "Routine not found": "Рутина не найдена",
  "Resource not found": "Материал не найден",
  "Calendar not found": "Календарь не найден",
  "Event not found": "Событие не найдено",
  "Column not found": "Колонка не найдена",
  "Task not found": "Задача не найдена",
  "Board not found": "Доска не найдена",
  "To-do not found": "Дело не найдено",
  "Token not found": "Токен не найден",
  "Reminder not found": "Напоминание не найдено",
  "Transaction not found": "Операция не найдена",
  "Item not found": "Покупка не найдена",
  "Script not found": "Шаблон не найден",
  "Interview not found": "Собеседование не найдено",
  "Round not found": "Этап не найден",
  "Application not found": "Отклик не найден",
  "Metric not found": "Метрика не найдена",
  "Habit not found": "Привычка не найдена",
  "The file is larger than 20 MB": "Файл больше 20 МБ",
  "The file is empty": "Файл пустой",
  "Already bought": "Уже куплено",
  "Unknown year": "Неизвестный год",
  "The start can move by 3 days at most": "Начало можно сдвинуть не больше чем на 3 дня",
  "Column is not empty: move or delete its tasks first":
    "Колонка не пустая: сначала перенеси или удали задачи",
  "This board has no done column": "На этой доске нет колонки для готовых задач",
  "This application is already in the list": "Этот отклик уже в списке",
  "Google Calendar is not connected": "Google Календарь не подключён",
  "This calendar is read-only": "Этот календарь только для чтения",
  "This event is read-only": "Это событие только для чтения",
  "end must be after start": "Конец должен быть позже начала",
  "end is before start": "Конец раньше начала",
  "end_date is before start_date": "Конец раньше начала",
  "No device accepted the push: enable notifications again":
    "Ни одно устройство не приняло уведомление: включи их заново",
  "the alarm must be within the next 3 hours": "Таймер можно поставить не дальше чем на 3 часа",
};
