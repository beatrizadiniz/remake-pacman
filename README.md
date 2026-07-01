# Neo-Pac // Cyberpunk Maze Action

Um jogo arcade estilo Pac-Man reimaginado com uma temática cyberpunk neon vibrante, efeitos sonoros dinâmicos e mecânicas de aceleração.

## 🚀 Como Jogar

Você pode abrir o jogo diretamente pelo arquivo [index.html](index.html) no seu navegador, ou rodar utilizando um servidor local (como a extensão Live Server do VS Code ou através do Python/Node) para garantir o carregamento correto de recursos de áudio e segurança de scripts.

### Controles
- **Desktop**: Use `WASD` ou as setas direcionais. Fazer curvas antecipadamente (curvas prévias) confere bônus de velocidade.
- **Mobile/Touch**: Deslize o dedo na tela (swipe) na direção desejada antes da curva.

---

## 🛠️ DevOps e Versionamento

Este projeto está configurado seguindo as melhores práticas de versionamento limpo e seguro.

### Sincronizar com o GitHub
Para conectar este repositório local ao repositório remoto do GitHub, utilize os seguintes comandos no seu terminal:

```bash
# Vincular ao repositório remoto
git remote add origin https://github.com/beatrizadiniz/remake-pacman.git

# Renomear a branch padrão para 'main'
git branch -M main

# Enviar os commits para o GitHub
git push -u origin main
```

---

## 🔒 Segurança de Credenciais
O projeto foi auditado e não contém segredos expostos. Caso venha a adicionar integrações ou backends, utilize um arquivo `.env` local baseando-se no modelo [.env.example](.env.example).
