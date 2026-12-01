/*
 * Payment details an owner shows customers who need to pay (Site Needs D11).
 * Shared by the settings form and the API route, like config.ts.
 */
export const PAYMENT_METHOD_TYPES = ["gcash", "maya", "bank", "other"] as const;
export type PaymentMethodType = (typeof PAYMENT_METHOD_TYPES)[number];

export const METHOD_LABEL: Record<PaymentMethodType, string> = {
  gcash: "GCash",
  maya: "Maya",
  bank: "Bank transfer",
  other: "Other",
};

export interface PaymentMethod {
  method: PaymentMethodType;
  /* Bank name, or what "other" is. Empty for GCash and Maya. */
  label: string;
  accountName: string;
  accountNumber: string;
}

export interface PaymentDetails {
  methods: PaymentMethod[];
  notes: string;
}

export interface PaymentProblem {
  path: string;
  message: string;
}

export const MAX_METHODS = 5;
export const MAX_NOTES = 500;
const NUMBER = /^[0-9A-Za-z .+@_-]+$/;

export function validatePaymentDetails(
  input: unknown
): { ok: true; value: PaymentDetails } | { ok: false; errors: PaymentProblem[] } {
  const errors: PaymentProblem[] = [];
  const src = (typeof input === "object" && input !== null ? input : {}) as Record<string, unknown>;

  const rawMethods = Array.isArray(src.methods) ? src.methods : null;
  if (!rawMethods) errors.push({ path: "methods", message: "Payment methods are missing." });
  else if (rawMethods.length > MAX_METHODS) {
    errors.push({ path: "methods", message: `Add at most ${MAX_METHODS} payment methods.` });
  }

  const methods: PaymentMethod[] = [];
  (rawMethods ?? []).slice(0, MAX_METHODS).forEach((raw, i) => {
    const m = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
    const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
    const name = `Payment method ${i + 1}`;

    const method = str(m.method) as PaymentMethodType;
    if (!PAYMENT_METHOD_TYPES.includes(method)) {
      errors.push({ path: `methods.${i}.method`, message: `${name}: choose GCash, Maya, bank transfer or other.` });
      return;
    }
    const needsLabel = method === "bank" || method === "other";
    const label = needsLabel ? str(m.label) : "";
    if (needsLabel && (label.length < 1 || label.length > 60)) {
      errors.push({
        path: `methods.${i}.label`,
        message: `${name}: enter the ${method === "bank" ? "bank name" : "name of the method"} (up to 60 characters).`,
      });
    }
    const accountName = str(m.accountName);
    if (accountName.length < 1 || accountName.length > 100) {
      errors.push({ path: `methods.${i}.accountName`, message: `${name}: enter the account name (up to 100 characters).` });
    }
    const accountNumber = str(m.accountNumber);
    if (accountNumber.length < 1 || accountNumber.length > 60 || !NUMBER.test(accountNumber)) {
      errors.push({
        path: `methods.${i}.accountNumber`,
        message: `${name}: enter the account or mobile number (letters, numbers, spaces and - + . @ only, up to 60).`,
      });
    }
    methods.push({ method, label, accountName, accountNumber });
  });

  const notes = typeof src.notes === "string" ? src.notes.trim() : "";
  if (notes.length > MAX_NOTES) {
    errors.push({ path: "notes", message: `Keep the notes under ${MAX_NOTES} characters.` });
  }

  return errors.length > 0 ? { ok: false, errors } : { ok: true, value: { methods, notes } };
}

/* Reads what is stored, tolerating anything unexpected in the jsonb column. */
export function readPaymentDetails(methods: unknown, notes: unknown): PaymentDetails {
  const parsed = validatePaymentDetails({ methods: Array.isArray(methods) ? methods : [], notes });
  return parsed.ok ? parsed.value : { methods: [], notes: "" };
}
