const User = require('../models/User');
const { verifyToken } = require('../utils/jwt');

const extractToken = (req) => {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string') {
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (match && match[1].trim()) {
      return match[1].trim();
    }
  }

  return req.cookies?.token || null;
};

const verifyJWT = async (req, res, next) => {
  const token = extractToken(req);
  if (!token) {
    return res.status(401).json({ message: 'Authentication required' });
  }

  let decoded;
  try {
    decoded = verifyToken(token);
  } catch (err) {
    return res.status(401).json({ message: 'Invalid or expired token' });
  }

  const userId = decoded.sub || decoded.id;
  if (!userId) {
    return res.status(401).json({ message: 'Invalid or expired token' });
  }

  let user;
  try {
    user = await User.findById(userId);
  } catch (err) {
    if (err.name === 'CastError') {
      return res.status(401).json({ message: 'Invalid or expired token' });
    }
    return next(err);
  }

  if (!user) {
    return res.status(401).json({ message: 'Invalid or expired token' });
  }

  if (user.isBlocked) {
    return res.status(403).json({ message: 'Account is blocked' });
  }

  req.user = user;
  return next();
};

const verifyRole = (...roles) => {
  const allowedRoles = roles.flat();

  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ message: 'Authentication required' });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ message: 'Forbidden' });
    }

    return next();
  };
};

module.exports = { verifyJWT, verifyRole };
