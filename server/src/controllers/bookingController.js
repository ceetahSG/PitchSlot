import { z } from 'zod';
import Booking from '../models/Booking.js';
import Turf from '../models/Turf.js';
import getStripe from '../config/stripe.js';

const OBJECT_ID_PATTERN = /^[0-9a-fA-F]{24}$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const ACTIVE_BOOKING_STATUSES = ['pending', 'paid', 'approved', 'completed'];
const STATUS_UPDATE_VALUES = ['approved', 'completed', 'cancelled'];

const isValidObjectId = (value) =>
  typeof value === 'string' && OBJECT_ID_PATTERN.test(value);

const parseBookingDate = (value) => {
  if (typeof value !== 'string') return null;
  const raw = value.trim();

  if (DATE_PATTERN.test(raw)) {
    const date = new Date(`${raw}T00:00:00.000Z`);
    if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== raw) {
      return null;
    }
    return date;
  }

  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return null;

  return new Date(
    Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate())
  );
};

const toMinutes = (time) => {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
};

const formatValidationError = (error) => ({
  message: error.issues[0]?.message || 'Validation failed',
  errors: error.issues.map((issue) => ({
    field: issue.path.length ? issue.path.join('.') : 'body',
    message: issue.message,
  })),
});

const checkoutSchema = z
  .object({
    turfId: z.string().regex(OBJECT_ID_PATTERN, 'Invalid turf id'),
    date: z
      .string()
      .trim()
      .refine((value) => parseBookingDate(value) !== null, 'Invalid date'),
    startTime: z.string().regex(TIME_PATTERN, 'startTime must be in HH:mm format'),
    endTime: z.string().regex(TIME_PATTERN, 'endTime must be in HH:mm format'),
  })
  .refine((data) => data.endTime > data.startTime, {
    message: 'endTime must be after startTime',
    path: ['endTime'],
  });

const verifySchema = z.object({
  sessionId: z.string().trim().min(1, 'sessionId is required'),
});

const statusSchema = z.object({
  status: z.enum(STATUS_UPDATE_VALUES),
});

const checkout = async (req, res) => {
  const parsed = checkoutSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json(formatValidationError(parsed.error));
  }

  const { turfId, startTime, endTime } = parsed.data;
  const date = parseBookingDate(parsed.data.date);
  const dateString = date.toISOString().slice(0, 10);

  const turf = await Turf.findById(turfId);
  if (!turf) {
    return res.status(404).json({ message: 'Turf not found' });
  }
  if (turf.status !== 'active') {
    return res.status(400).json({ message: 'Turf is not available for booking' });
  }

  const conflict = await Booking.exists({
    turfId: turf._id,
    date,
    status: { $in: ACTIVE_BOOKING_STATUSES },
    startTime: { $lt: endTime },
    endTime: { $gt: startTime },
  });
  if (conflict) {
    return res.status(409).json({ message: 'This time slot is already booked' });
  }

  const durationHours = (toMinutes(endTime) - toMinutes(startTime)) / 60;
  const unitAmount = Math.round(turf.pricePerHour * durationHours * 100);
  if (unitAmount < 1) {
    return res.status(400).json({ message: 'Turf price must be greater than zero' });
  }
  const totalAmount = unitAmount / 100;

  let booking;
  try {
    booking = await Booking.create({
      turfId: turf._id,
      playerId: req.user.id,
      date,
      startTime,
      endTime,
      totalAmount,
      status: 'pending',
      paymentStatus: 'unpaid',
    });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ message: 'This time slot is already booked' });
    }
    throw err;
  }

  let stripe;
  try {
    stripe = getStripe();
  } catch (err) {
    await booking.deleteOne();
    return res.status(500).json({ message: 'Stripe is not configured' });
  }

  const clientUrl = (process.env.CLIENT_URL || 'http://localhost:3000').replace(
    /\/+$/,
    ''
  );
  const currency = (process.env.STRIPE_CURRENCY || 'usd').toLowerCase();

  let session;
  try {
    session = await stripe.checkout.sessions.create({
      mode: 'payment',
      customer_email: req.user.email,
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency,
            unit_amount: unitAmount,
            product_data: {
              name: `${turf.name} - ${dateString} ${startTime}-${endTime}`,
              description: `${turf.location} | ${startTime} - ${endTime}`,
            },
          },
        },
      ],
      metadata: {
        bookingId: String(booking._id),
        turfId: String(turf._id),
        playerId: String(req.user.id),
      },
      success_url: `${clientUrl}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${clientUrl}/turfs/${turf._id}?date=${dateString}`,
    });
  } catch (err) {
    await booking.deleteOne();
    console.error('Stripe checkout session creation failed:', err.message);
    return res.status(502).json({ message: 'Unable to create checkout session' });
  }

  if (!session?.url) {
    await booking.deleteOne();
    return res.status(502).json({ message: 'Unable to create checkout session' });
  }

  booking.stripeSessionId = session.id;
  await booking.save();

  return res.status(200).json({
    url: session.url,
    sessionId: session.id,
    bookingId: booking._id,
  });
};

