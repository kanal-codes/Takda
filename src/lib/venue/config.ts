/*
 * The full configuration of a venue as the setup wizard and the settings
 * page edit it. Pure: shared by the browser form and the server routes.
 */

export const DEFAULT_TIMEZONE = "Asia/Manila";

export interface HourWindow {
  open: string;
  close: string;
}

/* Index 0 is Sunday, matching opening_hours.weekday. */
export type WeekHours = HourWindow[][];

export interface VenueRules {
  slotMinutes: number;
  minDurationMinutes: number;
  maxDurationMinutes: number;
  leadMinutes: number;
  maxAdvanceDays: number;
  cancelCutoffHours: number;
  bufferMinutes: number;
  maxActivePerEmail: number;
  /* Approval mode: online bookings wait as "pending" until staff answer (PRD 7.2.2). */
  requireApproval: boolean;
  pendingHoldHours: number;
  /* Reminder email this long before the start; 0 turns reminders off. */
  reminderMinutes: number;
}

export interface VenueResource {
  id?: string;
  name: string;
  /* null means the venue's default hours apply. */
  hours: WeekHours | null;
}

export interface VenueService {
  id?: string;
  name: string;
  durationMinutes: number;
  pricePhp: number | null;
}

export interface VenueConfig {
  name: string;
  slug: string;
  category: string;
  description: string;
  address: string;
  rules: VenueRules;
  hours: WeekHours;
  resources: VenueResource[];
  services: VenueService[];
}

export interface ConfigError {
  path: string;
  message: string;
}

export type ConfigResult = { ok: true; value: VenueConfig } | { ok: false; errors: ConfigError[] };

export const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
/* Monday first, as people read a week here. Values are weekday indexes. */
export const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export function emptyWeek(): WeekHours {
  return Array.from({ length: 7 }, () => []);
}

export function cloneWeek(w: WeekHours): WeekHours {
  return w.map((d) => d.map((x) => ({ ...x })));
}

export function slugify(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
}

