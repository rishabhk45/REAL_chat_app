import { Router } from 'express';
import protect from '../middleware/authMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import { editMessageSchema } from '../validators/schemas.js';
import { deleteMessage, editMessage } from '../controllers/messageController.js';

const router = Router();

router.use(protect);

router.patch('/:id', validateBody(editMessageSchema), editMessage);
router.delete('/:id', deleteMessage);

export default router;
