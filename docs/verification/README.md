# Content verification records

Each file in this folder records one verification batch: what was checked, against which
sources, what was found, and what was changed. These files are the evidence behind the
`review` records in the content. A review record claims nothing that its batch file does
not show.

## Kinds of evidence

Every checked claim is classified as one of:

| Kind | Meaning | Review check |
|---|---|---|
| **Documented** | Confirmed against a primary source: a specification, official documentation, a JEP, KIP or RFC, or the original paper. The record names the section and the version. | `claims`, `references`, `versions` |
| **Executed** | Confirmed by compiling or running code, with the command and the observed output recorded | `compiled`, `executed`, `output` |
| **Judgement** | An architectural trade-off or a design opinion. It cannot be "true", but it can be reasonable, balanced and honest about alternatives | `explanation`, `rubric` |
| **Interview guidance** | Advice on how to answer or what interviewers look for. Subjective by nature | `rubric` |

AI-generated text is never a source. A URL that loads does not show that the page supports
the claim: the record quotes or paraphrases the section that does.

## Batch file format

```markdown
# Batch N: <domains>

Date: YYYY-MM-DD. Items: <count> primers, <count> open questions.

## Sources
| # | Source | Section | Version |
|---|---|---|---|
| S1 | <title> (<url>) | <section number or heading> | <technology version> |

## Items
### <item id or primer:module/subtopic>
- Claims checked: <claim> — Documented, S1 §x — confirmed / corrected / unverified
- Judgement and guidance reviewed: <what was read and the verdict>
- Code: compiled with <command>, output <...> / pseudocode / none
- Changes: <what was changed and why>
- Not verified: <claims left unverified and why>
- Review record: status, checks, limitations

## Unverified
<claims that remain unverified, with the reason>
```

## Rules

- Check every substantive claim, including version-specific behaviour. State the version
  that each claim holds for.
- Fetch a source once per batch and reuse it across items.
- Correct inaccuracies, ambiguities and misleading simplifications in the content itself.
  Record each correction under its item.
- Never change an answer key without recording why. A key change also bumps the item's
  `rev`, per `docs/CONTENT_GUIDE.md`.
- Promote an item only for the checks that were done. Items reviewed in these batches by a
  model record `by: 'second-model'` and stay `reviewed` at most, because the evidence was
  gathered and judged by a model. A person checking the batch file can raise them.
- An item stays `draft` if any substantive claim in it could not be verified.
- Record the item's fingerprint after the last edit
  (`npm run content:fingerprint -- <ids>`), so any later edit shows up in validation.
