#!/usr/bin/env node
// Recria do zero as bibliotecas de teste e os manifestos:
//   tests/fixtures/library/     → pasta "PC" (a do MVP; 13 faixas, usada também pelos testes do back-end)
//   tests/fixtures/library-hd/  → pasta "HD externo" (v2: mesma música em outro formato, remaster, feat., ao vivo)
//   tests/fixtures/expected.json, expected-hd.json
// Só áudio sintético (tons senoidais e silêncio) gerado com ffmpeg. Nunca use música real aqui.
//
// Uso: node tests/fixtures/generate.mjs        (precisa de ffmpeg e ffprobe no PATH)
//
// A saída é determinística (flags bitexact): rodar de novo não deve gerar diff no git.
// trackKeyNorm = norm(artista principal) + "|" + norm(título), regra do SPEC (Modelo de dados);
// a track_key esperada é o SHA-1 (hex) desse texto. null = regra não definida no SPEC (não verificar).

import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync, mkdtempSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));

// ---------------------------------------------------------------------------
// Pasta "PC" (library/): a biblioteca do MVP, inalterada
// ---------------------------------------------------------------------------
// cover: 'embedded' (capa dentro do arquivo), 'folder' (folder.jpg na pasta), 'cover' (cover.jpg), null (sem capa)
const PC_ALBUMS = [
  {
    // Artista com acento (busca "joao" → "João"), faixa "Correnteza" (busca "Coreteza"),
    // pasta com acento e espaço, capa EMBUTIDA não quadrada (testa a miniatura quadrada).
    dir: ['João Teste', 'Águas de Teste (2019)'],
    title: 'Águas de Teste',
    albumArtist: 'João Teste',
    year: 2019,
    genre: 'MPB',
    cover: 'embedded',
    tracks: [
      { file: '01 Correnteza.mp3', title: 'Correnteza', seconds: 8, freq: 440, codec: 'mp3', bitrate: 320, key: 'joao teste|correnteza' },
      { file: '02 Maré Alta.mp3', title: 'Maré Alta', seconds: 6, freq: 494, codec: 'mp3', bitrate: 192, key: 'joao teste|mare alta' },
      { file: '03 Remanso.mp3', title: 'Remanso', seconds: 7, freq: 523, codec: 'mp3', bitrate: 128, key: 'joao teste|remanso' },
      { file: '04 Cachoeira.mp3', title: 'Cachoeira', seconds: 5, freq: 587, codec: 'mp3', bitrate: 128, key: 'joao teste|cachoeira' },
    ],
  },
  {
    // Artista que começa com "Dja" (busca por prefixo), pasta com "%" e espaço,
    // FLAC 24 bit e 16 bit, dois discos, capa só como folder.jpg.
    dir: ['Djanira Sintética', '100% Ondas'],
    title: '100% Ondas',
    albumArtist: 'Djanira Sintética',
    year: 2021,
    genre: 'Eletrônica',
    cover: 'folder',
    tracks: [
      { file: '1-01 Onda Longa.flac', title: 'Onda Longa', seconds: 10, freq: 330, codec: 'flac', bits: 24, rate: 48000, disc: 1, trackNo: 1, key: 'djanira sintetica|onda longa' },
      { file: '1-02 Ressaca.flac', title: 'Ressaca', seconds: 6, freq: 392, codec: 'flac', bits: 24, rate: 96000, disc: 1, trackNo: 2, key: 'djanira sintetica|ressaca' },
      { file: '1-03 Espuma.flac', title: 'Espuma', seconds: 5, freq: 659, codec: 'flac', bits: 16, rate: 44100, disc: 1, trackNo: 3, key: 'djanira sintetica|espuma' },
      { file: '2-01 Maresia.flac', title: 'Maresia', seconds: 7, freq: 698, codec: 'flac', bits: 16, rate: 44100, disc: 2, trackNo: 1, key: 'djanira sintetica|maresia' },
    ],
  },
  {
    // Álbum SEM capa, MP3 + FLAC misturados, uma faixa de silêncio,
    // uma faixa com ARTIST diferente de ALBUMARTIST (participação) e uma faixa cujo TÍTULO é o nome
    // de outro artista ("Djanira"): na busca, casar pelo título vem antes de casar só pelo artista.
    dir: ['Banda Silêncio', 'Sem Capa [2022]'],
    title: 'Sem Capa',
    albumArtist: 'Banda Silêncio',
    year: 2022,
    genre: 'Rock',
    cover: null,
    tracks: [
      { file: '01 Pausa.mp3', title: 'Pausa', seconds: 5, silence: true, codec: 'mp3', bitrate: 128, key: 'banda silencio|pausa' },
      { file: '02 Eco Distante.flac', title: 'Eco Distante', seconds: 6, freq: 784, codec: 'flac', bits: 16, rate: 44100, key: 'banda silencio|eco distante' },
      { file: '03 Participação.mp3', title: 'Participação', seconds: 5, freq: 880, codec: 'mp3', bitrate: 192, artist: 'Convidada Especial', key: 'convidada especial|participacao' },
      { file: '04 Djanira.mp3', title: 'Djanira', seconds: 4, freq: 988, codec: 'mp3', bitrate: 128, key: 'banda silencio|djanira' },
    ],
  },
];

