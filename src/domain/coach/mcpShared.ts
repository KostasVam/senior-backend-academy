/**
 * The part of the curriculum catalogue (src/domain/coach/catalogue) that the MCP Edge Function
 * (supabase/functions/academy-mcp, Part 8.1, P8.1.0) runs: search, section bounds, the version
 * check and the published file layout. Since P8.1.2 also the coach context contract
 * (src/domain/coach/schema.ts), which the private tools use to validate a stored projection. `npm run mcp:shared` bundles this module into
 * supabase/functions/_shared/catalogue.js, a self-contained ES module for Deno, so the function
 * reuses this code instead of copying it. The bundle holds no content: the function fetches the
 * published catalogue and section files at run time.
 *
 * Only re-exports: everything here is defined, and tested, in the catalogue modules.
 */
export { CATALOGUE_KINDS, CATALOGUE_SCHEMA_VERSION } from './catalogue/build'
export type { Catalogue, CatalogueEntry, CatalogueEntryKind } from './catalogue/build'
export {
  checkCatalogueVersion,
  DEFAULT_LIMIT,
  ID_PATTERN,
  lookupEntries,
  MAX_LIMIT,
  MAX_LIST,
  MAX_PAGE_BYTES,
  MAX_QUERY_LENGTH,
  REF_PATTERN,
  searchCatalogue,
} from './catalogue/search'
export type { CatalogueQuery, SearchError, SearchErrorCode, SearchPage, SearchResult } from './catalogue/search'
export { boundSections, SECTION_MAX_CHARS, SECTIONS_TOTAL_CHARS } from './catalogue/sections'
export type {
  BoundedSections,
  InvalidQuery,
  NotFound,
  ResourceSections,
  Section,
  SectionKind,
  SectionOptions,
  SectionStub,
} from './catalogue/sections'
export { COACH_DIR, sectionsPath } from './catalogue/emit'
export { DIFFICULTIES } from '@/domain/content/schema'
export {
  COACH_FORMAT,
  COACH_SCHEMA_VERSION,
  COACH_SCHEMA_VERSIONS,
  CoachContextSchema,
  UNTRUSTED_WARNING,
  VersionedCoachContextSchema,
} from './schema'
export type { CoachContext } from './schema'
export { RELEVANCE } from '@/domain/content/knowledge'
