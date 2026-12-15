# The database on an emptyDir volume

The StatefulSet mounts an `emptyDir` instead of a claim from `volumeClaimTemplates`. The volume lives exactly as
long as the Pod: when `postgres-0` is deleted or evicted, the StatefulSet recreates it with the same name and an
empty data directory. The stable identity of a StatefulSet does not keep data by itself.