// Arquivo sem nenhuma tag: título = nome do arquivo, artista/álbum "desconhecido".
// A chave de uma faixa sem artista não está definida no SPEC: não é verificada.
const UNTAGGED = { dir: ['Soltas'], file: 'faixa sem tags.mp3', seconds: 5, freq: 300, bitrate: 128, key: null };

// Arquivo que não é áudio: o scanner deve ignorar.
const NOT_AUDIO = { dir: ['Soltas'], file: 'leia-me.txt', text: 'Arquivo de texto: o scanner deve ignorar.\n' };

// ---------------------------------------------------------------------------
// Pasta "HD externo" (library-hd/): casos da v2
// ---------------------------------------------------------------------------
const HD_ALBUMS = [
  {
    // A MESMA música da pasta PC em outro formato (FLAC aqui, MP3 lá) → mesma track_key.
    // "- Remastered 2011" no título e "feat." no artista também caem na chave da pasta PC.
    // "Correnteza (Ao Vivo)" é outra versão: chave diferente. Capa como cover.jpg.
    dir: ['João Teste', 'Águas de Teste - Edição HD (2020)'],
    title: 'Águas de Teste - Edição HD',
    albumArtist: 'João Teste',
    year: 2020,
    genre: 'MPB',
    cover: 'cover',
    tracks: [
      { file: '01 Correnteza.flac', title: 'Correnteza', seconds: 9, freq: 440, codec: 'flac', bits: 16, rate: 44100, key: 'joao teste|correnteza' },
      { file: '02 Maré Alta - Remastered 2011.flac', title: 'Maré Alta - Remastered 2011', seconds: 6, freq: 494, codec: 'flac', bits: 16, rate: 44100,
        artist: 'João Teste feat. Convidada Especial', key: 'joao teste|mare alta' },
      { file: '03 Correnteza (Ao Vivo).flac', title: 'Correnteza (Ao Vivo)', seconds: 11, freq: 466, codec: 'flac', bits: 16, rate: 44100, key: 'joao teste|correnteza ao vivo' },
    ],
  },
  {
    // "&" no artista é mantido. Duas faixas com a MESMA chave na mesma pasta e durações diferentes
    // (5 s e 7 s): a resolução escolhe a de duração mais próxima. "(2015 Remaster)", "feat." no título,
    // "- Ao Vivo" como sufixo. Capa embutida (quadrada).
    dir: ['Simon & Garfunkel', 'Ponte de Teste'],
    title: 'Ponte de Teste',
    albumArtist: 'Simon & Garfunkel',
    year: 1970,
    genre: 'Folk',
    cover: 'embedded',
    tracks: [
      { file: '01 Ponte Sintética.mp3', title: 'Ponte Sintética', seconds: 5, freq: 262, codec: 'mp3', bitrate: 192, key: 'simon & garfunkel|ponte sintetica' },
      { file: '02 Ponte Sintética (2015 Remaster).mp3', title: 'Ponte Sintética (2015 Remaster)', seconds: 7, freq: 277, codec: 'mp3', bitrate: 192, key: 'simon & garfunkel|ponte sintetica' },
      { file: '03 Silêncio de Teste - Remastered 2011.mp3', title: 'Silêncio de Teste - Remastered 2011', seconds: 4, freq: 294, codec: 'mp3', bitrate: 128, key: 'simon & garfunkel|silencio de teste' },
      { file: '04 Feira de Teste (feat. Convidada Especial).mp3', title: 'Feira de Teste (feat. Convidada Especial)', seconds: 5, freq: 311, codec: 'mp3', bitrate: 128, key: 'simon & garfunkel|feira de teste' },
      { file: '05 Ponte Sintética - Ao Vivo.mp3', title: 'Ponte Sintética - Ao Vivo', seconds: 6, freq: 330, codec: 'mp3', bitrate: 128, key: 'simon & garfunkel|ponte sintetica ao vivo' },
    ],
  },
  {
    // Artista com ";" e "/" (vale o artista principal) e "[Mono]" no título: caem na chave das faixas
    // da pasta PC (aqui em MP3, lá em FLAC). Sem capa.
    dir: ['Vários Artistas', 'Encontros de Teste'],
    title: 'Encontros de Teste',
    albumArtist: 'Vários Artistas',
    year: 2023,
    genre: 'Rock',
    cover: null,
    tracks: [
      { file: '01 Onda Longa.mp3', title: 'Onda Longa', seconds: 10, freq: 349, codec: 'mp3', bitrate: 128,
        artist: 'Djanira Sintética; Banda Silêncio', key: 'djanira sintetica|onda longa' },
      { file: '02 Eco Distante [Mono].mp3', title: 'Eco Distante [Mono]', seconds: 6, freq: 370, codec: 'mp3', bitrate: 128,
        artist: 'Banda Silêncio/Convidada Especial', key: 'banda silencio|eco distante' },
    ],
  },
];

