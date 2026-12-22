import User from '../models/User.js';
import Turf from '../models/Turf.js';
import Booking from '../models/Booking.js';

const USER_ROLES = ['player', 'owner', 'admin'];
const OBJECT_ID_PATTERN = /^[0-9a-fA-F]{24}$/;
const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 100;

const isValidObjectId = (value) =>
  typeof value === 'string' && OBJECT_ID_PATTERN.test(value);

const parsePagination = (query) => {
  const page = query.page === undefined ? DEFAULT_PAGE : Number(query.page);
  const limit = query.limit === undefined ? DEFAULT_LIMIT : Number(query.limit);

  if (!Number.isSafeInteger(page) || page < 1) return null;
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > MAX_LIMIT) return null;

  return { page, limit };
};

const listUsers = async (req, res) => {
  const pagination = parsePagination(req.query);
  if (!pagination) {
    return res.status(400).json({
      message: `Page must be a positive integer and limit must be between 1 and ${MAX_LIMIT}`,
    });
  }

  const { page, limit } = pagination;
  const skip = (page - 1) * limit;

  const [users, total] = await Promise.all([
    User.find()
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    User.countDocuments(),
  ]);

  return res.status(200).json({
    users,
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
  });
};

const updateUserRole = async (req, res) => {
  const { id } = req.params;
  const { role } = req.body || {};

  if (!isValidObjectId(id)) {
    return res.status(400).json({ message: 'Invalid user id' });
  }
  if (typeof role !== 'string' || !USER_ROLES.includes(role)) {
    return res.status(400).json({
      message: `Role must be one of: ${USER_ROLES.join(', ')}`,
    });
  }

  const user = await User.findByIdAndUpdate(
    id,
    { role },
    { returnDocument: 'after', runValidators: true }
  );

  if (!user) {
    return res.status(404).json({ message: 'User not found' });
  }

  return res.status(200).json({ user });
};

const toggleUserBlock = async (req, res) => {
  const { id } = req.params;

  if (!isValidObjectId(id)) {
    return res.status(400).json({ message: 'Invalid user id' });
  }

  const user = await User.findById(id);
  if (!user) {
    return res.status(404).json({ message: 'User not found' });
  }

  user.isBlocked = !user.isBlocked;
  await user.save();

  return res.status(200).json({ user });
};

const getStats = async (req, res) => {
  const [totalUsers, totalTurfs, totalBookings, revenue] = await Promise.all([
    User.countDocuments(),
    Turf.countDocuments(),
    Booking.countDocuments(),
    Booking.aggregate([
      { $match: { paymentStatus: 'paid' } },
      { $group: { _id: null, total: { $sum: '$totalAmount' } } },
    ]),
  ]);

  const rawRevenue = revenue[0]?.total || 0;
  const totalRevenue = Math.round(rawRevenue * 100) / 100;

  return res.status(200).json({
    totalUsers,
    totalTurfs,
    totalBookings,
    totalRevenue,
  });
};

const getPayments = async (req, res) => {
  const payments = await Booking.find({ paymentStatus: 'paid' })
    .populate('playerId', 'name email role')
    .populate('turfId')
    .sort({ createdAt: -1, _id: -1 })
    .lean();

  return res.status(200).json({ payments });
};

export {
  listUsers,
  updateUserRole,
  toggleUserBlock,
  getStats,
  getPayments,
};
