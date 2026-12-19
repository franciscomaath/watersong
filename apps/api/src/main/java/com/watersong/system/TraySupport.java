package com.watersong.system;

/** Ícone na bandeja do Windows (menu: Abrir, Sair). */
public interface TraySupport {

    void install(Runnable open, Runnable quit);

    void remove();
}
