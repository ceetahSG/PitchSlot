import { z } from 'zod';
import User from '../models/User.js';

const NAME_MAX_LENGTH = 100;
const IMAGE_URL_MAX_LENGTH = 2048;
const OBJECT_ID_PATTERN = /^[0-9a-fA-F]{24}$/;

/** Only absolute http(s) URLs are accepted for profile images. */
const isValidImageUrl = (value) => {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
};

const updateProfileSchema = z
  .object({
    name: z
      .string({ error: 'Name must be a string' })
      .trim()
      .min(1, 'Name is required')
      .max(NAME_MAX_LENGTH, 'Name is too long')
      .optional(),
    image: z
      .string({ error: 'Image must be a valid URL' })
      .trim()
      .max(IMAGE_URL_MAX_LENGTH, 'Image URL is too long')
      .refine(isValidImageUrl, 'Image must be a valid URL')
      .optional(),
  })
  .refine((data) => data.name !== undefined || data.image !== undefined, {
    message: 'At least one of name or image is required',
  });

const formatValidationError = (error) => ({
  message: error.issues[0]?.message || 'Validation failed',
  errors: error.issues.map((issue) => ({
    field: issue.path.length ? issue.path.join('.') : 'body',
    message: issue.message,
  })),
});

/**
 * Updates only the authenticated user's own `name` and `image`.
 * Any other fields in the body (email, role, isBlocked, …) are stripped.
 */
const updateMyProfile = async (req, res) => {
  const userId = req.user?.id ?? req.user?._id;
  if (!userId || !OBJECT_ID_PATTERN.test(String(userId))) {
    return res.status(401).json({ message: 'Authentication required' });
  }

  const parsed = updateProfileSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return res.status(400).json(formatValidationError(parsed.error));
  }

  const updates = {};
  if (parsed.data.name !== undefined) updates.name = parsed.data.name;
  if (parsed.data.image !== undefined) updates.image = parsed.data.image;

  const user = await User.findByIdAndUpdate(
    String(userId),
    { $set: updates },
    { returnDocument: 'after', runValidators: true }
  ).lean();

  if (!user) {
    return res.status(404).json({ message: 'User not found' });
  }

  return res.status(200).json({ user });
};

export { updateMyProfile };
