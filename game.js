// ==================== GAME CONFIGURATION ====================
const CONFIG = {
    cellSize: 20,
    gridSize: 30,
    baseSpeed: 100,
    speedIncrement: 2,
    colors: {
        snake: '#667eea',
        snakeHead: '#764ba2',
        food: '#f093fb',
        powerups: {
            speed: '#4facfe',
            slow: '#fa709a',
            invincible: '#feca57',
            ghost: '#48dbfb',
            magnet: '#ff6b6b'
        },
        obstacle: '#2d3436',
        grid: '#f0f0f0'
    }
};

// ==================== GAME STATE ====================
let gameState = {
    snake: [],
    direction: { x: 1, y: 0 },
    nextDirection: { x: 1, y: 0 },
    food: null,
    score: 0,
    level: 1,
    gameLoop: null,
    isPaused: false,
    isGameOver: false,
    mode: 'classic',
    powerups: [],
    activePowerups: [],
    obstacles: [],
    particles: [],
    time: 0,
    timeInterval: null,
    settings: {
        difficulty: 'medium',
        gridSize: 30,
        particles: true,
        sound: true
    }
};

// ==================== DOM ELEMENTS ====================
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const scoreElement = document.getElementById('score');
const highScoreElement = document.getElementById('highScore');
const levelElement = document.getElementById('level');
const timeElement = document.getElementById('time');
const timeBox = document.getElementById('timeBox');

// ==================== AUDIO SYSTEM ====================
class AudioSystem {
    constructor() {
        this.audioContext = null;
        this.enabled = true;
    }

    init() {
        if (!this.audioContext) {
            this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
        }
    }

    playTone(frequency, duration, type = 'sine') {
        if (!this.enabled || !gameState.settings.sound) return;

        this.init();
        const oscillator = this.audioContext.createOscillator();
        const gainNode = this.audioContext.createGain();

        oscillator.connect(gainNode);
        gainNode.connect(this.audioContext.destination);

        oscillator.frequency.value = frequency;
        oscillator.type = type;

        gainNode.gain.setValueAtTime(0.3, this.audioContext.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, this.audioContext.currentTime + duration);

        oscillator.start(this.audioContext.currentTime);
        oscillator.stop(this.audioContext.currentTime + duration);
    }

    eat() {
        this.playTone(800, 0.1);
    }

    powerup() {
        this.playTone(1200, 0.15);
    }

    gameOver() {
        this.playTone(200, 0.5, 'sawtooth');
    }

    levelUp() {
        this.playTone(1500, 0.2);
        setTimeout(() => this.playTone(1800, 0.2), 100);
    }
}

const audio = new AudioSystem();

// ==================== PARTICLE SYSTEM ====================
class Particle {
    constructor(x, y, color, velocityX, velocityY) {
        this.x = x;
        this.y = y;
        this.color = color;
        this.velocityX = velocityX;
        this.velocityY = velocityY;
        this.life = 1.0;
        this.size = Math.random() * 4 + 2;
    }

    update() {
        this.x += this.velocityX;
        this.y += this.velocityY;
        this.velocityY += 0.2; // Gravity
        this.life -= 0.02;
    }

    draw(ctx) {
        ctx.save();
        ctx.globalAlpha = this.life;
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    isDead() {
        return this.life <= 0;
    }
}

function createParticles(x, y, color, count = 10) {
    if (!gameState.settings.particles) return;

    for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count;
        const speed = Math.random() * 3 + 2;
        const velocityX = Math.cos(angle) * speed;
        const velocityY = Math.sin(angle) * speed;
        gameState.particles.push(new Particle(x, y, color, velocityX, velocityY));
    }
}

function updateParticles() {
    gameState.particles = gameState.particles.filter(particle => {
        particle.update();
        return !particle.isDead();
    });
}

function drawParticles() {
    gameState.particles.forEach(particle => particle.draw(ctx));
}

// ==================== POWERUP SYSTEM ====================
class Powerup {
    constructor(type, x, y) {
        this.type = type;
        this.x = x;
        this.y = y;
        this.duration = 10000; // 10 seconds
        this.emoji = this.getEmoji();
    }

