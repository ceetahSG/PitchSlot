import express from 'express';
import {
  listUsers,
  updateUserRole,
  toggleUserBlock,
  getStats,
  getPayments,
} from '../controllers/adminController.js';
import { verifyAuth, verifyRole } from '../middleware/auth.js';

const router = express.Router();

router.use(verifyAuth, verifyRole('admin'));

router.get('/users', listUsers);
router.patch('/users/:id/role', updateUserRole);
router.patch('/users/:id/block', toggleUserBlock);
router.get('/stats', getStats);
router.get('/payments', getPayments);

export default router;
