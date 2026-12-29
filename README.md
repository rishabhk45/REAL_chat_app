# Real-Time Chat App

A full-stack real-time chat application built with the MERN stack and Socket.IO, supporting authenticated chat rooms, live presence tracking, typing indicators, cursor-based message pagination, emoji reactions, message deletion, and user profiles with avatars.

- **Live Demo:** https://real-chat-app-plum.vercel.app
- **Backend API URL:** https://real-chat-app-oagb.onrender.com/api
- **Health Check:** https://real-chat-app-oagb.onrender.com/api/health
- **Docs:** [API Reference](./API.md) · [Architecture](./ARCHITECTURE.md) · [Deployment Guide](./DEPLOYMENT.md) · [Changelog](./CHANGELOG.md)

---

## Features

- **Authentication & Security**
  - Register, login, and persistent JWT sessions (`bcryptjs` password hashing, `select: false` + `toJSON` stripping)
  - Protected REST routes and authenticated Socket.IO handshake middleware
  - Request body validation with Zod and centralized JSON error handling
  - Rate limiting on auth routes (10 requests / 15 minutes per IP)
  - Security headers with Helmet, payload size limit (`10kb`), and strict CORS origin allowlist
- **Chat Rooms & Real-Time Messaging**
  - Create and join rooms with membership verification on both REST and Socket.IO events
  - Instant message sending and broadcasting with deduplication
  - `Enter` to send, `Shift+Enter` for newline, smart auto-scroll with **New messages ↓** pill
  - Day-aware timestamps and consecutive message grouping by sender
  - Cursor-based pagination (`GET /api/rooms/:id/messages?before=<id>&limit=20`) keeping scroll position
- **Collaboration & UX**
  - Multi-tab-safe online users panel with green status indicators
  - Debounced typing indicators (`2s` inactivity timeout)
  - Unread message counter badges on inactive rooms and browser tab title counter (`(N) Chat App`)
  - Edit and delete own messages with custom confirmation modal and real-time sync
  - Reply/quote messages, copy message text, and in-room message search
  - Leave rooms, delete own rooms (cascading messages), and live sidebar room search (`Ctrl+K`)
  - Toggleable emoji reactions (`👍`, `❤️`, `😂`, `😮`, `🔥`) synced across all clients
  - Editable display name, bio (160 chars), and preset or initials-based avatars (`PATCH /api/auth/profile`)
  - Dark / light theme toggle, keyboard shortcuts modal (`Ctrl+/`), password visibility toggles
  - Loading skeletons, friendly empty states, toast notifications (`react-hot-toast`), and automatic socket reconnection banner
  - Responsive CSS Grid & Flexbox layout with mobile hamburger sidebar and online-users drawer

---

## Tech Stack

- **Frontend:** React, Vite, React Router, Axios, Socket.IO Client, React Hot Toast
- **Backend:** Node.js (ES Modules), Express 5, Socket.IO, Mongoose 9, Zod, JWT, bcryptjs, Helmet, express-rate-limit, Morgan, CORS
- **Database:** MongoDB (MongoDB Atlas in production)
- **Deployment:** Vercel (Frontend) · Render (Backend) · MongoDB Atlas (Database)

---

## Folder Structure

