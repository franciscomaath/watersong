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

    /**
     * O diálogo precisa de um dono visível e "sempre no topo": sem isso o Windows o abre atrás da janela do Edge.
     * O dono é uma janela de 1x1 px, transparente e fora da barra de tarefas, trazida para a frente (com o truque
     * da tecla Alt, que libera o SetForegroundWindow para um processo em segundo plano) antes do diálogo abrir.
     */
    static final String SCRIPT = """
            [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
            Add-Type -AssemblyName System.Windows.Forms
            Add-Type -Namespace Ws -Name Native -MemberDefinition '[DllImport("user32.dll")] public static extern bool SetForegroundWindow(System.IntPtr h); [DllImport("user32.dll")] public static extern void keybd_event(byte k, byte s, uint f, System.UIntPtr e);'
            $owner = New-Object System.Windows.Forms.Form
            $owner.TopMost = $true
            $owner.ShowInTaskbar = $false
            $owner.FormBorderStyle = 'None'
            $owner.Opacity = 0
            $owner.Size = New-Object System.Drawing.Size(1, 1)
            $owner.StartPosition = 'CenterScreen'
            $owner.Show()
            [Ws.Native]::keybd_event(0x12, 0, 0, [System.UIntPtr]::Zero)
            [Ws.Native]::keybd_event(0x12, 0, 2, [System.UIntPtr]::Zero)
            [void][Ws.Native]::SetForegroundWindow($owner.Handle)
            $owner.Activate()
            $owner.Focus() | Out-Null
            $dialog = New-Object System.Windows.Forms.FolderBrowserDialog
            $dialog.Description = 'Escolha a pasta com as suas músicas'
            $dialog.ShowNewFolderButton = $false
            try {
                if ($dialog.ShowDialog($owner) -eq [System.Windows.Forms.DialogResult]::OK) { Write-Output $dialog.SelectedPath }
            } finally { $owner.Close() }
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
