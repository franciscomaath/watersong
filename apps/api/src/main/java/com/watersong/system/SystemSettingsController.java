package com.watersong.system;

import com.watersong.common.AppSettings;
import com.watersong.common.DataDir;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.web.server.context.WebServerApplicationContext;
import org.springframework.context.ApplicationContext;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/** Configurações do app (só no próprio computador): versão, porta, abrir com o Windows, pasta de dados. */
@RestController
@RequestMapping("/api/settings/system")
class SystemSettingsController {

    record SystemSettings(String version, int port, boolean autostart, boolean installed, String dataDir,
                          boolean restartRequired) {
    }

    record SystemPatch(Boolean autostart, @Min(value = 1024, message = "use uma porta de 1024 a 65535")
                       @Max(value = 65535, message = "use uma porta de 1024 a 65535") Integer port) {
    }

    private final AppSettings settings;
    private final AutostartRegistry autostart;
    private final DataDir dataDir;
    private final ApplicationContext context;
    private final String version;
    private final boolean installed;
    private final String launchCommand;
    private final int configuredPort;

    SystemSettingsController(AppSettings settings, AutostartRegistry autostart, DataDir dataDir,
            ApplicationContext context, @Value("${watersong.version:dev}") String version,
            @Value("${watersong.desktop:false}") boolean installed,
            @Value("${watersong.launch-command:}") String launchCommand,
            @Value("${server.port}") int configuredPort) {
        this.settings = settings;
        this.autostart = autostart;
        this.dataDir = dataDir;
        this.context = context;
        this.version = version;
        this.installed = installed;
        this.launchCommand = launchCommand;
        this.configuredPort = configuredPort;
    }

    @GetMapping
    SystemSettings get() {
        return current();
    }

    @PatchMapping
    SystemSettings patch(@Valid @RequestBody SystemPatch body) {
        if (body.port() != null) {
            settings.set(AppSettings.PORT, Integer.toString(body.port()));
        }
        if (body.autostart() != null) {
            try {
                if (body.autostart()) {
                    autostart.enable(command());
                } else {
                    autostart.disable();
                }
            } catch (IllegalStateException e) {
                throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, e.getMessage());
            }
            settings.set(AppSettings.AUTOSTART, Boolean.toString(body.autostart()));
        }
        return current();
    }

    private SystemSettings current() {
        int running = runningPort();
        int saved = settings.get(AppSettings.PORT).map(Integer::parseInt).orElse(running);
        return new SystemSettings(version, running, autostart.isEnabled(), installed, dataDir.path().toString(),
                saved != running);
    }

    private int runningPort() {
        if (context instanceof WebServerApplicationContext web && web.getWebServer() != null) {
            return web.getWebServer().getPort();
        }
        return configuredPort;
    }

    /** O Windows abre o app minimizado na bandeja (sem janela) ao ligar o computador. */
    String command() {
        String exe = launchCommand.isBlank()
                ? ProcessHandle.current().info().command().orElse("watersong.exe") : launchCommand;
        return "\"" + exe + "\" --background";
    }
}
