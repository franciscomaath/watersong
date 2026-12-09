# Watersong

Web player de músicas da biblioteca local, com a experiência dos streamings. Escopo e tarefas: [`SPEC.md`](SPEC.md).

> README completo (pasta raiz, usuários, Tailscale) entra na Tarefa 10. Por enquanto, o essencial para desenvolver:

## Requisitos
- JDK 21, Node 22+, Docker

## Desenvolvimento
```bash
cp .env.example .env                  # ajuste se precisar
docker compose up -d db               # Postgres em localhost:5433
cd apps/api && ./mvnw spring-boot:run # API em :8080 (Flyway aplica as migrações)
cd apps/web && npm install && npm run dev
```

Testes da API (usam Testcontainers, precisam do Docker ligado): `cd apps/api && ./mvnw test`.