```text
REAL_chat_app/
├── client/
│   ├── public/
│   ├── src/
│   │   ├── api/
│   │   │   └── axios.js
│   │   ├── components/
│   │   │   ├── Avatar.jsx
│   │   │   ├── ChatRoom.jsx
│   │   │   ├── OnlineUsers.jsx
│   │   │   ├── ProfileModal.jsx
│   │   │   ├── ProtectedRoute.jsx
│   │   │   └── Sidebar.jsx
│   │   ├── context/
│   │   │   ├── AuthContext.jsx
│   │   │   └── SocketContext.jsx
│   │   ├── pages/
│   │   │   ├── Auth.css
│   │   │   ├── ChatHome.css
│   │   │   ├── ChatHome.jsx
│   │   │   ├── Login.jsx
│   │   │   └── Register.jsx
│   │   ├── utils/
│   │   │   └── avatars.js
│   │   ├── App.jsx
│   │   ├── index.css
│   │   ├── main.jsx
│   │   └── socket.js
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   ├── vercel.json
│   └── vite.config.js
├── server/
│   ├── config/
│   │   └── db.js
│   ├── controllers/
│   │   ├── authController.js
│   │   ├── messageController.js
│   │   └── roomController.js
│   ├── middleware/
│   │   ├── authMiddleware.js
│   │   ├── errorMiddleware.js
│   │   ├── rateLimitMiddleware.js
│   │   ├── socketAuth.js
│   │   └── validateMiddleware.js
│   ├── models/
│   │   ├── Message.js
│   │   ├── Room.js
│   │   └── User.js
│   ├── routes/
│   │   ├── authRoutes.js
│   │   ├── messageRoutes.js
│   │   └── roomRoutes.js
│   ├── socket/
│   │   └── chatHandlers.js
│   ├── utils/
│   │   └── AppError.js
│   ├── validators/
│   │   └── schemas.js
│   ├── .env.example
│   ├── index.js
│   └── package.json
├── .gitignore
├── DEPLOYMENT.md
└── README.md
```

---

## Local Setup

### 1. Clone the repository

```bash
git clone https://github.com/rishabhk45/REAL_chat_app.git
cd REAL_chat_app
```

### 2. Install dependencies

```bash
# Backend
cd server
npm install

# Frontend
cd ../client
npm install
```

### 3. Configure environment variables

Copy the example files and fill in your values:

```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```

On Windows PowerShell:

```powershell
Copy-Item server\.env.example server\.env
Copy-Item client\.env.example client\.env
```

### 4. Run the application

Start both servers in separate terminals:

```bash
# Terminal 1 — Backend (http://localhost:5000)
cd server
npm run dev

# Terminal 2 — Frontend (http://localhost:5173)
cd client
npm run dev
```

To build the client for production:

```bash
cd client
npm run build
```

---

## Environment Variables

### Server (`server/.env`)

| Variable | Required | Default | Description |
| :--- | :---: | :--- | :--- |
| `PORT` | No | `5000` | Port for the HTTP and Socket.IO server |
| `NODE_ENV` | No | `development` | Environment mode (`development` or `production`) |
| `CLIENT_URL` | Yes | `http://localhost:5173` | Allowed frontend origin(s) for CORS & Socket.IO (comma-separated) |
| `MONGO_URI` | Yes | — | MongoDB connection string |
| `JWT_SECRET` | Yes | — | Secret used to sign and verify JWT tokens |
| `JWT_EXPIRES_IN` | No | `7d` | JWT expiration duration |
| `SERVE_CLIENT` | No | — | Set to `true` in production only if serving `client/dist` from Express |

### Client (`client/.env`)

| Variable | Required | Default | Description |
| :--- | :---: | :--- | :--- |
| `VITE_API_URL` | Prod | `/api` | Backend REST API base URL (include `/api`) |
| `VITE_SOCKET_URL` | Prod | Same origin | Backend Socket.IO server origin (no `/api` suffix) |

---

## Running Tests

```bash
cd server
npm test
```

GitHub Actions (`.github/workflows/ci.yml`) runs server unit tests and the client production build on every push and pull request to `main`.

---

## Screenshots

> Replace the placeholders below with screenshots of your deployed app.

| Login / Register | Desktop Chat Room |
| :---: | :---: |
| ![Login Screenshot Placeholder](./docs/screenshots/login.png) | ![Chat Room Screenshot Placeholder](./docs/screenshots/chat-room.png) |

| Profile & Avatars | Mobile Responsive View |
| :---: | :---: |
| ![Profile Modal Screenshot Placeholder](./docs/screenshots/profile.png) | ![Mobile View Screenshot Placeholder](./docs/screenshots/mobile.png) |

---

## Author

- **Rishabh Kansal** — [@rishabhk45](https://github.com/rishabhk45)
- Repository: https://github.com/rishabhk45/REAL_chat_app
