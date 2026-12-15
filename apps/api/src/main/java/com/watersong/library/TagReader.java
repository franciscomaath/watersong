package com.watersong.library;

import java.nio.file.Path;
import java.util.Locale;
import java.util.Set;
import java.util.logging.Level;
import java.util.logging.Logger;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.jaudiotagger.audio.AudioFile;
import org.jaudiotagger.audio.AudioFileIO;
import org.jaudiotagger.audio.AudioHeader;
import org.jaudiotagger.tag.FieldKey;
import org.jaudiotagger.tag.Tag;
import org.jaudiotagger.tag.images.Artwork;
import org.springframework.stereotype.Component;

/** Lê tags e cabeçalho técnico com o jaudiotagger e aplica os padrões do contrato. */
@Component
class TagReader {

    static final Set<String> FORMATS = Set.of("mp3", "flac", "m4a", "ogg", "opus", "wav");
    private static final Set<String> LOSSLESS_WITH_DEPTH = Set.of("flac", "wav");
    private static final Pattern DIGITS = Pattern.compile("\\d+");
    private static final Pattern YEAR = Pattern.compile("\\d{4}");

    static {
        // o jaudiotagger é muito falante no java.util.logging
        Logger.getLogger("org.jaudiotagger").setLevel(Level.OFF);
    }

    static String formatOf(Path file) {
        String name = file.getFileName().toString();
        int dot = name.lastIndexOf('.');
        return dot < 0 ? "" : name.substring(dot + 1).toLowerCase(Locale.ROOT);
    }

    static boolean isSupported(Path file) {
        return FORMATS.contains(formatOf(file));
    }

    AudioMetadata read(Path file) throws Exception {
        String format = formatOf(file);
        AudioFile audio = AudioFileIO.read(file.toFile());
        AudioHeader header = audio.getAudioHeader();
        Tag tag = audio.getTag();

        String title = first(tag, FieldKey.TITLE);
        if (title == null) {
            String name = file.getFileName().toString();
            title = name.substring(0, name.lastIndexOf('.'));
        }
        String artist = first(tag, FieldKey.ARTIST);
        String albumArtist = first(tag, FieldKey.ALBUM_ARTIST);
        String album = first(tag, FieldKey.ALBUM);

        byte[] cover = null;
        if (tag != null) {
            Artwork artwork = tag.getFirstArtwork();
            if (artwork != null) {
                cover = artwork.getBinaryData();
            }
        }

        int bitDepth = LOSSLESS_WITH_DEPTH.contains(format) ? header.getBitsPerSample() : 0;
        return new AudioMetadata(
                title,
                artist != null ? artist : AudioMetadata.UNKNOWN_ARTIST,
                albumArtist != null ? albumArtist : (artist != null ? artist : AudioMetadata.UNKNOWN_ARTIST),
                album != null ? album : AudioMetadata.UNKNOWN_ALBUM,
                year(first(tag, FieldKey.YEAR)),
                first(tag, FieldKey.GENRE),
                number(first(tag, FieldKey.TRACK)),
                number(first(tag, FieldKey.DISC_NO)),
                Math.round(header.getPreciseTrackLength() * 1000),
                format,
                positive((int) header.getBitRateAsNumber()),
                positive(header.getSampleRateAsNumber()),
                positive(bitDepth),
                cover);
    }

    /** Capa embutida de um arquivo, ou null. */
    byte[] readEmbeddedCover(Path file) throws Exception {
        Tag tag = AudioFileIO.read(file.toFile()).getTag();
        Artwork artwork = tag == null ? null : tag.getFirstArtwork();
        return artwork == null ? null : artwork.getBinaryData();
    }

    private static String first(Tag tag, FieldKey key) {
        if (tag == null) {
            return null;
        }
        try {
            String value = tag.getFirst(key);
            return value == null || value.isBlank() ? null : value.trim();
        } catch (RuntimeException e) {
            return null; // campo ausente ou malformado
        }
    }

    private static Integer number(String value) {
        if (value == null) {
            return null;
        }
        Matcher m = DIGITS.matcher(value);
        return m.find() ? Integer.valueOf(m.group()) : null; // "3/12" -> 3
    }

    private static Integer year(String value) {
        if (value == null) {
            return null;
        }
        Matcher m = YEAR.matcher(value);
        return m.find() ? Integer.valueOf(m.group()) : null; // "2021-05-01" -> 2021
    }

    private static Integer positive(int value) {
        return value > 0 ? value : null;
    }
}
