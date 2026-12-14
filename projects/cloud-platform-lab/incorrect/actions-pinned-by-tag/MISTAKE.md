# Actions referenced by tag

`actions/checkout@v7` names whatever commit the tag points at when the run starts. A tag can be moved, so a
compromised or mistaken release runs in this pipeline with its token. Pin each action to the full commit SHA, with
the version in a comment so that updates stay reviewable.
