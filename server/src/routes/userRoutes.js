import express from 'express';
import { updateMyProfile } from '../controllers/userController.js';
import { verifyAuth } from '../middleware/auth.js';

const router = express.Router();

router.patch('/me', verifyAuth, updateMyProfile);

export default router;
