# The existing namespace is not imported

The namespace was created by hand before Terraform managed the environment. Without an `import` block, the plan
creates it, and the apply fails because it already exists; deleting it by hand to "fix" that would delete
everything in it. Adopt existing objects with `import`, then let Terraform manage them.
