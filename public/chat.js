const state = {
  token: window.quickChat.getToken(),
  currentUser: null,
  users: [],
  groups: [],
  rooms: [],
  onlineUserIds: [],
  currentRoom: window.quickChat.getCurrentRoom(),
  socket: null,
  discover: [],
  favorites: window.quickChat.getFavorites(),
  typingUsers: new Map(),
  typingTimeout: null,
};

if (!state.token) {
  window.location.href = "/auth.html";
}

const roomTitle = document.getElementById("room-title");
const roomSubtitle = document.getElementById("room-subtitle");
const detailsRoomName = document.getElementById("details-room-name");
const detailsRoomCopy = document.getElementById("details-room-copy");
const messagesBox = document.getElementById("messages");
const roomsList = document.getElementById("rooms-list");
const favoritesList = document.getElementById("favorites-list");
const storyStrip = document.getElementById("story-strip");
const discoverList = document.getElementById("discover-list");
const typingIndicator = document.getElementById("typing-indicator");
const messageForm = document.getElementById("message-form");
const messageInput = document.getElementById("message-input");
const searchInput = document.getElementById("search-input");
const groupMembers = document.getElementById("group-members");
const groupStatus = document.getElementById("group-status");

function formatTime(value) {
  return new Date(value).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function getFilteredRooms() {
  const query = searchInput.value.trim().toLowerCase();
  return state.rooms.filter((room) => room.name.toLowerCase().includes(query));
}

function renderStories() {
  storyStrip.innerHTML = state.users
    .filter((user) => user.id !== state.currentUser.id)
    .slice(0, 8)
    .map((user) => {
      const online = state.onlineUserIds.includes(user.id);
      return `
        <button class="story-card" data-user-id="${user.id}">
          <span class="story-avatar ${online ? "online" : ""}">${user.name[0]}</span>
          <strong>${user.name}</strong>
        </button>
      `;
    })
    .join("");

  document.querySelectorAll(".story-card").forEach((button) => {
    button.addEventListener("click", async () => {
      const data = await window.quickChat.api("/api/chats/direct", {
        method: "POST",
        body: JSON.stringify({ targetUserId: button.dataset.userId }),
      });
      await openRoom(data.room);
      await refreshBootstrap();
    });
  });
}

function roomCard(room) {
  const isFavorite = state.favorites.includes(room.id);
  const preview = room.lastMessage ? room.lastMessage.text.slice(0, 44) : "No messages yet";
  return `
    <button class="room-card ${state.currentRoom?.id === room.id ? "active" : ""}" data-room-id="${room.id}">
      <div class="room-card-top">
        <strong>${room.name}</strong>
        <span>${isFavorite ? "★" : room.type === "group" ? "#" : "•"}</span>
      </div>
      <div class="room-card-bottom">
        <span>${preview}</span>
      </div>
    </button>
  `;
}

function attachRoomCardEvents() {
  document.querySelectorAll(".room-card").forEach((button) => {
    button.addEventListener("click", async () => {
      const room = state.rooms.find((item) => item.id === button.dataset.roomId);
      if (room) {
        await openRoom(room);
      }
    });
  });
}

function renderRooms() {
  const filtered = getFilteredRooms();
  const favorites = filtered.filter((room) => state.favorites.includes(room.id));
  const others = filtered.filter((room) => !state.favorites.includes(room.id));

  favoritesList.innerHTML = favorites.length ? favorites.map(roomCard).join("") : `<p class="empty-copy">No favorites yet.</p>`;
  roomsList.innerHTML = others.length ? others.map(roomCard).join("") : `<p class="empty-copy">No rooms match your search.</p>`;
  attachRoomCardEvents();
}

function renderGroupMembers() {
  groupMembers.innerHTML = state.users
    .filter((user) => user.id !== state.currentUser.id)
    .map(
      (user) => `
        <label class="member-option">
          <input type="checkbox" value="${user.id}" />
          <span>${user.name}</span>
        </label>
      `
    )
    .join("");
}

function renderDiscover() {
  discoverList.innerHTML = state.discover
    .map(
      (item) => `
        <article class="discover-card">
          <strong>${item.title}</strong>
          <p>${item.description}</p>
        </article>
      `
    )
    .join("");
}

function setGroupStatus(message, isError = false) {
  groupStatus.textContent = message;
  groupStatus.classList.toggle("error", isError);
}

function renderTyping() {
  const names = Array.from(state.typingUsers.values());
  typingIndicator.textContent = names.length ? `${names.join(", ")} typing...` : "";
}

function reactionRow(message) {
  const reactions = Array.isArray(message.reactions) ? message.reactions : [];
  const existing = reactions
    .map(
      (reaction) => `
        <button class="reaction-chip" data-message-id="${message.id}" data-emoji="${reaction.emoji}">
          ${reaction.emoji} ${reaction.userIds.length}
        </button>
      `
    )
    .join("");

  return `
    <div class="reaction-row">
      ${existing}
      <button class="reaction-chip soft" data-message-id="${message.id}" data-emoji="🔥">🔥</button>
      <button class="reaction-chip soft" data-message-id="${message.id}" data-emoji="✨">✨</button>
      <button class="reaction-chip soft" data-message-id="${message.id}" data-emoji="❤️">❤️</button>
    </div>
  `;
}

function renderMessages(messages) {
  messagesBox.innerHTML = messages
    .map((message) => {
      const mine = message.senderId === state.currentUser.id ? "mine" : "";
      return `
        <article class="message ${mine}">
          <div class="message-header">
            <strong>${message.senderName}</strong>
            <span>${formatTime(message.createdAt)}</span>
          </div>
          <p>${message.text}</p>
          ${reactionRow(message)}
        </article>
      `;
    })
    .join("");

  document.querySelectorAll(".reaction-chip").forEach((button) => {
    button.addEventListener("click", () => {
      if (state.socket && state.currentRoom) {
        state.socket.emit("message:react", {
          roomId: state.currentRoom.id,
          messageId: button.dataset.messageId,
          emoji: button.dataset.emoji,
        });
      }
    });
  });

  messagesBox.scrollTop = messagesBox.scrollHeight;
}

async function fetchMessages(roomId) {
  const data = await window.quickChat.api(`/api/messages/${encodeURIComponent(roomId)}`);
  renderMessages(data.messages);
}

async function openRoom(room) {
  state.currentRoom = room;
  window.quickChat.setCurrentRoom(room);
  roomTitle.textContent = room.name;
  roomSubtitle.textContent = room.subtitle || (room.type === "group" ? "Community room" : "Direct message");
  detailsRoomName.textContent = room.name;
  detailsRoomCopy.textContent = roomSubtitle.textContent;
  messageForm.classList.remove("hidden");

  if (state.socket) {
    state.socket.emit("join:room", room.id);
  }

  await fetchMessages(room.id);
  renderRooms();
}

function connectSocket() {
  state.socket = io({
    auth: {
      token: state.token,
    },
  });

  state.socket.on("message:new", async (message) => {
    if (state.currentRoom?.id === message.roomId) {
      await fetchMessages(message.roomId);
    }
    await refreshBootstrap();
  });

  state.socket.on("message:reaction", async (message) => {
    if (state.currentRoom?.id === message.roomId) {
      await fetchMessages(message.roomId);
    }
  });

  state.socket.on("presence:update", (onlineUserIds) => {
    state.onlineUserIds = onlineUserIds;
    renderStories();
  });

  state.socket.on("group:created", async ({ group }) => {
    await refreshBootstrap();

    if (state.currentUser && Array.isArray(group.memberIds) && group.memberIds.includes(state.currentUser.id)) {
      setGroupStatus(`New room added: ${group.name}`);
    }
  });

  state.socket.on("typing:update", ({ roomId, userId, userName, isTyping }) => {
    if (!state.currentRoom || roomId !== state.currentRoom.id || userId === state.currentUser.id) {
      return;
    }

    if (isTyping) {
      state.typingUsers.set(userId, userName);
    } else {
      state.typingUsers.delete(userId);
    }
    renderTyping();
  });
}

async function refreshBootstrap() {
  const [bootstrap, discover] = await Promise.all([
    window.quickChat.api("/api/bootstrap"),
    window.quickChat.api("/api/discover"),
  ]);

  state.currentUser = bootstrap.currentUser;
  state.users = bootstrap.users;
  state.groups = bootstrap.groups;
  state.rooms = bootstrap.rooms.sort((a, b) => {
    const aTime = a.lastMessage?.createdAt || "";
    const bTime = b.lastMessage?.createdAt || "";
    return bTime.localeCompare(aTime);
  });
  state.onlineUserIds = bootstrap.onlineUserIds;
  state.discover = discover.highlights;

  document.getElementById("current-user-name").textContent = state.currentUser.name;
  document.getElementById("current-user-about").textContent = state.currentUser.about || "Available";
  document.getElementById("profile-avatar").textContent = state.currentUser.name[0];

  renderStories();
  renderRooms();
  renderGroupMembers();
  renderDiscover();
}

document.getElementById("logout-btn").addEventListener("click", () => {
  window.quickChat.clearSession();
  window.location.href = "/auth.html";
});

document.getElementById("favorite-room-btn").addEventListener("click", () => {
  if (!state.currentRoom) {
    return;
  }
  const next = state.favorites.includes(state.currentRoom.id)
    ? state.favorites.filter((id) => id !== state.currentRoom.id)
    : [...state.favorites, state.currentRoom.id];
  state.favorites = next;
  window.quickChat.setFavorites(next);
  renderRooms();
});

searchInput.addEventListener("input", renderRooms);

document.getElementById("group-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const selectedIds = Array.from(groupMembers.querySelectorAll("input:checked")).map((input) => input.value);
  const name = document.getElementById("group-name").value.trim();

  if (!name || selectedIds.length === 0) {
    setGroupStatus("Add a room name and select at least one member.", true);
    return;
  }

  try {
    setGroupStatus("Creating room...");
    const data = await window.quickChat.api("/api/chats/group", {
      method: "POST",
      body: JSON.stringify({ name, memberIds: selectedIds }),
    });

    document.getElementById("group-name").value = "";
    groupMembers.querySelectorAll("input").forEach((input) => {
      input.checked = false;
    });

    await refreshBootstrap();
    await openRoom(data.group);
    setGroupStatus(`Room created: ${data.group.name}`);
  } catch (error) {
    setGroupStatus(error.message || "Could not create room.", true);
  }
});

messageForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const text = messageInput.value.trim();
  if (!text || !state.currentRoom || !state.socket) {
    return;
  }

  state.socket.emit("message:send", {
    roomId: state.currentRoom.id,
    text,
  });
  state.socket.emit("typing:stop", { roomId: state.currentRoom.id });
  messageInput.value = "";
});

messageInput.addEventListener("input", () => {
  if (!state.socket || !state.currentRoom) {
    return;
  }

  state.socket.emit("typing:start", { roomId: state.currentRoom.id });
  clearTimeout(state.typingTimeout);
  state.typingTimeout = setTimeout(() => {
    state.socket.emit("typing:stop", { roomId: state.currentRoom.id });
  }, 900);
});

(async function init() {
  try {
    await refreshBootstrap();
    connectSocket();

    if (state.currentRoom) {
      const matchedRoom = state.rooms.find((room) => room.id === state.currentRoom.id);
      if (matchedRoom) {
        await openRoom(matchedRoom);
      }
    }
  } catch {
    window.quickChat.clearSession();
    window.location.href = "/auth.html";
  }
})();