    getEmoji() {
        const emojis = {
            speed: '⚡',
            slow: '🐌',
            invincible: '🛡️',
            ghost: '👻',
            magnet: '🧲'
        };
        return emojis[this.type] || '⭐';
    }

    apply() {
        const powerup = {
            type: this.type,
            endTime: Date.now() + this.duration,
            emoji: this.emoji
        };

        // Remove existing powerup of same type
        gameState.activePowerups = gameState.activePowerups.filter(p => p.type !== this.type);
        gameState.activePowerups.push(powerup);

        audio.powerup();
        updatePowerupDisplay();
    }
}

function spawnPowerup() {
    if (Math.random() < 0.3 && gameState.powerups.length < 2) {
        const types = ['speed', 'slow', 'invincible', 'ghost', 'magnet'];
        const type = types[Math.floor(Math.random() * types.length)];

        let position;
        do {
            position = {
                x: Math.floor(Math.random() * CONFIG.gridSize),
                y: Math.floor(Math.random() * CONFIG.gridSize)
            };
        } while (
            isPositionOccupied(position.x, position.y) ||
            gameState.obstacles.some(obs => obs.x === position.x && obs.y === position.y)
        );

        gameState.powerups.push(new Powerup(type, position.x, position.y));
    }
}

function updatePowerups() {
    const now = Date.now();
    gameState.activePowerups = gameState.activePowerups.filter(powerup => now < powerup.endTime);
    updatePowerupDisplay();
}

function updatePowerupDisplay() {
    const display = document.getElementById('powerupInfo');
    display.innerHTML = '';

    gameState.activePowerups.forEach(powerup => {
        const timeLeft = Math.ceil((powerup.endTime - Date.now()) / 1000);
        const item = document.createElement('div');
        item.className = 'powerup-item';
        item.innerHTML = `
            <span class="powerup-icon">${powerup.emoji}</span>
            <span class="powerup-timer">${timeLeft}s</span>
        `;
        display.appendChild(item);
    });
}

function hasPowerup(type) {
    return gameState.activePowerups.some(p => p.type === type);
}

// ==================== OBSTACLE SYSTEM ====================
function createObstacles(count) {
    gameState.obstacles = [];
    for (let i = 0; i < count; i++) {
        let position;
        do {
            position = {
                x: Math.floor(Math.random() * CONFIG.gridSize),
                y: Math.floor(Math.random() * CONFIG.gridSize)
            };
        } while (
            isPositionOccupied(position.x, position.y) ||
            (position.x === gameState.snake[0].x && position.y === gameState.snake[0].y)
        );
        gameState.obstacles.push(position);
    }
}

// ==================== GAME INITIALIZATION ====================
function initCanvas() {
    CONFIG.gridSize = parseInt(gameState.settings.gridSize);
    canvas.width = CONFIG.gridSize * CONFIG.cellSize;
    canvas.height = CONFIG.gridSize * CONFIG.cellSize;
}

function initSnake() {
    const startX = Math.floor(CONFIG.gridSize / 2);
    const startY = Math.floor(CONFIG.gridSize / 2);
    gameState.snake = [
        { x: startX, y: startY },
        { x: startX - 1, y: startY },
        { x: startX - 2, y: startY }
    ];
    gameState.direction = { x: 1, y: 0 };
    gameState.nextDirection = { x: 1, y: 0 };
}

function initFood() {
    do {
        gameState.food = {
            x: Math.floor(Math.random() * CONFIG.gridSize),
            y: Math.floor(Math.random() * CONFIG.gridSize)
        };
    } while (
        isPositionOccupied(gameState.food.x, gameState.food.y) ||
        gameState.obstacles.some(obs => obs.x === gameState.food.x && obs.y === gameState.food.y)
    );
}

function isPositionOccupied(x, y) {
    return gameState.snake.some(segment => segment.x === x && segment.y === y);
}

