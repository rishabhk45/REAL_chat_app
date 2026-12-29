# API Reference

Base URL: `https://real-chat-app-oagb.onrender.com/api` (local: `http://localhost:5000/api`)

All protected endpoints require:
```http
Authorization: Bearer <jwt_token>
```

---

## Health & Status

| Method | Path | Auth | Description |
| :--- | :--- | :---: | :--- |
| `GET` | `/` | No | Root service metadata |
| `GET` | `/api/health` | No | Health check (`{ status: "ok", message, timestamp }`) |

---

## Auth (`/api/auth`)

| Method | Path | Auth | Rate Limit | Body / Notes |
| :--- | :--- | :---: | :---: | :--- |
| `POST` | `/register` | No | 10 / 15m | `{ username, email, password }` → `201 { token, user }` |
| `POST` | `/login` | No | 10 / 15m | `{ email, password }` → `200 { token, user }` |
| `GET` | `/me` | Yes | — | Returns `200 { user }` (password omitted) |
| `PATCH` | `/profile` | Yes | — | `{ displayName?, avatar?, bio? }` → `200 { user }` |

---

## Rooms (`/api/rooms`)

All routes require authentication.

| Method | Path | Description |
| :--- | :--- | :--- |
| `GET` | `/` | List all rooms with populated `createdBy.username` |
| `POST` | `/` | Create room `{ name, description? }` → `201 { room }` |
| `DELETE` | `/:id` | Delete room and cascade messages (creator only) |
| `POST` | `/:id/join` | Add current user to `members` (`$addToSet`) |
| `POST` | `/:id/leave` | Remove current user from `members` (`$pull`) |
| `GET` | `/:id/messages` | Cursor pagination: `?before=<messageId>&limit=20` (member only) |
| `GET` | `/:id/messages/search` | Search room messages: `?q=<query>` (member only, max 50) |

---

## Messages (`/api/messages`)

All routes require authentication and message ownership.

| Method | Path | Body / Notes |
| :--- | :--- | :--- |
| `PATCH` | `/:id` | `{ content }` → updates message & sets `editedAt`, emits `messageUpdated` |
| `DELETE` | `/:id` | Deletes message, emits `messageDeleted` |

---

## Socket.IO Events

Connect to `VITE_SOCKET_URL` (no `/api` suffix) passing JWT via handshake:
```js
io(SOCKET_URL, { auth: { token }, transports: ['websocket', 'polling'] });
```

### Client → Server

| Event | Payload | Notes |
| :--- | :--- | :--- |
| `joinRoom` | `roomId, ack` | Verifies membership, joins room, updates presence |
| `leaveRoom` | `roomId, ack` | Leaves room, updates presence |
| `sendMessage` | `{ roomId, content, replyTo? }, ack` | Saves to MongoDB, populates `sender` & `replyTo`, emits `newMessage` + `roomNotification` |
| `typing` | `roomId` | Broadcasts `userTyping` to other users in the room |
| `toggleReaction` | `{ messageId, emoji }, ack` | Toggles `{ emoji, userId }`, emits `reactionUpdated` |

### Server → Client

| Event | Payload | Scope |
| :--- | :--- | :--- |
| `newMessage` | Message document | Room |
| `messageUpdated` | `{ roomId, message }` | Room |
| `messageDeleted` | `{ roomId, messageId }` | Room |
| `reactionUpdated` | `{ roomId, messageId, reactions }` | Room |
| `onlineUsers` | `{ roomId, users }` | Room |
| `userTyping` | `{ roomId, user }` | Room (excluding sender) |
| `roomNotification` | `{ roomId, messageId, senderId }` | Other members' `user:<id>` channel |
| `roomCreated` | `{ room }` | All connected clients |
| `roomUpdated` | `{ room }` | All connected clients |
| `roomDeleted` | `{ roomId }` | All connected clients |
| `roomError` / `messageError` | `{ message }` | Requesting socket |
