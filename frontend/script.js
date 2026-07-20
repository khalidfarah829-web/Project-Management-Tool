const API_BASE = "http://localhost:5000/api";

let currentUser = null;
let isRegisterMode = false;
let currentProject = null;   // jis project ka board khula hai
let currentProjectMembers = [];
let currentTaskId = null;    // jis task ka modal khula hai
let allTasks = [];

// ---------- SOCKET.IO CONNECTION ----------
const socket = io("http://localhost:5000");

socket.on("taskCreated", (task) => {
  showToast(`New task added: ${task.title}`);
  if (currentProject && task.project === currentProject._id) {
    loadTasks();
  }
});

socket.on("taskUpdated", (task) => {
  showToast(`Task updated: ${task.title}`);
  if (currentProject) loadTasks();
});

socket.on("taskAssigned", (task) => {
  showToast(`Task assigned: ${task.title}`);
  if (currentProject) loadTasks();
});

socket.on("taskDeleted", () => {
  if (currentProject) loadTasks();
});

socket.on("commentAdded", (comment) => {
  showToast("New comment added");
  if (currentTaskId && comment.task === currentTaskId) {
    loadComments(currentTaskId);
  }
});

function showToast(message) {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.classList.remove("hidden");
  setTimeout(() => toast.classList.add("hidden"), 3000);
}

// ---------- HELPER FUNCTION ----------
async function apiRequest(endpoint, method = "GET", body = null) {
  const options = {
    method,
    headers: { "Content-Type": "application/json" },
    credentials: "include"
  };
  if (body) options.body = JSON.stringify(body);

  const response = await fetch(API_BASE + endpoint, options);
  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || "Something went wrong.");
  }
  return data;
}

// ---------- AUTH ----------

const authTitle = document.getElementById("auth-title");
const nameInput = document.getElementById("name-input");
const emailInput = document.getElementById("email-input");
const passwordInput = document.getElementById("password-input");
const authSubmitBtn = document.getElementById("auth-submit-btn");
const switchLink = document.getElementById("switch-link");
const authError = document.getElementById("auth-error");

switchLink.addEventListener("click", () => {
  isRegisterMode = !isRegisterMode;
  if (isRegisterMode) {
    authTitle.textContent = "Register";
    authSubmitBtn.textContent = "Register";
    switchLink.textContent = "Already have an account? Login";
    nameInput.classList.remove("hidden");
  } else {
    authTitle.textContent = "Login";
    authSubmitBtn.textContent = "Login";
    switchLink.textContent = "Don't have an account? Register";
    nameInput.classList.add("hidden");
  }
  authError.style.display = "none";
});

authSubmitBtn.addEventListener("click", async () => {
  authError.style.display = "none";
  const email = emailInput.value.trim();
  const password = passwordInput.value;

  try {
    let userData;
    if (isRegisterMode) {
      const name = nameInput.value.trim();
      if (!name || !email || !password) throw new Error("All fields are required.");
      userData = await apiRequest("/auth/register", "POST", { name, email, password });
    } else {
      if (!email || !password) throw new Error("Email and password are required.");
      userData = await apiRequest("/auth/login", "POST", { email, password });
    }

    currentUser = userData;
    showProjects();
  } catch (err) {
    authError.textContent = err.message;
    authError.style.display = "block";
  }
});

document.getElementById("logout-btn").addEventListener("click", async () => {
  await apiRequest("/auth/logout", "POST");
  currentUser = null;
  showAuth();
});

// ---------- SECTION SWITCHING ----------

function showAuth() {
  document.getElementById("auth-section").classList.remove("hidden");
  document.getElementById("projects-section").classList.add("hidden");
  document.getElementById("board-section").classList.add("hidden");
  emailInput.value = "";
  passwordInput.value = "";
  nameInput.value = "";
}

function showProjects() {
  document.getElementById("auth-section").classList.add("hidden");
  document.getElementById("projects-section").classList.remove("hidden");
  document.getElementById("board-section").classList.add("hidden");
  document.getElementById("welcome-text").textContent = `Hi, ${currentUser.name}`;
  loadProjects();
}

function showBoard(project) {
  currentProject = project;
  document.getElementById("auth-section").classList.add("hidden");
  document.getElementById("projects-section").classList.add("hidden");
  document.getElementById("board-section").classList.remove("hidden");
  document.getElementById("board-project-name").textContent = project.name;
  loadTasks();
}

document.getElementById("back-to-projects-btn").addEventListener("click", () => {
  currentProject = null;
  showProjects();
});

// ---------- PROJECTS ----------

document.getElementById("create-project-btn").addEventListener("click", async () => {
  const nameInputEl = document.getElementById("project-name-input");
  const descInputEl = document.getElementById("project-desc-input");
  const name = nameInputEl.value.trim();
  const description = descInputEl.value.trim();

  if (!name) return;

  try {
    await apiRequest("/projects", "POST", { name, description });
    nameInputEl.value = "";
    descInputEl.value = "";
    loadProjects();
  } catch (err) {
    alert(err.message);
  }
});

async function loadProjects() {
  try {
    const projects = await apiRequest("/projects");
    renderProjects(projects);
  } catch (err) {
    console.log(err.message);
  }
}

