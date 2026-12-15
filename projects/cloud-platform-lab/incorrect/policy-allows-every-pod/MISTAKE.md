# The allow rule admits every Pod in the namespace

`podSelector: {}` in a `from` clause selects every Pod in the namespace, so the "allow frontend" rule allows the
intruder too. An empty selector means "all", not "none".
