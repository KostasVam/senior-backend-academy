import { defineLessons } from '../define'

/**
 * Part 4.1 lesson for the Git concept. Command output in the worked example was produced by
 * running the commands with Git 2.50 on 2026-12-07.
 */
export default defineLessons([
  {
    id: 'engineering-git-and-version-control',
    title: 'Git: commits, branches, merging and undoing',
    objectives: [
      { concept: 'git-version-control', objective: 'git-model' },
      { concept: 'git-version-control', objective: 'git-merge-rebase' },
      { concept: 'git-version-control', objective: 'git-undo' },
    ],
    level: 2,
    prerequisites: [],
    minutes: 30,
    segments: [
      {
        id: 'what-git-stores',
        type: 'explanation',
        title: 'What Git stores: commits and movable names',
        depths: {
          refresher: [
            '- A **commit** is a snapshot of the tracked files plus an author, a message and pointers to its **parent** commit(s). Commits are never modified: changing one creates another.',
            '- A **branch** is a movable name for one commit. Committing moves the checked-out branch name to the new commit. `HEAD` says which branch (or commit) is checked out.',
            '- The **staging area** (index) holds what the next commit will contain. A **remote-tracking branch** such as `origin/main` is your last known copy of where the remote branch pointed.',
            '- Because branches are pointers, creating one is instant and deleting one does not delete commits immediately.',
          ].join('\n'),
          foundational: [
            'A version-control system lets a team record the history of a project and work on it in parallel. Git does this with a **graph of commits**. Each commit records a snapshot of the tracked files, the author and a message, and the identifier of the commit or commits it follows, its **parents**. The identifier is a hash of the content, so a commit cannot be changed after the fact: "amending" or "rewriting" a commit really creates a new commit with a new identifier and leaves the old one unreferenced.',
            '',
            'A **branch** is only a name that points to one commit. When you run `git commit` on a branch, Git creates the new commit with the old tip as its parent and moves that one name forward. Other branches stay where they are. `HEAD` records what is checked out, normally a branch name.',
            '',
            'Changes go through two steps. `git add` puts changes in the **staging area**, and `git commit` turns the staged content into a commit. A **remote** is another copy of the repository, and `origin/main` is a **remote-tracking branch**: your copy of where `main` pointed on the remote the last time you fetched. `git fetch` updates it; `git pull` is a fetch followed by a merge (or rebase).',
            '',
            '**Common misconceptions.** A branch is not a copy of the code and does not contain commits; it points at one, and commits are shared by every branch that can reach them. Deleting a branch does not erase its commits: they remain until Git garbage-collects commits that nothing reaches, and the **reflog** records where `HEAD` and branch names have pointed, so a mistaken delete or reset can usually be undone. Finally, a commit is a snapshot, not a diff, although Git can show the difference between two snapshots.',
          ].join('\n'),
        },
        simplifications: [
          'Packfiles, the object database layout and detached HEAD are left out.',
          'The staging area is described only as the content of the next commit.',
        ],
      },
      {
        id: 'merge-rebase-undo',
        type: 'explanation',
        title: 'Merge, rebase, revert and reset',
        depths: {
          refresher: [
            '- **Merge** joins two lines of history with a new commit that has two parents. Existing commits are unchanged.',
            '- **Rebase** replays your commits on a new base. The replayed commits are **new commits** with new identifiers; the old ones are abandoned.',
            '- Rewriting commits that others have based work on (rebase, amend, reset plus force push) forces them to repair their history. Rewrite only commits that are yours and unpublished.',
            '- **Revert** adds a commit that cancels an earlier one, safe on shared branches. For a merge commit use `git revert -m 1 <merge>` to name the mainline parent.',
            '- **Reset** moves the branch pointer back; `--hard` also discards working-tree changes. Use it on local work. The **reflog** shows earlier positions of `HEAD`.',
          ].join('\n'),
          foundational: [
            'Two branches that have diverged must be integrated, and Git offers two ways. A **merge** creates a commit with two parents, one on each line of work. History shows exactly how the work came together, and no existing commit changes. A **rebase** takes the commits unique to your branch and replays them one by one on top of the other branch. The result is a straight line, but the replayed commits are different commits: they have new parents and so new identifiers. The originals still exist but nothing points to them.',
            '',
            'That difference decides when to use each. If the commits are only yours and have not been published, replacing them harms nobody, and a rebase gives a tidy history before review. If someone else has fetched them or built on them, their copies still refer to the old commits. The Git manual says that rewriting a branch that others have based work on is a bad idea, because everyone downstream must repair their history, and the real fix is to avoid doing it. So on shared branches the safe default is to merge.',
            '',
            'Undoing follows the same rule. **`git revert <commit>`** creates a new commit with the inverse changes, so history only grows and every clone can fast-forward to it. **`git reset`** moves the current branch to another commit; `--soft` keeps the changes staged, `--mixed` (the default) keeps them in the working tree, and `--hard` discards them. A reset of published commits needs a force push and strands everybody else, so use it on local work. **`git commit --amend`** replaces the last commit, again only for unpublished commits. If you reset or deleted something by mistake, `git reflog` lists the commits `HEAD` has pointed at recently, and a new branch or reset can bring one back.',
            '',
            '**Common misconceptions.** Rebase is not "cleaner merge": it changes commits, which is harmless on private work and harmful on shared work. A force push does not only affect your branch: it replaces the remote branch for everyone who has fetched. And `git reset --hard` is only recoverable for committed work; uncommitted changes it throws away have no reflog entry.',
          ].join('\n'),
          production: [
            '- **Protect shared branches** against force pushes and require review, so rewriting `main` is impossible under pressure.',
            '- **Keep branches short-lived.** The longer a branch lives, the more its diff and the other work on `main` collide. Small changes merged frequently conflict less.',
            '- **During an incident, revert first.** A revert is an ordinary commit that the pipeline can deploy, and it records what was undone and why.',
            '- **Agree conventions:** squash, rebase or merge when a pull request lands, and say which branches may be rewritten and by whom.',
          ].join('\n'),
        },
        simplifications: [
          'Conflict resolution, cherry-pick, interactive rebase and merge strategies are not covered.',
          'Squash merging is mentioned only as a team convention.',
        ],
      },
      {
        id: 'history-shapes',
        type: 'diagram',
        title: 'The same work integrated by merge and by rebase',
        purpose:
          'Notice that after the rebase commit B has become a different commit (B-prime, a new identifier) while the merge keeps B and adds a new commit with two parents.',
        exhibit: {
          id: 'merge-vs-rebase',
          kind: 'table',
          title: 'History of main after integrating feature (commit B) when main has moved on (commit C)',
          columns: ['Approach', 'Resulting history of main, newest first', 'What happened to B'],
          rows: [
            ['Before', 'main: C, A.  feature: B, A', 'B has parent A'],
            ['Merge', 'M (parents C and B), C, B, A', 'B is unchanged and still has parent A'],
            [
              'Rebase, then fast-forward main',
              "B' , C, A",
              "B is replaced by B' with parent C; a different identifier",
            ],
          ],
          caption: 'Produced with Git 2.50: B was a81e8a9 and became ffeed62 after the rebase.',
        },
        alt: 'A table with three rows. Before: main has commits C and A, feature has B and A, where B has parent A. After a merge, main has a merge commit M with two parents, C and B, followed by C, B and A, and B is unchanged. After a rebase and fast-forward, main has B-prime, then C, then A, where B-prime is a new commit with parent C and a new identifier, replacing B.',
      },
      {
        id: 'worked-undo',
        type: 'worked-example',
        title: 'Worked example: merge a feature, undo the merge, then recover',
        problem:
          'A repository has `main` with commits A and C, and a branch `feature` with commit B on top of A (nobody else has pulled `feature`). You merge `feature` into `main` with a merge commit M. Later the feature turns out to be wrong, and `main` has been pushed and pulled by colleagues. Undo the feature safely. Then, on a local clone, show how to recover from a mistaken `git reset --hard`.',
        assumptions: [
          'Git 2.50, default settings; the commands were run in a scratch repository.',
          'The merge was created with `git merge --no-ff feature`, so it is a real merge commit even though a fast-forward was possible.',
          'The remote branch `main` is shared, so its history must not be rewritten.',
        ],
        steps: [
          {
            text: 'Look at the shape: `git log --oneline --graph`. It shows M on `main` with parents C and B, then C, B and A.',
            why: 'Choosing the undo tool depends on whether the commit is published and whether it is a merge. Look before acting.',
            state: 'M (parents C, B) · C · B · A',
          },
          {
            text: 'Revert the merge: `git revert -m 1 HEAD`. The `-m 1` names parent 1 (the `main` side, C) as the mainline, so the revert removes the changes that came from `feature`. Git creates a new commit, `Revert "M"`, which deletes the file B added.',
            why: 'A merge commit has two parents, so Git cannot know which side to keep without being told. A revert is a new commit, so colleagues can pull it normally.',
            learnerCompletes: true,
            state: 'Revert "M" · M · C · B · A  (the file added in B is gone from the working tree)',
          },
          {
            text: 'Later, locally, run `git reset --hard HEAD~2`. The branch moves back two commits, to C, and the revert and the merge disappear from `git log`.',
            why: 'This is the kind of reset that is fine on a private clone and wrong on a shared branch: it moves the pointer without recording anything on the remote.',
            state: 'C · A',
          },
          {
            text: 'Run `git reflog`. It still lists `HEAD@{1}: revert: Revert "M"` and `HEAD@{2}: merge feature`. Run `git reset --hard HEAD@{1}` (or create a branch at that entry) to go back.',
            why: 'The reset moved a pointer; it did not delete commits. The reflog records where `HEAD` was, so committed work can be found again.',
          },
        ],
        result:
          'On the shared branch the undo is an additional commit, `Revert "M"`, and nothing is rewritten. On the local clone the reset moved `main` back to C, and the reflog (HEAD@{1}: revert, HEAD@{2}: merge) allowed the commits to be restored.',
        incorrectApproach: {
          approach:
            'Running `git reset --hard HEAD~1` on `main`, then `git push --force`, to remove the faulty merge from the shared history.',
          whyItFails:
            'Colleagues have already fetched M. Their `main` still contains it, and after the force push their local branch diverges from the remote. Their next pull merges or rebases the removed commits back, or they must repair their history by hand. The undo that works for everyone is `git revert -m 1`.',
        },
      },
      {
        id: 'recall-branch',
        type: 'recall',
        title: 'Recall: what a branch is',
        item: { kind: 'question', id: 'arch-styles-011' },
      },
      {
        id: 'apply-shared-branch',
        type: 'application',
        title: 'Application: updating a branch that others use',
        item: { kind: 'question', id: 'arch-styles-012' },
      },
      {
        id: 'apply-undo',
        type: 'application',
        title: 'Application: undoing a plain commit that others built on',
        item: { kind: 'question', id: 'arch-styles-013' },
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'A commit is an immutable snapshot with parent pointers; a branch is a movable name for one commit.',
          'Merge keeps existing commits and adds one; rebase replaces your commits with new ones.',
          'Rewrite only commits nobody else has. On shared branches merge, and undo with revert.',
          'Reset moves a pointer and --hard also discards uncommitted work; the reflog can bring committed work back.',
          'A merge commit needs `revert -m 1` to name the mainline parent.',
        ],
      },
    ],
    completion: { attempt: ['recall-branch', 'apply-shared-branch', 'apply-undo'] },
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references', 'versions'],
      limitations:
        'Commands and outputs re-run on Git 2.50 (merge, revert -m 1, reset --hard, reflog) and claims checked against git-rebase, git-revert and Pro Git. Squash and branch-protection advice is judgement. The exact commit ids in the diagram caption were not reproduced.',
      fingerprint: '23c6bb1698b9eb25',
    },
  },
])
