import { FAILED_SUBMIT_PENALTY, SOLVED_FLOOR } from '@/domain/exercise/grade'
import {
  CONFIDENCE_FACTOR,
  DAY_MS,
  EVIDENCE_TARGET_WEIGHT,
  FRESHNESS_MAX_HALF_LIFE_DAYS,
  FRESHNESS_MIN_HALF_LIFE_DAYS,
  HINT_FACTOR,
  HINT_FLOOR,
  INDEPENDENCE_WINDOW_MS,
  INCIDENT_SCORE,
  LAB_AUTO_SHARE,
  MASTERY_THRESHOLDS,
  RECENT_ATTEMPT_WEIGHTS,
  RETENTION_GAP_MS,
  REVIEW_AFTER_MS,
  REVIEW_AFTER_RETAINED_MS,
  SELF_ASSESSMENT_CAP,
  SRS,
  WEAKNESS_QUOTA,
} from '@/domain/constants'
import { CONFIDENCE_LABEL, percent } from '@/ui/labels'
import { Card, PageHeader } from '@/ui/primitives'
import type { Confidence } from '@/domain/types'

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card className="p-5">
      <h2 className="mb-2 text-base font-semibold">{title}</h2>
      <div className="space-y-2 text-[14px] leading-relaxed [&_code]:rounded [&_code]:bg-surface-2 [&_code]:px-1 [&_li]:ml-5 [&_li]:list-disc">{children}</div>
    </Card>
  )
}

