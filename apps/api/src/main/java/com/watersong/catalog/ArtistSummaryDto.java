package com.watersong.catalog;

public record ArtistSummaryDto(long id, String name, int albumCount, int trackCount, String coverUrl) {
}
