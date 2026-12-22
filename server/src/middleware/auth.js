import { fromNodeHeaders } from 'better-auth/node';
import { auth } from '../lib/auth.js';
import User from '../models/User.js';

const getBearerToken = (req) => {
  const header = req.headers.authorization;
  if (typeof header !== 'string') return null;

  const match = header.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() || null;
};

/**
 * Validates the Better Auth session (or a JWT issued by the Better Auth JWT
 * plugin) and blocks users flagged with isBlocked.
 */
export const verifyAuth = async (req, res, next) => {
  const session = await auth.api.getSession({
    headers: fromNodeHeaders(req.headers),
  });

  if (session?.user) {
    if (session.user.isBlocked) {
      return res.status(403).json({ message: 'Account is blocked' });
    }

    req.user = session.user;
    req.session = session.session;
    return next();
  }

  const token = getBearerToken(req);
  if (token) {
    try {
      const { payload } = await auth.api.verifyJWT({ body: { token } });
      const userId = payload?.id || payload?.sub;
      const user = userId ? await User.findById(userId).lean() : null;

      if (user) {
        if (user.isBlocked) {
          return res.status(403).json({ message: 'Account is blocked' });
        }

        req.user = { ...user, id: String(user._id) };
        return next();
      }
    } catch (err) {
      // Invalid JWT falls through to the 401 response.
    }
  }

  return res.status(401).json({ message: 'Authentication required' });
};

/**
 * Requires the authenticated user to have one of the allowed roles.
 */
export const verifyRole = (...roles) => {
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
