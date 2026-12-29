# Architecture Overview

## System Diagram

```mermaid
flowchart LR
  subgraph Client["React + Vite (Vercel)"]
    UI["Pages & Components"]
    AuthCtx["AuthContext + Axios"]
    SocketCtx["SocketContext"]
    ThemeCtx["ThemeContext"]
  end

  subgraph Server["Node.js + Express 5 + Socket.IO (Render)"]
    HTTP["Express REST API\n(Helmet, CORS, Rate Limit, Zod)"]
    WS["Socket.IO Server\n(JWT Handshake, Presence Map)"]
    Models["Mongoose Models\n(User, Room, Message)"]
  end

  DB[("MongoDB Atlas")]

  UI --> AuthCtx
  UI --> SocketCtx
  UI --> ThemeCtx
  AuthCtx -->|"HTTPS REST + Bearer JWT"| HTTP
  SocketCtx -->|"WSS / Polling + handshake JWT"| WS
  HTTP --> Models
  WS --> Models
  Models --> DB
  HTTP -.->|"app.get('io')"| WS
```

## Key Design Decisions

### 1. Authentication & Security
- Passwords are hashed with `bcryptjs` in a Mongoose `pre('save')` hook and excluded via both `select: false` and `toJSON` transforms.
- Both REST routes (`protect`) and Socket.IO connections (`socketAuth`) verify JWTs signed with `process.env.JWT_SECRET`.
- The server validates `JWT_SECRET` and `MONGO_URI` at startup and refuses to boot if missing.
- Express applies `helmet()`, `express.json({ limit: '10kb' })`, `trust proxy` (for accurate IP rate limiting behind Render), and a normalized `CLIENT_URL` CORS allowlist shared with Socket.IO.

### 2. Real-Time State & Presence
- Presence is tracked in memory with `roomPresence: Map<roomId, Map<userId, { user, sockets }>>` and `socketRooms: Map<socketId, Set<roomId>>`. A user remains online until every open tab leaves or disconnects.
- Each connected socket also joins a personal channel (`user:${userId}`) so inactive-room unread badges receive `roomNotification` events without subscribing every client to full message streams from closed rooms.
- REST mutations (`editMessage`, `deleteMessage`, `createRoom`, `joinRoom`, `leaveRoom`, `deleteRoom`) access Socket.IO via `req.app.get('io')` to broadcast updates cleanly without circular imports.

### 3. Pagination & Scrolling
- `GET /api/rooms/:id/messages` uses cursor-based pagination (`before`, `limit`) backed by the `{ room: 1, createdAt: -1 }` compound index with `{ createdAt, _id }` tie-breaking.
- On the client, `useLayoutEffect` restores `scrollTop` by adding the height delta when older messages are prepended, while a `skipNextAutoScrollRef` prevents the auto-scroll effect from jumping back to the bottom.