// ==================== GAME LOGIC ====================
function updateSnake() {
    gameState.direction = { ...gameState.nextDirection };

    const head = { ...gameState.snake[0] };
    head.x += gameState.direction.x;
    head.y += gameState.direction.y;

    // Check for ghost powerup (allows passing through walls)
    if (!hasPowerup('ghost')) {
        // Wall collision
        if (head.x < 0 || head.x >= CONFIG.gridSize || head.y < 0 || head.y >= CONFIG.gridSize) {
            gameOver();
            return;
        }
    } else {
        // Wrap around with ghost powerup
        if (head.x < 0) head.x = CONFIG.gridSize - 1;
        if (head.x >= CONFIG.gridSize) head.x = 0;
        if (head.y < 0) head.y = CONFIG.gridSize - 1;
        if (head.y >= CONFIG.gridSize) head.y = 0;
    }

    // Self collision (if not invincible)
    if (!hasPowerup('invincible')) {
        if (gameState.snake.some(segment => segment.x === head.x && segment.y === head.y)) {
            gameOver();
            return;
        }
    }

    // Obstacle collision (if not invincible)
    if (!hasPowerup('invincible')) {
        if (gameState.obstacles.some(obs => obs.x === head.x && obs.y === head.y)) {
            gameOver();
            return;
        }
    }

    gameState.snake.unshift(head);

    // Check food collision
    let ateFood = false;
    if (hasPowerup('magnet')) {
        // Magnet powerup: eat food within 2 cells
        const distance = Math.abs(head.x - gameState.food.x) + Math.abs(head.y - gameState.food.y);
        if (distance <= 2) {
            ateFood = true;
        }
    } else {
        // Normal: exact position
        if (head.x === gameState.food.x && head.y === gameState.food.y) {
            ateFood = true;
        }
    }

    if (ateFood) {
        const foodPixelX = gameState.food.x * CONFIG.cellSize + CONFIG.cellSize / 2;
        const foodPixelY = gameState.food.y * CONFIG.cellSize + CONFIG.cellSize / 2;
        createParticles(foodPixelX, foodPixelY, CONFIG.colors.food, 15);

        gameState.score += 10 * gameState.level;
        audio.eat();
        updateScore();
        initFood();

        // Spawn powerup occasionally
        if (Math.random() < 0.2) {
            spawnPowerup();
        }

        // Level up every 5 foods
        if (gameState.score % 50 === 0) {
            levelUp();
        }
    } else {
        gameState.snake.pop();
    }

    // Check powerup collision
    gameState.powerups = gameState.powerups.filter(powerup => {
        if (powerup.x === head.x && powerup.y === head.y) {
            const powerupPixelX = powerup.x * CONFIG.cellSize + CONFIG.cellSize / 2;
            const powerupPixelY = powerup.y * CONFIG.cellSize + CONFIG.cellSize / 2;
            createParticles(powerupPixelX, powerupPixelY, CONFIG.colors.powerups[powerup.type], 20);
            powerup.apply();
            return false;
        }
        return true;
    });
}

function levelUp() {
    gameState.level++;
    audio.levelUp();
    updateScore();

    // Add more obstacles in survival mode
    if (gameState.mode === 'survival') {
        createObstacles(gameState.level);
    }
}

function getGameSpeed() {
    let speed = CONFIG.baseSpeed - (gameState.level - 1) * CONFIG.speedIncrement;

    // Apply difficulty modifier
    const difficultyModifiers = {
        easy: 1.5,
        medium: 1.0,
        hard: 0.7,
        insane: 0.4
    };
    speed *= difficultyModifiers[gameState.settings.difficulty];

    // Apply powerup modifiers
    if (hasPowerup('speed')) speed *= 0.5;
    if (hasPowerup('slow')) speed *= 2;

    return Math.max(speed, 30);
}

// ==================== RENDERING ====================
function drawGrid() {
    ctx.strokeStyle = CONFIG.colors.grid;
    ctx.lineWidth = 1;

    for (let i = 0; i <= CONFIG.gridSize; i++) {
        ctx.beginPath();
        ctx.moveTo(i * CONFIG.cellSize, 0);
        ctx.lineTo(i * CONFIG.cellSize, canvas.height);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(0, i * CONFIG.cellSize);
        ctx.lineTo(canvas.width, i * CONFIG.cellSize);
        ctx.stroke();
    }
}

