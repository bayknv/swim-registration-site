/* ==========================================================================
   store.js — заявки. Пока сайт работает без сервера, они лежат в localStorage
   браузера, в котором открыта страница. Это демо-режим: тренер видит заявки,
   сделанные на этом же устройстве. Как подключить общую базу — в README.
   ========================================================================== */

const Store = (() => {
  const KEY = 'glubina.registrations.v1';

  function read() {
    try {
      const raw = localStorage.getItem(KEY);
      const list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list : [];
    } catch (e) {
      console.warn('Не удалось прочитать заявки:', e);
      return [];
    }
  }

  function write(list) {
    try {
      localStorage.setItem(KEY, JSON.stringify(list));
    } catch (e) {
      console.warn('Не удалось сохранить заявку:', e);
    }
  }

  const uid = () => 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  return {
    all() {
      return read().sort((a, b) => b.createdAt - a.createdAt);
    },
    add(data) {
      const list = read();
      const reg = Object.assign({ id: uid(), createdAt: Date.now(), paid: false }, data);
      list.push(reg);
      write(list);
      return reg;
    },
    remove(id) {
      write(read().filter(r => r.id !== id));
    },
    update(id, patch) {
      const list = read();
      const i = list.findIndex(r => r.id === id);
      if (i > -1) { list[i] = Object.assign(list[i], patch); write(list); }
      return list[i];
    },
    countFor(sessionId) {
      return read().filter(r => r.sessionId === sessionId).length;
    },
    findByPhone(phone, sessionId) {
      const digits = String(phone).replace(/\D/g, '').slice(-10);
      return read().find(r =>
        String(r.phone).replace(/\D/g, '').slice(-10) === digits && r.sessionId === sessionId
      ) || null;
    },
    clear() { write([]); }
  };
})();
