/**
 * ==========================================================================
 * NEO-PAC // SISTEMA DE ÁUDIO DINÂMICO (WEB AUDIO API)
 * ==========================================================================
 * Este arquivo gera música Synthwave/Darksynth e efeitos sonoros neon
 * em tempo real por meio de osciladores, ruído e envelopes matemáticos.
 */

class SoundSystem {
    constructor() {
        this.ctx = null;
        this.masterGain = null;
        this.synthGain = null;
        this.sfxGain = null;
        this.initialized = false;

        // Parâmetros do Sequenciador de Música
        this.isPlaying = false;
        this.tempo = 125; // Batimentos por minuto (BPM) base
        this.currentStep = 0;
        this.nextNoteTime = 0.0;
        this.lookahead = 25.0; // Milissegundos de antecipação
        this.scheduleAheadTime = 0.1; // Segundos a agendar
        this.schedulerIntervalId = null;

        // Notas do Baixo Synthwave (Linha clássica em D menor natural)
        // D2 = 73.42Hz, F2 = 87.31Hz, C2 = 65.41Hz, G2 = 98.00Hz, A2 = 110.00Hz, Bb2 = 116.54Hz
        this.bassSequence = [
            73.42, 73.42, 73.42, 73.42, // D2
            87.31, 87.31, 87.31, 87.31, // F2
            65.41, 65.41, 65.41, 65.41, // C2
            98.00, 98.00, 110.00, 116.54 // G2 -> A2 -> Bb2
        ];
        
        // Sequência de Bateria (1: Kick, 2: Snare, 0: Vazio)
        this.drumSequence = [
            1, 0, 2, 0, 1, 0, 2, 0,
            1, 0, 2, 0, 1, 1, 2, 0
        ];

        // Melodia espacial neon
        this.leadSequence = [
            293.66, 0, 349.23, 0, 440.00, 0, 392.00, 349.23, // D4, F4, A4, G4, F4
            293.66, 0, 349.23, 0, 523.25, 0, 440.00, 0,      // D4, F4, C5, A4
            329.63, 0, 392.00, 0, 493.88, 0, 440.00, 392.00, // E4, G4, B4, A4, G4
            392.00, 0, 440.00, 0, 466.16, 0, 587.33, 0       // G4, A4, Bb4, D5
        ];
        
        this.dangerLevel = 0; // 0 a 1 (controla o andamento e o tom)
        this.frenzyActive = false;
        
        // Referências a osciladores ativos para efeitos contínuos
        this.activeGlitchNode = null;
        this.activeGlitchGain = null;
    }

    /**
     * Inicializa o Contexto de Áudio (chamado após clique do usuário)
     */
    init() {
        if (this.initialized) return;

        try {
            const AudioContextClass = window.AudioContext || window.webkitAudioContext;
            this.ctx = new AudioContextClass();
            
            // Gain Master
            this.masterGain = this.ctx.createGain();
            this.masterGain.gain.setValueAtTime(0.6, this.ctx.currentTime);
            this.masterGain.connect(this.ctx.destination);

            // Sub-canais de Ganho para evitar clipping
            this.synthGain = this.ctx.createGain();
            this.synthGain.gain.setValueAtTime(0.35, this.ctx.currentTime);
            this.synthGain.connect(this.masterGain);

            this.sfxGain = this.ctx.createGain();
            this.sfxGain.gain.setValueAtTime(0.65, this.ctx.currentTime);
            this.sfxGain.connect(this.masterGain);

            this.initialized = true;
            this.startMusic();
            console.log("Subsistema de áudio conectado com sucesso.");
        } catch (e) {
            console.error("Falha ao inicializar Web Audio API:", e);
        }
    }

    /**
     * Define o nível de perigo para acelerar a trilha sonora
     * @param {number} val - Nível de perigo (0 a 1)
     */
    setDangerLevel(val) {
        this.dangerLevel = Math.max(0, Math.min(1, val));
        this.updateMusicTempo();
    }

    /**
     * Ativa/Desativa o modo Frenesi de música
     * @param {boolean} active 
     */
    setFrenzy(active) {
        this.frenzyActive = active;
        this.updateMusicTempo();
    }

    updateMusicTempo() {
        // Velocidade base 125, acelera até 165 em perigo máximo e 180 no Frenesi
        if (this.frenzyActive) {
            this.tempo = 175;
        } else {
            this.tempo = 125 + (this.dangerLevel * 40);
        }
    }

