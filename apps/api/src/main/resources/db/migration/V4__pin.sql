-- Perfis passam a entrar com PIN opcional de 4 dígitos (bcrypt) em vez de senha.
-- Senhas antigas não viram PIN: todo perfil existente fica sem PIN (pin_hash NULL).
ALTER TABLE users ADD COLUMN pin_hash TEXT;
ALTER TABLE users DROP COLUMN password_hash;
