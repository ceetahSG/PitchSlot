import express from 'express';
import {
  checkout,
  verifyPayment,
  getMyBookings,
  getOwnerBookings,
  updateBookingStatus,
  deleteBooking,
} from '../controllers/bookingController.js';
import { verifyAuth, verifyRole } from '../middleware/auth.js';

const router = express.Router();

router.post('/checkout', verifyAuth, verifyRole('player'), checkout);
router.post('/verify', verifyAuth, verifyPayment);
router.get('/my', verifyAuth, getMyBookings);
router.get('/owner', verifyAuth, verifyRole('owner'), getOwnerBookings);
router.patch('/:id/status', verifyAuth, updateBookingStatus);
router.delete('/:id', verifyAuth, deleteBooking);

export default router;
