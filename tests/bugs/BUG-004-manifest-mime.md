# BUG-004: `manifest.webmanifest` servido como `application/octet-stream`

- **Responsável:** Dev Front (`apps/web/nginx.conf`)
- **Severidade:** baixa (Chrome e Safari costumam aceitar, mas o tipo certo é `application/manifest+json`; alguns navegadores e o Lighthouse reclamam, e é o que o iPhone lê para instalar o PWA)
- **Lote:** main @ e171d90 (tarefa 9, compose da tarefa 10)
- **Status:** corrigido e verificado em `main` @ 0f2ffc6 (dev e compose, 1366px e 390px, 2026-12-15)

## Passos
1. Na raiz do repo: `docker compose -p wsqa --env-file <env com POSTGRES_PORT=5435 e WEB_PORT=8091> up -d --build`.
2. `curl -sI http://localhost:8091/manifest.webmanifest`

## Esperado
`200` com `Content-Type: application/manifest+json` (de preferência também `Cache-Control: no-cache`, como o `sw.js`).

## Obtido
```
HTTP/1.1 200 OK
Content-Type: application/octet-stream
```
O `mime.types` padrão do nginx não conhece a extensão `.webmanifest`.

## Evidência
- `curl -sI` acima, no projeto compose isolado `wsqa` (15/12/2026).
- Restante do PWA certo: `/sw.js` 200 `application/javascript` no-cache; ícones 192/512 e `apple-touch-icon` 200 `image/png`; `index.html` com `<link rel="manifest">`, `apple-mobile-web-app-capable` e `theme-color`.

## Sugestão
No `nginx.conf`:
```nginx
location = /manifest.webmanifest {
  types { application/manifest+json webmanifest; }
  add_header Cache-Control "no-cache";
}
```
