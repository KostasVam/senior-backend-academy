# The data volume can be replaced without warning

Without `prevent_destroy`, renaming the claim plans a replacement, and applying it deletes the volume and its data.
The plan says so (`-/+ must be replaced`), but nothing stops an apply that nobody read carefully.