export function toMinutes(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

/* A window whose close is not after its open runs into the next day. */
export function isOvernight(w: HourWindow): boolean {
  return toMinutes(w.close) <= toMinutes(w.open);
}

export interface HoursRow {
  weekday: number;
  open_time: string;
  close_time: string;
  close_day_offset: 0 | 1;
}

export function weekToRows(week: WeekHours): HoursRow[] {
  const rows: HoursRow[] = [];
  week.forEach((windows, weekday) => {
    for (const w of windows) {
      rows.push({
        weekday,
        open_time: w.open,
        close_time: w.close,
        close_day_offset: isOvernight(w) ? 1 : 0,
      });
    }
  });
  return rows;
}

/* Postgres time comes back as "HH:MM:SS". */
export function rowsToWeek(
  rows: { weekday: number; open_time: string; close_time: string }[]
): WeekHours {
  const week = emptyWeek();
  for (const r of rows) {
    week[r.weekday]?.push({ open: r.open_time.slice(0, 5), close: r.close_time.slice(0, 5) });
  }
  for (const d of week) d.sort((a, b) => toMinutes(a.open) - toMinutes(b.open));
  return week;
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function str(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

function parseWeek(raw: unknown, path: string, errors: ConfigError[]): WeekHours {
  const week = emptyWeek();
  if (!Array.isArray(raw) || raw.length !== 7) {
    errors.push({ path, message: "Opening hours must cover all 7 days." });
    return week;
  }
  raw.forEach((day, d) => {
    if (!Array.isArray(day)) {
      errors.push({ path: `${path}.${d}`, message: "Invalid day." });
      return;
    }
    const spans: [number, number][] = [];
    for (const w of day) {
      const open = isObj(w) ? str(w.open) : "";
      const close = isObj(w) ? str(w.close) : "";
      const label = DAY_NAMES[d];
      if (!TIME.test(open) || !TIME.test(close)) {
        errors.push({ path: `${path}.${d}`, message: `${label}: enter both opening and closing times.` });
        continue;
      }
      if (open === close) {
        errors.push({ path: `${path}.${d}`, message: `${label}: opening and closing time can't be the same.` });
        continue;
      }
      const o = toMinutes(open);
      const c = toMinutes(close);
      spans.push([o, c <= o ? c + 1440 : c]);
      week[d].push({ open, close });
    }
    spans.sort((a, b) => a[0] - b[0]);
    for (let i = 1; i < spans.length; i++) {
      if (spans[i][0] < spans[i - 1][1]) {
        errors.push({ path: `${path}.${d}`, message: `${DAY_NAMES[d]}: opening times overlap.` });
        break;
      }
    }
    week[d].sort((a, b) => toMinutes(a.open) - toMinutes(b.open));
  });
  return week;
}

function int(v: unknown): number {
  return typeof v === "number" && Number.isInteger(v) ? v : NaN;
}

function bounded(
  errors: ConfigError[],
  path: string,
  label: string,
  value: number,
  min: number,
  max: number
): number {
  if (!(value >= min && value <= max)) {
    errors.push({ path, message: `${label} must be a whole number from ${min} to ${max}.` });
  }
  return value;
}

/*
 * Checks a venue configuration from an untrusted source and returns a
 * cleaned copy. Rules mirror the database checks plus what the booking
 * engine needs (durations that are whole slots).
 */
export function validateVenueConfig(input: unknown, opts: { slugRequired?: boolean } = {}): ConfigResult {
  const errors: ConfigError[] = [];
  const raw = isObj(input) ? input : {};

  const name = str(raw.name);
  if (name.length < 2 || name.length > 80) errors.push({ path: "name", message: "Venue name must be 2 to 80 characters." });

  const slug = str(raw.slug);
  if (opts.slugRequired !== false) {
    if (slug.length < 3 || slug.length > 40 || !SLUG.test(slug)) {
      errors.push({ path: "slug", message: "Web address must be 3 to 40 characters: lowercase letters, numbers and single hyphens." });
    }
  }

  const category = str(raw.category);
  const description = str(raw.description);
  const address = str(raw.address);
  if (category.length > 40) errors.push({ path: "category", message: "Category is too long." });
  if (description.length > 500) errors.push({ path: "description", message: "Description must be 500 characters or fewer." });
  if (address.length > 200) errors.push({ path: "address", message: "Address is too long." });

  const r = isObj(raw.rules) ? raw.rules : {};
  const rules: VenueRules = {
    slotMinutes: bounded(errors, "rules.slotMinutes", "Slot length", int(r.slotMinutes), 5, 480),
    minDurationMinutes: bounded(errors, "rules.minDurationMinutes", "Shortest booking", int(r.minDurationMinutes), 5, 1440),
    maxDurationMinutes: bounded(errors, "rules.maxDurationMinutes", "Longest booking", int(r.maxDurationMinutes), 5, 1440),
    leadMinutes: bounded(errors, "rules.leadMinutes", "Notice needed", int(r.leadMinutes), 0, 10080),
    maxAdvanceDays: bounded(errors, "rules.maxAdvanceDays", "Book up to (days ahead)", int(r.maxAdvanceDays), 1, 365),
    cancelCutoffHours: bounded(errors, "rules.cancelCutoffHours", "Cancellation cutoff", int(r.cancelCutoffHours), 0, 720),
    bufferMinutes: bounded(errors, "rules.bufferMinutes", "Turnover time", int(r.bufferMinutes), 0, 240),
    maxActivePerEmail: bounded(errors, "rules.maxActivePerEmail", "Active bookings per email", int(r.maxActivePerEmail), 1, 20),
    // Older payloads (and scripts) may not send the week 9 rules: use the defaults.
    requireApproval: r.requireApproval === true,
    pendingHoldHours: bounded(errors, "rules.pendingHoldHours", "Hours to answer a request", int(r.pendingHoldHours ?? 4), 1, 72),
    reminderMinutes: bounded(errors, "rules.reminderMinutes", "Reminder (minutes before)", int(r.reminderMinutes ?? 60), 0, 1440),
  };
  if (Number.isFinite(rules.slotMinutes)) {
    if (Number.isFinite(rules.minDurationMinutes) && rules.minDurationMinutes % rules.slotMinutes !== 0) {
      errors.push({ path: "rules.minDurationMinutes", message: "Shortest booking must be a whole number of slots." });
    }
    if (Number.isFinite(rules.maxDurationMinutes) && rules.maxDurationMinutes % rules.slotMinutes !== 0) {
      errors.push({ path: "rules.maxDurationMinutes", message: "Longest booking must be a whole number of slots." });
    }
  }
  if (rules.minDurationMinutes > rules.maxDurationMinutes) {
    errors.push({ path: "rules.maxDurationMinutes", message: "Longest booking can't be shorter than the shortest." });
  }

  const hours = parseWeek(raw.hours, "hours", errors);
  if (hours.every((d) => d.length === 0)) {
    errors.push({ path: "hours", message: "Add opening hours for at least one day." });
  }

  const resources: VenueResource[] = [];
  const rawResources = Array.isArray(raw.resources) ? raw.resources : [];
  if (rawResources.length < 1 || rawResources.length > 20) {
    errors.push({ path: "resources", message: "Add between 1 and 20 things to book." });
  }
  const seen = new Set<string>();
  rawResources.slice(0, 20).forEach((x, i) => {
    const o = isObj(x) ? x : {};
    const rn = str(o.name);
    if (rn.length < 1 || rn.length > 60) errors.push({ path: `resources.${i}.name`, message: `Item ${i + 1}: name must be 1 to 60 characters.` });
    if (seen.has(rn.toLowerCase())) errors.push({ path: `resources.${i}.name`, message: `"${rn}" is used twice.` });
    seen.add(rn.toLowerCase());
    const own = o.hours == null ? null : parseWeek(o.hours, `resources.${i}.hours`, errors);
    if (own && own.every((d) => d.length === 0)) {
      errors.push({ path: `resources.${i}.hours`, message: `${rn || `Item ${i + 1}`}: add hours, or switch back to the venue's hours.` });
    }
    resources.push({ id: typeof o.id === "string" ? o.id : undefined, name: rn, hours: own });
  });

  const services: VenueService[] = [];
  const rawServices = Array.isArray(raw.services) ? raw.services : [];
  if (rawServices.length > 20) errors.push({ path: "services", message: "Up to 20 services." });
  rawServices.slice(0, 20).forEach((x, i) => {
    const o = isObj(x) ? x : {};
    const sn = str(o.name);
    if (sn.length < 1 || sn.length > 60) errors.push({ path: `services.${i}.name`, message: `Service ${i + 1}: name must be 1 to 60 characters.` });
    const dur = bounded(errors, `services.${i}.durationMinutes`, `Service ${i + 1} length (minutes)`, int(o.durationMinutes), 5, 1440);
    let price: number | null = null;
    if (o.pricePhp !== null && o.pricePhp !== undefined) {
      if (typeof o.pricePhp !== "number" || !Number.isFinite(o.pricePhp) || o.pricePhp < 0 || o.pricePhp > 10_000_000) {
        errors.push({ path: `services.${i}.pricePhp`, message: `Service ${i + 1}: price must be 0 or more.` });
      } else {
        price = Math.round(o.pricePhp * 100) / 100;
      }
    }
    services.push({ id: typeof o.id === "string" ? o.id : undefined, name: sn, durationMinutes: dur, pricePhp: price });
  });

  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, value: { name, slug, category, description, address, rules, hours, resources, services } };
}
