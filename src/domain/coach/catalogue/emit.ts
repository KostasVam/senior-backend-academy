/**
 * The files the build publishes for the curriculum catalogue (vite.config.ts, `coachCatalogue`).
 * Everything goes under `coach/`, which the service worker never precaches and the app never
 * imports:
 *
 * - `coach/catalogue.json`: the catalogue;
 * - `coach/version.json`: `{ curriculumVersion, appVersion, schemaVersion }`;
 * - `coach/sections/<kind>/<file id>.json`: the public sections of one resource, complete;
 * - `coach/spoilers/<kind>/<file id>.json`: its spoiler sections, only for resources that have any.
 *
 * Section files hold complete text; a reader applies `boundSections` (sections.ts) before
 * passing them on. Names are deterministic; the version file says which curriculum they are.
 */
import { buildCatalogue, CATALOGUE_SCHEMA_VERSION, type Catalogue, type CatalogueContent } from './build'
import { rawSections } from './sections'

export const COACH_DIR = 'coach'

/** A file-safe id: a stage or primer id `a/b` becomes `a~b`. Ids are lowercase kebab-case, so `~` cannot clash. */
export const fileId = (id: string): string => id.replace(/\//g, '~')

export function sectionsPath(ref: string, part: 'sections' | 'spoilers'): string {
  const at = ref.indexOf(':')
  return `${COACH_DIR}/${part}/${ref.slice(0, at)}/${fileId(ref.slice(at + 1))}.json`
}

export interface CoachFile {
  fileName: string
  source: string
}

export function coachFiles(
  content: CatalogueContent,
  appVersion: string,
): { catalogue: Catalogue; files: CoachFile[] } {
  const catalogue = buildCatalogue(content)
  const { curriculumVersion } = catalogue
  const files: CoachFile[] = [
    { fileName: `${COACH_DIR}/catalogue.json`, source: JSON.stringify(catalogue) },
    {
      fileName: `${COACH_DIR}/version.json`,
      source: JSON.stringify({ curriculumVersion, appVersion, schemaVersion: CATALOGUE_SCHEMA_VERSION }),
    },
  ]
  for (const { ref } of catalogue.entries) {
    const all = rawSections(content, ref)
    if ('status' in all) throw new Error(`Catalogue entry without content: ${ref}`)
    files.push({
      fileName: sectionsPath(ref, 'sections'),
      source: JSON.stringify({ curriculumVersion, ref, public: all.public }),
    })
    if (all.spoiler.length)
      files.push({
        fileName: sectionsPath(ref, 'spoilers'),
        source: JSON.stringify({ curriculumVersion, ref, spoiler: all.spoiler }),
      })
  }
  return { catalogue, files }
}
