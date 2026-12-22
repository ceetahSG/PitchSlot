import express from 'express';
import {
  listTurfs,
  getTurf,
  getTurfAvailability,
  createTurf,
  updateTurf,
  deleteTurf,
} from '../controllers/turfController.js';
import { verifyAuth, verifyRole } from '../middleware/auth.js';

const router = express.Router();

router.get('/', listTurfs);
router.get('/:id/availability', getTurfAvailability);
router.get('/:id', getTurf);
router.post('/', verifyAuth, verifyRole('owner', 'admin'), createTurf);
router.patch('/:id', verifyAuth, verifyRole('owner', 'admin'), updateTurf);
router.delete('/:id', verifyAuth, verifyRole('owner', 'admin'), deleteTurf);

export default router;
