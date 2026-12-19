package com.watersong.system;

/** Ícone na bandeja do Windows (menu: Abrir, Ler biblioteca agora, Sincronizar agora, Sair). */
public interface TraySupport {

    void install(Runnable open, Runnable scanNow, Runnable quit);

    void remove();
}
