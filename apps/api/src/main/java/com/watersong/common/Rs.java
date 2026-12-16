package com.watersong.common;

import java.sql.ResultSet;
import java.sql.SQLException;

/** Leitura de colunas que podem ser NULL: o driver do SQLite não converte NULL em {@code getObject(.., Long.class)}. */
public final class Rs {

    private Rs() {
    }

    public static Long longOrNull(ResultSet rs, String column) throws SQLException {
        long value = rs.getLong(column);
        return rs.wasNull() ? null : value;
    }
}
