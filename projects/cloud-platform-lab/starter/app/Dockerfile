# A first attempt at an image for the ferry service. It builds and runs, but it has several problems
# that the lab asks you to find and fix (README, lab 02).
FROM maven:3.9-eclipse-temurin-21@sha256:99e61abcff91a9b1333463bd8451fb18495d6eba9250ac66a338b518f8278320
WORKDIR /app
COPY . .
RUN mvn -B -ntp -DskipTests package
ENV SPRING_DATASOURCE_PASSWORD=ferry
EXPOSE 8080
ENTRYPOINT java -jar target/ferry-reservation-1.0.0.jar
