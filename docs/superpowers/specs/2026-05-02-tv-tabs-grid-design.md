# TV Home — Media Type Tabs & Grid View

**Date:** 2026-05-02  
**Status:** Approved

## Overview

The TV home currently shows all channels (live, movies, series) mixed together in a single list. This spec adds three dedicated tabs (Live, Movies, Series), a navigation stack to handle series depth, and an experimental 5-column grid toggle.

---

## 1. Navigation Tabs

Replace the current four nav items (All, Favorites, Search, ⚙) with six:

| Tab | `media_types` filter | Opens with |
|-----|----------------------|------------|
| Live | `[MediaType.livestream]` | Categories |
| Movies | `[MediaType.movie]` | Categories |
| Series | `[MediaType.serie]` | Categories |
| ★ (Favorites) | `[all three]` | Flat favorites list |
| 🔍 (Search) | `[all three]` | Search bar |
| ⚙ | — | Navigate to `/tv/settings` |

- The current "All" tab is removed and replaced by "Live" (livestreams only).
- Switching tabs resets the navigation stack, resets grid toggle to list, and reloads from page 1.
- Favorites and Search continue to work across all media types (no filtering).

---

## 2. Navigation Stack

### Problem

The current code uses `TvView` (a string union) + a single `savedCategoryFocus` integer. This breaks at series depth (categories → series items → seasons → episodes = 4 levels).

### Solution

Replace with a `NavState[]` stack:

```typescript
interface NavState {
  filtersSnapshot: Filters;  // deep copy of filters at this depth
  listFocus: number;         // scroll position to restore on back
  label: string;             // display label for breadcrumb (e.g. "Drama", "Breaking Bad")
}
```

**Navigate (push):** Save current `filters` + `listFocus` + `label` onto `navStack`, then update `filters` and call `loadRows()`.

**Back (pop):** Pop the top `NavState`, restore `filters` from `filtersSnapshot`, restore `listFocus` and scroll position.

**Back button is visible** whenever `navStack.length > 0`. Android back button and keyboard Escape both trigger pop.

**Breadcrumb** shows the path of labels from the stack (e.g. `‹ Drama › Breaking Bad`).

### Depth per tab

- **Live / Movies:** 2 levels — categories → items
- **Series:** 4 levels — categories → series items → seasons → episodes

### Series-specific: `get_episodes`

When the user activates a series item (MediaType.serie), the component must call `invoke('get_episodes', { channel })` before pushing onto the stack. This fetches and caches seasons/episodes in the DB. A loading indicator is shown during this call. After completion, push state and load seasons normally (`filters.series_id = channel.stream_id`, backend filters to `media_type = season`).

When the user activates a season (MediaType.season), push state with `filters.season = season.id` to load episodes.

---

## 3. Grid View

### Toggle

A toggle button sits in the top-right of the nav bar, always visible:
- List mode: button shows `⊞ Grid` — clicking switches to grid
- Grid mode: button shows `☰ List` — clicking switches back to list

Grid toggle state resets to list when the user switches tabs.

### Virtual scroll row grouping

`CdkVirtualScrollViewport` renders rows. In list mode, 1 channel per row (existing behaviour). In grid mode, channels are pre-grouped into rows of 5:

```typescript
get gridRows(): Channel[][] {
  const result: Channel[][] = [];
  for (let i = 0; i < this.rows.length; i += 5) {
    result.push(this.rows.slice(i, i + 5));
  }
  return result;
}
```

Each grid row has a fixed height (~100px). Pagination appends to `rows` and the getter recomputes automatically.

### Grid cell

- Equal-size cells filling full row width via `grid-template-columns: repeat(5, 1fr)`
- Cell contains: thumbnail image (or emoji fallback) + title label (truncated)
- **No favorite star in grid mode** — cells are too small; this is an experimental view
- Focused cell gets a highlight border (same red as list)

### D-pad navigation in grid

`gridFocus` is a flat index into `rows`. Key handling:

| Key | Action |
|-----|--------|
| Right | `gridFocus + 1` (clamp at last item) |
| Left | `gridFocus - 1` (clamp at 0, or move to nav if at start of first row) |
| Down | `gridFocus + 5` (triggers load-more near end) |
| Up | `gridFocus - 5` (if result < 0, move to nav bar) |
| Enter | Activate focused cell |

---

## 4. Files Changed

| File | Change |
|------|--------|
| `src/app/tv/tv-home/tv-home.component.ts` | Navigation stack, tab switching, series flow, grid toggle, grid key handling |
| `src/app/tv/tv-home/tv-home.component.html` | New nav items, breadcrumb, conditional list/grid templates |
| `src/app/tv/tv-home/tv-home.component.css` | Grid cell styles, breadcrumb styles |
| `src/app/tv/tv-home/tv-list-row/*` | No changes — list row (with favorite star) unchanged |

No new components. Grid row rendering is an inline `*ngFor` loop inside the existing viewport, conditioned on `gridMode`.

No backend changes — `filters.media_types`, `filters.series_id`, and `filters.season` are already supported by the `search` command.

---

## 5. Out of Scope

- Grid view for categories (the drill-in level) — grid only applies to the channel/item lists, not the category list
- Per-tab grid toggle persistence across tab switches
- Favorite stars in grid mode
