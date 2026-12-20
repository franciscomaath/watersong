import { expect, type Page } from '@playwright/test';
import { env } from '../support/env';

export const isMobile = (page: Page) => (page.viewportSize()?.width ?? 0) < 900;

/**
 * O app usa um `new Audio()` fora do DOM. Este script, injetado antes do app, guarda a
 * instância em window.__ws_audio quando ela toca, para o teste ler currentTime/paused.
 */
export async function trackAudio(page: Page) {
  await page.addInitScript(() => {
    const orig = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
      (window as unknown as { __ws_audio: HTMLMediaElement }).__ws_audio = this;
      return orig.call(this);
    };
  });
}

export async function audioState(page: Page) {
  return page.evaluate(() => {
    const a = (window as unknown as { __ws_audio?: HTMLMediaElement }).__ws_audio;
    return a ? { src: a.currentSrc, time: a.currentTime, paused: a.paused, duration: a.duration } : null;
  });
}

export const homeLink = (page: Page) => page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Início' });

/**
 * Campo do PIN no seletor remoto (web d473d93): 4 caixas desenhadas sobre um único input com
 * aria-label "PIN de 4 dígitos". Não há botão "Entrar": o 4º dígito envia sozinho; PIN errado limpa o campo.
 */
export const pinField = (page: Page) => page.getByLabel('PIN de 4 dígitos');

/** Digita o PIN como no celular (tecla a tecla), o que dispara o envio no 4º dígito. */
export async function typePin(page: Page, pin: string) {
  await expect(pinField(page)).toBeEnabled();
  await pinField(page).pressSequentially(pin);
}

/**
 * Entra tocando no perfil em "Quem está ouvindo?". No próprio PC nunca pede PIN (nem senha: o login por senha saiu).
 * Pelo Tailscale (contexto com cabeçalho remoto), digita o PIN se o perfil tiver (env.users[i].pin).
 */
export async function selectProfileUi(page: Page, index: 0 | 1 = 0, opts: { remote?: boolean } = {}) {
  const u = env.users[index];
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Quem está ouvindo?' })).toBeVisible();
  await page.getByRole('button', { name: u.displayName }).click();
  if (opts.remote && u.pin) await typePin(page, u.pin);
  await expect(homeLink(page)).toBeVisible();
}

/** Nada pode gerar rolagem lateral (critério do protótipo e do celular). */
export async function expectNoHorizontalScroll(page: Page, where: string) {
  // mede com a tela parada: transições com mola (overshoot) passam da borda por alguns ms
  // (só as finitas: spinner e equalizador rodam para sempre)
  await page.evaluate(() => Promise.race([
    Promise.all(document.getAnimations()
      .filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime ?? Infinity))
      .map((a) => a.finished.catch(() => undefined))),
    new Promise((r) => setTimeout(r, 3000)),
  ]));
  const m = await page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const offenders: string[] = [];
    for (const el of Array.from(document.querySelectorAll<HTMLElement>('body *'))) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (el.closest('[inert]')) continue; // gaveta fechada de propósito fora da tela, sem foco nem leitor de tela
      if (r.right > vw + 1 || r.left < -1) {
        // ignora quem está dentro de um contêiner que recorta (overflow hidden/auto) ou fora da tela de propósito
        let clipped = false;
        for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
          const ox = getComputedStyle(p).overflowX;
          if (ox !== 'visible') { const pr = p.getBoundingClientRect(); if (pr.right <= vw + 1 && pr.left >= -1) { clipped = true; break; } }
        }
        if (!clipped) offenders.push(`${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}.${String(el.className).slice(0, 60)} [${Math.round(r.left)}..${Math.round(r.right)}]`);
      }
    }
    window.scrollTo(10_000, window.scrollY);
    const scrolledX = window.scrollX;
    window.scrollTo(0, window.scrollY);
    return {
      vw,
      docScroll: document.documentElement.scrollWidth,
      bodyScroll: document.body.scrollWidth,
      scrolledX,
      offenders: offenders.slice(0, 5),
    };
  });
  expect(m.scrolledX, `${where}: a página rola na horizontal (${JSON.stringify(m)})`).toBe(0);
  expect(m.docScroll, `${where}: scrollWidth > viewport (${JSON.stringify(m)})`).toBeLessThanOrEqual(m.vw);
  expect(m.offenders, `${where}: elementos saindo da tela`).toEqual([]);
}

/** Regras gerais do SPEC: alvos de toque ≥ 44px e botões só com ícone com aria-label. */
export async function expectAccessibleControls(page: Page, where: string) {
  const problems = await page.evaluate(() => {
    const out: string[] = [];
    for (const el of Array.from(document.querySelectorAll<HTMLElement>('button, a[href], input[type=range], [role=button]'))) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0 || getComputedStyle(el).visibility === 'hidden') continue;
      if (el.closest('[inert]')) continue;
      // exceção "inline" do WCAG 2.5.8: link no meio de uma frase segue a altura da linha do texto
      const inSentence = el.tagName === 'A' && getComputedStyle(el).display === 'inline'
        && (el.parentElement?.textContent ?? '').trim() !== (el.textContent ?? '').trim();
      const name = (el.getAttribute('aria-label') ?? el.textContent ?? '').trim();
      if (!name) out.push(`sem nome acessível: <${el.tagName.toLowerCase()} class="${String(el.className).slice(0, 50)}">`);
      if (inSentence) continue;
      if (r.height < 44 - 0.5 || (el.tagName !== 'A' && el.tagName !== 'INPUT' && r.width < 44 - 0.5)) {
        out.push(`alvo ${Math.round(r.width)}x${Math.round(r.height)} < 44: "${name.slice(0, 30)}"`);
      }
    }
    return out;
  });
  expect.soft(problems, `${where}: controles`).toEqual([]);
}
