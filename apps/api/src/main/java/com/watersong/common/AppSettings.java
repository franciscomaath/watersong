package com.watersong.common;

import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

/** Chave/valor do app ({@code app_settings}): porta, abrir com o Windows, id deste aparelho etc. */
@Service
public class AppSettings {

    public static final String DEVICE_ID = "device_id";
    public static final String SETUP_COMPLETED = "setup_completed";
    public static final String PORT = "port";
    public static final String AUTOSTART = "autostart";

    private final JdbcClient jdbc;
    private volatile String deviceId;

    AppSettings(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public Optional<String> get(String key) {
        return jdbc.sql("SELECT value FROM app_settings WHERE key = :k").param("k", key)
                .query(String.class).optional();
    }

    public void set(String key, String value) {
        jdbc.sql("""
                INSERT INTO app_settings (key, value) VALUES (:k, :v)
                ON CONFLICT (key) DO UPDATE SET value = excluded.value
                """).param("k", key).param("v", value).update();
    }

    /** Id deste aparelho (UUID v7), criado na primeira vez e igual para sempre. */
    public String deviceId() {
        String id = deviceId;
        if (id == null) {
            synchronized (this) {
                id = deviceId;
                if (id == null) {
                    jdbc.sql("INSERT INTO app_settings (key, value) VALUES (:k, :v) ON CONFLICT (key) DO NOTHING")
                            .param("k", DEVICE_ID).param("v", Ids.uuidV7()).update();
                    id = get(DEVICE_ID).orElseThrow();
                    deviceId = id;
                }
            }
        }
        return id;
    }
}
