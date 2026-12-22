const express = require('express');
const {
  register,
  login,
  googleLogin,
  getMe,
  logout,
} = require('../controllers/authController');
const { verifyJWT } = require('../middleware/auth');

const router = express.Router();

router.post('/register', register);
router.post('/login', login);
router.post('/google', googleLogin);
router.get('/me', verifyJWT, getMe);
router.post('/logout', logout);

module.exports = router;
