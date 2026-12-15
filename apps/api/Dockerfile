# syntax=docker/dockerfile:1
# Build: JDK 21 + Maven wrapper
FROM eclipse-temurin:21-jdk AS build
WORKDIR /build
COPY .mvn .mvn
COPY mvnw pom.xml ./
RUN sed -i 's/\r$//' mvnw && chmod +x mvnw && ./mvnw -q -B dependency:go-offline
COPY src src
RUN ./mvnw -q -B -DskipTests package && mv target/watersong-api-*.jar target/app.jar

# Runtime: só o JRE 21, usuário sem privilégios
FROM eclipse-temurin:21-jre
RUN useradd --system --create-home --uid 10001 watersong \
    && mkdir -p /cache/covers && chown -R watersong /cache
USER watersong
WORKDIR /app
COPY --from=build /build/target/app.jar app.jar

ENV WATERSONG_LIBRARY_ROOT=/music \
    WATERSONG_COVER_CACHE=/cache/covers
EXPOSE 8080
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "-jar", "/app/app.jar"]
