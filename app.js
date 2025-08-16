/* Stable Health Check To-Do (v2)
  - Daily tasks are created from templates when a new day starts
  - Streak counts when all Essential tasks were completed yesterday
  - Add / edit / delete / toggle complete
  - Filters, search, export, daily reset
  - LocalStorage under key "health_check_v2"
*/

document.addEventListener("DOMContentLoaded", () => {
    const STORAGE_KEY = "health_check_v2";
  
    const DEFAULT_TEMPLATES = [
      { text: "Drink 2L water", priority: "Essential" },
      { text: "Morning walk (20-30 min)", priority: "Essential" },
      { text: "Healthy breakfast", priority: "Optional" },
      { text: "Stretch / Short exercise", priority: "Optional" },
      { text: "Meditation (10 min)", priority: "Optional" },
      { text: "Sleep before 11 PM", priority: "Essential" }
    ];
  
    // DOM
    const todayLabel = document.getElementById("todayLabel");
    const taskListEl = document.getElementById("taskList");
    const taskTpl = document.getElementById("taskTpl");
    const addForm = document.getElementById("addForm");
    const titleInput = document.getElementById("title");
    const priorityInput = document.getElementById("priority");
    const editIdInput = document.getElementById("editId");
    const clearFormBtn = document.getElementById("clearForm");
    const filterView = document.getElementById("filterView");
    const searchInput = document.getElementById("search");
    const clearCompletedBtn = document.getElementById("clearCompleted");
    const resetDayBtn = document.getElementById("resetDay");
    const exportBtn = document.getElementById("exportBtn");
    const themeToggle = document.getElementById("themeToggle");
    const progressFill = document.getElementById("progressFill");
    const progressText = document.getElementById("progressText");
    const streakCountEl = document.getElementById("streakCount");
  
    // state
    let store = loadStore();
    ensureStoreShape();
    // process daily rollover and tasks
    const todayKey = getKey(new Date());
    const yesterdayKey = getKey(new Date(Date.now() - 86400000));
    if (store.lastDate && store.lastDate !== todayKey) {
      evaluateYesterdayStreak(store.lastDate);
    }
    store.lastDate = todayKey;
    if (!store.days[todayKey]) {
      // create today's tasks from templates
      store.days[todayKey] = store.templates.map(t => ({
        id: generateId(),
        text: t.text,
        priority: t.priority || "Optional",
        completed: false,
        createdAt: Date.now()
      }));
      saveStore();
    }
    let tasks = store.days[todayKey];
  
    // UI init
    todayLabel.textContent = new Date().toLocaleDateString();
    loadTheme();
    renderTasks();
    updateProgressAndStreak();
    setupEvents();
  
    // ---------- functions ----------
    function loadStore() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        return raw ? JSON.parse(raw) : null;
      } catch (e) {
        return null;
      }
    }
    function saveStore() {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    }
    function ensureStoreShape() {
      if (!store) store = { templates: DEFAULT_TEMPLATES.slice(), days: {}, streak: 0, lastDate: null, lastStreakDate: null, theme: "light" };
      if (!store.templates) store.templates = DEFAULT_TEMPLATES.slice();
      if (!store.days) store.days = {};
      if (typeof store.streak !== "number") store.streak = 0;
    }
    function getKey(d) { return d.toISOString().slice(0,10); }
    function generateId() { return "h_" + Date.now().toString(36) + Math.random().toString(36).slice(2,6); }
  
    function evaluateYesterdayStreak(prevDateKey) {
      // prevDateKey is the last date app was opened (should be yesterday or older)
      const yKey = getKey(new Date(Date.now() - 86400000));
      const yTasks = store.days[yKey] || [];
      const essential = yTasks.filter(t => t.priority === "Essential");
      if (essential.length > 0 && essential.every(t => t.completed)) {
        // contiguous check
        const dayBeforeY = getKey(new Date(Date.now() - 2*86400000));
        if (store.lastStreakDate === dayBeforeY) {
          store.streak = (store.streak || 0) + 1;
        } else {
          store.streak = 1;
        }
        store.lastStreakDate = yKey;
      } else {
        store.streak = 0;
        store.lastStreakDate = null;
      }
      saveStore();
    }
  
    function renderTasks() {
      taskListEl.innerHTML = "";
      const filter = filterView.value;
      const q = (searchInput.value || "").toLowerCase().trim();
      let list = tasks.slice();
  
      if (filter === "pending") list = list.filter(t => !t.completed);
      if (filter === "completed") list = list.filter(t => t.completed);
      if (filter === "essential") list = list.filter(t => t.priority === "Essential");
      if (filter === "optional") list = list.filter(t => t.priority === "Optional");
  
      if (q) list = list.filter(t => t.text.toLowerCase().includes(q));
  
      if (!list.length) {
        const li = document.createElement("li");
        li.className = "task small muted";
        li.textContent = "No habits to show.";
        taskListEl.appendChild(li);
        return;
      }
  
      list.forEach(t => {
        const node = taskTpl.content.firstElementChild.cloneNode(true);
        node.dataset.id = t.id;
  
        const chk = node.querySelector(".chk");
        const titleEl = node.querySelector(".title");
        const subEl = node.querySelector(".sub");
        const editBtn = node.querySelector(".edit");
        const delBtn = node.querySelector(".del");
  
        chk.checked = !!t.completed;
        node.classList.toggle("completed", !!t.completed);
  
        titleEl.textContent = t.text;
        subEl.innerHTML = `<span class="priority-${t.priority}">${t.priority}</span>`;
  
        chk.addEventListener("change", () => {
          t.completed = chk.checked;
          saveDay();
          renderTasks();
          updateProgressAndStreak();
        });
  
        titleEl.addEventListener("click", () => {
          t.completed = !t.completed;
          saveDay();
          renderTasks();
          updateProgressAndStreak();
        });
  
        editBtn.addEventListener("click", () => {
          editIdInput.value = t.id;
          titleInput.value = t.text;
          priorityInput.value = t.priority;
          window.scrollTo({ top: 0, behavior: "smooth" });
        });
  
        delBtn.addEventListener("click", () => {
          if (!confirm("Delete this habit?")) return;
          const idx = tasks.findIndex(x => x.id === t.id);
          if (idx > -1) tasks.splice(idx, 1);
          saveDay();
          renderTasks();
          updateProgressAndStreak();
        });
  
        taskListEl.appendChild(node);
      });
    }
  
    function saveDay() {
      const key = getKey(new Date());
      store.days[key] = tasks;
      saveStore();
    }
  
    function addOrUpdateFromForm(e) {
      e.preventDefault();
      const text = titleInput.value.trim();
      if (!text) { alert("Please enter a habit name."); return; }
      const priority = priorityInput.value || "Optional";
      const editId = editIdInput.value;
      if (editId) {
        const idx = tasks.findIndex(t => t.id === editId);
        if (idx > -1) {
          tasks[idx].text = text;
          tasks[idx].priority = priority;
          tasks[idx].updatedAt = Date.now();
        }
        editIdInput.value = "";
      } else {
        tasks.unshift({ id: generateId(), text, priority, completed: false, createdAt: Date.now() });
      }
      saveDay();
      renderTasks();
      updateProgressAndStreak();
      addForm.reset();
    }
  
    function updateProgressAndStreak() {
      const total = tasks.length || 0;
      const completed = tasks.filter(t => t.completed).length;
      const percent = total ? Math.round((completed/total) * 100) : 0;
      progressFill.style.width = percent + "%";
      progressText.textContent = percent + "%";
      streakCountEl.textContent = store.streak || 0;
      saveStore();
    }
  
    function clearCompleted() {
      if (!confirm("Clear all completed habits for today?")) return;
      tasks = tasks.filter(t => !t.completed);
      saveDay();
      renderTasks();
      updateProgressAndStreak();
    }
  
    function resetDayToTemplates() {
      if (!confirm("Reset today's checklist to templates? This will remove today's custom tasks.")) return;
      tasks = store.templates.map(t => ({ id: generateId(), text: t.text, priority: t.priority || "Optional", completed: false, createdAt: Date.now() }));
      saveDay();
      renderTasks();
      updateProgressAndStreak();
    }
  
    function exportToday() {
      const payload = { date: getKey(new Date()), tasks: tasks, streak: store.streak };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a"); a.href = url; a.download = `health_tasks_${getKey(new Date())}.json`; a.click();
      URL.revokeObjectURL(url);
    }
  
    function loadTheme() {
      const t = store.theme || "light";
      if (t === "dark") document.documentElement.classList.add("dark"), themeToggle.textContent = "Light";
      else document.documentElement.classList.remove("dark"), themeToggle.textContent = "Dark";
    }
    function toggleTheme() {
      const dark = document.documentElement.classList.toggle("dark");
      themeToggle.textContent = dark ? "Light" : "Dark";
      store.theme = dark ? "dark" : "light";
      saveStore();
    }
  
    function setupEvents() {
      addForm.addEventListener("submit", addOrUpdateFromForm);
      clearFormBtn.addEventListener("click", () => { addForm.reset(); editIdInput.value = ""; });
      filterView.addEventListener("change", renderTasks);
      searchInput.addEventListener("input", () => setTimeout(renderTasks, 120));
      clearCompletedBtn.addEventListener("click", clearCompleted);
      resetDayBtn.addEventListener("click", resetDayToTemplates);
      exportBtn.addEventListener("click", exportToday);
      themeToggle.addEventListener("click", toggleTheme);
    }
  
    // small helper
    function generateId() { return "h_" + Date.now().toString(36) + Math.random().toString(36).slice(2,6); }
  
  }); // DOMContentLoaded end
  