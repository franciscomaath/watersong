# Fixtures: biblioteca de teste

Biblioteca pequena e sintética (tons senoidais e silêncio gerados com ffmpeg). **Nunca coloque música real aqui.**

- `library/`: 3 álbuns + 1 faixa solta = **13 faixas** (8 MP3, 5 FLAC), ~1,8 MB.
- `expected.json`: manifesto com o que o scanner deve extrair de cada arquivo (tags, formato, bit depth, duração, tamanho, capa). Os testes de contrato leem daqui.
- `generate.mjs`: recria tudo do zero (apaga `library/` antes). Saída determinística: rodar de novo não gera diff.

```bash
node tests/fixtures/generate.mjs     # precisa de ffmpeg e ffprobe no PATH
```

Para usar na API: `WATERSONG_LIBRARY_ROOT=<repo>/tests/fixtures/library`.

## O que cada item cobre

| Pasta / arquivo | Cobre |
|---|---|
| `João Teste/Águas de Teste (2019)/` | Artista com acento (busca `joao`), faixa **Correnteza** (busca `Coreteza`), pasta com acento e espaço, **capa embutida** 640×480 (não quadrada: testa a miniatura), MP3 320/192/128 kbps |
| `Djanira Sintética/100% Ondas/` | Artista que começa com **Dja** (busca por prefixo), pasta com **`%`**, **FLAC 24 bit** (48 kHz e 96 kHz) e 16 bit, **2 discos** (`1-0x`, `2-01`), capa só como **`folder.jpg`** |
| `Banda Silêncio/Sem Capa [2022]/` | Álbum **sem capa** (`coverUrl: null`, `/api/covers` → 404), MP3 + FLAC no mesmo álbum, faixa de **silêncio**, faixa com `ARTIST` ≠ `ALBUMARTIST` ("Convidada Especial"), faixa **"Djanira"** (título = nome de outro artista: casar pelo título vem antes de casar pelo artista) |
| `Soltas/faixa sem tags.mp3` | Arquivo **sem nenhuma tag** (sem ID3): título = `faixa sem tags`, `Artista desconhecido`, `Álbum desconhecido` |
| `Soltas/leia-me.txt` | Arquivo que não é áudio: o scanner deve ignorar |

## Faixas

| Arquivo | Formato | Detalhe | Duração |
|---|---|---|---|
| João Teste/…/01 Correnteza.mp3 | MP3 | 320 kbps, capa embutida | 8 s |
| João Teste/…/02 Maré Alta.mp3 | MP3 | 192 kbps, capa embutida | 6 s |
| João Teste/…/03 Remanso.mp3 | MP3 | 128 kbps, capa embutida | 7 s |
| João Teste/…/04 Cachoeira.mp3 | MP3 | 128 kbps, capa embutida | 5 s |
| Djanira Sintética/…/1-01 Onda Longa.flac | FLAC | 24 bit / 48 kHz, disco 1 | 10 s |
| Djanira Sintética/…/1-02 Ressaca.flac | FLAC | 24 bit / 96 kHz, disco 1 | 6 s |
| Djanira Sintética/…/1-03 Espuma.flac | FLAC | 16 bit / 44,1 kHz, disco 1 | 5 s |
| Djanira Sintética/…/2-01 Maresia.flac | FLAC | 16 bit / 44,1 kHz, disco 2 | 7 s |
| Banda Silêncio/…/01 Pausa.mp3 | MP3 | silêncio, 128 kbps | 5 s |
| Banda Silêncio/…/02 Eco Distante.flac | FLAC | 16 bit / 44,1 kHz | 6 s |
| Banda Silêncio/…/03 Participação.mp3 | MP3 | artista "Convidada Especial" | 5 s |
| Banda Silêncio/…/04 Djanira.mp3 | MP3 | 128 kbps, título igual ao nome de outro artista | 4 s |
| Soltas/faixa sem tags.mp3 | MP3 | sem tags, sem cabeçalho Xing | ~5 s |

Tags: MP3 em ID3v2.3 (`TIT2`, `TPE1`, `TPE2`, `TALB`, `TYER`, `TCON`, `TRCK` "n/total", `TPOS` "n/total"); FLAC em Vorbis comments (`TITLE`, `ARTIST`, `ALBUMARTIST`, `ALBUM`, `DATE`, `GENRE`, `TRACKNUMBER`, `TRACKTOTAL`, `DISCNUMBER`, `DISCTOTAL`).

## Dicas para os testes
- **Scan incremental:** depois do 1º scan, um 2º scan deve dar `filesProcessed: 0`. Para testar "alterado", copie a pasta para um diretório temporário e mude o `mtime` de um arquivo lá (não altere `library/` no repositório).
- **mtime após `git clone`/checkout** é a hora do checkout, não a da geração: não dependa do valor, só da mudança.
- **Durações:** compare com tolerância de ±100 ms (`expected.json` traz a nominal e a medida pelo ffprobe).