const LIBRARIES = [
  { name: 'library', label: 'PC', albums: PC_ALBUMS, untagged: UNTAGGED, notAudio: NOT_AUDIO, manifest: 'expected.json' },
  { name: 'library-hd', label: 'HD externo', albums: HD_ALBUMS, untagged: null, notAudio: null, manifest: 'expected-hd.json' },
];

// ---------------------------------------------------------------------------

function ff(args) {
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: ['ignore', 'inherit', 'inherit'] });
}

function audioInput(t) {
  // Mono para os arquivos ficarem pequenos; o FLAC 24 bit usa a taxa definida.
  const rate = t.rate ?? 44100;
  return t.silence
    ? ['-f', 'lavfi', '-i', `anullsrc=r=${rate}:cl=mono`, '-t', String(t.seconds)]
    : ['-f', 'lavfi', '-i', `sine=frequency=${t.freq}:sample_rate=${rate}:duration=${t.seconds}`];
}

function encodeArgs(t) {
  if (t.codec === 'mp3') {
    return ['-c:a', 'libmp3lame', '-b:a', `${t.bitrate}k`, '-ac', '1'];
  }
  const fmt = t.bits === 24 ? 's32' : 's16';
  return ['-c:a', 'flac', '-sample_fmt', fmt, '-bits_per_raw_sample', String(t.bits), '-ac', '1'];
}

function tagArgs(album, t, index) {
  const total = album.tracks.filter((x) => (x.disc ?? 1) === (t.disc ?? 1)).length;
  const discs = Math.max(...album.tracks.map((x) => x.disc ?? 1));
  const trackNo = t.trackNo ?? index + 1;
  const disc = t.disc ?? 1;
  const common = [
    '-metadata', `title=${t.title}`,
    '-metadata', `artist=${t.artist ?? album.albumArtist}`,
    '-metadata', `album_artist=${album.albumArtist}`,
    '-metadata', `album=${album.title}`,
    '-metadata', `date=${album.year}`,
    '-metadata', `genre=${album.genre}`,
  ];
  if (t.codec === 'mp3') {
    // ID3v2.3 (o mais compatível); TRCK/TPOS no formato "n/total".
    return [...common, '-metadata', `track=${trackNo}/${total}`, '-metadata', `disc=${disc}/${discs}`, '-id3v2_version', '3'];
  }
  // Vorbis comments: TRACKNUMBER/DISCNUMBER só com o número, totais em campos próprios.
  return [...common, '-metadata', `track=${trackNo}`, '-metadata', `TRACKTOTAL=${total}`,
    '-metadata', `disc=${disc}`, '-metadata', `DISCTOTAL=${discs}`];
}

const BITEXACT = ['-fflags', '+bitexact', '-flags:a', '+bitexact', '-flags:v', '+bitexact'];

function makeImage(out, source) {
  ff(['-f', 'lavfi', '-i', source, '-frames:v', '1', '-q:v', '3', ...BITEXACT, out]);
}

function probe(file) {
  const json = execFileSync('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file]);
  return JSON.parse(json.toString('utf8'));
}

function posix(p) {
  return p.split(sep).join('/');
}

// ---------------------------------------------------------------------------

const tmp = mkdtempSync(join(tmpdir(), 'watersong-fixtures-'));
const covers = {
  // 640x480 (não quadrada) para testar o recorte da miniatura (pasta PC).
  library: join(tmp, 'embedded.jpg'),
  // 500x500 (quadrada) na pasta HD.
  'library-hd': join(tmp, 'embedded-hd.jpg'),
};
makeImage(covers.library, 'testsrc2=size=640x480:rate=1');
makeImage(covers['library-hd'], 'smptebars=size=500x500:rate=1');

const count = (d) => readdirSync(d, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? count(join(d, e.name)) : 1), 0);

