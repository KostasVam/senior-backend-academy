import type { MetaIndex } from '@/content/repository'
import type { LessonMeta } from '@/content/meta'
import { newId, now } from '@/domain/clock'
import type { PracticeRef } from '@/domain/content/lesson'
import type { LearningEvent } from '@/domain/types'

export function event(type: LearningEvent['type'], lesson: Pick<LessonMeta, 'id'>, extra: Partial<LearningEvent> = {}): LearningEvent {
  return { id: newId(), type, at: now(), lessonId: lesson.id, ...extra }
}

export function itemTitle(content: MetaIndex, ref: PracticeRef): string {
  switch (ref.kind) {
    case 'question':
      return content.questionById.get(ref.id)?.title ?? ref.id
    case 'exercise':
      return content.exerciseById.get(ref.id)?.title ?? ref.id
    case 'design':
      return content.designById.get(ref.id)?.title ?? ref.id
    case 'incident':
      return content.incidentById.get(ref.id)?.title ?? ref.id
  }
}
