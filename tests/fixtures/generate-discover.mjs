#!/usr/bin/env node
// Biblioteca do "Início vivo" e da rádio (etapa 1.5, contrato §3.10):
//   tests/fixtures/library-discover/  → 170 faixas curtas (2 s) com gênero e ano variados
//   tests/fixtures/expected-discover.json
// Só áudio sintético (tons senoidais) gerado com ffmpeg. Nunca use música real aqui.
//
// Uso: node tests/fixtures/generate-discover.mjs   (precisa de ffmpeg e ffprobe no PATH)
// Saída determinística (flags bitexact).
//
// O que a biblioteca cobre (os números são conferidos no fim e o script falha se mudarem):
// - 9 gêneros com ≥ 10 faixas → a API mostra só 8 ("Rap/Hip Hop", com 10, fica de fora pelo teto).
// - Pop 26 e Rock 26: empate em trackCount, desempate pelo nome (Pop antes de Rock).
// - Rock com 13 álbuns (teto de 12 álbuns por linha) e grafias "Rock" (18 faixas), "rock" (6) e "Róck" (2): um gênero só, exibido "Rock".
// - Jazz só passa de 10 faixas somando o álbum "Jazz; Blues / Soul" (divide em ; e ,). "/" NÃO divide (ajuste do
//   contrato em 0411098): "Blues / Soul" é um gênero (4 faixas) e "Rap/Hip Hop" outro (10 faixas, metade em FLAC).
// - "Samba;;" (partes vazias), "(17)" (código ID3) e "1990" (só número): partes ignoradas. Esses dois em FLAC
//   (comentário Vorbis), para o leitor de tags não traduzir "(17)" em "Rock" como faz no ID3.
// - Bossa Nova com 9 faixas (abaixo do mínimo) e anos 1899 e 2099 (sem década).
// - Década de 1960 com 9 faixas (fica de fora) e de 1970 com exatamente 10 (entra).
// - "Dona Dominante": 20 faixas de Pop de um artista só (teto de 30% da rádio).
// - Metade dos álbuns com folder.jpg, metade sem capa (o destaque prefere álbum com capa).

import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const LIB = join(HERE, 'library-discover');
const SECONDS = 2;

/** [gênero na tag, ano, nº de faixas, artista?, formato?] */
const PLAN = {
  Rock: [
    ['Rock', 1983, 2], ['Rock', 1986, 2], ['Rock', 1991, 2], ['Rock', 1994, 2], ['Rock', 1997, 2], ['Rock', 2001, 2],
    ['Rock', 2004, 2], ['Rock', 2008, 2], ['Rock', 2012, 2], ['rock', 2016, 2], ['rock', 1989, 2], ['rock', 2006, 2],
    ['Róck', 2021, 2],
  ],
  Pop: [
    ['Pop', 1985, 10, 'Dona Dominante'], ['Pop', 2015, 10, 'Dona Dominante'],
    ['Pop', 1971, 2], ['Pop', 2002, 2], ['Pop', 2018, 2],
  ],
  MPB: [['MPB', 1982, 3], ['MPB', 1988, 3], ['MPB', 1995, 3], ['MPB', 2003, 3], ['MPB', 2011, 3], ['MPB', 2019, 3]],
  Samba: [['Samba', 1984, 3], ['Samba;;', 1992, 3], ['Samba', 2005, 3], ['Samba', 2013, 3], ['Samba', 2022, 3]],
  Forro: [['Forró', 1987, 3], ['Forró', 1999, 3], ['Forró', 2009, 3], ['Forró', 2020, 3]],
  Reggae: [['Reggae', 1981, 3], ['Reggae', 1993, 3], ['Reggae', 2007, 3], ['Reggae', 2017, 3]],
  Funk: [['Funk', 1986, 3], ['Funk', 1998, 3], ['Funk', 2010, 3], ['Funk', 1979, 2]],
  Jazz: [['Jazz', 1990, 3], ['Jazz', 2000, 3], ['Jazz', 2014, 3]],
  Mistura: [['Jazz; Blues / Soul', 1996, 4]],
  Blues: [['Blues', 1972, 3], ['Blues', 1975, 3]],
  Soul: [['Soul', 1980, 3], ['Soul', 2023, 3]],
  Bossa: [['Bossa Nova', 1899, 3], ['Bossa Nova', 2099, 3], ['Bossa Nova', 1965, 3]],
  Codigo: [['(17)', 1968, 3, null, 'flac'], ['1990', 1962, 3, null, 'flac']],
  // por último: não muda os arquivos de cima (freq e nº do álbum seguem a ordem)
  Rap: [['Rap/Hip Hop', 2012, 3], ['Rap/Hip Hop', 2016, 3], ['Rap/Hip Hop', 1993, 2, null, 'flac'], ['Rap/Hip Hop', 1997, 2, null, 'flac']],
};

