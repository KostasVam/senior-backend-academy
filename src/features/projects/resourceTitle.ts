import type { MetaIndex } from '@/content/repository'
import type { ResourceRef } from '@/domain/content/knowledge'

/** A title for a resource reference. Titles are in the start-up metadata, so no item body is needed (Part 9B). */
export function resourceTitle(content: MetaIndex, ref: ResourceRef): string {
  const found =
    ref.kind === 'lesson'
      ? content.lessonById.get(ref.id)?.title
      : ref.kind === 'visualizer'
        ? content.visualizers.find((v) => v.id === ref.id)?.title
        : ref.kind === 'exercise'
          ? content.exerciseById.get(ref.id)?.title
          : ref.kind === 'question'
            ? content.questionById.get(ref.id)?.title
            : ref.kind === 'design'
              ? content.designById.get(ref.id)?.title
              : ref.kind === 'incident'
                ? content.incidentById.get(ref.id)?.title
                : ref.kind === 'project'
                  ? content.projectById.get(ref.id.split('/')[0] ?? '')?.title
                  : undefined
  return found ?? ref.id
}
