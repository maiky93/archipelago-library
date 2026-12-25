export interface GameLink {
  label: string;
  url: string;
}

export type StabilityTag = 'Stable' | 'Unstable' | 'Broken on Main' | string;
export type PrStatusTag = 'Core' | 'Merged' | 'In Review' | 'Not PRing' | '--' | string;
export type DisclosureTag =
  | 'Unknown'
  | 'None'
  | 'Consulted'
  | 'Minimal'
  | 'Moderate'
  | 'Extensive'
  | string;

export type ChangeType = 'baseline' | 'added' | 'updated' | 'unchanged';

export interface GameRecord {
  id: string;
  title: string;
  searchTitle: string;
  stability: StabilityTag;
  prStatus: PrStatusTag;
  isAdult: boolean;
  disclosure: DisclosureTag;
  notes: string;
  downloads: GameLink[];
  setupGuides: GameLink[];
  support: GameLink[];
  rawDownloadsText: string;
  rawGuidesText: string;
  rawSupportText: string;
  firstSeenAt?: string;
  lastUpdatedAt?: string;
  changeType?: ChangeType;
  changedFields?: string[];
}

export interface SnapshotSummary {
  savedAt: string;
  total: number;
  added: number;
  updated: number;
  label?: string;
}

export interface SnapshotInfo {
  baselineDate: string;
  lastSnapshotDate: string;
  snapshotCount: number;
  addedSinceBaseline: number;
  updatedSinceBaseline: number;
  recentSnapshots: SnapshotSummary[];
}

export interface GameMetadata {
  id: string;
  source: 'igdb' | 'steam' | 'none';
  matchedTitle?: string;
  coverUrl?: string;
  coverFallbackUrl?: string;
  bannerUrl?: string;
  summary?: string;
  genres?: string[];
  platforms?: string[];
  releaseYear?: number;
  externalUrl?: string;
  fetchedAt: number;
}

export interface SheetTabInfo {
  name: string;
  gid: string;
}

export interface CatalogResponse {
  games: GameRecord[];
  tabs: SheetTabInfo[];
  sheetUrl: string;
  syncedAt: string;
  stale: boolean;
  igdbConfigured: boolean;
  snapshotInfo: SnapshotInfo;
  counts: {
    total: number;
    adult: number;
    stability: Record<string, number>;
    prStatus: Record<string, number>;
    disclosure: Record<string, number>;
  };
}

export interface MetadataBatchResponse {
  results: Record<string, GameMetadata>;
  igdbConfigured: boolean;
}

export interface UserCollection {
  id: string;
  name: string;
  gameIds: string[];
  createdAt: string;
}

export interface PlayedEntry {
  played: boolean;
  playedAt?: string;
  note?: string;
}

export type ViewMode = 'grid' | 'list';
export type AppPage = 'library' | 'collections' | 'yaml' | 'faq';
export type CollectionFilter =
  | 'all'
  | 'favorites'
  | 'played'
  | 'unplayed'
  | 'recently-added'
  | 'recently-updated'
  | `custom:${string}`;
export type SortOption =
  | 'title-asc'
  | 'title-desc'
  | 'newest-added'
  | 'recent-updated'
  | 'stability'
  | 'pr-status'
  | 'year-desc'
  | 'year-asc'
  | 'favorites'
  | 'recent-played';

export interface UserPreferences {
  viewMode: ViewMode;
  cardSize: number; // 135..280 px
  listSize: number; // 36..68 px
  showAdult: boolean;
  sortBy: SortOption;
}

export interface UserLibraryState {
  favorites: string[];
  played: Record<string, PlayedEntry>;
  collections: UserCollection[];
  preferences: UserPreferences;
}

export interface FilterState {
  query: string;
  collection: CollectionFilter;
  stability: string[];
  prStatus: string[];
  disclosure: string[];
}

export interface YamlDocumentDraft {
  id: string;
  filename: string;
  content: string;
  updatedAt: string;
}