    /**
     * Agenda a reprodução da bateria, baixo e melodia
     */
    scheduler() {
        while (this.nextNoteTime < this.ctx.currentTime + this.scheduleAheadTime) {
            this.scheduleNextNotes(this.currentStep, this.nextNoteTime);
            this.advanceStep();
        }
    }

    advanceStep() {
        const secondsPerBeat = 60.0 / this.tempo;
        // Cada passo é uma colcheia (1/2 de batida)
        this.nextNoteTime += 0.25 * secondsPerBeat; 
        this.currentStep = (this.currentStep + 1) % 32;
    }

    scheduleNextNotes(step, time) {
        // 1. Agendar Linha de Baixo (toca a cada passo em colcheia)
        const bassFreq = this.bassSequence[step % this.bassSequence.length];
        this.playBassNote(bassFreq, time);

        // 2. Agendar Bateria (a cada passo da sequência de bateria)
        const drumType = this.drumSequence[step % this.drumSequence.length];
        if (drumType === 1) {
            this.playKick(time);
        } else if (drumType === 2) {
            this.playSnare(time);
        }

        // 3. Agendar Lead Neon Melódico (toca a cada passo de forma esparsa)
        // Apenas toca melodia se não estiver em frenesi (no frenesi foca no baixo rápido e efeitos)
        if (!this.frenzyActive && step % 2 === 0) {
            const leadFreq = this.leadSequence[(step / 2) % this.leadSequence.length];
            if (leadFreq > 0 && Math.random() > 0.15) { // Alguma variação aleatória
                this.playLeadNote(leadFreq, time);
            }
        }
    }

    /* --- INSTRUMENTOS DE SÍNTESE --- */

    playBassNote(frequency, time) {
        if (!this.initialized || !this.isPlaying) return;

        // Oscilador de onda dente-de-serra para baixo agressivo synthwave
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        const filter = this.ctx.createBiquadFilter();

        osc.type = 'sawtooth';
        // Se perigo alto, sobe o pitch de oitava
        const multiplier = this.dangerLevel > 0.8 ? 2 : 1;
        osc.frequency.setValueAtTime(frequency * multiplier, time);

        // Filtro passa-baixa dinâmico (envelope clássico de filtro de sintetizador)
        filter.type = 'lowpass';
        // Aumenta a frequência de corte do filtro no Frenesi para som mais metálico/brilhante
        const baseCutoff = this.frenzyActive ? 900 : 500;
        filter.frequency.setValueAtTime(baseCutoff, time);
        filter.frequency.exponentialRampToValueAtTime(80, time + 0.15);
        filter.Q.setValueAtTime(6, time);

        // Envelope de Ganho (Pluck rápido de decay curto)
        gain.gain.setValueAtTime(0.01, time);
        gain.gain.exponentialRampToValueAtTime(0.25, time + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.01, time + 0.18);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.synthGain);

