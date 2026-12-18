(() => {
  'use strict';

  const STORAGE_KEY = 'task-manager.tasks.v1';
  const PRIORITY_ORDER = { high: 0, medium: 1, low: 2 };
  const PRIORITY_LABEL = { high: 'גבוהה', medium: 'בינונית', low: 'נמוכה' };

  const $ = (sel) => document.querySelector(sel);
  const form = $('#task-form');
  const titleInput = $('#title');
  const priorityInput = $('#priority');
  const dueInput = $('#due');
  const categoryInput = $('#category');
  const categoriesList = $('#categories');
  const list = $('#task-list');
  const empty = $('#empty');
  const stats = $('#stats');
  const search = $('#search');
  const sortSelect = $('#sort');
  const clearDone = $('#clear-done');

  let tasks = load();
  let filter = 'all';
  let editingId = null;

  function load() {
    try {
      const data = JSON.parse(localStorage.getItem(STORAGE_KEY));
      return Array.isArray(data) ? data : [];
    } catch {
      return [];
    }
  }

  function save() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
  }

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function todayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function formatDate(iso) {
    const [y, m, d] = iso.split('-');
    return `${d}/${m}/${y}`;
  }

  function visibleTasks() {
    const q = search.value.trim().toLowerCase();
    let result = tasks.filter((t) => {
      if (filter === 'active' && t.done) return false;
      if (filter === 'done' && !t.done) return false;
      if (q && !(`${t.title} ${t.category}`.toLowerCase().includes(q))) return false;
      return true;
    });

    const sort = sortSelect.value;
    result = result.slice().sort((a, b) => {
      if (a.done !== b.done) return a.done ? 1 : -1;
      if (sort === 'due') {
        if (!a.due && !b.due) return b.createdAt - a.createdAt;
        if (!a.due) return 1;
        if (!b.due) return -1;
        return a.due.localeCompare(b.due);
      }
      if (sort === 'priority') {
        const diff = PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
        return diff || b.createdAt - a.createdAt;
      }
      return b.createdAt - a.createdAt;
    });
    return result;
  }

  function el(tag, props = {}, children = []) {
    const node = document.createElement(tag);
    Object.assign(node, props);
    for (const child of children) node.append(child);
    return node;
  }

  function renderTask(task) {
    const li = el('li', { className: `task priority-${task.priority}${task.done ? ' done' : ''}` });
    li.dataset.id = task.id;

    const checkbox = el('input', { type: 'checkbox', checked: task.done });
    checkbox.setAttribute('aria-label', 'סימון כהושלמה');
    checkbox.dataset.action = 'toggle';

    const body = el('div', { className: 'task-body' });
    if (editingId === task.id) {
      const input = el('input', { type: 'text', value: task.title, className: 'edit-input', maxLength: 200 });
      input.dataset.action = 'edit-input';
      body.append(input);
      queueMicrotask(() => { input.focus(); input.select(); });
    } else {
      body.append(el('div', { className: 'task-title', textContent: task.title }));
    }

    const meta = el('div', { className: 'task-meta' });
    meta.append(el('span', { textContent: `עדיפות ${PRIORITY_LABEL[task.priority]}` }));
    if (task.due) {
      const overdue = !task.done && task.due < todayStr();
      meta.append(el('span', {
        className: overdue ? 'overdue' : '',
        textContent: `${overdue ? 'באיחור · ' : ''}יעד: ${formatDate(task.due)}`,
      }));
    }
    if (task.category) meta.append(el('span', { className: 'tag', textContent: task.category }));
    body.append(meta);

    const editBtn = el('button', { type: 'button', textContent: 'עריכה' });
    editBtn.dataset.action = 'edit';
    const deleteBtn = el('button', { type: 'button', textContent: 'מחיקה' });
    deleteBtn.dataset.action = 'delete';
    const actions = el('div', { className: 'task-actions' }, [editBtn, deleteBtn]);

    li.append(checkbox, body, actions);
    return li;
  }

  function render() {
    const shown = visibleTasks();
    list.replaceChildren(...shown.map(renderTask));
    empty.hidden = shown.length > 0;

    const open = tasks.filter((t) => !t.done).length;
    const done = tasks.length - open;
    stats.textContent = tasks.length
      ? `${open} פתוחות · ${done} הושלמו · ${tasks.length} בסך הכול`
      : 'עוד אין משימות. הוסיפו את הראשונה למעלה.';
    clearDone.hidden = done === 0;

    const cats = [...new Set(tasks.map((t) => t.category).filter(Boolean))].sort();
    categoriesList.replaceChildren(...cats.map((c) => el('option', { value: c })));
  }

  function update(id, changes) {
    tasks = tasks.map((t) => (t.id === id ? { ...t, ...changes } : t));
    save();
    render();
  }

  function commitEdit(input) {
    const id = input.closest('.task').dataset.id;
    const title = input.value.trim();
    editingId = null;
    if (title) update(id, { title });
    else render();
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const title = titleInput.value.trim();
    if (!title) return;
    tasks.push({
      id: uid(),
      title,
      priority: priorityInput.value,
      due: dueInput.value || '',
      category: categoryInput.value.trim(),
      done: false,
      createdAt: Date.now(),
    });
    save();
    form.reset();
    priorityInput.value = 'medium';
    titleInput.focus();
    render();
  });

  list.addEventListener('click', (e) => {
    const action = e.target.dataset.action;
    const item = e.target.closest('.task');
    if (!item || !action) return;
    const id = item.dataset.id;
    if (action === 'toggle') {
      const task = tasks.find((t) => t.id === id);
      update(id, { done: !task.done });
    } else if (action === 'delete') {
      tasks = tasks.filter((t) => t.id !== id);
      save();
      render();
    } else if (action === 'edit') {
      editingId = id;
      render();
    }
  });

  list.addEventListener('keydown', (e) => {
    if (e.target.dataset.action !== 'edit-input') return;
    if (e.key === 'Enter') commitEdit(e.target);
    if (e.key === 'Escape') { editingId = null; render(); }
  });

  list.addEventListener('focusout', (e) => {
    if (e.target.dataset.action === 'edit-input' && editingId) commitEdit(e.target);
  });

  document.querySelectorAll('.filters button').forEach((btn) => {
    btn.addEventListener('click', () => {
      filter = btn.dataset.filter;
      document.querySelectorAll('.filters button').forEach((b) => b.classList.toggle('active', b === btn));
      render();
    });
  });

  search.addEventListener('input', render);
  sortSelect.addEventListener('change', render);

  clearDone.addEventListener('click', () => {
    const count = tasks.filter((t) => t.done).length;
    if (!count || !confirm(`למחוק ${count} משימות שהושלמו?`)) return;
    tasks = tasks.filter((t) => !t.done);
    save();
    render();
  });

  render();
})();
