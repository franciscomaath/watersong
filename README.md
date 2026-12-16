# Watersong

Web player de músicas da biblioteca local, com a experiência dos streamings. Escopo e tarefas: [`SPEC.md`](SPEC.md). Contrato da API: [`docs/api-contract.md`](docs/api-contract.md).

> **v2 em andamento** (app Windows instalado + hub de sincronização): ver [`SPEC.md`](SPEC.md). As instruções abaixo ainda são as do MVP (Docker) e valem até o instalador ficar pronto. SPEC do MVP: [`docs/spec-mvp.md`](docs/spec-mvp.md).

## Como subir (uso normal)

Requisitos: Docker Desktop ligado.

1. **Configure** (uma vez): copie `.env.example` para `.env` e preencha:
   - `WATERSONG_LIBRARY_ROOT`: a pasta de músicas do PC, com barras `/` (ex.: `D:/Musicas`). Ela é montada **só leitura**: o Watersong nunca altera seus arquivos.
   - `WATERSONG_USERS_0_*` e `WATERSONG_USERS_1_*`: usuário, senha e nome de exibição dos 2 perfis. A senha fica só no `.env`, que não vai para o git. Mudou a senha? Basta reiniciar a API.
   - `WATERSONG_SECURE_COOKIE=true` se for acessar pelo Tailscale (HTTPS).
2. **Suba tudo:**
   ```bash
   docker compose up -d --build
   ```
   Abra <http://localhost:8090> (porta em `WEB_PORT`).
3. **Leia a biblioteca:** faça login e toque em "Ler biblioteca", na tela Biblioteca. A primeira leitura de uma biblioteca grande leva alguns minutos; as próximas só processam arquivos novos ou alterados.

Atualizar depois de um `git pull`: `docker compose up -d --build`. Os dados (banco e capas) ficam nos volumes `db-data` e `covers`.

## Acesso pelo celular (Tailscale)

O PWA e o áudio em segundo plano exigem HTTPS. O Tailscale resolve isso sem abrir portas no roteador.

1. No PC: instale o Tailscale (`winget install Tailscale.Tailscale`) e faça login.
2. No [painel do Tailscale](https://login.tailscale.com/admin/dns): ative **MagicDNS** e **HTTPS Certificates**.
3. No PC, com o Watersong rodando:
   ```bash
   tailscale serve --bg 8090
   ```
   O comando mostra o endereço, no formato `https://<nome-do-pc>.<sua-tailnet>.ts.net`.
4. No celular: instale o app do Tailscale e entre na mesma conta.
5. Abra o endereço no navegador e instale:
   - **iPhone (Safari):** Compartilhar → **Adicionar à Tela de Início**.
   - **Android (Chrome):** menu → **Instalar app**.
6. Abra sempre pelo ícone: assim ele roda como app, com controles na tela de bloqueio.

O PC precisa estar ligado e com o Docker rodando. Para parar de expor: `tailscale serve reset`.

**Depois de reiniciar o PC:** os containers voltam sozinhos quando o Docker Desktop abre. Para não depender de abrir nada à mão:
- no Docker Desktop, em Settings → General, ligue **Start Docker Desktop when you sign in to your computer**;
- deixe o app do Tailscale abrindo com o Windows (ele fica perto do relógio). Se o endereço `https://...ts.net` parar de responder, abra o Tailscale e rode `tailscale serve --bg 8090` de novo.

## Desenvolvimento

Requisitos: JDK 21, Node 22+, Docker.

```bash
docker compose up -d db                         # Postgres em localhost:5433
cd apps/api && ./mvnw spring-boot:run           # API em :8080 (Flyway aplica as migrações)
cd apps/web && npm install && npm run dev       # web em :5173, proxy /api → :8080
```

Ao rodar a API fora do Docker, passe as variáveis `WATERSONG_*` no ambiente (o Spring não lê o `.env`).

- Testes da API (Testcontainers, precisam do Docker): `cd apps/api && ./mvnw test`
- Build e lint do web: `cd apps/web && npm run build && npm run lint`
- Mocks do web sem API: `VITE_MOCK=true npm run dev`
- Testes de contrato e e2e (Playwright), mantidos pelo QA: o ambiente descartável e os comandos estão em "Como rodar", em [`tests/PLANO.md`](tests/PLANO.md). O mesmo arquivo liga cada critério de pronto ao seu teste, e os bugs registrados ficam em `tests/bugs/`.
- Biblioteca de teste (12 faixas MP3/FLAC): `tests/fixtures/library`, gerada por `node tests/fixtures/generate.mjs` (ver [`tests/fixtures/README.md`](tests/fixtures/README.md))

Fluxo de branches e regras do código: [`CLAUDE.md`](CLAUDE.md).

## Teste do iPhone (Tarefa 2)

É o teste de risco do projeto: precisa de um iPhone de verdade.

1. Suba o Watersong e configure o Tailscale como acima, com o app instalado pela Tela de Início.
2. Valide:
   - toca um MP3 e um FLAC;
   - arrastar a barra de progresso funciona;
   - com a tela bloqueada a música continua, inclusive depois de ~5 min;
   - os controles da tela de bloqueio funcionam (play/pause, próxima/anterior, avanço) e mostram a capa.
3. Se algo falhar, registre o sintoma em `SPEC.md`.

O roteiro completo, item por item, está em [`tests/manual/iphone.md`](tests/manual/iphone.md).
