const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const dataDir = path.join(__dirname, "..", "data");
const dataFile = path.join(dataDir, "store.json");

if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const defaultState = {
  users: [],
  groups: [],
  messages: [],
};

function loadState() {
  if (!fs.existsSync(dataFile)) {
    fs.writeFileSync(dataFile, JSON.stringify(defaultState, null, 2));
    return { ...defaultState };
  }

  const raw = fs.readFileSync(dataFile, "utf8");
  return JSON.parse(raw);
}

const state = loadState();

function persist() {
  fs.writeFileSync(dataFile, JSON.stringify(state, null, 2));
}

function ensureDemoData() {
  const demoUsers = [
    {
      id: "demo-mia",
      name: "Mia",
      email: "mia@quickchat.dev",
      passwordHash: "demo:demo",
      about: "Design lead sharing product drops",
      createdAt: "2026-04-16T00:00:00.000Z",
    },
    {
      id: "demo-leo",
      name: "Leo",
      email: "leo@quickchat.dev",
      passwordHash: "demo:demo",
      about: "Growth manager watching community trends",
      createdAt: "2026-04-16T00:00:00.000Z",
    },
    {
      id: "demo-zara",
      name: "Zara",
      email: "zara@quickchat.dev",
      passwordHash: "demo:demo",
      about: "Creator partnerships and launch vibes",
      createdAt: "2026-04-16T00:00:00.000Z",
    },
  ];

  demoUsers.forEach((user) => {
    if (!state.users.some((existing) => existing.id === user.id)) {
      state.users.push(user);
    }
  });

  const demoGroups = [
    {
      id: "group:product-launch",
      type: "group",
      name: "Product Launch",
      memberIds: ["demo-mia", "demo-leo", "demo-zara"],
      createdAt: "2026-04-16T00:00:00.000Z",
    },
    {
      id: "group:design-corner",
      type: "group",
      name: "Design Corner",
      memberIds: ["demo-mia", "demo-zara"],
      createdAt: "2026-04-16T00:00:00.000Z",
    },
  ];

  demoGroups.forEach((group) => {
    if (!state.groups.some((existing) => existing.id === group.id)) {
      state.groups.push(group);
    }
  });

  const demoMessages = [
    {
      id: "msg-demo-1",
      roomId: "group:product-launch",
      senderId: "demo-mia",
      senderName: "Mia",
      text: "Welcome to Quick Chat. This room is your launch war-room for ideas, announcements, and fast feedback.",
      reactions: [{ emoji: "🔥", userIds: ["demo-leo", "demo-zara"] }],
      createdAt: "2026-04-16T09:00:00.000Z",
    },
    {
      id: "msg-demo-2",
      roomId: "group:design-corner",
      senderId: "demo-zara",
      senderName: "Zara",
      text: "New moodboards are in. Loving the brighter gradients and the cleaner room layout.",
      reactions: [{ emoji: "✨", userIds: ["demo-mia"] }],
      createdAt: "2026-04-16T10:15:00.000Z",
    },
  ];

  demoMessages.forEach((message) => {
    if (!state.messages.some((existing) => existing.id === message.id)) {
      state.messages.push(message);
    }
  });

  persist();
}

function createUser({ name, email, passwordHash }) {
  const user = {
    id: crypto.randomUUID(),
    name,
    email,
    passwordHash,
    about: "Available for quick replies",
    createdAt: new Date().toISOString(),
  };

  state.users.push(user);
  persist();
  return user;
}

function findUserByEmail(email) {
  return state.users.find((user) => user.email === email);
}

function getUserById(userId) {
  return state.users.find((user) => user.id === userId);
}

function getSafeUsers() {
  return state.users.map(({ id, name, email, about }) => ({ id, name, email, about }));
}

function createGroup({ name, memberIds }) {
  const group = {
    id: `group:${crypto.randomUUID()}`,
    type: "group",
    name,
    memberIds,
    createdAt: new Date().toISOString(),
  };

  state.groups.push(group);
  persist();
  return group;
}

function getGroupsForUser(userId) {
  return state.groups.filter((group) => group.memberIds.includes(userId));
}

function getDirectRoomId(firstUserId, secondUserId) {
  return `direct:${[firstUserId, secondUserId].sort().join(":")}`;
}

function saveMessage({ roomId, senderId, senderName, text }) {
  const message = {
    id: crypto.randomUUID(),
    roomId,
    senderId,
    senderName,
    text,
    reactions: [],
    createdAt: new Date().toISOString(),
  };

  state.messages.push(message);
  persist();
  return message;
}

function getMessagesForRoom(roomId) {
  return state.messages.filter((message) => message.roomId === roomId);
}

function getMessageById(messageId) {
  return state.messages.find((message) => message.id === messageId);
}

function toggleReaction({ messageId, emoji, userId }) {
  const message = getMessageById(messageId);
  if (!message) {
    return null;
  }

  message.reactions = Array.isArray(message.reactions) ? message.reactions : [];
  const reaction = message.reactions.find((item) => item.emoji === emoji);

  if (!reaction) {
    message.reactions.push({ emoji, userIds: [userId] });
  } else if (reaction.userIds.includes(userId)) {
    reaction.userIds = reaction.userIds.filter((id) => id !== userId);
    if (reaction.userIds.length === 0) {
      message.reactions = message.reactions.filter((item) => item.emoji !== emoji);
    }
  } else {
    reaction.userIds.push(userId);
  }

  persist();
  return message;
}

function getRoomSnapshotForUser(userId) {
  const directRoomIds = new Set(
    state.messages
      .filter((message) => message.roomId.startsWith("direct:") && message.roomId.includes(userId))
      .map((message) => message.roomId)
  );

  const rooms = [
    ...Array.from(directRoomIds).map((roomId) => {
      const [, firstId, secondId] = roomId.split(":");
      const otherUserId = firstId === userId ? secondId : firstId;
      const otherUser = getUserById(otherUserId);
      return {
        id: roomId,
        type: "direct",
        name: otherUser ? otherUser.name : "Direct Chat",
      };
    }),
    ...getGroupsForUser(userId).map((group) => ({
      id: group.id,
      type: group.type,
      name: group.name,
    })),
  ];

  return rooms.map((room) => {
    const roomMessages = getMessagesForRoom(room.id);
    const lastMessage = roomMessages[roomMessages.length - 1] || null;
    return {
      ...room,
      lastMessage,
    };
  });
}

ensureDemoData();

module.exports = {
  createUser,
  findUserByEmail,
  getSafeUsers,
  getUserById,
  createGroup,
  getGroupsForUser,
  getMessagesForRoom,
  saveMessage,
  getDirectRoomId,
  toggleReaction,
  getRoomSnapshotForUser,
};