/** Plain-language documentation of every formula. The numbers are read from the same constants the code uses. */
export function ScoringPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader
        title="How scores work"
        description="Every number in this application is derived from your answer history with the rules below. Nothing is a prediction of how an interview will go; these are indicators to direct study."
      />

      <Section title="1. Score for one answer">
        <p>Each answer gets a score between 0 and 1.</p>
        <ul>
          <li>
            <strong>Automatically graded:</strong> correctness × confidence factor × hint factor.
          </li>
          <li>
            Confidence factors:{' '}
            {(Object.keys(CONFIDENCE_FACTOR) as Confidence[]).map((c, i) => (
              <span key={c}>
                {i > 0 && ', '}
                {CONFIDENCE_LABEL[c].toLowerCase()} {CONFIDENCE_FACTOR[c]}
              </span>
            ))}
            . A correct guess earns a quarter, roughly the chance rate on a four-option question, so it is never mistaken for understanding. Choosing “I didn’t know” and then answering correctly is treated as a guess.
          </li>
          <li>
            Each hint multiplies the score by {HINT_FACTOR}, down to at least {HINT_FLOOR}.
          </li>
          <li>Partial answers: multiple choice and line selection score (correct picks − wrong picks) ÷ correct options; ordering scores the share of item pairs in the right relative order; numeric answers get full credit within the stated tolerance and half credit within a wider factor.</li>
          <li>
            <strong>Self-assessed</strong> (open questions): the weighted share of rubric criteria you ticked, capped at {percent(SELF_ASSESSMENT_CAP)}, because marking your own work tends to be generous.
          </li>
          <li>
            <strong>System Design Studio:</strong> {LAB_AUTO_SHARE} × automatic part (capacity estimates and the structural checklist) + {1 - LAB_AUTO_SHARE} × {SELF_ASSESSMENT_CAP} × your rubric self-assessment.
          </li>
          <li>
            <strong>Production Incident Lab:</strong> 100 points: investigation {INCIDENT_SCORE.investigation}, root cause {INCIDENT_SCORE.rootCause} (a contributing cause earns {INCIDENT_SCORE.contributingCause}), mitigation {INCIDENT_SCORE.mitigation}, permanent fix {INCIDENT_SCORE.fix}. A harmful mitigation or fix scores zero for that part. Without a root-cause fix the fix part is capped at {INCIDENT_SCORE.fixWithoutRootCap}.
          </li>
        </ul>
      </Section>

      <Section title="2. Independent attempts">
        <p>
          An answer given within 18 hours of seeing the correct answer to the same item is a <em>repeat</em>. Repeats count toward “repeat accuracy” but not toward mastery or review scheduling, because so soon after seeing the answer they may show memory of that answer rather than lasting understanding. The 18 hours are this app&rsquo;s choice. This is what stops mastery from being
          inflated by answering the same easy question over and over.
        </p>
        <p>
          An answer in a lesson’s guided practice step is never independent, because hints and support were on screen. It is recorded as assisted practice. Reading a lesson, viewing a worked example or skipping a step is recorded as study activity and never counts as
          evidence.
        </p>
      </Section>

      <Section title="3. Mastery">
        <p>Mastery is computed per subtopic and has two parts.</p>
        <ul>
          <li>
            <strong>Item quality</strong> is the weighted mean of an item’s last three independent scores (weights {RECENT_ATTEMPT_WEIGHTS.join(', ')}, most recent first).
          </li>
          <li>
            <strong>Freshness</strong> halves over a half-life of twice the item’s current review interval, kept between {FRESHNESS_MIN_HALF_LIFE_DAYS} and {FRESHNESS_MAX_HALF_LIFE_DAYS} days. Old evidence counts for less.
          </li>
          <li>
            <strong>Proficiency</strong> is the mean item quality, weighted by difficulty (foundational 1, intermediate 2, advanced 3, expert 4) and freshness.
          </li>
          <li>
            <strong>Evidence</strong> is the total weight of tested items divided by the smaller of the subtopic’s total weight and {EVIDENCE_TARGET_WEIGHT}. One easy question answered perfectly forever gives very little evidence.
          </li>
          <li>
            <strong>Mastery = proficiency × evidence.</strong>
          </li>
        </ul>
        <p>States, shown separately from the number:</p>
        <ul>
          <li>Untested: no attempts. Untested is not weak.</li>
          <li>Thin evidence: evidence below {percent(MASTERY_THRESHOLDS.thinEvidence)}.</li>
          <li>Weak: proficiency below {percent(MASTERY_THRESHOLDS.weakBelow)}.</li>
          <li>
            Strong: proficiency at least {percent(MASTERY_THRESHOLDS.strongFrom)} with evidence at least {percent(MASTERY_THRESHOLDS.strongMinEvidence)}.
          </li>
          <li>Developing: everything in between.</li>
          <li>Stale (a flag): time has removed a large part of the evidence.</li>
        </ul>
        <p>New questions added to the bank join the subtopic’s total weight, so mastery can drop slightly when content grows. Your attempts are never reset. If an existing question’s answer key changes, attempts on the old version stay in your history but stop counting.</p>
      </Section>

      <Section title="4. Review schedule">
        <p>Reviews follow a softened SM-2 schedule rebuilt from your history every time, so a rule change applies retroactively.</p>
        <ul>
          <li>Each independent attempt gets a grade from 0 to 5. Confident and wrong is grade 0, the worst outcome. A correct guess is grade 2 and brings the item back in {SRS.guessIntervalDays} days.</li>
          <li>
            Successful reviews space out: {SRS.firstIntervalDays} day, then {SRS.secondIntervalDays} days, then the previous interval × ease. Ease starts at {SRS.initialEase} and stays between {SRS.minEase} and {SRS.maxEase}. Intervals never exceed {SRS.maxIntervalDays} days.
          </li>
          <li>A failed review resets the item to {SRS.lapseIntervalDays} day.</li>
          <li>If you set an interview date, intervals are capped at half the days remaining, so everything comes back before the interview.</li>
          <li>The study day rolls over at 04:00 local time. Intervals of four days or more get a fixed ±10% spread so reviews do not bunch up.</li>
          <li>Flashcard grades affect the schedule only, never mastery.</li>
        </ul>
      </Section>

      <Section title="5. Weakness trainer">
        <p>Candidates are ranked: confident mistakes first, then incorrect answers, overdue reviews, correct guesses, uncertain answers and untested items (higher for untested items in subtopics you are weak at).</p>
        <p>
          A session reserves {percent(WEAKNESS_QUOTA.failed)} for mistakes, {percent(WEAKNESS_QUOTA.due)} for due reviews, {percent(WEAKNESS_QUOTA.lowConfidence)} for low-confidence answers and {percent(WEAKNESS_QUOTA.untested)} for untested items, takes at most three items from one subtopic and 40% from
          one module, and leaves out anything you saw in the last 18 hours.
        </p>
      </Section>

      <Section title="6. Suggested next activity">
        <p>The first rule that applies wins:</p>
        <ol className="ml-5 list-decimal">
          <li className="list-decimal">No diagnostic yet: take a diagnostic.</li>
          <li className="list-decimal">Ten or more reviews due: clear them in the weakness trainer.</li>
          <li className="list-decimal">Three or more confident mistakes: revisit them.</li>
          <li className="list-decimal">A stage of the accelerated track is incomplete: continue it.</li>
          <li className="list-decimal">No mock interview in the last seven days: run one.</li>
          <li className="list-decimal">Otherwise: sit a timed exam.</li>
        </ol>
      </Section>

      <Section title="7. Code Lab">
        <p>Running code is free. One attempt is recorded per sitting: when your code passes, or when you reveal the solution.</p>
        <p>
          Passing on the first submit scores 1. Each failed submit before it removes {FAILED_SUBMIT_PENALTY}, down to {SOLVED_FLOOR} at the lowest. Revealing the solution scores 0. Hints reduce the score as they do for questions.
        </p>
        <p>
          SQL is graded by comparing the rows your statements return with the rows of a reference solution on the same data, using PostgreSQL&apos;s exact text for each value (fractional seconds and decimals are not rounded). Some exercises also check hidden data sets, so a query that fits the visible rows by accident
          fails. Every run starts from a clean database session.
        </p>
        <p>
          Python is graded by test cases. Expected values are fixed before your code runs, and the comparison is strict about types: a tuple is not a list, and <code>1</code> is not <code>True</code>. Each run starts from a clean interpreter state.
        </p>
        <p>Passing shows the code is right for those inputs, not that it is efficient or well written. Grading runs in your tab, so it is built to catch honest mistakes, not to resist deliberate cheating.</p>
      </Section>

      <Section title="8. Concepts and Test Out">
        <p>
          Each concept keeps your evidence apart by kind (recognition, recall, mechanism, application, troubleshooting, transfer, communication) and by objective. Only answers on your own count: an answer with a hint, in guided practice, in guided Studio work, with an
          incident&rsquo;s starting hypotheses shown, or repeated within {INDEPENDENCE_WINDOW_MS / 3_600_000} hours of seeing the answer is shown as assisted and never counted. A hint still affects the question&rsquo;s practice score and review schedule as described above.
        </p>
        <p>
          How an answer is judged depends on how it was graded. A question graded automatically counts only when fully correct (partial credit is not a correct answer), and an exercise when its tests pass; both can confirm a concept. Submitting the same passing code again shows nothing new. A self-assessed answer and a design count as your own judgement; a design&rsquo;s overridden checks count as failed. An incident
          counts only for its diagnosis: the right root cause with at least half of the key evidence collected (half is this app&rsquo;s choice). The right root cause on less evidence is not counted, but it is not a mistake either. A good mitigation does not make a wrong diagnosis right.
        </p>
        <p>
          Each concept has a state: Not assessed, Learning, Needs practice, Demonstrated, Retained or Needs review. Demonstrated needs the latest answer correct, correct answers on at least two different questions, one on a question the curriculum marks as testing more than
          recognition (the mechanism, an application or recall), a latest answer that is correct on every essential objective the curriculum has a question for, and one graded automatically
          where the concept has such a question. Two questions is this app&rsquo;s choice, not a research finding. Where the curriculum cannot assess something, the concept page says so: it is a gap in the curriculum, not in what you know. Paths, specializations, projects
          and lessons call a concept shown only when it is Demonstrated, Retained or Needs review.
        </p>
        <p>
          A Test Out asks up to four distinct questions per concept, essential objectives not yet shown first: one from memory before the options, one on the mechanism, one applying it, and one checking a common misconception. Its result describes the test, not you, and it uses the
          same Demonstrated rule. A single correct answer is never enough, and Retained is decided by the same rule as on the concept page.
        </p>
        <p>
          Retained needs a correct answer at least {RETENTION_GAP_MS / DAY_MS} days after the concept was demonstrated, on a question you had not seen before, and not within 18 hours of studying the lesson. After a wrong answer, the concept must be shown again, and the days count from then. A delayed answer on a familiar question is shown but does not count,
          because it may show memory of the question rather than of the idea. A demonstrated concept needs review after {REVIEW_AFTER_MS / DAY_MS} days without a correct answer, a retained one after {REVIEW_AFTER_RETAINED_MS / DAY_MS}. These thresholds are this app&rsquo;s choices,
          not scientific rules.
        </p>
        <p>
          A confident mistake is a wrong answer on your own given with &ldquo;I knew it&rdquo;. It counts as resolved when your latest answer on that question, on your own, is correct. Suggestions on a concept page come from fixed rules, each shown with its reason. No evidence is
          never treated as failure. &ldquo;Not now&rdquo; is recorded, and that suggestion stays quiet for a week.
        </p>
      </Section>

      <Section title="9. Confidence and correctness">
        <p>
          Confidence is chosen before feedback, and the Analytics page counts sure, unsure and guessed answers by result. A sure but wrong answer is the clearest sign of a misconception and is reviewed first. A correct guess never counts as understanding. An unsure correct
          answer counts as correct on a concept; in subtopic mastery it scores 0.75 instead of 1, a known trade-off described in the algorithms document.
        </p>
      </Section>

      <Section title="10. What these numbers cannot tell you">
        <ul>
          <li>Recognising the right option is easier than producing an answer under questioning. Practise open questions aloud.</li>
          <li>Self-assessed scores are only as honest as your marking.</li>
          <li>The structural checks in the System Design Studio see component types and connections, not the reasoning behind a design.</li>
          <li>The question bank is a sample of what interviews cover, not all of it.</li>
        </ul>
      </Section>
    </div>
  )
}
