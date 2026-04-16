const express = require("express");
const http = require("http");
const path = require("path");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const { Server } = require("socket.io");
const {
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
} = require("./src/store");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const HOST = process.env.HOST || "127.0.0.1";
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || "dev-secret-change-me";
const onlineUsers = new Map();

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

function verifyPassword(password, storedHash) {
  const [salt, hash] = storedHash.split(":");
  const testHash = crypto.scryptSync(password, salt, 64).toString("hex");
  return crypto.timingSafeEqual(Buffer.from(hash, "hex"), Buffer.from(testHash, "hex"));
}

function createToken(user) {
  return jwt.sign({ userId: user.id, name: user.name }, JWT_SECRET, { expiresIn: "7d" });
}

function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;

  if (!token) {
    return res.status(401).json({ error: "Missing token" });
  }

  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const user = getUserById(payload.userId);

    if (!user) {
      return res.status(401).json({ error: "Invalid token" });
    }

    req.user = user;
    next();
  } catch {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
}

function sanitizeText(value, maxLength = 1000) {
  return String(value || "").trim().replace(/\s+/g, " ").slice(0, maxLength);
}

function roomSummary(roomId, currentUserId) {
  if (roomId.startsWith("direct:")) {
    const [, firstId, secondId] = roomId.split(":");
    const otherUserId = firstId === currentUserId ? secondId : firstId;
    const otherUser = getUserById(otherUserId);
    return {
      id: roomId,
      type: "direct",
      name: otherUser ? otherUser.name : "Direct Chat",
      subtitle: otherUser?.about || "Private conversation",
    };
  }

  const groups = getGroupsForUser(currentUserId);
  const group = groups.find((item) => item.id === roomId);
  return group || { id: roomId, type: "group", name: "Group", subtitle: "Community room" };
}

function broadcastPresence() {
  const onlineUserIds = Array.from(onlineUsers.entries())
    .filter(([, socketIds]) => socketIds.size > 0)
    .map(([userId]) => userId);
  io.emit("presence:update", onlineUserIds);
}

function emitToUsers(userIds, eventName, payload) {
  userIds.forEach((userId) => {
    const socketIds = onlineUsers.get(userId);
    if (!socketIds) {
      return;
    }

    socketIds.forEach((socketId) => {
      io.to(socketId).emit(eventName, payload);
    });
  });
}

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.post("/api/auth/register", (req, res) => {
  const name = sanitizeText(req.body.name, 40);
  const email = sanitizeText(req.body.email, 120).toLowerCase();
  const password = String(req.body.password || "");

  if (!name || !email || password.length < 4) {
    return res.status(400).json({ error: "Name, email and password are required" });
  }

  if (findUserByEmail(email)) {
    return res.status(409).json({ error: "User already exists" });
  }

  const user = createUser({
    name,
    email,
    passwordHash: hashPassword(password),
  });

  const token = createToken(user);
  return res.status(201).json({
    token,
    user: { id: user.id, name: user.name, email: user.email },
  });
});

app.post("/api/auth/login", (req, res) => {
  const email = sanitizeText(req.body.email, 120).toLowerCase();
  const password = String(req.body.password || "");
  const user = findUserByEmail(email);

  if (!user || !verifyPassword(password, user.passwordHash)) {
    return res.status(401).json({ error: "Invalid credentials" });
  }

  const token = createToken(user);
  return res.json({
    token,
    user: { id: user.id, name: user.name, email: user.email },
  });
});

app.get("/api/bootstrap", authMiddleware, (req, res) => {
  const users = getSafeUsers();
  const groups = getGroupsForUser(req.user.id);
  const rooms = getRoomSnapshotForUser(req.user.id);
  const onlineUserIds = Array.from(onlineUsers.entries())
    .filter(([, socketIds]) => socketIds.size > 0)
    .map(([userId]) => userId);

  return res.json({
    currentUser: { id: req.user.id, name: req.user.name, email: req.user.email, about: req.user.about },
    users,
    groups,
    rooms,
    onlineUserIds,
  });
});

