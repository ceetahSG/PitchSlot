import { jsPDF } from "jspdf";
import {
  formatDateLong,
  formatDateTime,
  formatPrice,
  formatTimeRange,
  humanizeStatus,
} from "@/lib/format";

export interface ReceiptBooking {
  id?: string | null;
  _id?: string | null;
  bookingId?: string | null;
  turfName?: string | null;
  turfLocation?: string | null;
  date?: string | Date | null;
  startTime?: string | null;
  endTime?: string | null;
  totalAmount?: number | null;
  currency?: string | null;
  paymentStatus?: string | null;
  status?: string | null;
  stripeSessionId?: string | null;
  email?: string | null;
}

const SUPPORT_EMAIL = "support@pitchslot.com";
const DEFAULT_SITE_URL = "https://client-xi-three-20.vercel.app";

type Rgb = [number, number, number];

const COLORS: Record<string, Rgb> = {
  emerald: [5, 150, 105],
  emeraldDark: [4, 120, 87],
  emeraldLight: [236, 253, 245],
  emeraldBorder: [167, 243, 208],
  slate900: [15, 23, 42],
  slate500: [100, 116, 139],
  slate200: [226, 232, 240],
  amberLight: [255, 251, 235],
  amberDark: [180, 83, 9],
};

function cleanText(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return "";
}

function resolveSiteUrl(): string {
  if (typeof window !== "undefined" && window.location?.origin) {
    return window.location.origin;
  }
  return DEFAULT_SITE_URL;
}

/**
 * Builds an A4 PDF receipt for a paid booking and downloads it as
 * `receipt-<bookingId>.pdf`.
 */
