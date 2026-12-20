package com.watersong.settings;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.nio.file.Path;
import org.junit.jupiter.api.Test;

/** O seletor real não abre em teste; aqui só se confere o script e o seletor falso. */
class WindowsFolderPickerTest {

    @Test
    void scriptOpensTheDialogInFrontOfOtherWindows() {
        String script = WindowsFolderPicker.SCRIPT;
        // dono visível, sempre no topo, ativado e em primeiro plano antes do diálogo (BUG-020)
        assertThat(script).contains("$owner.TopMost = $true", "$owner.Show()", "SetForegroundWindow", "$owner.Activate()");
        assertThat(script.indexOf("$owner.Activate()")).isLessThan(script.indexOf("$dialog.ShowDialog($owner)"));
        assertThat(script.indexOf("$owner.Show()")).isLessThan(script.indexOf("$dialog.ShowDialog($owner)"));
        assertThat(script).contains("$owner.Close()");
    }

    @Test
    void fakePickerReturnsAgreedFolderAndReportsBusy() {
        FakeFolderPicker picker = new FakeFolderPicker();
        assertThat(picker.pick()).isEmpty();
        picker.willPick(Path.of("tests", "fixtures", "library"));
        assertThat(picker.pick()).contains(Path.of("tests", "fixtures", "library"));
        picker.willBeBusy(true);
        assertThatThrownBy(picker::pick).isInstanceOf(FolderPicker.BusyException.class);
    }
}
