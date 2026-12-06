/** Domain model. Mirrors the future Supabase tables 1:1 so the store can be swapped for queries later. */

export type ISODate = string; // "YYYY-MM-DD" in the club's local time (Asia/Manila)

export type PaymentMethod = "onsite" | "gcash" | "card";
export type PaymentStatus = "unpaid" | "paid" | "refunded";
export type BookingStatus = "confirmed" | "cancelled" | "completed" | "no_show";

export interface Booking {
  id: string;
  /** short human reference shown on the ticket, e.g. "DK-7Q4M" */
  ref: string;
  date: ISODate;
  /** 24h clock hour the slot starts, e.g. 18 = 6:00 PM */
  startHour: number;
  /** whole hours, 1..settings.maxHours */
  hours: number;
  name: string;
  phone: string;
  email?: string;
  players: number;
  notes?: string;
  /** PHP, computed at booking time and frozen */
  total: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  status: BookingStatus;
  /** true when made on this device by the client side (powers "My bookings" without auth) */
  mine?: boolean;
  createdAt: string; // ISO timestamp
}

export type BlockReason = "maintenance" | "event" | "private" | "closed";

/** Admin-blocked time that clients cannot book. */
export interface Block {
  id: string;
  date: ISODate;
  startHour: number;
  hours: number;
  reason: BlockReason;
  note?: string;
}

export interface Settings {
  courtName: string;
  /** first bookable hour (inclusive) */
  openHour: number;
  /** closing hour (exclusive): last slot starts at closeHour - 1 */
  closeHour: number;
  /** PHP per hour */
  offPeakRate: number;
  peakRate: number;
  /** weekday peak window [start, end) in 24h; weekends are peak all day */
  peakStart: number;
  peakEnd: number;
  maxHours: number;
  /** how many days ahead clients can book */
  bookingWindowDays: number;
  maxPlayers: number;
  /** upcoming confirmed bookings one phone number may hold at once (no-show guard while payment is on-site) */
  maxActivePerPhone: number;
}

export type SlotState = "open" | "booked" | "blocked" | "past";

export interface Slot {
  hour: number;
  state: SlotState;
  peak: boolean;
  price: number;
}
