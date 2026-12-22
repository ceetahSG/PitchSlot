const express = require('express');
const {
  listUsers,
  updateUserRole,
  toggleUserBlock,
  getStats,
  getPayments,
} = require('../controllers/adminController');
const { verifyJWT, verifyRole } = require('../middleware/auth');

const router = express.Router();

router.use(verifyJWT, verifyRole('admin'));

router.get('/users', listUsers);
router.patch('/users/:id/role', updateUserRole);
router.patch('/users/:id/block', toggleUserBlock);
router.get('/stats', getStats);
router.get('/payments', getPayments);

module.exports = router;
