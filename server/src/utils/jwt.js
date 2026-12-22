const jwt = require('jsonwebtoken');

const JWT_EXPIRES_IN = '7d';

const getSecret = () => {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET is not defined');
  }
  return secret;
};

const signToken = (user) => {
  const id = typeof user === 'string' ? user : (user?._id ?? user?.id);
  if (!id) {
    throw new Error('User id is required');
  }

  const payload = { sub: String(id), id: String(id) };
  if (user?.role) payload.role = user.role;

  return jwt.sign(payload, getSecret(), { expiresIn: JWT_EXPIRES_IN });
};

const verifyToken = (token) => jwt.verify(token, getSecret());

module.exports = { signToken, verifyToken };
