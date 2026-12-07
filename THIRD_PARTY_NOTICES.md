# Third-party notices

The site includes third-party software, each under its own license. Those licenses are
not changed by this project's licenses (`LICENSE` for the code, `LICENSE-CONTENT.md` for the
educational content).

The complete list, with each component's full license text, is generated at build time
from the packages whose code or files are in the build. It is published with the site as
[`third-party-notices.txt`](https://kostasvam.github.io/senior-backend-academy/third-party-notices.txt).
It is written by the `thirdPartyNotices` plugin in `vite.config.ts`.

The main components, as of this writing:

| Component | License | Notes |
|---|---|---|
| React, React DOM, React Router, Zustand, Zod, xyflow, html-to-image | MIT | Application code |
| highlight.js | BSD-3-Clause | Code highlighting |
| idb, d3 modules (through xyflow) | ISC / BSD-3-Clause | |
| Inter, JetBrains Mono (Fontsource) | SIL Open Font License 1.1 | Self-hosted fonts |
| PGlite | Apache-2.0 | SQL engine. It includes PostgreSQL, under the PostgreSQL License |
| Pyodide | MPL-2.0 | Python engine, served unmodified. Source: <https://github.com/pyodide/pyodide>. It includes CPython and its standard library, under the PSF License and others |

The texts of the licenses that the engines' npm packages do not ship are stored in
`build/licenses/`. They were copied from the official sources:
- MPL-2.0 from mozilla.org;
- the Python license from the CPython repository;
- the PostgreSQL license from the PostgreSQL repository.