function drawSnake() {
    gameState.snake.forEach((segment, index) => {
        const x = segment.x * CONFIG.cellSize;
        const y = segment.y * CONFIG.cellSize;

        // Gradient for snake body
        const gradient = ctx.createLinearGradient(x, y, x + CONFIG.cellSize, y + CONFIG.cellSize);

        if (index === 0) {
            // Head
            gradient.addColorStop(0, CONFIG.colors.snakeHead);
            gradient.addColorStop(1, CONFIG.colors.snake);

            // Add glow effect for invincibility
            if (hasPowerup('invincible')) {
                ctx.shadowBlur = 15;
                ctx.shadowColor = CONFIG.colors.powerups.invincible;
            }

            // Add transparency for ghost
            if (hasPowerup('ghost')) {
                ctx.globalAlpha = 0.5;
            }
        } else {
            gradient.addColorStop(0, CONFIG.colors.snake);
            gradient.addColorStop(1, CONFIG.colors.snakeHead);
        }

        ctx.fillStyle = gradient;
        ctx.fillRect(x + 1, y + 1, CONFIG.cellSize - 2, CONFIG.cellSize - 2);

        // Add rounded corners for head
        if (index === 0) {
            ctx.beginPath();
            ctx.arc(x + CONFIG.cellSize / 2, y + CONFIG.cellSize / 2, CONFIG.cellSize / 3, 0, Math.PI * 2);
            ctx.fill();
        }

        ctx.shadowBlur = 0;
        ctx.globalAlpha = 1;
    });
}

function drawFood() {
    const x = gameState.food.x * CONFIG.cellSize;
    const y = gameState.food.y * CONFIG.cellSize;

    // Pulsing effect
    const pulse = Math.sin(Date.now() / 200) * 2 + 2;

    const gradient = ctx.createRadialGradient(
        x + CONFIG.cellSize / 2, y + CONFIG.cellSize / 2, 0,
        x + CONFIG.cellSize / 2, y + CONFIG.cellSize / 2, CONFIG.cellSize / 2
    );
    gradient.addColorStop(0, CONFIG.colors.food);
    gradient.addColorStop(1, '#764ba2');

    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(
        x + CONFIG.cellSize / 2,
        y + CONFIG.cellSize / 2,
        CONFIG.cellSize / 2 - 3 + pulse,
        0,
        Math.PI * 2
    );
    ctx.fill();

    // Glow effect
    ctx.shadowBlur = 10;
    ctx.shadowColor = CONFIG.colors.food;
    ctx.fill();
    ctx.shadowBlur = 0;
}

function drawPowerups() {
    gameState.powerups.forEach(powerup => {
        const x = powerup.x * CONFIG.cellSize;
        const y = powerup.y * CONFIG.cellSize;

        ctx.fillStyle = CONFIG.colors.powerups[powerup.type];
        ctx.fillRect(x + 2, y + 2, CONFIG.cellSize - 4, CONFIG.cellSize - 4);

        // Draw emoji
        ctx.font = `${CONFIG.cellSize - 6}px Arial`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(powerup.emoji, x + CONFIG.cellSize / 2, y + CONFIG.cellSize / 2);
    });
}

function drawObstacles() {
    ctx.fillStyle = CONFIG.colors.obstacle;
    gameState.obstacles.forEach(obs => {
        const x = obs.x * CONFIG.cellSize;
        const y = obs.y * CONFIG.cellSize;
        ctx.fillRect(x + 1, y + 1, CONFIG.cellSize - 2, CONFIG.cellSize - 2);

        // Add X pattern
        ctx.strokeStyle = '#636e72';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x + 3, y + 3);
        ctx.lineTo(x + CONFIG.cellSize - 3, y + CONFIG.cellSize - 3);
        ctx.moveTo(x + CONFIG.cellSize - 3, y + 3);
        ctx.lineTo(x + 3, y + CONFIG.cellSize - 3);
        ctx.stroke();
    });
}

function render() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    drawGrid();
    drawObstacles();
    drawFood();
    drawPowerups();
    drawSnake();
    drawParticles();
}

// ==================== GAME MODES ====================
function startClassicMode() {
    gameState.mode = 'classic';
    gameState.obstacles = [];
    startGame();
}

