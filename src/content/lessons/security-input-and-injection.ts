import { defineLessons } from '../define'

export default defineLessons([
  {
    id: 'security-input-and-injection',
    title: 'Injection and input validation',
    objectives: [
      { concept: 'injection-and-input-validation', objective: 'iv-root' },
      { concept: 'injection-and-input-validation', objective: 'iv-parameterize' },
      { concept: 'injection-and-input-validation', objective: 'iv-validate' },
    ],
    level: 2,
    prerequisites: ['security-principles'],
    minutes: 30,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['security-principles'],
      },
      {
        id: 'injection',
        type: 'explanation',
        title: 'Data that becomes instructions',
        depths: {
          refresher: [
            '- **Injection** = untrusted data is interpreted as part of an instruction: SQL, HTML or script, a shell command, a file path.',
            '- Structural defences: **parameterised queries**, **context-specific output encoding**, avoiding the shell (pass an argument array), confining paths.',
            '- **Allow-list validation on the server** supports these; it does not replace them.',
            '- Identifiers (column names, sort direction) cannot be bound as parameters: map them from an allow-list.',
          ].join('\n'),
          foundational: [
            'Programs build instructions as text: a SQL statement, an HTML page, a shell command line. If part of that text comes from a user, the interpreter cannot tell where the programmer’s instruction ends and the user’s data begins. That confusion is the root of **injection**.',
            '',
            'The defences work by keeping the two apart structurally:',
            '',
            '- **SQL**: parameterised queries (bind variables) send the statement structure and the values separately, so a value is treated as data and cannot change the structure. This only works for *values*. A column name, a table name or `ASC`/`DESC` cannot be a parameter, so code that makes them dynamic falls back on string concatenation: that line stays injectable even in a file full of placeholders. Map the request value to a fixed set of allowed identifiers instead.',
            '- **HTML (XSS)**: encode untrusted data for the context where it is written. HTML text and quoted attributes need HTML entity encoding; JavaScript, URLs and CSS have different rules. OWASP calls coverage what matters: protecting 99 places and missing one is still vulnerable. A Content Security Policy is an additional layer, not the primary defence.',
            '- **OS commands**: the primary defence is not to call a shell at all. Use a library function, or an API that takes the command and its arguments separately (for example Java `ProcessBuilder`), and validate arguments against an allow-list.',
            '- **File paths**: confine the final resolved path to a base directory (next section).',
            '',
            '**Validation** has a supporting role. OWASP’s advice is to define what the application accepts and reject everything else, rather than trying to recognise every bad string; to check syntax (type, format) and semantics (does it make sense for this operation); and to validate on the server even if the browser checks too. Validation does not replace parameterisation or encoding: a name such as `O’Brien` is legitimate and must still be handled safely.',
            '',
            '**Common misconceptions.** Escaping data when it is saved does not make it safe everywhere: encoding depends on where the value is later written, and the same stored value may reach HTML, a script block, a URL and a JSON API. An ORM or prepared statements do not help for the parts of a query built as strings. Client-side checks are a convenience only: an attacker skips the browser.',
          ].join('\n'),
        },
        simplifications: [
          'Only the main contexts of XSS encoding are listed; CSS and sanitising user-authored HTML are left to the OWASP cheat sheet.',
          'Command injection is described by its primary defence only.',
        ],
      },
      {
        id: 'path-join-table',
        type: 'diagram',
        title: 'What path joining does with three request names',
        purpose:
          'Notice that the absolute name needs no `..` at all: the join discards the base. Only checking the final resolved path against the base catches both escapes.',
        exhibit: {
          id: 'join-results',
          kind: 'table',
          title: 'posixpath.join and a containment check for base /srv/uploads (Python 3.11)',
          columns: ['Requested name', 'join result', 'Resolved path stays under /srv/uploads?'],
          rows: [
            ['report.pdf', '/srv/uploads/report.pdf', 'Yes'],
            ['../config/app.yaml', '/srv/uploads/../config/app.yaml', 'No: resolves to /srv/config/app.yaml'],
            ['/etc/app/secrets.env', '/etc/app/secrets.env', 'No: the absolute component replaced the base'],
          ],
          caption:
            'The containment test resolves the joined path with realpath (which also follows symbolic links) and compares it with the base.',
        },
        alt: 'A table with three requested file names. The plain name report.pdf joins to /srv/uploads/report.pdf and stays inside the base directory. The name ../config/app.yaml joins to a path containing a dot-dot that resolves to /srv/config/app.yaml, outside the base. The absolute name /etc/app/secrets.env makes the join return /etc/app/secrets.env, because an absolute component discards the base; it is also outside.',
      },
      {
        id: 'worked-download',
        type: 'worked-example',
        title: 'Worked example: a download endpoint',
        problem:
          'A download endpoint serves files from `/srv/uploads` using a name from the request. Make it safe against path traversal.',
        assumptions: [
          'Python 3.11 on Linux.',
          'Users may only download files directly stored under the base directory.',
        ],
        steps: [
          {
            text: 'Join the base and the name and resolve the result: `path = os.path.realpath(os.path.join(BASE, name))`.',
            why: '`join` does no checking, and an absolute `name` replaces the base entirely. `realpath` removes `..` and follows symbolic links so that you test the file that would really be opened.',
            code: {
              language: 'python',
              code: 'import os\nBASE = "/srv/uploads"\npath = os.path.realpath(os.path.join(BASE, name))',
            },
          },
          {
            text: 'Check that the resolved path is inside the base: `os.path.commonpath([BASE, path]) == BASE`, and reject the request otherwise.',
            why: 'Testing the final path catches `..` sequences, absolute names and symbolic links with one rule, instead of trying to list bad strings.',
            learnerCompletes: true,
          },
          {
            text: 'Prefer to avoid user-chosen paths: store files under generated keys and look the key up, and run the service as a user that can read only the upload directory.',
            why: 'The check can have gaps; removing the user’s control of the path, and limiting what a mistake can reach (least privilege), are stronger.',
          },
        ],
        result:
          'In the check above, `report.pdf` passes while `../config/app.yaml` (resolving to /srv/config/app.yaml) and `/etc/app/secrets.env` are rejected.',
        incorrectApproach: {
          approach: 'Reject names that contain the string `../`.',
          whyItFails:
            'The absolute name `/etc/app/secrets.env` contains no `../`, and `os.path.join` makes it replace the base directory. A block-list of strings misses forms nobody thought of; an allow-list of resolved locations does not.',
        },
      },
      {
        id: 'recall-encoding',
        type: 'recall',
        title: 'Recall: escaping when a post is saved',
        item: { kind: 'question', id: 'security-attacks-004' },
      },
      {
        id: 'apply-sort-column',
        type: 'application',
        title: 'Application: the one injectable line',
        item: { kind: 'question', id: 'security-attacks-001' },
      },
      {
        id: 'transfer-paths',
        type: 'transfer',
        title: 'Transfer: from queries to file paths',
        item: { kind: 'question', id: 'security-attacks-008' },
        shift:
          'The untrusted value no longer reaches an SQL statement but a file system call, and the dangerous input is an absolute path rather than an apostrophe.',
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'Injection is untrusted data interpreted as instructions; keep data and instruction apart structurally.',
          'Bind parameters only take values: sort columns and identifiers need an allow-list even in code that uses placeholders.',
          'Encode output for the context it is written to; escaping once on input is not enough.',
          'Validate on the server by allow-list, and confine resolved file paths to a base directory; absolute names defeat a join.',
        ],
      },
    ],
    completion: { attempt: ['recall-encoding', 'apply-sort-column', 'transfer-paths'] },
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      fingerprint: '170728810327ba33',
      checks: ['claims', 'references'],
      limitations:
        'Claims read against OWASP Input Validation, XSS Prevention and OS Command Injection cheat sheets; path-join table and containment check run in Python 3.11 (posixpath). Not verified: Java ProcessBuilder behaviour, realpath on a symlinked base directory.',
    },
  },
])
