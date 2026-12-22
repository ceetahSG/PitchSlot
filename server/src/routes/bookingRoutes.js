const express = require('express');
const {
  checkout,
  verifyPayment,
  getMyBookings,
  getOwnerBookings,
  updateBookingStatus,
  deleteBooking,
} = require('../controllers/bookingController');
const { verifyJWT, verifyRole } = require('../middleware/auth');

const router = express.Router();

router.post('/checkout', verifyJWT, verifyRole('player'), checkout);
router.post('/verify', verifyJWT, verifyPayment);
router.get('/my', verifyJWT, getMyBookings);
router.get('/owner', verifyJWT, verifyRole('owner'), getOwnerBookings);
router.patch('/:id/status', verifyJWT, updateBookingStatus);
router.delete('/:id', verifyJWT, deleteBooking);

module.exports = router;
