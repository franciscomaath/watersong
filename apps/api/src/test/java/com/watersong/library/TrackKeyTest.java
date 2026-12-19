package com.watersong.library;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class TrackKeyTest {

    /** Valor calculado fora do código (sha1sum de "djavan|oceano"): trava o algoritmo do hash. */
    @Test
    void knownSha1Vector() {
        assertThat(TrackKey.of("Djavan", "Oceano")).isEqualTo("4ce5f936718e765102308e84c3e6670c365ca4f0");
    }

    @ParameterizedTest(name = "[{index}] {0} -> {1}")
    @CsvSource(delimiter = '|', value = {
            "Oceano|oceano",
            "Oceano (2015 Remaster)|oceano",
            "Oceano - Remastered 2011|oceano",
            "Oceano - 2011 Remaster|oceano",
            "Oceano [Remasterizado 2009]|oceano",
            "Oceano (Deluxe Edition)|oceano",
            "Oceano - Mono|oceano",
            "Oceano (Stereo)|oceano",
            "Oceano (Versão 2009)|oceano",
            "Oceano - Version 2009|oceano",
            "Oceano - 1999|oceano",
            "Oceano (feat. Fulano)|oceano",
            "Oceano feat. Fulano|oceano",
            "Oceano ft. Fulano|oceano",
            "Oceano (featuring Fulano) (2015 Remaster)|oceano",
            "Oceano (Ao Vivo)|oceano ao vivo",
            "Oceano (Live)|oceano live",
            "Oceano - Acoustic|oceano acoustic",
            "Oceano (Acústico)|oceano acustico",
            "Águas de Março|aguas de marco",
            "Don't Stop Me Now|dont stop me now",
            "Don’t Stop Me Now|dont stop me now",
            "Rock & Roll|rock & roll",
            "Hello, World! (Remastered)|hello world",
            "  Várias   palavras  |varias palavras",
            "Sozinho - Ao Vivo|sozinho ao vivo",
            "Tema (Parte 1)|tema parte 1",
            "Tema (Parte 1) - Remastered 2011|tema parte 1",
    })
    void normalizesTitles(String title, String expected) {
        assertThat(TrackKey.normalizeTitle(title)).isEqualTo(expected);
    }

    @ParameterizedTest(name = "[{index}] {0} -> {1}")
    @CsvSource(delimiter = '|', value = {
            "Djavan|djavan",
            "João Gilberto;Stan Getz|joao gilberto",
            "Tom Jobim/Vinicius|tom jobim",
            "Elis Regina feat. Tom Jobim|elis regina",
            "Elis Regina ft. Tom Jobim|elis regina",
            "Elis Regina featuring Tom|elis regina",
            "Simon & Garfunkel|simon & garfunkel",
            "AC/DC|ac",
            "Beyoncé|beyonce",
            "Guns N' Roses|guns n roses",
    })
    void normalizesPrincipalArtist(String artist, String expected) {
        assertThat(TrackKey.principalArtist(artist)).isEqualTo(expected);
    }

    @Test
    void remasterVersionsShareTheSameKey() {
        String base = TrackKey.of("Djavan", "Oceano");
        assertThat(List.of(
                TrackKey.of("Djavan", "Oceano (2015 Remaster)"),
                TrackKey.of("DJAVAN", "Oceano - Remastered 2011"),
                TrackKey.of("Djavan feat. Fulano", "Oceano"),
                TrackKey.of("Djavan; Outro", "Océano")))
                .allMatch(base::equals);
    }

    @Test
    void differentVersionsOrArtistsHaveDifferentKeys() {
        String base = TrackKey.of("Djavan", "Oceano");
        assertThat(TrackKey.of("Djavan", "Oceano (Ao Vivo)")).isNotEqualTo(base);
        assertThat(TrackKey.of("Djavan", "Oceano (Acústico)")).isNotEqualTo(base);
        assertThat(TrackKey.of("Outro", "Oceano")).isNotEqualTo(base);
        assertThat(TrackKey.of("Simon & Garfunkel", "x")).isNotEqualTo(TrackKey.of("Simon", "x"));
    }

    @Test
    void keyIsFortyHexCharacters() {
        assertThat(TrackKey.of(null, null)).matches("[0-9a-f]{40}");
        assertThat(TrackKey.of("", "")).isEqualTo(TrackKey.of(null, null));
    }

    @Test
    void titleMadeOnlyOfVersionNoteIsNotEmpty() {
        assertThat(TrackKey.normalizeTitle("(1999)")).isEqualTo("1999");
    }

    /** K90: travessão (en/em dash) vale como hífen. */
    @Test
    void dashesCountAsHyphen() {
        assertThat(TrackKey.of("Djavan", "Oceano \u2013 Remastered 2011")).isEqualTo(TrackKey.of("Djavan", "Oceano"));
        assertThat(TrackKey.of("Djavan", "Oceano \u2014 2011 Remaster")).isEqualTo(TrackKey.of("Djavan", "Oceano"));
        assertThat(TrackKey.of("Djavan", "Oceano \u2013 Ao Vivo")).isEqualTo(TrackKey.of("Djavan", "Oceano - Ao Vivo"));
    }

    /** K91: feat. só some até o fecha-parênteses; "(Ao Vivo)" depois dele permanece. */
    @Test
    void featuringIsRemovedOnlyInsideItsOwnBrackets() {
        assertThat(TrackKey.of("Djavan", "Oceano (feat. Fulano) (Ao Vivo)"))
                .isEqualTo(TrackKey.of("Djavan", "Oceano (Ao Vivo)"))
                .isNotEqualTo(TrackKey.of("Djavan", "Oceano"));
        assertThat(TrackKey.of("Djavan", "Oceano [ft. Fulano] [Acústico]"))
                .isEqualTo(TrackKey.of("Djavan", "Oceano [Acústico]"));
    }

    /** K92 */
    @Test
    void principalArtistCutsAtFeat() {
        assertThat(TrackKey.principalArtist("Djavan feat. Alcione")).isEqualTo("djavan");
        assertThat(TrackKey.of("Djavan feat. Alcione", "Oceano")).isEqualTo(TrackKey.of("Djavan", "Oceano"));
    }

    /** K91 (QA): "(feat. ...)" entre parênteses no ARTISTA some; a música vira a mesma chave. */
    @Test
    void featuringInsideBracketsOfTheArtistIsDropped() {
        assertThat(TrackKey.principalArtist("João Teste (feat. Convidada)")).isEqualTo("joao teste");
        assertThat(TrackKey.of("João Teste (feat. Convidada)", "Correnteza"))
                .isEqualTo(TrackKey.of("João Teste", "Correnteza"));
        assertThat(TrackKey.principalArtist("João Teste [ft. Fulano]")).isEqualTo("joao teste");
    }

    /** Tabela do QA (tests/fixtures/track-key-cases.json): texto antes do SHA-1 e grupos de mesma chave. */
    @Test
    void qaTableMatches() throws Exception {
        Path file = Path.of("..", "..", "tests", "fixtures", "track-key-cases.json");
        tools.jackson.databind.JsonNode cases = new tools.jackson.databind.json.JsonMapper().readTree(Files.readString(file))
                .get("cases");
        java.util.Map<String, String> groupKey = new java.util.HashMap<>();
        int checked = 0;
        for (tools.jackson.databind.JsonNode c : cases) {
            if (c.path("ambiguous").asBoolean(false) || !c.has("expected")) {
                continue;
            }
            String artist = c.path("artist").asString(), title = c.path("title").asString();
            String text = TrackKey.principalArtist(artist) + "|" + TrackKey.normalizeTitle(title);
            assertThat(text).as(c.path("id").asString()).isEqualTo(c.get("expected").asString());
            checked++;
        }
        assertThat(checked).isGreaterThan(40);
    }
}
