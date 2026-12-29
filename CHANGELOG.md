# Changelog

All notable changes to this project are documented in this file.

## [1.1.0] - 2026-12-29

### Added
- Message editing (`PATCH /api/messages/:id`) with inline edit UI, `(edited)` indicator, and `messageUpdated` Socket.IO event
- Message replies/quotes (`replyTo` reference on `Message` model, populated on fetch/broadcast, preview bar in `ChatRoom`)
- In-room message search (`GET /api/rooms/:id/messages/search?q=...`) with escaped regex matching and collapsible search bar
- Sidebar room search filter with live `roomCreated`, `roomUpdated`, and `roomDeleted` socket sync
- Leave room (`POST /api/rooms/:id/leave`) and creator-only delete room (`DELETE /api/rooms/:id`) with cascading message removal
- Dark / light mode theme context (`ThemeContext`) persisted in `localStorage` with `prefers-color-scheme` support
- Accessible custom `ConfirmModal` replacing native `window.confirm` dialogs
- One-click message copy button with toast feedback
- User profile `bio` field (up to 160 chars) in `User` model, API validation, and `ProfileModal`
- Password visibility toggle on Login and Register forms
- Keyboard shortcuts modal (`Ctrl+/`) and `Ctrl+K` shortcut to focus room search
- Browser tab unread count indicator (`(N) Chat App`)
- Accessible `:focus-visible` outlines, `prefers-reduced-motion` support, and subtle message enter transitions
- Root `GET /` status route on backend API
- Server unit tests (`node --test`) for Zod validators, auth/socket middleware, and error handling
- GitHub Actions CI workflow (`.github/workflows/ci.yml`)
- `API.md` and `ARCHITECTURE.md` documentation

### Fixed
- Switched `express-rate-limit` to named `rateLimit` import to eliminate `WRN_ERL_DEPRECATED_DEFAULT_EXPORT`
- Ignored local `.agent/` directory in `.gitignore`

## [1.0.0] - 2026-12-22

### Added
- Initial MERN + Socket.IO monorepo (`client/` and `server/`)
- JWT authentication (`register`, `login`, `/me`, `PATCH /api/auth/profile`) with `bcryptjs`
- Chat rooms (`create`, `list`, `join`), real-time messaging, multi-tab-safe online presence, typing indicators, cursor pagination, unread badges, delete own messages, and emoji reactions
- Zod validation, centralized error handling, rate limiting, Helmet, and strict CORS allowlist
- Production deployment on Vercel (frontend), Render (backend), and MongoDB Atlas (database)
