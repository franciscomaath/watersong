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

## Teste do iOS (Tarefa 2)

O PWA e o `<audio>` em segundo plano exigem HTTPS no iPhone. Passo a passo com Tailscale:

> A página de teste é anterior ao login: rode-a a partir da tag `ios-test` (`git worktree add ../watersong-ios ios-test`), não de `main`.

1. Instale o Tailscale no PC (`winget install Tailscale.Tailscale`) e faça login. No admin console, ative **MagicDNS** e **HTTPS Certificates**. Instale o app no iPhone, na mesma tailnet.
2. Suba tudo com o perfil `dev` (ele insere ~10 faixas MP3/FLAC da biblioteca e expõe `/api/dev/tracks`):
   ```bash
   docker compose up -d db
   WATERSONG_LIBRARY_ROOT=/caminho/da/biblioteca ./mvnw spring-boot:run -Dspring-boot.run.profiles=dev   # em apps/api
   npm run dev                                                                                          # em apps/web
   ```
3. `tailscale serve --bg 5173`. No Safari do iPhone, abra `https://<pc>.<tailnet>.ts.net` → Compartilhar → **Adicionar à Tela de Início** → abra pelo ícone.
4. Valide:
   - toca um MP3 e um FLAC;
   - arrastar a barra de progresso funciona;
   - com a tela bloqueada a música continua (teste também depois de ~5 min);
   - os controles da tela de bloqueio funcionam (play/pause, próxima/anterior, avanço).
5. Se algo falhar, pare e registre o sintoma no `SPEC.md` (a Tarefa 2 é o gate de risco do projeto).
