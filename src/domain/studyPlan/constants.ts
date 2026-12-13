/**
 * Values shared by the proposal contract (loaded with the study-plan page) and the persisted
 * adopted plan (loaded at start-up), kept here so start-up does not load the proposal schema.
 */
export const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const
export type Weekday = (typeof WEEKDAYS)[number]

export const PURPOSES = ['learn', 'practise', 'retrieve', 'review', 'apply', 'assess', 'project'] as const
export type Purpose = (typeof PURPOSES)[number]

/** The persisted adopted plan stays within this many bytes of JSON (the cloud envelope allows 5 MiB). */
export const MAX_STUDY_PLAN_BYTES = 32 * 1024
