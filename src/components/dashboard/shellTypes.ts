/** Shapes passed from the server Shell to the client ShellFrame. Plain data only. */
export type NavKey = "day" | "checkin" | "settings" | "closures" | "staff" | "payment" | "new";
export type NavIcon = "today" | "scan" | "settings" | "public";

export interface NavChild {
  key: NavKey;
  label: string;
  href: string;
}

export interface NavItem {
  id: string;
  label: string;
  href: string;
  icon: NavIcon;
  /** Nav keys that make this item the active one. */
  match: NavKey[];
  children?: NavChild[];
}
