# Real-system experiments

Small, reproducible experiments run in Part 5.1 (P5.1.5) to compare five visualizers with real
software, not only with their own tests. They run on a developer machine, not in CI, and are
not part of the site. Each folder records versions, exact commands, captured output and which
visualizer claim each result confirms or contradicts. All names in them are fictional.

| Folder               | Visualizers                                         | Real system                                                   |
| -------------------- | --------------------------------------------------- | ------------------------------------------------------------- |
| `kafka/`             | `kafka-consumer-groups`, `kafka-delivery-semantics` | Kafka 4.1.0 (`apache/kafka:4.1.0`, single-node KRaft, Docker) |
| `outbox/`            | `transactional-outbox`                              | PostgreSQL 17.2 (throwaway local instance); a file as broker  |
| `process-memory/`    | `process-memory`                                    | Temurin JDK 17.0.15, G1, Serial and Parallel collectors       |
| `request-lifecycle/` | `request-lifecycle`                                 | nginx 1.26.3 with OpenSSL 3.3.7 (Docker), curl 8.14.1         |

No person has repeated them; the visualizers' review records say who checked what (`second-model`).
A match shows that the simulated outcome agrees with one run of one version on one machine; it
does not make the simulation a reproduction of the system. Timings depend on the machine.