function startSurvivalMode() {
    gameState.mode = 'survival';
    createObstacles(5);
    startGame();
}

function startTimeAttackMode() {
    gameState.mode = 'timeattack';
    gameState.obstacles = [];
    gameState.time = 60; // 60 seconds
    timeBox.classList.add('active');

    gameState.timeInterval = setInterval(() => {
        gameState.time--;
        updateTime();
        if (gameState.time <= 0) {
            gameOver();
        }
    }, 1000);

    startGame();
}

function startGame() {
    initCanvas();
    initSnake();
    initFood();

    gameState.score = 0;
    gameState.level = 1;
    gameState.isPaused = false;
    gameState.isGameOver = false;
    gameState.powerups = [];
    gameState.activePowerups = [];
    gameState.particles = [];

    updateScore();
    loadHighScore();

    showScreen('gameScreen');

    gameLoop();
}

function gameLoop() {
    if (gameState.isPaused || gameState.isGameOver) return;

    updateSnake();
    updatePowerups();
    updateParticles();
    render();

    clearTimeout(gameState.gameLoop);
    gameState.gameLoop = setTimeout(gameLoop, getGameSpeed());
}

function pauseGame() {
    gameState.isPaused = true;
    document.getElementById('pauseMenu').classList.add('active');
}

function resumeGame() {
    gameState.isPaused = false;
    document.getElementById('pauseMenu').classList.remove('active');
    gameLoop();
}

function gameOver() {
    gameState.isGameOver = true;
    audio.gameOver();

    clearTimeout(gameState.gameLoop);
    clearInterval(gameState.timeInterval);

    document.getElementById('finalScore').textContent = gameState.score;

    // Check and save high score
    const highScore = getHighScore(gameState.mode);
    if (gameState.score > highScore) {
        saveHighScore(gameState.mode, gameState.score);
        document.getElementById('newHighScore').classList.add('show');
    } else {
        document.getElementById('newHighScore').classList.remove('show');
    }

    document.getElementById('gameOverScreen').classList.add('active');
}

// ==================== UI UPDATES ====================
function updateScore() {
    scoreElement.textContent = gameState.score;
    levelElement.textContent = gameState.level;
}

