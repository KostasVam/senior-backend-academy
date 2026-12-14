# The ferry service image. Two stages: Maven builds the jar; a JRE-only image runs it.
# Build:  docker build -t sba-lab/containers-ferry:1 app
FROM maven:3.9-eclipse-temurin-21@sha256:99e61abcff91a9b1333463bd8451fb18495d6eba9250ac66a338b518f8278320 AS build
WORKDIR /src
# Dependencies first: this layer is reused until pom.xml changes, so a source edit does not download them again.
COPY pom.xml .
RUN --mount=type=cache,target=/root/.m2 mvn -B -ntp dependency:go-offline
COPY src ./src
RUN --mount=type=cache,target=/root/.m2 mvn -B -ntp -DskipTests package \
 && cp target/ferry-reservation-1.0.0.jar /tmp/app.jar

FROM eclipse-temurin:21-jre@sha256:29a28010cbba870b62ada5c495c258393aef8476c9ba886059de4901024bbd6b
# A fixed, unprivileged user. The application never needs root.
RUN groupadd --system --gid 10001 app && useradd --system --uid 10001 --gid app --no-create-home app
WORKDIR /app
COPY --from=build --chown=root:root /tmp/app.jar /app/app.jar
ARG APP_VERSION=1
ENV APP_VERSION=${APP_VERSION}
USER 10001:10001
EXPOSE 8080
# Exec form: java is PID 1 and receives SIGTERM directly, so Spring Boot shuts down gracefully.
# MaxRAMPercentage sizes the heap from the container's memory limit, not the host's memory.
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "-jar", "/app/app.jar"]