for (const lib of LIBRARIES) {
  const LIB = join(HERE, lib.name);
  rmSync(LIB, { recursive: true, force: true });
  mkdirSync(LIB, { recursive: true });
  const embeddedCover = covers[lib.name];

  const manifest = { generatedBy: 'tests/fixtures/generate.mjs', root: `tests/fixtures/${lib.name}`, label: lib.label, albums: [], tracks: [], ignoredFiles: [] };

  for (const album of lib.albums) {
    const dir = join(LIB, ...album.dir);
    mkdirSync(dir, { recursive: true });
    if (album.cover === 'folder') makeImage(join(dir, 'folder.jpg'), 'mandelbrot=size=600x600:rate=1');
    if (album.cover === 'cover') makeImage(join(dir, 'cover.jpg'), 'rgbtestsrc=size=400x400:rate=1');
    album.tracks.forEach((t, i) => {
      const out = join(dir, t.file);
      const raw = join(tmp, `raw-${i}${t.codec === 'mp3' ? '.mp3' : '.flac'}`);
      if (album.cover === 'embedded') {
        ff([...audioInput(t), ...encodeArgs(t), '-map_metadata', '-1', ...BITEXACT, raw]);
        ff(['-i', raw, '-i', embeddedCover, '-map', '0:a', '-map', '1:v', '-c:a', 'copy', '-c:v', 'copy',
          '-disposition:v', 'attached_pic', '-metadata:s:v', 'title=Album cover', '-metadata:s:v', 'comment=Cover (front)',
          ...tagArgs(album, t, i), ...BITEXACT, out]);
      } else {
        ff([...audioInput(t), ...encodeArgs(t), '-map_metadata', '-1', ...tagArgs(album, t, i), ...BITEXACT, out]);
      }
    });
    manifest.albums.push({
      title: album.title,
      artist: album.albumArtist,
      year: album.year,
      genre: album.genre,
      cover: album.cover,
      dir: posix(join(...album.dir)),
      trackCount: album.tracks.length,
    });
  }

  if (lib.untagged) {
    // Faixa sem tags: sem ID3v2/ID3v1 e sem metadado nenhum.
    const u = lib.untagged;
    const dir = join(LIB, ...u.dir);
    mkdirSync(dir, { recursive: true });
    ff([...audioInput(u), '-c:a', 'libmp3lame', '-b:a', `${u.bitrate}k`, '-ac', '1',
      '-map_metadata', '-1', '-id3v2_version', '0', '-write_id3v1', '0', '-write_xing', '0', ...BITEXACT, join(dir, u.file)]);
  }
  if (lib.notAudio) {
    writeFileSync(join(LIB, ...lib.notAudio.dir, lib.notAudio.file), lib.notAudio.text);
    manifest.ignoredFiles.push(posix(join(...lib.notAudio.dir, lib.notAudio.file)));
  }

  // Manifesto com o que o scanner deve extrair (lido de volta com ffprobe).
  const allTracks = [
    ...lib.albums.flatMap((album) => album.tracks.map((t, i) => ({ album, t, i }))),
    ...(lib.untagged ? [{ album: null, t: { ...lib.untagged, codec: 'mp3', title: 'faixa sem tags' }, i: 0 }] : []),
  ];
  for (const { album, t, i } of allTracks) {
    const rel = album ? join(...album.dir, t.file) : join(...lib.untagged.dir, lib.untagged.file);
    const info = probe(join(LIB, rel));
    const audio = info.streams.find((s) => s.codec_type === 'audio');
    const hasEmbedded = info.streams.some((s) => s.codec_type === 'video' && s.disposition?.attached_pic === 1);
    manifest.tracks.push({
      relPath: posix(rel),
      title: t.title,
      artist: album ? (t.artist ?? album.albumArtist) : 'Artista desconhecido',
      albumArtist: album ? album.albumArtist : 'Artista desconhecido',
      album: album ? album.title : 'Álbum desconhecido',
      year: album ? album.year : null,
      genre: album ? album.genre : null,
      trackNo: album ? (t.trackNo ?? i + 1) : null,
      discNo: album ? (t.disc ?? 1) : null,
      format: t.codec,
      bitrateKbps: t.codec === 'mp3' ? t.bitrate : null,
      sampleRate: Number(audio.sample_rate),
      bitDepth: t.codec === 'flac' ? t.bits : null,
      nominalDurationMs: t.seconds * 1000,
      probedDurationMs: Math.round(Number(info.format.duration) * 1000),
      fileSize: Number(info.format.size),
      silence: Boolean(t.silence),
      embeddedCover: hasEmbedded,
      tagged: Boolean(album),
      trackKeyNorm: t.key,
    });
  }

  writeFileSync(join(HERE, lib.manifest), JSON.stringify(manifest, null, 2) + '\n');
  if (!existsSync(join(HERE, lib.manifest))) process.exit(1);
  console.log(`Biblioteca "${lib.label}" recriada em ${relative(process.cwd(), LIB) || LIB}: ${manifest.tracks.length} faixas, ${manifest.albums.length} álbuns, ${count(LIB)} arquivos.`);
}

rmSync(tmp, { recursive: true, force: true });
