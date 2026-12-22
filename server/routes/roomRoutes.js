import { Router } from 'express';
import protect from '../middleware/authMiddleware.js';
import { createRoom, getRooms, joinRoom } from '../controllers/roomController.js';

const router = Router();

router.use(protect);

router.post('/', createRoom);
router.get('/', getRooms);
router.post('/:id/join', joinRoom);

export default router;
