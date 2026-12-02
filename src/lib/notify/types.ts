export type Template =
  | "booking_confirmed"
  | "booking_cancelled"
  | "booking_recovery"
  | "staff_invite"
  | "password_reset"
  | "reminder"
  | "request_received"
  | "request_approved"
  | "request_declined"
  | "request_expired";

export interface Attachment {
  filename: string;
  contentType: string;
  /* Base64 encoded. */
  content: string;
}

export interface SendInput {
  to: string;
  template: Template;
  data: Record<string, unknown>;
  attachments?: Attachment[];
}

export interface SendResult {
  ok: boolean;
  providerId?: string;
  error?: string;
}

export interface NotificationChannel {
  name: "email" | "sms";
  send(input: SendInput): Promise<SendResult>;
}

export interface BookingMailData {
  businessName: string;
  resourceName: string;
  address?: string;
  dayLabel: string;
  timeLabel: string;
  code: string;
  manageUrl?: string;
  /* Check-in QR image (/api/bookings/[code]/qr.png). Absolute URL so mail clients can load it. */
  qrUrl?: string;
  /* Approval mode: when an unanswered request expires, e.g. "Fri, Dec 4, 6 PM". */
  holdUntil?: string;
  cancelBy?: string;
}

export interface RecoveryMailData {
  businessName: string;
  bookings: {
    resourceName: string;
    dayLabel: string;
    timeLabel: string;
    code: string;
    manageUrl: string;
  }[];
}

export interface StaffInviteMailData {
  businessName: string;
  actionUrl: string;
  /* True when the person has never signed in and must choose a password. */
  needsPassword: boolean;
}

export interface PasswordResetMailData {
  actionUrl: string;
}
