import { emptyWeek, type VenueConfig, type WeekHours } from "./config";

/*
 * Setup templates (PRD FR-4). Prices are left blank on purpose: the owner
 * sets them. Approval mode is a setting the owner can switch on, but no template turns it on.
 */

export interface VenueTemplate {
  id: string;
  label: string;
  blurb: string;
  config: Omit<VenueConfig, "name" | "slug" | "address" | "description">;
}

function week(days: number[], windows: [string, string][]): WeekHours {
  const w = emptyWeek();
  for (const d of days) w[d] = windows.map(([open, close]) => ({ open, close }));
  return w;
}

const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];
const MON_SAT = [1, 2, 3, 4, 5, 6];

const base = {
  slotMinutes: 60,
  minDurationMinutes: 60,
  maxDurationMinutes: 240,
  leadMinutes: 60,
  maxAdvanceDays: 30,
  cancelCutoffHours: 12,
  bufferMinutes: 0,
  maxActivePerEmail: 3,
  requireApproval: false,
  pendingHoldHours: 4,
  reminderMinutes: 60,
};

const resource = (name: string) => ({ name, hours: null });

export const TEMPLATES: VenueTemplate[] = [
  {
    id: "court",
    label: "Sports court",
    blurb: "Courts rented by the hour. Customers choose how long.",
    config: {
      category: "court",
      rules: { ...base, maxDurationMinutes: 240 },
      hours: week(EVERY_DAY, [["08:00", "22:00"]]),
      resources: [resource("Court 1"), resource("Court 2"), resource("Court 3")],
      services: [],
    },
  },
  {
    id: "clinic",
    label: "Clinic",
    blurb: "Short appointments with turnover time and a lunch break.",
    config: {
      category: "clinic",
      rules: { ...base, slotMinutes: 30, minDurationMinutes: 30, maxDurationMinutes: 120, bufferMinutes: 10, cancelCutoffHours: 24 },
      hours: week(MON_SAT, [["09:00", "12:00"], ["13:00", "17:00"]]),
      resources: [resource("Chair 1"), resource("Chair 2")],
      services: [
        { name: "Check-up and cleaning", durationMinutes: 30, pricePhp: null },
        { name: "Extraction", durationMinutes: 60, pricePhp: null },
      ],
    },
  },
  {
    id: "salon",
    label: "Salon or barbershop",
    blurb: "Stylists with different services and lengths.",
    config: {
      category: "salon",
      rules: { ...base, slotMinutes: 30, minDurationMinutes: 30, maxDurationMinutes: 120, bufferMinutes: 10 },
      hours: week(MON_SAT, [["09:00", "18:00"]]),
      resources: [resource("Stylist 1"), resource("Stylist 2")],
      services: [
        { name: "Haircut", durationMinutes: 30, pricePhp: null },
        { name: "Treatment", durationMinutes: 60, pricePhp: null },
        { name: "Color", durationMinutes: 120, pricePhp: null },
      ],
    },
  },
  {
    id: "hall",
    label: "Function hall or resort",
    blurb: "Long bookings booked far ahead, with an overnight window.",
    config: {
      category: "hall",
      rules: {
        ...base,
        minDurationMinutes: 240,
        maxDurationMinutes: 480,
        leadMinutes: 1440,
        maxAdvanceDays: 180,
        cancelCutoffHours: 72,
        bufferMinutes: 60,
      },
      hours: week(EVERY_DAY, [["08:00", "18:00"], ["20:00", "02:00"]]),
      resources: [resource("Main hall")],
      services: [
        { name: "Daytime (up to 4 hours)", durationMinutes: 240, pricePhp: null },
        { name: "Overnight (6 hours)", durationMinutes: 360, pricePhp: null },
      ],
    },
  },
  {
    id: "study_room",
    label: "Study room",
    blurb: "Short blocks with little notice.",
    config: {
      category: "study room",
      rules: { ...base, maxDurationMinutes: 120, leadMinutes: 15, maxAdvanceDays: 14 },
      hours: week(EVERY_DAY, [["08:00", "20:00"]]),
      resources: [resource("Room A"), resource("Room B")],
      services: [],
    },
  },
  {
    id: "blank",
    label: "Start from scratch",
    blurb: "One empty item and weekday hours. Fill in everything yourself.",
    config: {
      category: "",
      rules: { ...base },
      hours: week([1, 2, 3, 4, 5], [["09:00", "17:00"]]),
      resources: [resource("Item 1")],
      services: [],
    },
  },
];

export function getTemplate(id: string): VenueTemplate {
  return TEMPLATES.find((t) => t.id === id) ?? TEMPLATES[TEMPLATES.length - 1];
}

export function draftFromTemplate(id: string, current?: Pick<VenueConfig, "name" | "slug" | "address" | "description">): VenueConfig {
  const t = getTemplate(id).config;
  return {
    name: current?.name ?? "",
    slug: current?.slug ?? "",
    address: current?.address ?? "",
    description: current?.description ?? "",
    category: t.category,
    rules: { ...t.rules },
    hours: t.hours.map((d) => d.map((w) => ({ ...w }))),
    resources: t.resources.map((r) => ({ name: r.name, hours: null })),
    services: t.services.map((s) => ({ ...s })),
  };
}
