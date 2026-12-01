/*
 * Public-site settings, read from environment variables so nothing about a
 * particular demo is hard-coded.
 *
 * NEXT_PUBLIC_CONTACT_EMAIL  where "Get Takda for your venue" sends mail and the footer address
 * NEXT_PUBLIC_DEMO_SLUG      slug of a seeded venue for the "See a live demo" link
 */
export const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL || null;
export const DEMO_SLUG = process.env.NEXT_PUBLIC_DEMO_SLUG || null;

const OWNER_CTA_LABEL = "Get Takda for your venue";

/* Until owner registration exists, the call to action opens an email. Without a contact address it falls back to sign-in. */
export function ownerCta(): { href: string; label: string } {
  return CONTACT_EMAIL
    ? { href: `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("Takda for my venue")}`, label: OWNER_CTA_LABEL }
    : { href: "/login", label: OWNER_CTA_LABEL };
}
