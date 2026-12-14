# The configuration accepts any kube context

Without validation on `kube_context`, a mistyped or inherited context sends the plan, and then the apply, to
whichever cluster that context names. Here the lab's own kubeconfig limits the damage; in a real setup, validate
the target (or derive it from the environment) before the provider ever connects.
