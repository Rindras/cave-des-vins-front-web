import type { NavigationItem } from '@cave/shell';

export interface Tab {
  readonly label: string;
  readonly icon: string;
  readonly path: string;
}

const CANDIDATES: readonly Tab[] = [
  { label: $localize`Home`, icon: 'home', path: '/dashboard' },
  { label: $localize`Sales`, icon: 'point_of_sale', path: '/sales/pos' },
  { label: $localize`Products`, icon: 'wine_bar', path: '/products' },
  { label: $localize`Stock`, icon: 'inventory_2', path: '/stock' },
];
export const MORE_TAB: Tab = { label: $localize`More`, icon: 'more_horiz', path: '/more' };

/** Frequent destinations the user may open, followed by "More" for all the others. */
export function tabsFor(navigation: readonly NavigationItem[]): readonly Tab[] {
  const allowed = new Set(navigation.map(({ path }) => path));
  return [...CANDIDATES.filter(({ path }) => allowed.has(path)), MORE_TAB];
}

export function moreItems(navigation: readonly NavigationItem[]): readonly NavigationItem[] {
  const tabs = new Set(CANDIDATES.map(({ path }) => path));
  return navigation.filter(({ path }) => !tabs.has(path));
}