// Contagens que os testes esperam (conferidas abaixo com a mesma regra do contrato).
const EXPECT_GENRES = { pop: 26, rock: 26, mpb: 18, samba: 15, jazz: 13, forro: 12, reggae: 12, funk: 11, 'rap/hip hop': 10, 'bossa nova': 9, blues: 6, soul: 6, 'blues / soul': 4 };
const EXPECT_DECADES_MIN = { 1960: 9, 1970: 10 };

// ---------------------------------------------------------------------------

const BITEXACT = ['-fflags', '+bitexact', '-flags:a', '+bitexact', '-flags:v', '+bitexact'];
function ff(args) {
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: ['ignore', 'inherit', 'inherit'] });
}
const posix = (p) => p.split(sep).join('/');
const pad = (n) => String(n).padStart(2, '0');
const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
const genreParts = (g) => [...new Set(g.split(/[;,]/).map((p) => p.trim()).filter((p) => p && !/^[\d\s()[\]]*$/.test(p)).map(fold))];

rmSync(LIB, { recursive: true, force: true });
mkdirSync(LIB, { recursive: true });
const tmp = mkdtempSync(join(tmpdir(), 'watersong-discover-'));
const coverJpg = join(tmp, 'cover.jpg');
ff(['-f', 'lavfi', '-i', 'testsrc2=size=96x96:rate=1', '-frames:v', '1', '-q:v', '5', ...BITEXACT, coverJpg]);

const manifest = { generatedBy: 'tests/fixtures/generate-discover.mjs', root: 'tests/fixtures/library-discover', label: 'Descobrir', albums: [], tracks: [] };
let albumNo = 0;
let freq = 200;
for (const [group, albums] of Object.entries(PLAN)) {
  albums.forEach(([genre, year, count, artistName, codec = 'mp3'], i) => {
    albumNo++;
    const artist = artistName ?? `Grupo ${group} ${pad(i + 1)}`;
    const title = artistName ? `${artistName} ${year}` : `Disco ${group} ${pad(i + 1)}`;
    const cover = albumNo % 2 === 1 ? 'folder' : null;
    const dir = join(LIB, artist, title);
    mkdirSync(dir, { recursive: true });
    if (cover) copyFileSync(coverJpg, join(dir, 'folder.jpg'));
    for (let k = 1; k <= count; k++) {
      const tTitle = `${title} - Faixa ${pad(k)}`;
      const file = `${pad(k)} ${tTitle}.${codec}`;
      freq += 7;
      const enc = codec === 'mp3'
        ? ['-c:a', 'libmp3lame', '-b:a', '24k', '-ac', '1']
        : ['-c:a', 'flac', '-sample_fmt', 's16', '-ac', '1'];
      const tags = ['-metadata', `title=${tTitle}`, '-metadata', `artist=${artist}`, '-metadata', `album_artist=${artist}`,
        '-metadata', `album=${title}`, '-metadata', `date=${year}`, '-metadata', `genre=${genre}`,
        '-metadata', `track=${k}${codec === 'mp3' ? `/${count}` : ''}`, ...(codec === 'mp3' ? ['-id3v2_version', '3'] : [])];
      ff(['-f', 'lavfi', '-i', `sine=frequency=${freq}:sample_rate=22050:duration=${SECONDS}`, ...enc, '-map_metadata', '-1', ...tags, ...BITEXACT, join(dir, file)]);
      manifest.tracks.push({ relPath: posix(join(artist, title, file)), title: tTitle, artist, album: title, genre, year, trackNo: k, format: codec, nominalDurationMs: SECONDS * 1000 });
    }
    manifest.albums.push({ title, artist, genre, year, cover, dir: posix(join(artist, title)), trackCount: count, format: codec });
  });
}
rmSync(tmp, { recursive: true, force: true });

// Confere as contagens com a regra do contrato (protege contra mudar o PLAN sem querer).
const genres = {};
const decades = {};
for (const t of manifest.tracks) {
  for (const g of genreParts(t.genre)) genres[g] = (genres[g] ?? 0) + 1;
  if (t.year >= 1900 && t.year <= new Date().getFullYear() + 1) decades[Math.floor(t.year / 10) * 10] = (decades[Math.floor(t.year / 10) * 10] ?? 0) + 1;
}
for (const [g, n] of Object.entries(EXPECT_GENRES)) if (genres[g] !== n) throw new Error(`gênero ${g}: ${genres[g]} faixas, esperado ${n}`);
for (const [d, n] of Object.entries(EXPECT_DECADES_MIN)) if (decades[d] !== n) throw new Error(`década ${d}: ${decades[d]} faixas, esperado ${n}`);
if (manifest.tracks.length !== 170) throw new Error(`total ${manifest.tracks.length}, esperado 170`);

writeFileSync(join(HERE, 'expected-discover.json'), JSON.stringify(manifest, null, 2) + '\n');
if (!existsSync(join(HERE, 'expected-discover.json'))) process.exit(1);
console.log(`Biblioteca "Descobrir" recriada: ${manifest.tracks.length} faixas, ${manifest.albums.length} álbuns. Gêneros: ${JSON.stringify(genres)}. Décadas: ${JSON.stringify(decades)}.`);
