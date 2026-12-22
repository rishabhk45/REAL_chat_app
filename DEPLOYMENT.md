# Deployment Guide

This guide deploys the Real-Time Chat App with three separate services:

- **Database:** MongoDB Atlas (M0 Free Tier)
- **Backend (Express + Socket.IO):** Render
- **Frontend (React + Vite):** Vercel

---

## 1. MongoDB Atlas (Free Tier)

1. Create an account at [MongoDB Atlas](https://www.mongodb.com/atlas) and click **Create** -> **M0 Free**.
2. Choose a cloud provider and region close to your Render backend (e.g., AWS Singapore / Frankfurt / Oregon).
3. Under **Database Access**:
   - Click **Add New Database User**.
   - Choose **Password** authentication, create a username and strong password (URL-encode special characters in the password if used in the URI).
   - Grant the role **Read and write to any database**.
4. Under **Network Access**:
   - Click **Add IP Address** -> **Allow Access from Anywhere** (`0.0.0.0/0`). Render's free tier uses dynamic outbound IPs, so `0.0.0.0/0` is required unless you use a paid static egress IP.
5. Click **Connect** on your cluster -> **Drivers** (Node.js) and copy the connection string. Replace `<password>` and append the database name:
   ```text
   mongodb+srv://<username>:<password>@<cluster>.mongodb.net/chat-app?retryWrites=true&w=majority
   ```

---

## 2. Backend on Render (Express + Socket.IO)

1. Sign in to [Render](https://render.com) and click **New** -> **Web Service**.
2. Connect your GitHub repository (`rishabhk45/REAL_chat_app`).
3. Configure the service:
   - **Root Directory:** `server`
   - **Runtime:** `Node`
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Instance Type:** Free (note: free services spin down after inactivity)
4. Add **Environment Variables** in Render:

   | Key | Value |
   | :--- | :--- |
   | `NODE_ENV` | `production` |
   | `MONGO_URI` | Your MongoDB Atlas connection string |
   | `JWT_SECRET` | Strong random secret (e.g. `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`) |
   | `JWT_EXPIRES_IN` | `7d` |
   | `CLIENT_URL` | Your Vercel URL without trailing slash (e.g. `https://your-app.vercel.app`) — update after Step 3 if needed |

   *(Do not hardcode `PORT`; Render injects it automatically.)*

5. Click **Create Web Service** and wait for the deploy to finish.
6. Verify the health endpoint:
   ```text
   https://<your-render-service>.onrender.com/api/health
   ```
   Expected response (`200 OK`):
   ```json
   { "status": "ok", "message": "Server is running", "timestamp": "..." }
   ```

---

## 3. Frontend on Vercel (React + Vite)

1. Sign in to [Vercel](https://vercel.com) and click **Add New** -> **Project**.
2. Import your GitHub repository (`rishabhk45/REAL_chat_app`).
3. Configure the project:
   - **Framework Preset:** `Vite`
   - **Root Directory:** `client`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
4. Add **Environment Variables** in Vercel:

   | Key | Value |
   | :--- | :--- |
   | `VITE_API_URL` | `https://<your-render-service>.onrender.com/api` |
   | `VITE_SOCKET_URL` | `https://<your-render-service>.onrender.com` (NO `/api`, NO trailing slash) |

5. **SPA Rewrite Rules:** Already configured in [`client/vercel.json`](client/vercel.json):
   ```json
   {
     "rewrites": [
       { "source": "/(.*)", "destination": "/index.html" }
     ]
   }
   ```
   This ensures refreshing `/login` or `/register` returns `index.html` instead of a 404.
6. Click **Deploy**.
7. Copy your live Vercel URL (e.g., `https://your-app.vercel.app`) and update `CLIENT_URL` on Render to match **exactly** (no trailing slash). Redeploy/restart Render so the new CORS allowlist takes effect.

---

## 4. Testing the Live Socket.IO Connection

1. Open your deployed Vercel URL in **two different browser windows** (or one normal + one incognito window).
2. Register two accounts (or sign in to two existing accounts).
3. Open **DevTools -> Network -> WS** filter on both windows.
4. Confirm you see a WebSocket connection to:
   ```text
   wss://<your-render-service>.onrender.com/socket.io/?EIO=4&transport=websocket...
   ```
   with status **101 Switching Protocols** (and no red CORS errors in the Console tab).
5. Join the same room in both windows and verify:
   - Both usernames appear in the **Online** panel immediately.
   - Typing in one window displays `... is typing...` in the other.
   - Sending a message appears immediately in both windows and persists after refreshing.
   - Closing one tab removes that user from the **Online** panel automatically.
   - Deleting a message removes it in both windows in real time.

> **Troubleshooting tip:** If Socket.IO fails to connect after a fresh deploy, check that:
> - `CLIENT_URL` on Render matches the Vercel origin **exactly** (including `https://`, no trailing slash).
> - `VITE_SOCKET_URL` on Vercel points to the Render root origin (no `/api` suffix).
> - `VITE_API_URL` on Vercel includes `/api`.
> - The Render service is awake (visit `/api/health` first if on the free tier).
