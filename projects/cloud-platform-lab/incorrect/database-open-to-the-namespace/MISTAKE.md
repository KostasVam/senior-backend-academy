# Every Pod in the namespace can reach the database

`podSelector: {}` in the `from` clause selects every Pod in the namespace, so the policy allows what it was meant
to refuse: a debugging Pod or a compromised workload can connect, and only the password stands in the way.
