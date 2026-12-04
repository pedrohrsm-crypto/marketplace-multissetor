// F8: compartilhado entre playwright.config.ts e e2e/demo-somente-leitura.spec.ts.
/** Caminho que o servidor em modo demo recebe em DATABASE_PATH e NÃO pode criar. */
export const BANCO_PROIBIDO_DEMO = './data/demo-nao-deve-existir.db';
