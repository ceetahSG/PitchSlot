import { z } from 'zod';
import Booking from '../models/Booking.js';
import Turf from '../models/Turf.js';

const OBJECT_ID_PATTERN = /^[0-9a-fA-F]{24}$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 100;

const SORTS = {
  price_asc: { pricePerHour: 1, _id: 1 },
  price_desc: { pricePerHour: -1, _id: 1 },
  newest: { createdAt: -1, _id: -1 },
  oldest: { createdAt: 1, _id: 1 },
  // Turfs do not have a rating field yet, so fall back to newest.
  rating_desc: { createdAt: -1, _id: -1 },
};

const turfFields = {
  name: z.string().trim().min(1, 'Name is required').max(100, 'Name is too long'),
  location: z
    .string()
    .trim()
    .min(1, 'Location is required')
    .max(200, 'Location is too long'),
  pricePerHour: z.number().min(0, 'pricePerHour must be non-negative'),
  description: z.string().trim().max(2000, 'Description is too long'),
  amenities: z
    .array(z.string().trim().min(1, 'Amenity cannot be empty').max(100, 'Amenity is too long'))
    .max(50, 'Too many amenities'),
  images: z
    .array(z.string().trim().min(1, 'Image cannot be empty').max(2048, 'Image is too long'))
    .max(20, 'Too many images'),
  status: z.enum(['active', 'inactive']),
};

const createTurfSchema = z.object({
  ...turfFields,
  description: turfFields.description.default(''),
  amenities: turfFields.amenities.default([]),
  images: turfFields.images.default([]),
  status: turfFields.status.default('active'),
});

const updateTurfSchema = z
  .object(turfFields)
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field is required',
  });

const isValidObjectId = (value) =>
  typeof value === 'string' && OBJECT_ID_PATTERN.test(value);

const isBlank = (value) =>
  value === undefined || (typeof value === 'string' && value.trim() === '');

