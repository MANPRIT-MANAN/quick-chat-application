Quick Chat Application - https://quick-chat-application.onrender.com

# Quick Chat Application

This is a minimal but polished real-time chat app built to stay simple.

## What it includes

- User registration and login
- JWT-based authentication
- One-to-one chat
- Group chat
- Online/offline presence
- Real-time messaging with Socket.IO
- Typing indicators
- Message reactions
- Favorites for rooms
- Multi-page UI: landing, auth, explore, and chat
- Local JSON-based message persistence
- Single-command startup
- Simple Docker support

## Why this version is minimal

This project intentionally avoids MongoDB, Redis, Kubernetes, OAuth, and other cloud-heavy pieces. Data is stored in `data/store.json`, which makes the app easy to run and demo locally while still feeling like a modern chat product.

## Stack

- Backend: Node.js + Express
- Real-time: Socket.IO
- Auth: JWT
- Frontend: Multi-page HTML/CSS/JS served by Express
- Storage: Local JSON file

## Run locally

```bash
npm install
npm start
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000)

## Deploy on Render

This project is ready for a simple Render deployment with the included [render.yaml](/Users/utkarshanand/Desktop/Quick%20Chat%20Application/render.yaml).

### Important free-tier note

The current app stores users, groups, and messages in `data/store.json`.

On Render Free web services, the filesystem is ephemeral. Render's docs say free web services can spin down after 15 minutes of inactivity, and local files are lost on restarts, redeploys, or spin-downs. That means registered users and chat history are not permanent on the free plan.

If you only need a demo or portfolio deployment, this is fine.

If you want persistent user and chat data, the next step is to move storage to a database.

### Deploy steps

1. Push this project to GitHub.
2. Create a new Web Service on Render and connect that repository.
3. Render can detect the included `render.yaml`, or you can set the same values manually:
   - Build Command: `npm install`
   - Start Command: `npm start`
   - Health Check Path: `/api/health`
   - `HOST=0.0.0.0`
4. Deploy.

### Why Render

- Render currently offers free web services: [Render Free Deploys](https://render.com/docs/free)
- Render free web services support Node apps and WebSockets, but they spin down on idle and their filesystem is ephemeral: [Render Free Limitations](https://render.com/docs/free)
- Persistent disks exist only for paid services: [Render Persistent Disks](https://render.com/docs/disks)

## API

### `POST /api/auth/register`

Request body:

```json
{
  "name": "Aman",
  "email": "aman@example.com",
  "password": "1234"
}
```

### `POST /api/auth/login`

Request body:

```json
{
  "email": "aman@example.com",
  "password": "1234"
}
```

### `GET /api/bootstrap`

Requires `Authorization: Bearer <token>`

Returns current user, users, groups, and online presence data.

### `POST /api/chats/direct`

Creates or opens a direct chat room.

### `POST /api/chats/group`

Creates a group chat.

### `GET /api/messages/:roomId`

Returns chat history for the selected room.

### `GET /api/discover`

Returns feature highlight cards used by the side panel.

## Socket events

- `join:room`
- `message:send`
- `message:new`
- `message:react`
- `message:reaction`
- `typing:start`
- `typing:stop`
- `typing:update`
- `presence:update`

## Folder structure

```text
.
├── public/
├── src/
├── data/
├── server.js
├── package.json
└── Dockerfile
```

## Notes

- This is production-style in structure, but intentionally lightweight in infrastructure.
- For a larger system, you can later swap the JSON store with MongoDB and add Redis-backed Socket.IO scaling.
