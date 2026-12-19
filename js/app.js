/* ==========================================================================
   app.js — страница записи: группы, расписание, форма, подтверждение.
   Порядок чтения: 1) конфиг в интерфейс, 2) группы, 3) тренировки,
   4) панель выбранного, 5) шаги, 6) отправка, 7) подтверждение.
   ========================================================================== */

(function () {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const state = {
    groupId: CONFIG.groups[0].id,
    sessionId: null,
    showAll: false,
    step: 1
  };

  /* 1. Конфиг в интерфейс ------------------------------------------------ */
  function applyConfig() {
    document.title = `${CONFIG.brand} — запись на тренировки по плаванию, ${CONFIG.venue.city}`;
    $('#brand-name').textContent = CONFIG.brand;
    $('#brand-name-2').textContent = CONFIG.brand;
    $('#year').textContent = new Date().getFullYear();
    $('#footer-coach').textContent = CONFIG.coach.name;
    $('#footer-venue').textContent = `${CONFIG.venue.city} · ${CONFIG.venue.line}`;
    $('#paycard-holder').textContent = CONFIG.kaspi.holder;

    const wa = `https://wa.me/${CONFIG.coach.whatsapp}`;
    $('#footer-wa').href = wa;
    $('#footer-tel').href = 'tel:' + CONFIG.coach.phone.replace(/[^\d+]/g, '');
    $('#footer-tel').textContent = CONFIG.coach.phone;

    const qr = CONFIG.kaspi.qrImage;
    $('#qr-img').src = qr;
    $('#paycard-qr').src = qr;
    $('#paycard-qr').alt = `QR для оплаты в Kaspi — ${CONFIG.kaspi.holder}`;
    if (CONFIG.kaspi.isPlaceholder) $('#placeholder-badge').hidden = false;
  }

  /* 2. Карточки групп ---------------------------------------------------- */
  function freeSpots(session, group) {
    return Math.max(0, group.capacity - Store.countFor(session.id));
  }

  function renderGroups() {
    const grid = $('#groups-grid');
    grid.innerHTML = CONFIG.groups.map((g, i) => {
      const next = Schedule.byGroup(g.id)[0] || null;
      const free = next ? freeSpots(next, g) : 0;
      const spotsClass = !next || free === 0 ? 'spots--none' : free <= 2 ? 'spots--low' : '';

      const days = g.weekdays
        .map(d => `<span class="chip chip--on">${Schedule.weekdays({ weekdays: [d] })}</span>`)
        .join('');
      const bullets = g.bullets.map(b => `<li>${b}</li>`).join('');

      const spotsText = next
        ? (free === 0
            ? 'мест нет · ' + Schedule.dateWithWd(next)
            : `<b>${free}</b> из ${g.capacity} свободно · ${Schedule.dateWithWd(next)}`)
        : 'расписание уточняется';

      return `
        <article class="gcard reveal" style="--d:${i * 80}ms">
          <div class="gcard__top">
            <div>
              <h3>${g.name}</h3>
              <div class="gcard__lvl">${g.level}</div>
            </div>
            <div class="gcard__price">
              <b class="mono">${Schedule.money(g.price)}</b>
              <span>за месяц</span>
            </div>
          </div>
          <div class="gcard__days">
            ${days}
            <span class="chip">${g.time}</span>
            <span class="chip">${g.duration} мин</span>
          </div>
          <p class="gcard__sum">${g.summary}</p>
          <ul class="gcard__list">${bullets}</ul>
          <div class="gcard__foot">
            <div class="spots ${spotsClass}">${spotsText}</div>
            <button class="btn btn--ghost btn--sm" data-pick="${g.id}">
              Записаться <span class="arw" aria-hidden="true">→</span>
            </button>
          </div>
        </article>`;
    }).join('');

    $$('[data-pick]', grid).forEach(btn => {
      btn.addEventListener('click', () => {
        state.groupId = btn.dataset.pick;
        state.showAll = false;
        renderTabs();
        renderSessions();
        renderSummary();
        goStep(1);
        $('#booking').scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });

    observeReveals(grid);
  }

  /* 3. Тренировки -------------------------------------------------------- */
  function renderTabs() {
    $('#group-tabs').innerHTML = CONFIG.groups.map(g => `
      <button class="gtab" role="tab" data-group="${g.id}"
              aria-selected="${g.id === state.groupId}">${g.name}</button>`).join('');

    $$('#group-tabs .gtab').forEach(tab => {
      tab.addEventListener('click', () => {
        state.groupId = tab.dataset.group;
        state.showAll = false;
        state.sessionId = null;
        renderTabs();
        renderSessions();
        renderSummary();
      });
    });
  }

  function sessionRow(s, g) {
    const taken = Store.countFor(s.id);
    const free = Math.max(0, g.capacity - taken);
    const full = free === 0;
    const timeEnd = s.end.getHours() + ':' + String(s.end.getMinutes()).padStart(2, '0');

    return `
      <button class="ses" data-id="${s.id}" aria-pressed="${state.sessionId === s.id}"
              ${full ? 'disabled' : ''}>
        <div class="ses__date">
          <div class="ses__wd">${Schedule.wdShort(s)}</div>
          <div class="ses__d mono">${Schedule.dayNum(s)}</div>
        </div>
        <div class="ses__meta">
          <b>${s.time}–${timeEnd}</b>
          <span>${g.name} · ${g.duration} мин · ${Schedule.monthShort(s)}</span>
        </div>
        <div class="ses__right">
          <span>${full ? 'мест нет' : `${free} свободно`}</span>
          <span class="ses__dot" aria-hidden="true"></span>
        </div>
      </button>`;
  }

  function renderSessions() {
    const g = Schedule.group(state.groupId);
    const all = Schedule.byGroup(state.groupId);
    const shown = state.showAll ? all : all.slice(0, 6);
    const box = $('#sessions');
    const more = $('#more-sessions');

    if (!all.length) {
      box.innerHTML = `<div class="empty-note">На ближайшие недели тренировок нет. Напишите тренеру — он добавит даты.</div>`;
      more.hidden = true;
      return;
    }

    box.innerHTML = shown.map(s => sessionRow(s, g)).join('');
    more.hidden = all.length <= 6;
    more.textContent = state.showAll ? 'Свернуть' : `Показать все даты (${all.length})`;

    $$('#sessions .ses').forEach(row => {
      row.addEventListener('click', () => {
        state.sessionId = row.dataset.id;
        renderSessions();
        renderSummary();
        goStep(2);
      });
    });
  }

  /* 4. Панель выбранного -------------------------------------------------- */
  function renderSummary() {
    const g = Schedule.group(state.groupId);
    const s = state.sessionId ? Schedule.byId(state.sessionId) : null;
    const rows = $('#summary-rows');

    rows.innerHTML = `
      <div class="sumrow"><span>Группа</span><b>${g.name}</b></div>
      <div class="sumrow"><span>Дата</span><b>${s ? Schedule.dateWithWd(s) : '—'}</b></div>
      <div class="sumrow"><span>Время</span><b>${s ? s.time : '—'}</b></div>
      <div class="sumrow"><span>Место</span><b>${CONFIG.venue.line}</b></div>`;

    $('#summary-price').textContent = Schedule.money(g.price);
  }

  /* 5. Шаги --------------------------------------------------------------- */
  function goStep(n) {
    state.step = n;
    const choose = $('#step-choose');
    const form = $('#step-details');

    if (n === 1) {
      choose.hidden = false;
      form.hidden = true;
    } else if (n === 2) {
      choose.hidden = true;
      form.hidden = false;
      $('#name').focus({ preventScroll: true });
    }

    $$('#steps .step').forEach(el => {
      const k = Number(el.dataset.step);
      el.classList.toggle('is-active', k === n);
      el.classList.toggle('is-done', k < n);
    });

    $('#summary').hidden = n === 3;
  }

  /* 6. Телефон и валидация ------------------------------------------------ */
  function formatPhone(value) {
    let d = value.replace(/\D/g, '');
    /* код страны отбрасываем, только если номер ввели целиком: +7 701 ... = 11 цифр */
    if (d.length > 10 && (d[0] === '7' || d[0] === '8')) d = d.slice(1);
    d = d.slice(0, 10);
    let out = d.slice(0, 3);
    if (d.length > 3) out += ' ' + d.slice(3, 6);
    if (d.length > 6) out += ' ' + d.slice(6, 8);
    if (d.length > 8) out += ' ' + d.slice(8, 10);
    return out;
  }

  function setError(fieldId, errId, on) {
    $('#' + fieldId).classList.toggle('has-err', on);
    $('#' + errId).classList.toggle('is-on', on);
  }

  function initForm() {
    const phone = $('#phone');
    phone.addEventListener('input', () => { phone.value = formatPhone(phone.value); });

    $('#back-btn').addEventListener('click', () => {
      goStep(1);
      $('#booking').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    $('#step-details').addEventListener('submit', onSubmit);
    $('#again-btn').addEventListener('click', resetFlow);
    $('#ics-btn').addEventListener('click', onCalendar);
  }

  function onSubmit(e) {
    e.preventDefault();

    const name = $('#name').value.trim();
    const phoneDigits = $('#phone').value.replace(/\D/g, '');
    const consent = $('#consent').checked;
    const g = Schedule.group(state.groupId);
    const s = state.sessionId ? Schedule.byId(state.sessionId) : null;

    let ok = true;
    setError('f-name', 'e-name', false);
    setError('f-phone', 'e-phone', false);
    $('#e-consent').classList.remove('is-on');

    if (name.length < 2) { setError('f-name', 'e-name', true); ok = false; }
    if (phoneDigits.length !== 10) { setError('f-phone', 'e-phone', true); ok = false; }
    if (!consent) { $('#e-consent').classList.add('is-on'); ok = false; }
    if (!ok) return;

    if (!s) { goStep(1); return; }

    if (Store.countFor(s.id) >= g.capacity) {
      $('#e-phone').textContent = 'На эту тренировку места закончились. Выберите другую дату.';
      setError('f-phone', 'e-phone', true);
      return;
    }

    if (Store.findByPhone('7' + phoneDigits, s.id)) {
      $('#e-phone').textContent = 'Этот номер уже записан на эту тренировку. Тренер вас ждёт.';
      setError('f-phone', 'e-phone', true);
      return;
    }

    const reg = Store.add({
      groupId: g.id,
      sessionId: s.id,
      date: s.date,
      time: s.time,
      name,
      phone: '+7 ' + $('#phone').value.trim(),
      comment: $('#comment').value.trim(),
      consent: true
    });

    showConfirm(reg);
  }

  /* 7. Подтверждение ------------------------------------------------------ */
  let lastReg = null;

  function showConfirm(reg) {
    lastReg = reg;
    const g = Schedule.group(reg.groupId);
    const s = Schedule.byId(reg.sessionId);

    $('#receipt-rows').innerHTML = `
      <div class="receipt__row"><span>Группа</span><b>${g.name}</b></div>
      <div class="receipt__row"><span>Дата и время</span><b>${Schedule.dateWithWd(s)}, ${s.time}</b></div>
      <div class="receipt__row"><span>Длительность</span><b>${g.duration} минут</b></div>
      <div class="receipt__row"><span>Место</span><b>${CONFIG.venue.city} · ${CONFIG.venue.line}</b></div>
      <div class="receipt__row"><span>Имя</span><b>${reg.name}</b></div>
      <div class="receipt__row"><span>Телефон</span><b class="mono">${reg.phone}</b></div>
      <div class="receipt__row"><span>Тренер</span><b>${CONFIG.coach.name}</b></div>`;

    $('#pay-amount').textContent = Schedule.money(g.price);
    $('#pay-note').textContent = `Получатель: ${CONFIG.kaspi.holder} · назначение: ${g.name}`;

    const text = `Здравствуйте! Записался(ась) на «${g.name}», ${Schedule.dateWithWd(s)} в ${s.time}. `
      + `${reg.name}, ${reg.phone}.`;
    $('#wa-link').href = `https://wa.me/${CONFIG.coach.whatsapp}?text=${encodeURIComponent(text)}`;

    $('#book-flow').hidden = true;
    $('#book-done').hidden = false;
    $('#booking .section__head').hidden = true;
    $('#sticky-cta').classList.add('is-hidden');
    goStep(3);

    const top = $('#booking').getBoundingClientRect().top + window.scrollY - 80;
    window.scrollTo({ top, behavior: 'smooth' });
  }

  function resetFlow() {
    state.sessionId = null;
    state.showAll = false;
    $('#step-details').reset();
    renderGroups();
    renderSessions();
    renderSummary();
    $('#book-done').hidden = true;
    $('#book-flow').hidden = false;
    $('#booking .section__head').hidden = false;
    goStep(1);
    $('#booking').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /* 8. Календарь (.ics) --------------------------------------------------- */
  function icsDate(d) {
    return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  }

  function onCalendar() {
    if (!lastReg) return;
    const g = Schedule.group(lastReg.groupId);
    const upcoming = Schedule.byGroup(g.id).slice(0, 8);
    const lines = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//GLUBINA//RU', 'CALSCALE:GREGORIAN'
    ];

    upcoming.forEach(s => {
      lines.push(
        'BEGIN:VEVENT',
        `UID:${s.id}@glubina`,
        `DTSTAMP:${icsDate(new Date())}`,
        `DTSTART:${icsDate(s.start)}`,
        `DTEND:${icsDate(s.end)}`,
        `SUMMARY:Плавание · ${g.name}`,
        `LOCATION:${CONFIG.venue.city}, ${CONFIG.venue.line}`,
        `DESCRIPTION:Тренер: ${CONFIG.coach.name}. Оплата в Kaspi по QR.`,
        'END:VEVENT'
      );
    });

    lines.push('END:VCALENDAR');

    const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'plavanie.ics';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  /* 9. Мелочи интерфейса -------------------------------------------------- */
  function observeReveals(root = document) {
    const items = $$('.reveal:not(.is-in)', root);
    if (!('IntersectionObserver' in window)) {
      items.forEach(el => el.classList.add('is-in'));
      return;
    }
    const io = new IntersectionObserver((entries, obs) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-in');
          obs.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    items.forEach(el => io.observe(el));
  }

  function animateCounters() {
    const nodes = $$('[data-count]');
    if (!nodes.length) return;
    const io = new IntersectionObserver((entries, obs) => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        const el = entry.target;
        obs.unobserve(el);
        const target = Number(el.dataset.count);
        const prefix = el.dataset.prefix || '';
        const suffix = el.dataset.suffix || '';
        const start = performance.now();
        const dur = 1100;

        function tick(now) {
          const p = Math.min(1, (now - start) / dur);
          const eased = 1 - Math.pow(1 - p, 3);
          el.textContent = prefix + Math.round(target * eased) + suffix;
          if (p < 1) requestAnimationFrame(tick);
        }
        requestAnimationFrame(tick);
      });
    }, { threshold: 0.4 });
    nodes.forEach(n => io.observe(n));
  }

  function initChrome() {
    const nav = $('#nav');
    const sticky = $('#sticky-cta');
    const booking = $('#booking');
    let bookingVisible = false;

    function updateSticky() {
      const deep = window.scrollY > window.innerHeight * 0.75;
      sticky.classList.toggle('is-hidden', !deep || bookingVisible || !$('#book-done').hidden);
    }

    window.addEventListener('scroll', () => {
      nav.classList.toggle('is-scrolled', window.scrollY > 16);
      updateSticky();
    }, { passive: true });

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(entries => {
        bookingVisible = entries[0].isIntersecting;
        updateSticky();
      }, { threshold: 0.12 }).observe(booking);
    }

    $('#more-sessions').addEventListener('click', () => {
      state.showAll = !state.showAll;
      renderSessions();
    });

    $('#sticky-btn').addEventListener('click', () => {
      $('#booking').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    updateSticky();
  }

  /* Запуск ---------------------------------------------------------------- */
  applyConfig();
  renderGroups();
  renderTabs();
  renderSessions();
  renderSummary();
  initForm();
  initChrome();
  observeReveals();
  animateCounters();
  goStep(1);
})();
