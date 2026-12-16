-- Vocabulário da busca (palavras indexadas e quantas faixas as usam): base da correção de digitação
CREATE VIRTUAL TABLE track_fts_vocab USING fts5vocab(track_fts, 'row');
