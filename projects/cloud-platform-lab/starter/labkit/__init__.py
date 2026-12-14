"""Shared helpers for the Cloud and Platform lab.

Every lab drives real tools (docker, kind, kubectl, terraform, helm, actionlint, promtool) through this package, so that
the safety rules live in one place:

- Kubernetes commands go only to the lab's own cluster, through its own kubeconfig file. The user's
  ~/.kube/config is never read or written, and no other context is ever used (see cluster.py).
- Everything a lab creates carries the label or name prefix ``sba-``, and cleanup removes only what matches
  exactly. There is no prune and no ``--all``.
- Published ports bind to 127.0.0.1.

Read docs/INFRASTRUCTURE_LAB_SAFETY.md (also in this archive's README) before running a lab.
"""
