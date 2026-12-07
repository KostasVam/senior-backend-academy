import { moduleDef, subtopicDef } from '@/content/curriculum'
import type { Question } from '@/domain/content/schema'
import type { Response } from '@/domain/types'
import { Exhibits } from '../exhibits/Exhibit'
import { DIFFICULTY_LABEL, FORMAT_LABEL } from '../labels'
import { Badge } from '../primitives'
import { AnswerInput } from '../renderers'
import { RichText } from '../RichText'

export function QuestionMeta({ question }: { question: Question }) {
  const module = moduleDef(question.module)
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-xs">
      <Badge tone="accent">{module.short}</Badge>
      <Badge>{subtopicDef(question.module, question.subtopic)?.title ?? question.subtopic}</Badge>
      <Badge>{DIFFICULTY_LABEL[question.difficulty]}</Badge>
      <Badge>{FORMAT_LABEL[question.format]}</Badge>
      {question.interaction === 'open' && <Badge tone="info">Self-assessed</Badge>}
      {question.format === 'predict-output' && (
        <Badge tone="neutral" title="The application never runs code. Reason about the program yourself.">
          Code is not executed
        </Badge>
      )}
    </div>
  )
}

/** The question as the learner sees it: classification, prompt, exhibits and the answer input. */
export function QuestionView(props: {
  question: Question
  response: Response
  onChange: (response: Response) => void
  disabled: boolean
  reveal: boolean
  seed: string
  shuffle: boolean
  showTitle?: boolean
  /** Recall before options: the prompt and exhibits are shown, the answer input is not. */
  hideAnswer?: boolean
}) {
  const { question } = props
  return (
    <div className="space-y-4">
      <QuestionMeta question={question} />
      {props.showTitle !== false && <h2 className="text-lg font-semibold tracking-tight">{question.title}</h2>}
      <RichText text={question.prompt} className="text-[15px]" />
      <Exhibits exhibits={question.exhibits} />
      {!props.hideAnswer && <AnswerInput question={question} response={props.response} onChange={props.onChange} disabled={props.disabled} reveal={props.reveal} seed={props.seed} shuffle={props.shuffle} />}
    </div>
  )
}
