import { Router } from 'express';
import protect from '../middleware/authMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import { createRoomSchema } from '../validators/schemas.js';
import { createRoom, deleteRoom, getRooms, joinRoom, leaveRoom } from '../controllers/roomController.js';
import { getRoomMessages, searchRoomMessages } from '../controllers/messageController.js';

const router = Router();

router.use(protect);

router.post('/', validateBody(createRoomSchema), createRoom);
router.get('/', getRooms);
router.delete('/:id', deleteRoom);
router.post('/:id/join', joinRoom);
router.post('/:id/leave', leaveRoom);
router.get('/:id/messages/search', searchRoomMessages);
router.get('/:id/messages', getRoomMessages);

export default router;
