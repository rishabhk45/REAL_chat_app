import { Router } from 'express';
import protect from '../middleware/authMiddleware.js';
import { deleteMessage } from '../controllers/messageController.js';

const router = Router();

router.use(protect);

router.delete('/:id', deleteMessage);

export default router;