function updateTime() {
    const minutes = Math.floor(gameState.time / 60);
    const seconds = gameState.time % 60;
    timeElement.textContent = `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

// ==================== LOCAL STORAGE ====================
function saveHighScore(mode, score) {
    localStorage.setItem(`highScore_${mode}`, score.toString());
    loadHighScore();
}

function getHighScore(mode) {
    return parseInt(localStorage.getItem(`highScore_${mode}`) || '0');
}

function loadHighScore() {
    const highScore = getHighScore(gameState.mode);
    highScoreElement.textContent = highScore;
}

function saveSettings() {
    localStorage.setItem('gameSettings', JSON.stringify(gameState.settings));
}

function loadSettings() {
    const saved = localStorage.getItem('gameSettings');
    if (saved) {
        gameState.settings = { ...gameState.settings, ...JSON.parse(saved) };
        document.getElementById('difficulty').value = gameState.settings.difficulty;
        document.getElementById('gridSize').value = gameState.settings.gridSize;
        document.getElementById('particlesToggle').checked = gameState.settings.particles;
        document.getElementById('soundToggle').checked = gameState.settings.sound;
    }
}

function updateLeaderboard() {
    const modes = ['classic', 'survival', 'timeattack'];
    const activeMode = document.querySelector('.tab-btn.active').dataset.mode;
    const content = document.getElementById('leaderboardContent');

    content.innerHTML = '';

    const score = getHighScore(activeMode);
    if (score > 0) {
        const entry = document.createElement('div');
        entry.className = 'leaderboard-entry top-score';
        entry.innerHTML = `
            <span>Your Best</span>
            <span>${score} points</span>
        `;
        content.appendChild(entry);
    } else {
        content.innerHTML = '<p style="padding: 20px; color: #666;">No scores yet. Start playing!</p>';
    }
}

// ==================== NAVIGATION ====================
function showScreen(screenId) {
    document.querySelectorAll('.menu, .game-screen').forEach(screen => {
        screen.classList.remove('active');
    });
    document.getElementById(screenId).classList.add('active');
}

// ==================== INPUT HANDLING ====================
document.addEventListener('keydown', (e) => {
    if (gameState.isGameOver) return;

    // Movement keys
    const keyMap = {
        'ArrowUp': { x: 0, y: -1 },
        'ArrowDown': { x: 0, y: 1 },
        'ArrowLeft': { x: -1, y: 0 },
        'ArrowRight': { x: 1, y: 0 },
        'w': { x: 0, y: -1 },
        'W': { x: 0, y: -1 },
        's': { x: 0, y: 1 },
        'S': { x: 0, y: 1 },
        'a': { x: -1, y: 0 },
        'A': { x: -1, y: 0 },
        'd': { x: 1, y: 0 },
        'D': { x: 1, y: 0 }
    };

    if (keyMap[e.key]) {
        e.preventDefault();
        const newDir = keyMap[e.key];
        // Prevent 180-degree turns
        if (newDir.x !== -gameState.direction.x || newDir.y !== -gameState.direction.y) {
            gameState.nextDirection = newDir;
        }
    }

    // Pause
    if (e.key === ' ' || e.key === 'Spacebar') {
        e.preventDefault();
        if (!gameState.isPaused) {
            pauseGame();
        } else {
            resumeGame();
        }
    }

    // Menu
    if (e.key === 'Escape') {
        e.preventDefault();
        if (!gameState.isPaused && !gameState.isGameOver) {
            pauseGame();
        }
    }
});

// ==================== MENU EVENT LISTENERS ====================
document.getElementById('classicMode').addEventListener('click', startClassicMode);
document.getElementById('survivalMode').addEventListener('click', startSurvivalMode);
document.getElementById('timeAttackMode').addEventListener('click', startTimeAttackMode);

document.getElementById('settingsBtn').addEventListener('click', () => {
    showScreen('settingsMenu');
});

document.getElementById('leaderboardBtn').addEventListener('click', () => {
    showScreen('leaderboardMenu');
    updateLeaderboard();
});

document.getElementById('backFromSettings').addEventListener('click', () => {
    // Save settings
    gameState.settings.difficulty = document.getElementById('difficulty').value;
    gameState.settings.gridSize = parseInt(document.getElementById('gridSize').value);
    gameState.settings.particles = document.getElementById('particlesToggle').checked;
    gameState.settings.sound = document.getElementById('soundToggle').checked;
    CONFIG.gridSize = gameState.settings.gridSize;
    saveSettings();
    showScreen('mainMenu');
});

document.getElementById('backFromLeaderboard').addEventListener('click', () => {
    showScreen('mainMenu');
});

document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        updateLeaderboard();
    });
});

document.getElementById('resumeBtn').addEventListener('click', resumeGame);

document.getElementById('restartBtn').addEventListener('click', () => {
    document.getElementById('pauseMenu').classList.remove('active');
    clearTimeout(gameState.gameLoop);
    clearInterval(gameState.timeInterval);
    timeBox.classList.remove('active');

    if (gameState.mode === 'classic') startClassicMode();
    else if (gameState.mode === 'survival') startSurvivalMode();
    else if (gameState.mode === 'timeattack') startTimeAttackMode();
});

document.getElementById('quitBtn').addEventListener('click', () => {
    document.getElementById('pauseMenu').classList.remove('active');
    clearTimeout(gameState.gameLoop);
    clearInterval(gameState.timeInterval);
    timeBox.classList.remove('active');
    showScreen('mainMenu');
});

document.getElementById('playAgainBtn').addEventListener('click', () => {
    document.getElementById('gameOverScreen').classList.remove('active');
    timeBox.classList.remove('active');

    if (gameState.mode === 'classic') startClassicMode();
    else if (gameState.mode === 'survival') startSurvivalMode();
    else if (gameState.mode === 'timeattack') startTimeAttackMode();
});

document.getElementById('mainMenuBtn').addEventListener('click', () => {
    document.getElementById('gameOverScreen').classList.remove('active');
    timeBox.classList.remove('active');
    showScreen('mainMenu');
});

// ==================== INITIALIZATION ====================
loadSettings();
initCanvas();
