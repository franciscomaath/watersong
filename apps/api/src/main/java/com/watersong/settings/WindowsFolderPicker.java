package com.watersong.settings;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.util.Base64;
import java.util.Optional;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

/** Seletor de pasta do Windows (FolderBrowserDialog via PowerShell em modo STA). Só no app instalado. */
@Component
@ConditionalOnProperty(name = "watersong.fake-system", havingValue = "false")
class WindowsFolderPicker implements FolderPicker {

    private static final String SCRIPT = """
            [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
            Add-Type -AssemblyName System.Windows.Forms
            $owner = New-Object System.Windows.Forms.Form
            $owner.TopMost = $true
            $dialog = New-Object System.Windows.Forms.FolderBrowserDialog
            $dialog.Description = 'Escolha a pasta com as suas músicas'
            $dialog.ShowNewFolderButton = $false
            if ($dialog.ShowDialog($owner) -eq [System.Windows.Forms.DialogResult]::OK) { Write-Output $dialog.SelectedPath }
            """;

    private final AtomicBoolean open = new AtomicBoolean();

    @Override
    public Optional<Path> pick() {
        if (!open.compareAndSet(false, true)) {
            throw new BusyException();
        }
        try {
            String encoded = Base64.getEncoder().encodeToString(SCRIPT.getBytes(StandardCharsets.UTF_16LE));
            Process process = new ProcessBuilder("powershell.exe", "-NoProfile", "-STA", "-NonInteractive",
                    "-ExecutionPolicy", "Bypass", "-EncodedCommand", encoded)
                    .redirectError(ProcessBuilder.Redirect.DISCARD).start();
            String out = new String(process.getInputStream().readAllBytes(), StandardCharsets.UTF_8).trim();
            if (!process.waitFor(5, TimeUnit.SECONDS) && process.isAlive()) {
                process.destroyForcibly();
            }
            return out.isEmpty() ? Optional.empty() : Optional.of(Path.of(out));
        } catch (IOException e) {
            throw new UnavailableException("Não foi possível abrir o seletor de pastas", e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new UnavailableException("Seletor de pastas interrompido", e);
        } finally {
            open.set(false);
        }
    }
}
