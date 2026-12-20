package com.watersong.system;

import java.io.IOException;
import java.io.InputStream;
import java.util.Properties;

/** Identidade desta compilação (versão + hora do build), lida de META-INF/build-info.properties. */
public final class BuildInfo {

    private BuildInfo() {
    }

    public static String identity() {
        Properties p = new Properties();
        try (InputStream in = BuildInfo.class.getResourceAsStream("/META-INF/build-info.properties")) {
            if (in != null) {
                p.load(in);
            }
        } catch (IOException e) {
            // sem o arquivo: identidade "dev"
        }
        return p.getProperty("build.version", "dev") + "@" + p.getProperty("build.time", "?");
    }
}
