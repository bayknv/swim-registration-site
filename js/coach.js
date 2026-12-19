/* ==========================================================================
   coach.js — панель тренера: вход по паролю, список заявок, экспорт в CSV.
   Пароль не хранится в открытом виде: в config.js лежит только его SHA-256.
   Это защита от случайного взгляда, а не от взлома — подробности в README.
   ========================================================================== */

(function () {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const UNLOCK_KEY = 'glubina.coach.unlocked';
  const filters = { session: 'all', group: 'all', search: '' };

  /* --- Хеш пароля -------------------------------------------------------- */
  async function sha256(text) {
    if (window.crypto && crypto.subtle && crypto.subtle.digest) {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
      return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
    }
    return null; // старый браузер: сравнить не сможем
  }

  /* --- Вход -------------------------------------------------------------- */
  async function tryUnlock(pass) {
    const hash = await sha256(pass);
    return hash !== null && hash === CONFIG.coachPassHash;
  }

  function showDash() {
    $('#gate').hidden = true;
    $('#dash').hidden = false;
    $('#gate-brand').textContent = CONFIG.brand;
    document.title = `Заявки — ${CONFIG.brand}`;
    initFilters();
    render();
  }

  function initGate() {
    if (sessionStorage.getItem(UNLOCK_KEY) === '1') { showDash(); return; }

    $('#gate-form').addEventListener('submit', async e => {
      e.preventDefault();
      const pass = $('#pass').value.trim();
      const ok = await tryUnlock(pass);
      if (!ok) {
        $('#pass-err').classList.add('is-on');
        $('#pass').value = '';
        return;
      }
      sessionStorage.setItem(UNLOCK_KEY, '1');
      showDash();
    });
  }

  /* --- Данные ------------------------------------------------------------ */
  function allRegs() { return Store.all(); }

  function groupName(id) {
    const g = Schedule.group(id);
    return g ? g.name : id;
  }

  function sessionLabel(sessionId, fallbackDate, fallbackTime) {
    const s = Schedule.byId(sessionId);
    if (s) return `${Schedule.dateWithWd(s)} · ${s.time}`;
    return `${fallbackDate || ''} ${fallbackTime || ''}`.trim() || sessionId;
  }

  function filtered() {
    const q = filters.search.trim().toLowerCase();
    return allRegs().filter(r => {
      if (filters.session !== 'all' && r.sessionId !== filters.session) return false;
      if (filters.group !== 'all' && r.groupId !== filters.group) return false;
      if (q) {
        const hay = (r.name + ' ' + r.phone + ' ' + (r.comment || '')).toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  /* --- Фильтры ----------------------------------------------------------- */
  function initFilters() {
    const regs = allRegs();

    const sessions = new Map();
    regs.forEach(r => {
      if (!sessions.has(r.sessionId)) {
        sessions.set(r.sessionId, sessionLabel(r.sessionId, r.date, r.time));
      }
    });
    Schedule.all().forEach(s => {
      if (!sessions.has(s.id)) sessions.set(s.id, `${Schedule.dateWithWd(s)} · ${s.time}`);
    });

    const sorted = Array.from(sessions.entries())
      .sort((a, b) => (a[1] < b[1] ? -1 : 1));

    $('#f-session').innerHTML = '<option value="all">Все тренировки</option>'
      + sorted.map(([id, label]) => `<option value="${id}">${label}</option>`).join('');

    $('#f-group').innerHTML = '<option value="all">Все группы</option>'
      + CONFIG.groups.map(g => `<option value="${g.id}">${g.name}</option>`).join('');

    $('#f-session').addEventListener('change', e => { filters.session = e.target.value; render(); });
    $('#f-group').addEventListener('change', e => { filters.group = e.target.value; render(); });
    $('#f-search').addEventListener('input', e => { filters.search = e.target.value; render(); });

    $('#refresh-btn').addEventListener('click', () => { initFilters(); render(); });
    $('#export-btn').addEventListener('click', exportCSV);
    $('#logout-btn').addEventListener('click', () => {
      sessionStorage.removeItem(UNLOCK_KEY);
      location.reload();
    });
  }

  /* --- Отрисовка --------------------------------------------------------- */
  function render() {
    const regs = filtered();
    const all = allRegs();
    const paid = all.filter(r => r.paid).length;

    const total = all.reduce((sum, r) => {
      const g = Schedule.group(r.groupId);
      return sum + (g ? g.price : 0);
    }, 0);
    const paidSum = all.filter(r => r.paid).reduce((sum, r) => {
      const g = Schedule.group(r.groupId);
      return sum + (g ? g.price : 0);
    }, 0);

    $('#kpis').innerHTML = `
      <div class="kpi"><b>${all.length}</b><span>заявок всего</span></div>
      <div class="kpi"><b>${all.length - paid}</b><span>ждут оплаты</span></div>
      <div class="kpi"><b>${paid}</b><span>оплачено</span></div>
      <div class="kpi"><b>${Schedule.money(paidSum)}</b><span>оплачено, из ${Schedule.money(total)}</span></div>`;

    const tbody = $('#tbody');
    $('#empty').hidden = regs.length > 0;
    tbody.innerHTML = regs.map(r => `
      <tr data-id="${r.id}">
        <td class="nm" data-l="Имя">${escapeHtml(r.name)}</td>
        <td class="ph" data-l="Телефон"><a href="tel:+7${String(r.phone).replace(/\D/g, '').slice(-10)}">${escapeHtml(r.phone)}</a></td>
        <td class="tw" data-l="Тренировка">${sessionLabel(r.sessionId, r.date, r.time)}</td>
        <td data-l="Группа">${groupName(r.groupId)}</td>
        <td class="cm" data-l="Комментарий">${r.comment ? escapeHtml(r.comment) : '—'}</td>
        <td data-l="Оплата">
          <button class="pay-toggle ${r.paid ? 'is-paid' : ''}" data-pay="${r.id}">
            ${r.paid ? 'оплачено' : 'не оплачено'}
          </button>
        </td>
        <td style="text-align:right">
          <button class="del" data-del="${r.id}" title="Удалить заявку">удалить</button>
        </td>
      </tr>`).join('');

    $$('[data-pay]').forEach(btn => {
      btn.addEventListener('click', () => {
        const reg = Store.all().find(r => r.id === btn.dataset.pay);
        Store.update(btn.dataset.pay, { paid: !(reg && reg.paid) });
        render();
      });
    });

    $$('[data-del]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (!confirm('Удалить заявку без возможности вернуть?')) return;
        Store.remove(btn.dataset.del);
        render();
      });
    });

    $('#dash-sub').textContent =
      `Всего ${all.length} · показано ${regs.length} · обновлено ${new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}`;
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, c =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  /* --- CSV --------------------------------------------------------------- */
  function exportCSV() {
    const rows = filtered();
    if (!rows.length) { alert('Нет заявок для выгрузки.'); return; }

    const head = ['Имя', 'Телефон', 'Группа', 'Дата', 'Время', 'Оплата', 'Комментарий', 'Создана'];
    const body = rows.map(r => [
      r.name,
      r.phone,
      groupName(r.groupId),
      r.date,
      r.time,
      r.paid ? 'оплачено' : 'не оплачено',
      r.comment || '',
      new Date(r.createdAt).toLocaleString('ru-RU')
    ]);

    const csv = '\uFEFF' + [head, ...body]
      .map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(';'))
      .join('\r\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `zayavki-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  initGate();
})();
