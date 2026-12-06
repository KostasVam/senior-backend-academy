import { defineConcepts } from '@/content/define'

export default defineConcepts('leadership', [
  {
    id: 'concept-leadership-star-method',
    subtopic: 'delivery-incidents',
    front: 'What is the STAR structure for behavioural answers, and where should most of the time go?',
    back: '**Situation** (brief context), **Task** (what you were responsible for), **Action** (what *you* did and why), **Result** (measurable outcome and what you learned). Spend about two thirds of the answer on Action, say "I" for your own decisions, and end with a number and a reflection.',
    tags: ['star-method', 'interviewing'],
  },
  {
    id: 'concept-leadership-blameless-postmortem',
    subtopic: 'delivery-incidents',
    front: 'What does "blameless" mean in a postmortem, and what does it not mean?',
    back: 'It means the analysis assumes people acted reasonably on what they knew, and asks how the system and process made the failure possible and slow to detect. It does not mean nobody is accountable: the outcome is a short list of corrective actions, each with an owner and a date, tracked to completion.',
    tags: ['postmortem', 'incident-response'],
  },
  {
    id: 'concept-leadership-mitigate-first',
    subtopic: 'delivery-incidents',
    front: 'During a production incident, what comes first: finding the root cause or mitigating?',
    back: 'Mitigating. Ask what ends the impact quickest (roll back, disable a flag, fail over, pause a consumer) and do that before diagnosing. Root-cause analysis belongs after customers are safe, working from the timeline and preserved evidence.',
    tags: ['incident-response', 'prioritization'],
  },
  {
    id: 'concept-leadership-interests-positions',
    subtopic: 'collaboration-influence',
    front: 'In a disagreement with a stakeholder, what is the difference between a position and an interest?',
    back: 'A position is what the person asks for ("ship on 1 March"). An interest is why they need it (a regulatory commitment, a campaign). Positions collide; interests can often be met in several ways, such as a reduced scope on the date. Ask where the requirement comes from before arguing about it, then offer options with trade-offs.',
    tags: ['negotiation', 'stakeholders'],
  },
  {
    id: 'concept-leadership-review-comments',
    subtopic: 'collaboration-influence',
    front: 'What makes a code review comment useful to its author?',
    back: 'It is about the code and its consequences, not the person; it explains why; and it states its weight, so that a blocking issue is distinguishable from an optional remark. When a thread goes back and forth twice, move to a conversation.',
    tags: ['code-review', 'feedback'],
  },
  {
    id: 'concept-leadership-estimate-commitment',
    subtopic: 'ownership-decisions',
    front: 'What is the difference between an estimate, a target and a commitment?',
    back: 'An estimate is a prediction with uncertainty, best given as a range with assumptions. A target is a date or scope the business wants. A commitment is a promise made knowing both. When estimate and target conflict, change scope, sequence or staffing; do not shrink the estimate.',
    tags: ['estimation', 'communication'],
  },
])