const verifyPayment = async (req, res) => {
  const parsed = verifySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json(formatValidationError(parsed.error));
  }

  const { sessionId } = parsed.data;

  const booking = await Booking.findOne({ stripeSessionId: sessionId });
  if (!booking) {
    return res.status(404).json({ message: 'Booking not found' });
  }

  const isOwner = String(booking.playerId) === String(req.user.id);
  if (!isOwner && req.user.role !== 'admin') {
    return res.status(403).json({ message: 'Forbidden' });
  }

  let stripe;
  try {
    stripe = getStripe();
  } catch (err) {
    return res.status(500).json({ message: 'Stripe is not configured' });
  }

  let session;
  try {
    session = await stripe.checkout.sessions.retrieve(sessionId);
  } catch (err) {
    if (err?.type === 'StripeInvalidRequestError' || err?.statusCode === 404) {
      return res.status(400).json({ message: 'Invalid checkout session' });
    }
    console.error('Stripe checkout session retrieval failed:', err?.message);
    return res.status(502).json({ message: 'Unable to verify payment' });
  }

  if (session?.payment_status !== 'paid') {
    return res.status(400).json({ message: 'Payment has not been completed' });
  }

  if (
    session.metadata?.bookingId &&
    String(session.metadata.bookingId) !== String(booking._id)
  ) {
    return res.status(400).json({ message: 'Checkout session does not match booking' });
  }

  booking.paymentStatus = 'paid';
  booking.status = 'paid';
  await booking.save();

  const turf = await Turf.findById(booking.turfId).select('name location').lean();
  const currency = (process.env.STRIPE_CURRENCY || 'usd').toUpperCase();

  return res.status(200).json({
    booking: {
      ...booking.toObject(),
      turfName: turf?.name,
      turfLocation: turf?.location,
      currency,
      email:
        session.customer_details?.email ||
        session.customer_email ||
        (isOwner ? req.user.email : undefined),
    },
  });
};

const getMyBookings = async (req, res) => {
  const bookings = await Booking.find({ playerId: req.user.id })
    .populate('turfId')
    .sort({ createdAt: -1, _id: -1 })
    .lean();
  const currency = (process.env.STRIPE_CURRENCY || 'usd').toUpperCase();

  return res.status(200).json({
    bookings: bookings.map((booking) => ({ ...booking, currency })),
  });
};

const getOwnerBookings = async (req, res) => {
  const turfIds = await Turf.distinct('_id', { ownerId: req.user.id });

  const bookings = await Booking.find({ turfId: { $in: turfIds } })
    .populate('turfId')
    .populate('playerId', 'name email')
    .sort({ createdAt: -1, _id: -1 })
    .lean();

  return res.status(200).json({ bookings });
};

const updateBookingStatus = async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) {
    return res.status(400).json({ message: 'Invalid booking id' });
  }

  const parsed = statusSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json(formatValidationError(parsed.error));
  }

  const { status } = parsed.data;
  const booking = await Booking.findById(id);
  if (!booking) {
    return res.status(404).json({ message: 'Booking not found' });
  }

  const userId = String(req.user.id);

  if (req.user.role === 'player') {
    if (status !== 'cancelled') {
      return res.status(403).json({ message: 'Forbidden' });
    }
    if (String(booking.playerId) !== userId) {
      return res.status(403).json({ message: 'Forbidden' });
    }
    if (booking.status !== 'pending') {
      return res.status(400).json({ message: 'Only pending bookings can be cancelled' });
    }
  } else if (req.user.role === 'owner') {
    const turf = await Turf.findById(booking.turfId).select('ownerId').lean();
    if (!turf || String(turf.ownerId) !== userId) {
      return res.status(403).json({ message: 'Forbidden' });
    }
  } else if (req.user.role !== 'admin') {
    return res.status(403).json({ message: 'Forbidden' });
  }

  booking.status = status;
  await booking.save();

  return res.status(200).json({ booking });
};

const deleteBooking = async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) {
    return res.status(400).json({ message: 'Invalid booking id' });
  }

  const booking = await Booking.findById(id);
  if (!booking) {
    return res.status(404).json({ message: 'Booking not found' });
  }

  const userId = String(req.user.id);

  if (req.user.role === 'player') {
    if (String(booking.playerId) !== userId || booking.status !== 'pending') {
      return res.status(403).json({ message: 'Forbidden' });
    }
  } else if (req.user.role === 'owner') {
    const turf = await Turf.findById(booking.turfId).select('ownerId').lean();
    if (!turf || String(turf.ownerId) !== userId) {
      return res.status(403).json({ message: 'Forbidden' });
    }
  } else if (req.user.role !== 'admin') {
    return res.status(403).json({ message: 'Forbidden' });
  }

  await booking.deleteOne();
  return res.status(200).json({ message: 'Booking deleted' });
};

export {
  checkout,
  verifyPayment,
  getMyBookings,
  getOwnerBookings,
  updateBookingStatus,
  deleteBooking,
};