/** Parses `YYYY-MM-DD` into the UTC-midnight date stored on bookings. */
const parseDateOnly = (value) => {
  if (typeof value !== 'string') return null;
  const raw = value.trim();
  if (!DATE_PATTERN.test(raw)) return null;

  const date = new Date(`${raw}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== raw) {
    return null;
  }
  return date;
};

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const formatValidationError = (error) => ({
  message: error.issues[0]?.message || 'Validation failed',
  errors: error.issues.map((issue) => ({
    field: issue.path.length ? issue.path.join('.') : 'body',
    message: issue.message,
  })),
});

const canManageTurf = (user, turf) =>
  user.role === 'admin' || String(turf.ownerId) === String(user.id ?? user._id);

const parsePrice = (value) => {
  if (isBlank(value)) return undefined;
  if (typeof value !== 'string') return null;

  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
};

const parseListQuery = (query) => {
  const search = typeof query.search === 'string' ? query.search.trim() : '';
  const location = typeof query.location === 'string' ? query.location.trim() : '';

  const minPrice = parsePrice(query.minPrice);
  const maxPrice = parsePrice(query.maxPrice);
  if (minPrice === null || maxPrice === null) {
    return { error: 'minPrice and maxPrice must be non-negative numbers' };
  }

  const page = isBlank(query.page) ? DEFAULT_PAGE : Number(query.page);
  const limit = isBlank(query.limit) ? DEFAULT_LIMIT : Number(query.limit);
  if (
    !Number.isSafeInteger(page) ||
    page < 1 ||
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    limit > MAX_LIMIT
  ) {
    return {
      error: `Page must be a positive integer and limit must be between 1 and ${MAX_LIMIT}`,
    };
  }

  let sort = SORTS.newest;
  if (!isBlank(query.sort)) {
    if (typeof query.sort !== 'string' || !Object.hasOwn(SORTS, query.sort)) {
      return { error: `Sort must be one of: ${Object.keys(SORTS).join(', ')}` };
    }
    sort = SORTS[query.sort];
  }

  return { search, location, minPrice, maxPrice, sort, page, limit };
};

const listTurfs = async (req, res) => {
  const parsed = parseListQuery(req.query || {});
  if (parsed.error) {
    return res.status(400).json({ message: parsed.error });
  }

  const filter = {};
  if (parsed.search) {
    const regex = new RegExp(escapeRegex(parsed.search), 'i');
    filter.$or = [{ name: regex }, { location: regex }, { description: regex }];
  }
  if (parsed.location) {
    filter.location = new RegExp(escapeRegex(parsed.location), 'i');
  }
  if (parsed.minPrice !== undefined || parsed.maxPrice !== undefined) {
    filter.pricePerHour = {};
    if (parsed.minPrice !== undefined) filter.pricePerHour.$gte = parsed.minPrice;
    if (parsed.maxPrice !== undefined) filter.pricePerHour.$lte = parsed.maxPrice;
  }

  const skip = (parsed.page - 1) * parsed.limit;
  const [items, total] = await Promise.all([
    Turf.find(filter)
      .sort(parsed.sort)
      .skip(skip)
      .limit(parsed.limit)
      .lean(),
    Turf.countDocuments(filter),
  ]);

  return res.status(200).json({
    items,
    pagination: {
      page: parsed.page,
      limit: parsed.limit,
      total,
      totalPages: Math.ceil(total / parsed.limit),
    },
  });
};

const getTurf = async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) {
    return res.status(400).json({ message: 'Invalid turf id' });
  }

  const turf = await Turf.findById(id).lean();
  if (!turf) {
    return res.status(404).json({ message: 'Turf not found' });
  }

  return res.status(200).json({ turf });
};

const getTurfAvailability = async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) {
    return res.status(400).json({ message: 'Invalid turf id' });
  }

  const date = parseDateOnly(req.query?.date);
  if (!date) {
    return res.status(400).json({ message: 'date must be in YYYY-MM-DD format' });
  }

  const turfExists = await Turf.exists({ _id: id });
  if (!turfExists) {
    return res.status(404).json({ message: 'Turf not found' });
  }

  // Public response: only time ranges, never player or booking details.
  const bookings = await Booking.find({
    turfId: id,
    date,
    status: { $ne: 'cancelled' },
  })
    .select({ _id: 0, startTime: 1, endTime: 1 })
    .sort({ startTime: 1 })
    .lean();

  return res.status(200).json({
    bookedSlots: bookings.map(({ startTime, endTime }) => ({ startTime, endTime })),
  });
};

const createTurf = async (req, res) => {
  const parsed = createTurfSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json(formatValidationError(parsed.error));
  }

  const turf = await Turf.create({ ...parsed.data, ownerId: req.user.id });
  return res.status(201).json({ turf });
};

const updateTurf = async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) {
    return res.status(400).json({ message: 'Invalid turf id' });
  }

  const turf = await Turf.findById(id);
  if (!turf) {
    return res.status(404).json({ message: 'Turf not found' });
  }
  if (!canManageTurf(req.user, turf)) {
    return res.status(403).json({ message: 'Forbidden' });
  }

  const parsed = updateTurfSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json(formatValidationError(parsed.error));
  }

  Object.assign(turf, parsed.data);
  await turf.save();

  return res.status(200).json({ turf });
};

const deleteTurf = async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) {
    return res.status(400).json({ message: 'Invalid turf id' });
  }

  const turf = await Turf.findById(id);
  if (!turf) {
    return res.status(404).json({ message: 'Turf not found' });
  }
  if (!canManageTurf(req.user, turf)) {
    return res.status(403).json({ message: 'Forbidden' });
  }

  await turf.deleteOne();
  return res.status(200).json({ message: 'Turf deleted' });
};

export {
  listTurfs,
  getTurf,
  getTurfAvailability,
  createTurf,
  updateTurf,
  deleteTurf,
};
