/* ==========================================================================
   schedule.js — расписание и форматирование.
   Тренировки не хранятся списком: они собираются из недельного графика
   каждой группы в config.js на N дней вперёд (CONFIG.scheduleDays).
   ========================================================================== */

const Schedule = (() => {
  const WD_SHORT = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
  const WD_LONG  = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];
  const MONTHS   = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
                    'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];

  const pad = n => String(n).padStart(2, '0');
  const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

  /* Все тренировки на CONFIG.scheduleDays вперёд, по возрастанию даты */
  function build() {
    const out = [];
    const now = new Date();
    const days = CONFIG.scheduleDays || 21;
    for (let i = 0; i < days; i++) {
      const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
      CONFIG.groups.forEach(g => {
        if (!g.weekdays.includes(day.getDay())) return;
        const [hh, mm] = g.time.split(':').map(Number);
        const start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hh, mm);
        if (start.getTime() < now.getTime()) return;          // прошедшие не показываем
        out.push({
          id: `${g.id}__${ymd(day)}__${g.time}`,
          groupId: g.id,
          date: ymd(day),
          time: g.time,
          start,
          end: new Date(start.getTime() + g.duration * 60000)
        });
      });
    }
    return out.sort((a, b) => a.start - b.start);
  }

  const cache = build();

  return {
    all: () => cache.slice(),
    byGroup: id => cache.filter(s => s.groupId === id),
    byId: id => cache.find(s => s.id === id) || null,
    group: id => CONFIG.groups.find(g => g.id === id) || null,

    /* «пн», «21 дек» */
    wdShort: s => WD_SHORT[s.start.getDay()],
    wdLong: s => WD_LONG[s.start.getDay()],
    dayNum: s => s.start.getDate(),
    monthShort: s => MONTHS[s.start.getMonth()].slice(0, 3),
    monthLong: s => MONTHS[s.start.getMonth()],
    dateLong: s => `${s.start.getDate()} ${MONTHS[s.start.getMonth()]}`,
    dateWithWd: s => `${WD_SHORT[s.start.getDay()]}, ${s.start.getDate()} ${MONTHS[s.start.getMonth()]}`,

    /* «25 000 ₸» — неразрывные пробелы, чтобы сумма не рвалась */
    money: n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0') + '\u00A0₸',

    /* «пн, ср, пт» */
    weekdays: g => g.weekdays.map(d => WD_SHORT[d]).join(', ')
  };
})();