export function downloadBookingReceipt(booking: ReceiptBooking): void {
  const bookingId =
    cleanText(booking.id) || cleanText(booking.bookingId) || cleanText(booking._id);
  const turfName = cleanText(booking.turfName) || "—";
  const turfLocation = cleanText(booking.turfLocation) || "—";
  const formattedDate = booking.date ? formatDateLong(booking.date) : "—";
  const timeSlot =
    booking.startTime || booking.endTime
      ? formatTimeRange(booking.startTime, booking.endTime)
      : "—";
  const bookingStatus = humanizeStatus(booking.status);
  const paymentStatus = humanizeStatus(booking.paymentStatus);
  const stripeSessionId = cleanText(booking.stripeSessionId);
  const currency = cleanText(booking.currency).toUpperCase() || "USD";
  const totalAmount = formatPrice(booking.totalAmount ?? null, currency);
  const generatedAt = formatDateTime(new Date());
  const siteUrl = resolveSiteUrl();

  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 18;
  const contentWidth = pageWidth - margin * 2;

  doc.setProperties({
    title: `PitchSlot Booking Receipt${bookingId ? ` - ${bookingId}` : ""}`,
    subject: "Booking receipt",
    creator: "PitchSlot",
  });

  // Top accent bar
  doc.setFillColor(...COLORS.emerald);
  doc.rect(0, 0, pageWidth, 6, "F");

  // Header
  doc.setFont("helvetica", "bold");
  doc.setFontSize(24);
  doc.setTextColor(...COLORS.emerald);
  doc.text("PitchSlot", margin, 25);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(...COLORS.slate500);
  doc.text("Find your pitch. Lock your slot.", margin, 31.5);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(17);
  doc.setTextColor(...COLORS.slate900);
  doc.text("BOOKING RECEIPT", pageWidth - margin, 23.5, { align: "right" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(...COLORS.slate500);
  doc.text(`Generated on ${generatedAt}`, pageWidth - margin, 31, { align: "right" });

  doc.setDrawColor(...COLORS.slate200);
  doc.setLineWidth(0.4);
  doc.line(margin, 40, pageWidth - margin, 40);

  // Section heading and payment badge
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(...COLORS.emeraldDark);
  doc.text("BOOKING DETAILS", margin, 52);

  const paid = cleanText(booking.paymentStatus).toLowerCase() === "paid";
  const badgeLabel = paymentStatus === "—" ? "PAYMENT RECORD" : paymentStatus.toUpperCase();
  const badgeWidth = Math.max(28, badgeLabel.length * 2.1 + 8);
  const badgeX = pageWidth - margin - badgeWidth;
  doc.setFillColor(...(paid ? COLORS.emeraldLight : COLORS.amberLight));
  doc.roundedRect(badgeX, 44, badgeWidth, 8, 2, 2, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(...(paid ? COLORS.emeraldDark : COLORS.amberDark));
  doc.text(badgeLabel, badgeX + badgeWidth / 2, 49.3, { align: "center" });

  const rows: Array<{ label: string; value: string; mono?: boolean }> = [
    { label: "Booking ID", value: bookingId || "—", mono: true },
    { label: "Turf", value: turfName },
    { label: "Location", value: turfLocation },
    { label: "Date", value: formattedDate },
    { label: "Time slot", value: timeSlot },
    { label: "Booking status", value: bookingStatus },
    { label: "Payment status", value: paymentStatus },
  ];
  if (stripeSessionId) {
    rows.push({ label: "Stripe Session ID", value: stripeSessionId, mono: true });
  }

  const labelWidth = 46;
  const valueX = margin + labelWidth;
  const valueWidth = contentWidth - labelWidth;
  const lineHeight = 4.6;
  let y = 59;

  for (const row of rows) {
    doc.setFont(row.mono ? "courier" : "helvetica", "normal");
    doc.setFontSize(row.mono ? 8.5 : 9.8);
    const valueLines = doc.splitTextToSize(row.value, valueWidth) as string[];

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.2);
    doc.setTextColor(...COLORS.slate500);
    doc.text(row.label, margin, y + 4.5);

    doc.setFont(row.mono ? "courier" : "helvetica", "bold");
    doc.setFontSize(row.mono ? 8.5 : 9.8);
    doc.setTextColor(...COLORS.slate900);
    valueLines.forEach((line, index) => {
      doc.text(line, valueX, y + 4.5 + index * lineHeight);
    });

    const rowHeight = Math.max(9.5, 4.5 + (valueLines.length - 1) * lineHeight + 5);
    y += rowHeight;
    doc.setDrawColor(...COLORS.slate200);
    doc.setLineWidth(0.25);
    doc.line(margin, y, pageWidth - margin, y);
  }

  // Total paid card
  const totalCardY = y + 10;
  doc.setFillColor(...COLORS.emeraldLight);
  doc.setDrawColor(...COLORS.emeraldBorder);
  doc.setLineWidth(0.35);
  doc.roundedRect(margin, totalCardY, contentWidth, 27, 2.5, 2.5, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(...COLORS.emeraldDark);
  doc.text("TOTAL AMOUNT PAID", margin + 8, totalCardY + 9.5);

  doc.setFontSize(totalAmount.length > 18 ? 16 : 21);
  doc.setTextColor(...COLORS.emeraldDark);
  doc.text(totalAmount, margin + 8, totalCardY + 20.5);

  // Footer
  const footerY = pageHeight - 42;
  doc.setDrawColor(...COLORS.slate200);
  doc.setLineWidth(0.3);
  doc.line(margin, footerY, pageWidth - margin, footerY);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(...COLORS.slate900);
  doc.text("Thank you for booking with us.", pageWidth / 2, footerY + 10, {
    align: "center",
  });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(...COLORS.slate500);
  doc.text(`Contact: ${SUPPORT_EMAIL}`, pageWidth / 2, footerY + 17, {
    align: "center",
  });
  doc.text(`Website: ${siteUrl}`, pageWidth / 2, footerY + 22.5, {
    align: "center",
  });

  const fileId = (bookingId || "booking").replace(/[^a-zA-Z0-9._-]+/g, "_");
  doc.save(`receipt-${fileId}.pdf`);
}