app.post("/api/chats/direct", authMiddleware, (req, res) => {
  const targetUserId = sanitizeText(req.body.targetUserId, 64);
  const targetUser = getUserById(targetUserId);

  if (!targetUser || targetUser.id === req.user.id) {
    return res.status(400).json({ error: "Invalid target user" });
  }

  const roomId = getDirectRoomId(req.user.id, targetUser.id);
  return res.json({ room: roomSummary(roomId, req.user.id) });
});

app.post("/api/chats/group", authMiddleware, (req, res) => {
  const name = sanitizeText(req.body.name, 60);
  const memberIds = Array.isArray(req.body.memberIds) ? req.body.memberIds : [];
  const uniqueIds = Array.from(new Set([req.user.id, ...memberIds])).filter((id) => getUserById(id));

  if (!name || uniqueIds.length < 2) {
    return res.status(400).json({ error: "Group name and at least one participant are required" });
  }

  const group = createGroup({ name, memberIds: uniqueIds });
  emitToUsers(uniqueIds, "group:created", { group });
  return res.status(201).json({ group });
});

app.get("/api/discover", authMiddleware, (_req, res) => {
  return res.json({
    highlights: [
      {
        title: "Launch Rooms",
        description: "Rooms designed for campaigns, communities, and team standups.",
      },
      {
        title: "Fast Reactions",
        description: "React to messages with one tap to keep conversations light and lively.",
      },
      {
        title: "Presence + Typing",
        description: "See who is online and who is responding in real time.",
      },
    ],
  });
});

app.get("/api/messages/:roomId", authMiddleware, (req, res) => {
  const roomId = sanitizeText(req.params.roomId, 120);
  return res.json({ messages: getMessagesForRoom(roomId) });
});

io.use((socket, next) => {
  const token = socket.handshake.auth?.token;

  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const user = getUserById(payload.userId);

    if (!user) {
      return next(new Error("Unauthorized"));
    }

    socket.user = user;
    return next();
  } catch {
    return next(new Error("Unauthorized"));
  }
});

io.on("connection", (socket) => {
  const user = socket.user;
  const socketIds = onlineUsers.get(user.id) || new Set();
  socketIds.add(socket.id);
  onlineUsers.set(user.id, socketIds);
  broadcastPresence();

  socket.on("join:room", (roomId) => {
    socket.join(roomId);
  });

  socket.on("message:send", ({ roomId, text }) => {
    const cleanText = sanitizeText(text, 1000);
    if (!roomId || !cleanText) {
      return;
    }

    const message = saveMessage({
      roomId,
      senderId: user.id,
      senderName: user.name,
      text: cleanText,
    });

    io.to(roomId).emit("message:new", message);
  });

  socket.on("message:react", ({ roomId, messageId, emoji }) => {
    const message = toggleReaction({
      roomId,
      messageId,
      emoji: sanitizeText(emoji, 8),
      userId: user.id,
    });

    if (message) {
      io.to(roomId).emit("message:reaction", message);
    }
  });

  socket.on("typing:start", ({ roomId }) => {
    if (roomId) {
      socket.to(roomId).emit("typing:update", {
        roomId,
        userId: user.id,
        userName: user.name,
        isTyping: true,
      });
    }
  });

  socket.on("typing:stop", ({ roomId }) => {
    if (roomId) {
      socket.to(roomId).emit("typing:update", {
        roomId,
        userId: user.id,
        userName: user.name,
        isTyping: false,
      });
    }
  });

  socket.on("disconnect", () => {
    const currentSocketIds = onlineUsers.get(user.id);
    if (currentSocketIds) {
      currentSocketIds.delete(socket.id);
      if (currentSocketIds.size === 0) {
        onlineUsers.delete(user.id);
      } else {
        onlineUsers.set(user.id, currentSocketIds);
      }
    }
    broadcastPresence();
  });
});

server.listen(PORT, HOST, () => {
  console.log(`Quick Chat running on http://${HOST}:${PORT}`);
});
