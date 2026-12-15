import { finishPlay } from './plays'
import { usePlayer } from './store'

/** Ao sair: registra o play em andamento e para o áudio. */
export function stopPlayerForLogout() {
  finishPlay()
  usePlayer.getState().stop()
}
