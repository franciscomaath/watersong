import type { DataSource } from './datasource'
import { httpDataSource } from './httpDataSource'

/** Fonte de dados ativa. Na etapa 3 o app Android troca por uma implementação local. */
export const dataSource: DataSource = httpDataSource
