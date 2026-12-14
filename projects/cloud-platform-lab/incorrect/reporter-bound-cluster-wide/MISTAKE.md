# The read-only role granted in every namespace

A ClusterRole bound with a ClusterRoleBinding grants its rules in every namespace: the reporter can list Pods in
`kube-system` and in every other team's namespace. A RoleBinding limits a role to its own namespace.
