import { betterAuth } from 'better-auth';
import { APIError } from 'better-auth/api';
import { mongodbAdapter } from '@better-auth/mongo-adapter';
import { jwt } from 'better-auth/plugins';
import { z } from 'zod';
import { client, db } from '../config/db.js';

export const CLIENT_URL = (
  process.env.CLIENT_URL || 'http://localhost:3000'
).replace(/\/+$/, '');

// Signup accepts only player/owner; invalid values fall back to player, while admin is rejected.
const signupRoleSchema = z.preprocess(
  (value) => {
    if (typeof value !== 'string') return 'player';
    const normalized = value.trim().toLowerCase();
    if (normalized === 'admin') return normalized;
    return normalized === 'owner' ? 'owner' : 'player';
  },
  z.enum(['player', 'owner'], {
    error: 'Role must be either "player" or "owner"',
  }),
);

export const auth = betterAuth({
  baseURL: process.env.BETTER_AUTH_URL || 'http://localhost:5000',
  secret: process.env.BETTER_AUTH_SECRET,
  trustedOrigins: [CLIENT_URL],
  advanced: {
    defaultCookieAttributes: {
      sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
    },
  },
  database: mongodbAdapter(db, {
    client,
    usePlural: true,
    transaction: false,
  }),
  emailAndPassword: {
    enabled: true,
  },
  socialProviders: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID || '',
      clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
    },
  },
  user: {
    additionalFields: {
      role: {
        type: 'string',
        required: false,
        defaultValue: 'player',
        input: true,
        validator: {
          input: signupRoleSchema,
        },
      },
      isBlocked: {
        type: 'boolean',
        required: false,
        defaultValue: false,
        input: false,
      },
    },
  },
  databaseHooks: {
    user: {
      update: {
        // Role is assigned only at signup; later user updates must never change it.
        before: async (user) => {
          if (user.role !== undefined) {
            throw APIError.from('BAD_REQUEST', {
              message: 'Role can only be set during signup',
            });
          }
        },
      },
    },
  },
  plugins: [
    jwt({
      jwt: {
        definePayload: ({ user }) => ({
          id: user.id,
          email: user.email,
          role: user.role,
        }),
      },
    }),
  ],
});
