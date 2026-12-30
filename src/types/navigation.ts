export type AdminNavIconKey = 'dashboard' | 'medicines' | 'feedback';

export interface AdminNavItem {
  readonly label: string;
  readonly href: string;
  readonly icon: AdminNavIconKey;
  readonly matchExact: boolean;
}

export interface AdminNavGroup {
  readonly id: string;
  readonly label: string;
  readonly items: readonly AdminNavItem[];
}

export interface BreadcrumbItem {
  readonly label: string;
  readonly href?: string;
}

export interface RouteMetadata {
  readonly title: string;
  readonly breadcrumbs: readonly BreadcrumbItem[];
}
