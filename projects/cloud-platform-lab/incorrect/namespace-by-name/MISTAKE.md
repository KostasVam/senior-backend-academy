# Resources name their namespace instead of referencing it

Every resource sets `namespace = var.namespace`, the same string the namespace resource uses. Terraform orders
operations only by references, so nothing makes it create the namespace first (or delete it last): on a fresh
environment the creates race, and a destroy can delete the namespace while its contents are still being removed.
