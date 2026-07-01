/**
 * ==========================================================================
 * NEO-PAC // LÓGICA PRINCIPAL DO MOTOR DE JOGO (60 FPS CANVAS)
 * ==========================================================================
 */

// Configurações Globais do Jogo
const TILE_SIZE = 40;
const MAP_COLS = 19;
const MAP_ROWS = 19;

// Layouts dos Labirintos para cada Mundo
// Legenda da matriz:
// 1 = Parede
// 0 = Caminho com Pastilha Normal
// 2 = Caminho com Superpastilha (Modo Predador)
// 3 = Caminho Vazio (sem pastilha)
// 4 = Casa dos Fantasmas (entrada livre para fantasmas, jogadores bloqueados pela barreira superior)
// 5 = Teletransporte Lateral (esquerda <-> direita)
// 6 = Esteira Aceleradora Direita (Mundo 4)
// 7 = Esteira Aceleradora Esquerda (Mundo 4)
// 8 = Porta Laser Temporizada (Mundo 2)
// 9 = Bloco Glitch Mutante (Mundo 3)

const BASE_MAP = [
    [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
    [1,2,0,0,0,0,0,0,0,1,0,0,0,0,0,0,0,2,1],
    [1,0,1,1,0,1,1,1,0,1,0,1,1,1,0,1,1,0,1],
    [1,0,1,1,0,1,1,1,0,1,0,1,1,1,0,1,1,0,1],
    [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
    [1,0,1,1,0,1,0,1,1,1,1,1,0,1,0,1,1,0,1],
    [1,0,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0,0,1],
    [1,1,1,1,0,1,1,1,3,1,3,1,1,1,0,1,1,1,1],
    [3,3,3,1,0,1,3,3,3,3,3,3,3,1,0,1,3,3,3],
    [1,1,1,1,0,1,3,1,1,4,1,1,3,1,0,1,1,1,1],
    [5,3,3,3,0,3,3,1,4,4,4,1,3,3,0,3,3,3,5],
    [1,1,1,1,0,1,3,1,1,1,1,1,3,1,0,1,1,1,1],
    [3,3,3,1,0,1,3,3,3,3,3,3,3,1,0,1,3,3,3],
    [1,1,1,1,0,1,0,1,1,1,1,1,0,1,0,1,1,1,1],
    [1,0,0,0,0,0,0,0,0,1,0,0,0,0,0,0,0,0,1],
    [1,0,1,1,0,1,1,1,0,1,0,1,1,1,0,1,1,0,1],
    [1,2,0,1,0,0,0,0,0,3,0,0,0,0,0,1,0,2,1],
    [1,1,0,1,0,1,0,1,1,1,1,1,0,1,0,1,0,1,1],
    [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]
];

// Direções em coordenadas de matriz (dx, dy)
const DIR_UP = { x: 0, y: -1, name: 'UP' };
const DIR_DOWN = { x: 0, y: 1, name: 'DOWN' };
const DIR_LEFT = { x: -1, y: 0, name: 'LEFT' };
const DIR_RIGHT = { x: 1, y: 0, name: 'RIGHT' };
const DIR_NONE = { x: 0, y: 0, name: 'NONE' };

// Estado do Jogo
const STATE_MENU = 0;
const STATE_PLAYING = 1;
const STATE_PAUSED = 2;
const STATE_GAMEOVER = 3;
const STATE_VICTORY = 4;

class Game {
    constructor() {
        this.canvas = document.getElementById('game-canvas');
        this.ctx = this.canvas.getContext('2d');
        this.state = STATE_MENU;
        
        // Elementos DOM da HUD
        this.scoreValEl = document.getElementById('score-val');
        this.worldValEl = document.getElementById('world-val');
        this.frenzyFillEl = document.getElementById('frenzy-bar-fill');
        this.livesContainerEl = document.getElementById('lives-container');
        this.finalScoreEl = document.getElementById('final-score');
        this.finalWorldEl = document.getElementById('final-world');
        this.victoryScoreEl = document.getElementById('victory-score');

        // Telas de Overlays
        this.menuScreen = document.getElementById('screen-menu');
        this.pauseScreen = document.getElementById('screen-pause');
        this.gameoverScreen = document.getElementById('screen-gameover');
        this.victoryScreen = document.getElementById('screen-victory');
        this.hudHeader = document.getElementById('game-hud');

        // Variáveis de Jogabilidade
        this.score = 0;
        this.lives = 3;
        this.world = 1; // Mundo 1 a 4
        this.map = [];
        this.fontFamily = "'Rajdhani', 'Orbitron', sans-serif";
        
        // Câmera e Efeitos Visuais
        this.shakeTime = 0;
        this.shakeIntensity = 0;
        this.flashTime = 0;
        this.timeScale = 1.0; // Usado para Câmera Lenta
        this.timeScaleTimer = 0;

        // Entradas
        this.inputDirection = DIR_NONE;
        this.bufferedDirection = DIR_NONE;
        
        // Swipe Controls
        this.touchStartX = 0;
        this.touchStartY = 0;
        this.swipeThreshold = 30; // pixels mínimos de swipe

        // Inicializar Objetos
        this.player = new Player(this);
        this.ghosts = [];
        this.particles = [];
        this.scorePopups = []; // Textos flutuantes (+200, etc.)

        // Mecânica de Sobrevivência (Fuel/Frenesi)
        this.frenzyMeter = 70; // Começa em 70%
        this.frenzyActive = false;
        this.frenzyTimer = 0;
        this.comboCount = 0;
        this.pelletsRemaining = 0;

        // Elementos Específicos dos Mundos
        this.laserState = true; // true = fechado, false = aberto (Mundo 2)
        this.worldTimer = 0;
        this.glitchBlocksActive = true; // Mundo 3
        this.conveyorPulse = 0; // Animação de setas do Mundo 4

        // Configuração dos Eventos
        this.setupInput();
        this.setupButtons();
        
        // Carrega o Mundo 1 para visualização no fundo do menu (evita erro de array indefinido)
        this.loadWorld(1);

        // Loop Físico/Render
        this.lastTime = 0;
        requestAnimationFrame((t) => this.loop(t));
    }

    setupButtons() {
        document.getElementById('btn-start').addEventListener('click', () => {
            soundSystem.init();
            this.startGame();
        });
        document.getElementById('btn-resume').addEventListener('click', () => {
            this.togglePause();
        });
        document.getElementById('btn-restart').addEventListener('click', () => {
            soundSystem.init();
            this.resetGame();
        });
        document.getElementById('btn-restart-victory').addEventListener('click', () => {
            soundSystem.init();
            this.resetGame();
        });
        document.getElementById('btn-pause-hud').addEventListener('click', () => {
            this.togglePause();
        });
    }

    setupInput() {
        window.addEventListener('keydown', (e) => {
            if (this.state !== STATE_PLAYING) {
                if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
                    if (this.state === STATE_PAUSED) this.togglePause();
                }
                return;
            }

            switch(e.key) {
                case 'ArrowUp':
                case 'w':
                case 'W':
                    this.bufferedDirection = DIR_UP;
                    break;
                case 'ArrowDown':
                case 's':
                case 'S':
                    this.bufferedDirection = DIR_DOWN;
                    break;
                case 'ArrowLeft':
                case 'a':
                case 'A':
                    this.bufferedDirection = DIR_LEFT;
                    break;
                case 'ArrowRight':
                case 'd':
                case 'D':
                    this.bufferedDirection = DIR_RIGHT;
                    break;
                case 'p':
                case 'P':
                case 'Escape':
                    this.togglePause();
                    break;
            }
        });

        // Swipe Mobile
        this.canvas.addEventListener('touchstart', (e) => {
            if (this.state !== STATE_PLAYING) return;
            const touch = e.touches[0];
            this.touchStartX = touch.clientX;
            this.touchStartY = touch.clientY;
            e.preventDefault();
        }, { passive: false });

        this.canvas.addEventListener('touchmove', (e) => {
            e.preventDefault();
        }, { passive: false });

        this.canvas.addEventListener('touchend', (e) => {
            if (this.state !== STATE_PLAYING) return;
            const touch = e.changedTouches[0];
            const dx = touch.clientX - this.touchStartX;
            const dy = touch.clientY - this.touchStartY;

            if (Math.abs(dx) > this.swipeThreshold || Math.abs(dy) > this.swipeThreshold) {
                if (Math.abs(dx) > Math.abs(dy)) {
                    this.bufferedDirection = (dx > 0) ? DIR_RIGHT : DIR_LEFT;
                } else {
                    this.bufferedDirection = (dy > 0) ? DIR_DOWN : DIR_UP;
                }
            }
            e.preventDefault();
        }, { passive: false });
    }

    startGame() {
        this.score = 0;
        this.lives = 3;
        this.world = 1;
        this.frenzyMeter = 70;
        this.frenzyActive = false;
        
        this.loadWorld(1);
        
        this.state = STATE_PLAYING;
        this.hideAllScreens();
        this.hudHeader.classList.remove('hidden');
        this.updateHUD();
    }

    resetGame() {
        this.startGame();
    }

    loadWorld(worldNum) {
        this.world = worldNum;
        this.map = JSON.parse(JSON.stringify(BASE_MAP)); // Clone do mapa base
        
        // Configuração de elementos específicos dos mundos no mapa
        if (worldNum === 2) {
            this.map[2][4] = 8;
            this.map[2][14] = 8;
            this.map[16][4] = 8;
            this.map[16][14] = 8;
        } else if (worldNum === 3) {
            this.map[4][4] = 9;
            this.map[4][14] = 9;
            this.map[14][4] = 9;
            this.map[14][14] = 9;
        } else if (worldNum === 4) {
            this.map[4][2] = 6;
            this.map[4][3] = 6;
            this.map[4][15] = 7;
            this.map[4][16] = 7;
            this.map[14][2] = 6;
            this.map[14][3] = 6;
            this.map[14][15] = 7;
            this.map[14][16] = 7;
        }

        // Conta pastilhas
        this.pelletsRemaining = 0;
        for (let r = 0; r < MAP_ROWS; r++) {
            for (let c = 0; c < MAP_COLS; c++) {
                if (this.map[r][c] === 0 || this.map[r][c] === 2) {
                    this.pelletsRemaining++;
                }
            }
        }

        this.player.reset();
        
        this.ghosts = [
            new Ghost(this, 9, 8, '#ff003c', 'RED'),
            new Ghost(this, 8, 10, '#ff80c0', 'PINK'),
            new Ghost(this, 9, 10, '#00f0ff', 'CYAN'),
            new Ghost(this, 10, 10, '#ffaa00', 'ORANGE')
        ];

        this.particles = [];
        this.scorePopups = [];
        this.bufferedDirection = DIR_NONE;
        
        soundSystem.setFrenzy(false);
        soundSystem.setDangerLevel(0);
        soundSystem.stopGlitchLoop();

        this.worldTimer = 0;
        this.updateHUD();
    }

    togglePause() {
        if (this.state === STATE_PLAYING) {
            this.state = STATE_PAUSED;
            this.pauseScreen.classList.remove('hidden');
            soundSystem.stopMusic(false);
        } else if (this.state === STATE_PAUSED) {
            this.state = STATE_PLAYING;
            this.pauseScreen.classList.add('hidden');
            soundSystem.startMusic();
        }
    }

    handlePlayerDeath() {
        this.lives--;
        this.updateHUD();
        this.triggerShake(12, 500);
        this.triggerFlash(0.2);

        this.state = STATE_PAUSED;
        
        soundSystem.playDeathAndStop(() => {
            if (this.lives <= 0) {
                this.gameOver();
            } else {
                this.player.reset();
                this.ghosts.forEach(g => g.reset());
                this.bufferedDirection = DIR_NONE;
                this.frenzyMeter = Math.max(30, this.frenzyMeter - 20);
                this.state = STATE_PLAYING;
                soundSystem.startMusic();
            }
        });
    }

    gameOver() {
        this.state = STATE_GAMEOVER;
        this.finalScoreEl.innerText = this.score;
        this.finalWorldEl.innerText = this.getWorldName(this.world);
        this.gameoverScreen.classList.remove('hidden');
        this.hudHeader.classList.add('hidden');
    }

    victory() {
        this.state = STATE_VICTORY;
        this.victoryScoreEl.innerText = this.score;
        this.victoryScreen.classList.remove('hidden');
        this.hudHeader.classList.add('hidden');
        soundSystem.stopMusic();
    }

    nextLevel() {
        this.triggerFlash(0.4);
        this.triggerShake(10, 400);

        if (this.world >= 4) {
            this.victory();
        } else {
            this.loadWorld(this.world + 1);
        }
    }

    triggerShake(intensity, durationMs) {
        this.shakeIntensity = intensity;
        this.shakeTime = durationMs;
    }

    triggerFlash(durationSec) {
        this.flashTime = durationSec;
    }

    updateHUD() {
        this.scoreValEl.innerText = String(this.score).padStart(6, '0');
        this.worldValEl.innerText = `${this.world}: ${this.getWorldName(this.world)}`;
        
        this.frenzyFillEl.style.width = `${this.frenzyMeter}%`;
        if (this.frenzyActive) {
            this.frenzyFillEl.style.background = 'linear-gradient(90deg, #ff0055, #fffb00)';
            this.frenzyFillEl.style.boxShadow = '0 0 10px #ff0055';
        } else if (this.frenzyMeter <= 0) {
            this.frenzyFillEl.style.background = '#ff003c';
            this.frenzyFillEl.style.boxShadow = '0 0 10px #ff003c';
        } else {
            this.frenzyFillEl.style.background = 'linear-gradient(90deg, #39ff14, #00f0ff)';
            this.frenzyFillEl.style.boxShadow = '0 0 8px #39ff14';
        }

        this.livesContainerEl.innerHTML = '';
        for (let i = 0; i < this.lives; i++) {
            const ind = document.createElement('div');
            ind.className = 'live-indicator';
            this.livesContainerEl.appendChild(ind);
        }
    }

    getWorldName(num) {
        switch(num) {
            case 1: return 'NEON GRID';
            case 2: return 'CYBER CITY';
            case 3: return 'GLITCH MAIN';
            case 4: return 'VAPOR SUNSET';
            default: return 'SYSTEM';
        }
    }

    hideAllScreens() {
        this.menuScreen.classList.add('hidden');
        this.pauseScreen.classList.add('hidden');
        this.gameoverScreen.classList.add('hidden');
        this.victoryScreen.classList.add('hidden');
    }

    loop(timestamp) {
        if (!this.lastTime) this.lastTime = timestamp;
        let dt = (timestamp - this.lastTime) / 1000;
        this.lastTime = timestamp;

        if (dt > 0.1) dt = 0.1;

        // Câmera Lenta
        if (this.timeScaleTimer > 0) {
            this.timeScaleTimer -= dt * 1000;
            this.timeScale = 0.25;
            if (this.timeScaleTimer <= 0) {
                this.timeScale = 1.0;
            }
        }

        this.update(dt * this.timeScale);
        this.render();

        requestAnimationFrame((t) => this.loop(t));
    }

    update(dt) {
        if (this.state !== STATE_PLAYING) return;

        this.worldTimer += dt;
        
        // Lógica de mundos
        if (this.world === 2) {
            const nextLaser = (Math.floor(this.worldTimer / 4.0) % 2 === 0);
            if (this.laserState !== nextLaser) {
                this.laserState = nextLaser;
                this.triggerShake(1.5, 200);
            }
        } else if (this.world === 3) {
            this.glitchBlocksActive = (Math.floor(this.worldTimer / 6.0) % 2 === 0);
        } else if (this.world === 4) {
            this.conveyorPulse = (this.worldTimer * 6) % 1;
        }

        // Medidor de Frenesi
        if (this.frenzyActive) {
            this.frenzyTimer -= dt * 1000;
            this.frenzyMeter = (this.frenzyTimer / 6000) * 100;
            if (this.frenzyTimer <= 0) {
                this.frenzyActive = false;
                this.frenzyMeter = 50;
                soundSystem.setFrenzy(false);
            }
            this.updateHUD();
        } else {
            const drainRate = 6.0;
            this.frenzyMeter = Math.max(0, this.frenzyMeter - drainRate * dt);
            this.updateHUD();
            
            if (this.frenzyMeter <= 0) {
                soundSystem.setDangerLevel(0.9);
            } else {
                let minDist = 999;
                this.ghosts.forEach(g => {
                    if (g.state !== 'EATEN') {
                        const d = this.dist(this.player.x, this.player.y, g.x, g.y);
                        if (d < minDist) minDist = d;
                    }
                });
                const danger = Math.max(0, 1 - (minDist / (TILE_SIZE * 4)));
                soundSystem.setDangerLevel(danger * 0.7);
            }
        }

        this.player.update(dt);

        let allGhostsFrightened = true;
        this.ghosts.forEach(ghost => {
            ghost.update(dt);
            if (ghost.state !== 'FRIGHTENED') {
                allGhostsFrightened = false;
            }
        });

        if (allGhostsFrightened && this.ghosts.some(g => g.state === 'FRIGHTENED')) {
            soundSystem.startGlitchLoop();
        } else {
            soundSystem.stopGlitchLoop();
        }

        // Partículas
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];
            p.update(dt);
            if (p.life <= 0) this.particles.splice(i, 1);
        }

        // Textos flutuantes
        for (let i = this.scorePopups.length - 1; i >= 0; i--) {
            const pop = this.scorePopups[i];
            pop.life -= dt;
            pop.y -= 30 * dt;
            if (pop.life <= 0) this.scorePopups.splice(i, 1);
        }

        if (this.shakeTime > 0) this.shakeTime -= dt * 1000;
        if (this.flashTime > 0) this.flashTime -= dt;

        if (this.pelletsRemaining <= 0) {
            this.nextLevel();
        }
    }

    render() {
        this.ctx.save();
        
        if (this.shakeTime > 0) {
            const dx = (Math.random() - 0.5) * this.shakeIntensity;
            const dy = (Math.random() - 0.5) * this.shakeIntensity;
            this.ctx.translate(dx, dy);
        }

        // Rastro de luz (motion blur)
        this.ctx.fillStyle = 'rgba(0, 0, 3, 0.22)';
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

        this.renderMaze();

        this.particles.forEach(p => p.draw(this.ctx));
        this.player.draw(this.ctx);
        this.ghosts.forEach(g => g.draw(this.ctx));
        this.renderScorePopups();
        this.renderRadar();

        this.ctx.restore();

        if (this.flashTime > 0) {
            this.ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.8, this.flashTime * 2)})`;
            this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
        }
    }

    renderMaze() {
        if (!this.map || this.map.length === 0) return;

        let wallStroke = '#00f0ff';
        let wallShadow = '#00f0ff';

        if (this.world === 1) {
            wallStroke = '#00f0ff';
            wallShadow = 'rgba(0, 240, 255, 0.4)';
        } else if (this.world === 2) {
            wallStroke = '#39ff14';
            wallShadow = 'rgba(57, 255, 20, 0.4)';
        } else if (this.world === 3) {
            wallStroke = '#bd00ff';
            wallShadow = 'rgba(189, 0, 255, 0.4)';
        } else if (this.world === 4) {
            wallStroke = '#ffaa00';
            wallShadow = 'rgba(255, 170, 0, 0.4)';
        }

        // Desenhar pastilhas e elementos interativos do mapa
        for (let r = 0; r < MAP_ROWS; r++) {
            if (!this.map[r]) continue;
            for (let c = 0; c < MAP_COLS; c++) {
                const x = c * TILE_SIZE;
                const y = r * TILE_SIZE;
                const tile = this.map[r][c];

                if (tile === 0) {
                    this.ctx.fillStyle = (this.world === 4) ? '#ffd500' : '#ff0055';
                    this.ctx.beginPath();
                    this.ctx.arc(x + TILE_SIZE/2, y + TILE_SIZE/2, 4, 0, Math.PI * 2);
                    this.ctx.fill();
                } else if (tile === 2) {
                    this.ctx.shadowBlur = 10;
                    this.ctx.shadowColor = '#00f0ff';
                    this.ctx.fillStyle = '#00f0ff';
                    this.ctx.beginPath();
                    this.ctx.arc(x + TILE_SIZE/2, y + TILE_SIZE/2, 8, 0, Math.PI * 2);
                    this.ctx.fill();
                    this.ctx.shadowBlur = 0;
                } else if (tile === 6 || tile === 7) {
                    this.renderConveyor(x, y, tile === 6);
                } else if (tile === 8) {
                    this.renderLaserGate(x, y);
                } else if (tile === 9) {
                    this.renderGlitchBlock(x, y);
                }
            }
        }

        // Paredes Neon
        this.ctx.save();
        this.ctx.strokeStyle = wallStroke;
        this.ctx.lineWidth = 4;
        this.ctx.shadowBlur = 12;
        this.ctx.shadowColor = wallShadow;

        for (let r = 0; r < MAP_ROWS; r++) {
            if (!this.map[r]) continue;
            for (let c = 0; c < MAP_COLS; c++) {
                const x = c * TILE_SIZE;
                const y = r * TILE_SIZE;
                const tile = this.map[r][c];

                if (tile === 1 || (tile === 9 && this.glitchBlocksActive)) {
                    this.ctx.strokeRect(x + 2, y + 2, TILE_SIZE - 4, TILE_SIZE - 4);
                }
            }
        }
        
        // Barreira da casa dos fantasmas
        this.ctx.strokeStyle = 'rgba(255, 0, 119, 0.8)';
        this.ctx.shadowColor = '#ff0077';
        this.ctx.lineWidth = 3;
        this.ctx.beginPath();
        this.ctx.moveTo(9 * TILE_SIZE, 9 * TILE_SIZE);
        this.ctx.lineTo(10 * TILE_SIZE, 9 * TILE_SIZE);
        this.ctx.stroke();

        this.ctx.restore();
    }

    renderConveyor(x, y, isRight) {
        this.ctx.fillStyle = 'rgba(255, 170, 0, 0.08)';
        this.ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
        
        this.ctx.save();
        this.ctx.strokeStyle = 'rgba(255, 170, 0, 0.4)';
        this.ctx.lineWidth = 2;
        
        const offset = this.conveyorPulse * TILE_SIZE;
        const arrowY = y + TILE_SIZE/2;
        
        if (isRight) {
            const startX = x + offset - TILE_SIZE;
            for (let dx = 0; dx <= TILE_SIZE * 2; dx += 15) {
                const ax = startX + dx;
                if (ax >= x && ax <= x + TILE_SIZE) {
                    this.ctx.beginPath();
                    this.ctx.moveTo(ax - 4, arrowY - 4);
                    this.ctx.lineTo(ax, arrowY);
                    this.ctx.lineTo(ax - 4, arrowY + 4);
                    this.ctx.stroke();
                }
            }
        } else {
            const startX = x - offset + TILE_SIZE * 2;
            for (let dx = 0; dx <= TILE_SIZE * 2; dx += 15) {
                const ax = startX - dx;
                if (ax >= x && ax <= x + TILE_SIZE) {
                    this.ctx.beginPath();
                    this.ctx.moveTo(ax + 4, arrowY - 4);
                    this.ctx.lineTo(ax, arrowY);
                    this.ctx.lineTo(ax + 4, arrowY + 4);
                    this.ctx.stroke();
                }
            }
        }
        this.ctx.restore();
    }

    renderLaserGate(x, y) {
        this.ctx.save();
        if (this.laserState) {
            this.ctx.fillStyle = 'rgba(255, 0, 60, 0.1)';
            this.ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
            
            this.ctx.strokeStyle = '#ff003c';
            this.ctx.shadowBlur = 10;
            this.ctx.shadowColor = '#ff003c';
            this.ctx.lineWidth = 3;
            
            this.ctx.beginPath();
            this.ctx.moveTo(x, y + TILE_SIZE/2);
            this.ctx.lineTo(x + TILE_SIZE, y + TILE_SIZE/2);
            this.ctx.stroke();
        } else {
            this.ctx.strokeStyle = 'rgba(255, 0, 60, 0.18)';
            this.ctx.lineWidth = 1;
            this.ctx.beginPath();
            this.ctx.moveTo(x, y + TILE_SIZE/2);
            this.ctx.lineTo(x + TILE_SIZE, y + TILE_SIZE/2);
            this.ctx.stroke();
        }
        this.ctx.restore();
    }

    renderGlitchBlock(x, y) {
        if (!this.glitchBlocksActive) {
            this.ctx.strokeStyle = 'rgba(189, 0, 255, 0.15)';
            this.ctx.setLineDash([4, 4]);
            this.ctx.strokeRect(x + 4, y + 4, TILE_SIZE - 8, TILE_SIZE - 8);
            this.ctx.setLineDash([]);
            return;
        }

        this.ctx.save();
        this.ctx.fillStyle = 'rgba(189, 0, 255, 0.08)';
        this.ctx.fillRect(x + 2, y + 2, TILE_SIZE - 4, TILE_SIZE - 4);
        
        if (Math.random() > 0.85) {
            this.ctx.fillStyle = '#00f0ff';
            this.ctx.fillRect(x + Math.random()*20, y + Math.random()*30, Math.random()*20, 2);
        }
        this.ctx.restore();
    }

    renderScorePopups() {
        this.ctx.save();
        this.ctx.font = `bold 14px ${this.fontFamily}`;
        this.ctx.textAlign = 'center';
        
        this.scorePopups.forEach(pop => {
            this.ctx.fillStyle = `rgba(0, 240, 255, ${pop.life})`;
            this.ctx.fillText(pop.text, pop.x, pop.y);
        });
        
        this.ctx.restore();
    }

    renderRadar() {
        const borderMargin = 20;
        const pX = this.player.x;
        const pY = this.player.y;

        this.ctx.save();
        this.ghosts.forEach(g => {
            if (g.state === 'EATEN' || g.state === 'FRIGHTENED') return;

            const dx = g.x - pX;
            const dy = g.y - pY;
            const dist = Math.sqrt(dx*dx + dy*dy);

            if (dist > TILE_SIZE * 5) {
                const angle = Math.atan2(dy, dx);
                
                let rx = this.canvas.width/2 + Math.cos(angle) * (this.canvas.width/2 - borderMargin);
                let ry = this.canvas.height/2 + Math.sin(angle) * (this.canvas.height/2 - borderMargin);
                
                this.ctx.save();
                this.ctx.translate(rx, ry);
                this.ctx.rotate(angle);
                
                this.ctx.shadowBlur = 6;
                this.ctx.shadowColor = g.color;
                this.ctx.fillStyle = g.color;
                
                const blink = Math.sin(this.worldTimer * 12) > 0;
                if (dist < TILE_SIZE * 7 || blink) {
                    this.ctx.beginPath();
                    this.ctx.moveTo(0, 0);
                    this.ctx.lineTo(-10, -5);
                    this.ctx.lineTo(-10, 5);
                    this.ctx.closePath();
                    this.ctx.fill();
                }
                this.ctx.restore();
            }
        });
        this.ctx.restore();
    }

    dist(x1, y1, x2, y2) {
        const dx = x2 - x1;
        const dy = y2 - y1;
        return Math.sqrt(dx*dx + dy*dy);
    }
}

/* ==========================================================================
   CLASSE JOGADOR (NEO-PAC)
   ========================================================================== */
class Player {
    constructor(game) {
        this.game = game;
        this.reset();
    }

    reset() {
        this.x = 9 * TILE_SIZE + TILE_SIZE/2;
        this.y = 14 * TILE_SIZE + TILE_SIZE/2;
        
        this.dir = DIR_NONE;
        this.speed = 0;
        this.minSpeed = 140;
        this.maxSpeed = 240;
        this.acceleration = 120;
        
        this.dashTimer = 0;
        this.radius = 15;
        this.angle = 0;
    }

    update(dt) {
        const currentTileX = Math.floor(this.x / TILE_SIZE);
        const currentTileY = Math.floor(this.y / TILE_SIZE);

        if (this.dashTimer > 0) {
            this.dashTimer -= dt * 1000;
        }

        // Curva Antecipada (Buffer)
        if (this.game.bufferedDirection !== DIR_NONE) {
            if (this.isAtTileCenter() || this.isOppositeDirection(this.game.bufferedDirection)) {
                if (this.canMoveInDirection(currentTileX, currentTileY, this.game.bufferedDirection)) {
                    this.dir = this.game.bufferedDirection;
                    this.game.bufferedDirection = DIR_NONE;
                    
                    if (this.dir.x !== 0) this.y = currentTileY * TILE_SIZE + TILE_SIZE/2;
                    if (this.dir.y !== 0) this.x = currentTileX * TILE_SIZE + TILE_SIZE/2;
                }
            }
        }

        // Calcula velocidade com momento
        let currentMaxSpeed = this.maxSpeed;
        if (this.game.frenzyActive) {
            currentMaxSpeed = this.maxSpeed * 1.35;
        }
        
        if (this.dashTimer > 0) {
            this.speed = this.maxSpeed * 2.8;
        } else {
            if (this.dir !== DIR_NONE) {
                this.speed = Math.min(currentMaxSpeed, this.speed + this.acceleration * dt);
            } else {
                this.speed = 0;
            }
        }

        // Modificadores do Mundo 4 (Esteiras)
        let extraVx = 0;
        let extraVy = 0;
        const currentTile = (this.game.map && this.game.map[currentTileY]) ? this.game.map[currentTileY][currentTileX] : null;
        if (currentTile === 6) {
            extraVx = 100 * dt;
        } else if (currentTile === 7) {
            extraVx = -100 * dt;
        }

        // Movimento físico com colisão baseada no centro do tile
        if (this.dir !== DIR_NONE) {
            const nextX = this.x + this.dir.x * this.speed * dt + extraVx;
            const nextY = this.y + this.dir.y * this.speed * dt + extraVy;

            const pastCenter = this.checkPastTileCenter(this.x, this.y, nextX, nextY);

            if (pastCenter) {
                if (this.canMoveInDirection(currentTileX, currentTileY, this.dir)) {
                    this.x = nextX;
                    this.y = nextY;
                } else {
                    this.x = currentTileX * TILE_SIZE + TILE_SIZE/2;
                    this.y = currentTileY * TILE_SIZE + TILE_SIZE/2;
                    this.dir = DIR_NONE;
                    this.speed = this.minSpeed;
                }
            } else {
                this.x = nextX;
                this.y = nextY;
            }

            this.angle += 12 * dt;
        } else {
            this.x += extraVx;
            this.y += extraVy;
        }

        // Teletransporte
        if (this.x < 0) this.x = MAP_COLS * TILE_SIZE - TILE_SIZE/2;
        if (this.x > MAP_COLS * TILE_SIZE) this.x = TILE_SIZE/2;

        this.checkPelletCollision(currentTileX, currentTileY);
    }

    checkPelletCollision(tx, ty) {
        if (!this.game.map || !this.game.map[ty]) return;
        const tile = this.game.map[ty][tx];
        
        if (tile === 0 || tile === 2) {
            this.game.map[ty][tx] = 3;
            this.game.pelletsRemaining--;
            
            this.spawnPelletParticles(tx * TILE_SIZE + TILE_SIZE/2, ty * TILE_SIZE + TILE_SIZE/2, tile === 2);

            if (tile === 0) {
                const pts = this.game.frenzyActive ? 20 : 10;
                this.game.score += pts;
                
                if (!this.game.frenzyActive) {
                    this.game.frenzyMeter = Math.min(100, this.game.frenzyMeter + 3.5);
                    if (this.game.frenzyMeter >= 100) {
                        this.triggerFrenzy();
                    }
                }
                
                soundSystem.playWaka(1.0 + (this.game.score % 100) / 300);
            } else if (tile === 2) {
                this.game.score += 50;
                this.game.timeScaleTimer = 500;
                this.dashTimer = 400;
                
                this.game.triggerFlash(0.15);
                soundSystem.playSuperPellet();
                soundSystem.playDashSFX();

                this.game.ghosts.forEach(g => {
                    if (g.state !== 'EATEN') {
                        g.enterFrightenedMode();
                    }
                });
                this.game.comboCount = 0;
            }
            this.game.updateHUD();
        }
    }

    triggerFrenzy() {
        this.game.frenzyActive = true;
        this.game.frenzyTimer = 6000;
        this.game.triggerFlash(0.25);
        this.game.triggerShake(5, 300);
        soundSystem.playDashSFX();
        soundSystem.setFrenzy(true);
    }

    isAtTileCenter() {
        const offsetLimit = 6;
        const cx = Math.floor(this.x / TILE_SIZE) * TILE_SIZE + TILE_SIZE/2;
        const cy = Math.floor(this.y / TILE_SIZE) * TILE_SIZE + TILE_SIZE/2;
        return Math.abs(this.x - cx) < offsetLimit && Math.abs(this.y - cy) < offsetLimit;
    }

    isOppositeDirection(newDir) {
        if (this.dir === DIR_NONE) return true;
        return (this.dir.x === -newDir.x && this.dir.y === -newDir.y);
    }

    canMoveInDirection(tx, ty, d) {
        const targetX = tx + d.x;
        const targetY = ty + d.y;

        if (targetX < 0 || targetX >= MAP_COLS || targetY < 0 || targetY >= MAP_ROWS) {
            if (ty === 10 && (targetX === -1 || targetX === MAP_COLS)) return true;
            return false;
        }

        const tileType = (this.game.map && this.game.map[targetY]) ? this.game.map[targetY][targetX] : null;
        if (tileType === null || tileType === undefined) return false;

        if (tileType === 1) return false;
        if (tileType === 8 && this.game.laserState) return false;
        if (tileType === 9 && this.game.glitchBlocksActive) return false;

        if (tileType === 4 && this.game.map[ty] && this.game.map[ty][tx] !== 4) {
            if (d.y === 1 && targetY === 9) return false;
        }

        return true;
    }

    checkPastTileCenter(currX, currY, nextX, nextY) {
        const cx = Math.floor(currX / TILE_SIZE) * TILE_SIZE + TILE_SIZE/2;
        const cy = Math.floor(currY / TILE_SIZE) * TILE_SIZE + TILE_SIZE/2;

        if (this.dir.x > 0) return currX <= cx && nextX >= cx;
        if (this.dir.x < 0) return currX >= cx && nextX <= cx;
        if (this.dir.y > 0) return currY <= cy && nextY >= cy;
        if (this.dir.y < 0) return currY >= cy && nextY <= cy;
        return false;
    }

    spawnPelletParticles(px, py, isSuper) {
        const numParticles = isSuper ? 18 : 6;
        const color = isSuper ? '#00f0ff' : ((this.game.world === 4) ? '#ffd500' : '#ff0055');
        
        for (let i = 0; i < numParticles; i++) {
            this.game.particles.push(new Particle(px, py, color));
        }
    }

    draw(ctx) {
        ctx.save();
        ctx.translate(this.x, this.y);

        ctx.shadowBlur = this.game.frenzyActive ? 22 : 12;
        ctx.shadowColor = this.game.frenzyActive ? '#fffb00' : '#00f0ff';

        const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, this.radius);
        if (this.game.frenzyActive) {
            grad.addColorStop(0, '#ffffff');
            grad.addColorStop(0.3, '#fffb00');
            grad.addColorStop(1, '#ff0055');
        } else {
            grad.addColorStop(0, '#ffffff');
            grad.addColorStop(0.4, '#00f0ff');
            grad.addColorStop(1, '#0055aa');
        }

        ctx.fillStyle = grad;
        ctx.beginPath();
        
        if (this.dir !== DIR_NONE) {
            let rotateAngle = 0;
            if (this.dir.x === 1) rotateAngle = 0;
            if (this.dir.x === -1) rotateAngle = Math.PI;
            if (this.dir.y === 1) rotateAngle = Math.PI/2;
            if (this.dir.y === -1) rotateAngle = -Math.PI/2;
            
            ctx.rotate(rotateAngle);
            
            const biteSize = 0.25 + 0.15 * Math.sin(this.angle * 2.5);
            ctx.arc(0, 0, this.radius, biteSize, Math.PI * 2 - biteSize);
            ctx.lineTo(0, 0);
        } else {
            ctx.arc(0, 0, this.radius, 0, Math.PI * 2);
        }

        ctx.fill();
        ctx.restore();
    }
}

/* ==========================================================================
   CLASSE INIMIGO (FANTASMAS COM I.A. PERSONALIZADA)
   ========================================================================== */
class Ghost {
    constructor(game, gridX, gridY, color, type) {
        this.game = game;
        this.startGridX = gridX;
        this.startGridY = gridY;
        this.color = color;
        this.type = type;
        
        this.reset();
    }

    reset() {
        this.x = this.startGridX * TILE_SIZE + TILE_SIZE/2;
        this.y = this.startGridY * TILE_SIZE + TILE_SIZE/2;
        
        this.dir = DIR_NONE;
        this.state = 'HOUSE';
        this.timer = 0;
        this.speed = 135;
        this.radius = 14;

        this.targetGridX = 9;
        this.targetGridY = 9;
        
        if (this.type === 'RED') {
            this.state = 'SCATTER';
            this.dir = DIR_UP;
            this.timer = 3000;
        } else {
            this.state = 'HOUSE';
            this.timer = 1000 + (this.type === 'PINK' ? 1000 : this.type === 'CYAN' ? 3000 : 5000);
        }
    }

    enterFrightenedMode() {
        if (this.state !== 'EATEN' && this.state !== 'HOUSE') {
            this.state = 'FRIGHTENED';
            this.timer = 7000;
            this.dir = { x: -this.dir.x, y: -this.dir.y };
        }
    }

    checkPastTileCenter(currX, currY, nextX, nextY) {
        const cx = Math.floor(currX / TILE_SIZE) * TILE_SIZE + TILE_SIZE/2;
        const cy = Math.floor(currY / TILE_SIZE) * TILE_SIZE + TILE_SIZE/2;

        if (this.dir.x > 0) return currX <= cx && nextX >= cx;
        if (this.dir.x < 0) return currX >= cx && nextX <= cx;
        if (this.dir.y > 0) return currY <= cy && nextY >= cy;
        if (this.dir.y < 0) return currY >= cy && nextY <= cy;
        return false;
    }

    update(dt) {
        const tx = Math.floor(this.x / TILE_SIZE);
        const ty = Math.floor(this.y / TILE_SIZE);

        this.timer -= dt * 1000;

        let currentSpeed = this.speed;
        
        if (this.state === 'FRIGHTENED') {
            currentSpeed = this.speed * 0.55;
        } else if (this.state === 'EATEN') {
            currentSpeed = this.speed * 3.5;
        } else {
            if (this.game.frenzyMeter <= 0) {
                currentSpeed = this.speed * 1.25;
            } else if (this.game.frenzyActive) {
                currentSpeed = this.speed * 0.8;
            }
        }

        if (this.state === 'HOUSE') {
            if (this.timer <= 0) {
                this.x = 9 * TILE_SIZE + TILE_SIZE/2;
                this.y = 8 * TILE_SIZE + TILE_SIZE/2;
                this.state = 'CHASE';
                this.dir = DIR_LEFT;
            } else {
                this.y = (this.startGridY * TILE_SIZE + TILE_SIZE/2) + Math.sin(Date.now() / 150) * 5;
                return;
            }
        } else if (this.state === 'SCATTER') {
            if (this.timer <= 0) {
                this.state = 'CHASE';
                this.timer = 15000;
            }
            this.setScatterTarget();
        } else if (this.state === 'CHASE') {
            if (this.timer <= 0) {
                this.state = 'SCATTER';
                this.timer = 5000;
            }
            this.setChaseTarget();
        } else if (this.state === 'FRIGHTENED') {
            if (this.timer <= 0) {
                this.state = 'CHASE';
                this.timer = 10000;
            }
        } else if (this.state === 'EATEN') {
            this.targetGridX = 9;
            this.targetGridY = 9;
            if (tx === 9 && ty === 9) {
                this.state = 'HOUSE';
                this.timer = 2000;
            }
        }

        if (this.dir === DIR_NONE) this.dir = DIR_LEFT;

        let extraVx = 0;
        const currentTile = (this.game.map && this.game.map[ty]) ? this.game.map[ty][tx] : null;
        if (currentTile === 6) extraVx = 60 * dt;
        else if (currentTile === 7) extraVx = -60 * dt;

        // Movimento total que ele quer percorrer neste frame
        let moveDist = currentSpeed * dt;
        
        // Centro do tile atual
        const cx = tx * TILE_SIZE + TILE_SIZE / 2;
        const cy = ty * TILE_SIZE + TILE_SIZE / 2;
        
        let passedCenter = false;
        let distToCenter = 0;

        if (this.dir.x > 0) {
            distToCenter = cx - this.x;
            if (distToCenter >= 0 && moveDist > distToCenter) passedCenter = true;
        } else if (this.dir.x < 0) {
            distToCenter = this.x - cx;
            if (distToCenter >= 0 && moveDist > distToCenter) passedCenter = true;
        } else if (this.dir.y > 0) {
            distToCenter = cy - this.y;
            if (distToCenter >= 0 && moveDist > distToCenter) passedCenter = true;
        } else if (this.dir.y < 0) {
            distToCenter = this.y - cy;
            if (distToCenter >= 0 && moveDist > distToCenter) passedCenter = true;
        }

        if (passedCenter) {
            // Consome o movimento até o centro
            const d_restante = moveDist - distToCenter;
            this.x = cx;
            this.y = cy;
            
            // Adota a nova direção
            this.dir = this.chooseNextDirection(tx, ty);
            
            // Aplica o restante na nova direção
            this.x += this.dir.x * d_restante + extraVx;
            this.y += this.dir.y * d_restante;
        } else {
            // Caso contrário, apenas avança normalmente
            this.x += this.dir.x * moveDist + extraVx;
            this.y += this.dir.y * moveDist;
        }

        if (this.x < 0) this.x = MAP_COLS * TILE_SIZE - TILE_SIZE/2;
        if (this.x > MAP_COLS * TILE_SIZE) this.x = TILE_SIZE/2;

        this.checkPlayerCollision();
    }

    setScatterTarget() {
        switch(this.type) {
            case 'RED':
                this.targetGridX = MAP_COLS - 2; this.targetGridY = 1; break;
            case 'PINK':
                this.targetGridX = 1; this.targetGridY = 1; break;
            case 'CYAN':
                this.targetGridX = MAP_COLS - 2; this.targetGridY = MAP_ROWS - 2; break;
            case 'ORANGE':
                this.targetGridX = 1; this.targetGridY = MAP_ROWS - 2; break;
        }
    }

    setChaseTarget() {
        const px = Math.floor(this.game.player.x / TILE_SIZE);
        const py = Math.floor(this.game.player.y / TILE_SIZE);
        const pdir = this.game.player.dir;

        switch(this.type) {
            case 'RED':
                this.targetGridX = px;
                this.targetGridY = py;
                break;
            case 'PINK':
                this.targetGridX = px + pdir.x * 3;
                this.targetGridY = py + pdir.y * 3;
                break;
            case 'CYAN': {
                const redGhost = this.game.ghosts[0];
                const rx = redGhost ? Math.floor(redGhost.x / TILE_SIZE) : 9;
                const ry = redGhost ? Math.floor(redGhost.y / TILE_SIZE) : 8;
                const p2x = px + pdir.x * 2;
                const p2y = py + pdir.y * 2;
                this.targetGridX = p2x + (p2x - rx);
                this.targetGridY = p2y + (p2y - ry);
                break;
            }
            case 'ORANGE': {
                const distTiles = this.game.dist(
                    Math.floor(this.x/TILE_SIZE), Math.floor(this.y/TILE_SIZE), px, py
                );
                if (distTiles > 6) {
                    this.targetGridX = px;
                    this.targetGridY = py;
                } else {
                    this.targetGridX = 1;
                    this.targetGridY = MAP_ROWS - 2;
                }
                break;
            }
        }
    }

    chooseNextDirection(tx, ty) {
        const directions = [DIR_UP, DIR_DOWN, DIR_LEFT, DIR_RIGHT];
        let bestDir = this.dir;
        let minDistance = Infinity;

        if (this.state === 'FRIGHTENED') {
            const validDirs = [];
            directions.forEach(d => {
                if (d.x === -this.dir.x && d.y === -this.dir.y) return;
                if (this.canGhostMove(tx, ty, d)) {
                    validDirs.push(d);
                }
            });
            if (validDirs.length > 0) {
                return validDirs[Math.floor(Math.random() * validDirs.length)];
            }
            return { x: -this.dir.x, y: -this.dir.y };
        }

        directions.forEach(d => {
            if (d.x === -this.dir.x && d.y === -this.dir.y) return;

            if (this.canGhostMove(tx, ty, d)) {
                const nextTx = tx + d.x;
                const nextTy = ty + d.y;
                
                const dx = nextTx - this.targetGridX;
                const dy = nextTy - this.targetGridY;
                const dist = dx*dx + dy*dy;

                if (dist < minDistance) {
                    minDistance = dist;
                    bestDir = d;
                }
            }
        });

        return bestDir;
    }

    canGhostMove(tx, ty, d) {
        const targetX = tx + d.x;
        const targetY = ty + d.y;

        if (targetX < 0 || targetX >= MAP_COLS || targetY < 0 || targetY >= MAP_ROWS) {
            if (ty === 10 && (targetX === -1 || targetX === MAP_COLS)) return true;
            return false;
        }

        const tileType = (this.game.map && this.game.map[targetY]) ? this.game.map[targetY][targetX] : null;
        if (tileType === null || tileType === undefined) return false;

        if (tileType === 1) return false;
        if (tileType === 8 && this.game.laserState) return false;
        if (tileType === 9 && this.game.glitchBlocksActive) return false;

        return true;
    }

    checkPlayerCollision() {
        if (this.state === 'EATEN' || this.game.state !== STATE_PLAYING) return;

        const d = this.game.dist(this.x, this.y, this.game.player.x, this.game.player.y);
        const collisionLimit = this.radius + this.game.player.radius - 4;

        if (d < collisionLimit) {
            if (this.state === 'FRIGHTENED') {
                this.state = 'EATEN';
                this.game.comboCount++;
                const comboPoints = 200 * Math.pow(2, Math.min(3, this.game.comboCount - 1));
                this.game.score += comboPoints;

                soundSystem.playEatGhost(this.game.comboCount);
                this.game.triggerShake(6, 250);
                
                this.game.scorePopups.push({
                    x: this.x,
                    y: this.y - 10,
                    text: `+${comboPoints}`,
                    life: 1.0
                });

                for (let i = 0; i < 20; i++) {
                    this.game.particles.push(new Particle(this.x, this.y, this.color));
                }

                this.game.updateHUD();
            } else {
                this.game.handlePlayerDeath();
            }
        }
    }

    draw(ctx) {
        ctx.save();
        ctx.translate(this.x, this.y);

        let activeColor = this.color;
        let isGlitched = false;

        if (this.state === 'FRIGHTENED') {
            const timeLeft = this.timer;
            const blink = timeLeft < 2000 && Math.floor(timeLeft / 150) % 2 === 0;
            activeColor = blink ? '#ffffff' : '#0077ff';
            isGlitched = true;
        } else if (this.state === 'EATEN') {
            activeColor = 'rgba(0, 240, 255, 0.4)';
        }

        ctx.shadowBlur = 12;
        ctx.shadowColor = activeColor;

        if (this.state !== 'EATEN') {
            ctx.fillStyle = activeColor;
            ctx.beginPath();
            ctx.arc(0, -2, this.radius, Math.PI, 0, false);
            
            const wiggle = Math.sin(Date.now() / 80) * 3;
            ctx.lineTo(this.radius, this.radius - 2);
            ctx.lineTo(this.radius - 6, this.radius - 6 + wiggle);
            ctx.lineTo(0, this.radius - 2);
            ctx.lineTo(-this.radius + 6, this.radius - 6 + wiggle);
            ctx.lineTo(-this.radius, this.radius - 2);
            
            ctx.closePath();
            ctx.fill();
        }

        const dx = this.dir.x * 2;
        const dy = this.dir.y * 2;

        ctx.fillStyle = '#ffffff';
        ctx.shadowBlur = 0;

        if (isGlitched) {
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.strokeRect(-6, -4, 4, 4);
            ctx.strokeRect(2, -4, 4, 4);
        } else {
            ctx.beginPath();
            ctx.arc(-5 + dx, -4 + dy, 4, 0, Math.PI * 2);
            ctx.arc(5 + dx, -4 + dy, 4, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = (this.state === 'EATEN') ? '#00f0ff' : '#000000';
            ctx.beginPath();
            ctx.arc(-5 + dx * 1.5, -4 + dy * 1.5, 1.8, 0, Math.PI * 2);
            ctx.arc(5 + dx * 1.5, -4 + dy * 1.5, 1.8, 0, Math.PI * 2);
            ctx.fill();
        }

        ctx.restore();
    }
}

/* ==========================================================================
   CLASSE PARTÍCULA NEON (EFEITOS DE IMPACTO)
   ========================================================================== */
class Particle {
    constructor(x, y, color) {
        this.x = x;
        this.y = y;
        this.color = color;
        
        const angle = Math.random() * Math.PI * 2;
        const speed = 60 + Math.random() * 120;
        this.vx = Math.cos(angle) * speed;
        this.vy = Math.sin(angle) * speed;

        this.life = 1.0;
        this.decay = 1.8 + Math.random() * 1.5;
        this.size = 2 + Math.random() * 3;
    }

    update(dt) {
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        
        this.vx *= 0.95;
        this.vy *= 0.95;

        this.life -= this.decay * dt;
    }

    draw(ctx) {
        ctx.save();
        ctx.fillStyle = this.color;
        ctx.globalAlpha = Math.max(0, this.life);
        
        ctx.shadowBlur = 8;
        ctx.shadowColor = this.color;
        
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }
}

// Inicializa a instância do jogo quando a página carregar
window.addEventListener('load', () => {
    window.gameEngine = new Game();
});
