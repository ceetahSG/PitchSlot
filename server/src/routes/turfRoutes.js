const express = require('express');
const {
  listTurfs,
  getTurf,
  createTurf,
  updateTurf,
  deleteTurf,
} = require('../controllers/turfController');
const { verifyJWT, verifyRole } = require('../middleware/auth');

const router = express.Router();

router.get('/', listTurfs);
router.get('/:id', getTurf);
router.post('/', verifyJWT, verifyRole('owner', 'admin'), createTurf);
router.patch('/:id', verifyJWT, verifyRole('owner', 'admin'), updateTurf);
router.delete('/:id', verifyJWT, verifyRole('owner', 'admin'), deleteTurf);

module.exports = router;