        osc.start(time);
        osc.stop(time + 0.2);
    }

    playLeadNote(frequency, time) {
        if (!this.initialized || !this.isPlaying) return;

        // Oscilador triangular (mais suave) com leve distorção harmônica
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(frequency, time);

        // Envelope de ganho com ataque suave
        gain.gain.setValueAtTime(0, time);
        gain.gain.linearRampToValueAtTime(0.12, time + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.001, time + 0.35);

        // Conectar para efeito de Eco simples (Feedback Delay Node simulado)
        const delay = this.ctx.createDelay();
        delay.delayTime.setValueAtTime(0.18, time);
        const delayGain = this.ctx.createGain();
        delayGain.gain.setValueAtTime(0.4, time);

        osc.connect(gain);
        gain.connect(this.synthGain);

        // Envia para o delay
        gain.connect(delay);
        delay.connect(delayGain);
        delayGain.connect(this.synthGain);

        osc.start(time);
        osc.stop(time + 0.4);
    }

    playKick(time) {
        if (!this.initialized || !this.isPlaying) return;

        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'sine';
        // Rampa rápida de pitch descendente (clássico de kick de 808/synth)
        osc.frequency.setValueAtTime(140, time);
        osc.frequency.exponentialRampToValueAtTime(38, time + 0.08);

        // Envelope de volume
        gain.gain.setValueAtTime(0.01, time);
        gain.gain.exponentialRampToValueAtTime(0.65, time + 0.005);
        gain.gain.exponentialRampToValueAtTime(0.001, time + 0.12);

        osc.connect(gain);
        gain.connect(this.synthGain);

        osc.start(time);
        osc.stop(time + 0.15);
    }

    playSnare(time) {
        if (!this.initialized || !this.isPlaying) return;

        // 1. Corpo tonal do tambor
        const osc = this.ctx.createOscillator();
        const oscGain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(180, time);
        osc.frequency.exponentialRampToValueAtTime(100, time + 0.07);
        oscGain.gain.setValueAtTime(0.15, time);
        oscGain.gain.exponentialRampToValueAtTime(0.001, time + 0.08);
        osc.connect(oscGain);
        oscGain.connect(this.synthGain);
        osc.start(time);
        osc.stop(time + 0.1);

        // 2. Ruído da esteira da caixa
        const bufferSize = Math.floor(this.ctx.sampleRate * 0.15); // 150ms
        const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
            data[i] = Math.random() * 2 - 1;
        }

        const noise = this.ctx.createBufferSource();
        noise.buffer = buffer;

        const noiseFilter = this.ctx.createBiquadFilter();
        noiseFilter.type = 'bandpass';
        noiseFilter.frequency.setValueAtTime(1000, time);

        const noiseGain = this.ctx.createGain();
        noiseGain.gain.setValueAtTime(0.18, time);
        noiseGain.gain.exponentialRampToValueAtTime(0.001, time + 0.14);

        noise.connect(noiseFilter);
        noiseFilter.connect(noiseGain);
        noiseGain.connect(this.synthGain);

        noise.start(time);
        noise.stop(time + 0.15);
    }

    /* --- EFEITOS SONOROS (SFX) --- */

    /**
     * Toca o som clássico do Pac-Man adaptado para um tom neon rítmico
     * @param {number} pitchMultiplier - Aumenta conforme come pastilhas seguidas
     */
    playWaka(pitchMultiplier = 1.0) {
        if (!this.initialized) return;

        const time = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        
        osc.type = 'triangle';
        // Frequência modulando rapidamente para simular o waka
        const baseFreq = 260 * pitchMultiplier;
        osc.frequency.setValueAtTime(baseFreq, time);
        osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.5, time + 0.04);
        osc.frequency.exponentialRampToValueAtTime(baseFreq, time + 0.08);

        gain.gain.setValueAtTime(0.01, time);
        gain.gain.exponentialRampToValueAtTime(0.12, time + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, time + 0.08);

        osc.connect(gain);
        gain.connect(this.sfxGain);

        osc.start(time);
        osc.stop(time + 0.09);
    }

    /**
     * Toca som de superpastilha comida (efeito câmera lenta)
     */
    playSuperPellet() {
        if (!this.initialized) return;

        const time = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        
        osc.type = 'sine';
        osc.frequency.setValueAtTime(600, time);
        osc.frequency.exponentialRampToValueAtTime(100, time + 0.5);

        gain.gain.setValueAtTime(0.01, time);
        gain.gain.exponentialRampToValueAtTime(0.4, time + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.001, time + 0.5);

        osc.connect(gain);
        gain.connect(this.sfxGain);

        osc.start(time);
        osc.stop(time + 0.5);
    }

    /**
     * Som ao engolir um fantasma vulnerável (glitch)
     */
    playEatGhost(comboIndex = 1) {
        if (!this.initialized) return;

        const time = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'sawtooth';
        // O tom sobe a cada fantasma engolido na sequência (combo)
        const baseFreq = 300 * Math.pow(1.3, comboIndex);
        osc.frequency.setValueAtTime(baseFreq, time);
        osc.frequency.linearRampToValueAtTime(baseFreq * 2.5, time + 0.25);

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'peaking';
        filter.frequency.setValueAtTime(1000, time);

        gain.gain.setValueAtTime(0.01, time);
        gain.gain.exponentialRampToValueAtTime(0.35, time + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.001, time + 0.28);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.sfxGain);

        osc.start(time);
        osc.stop(time + 0.3);
    }

    /**
     * Ativa o som contínuo dos fantasmas assustados (modo glitch/azul)
     */
    startGlitchLoop() {
        if (!this.initialized || this.activeGlitchNode) return;

        const time = this.ctx.currentTime;
        this.activeGlitchNode = this.ctx.createOscillator();
        this.activeGlitchGain = this.ctx.createGain();

        this.activeGlitchNode.type = 'sine';
        this.activeGlitchNode.frequency.setValueAtTime(330, time);

        // LFO (Oscilador de Baixa Frequência) para modular a frequência do glitch
        const lfo = this.ctx.createOscillator();
        const lfoGain = this.ctx.createGain();
        lfo.type = 'sawtooth';
        lfo.frequency.setValueAtTime(8, time); // 8 Hz de vibração
        lfoGain.gain.setValueAtTime(150, time); // Varia +/- 150 Hz

        lfo.connect(lfoGain);
        lfoGain.connect(this.activeGlitchNode.frequency);

        this.activeGlitchGain.gain.setValueAtTime(0.08, time);

        this.activeGlitchNode.connect(this.activeGlitchGain);
        this.activeGlitchGain.connect(this.sfxGain);

        lfo.start(time);
        this.activeGlitchNode.start(time);
        
        this.activeGlitchNode.lfo = lfo; // guardar ref para parar depois
    }

    /**
     * Para o som dos fantasmas vulneráveis
     */
    stopGlitchLoop() {
        if (this.activeGlitchNode) {
            try {
                this.activeGlitchNode.stop();
                this.activeGlitchNode.lfo.stop();
            } catch (e) {}
            this.activeGlitchNode = null;
            this.activeGlitchGain = null;
        }
    }

    /**
     * Efeito Riser quando o jogador usa o Dash ou entra em Frenesi
     */
    playDashSFX() {
        if (!this.initialized) return;

        const time = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(150, time);
        osc.frequency.exponentialRampToValueAtTime(1200, time + 0.3);

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'highpass';
        filter.frequency.setValueAtTime(300, time);

        gain.gain.setValueAtTime(0.01, time);
        gain.gain.exponentialRampToValueAtTime(0.2, time + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.001, time + 0.35);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.sfxGain);

        osc.start(time);
        osc.stop(time + 0.35);
    }

    /**
     * Efeito Tape Stop + Morte: O tom da música cai a zero e para tudo
     */
    playDeathAndStop(callback) {
        if (!this.initialized) {
            if (callback) callback();
            return;
        }

        // Parar o agendador de música principal imediatamente
        this.stopMusic(false); // apenas para sem limpar callbacks
        this.stopGlitchLoop();

        const time = this.ctx.currentTime;
        const duration = 0.8;

        // Diminuir o ganho do canal de música de forma exponencial para zero simulando tape stop
        this.synthGain.gain.setValueAtTime(this.synthGain.gain.value, time);
        this.synthGain.gain.linearRampToValueAtTime(0.0001, time + duration);

        // Canal SFX toca o som de explosão de erro
        const osc = this.ctx.createOscillator();
        const noiseGain = this.ctx.createGain();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(200, time);
        osc.frequency.linearRampToValueAtTime(10, time + duration); // Rampa de queda de pitch

        noiseGain.gain.setValueAtTime(0.01, time);
        noiseGain.gain.exponentialRampToValueAtTime(0.45, time + 0.05);
        noiseGain.gain.exponentialRampToValueAtTime(0.001, time + duration);

        osc.connect(noiseGain);
        noiseGain.connect(this.sfxGain);

        osc.start(time);
        osc.stop(time + duration);

        // Agendar restauração do volume do synth e callback
        setTimeout(() => {
            if (this.initialized) {
                this.synthGain.gain.setValueAtTime(0.35, this.ctx.currentTime);
            }
            if (callback) callback();
        }, duration * 1000 + 50);
    }

    /**
     * Inicia a reprodução e o sequenciador da trilha sonora
     */
    startMusic() {
        if (!this.initialized || this.isPlaying) return;
        this.isPlaying = true;
        this.nextNoteTime = this.ctx.currentTime;
        this.currentStep = 0;
        
        // Loop do relógio agendador
        this.schedulerIntervalId = setInterval(() => {
            this.scheduler();
        }, this.lookahead);
    }

    /**
     * Pausa/Para a trilha sonora
     */
    stopMusic(resetTime = true) {
        this.isPlaying = false;
        if (this.schedulerIntervalId) {
            clearInterval(this.schedulerIntervalId);
            this.schedulerIntervalId = null;
        }
        if (resetTime) {
            this.nextNoteTime = 0;
            this.currentStep = 0;
        }
    }
}

// Exporta globalmente para o jogo
const soundSystem = new SoundSystem();
window.soundSystem = soundSystem;
