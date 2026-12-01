export interface PublicVenue {
  slug: string;
  name: string;
  category: string | null;
  description: string | null;
  address: string | null;
  timezone: string;
  slotMinutes: number;
  minDurationMinutes: number;
  maxDurationMinutes: number;
  maxAdvanceDays: number;
}

export interface PublicResource {
  id: string;
  name: string;
}

export interface PublicServiceItem {
  id: string;
  name: string;
  durationMinutes: number;
  pricePhp: number | null;
}

export interface Alternative {
  start: string;
  end: string;
  resourceId?: string;
  resourceName?: string;
}
