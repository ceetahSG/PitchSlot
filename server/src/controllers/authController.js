const bcrypt = require('bcryptjs');
const { OAuth2Client } = require('google-auth-library');
const User = require('../models/User');
const { signToken } = require('../utils/jwt');

const COOKIE_NAME = 'token';
const COOKIE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const BCRYPT_ROUNDS = 12;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_NAME_LENGTH = 80;
const MAX_EMAIL_LENGTH = 254;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_BYTES = 72;

const normalizeEmail = (value) =>
  typeof value === 'string' ? value.trim().toLowerCase() : '';

const isValidEmail = (email) =>
  typeof email === 'string' &&
  email.length > 0 &&
  email.length <= MAX_EMAIL_LENGTH &&
  EMAIL_PATTERN.test(email);

const cookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/',
});

const toPublicUser = (user) => ({
  id: user._id.toString(),
  name: user.name,
  email: user.email,
  role: user.role,
  isBlocked: user.isBlocked,
});

const sendAuthResponse = (res, status, user) => {
  const token = signToken(user);
  res.cookie(COOKIE_NAME, token, {
    ...cookieOptions(),
    maxAge: COOKIE_MAX_AGE_MS,
  });

  return res.status(status).json({ user: toPublicUser(user), token });
};

const register = async (req, res) => {
  const body = req.body || {};
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = normalizeEmail(body.email);
  const password = body.password;

  if (!name || !email || typeof password !== 'string' || !password) {
    return res.status(400).json({ message: 'Name, email and password are required' });
  }
  if (name.length > MAX_NAME_LENGTH) {
    return res.status(400).json({
      message: `Name must be at most ${MAX_NAME_LENGTH} characters`,
    });
  }
  if (!isValidEmail(email)) {
    return res.status(400).json({ message: 'Invalid email address' });
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return res.status(400).json({
      message: `Password must be at least ${MIN_PASSWORD_LENGTH} characters`,
    });
  }
  if (Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_BYTES) {
    return res.status(400).json({
      message: `Password must be at most ${MAX_PASSWORD_BYTES} bytes`,
    });
  }

  const existingUser = await User.findOne({ email });
  if (existingUser) {
    return res.status(409).json({ message: 'Email is already registered' });
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

  let user;
  try {
    // Role is always forced to 'player' regardless of the request body.
    user = await User.create({ name, email, passwordHash, role: 'player' });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ message: 'Email is already registered' });
    }
    throw err;
  }

  return sendAuthResponse(res, 201, user);
};

const login = async (req, res) => {
  const body = req.body || {};
  const email = normalizeEmail(body.email);
  const password = body.password;

  if (!email || typeof password !== 'string' || !password) {
    return res.status(400).json({ message: 'Email and password are required' });
  }
  if (!isValidEmail(email)) {
    return res.status(400).json({ message: 'Invalid email address' });
  }
  if (Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_BYTES) {
    return res.status(401).json({ message: 'Invalid email or password' });
  }

  const user = await User.findOne({ email }).select('+passwordHash');
  if (!user || !user.passwordHash) {
    return res.status(401).json({ message: 'Invalid email or password' });
  }

  const passwordMatches = await bcrypt.compare(password, user.passwordHash);
  if (!passwordMatches) {
    return res.status(401).json({ message: 'Invalid email or password' });
  }

  if (user.isBlocked) {
    return res.status(403).json({ message: 'Account is blocked' });
  }

  return sendAuthResponse(res, 200, user);
};

const googleLogin = async (req, res) => {
  const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
  if (!idToken) {
    return res.status(400).json({ message: 'Google ID token is required' });
  }

  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    return res.status(500).json({ message: 'Google sign-in is not configured' });
  }

  let payload;
  try {
    const client = new OAuth2Client(clientId);
    const ticket = await client.verifyIdToken({ idToken, audience: clientId });
    payload = ticket.getPayload();
  } catch (err) {
    return res.status(401).json({ message: 'Invalid Google ID token' });
  }

  const googleId = payload?.sub;
  if (!googleId) {
    return res.status(401).json({ message: 'Invalid Google ID token' });
  }

  let user = await User.findOne({ googleId });

  if (!user) {
    const email = normalizeEmail(payload.email);
    if (!isValidEmail(email)) {
      return res.status(401).json({ message: 'Google account has no valid email' });
    }
    if (payload.email_verified === false) {
      return res.status(401).json({ message: 'Google account email is not verified' });
    }

    user = await User.findOne({ email });

    if (user) {
      if (user.googleId && user.googleId !== googleId) {
        return res.status(409).json({ message: 'Email is linked to another Google account' });
      }
      if (user.isBlocked) {
        return res.status(403).json({ message: 'Account is blocked' });
      }

      user.googleId = googleId;
      await user.save();
    } else {
      const payloadName = typeof payload.name === 'string' ? payload.name.trim() : '';
      const name = (payloadName || email.split('@')[0]).slice(0, MAX_NAME_LENGTH);

      try {
        user = await User.create({ name, email, googleId, role: 'player' });
      } catch (err) {
        if (err.code !== 11000) throw err;

        user = await User.findOne({ googleId });
        if (!user) {
          return res.status(409).json({ message: 'Google account conflict' });
        }
      }
    }
  }

  if (user.isBlocked) {
    return res.status(403).json({ message: 'Account is blocked' });
  }

  return sendAuthResponse(res, 200, user);
};

const getMe = (req, res) => res.status(200).json({ user: toPublicUser(req.user) });

const logout = (req, res) => {
  res.clearCookie(COOKIE_NAME, cookieOptions());
  return res.status(200).json({ message: 'Logged out' });
};

module.exports = { register, login, googleLogin, getMe, logout };