function renderProjects(projects) {
  const grid = document.getElementById("projects-grid");
  grid.innerHTML = "";

  if (projects.length === 0) {
    grid.innerHTML = "<p>No projects yet. Create one above!</p>";
    return;
  }

  projects.forEach((project) => {
    const card = document.createElement("div");
    card.className = "project-card";
    card.innerHTML = `
      <h3>${project.name}</h3>
      <p>${project.description || "No description"}</p>
      <div class="member-count">${project.members.length} member(s)</div>
    `;
    card.addEventListener("click", () => {
      currentProjectMembers = project.members;
      showBoard(project);
    });
    grid.appendChild(card);
  });
}

// ---------- ADD MEMBER ----------

document.getElementById("add-member-btn").addEventListener("click", async () => {
  const input = document.getElementById("member-email-input");
  const email = input.value.trim();
  if (!email) return;

  try {
    const updatedProject = await apiRequest(`/projects/${currentProject._id}/members`, "POST", { email });
    currentProject = updatedProject;
    currentProjectMembers = updatedProject.members;
    input.value = "";
    alert("Member added successfully!");
  } catch (err) {
    alert(err.message);
  }
});

// ---------- TASKS ----------

document.querySelectorAll(".add-task-btn").forEach((btn) => {
  btn.addEventListener("click", async () => {
    const status = btn.dataset.status;
    const input = document.getElementById(`new-task-${status}`);
    const title = input.value.trim();
    if (!title) return;

    try {
      const task = await apiRequest(`/tasks/${currentProject._id}`, "POST", { title });
      if (status !== "todo") {
        // naya task hamesha "todo" mein banta hai, agar user ne kisi aur column mein banaya to status update kar do
        await apiRequest(`/tasks/${task._id}/status`, "PATCH", { status });
      }
      input.value = "";
      loadTasks();
    } catch (err) {
      alert(err.message);
    }
  });
});

async function loadTasks() {
  try {
    allTasks = await apiRequest(`/tasks/${currentProject._id}`);
    renderTasks();
  } catch (err) {
    console.log(err.message);
  }
}

function renderTasks() {
  const columns = ["todo", "in-progress", "done"];

  columns.forEach((status) => {
    const columnDiv = document.getElementById(`column-${status}`);
    columnDiv.innerHTML = "";

    const tasksForColumn = allTasks.filter((t) => t.status === status);

    tasksForColumn.forEach((task) => {
      const card = document.createElement("div");
      card.className = "task-card";
      card.innerHTML = `
        <h4>${task.title}</h4>
        ${task.assignedTo ? `<span class="assigned-tag">👤 ${task.assignedTo.name}</span>` : ""}
        <select data-task-id="${task._id}" class="status-select">
          <option value="todo" ${task.status === "todo" ? "selected" : ""}>To Do</option>
          <option value="in-progress" ${task.status === "in-progress" ? "selected" : ""}>In Progress</option>
          <option value="done" ${task.status === "done" ? "selected" : ""}>Done</option>
        </select>
      `;

      // Card click (select ke ilawa kahin bhi) -> modal khole
      card.addEventListener("click", (e) => {
        if (e.target.tagName !== "SELECT") {
          openTaskModal(task);
        }
      });

      columnDiv.appendChild(card);
    });
  });

  // Status dropdown change listener
  document.querySelectorAll(".status-select").forEach((select) => {
    select.addEventListener("click", (e) => e.stopPropagation());
    select.addEventListener("change", async (e) => {
      const taskId = e.target.dataset.taskId;
      const newStatus = e.target.value;
      try {
        await apiRequest(`/tasks/${taskId}/status`, "PATCH", { status: newStatus });
        loadTasks();
      } catch (err) {
        alert(err.message);
      }
    });
  });
}

// ---------- TASK MODAL ----------

function openTaskModal(task) {
  currentTaskId = task._id;
  document.getElementById("task-modal").classList.remove("hidden");
  document.getElementById("modal-task-title").textContent = task.title;
  document.getElementById("modal-task-description").textContent = task.description || "No description";

  const assignSelect = document.getElementById("modal-assign-select");
  assignSelect.innerHTML = `<option value="">-- Unassigned --</option>`;
  currentProjectMembers.forEach((member) => {
    const option = document.createElement("option");
    option.value = member._id;
    option.textContent = member.name;
    if (task.assignedTo && task.assignedTo._id === member._id) {
      option.selected = true;
    }
    assignSelect.appendChild(option);
  });

  loadComments(task._id);
}

document.getElementById("close-modal-btn").addEventListener("click", () => {
  document.getElementById("task-modal").classList.add("hidden");
  currentTaskId = null;
});

document.getElementById("modal-assign-select").addEventListener("change", async (e) => {
  const userId = e.target.value;
  try {
    await apiRequest(`/tasks/${currentTaskId}/assign`, "PATCH", { userId: userId || null });
    loadTasks();
  } catch (err) {
    alert(err.message);
  }
});

async function loadComments(taskId) {
  try {
    const comments = await apiRequest(`/comments/${taskId}`);
    const listDiv = document.getElementById("modal-comments-list");
    listDiv.innerHTML = comments.map((c) => `
      <div class="comment-item">
        <b>${c.author.name}</b>
        ${c.text}
      </div>
    `).join("");
  } catch (err) {
    console.log(err.message);
  }
}

document.getElementById("modal-comment-send-btn").addEventListener("click", async () => {
  const input = document.getElementById("modal-comment-input");
  const text = input.value.trim();
  if (!text || !currentTaskId) return;

  try {
    await apiRequest(`/comments/${currentTaskId}`, "POST", { text });
    input.value = "";
    loadComments(currentTaskId);
  } catch (err) {
    alert(err.message);
  }
});