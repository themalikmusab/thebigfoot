// ============================================================================
// DUNGEON ETERNAL - AAA ROGUELIKE RPG
// A premium quality browser-based dungeon crawler with monetization
// ============================================================================

class Game {
    constructor() {
        this.canvas = document.getElementById('game-canvas');
        this.ctx = this.canvas ? this.canvas.getContext('2d') : null;
        this.minimapCanvas = document.getElementById('minimap-canvas');
        this.minimapCtx = this.minimapCanvas ? this.minimapCanvas.getContext('2d') : null;

        this.gameState = 'menu'; // menu, playing, paused, gameover
        this.selectedCharacter = 'warrior';

        // Player stats
        this.player = null;
        this.floor = 1;
        this.gold = parseInt(localStorage.getItem('gold')) || 0;
        this.gems = parseInt(localStorage.getItem('gems')) || 0;

        // Game world
        this.dungeon = null;
        this.entities = [];
        this.particles = [];
        this.projectiles = [];

        // Input
        this.keys = {};
        this.mouse = { x: 0, y: 0, down: false };

        // Camera
        this.camera = { x: 0, y: 0 };

        // Game settings
        this.tileSize = 32;
        this.viewWidth = 25;
        this.viewHeight = 18;

        // Audio
        this.sounds = {};
        this.musicEnabled = true;
        this.sfxEnabled = true;

        // Performance
        this.lastTime = 0;
        this.fps = 0;
        this.frameCount = 0;

        this.init();
    }

    init() {
        this.setupCanvas();
        this.setupEventListeners();
        this.updateCurrencyDisplay();
        this.loadGameData();

        // Start game loop
        this.lastTime = performance.now();
        this.gameLoop();
    }

    setupCanvas() {
        if (!this.canvas) return;

        const resizeCanvas = () => {
            this.canvas.width = window.innerWidth;
            this.canvas.height = window.innerHeight;
            this.viewWidth = Math.floor(this.canvas.width / this.tileSize);
            this.viewHeight = Math.floor(this.canvas.height / this.tileSize);
        };

        resizeCanvas();
        window.addEventListener('resize', resizeCanvas);
    }

    setupEventListeners() {
        // Keyboard
        document.addEventListener('keydown', (e) => {
            this.keys[e.key.toLowerCase()] = true;

            // Hotkeys
            if (this.gameState === 'playing') {
                if (e.key === 'i') this.showInventory();
                if (e.key === 'c') this.showCharacterSheet();
                if (e.key === 'Escape') this.pauseGame();
                if (e.key >= '1' && e.key <= '4') this.useAbility(parseInt(e.key));
            }
        });

        document.addEventListener('keyup', (e) => {
            this.keys[e.key.toLowerCase()] = false;
        });

        // Mouse
        if (this.canvas) {
            this.canvas.addEventListener('mousemove', (e) => {
                const rect = this.canvas.getBoundingClientRect();
                this.mouse.x = e.clientX - rect.left;
                this.mouse.y = e.clientY - rect.top;
            });

            this.canvas.addEventListener('mousedown', (e) => {
                this.mouse.down = true;
                if (this.gameState === 'playing') {
                    this.handleMouseClick(e);
                }
            });

            this.canvas.addEventListener('mouseup', () => {
                this.mouse.down = false;
            });
        }
    }

    handleMouseClick(e) {
        const worldX = this.mouse.x + this.camera.x;
        const worldY = this.mouse.y + this.camera.y;

        // Basic attack towards mouse position
        if (this.player) {
            this.player.attack(worldX, worldY);
        }
    }

    // ========================================================================
    // GAME STATE MANAGEMENT
    // ========================================================================

    showScreen(screenId) {
        document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
        document.getElementById(screenId)?.classList.add('active');
    }

    showMainMenu() {
        this.gameState = 'menu';
        this.showScreen('main-menu');
        this.updateCurrencyDisplay();
    }

    showCharacterSelect() {
        this.showScreen('character-select');
    }

    selectCharacter(type) {
        this.selectedCharacter = type;
        this.showMainMenu();
    }

    startNewGame() {
        this.gameState = 'playing';
        this.floor = 1;
        this.initializePlayer();
        this.generateDungeon();
        this.showScreen('game-screen');
        this.playSound('gamestart');
    }

    continueGame() {
        const saveData = this.loadGame();
        if (saveData) {
            this.gameState = 'playing';
            this.floor = saveData.floor || 1;
            this.initializePlayer(saveData.player);
            this.generateDungeon();
            this.showScreen('game-screen');
        } else {
            this.startNewGame();
        }
    }

    pauseGame() {
        if (this.gameState === 'playing') {
            this.gameState = 'paused';
            // Show pause menu (could add a pause screen)
        } else if (this.gameState === 'paused') {
            this.gameState = 'playing';
        }
    }

    gameOver(victory = false) {
        this.gameState = 'gameover';

        const title = document.getElementById('gameover-title');
        const stats = document.getElementById('gameover-stats');

        if (victory) {
            title.textContent = '🎉 VICTORY! 🎉';
            title.style.color = '#06ffa5';
        } else {
            title.textContent = '💀 GAME OVER 💀';
            title.style.color = '#e63946';
        }

        const goldEarned = Math.floor(this.player.stats.gold);
        const gemsEarned = Math.floor(this.floor / 10);

        this.gold += goldEarned;
        this.gems += gemsEarned;
        this.saveToLocalStorage();

        stats.innerHTML = `
            <div style="text-align: center; font-size: 1.2em; line-height: 2;">
                <p><strong>Floor Reached:</strong> ${this.floor}</p>
                <p><strong>Level:</strong> ${this.player.level}</p>
                <p><strong>Enemies Defeated:</strong> ${this.player.stats.kills}</p>
                <p><strong>Gold Earned:</strong> 🪙 ${goldEarned}</p>
                <p><strong>Gems Earned:</strong> 💎 ${gemsEarned}</p>
            </div>
        `;

        this.showScreen('gameover-screen');
        this.submitScore();
    }

    // ========================================================================
    // PLAYER & CHARACTER SYSTEM
    // ========================================================================

    initializePlayer(savedData = null) {
        const characterTypes = {
            warrior: {
                hp: 120, maxHp: 120, mp: 30, maxMp: 30,
                damage: 15, defense: 10, speed: 3,
                abilities: ['slash', 'charge', 'battlecry', 'execute']
            },
            rogue: {
                hp: 80, maxHp: 80, mp: 50, maxMp: 50,
                damage: 12, defense: 5, speed: 6,
                abilities: ['backstab', 'dash', 'poison', 'shadowstrike']
            },
            mage: {
                hp: 60, maxHp: 60, mp: 100, maxMp: 100,
                damage: 20, defense: 3, speed: 4,
                abilities: ['fireball', 'iceblast', 'lightning', 'meteor']
            },
            paladin: {
                hp: 100, maxHp: 100, mp: 60, maxMp: 60,
                damage: 12, defense: 12, speed: 4,
                abilities: ['smite', 'heal', 'shield', 'judgment']
            }
        };

        const baseStats = characterTypes[this.selectedCharacter];

        this.player = {
            type: this.selectedCharacter,
            x: 0, y: 0,
            width: 28, height: 28,
            ...baseStats,
            level: savedData?.level || 1,
            xp: savedData?.xp || 0,
            xpToLevel: savedData?.xpToLevel || 100,
            inventory: savedData?.inventory || this.generateStarterInventory(),
            equipment: savedData?.equipment || { weapon: null, armor: null, accessory: null },
            stats: {
                gold: 0,
                kills: 0,
                damage: baseStats.damage,
                defense: baseStats.defense,
                speed: baseStats.speed
            },
            abilityCooldowns: [0, 0, 0, 0],
            direction: 0,
            moving: false,
            attackCooldown: 0,
            invulnerable: 0
        };

        this.updatePlayerStats();
    }

    generateStarterInventory() {
        return [
            { type: 'potion', name: 'Health Potion', icon: '🧪', effect: 'heal', value: 50, rarity: 'common' },
            { type: 'potion', name: 'Health Potion', icon: '🧪', effect: 'heal', value: 50, rarity: 'common' },
            { type: 'potion', name: 'Mana Potion', icon: '💙', effect: 'mana', value: 30, rarity: 'common' }
        ];
    }

    updatePlayerStats() {
        if (!this.player) return;

        // Update HUD
        this.updateBar('hp', this.player.hp, this.player.maxHp);
        this.updateBar('mp', this.player.mp, this.player.maxMp);
        this.updateBar('xp', this.player.xp, this.player.xpToLevel);

        document.getElementById('player-level').textContent = `Level: ${this.player.level}`;
        document.getElementById('floor-number').textContent = `Floor: ${this.floor}`;
        document.getElementById('game-gold').textContent = `Gold: ${Math.floor(this.player.stats.gold)}`;
    }

    updateBar(type, current, max) {
        const fill = document.getElementById(`${type}-fill`);
        const text = document.getElementById(`${type}-text`);

        if (fill && text) {
            const percent = Math.max(0, Math.min(100, (current / max) * 100));
            fill.style.width = percent + '%';
            text.textContent = `${Math.floor(current)}/${Math.floor(max)}`;
        }
    }

    playerGainXP(amount) {
        this.player.xp += amount;

        if (this.player.xp >= this.player.xpToLevel) {
            this.playerLevelUp();
        }

        this.updatePlayerStats();
    }

    playerLevelUp() {
        this.player.level++;
        this.player.xp -= this.player.xpToLevel;
        this.player.xpToLevel = Math.floor(this.player.xpToLevel * 1.5);

        // Show level up screen
        this.gameState = 'paused';
        this.showScreen('levelup-screen');
        this.playSound('levelup');
    }

    upgradeStat(stat) {
        switch(stat) {
            case 'hp':
                this.player.maxHp += 20;
                this.player.hp += 20;
                break;
            case 'damage':
                this.player.damage += 5;
                this.player.stats.damage += 5;
                break;
            case 'defense':
                this.player.defense += 3;
                this.player.stats.defense += 3;
                break;
            case 'speed':
                this.player.speed *= 1.1;
                this.player.stats.speed *= 1.1;
                break;
        }

        this.gameState = 'playing';
        this.showScreen('game-screen');
        this.updatePlayerStats();
    }

    // ========================================================================
    // DUNGEON GENERATION
    // ========================================================================

    generateDungeon() {
        const width = 50 + this.floor * 2;
        const height = 50 + this.floor * 2;

        this.dungeon = {
            width,
            height,
            tiles: [],
            rooms: [],
            startRoom: null,
            endRoom: null
        };

        // Initialize with walls
        for (let y = 0; y < height; y++) {
            this.dungeon.tiles[y] = [];
            for (let x = 0; x < width; x++) {
                this.dungeon.tiles[y][x] = 1; // Wall
            }
        }

        // Generate rooms
        const numRooms = 8 + Math.floor(this.floor / 2);

        for (let i = 0; i < numRooms; i++) {
            const roomWidth = 5 + Math.floor(Math.random() * 8);
            const roomHeight = 5 + Math.floor(Math.random() * 8);
            const roomX = Math.floor(Math.random() * (width - roomWidth - 2)) + 1;
            const roomY = Math.floor(Math.random() * (height - roomHeight - 2)) + 1;

            let overlaps = false;
            for (const room of this.dungeon.rooms) {
                if (this.roomsOverlap(roomX, roomY, roomWidth, roomHeight, room)) {
                    overlaps = true;
                    break;
                }
            }

            if (!overlaps) {
                this.createRoom(roomX, roomY, roomWidth, roomHeight);
                this.dungeon.rooms.push({ x: roomX, y: roomY, width: roomWidth, height: roomHeight });
            }
        }

        // Connect rooms with corridors
        for (let i = 0; i < this.dungeon.rooms.length - 1; i++) {
            this.connectRooms(this.dungeon.rooms[i], this.dungeon.rooms[i + 1]);
        }

        // Set start and end rooms
        this.dungeon.startRoom = this.dungeon.rooms[0];
        this.dungeon.endRoom = this.dungeon.rooms[this.dungeon.rooms.length - 1];

        // Place player in start room
        const startCenter = this.getRoomCenter(this.dungeon.startRoom);
        this.player.x = startCenter.x * this.tileSize;
        this.player.y = startCenter.y * this.tileSize;

        // Place stairs in end room
        const endCenter = this.getRoomCenter(this.dungeon.endRoom);
        this.dungeon.tiles[endCenter.y][endCenter.x] = 3; // Stairs

        // Spawn enemies
        this.entities = [];
        this.spawnEnemies();

        // Spawn loot
        this.spawnLoot();
    }

    roomsOverlap(x1, y1, w1, h1, room2) {
        return !(x1 + w1 + 2 < room2.x || x1 - 2 > room2.x + room2.width ||
                 y1 + h1 + 2 < room2.y || y1 - 2 > room2.y + room2.height);
    }

    createRoom(x, y, width, height) {
        for (let ry = y; ry < y + height; ry++) {
            for (let rx = x; rx < x + width; rx++) {
                this.dungeon.tiles[ry][rx] = 0; // Floor
            }
        }
    }

    connectRooms(room1, room2) {
        const center1 = this.getRoomCenter(room1);
        const center2 = this.getRoomCenter(room2);

        // Horizontal corridor
        const startX = Math.min(center1.x, center2.x);
        const endX = Math.max(center1.x, center2.x);
        for (let x = startX; x <= endX; x++) {
            this.dungeon.tiles[center1.y][x] = 0;
        }

        // Vertical corridor
        const startY = Math.min(center1.y, center2.y);
        const endY = Math.max(center1.y, center2.y);
        for (let y = startY; y <= endY; y++) {
            this.dungeon.tiles[y][center2.x] = 0;
        }
    }

    getRoomCenter(room) {
        return {
            x: Math.floor(room.x + room.width / 2),
            y: Math.floor(room.y + room.height / 2)
        };
    }

    getTile(x, y) {
        const tileX = Math.floor(x / this.tileSize);
        const tileY = Math.floor(y / this.tileSize);

        if (tileY < 0 || tileY >= this.dungeon.height ||
            tileX < 0 || tileX >= this.dungeon.width) {
            return 1; // Wall
        }

        return this.dungeon.tiles[tileY][tileX];
    }

    isWalkable(x, y) {
        return this.getTile(x, y) !== 1;
    }

    // ========================================================================
    // ENEMY SYSTEM
    // ========================================================================

    spawnEnemies() {
        const enemyTypes = [
            { name: 'Goblin', icon: '👺', hp: 30, damage: 8, speed: 2, xp: 25, gold: 15 },
            { name: 'Orc', icon: '👹', hp: 60, damage: 12, speed: 1.5, xp: 40, gold: 25 },
            { name: 'Skeleton', icon: '💀', hp: 40, damage: 10, speed: 2.5, xp: 30, gold: 20 },
            { name: 'Demon', icon: '😈', hp: 80, damage: 15, speed: 2, xp: 60, gold: 40 },
            { name: 'Dragon', icon: '🐉', hp: 200, damage: 25, speed: 1, xp: 200, gold: 150 }
        ];

        const numEnemies = 3 + this.floor * 2;

        for (let i = 0; i < numEnemies; i++) {
            // Select random room (not start room)
            const room = this.dungeon.rooms[1 + Math.floor(Math.random() * (this.dungeon.rooms.length - 1))];
            const x = (room.x + Math.random() * room.width) * this.tileSize;
            const y = (room.y + Math.random() * room.height) * this.tileSize;

            // Select enemy type based on floor
            let enemyType;
            if (this.floor < 5) {
                enemyType = enemyTypes[Math.floor(Math.random() * 2)]; // Goblin or Orc
            } else if (this.floor < 10) {
                enemyType = enemyTypes[Math.floor(Math.random() * 3)]; // Up to Skeleton
            } else if (this.floor < 15) {
                enemyType = enemyTypes[Math.floor(Math.random() * 4)]; // Up to Demon
            } else {
                enemyType = enemyTypes[Math.floor(Math.random() * 5)]; // All types
            }

            // Scale with floor
            const floorMultiplier = 1 + (this.floor - 1) * 0.15;

            this.entities.push({
                type: 'enemy',
                name: enemyType.name,
                icon: enemyType.icon,
                x, y,
                width: 28, height: 28,
                hp: enemyType.hp * floorMultiplier,
                maxHp: enemyType.hp * floorMultiplier,
                damage: enemyType.damage * floorMultiplier,
                speed: enemyType.speed,
                xp: enemyType.xp * floorMultiplier,
                gold: enemyType.gold * floorMultiplier,
                ai: 'chase',
                attackCooldown: 0,
                state: 'idle'
            });
        }
    }

    updateEnemies(deltaTime) {
        for (const enemy of this.entities) {
            if (enemy.type !== 'enemy') continue;

            // AI behavior
            const dx = this.player.x - enemy.x;
            const dy = this.player.y - enemy.y;
            const distance = Math.sqrt(dx * dx + dy * dy);

            // Chase player if in range
            if (distance < 400) {
                const moveX = (dx / distance) * enemy.speed;
                const moveY = (dy / distance) * enemy.speed;

                const newX = enemy.x + moveX;
                const newY = enemy.y + moveY;

                if (this.isWalkable(newX, enemy.y)) enemy.x = newX;
                if (this.isWalkable(enemy.x, newY)) enemy.y = newY;

                enemy.state = 'chasing';
            }

            // Attack player if in range
            if (distance < 40 && enemy.attackCooldown <= 0) {
                this.damagePlayer(enemy.damage);
                enemy.attackCooldown = 1000; // 1 second cooldown
                this.playSound('enemyattack');
            }

            // Update cooldowns
            if (enemy.attackCooldown > 0) {
                enemy.attackCooldown -= deltaTime;
            }
        }
    }

    damageEnemy(enemy, damage) {
        enemy.hp -= damage;

        // Damage number particle
        this.createDamageNumber(enemy.x, enemy.y, damage);

        if (enemy.hp <= 0) {
            this.killEnemy(enemy);
        }
    }

    killEnemy(enemy) {
        const index = this.entities.indexOf(enemy);
        if (index > -1) {
            this.entities.splice(index, 1);

            // Rewards
            this.playerGainXP(enemy.xp);
            this.player.stats.gold += enemy.gold;
            this.player.stats.kills++;

            // Chance to drop loot
            if (Math.random() < 0.3) {
                this.dropLoot(enemy.x, enemy.y);
            }

            // Particles
            this.createParticles(enemy.x, enemy.y, '#ff0000', 10);
            this.playSound('enemydeath');

            this.updatePlayerStats();
        }
    }

    // ========================================================================
    // COMBAT SYSTEM
    // ========================================================================

    useAbility(index) {
        if (this.gameState !== 'playing') return;

        const abilityIndex = index - 1;
        if (this.player.abilityCooldowns[abilityIndex] > 0) return;

        const ability = this.player.abilities[abilityIndex];
        if (!ability) return;

        const abilityData = this.getAbilityData(ability);

        if (this.player.mp < abilityData.cost) return;

        this.player.mp -= abilityData.cost;
        this.player.abilityCooldowns[abilityIndex] = abilityData.cooldown;

        this.executeAbility(abilityData);
        this.updatePlayerStats();
        this.playSound('ability');
    }

    getAbilityData(name) {
        const abilities = {
            // Warrior
            slash: { cost: 10, cooldown: 2000, damage: 30, range: 80, aoe: true },
            charge: { cost: 15, cooldown: 5000, damage: 40, range: 200, knockback: true },
            battlecry: { cost: 20, cooldown: 8000, buff: 'damage', value: 1.5, duration: 5000 },
            execute: { cost: 25, cooldown: 10000, damage: 100, executeThreshold: 0.3 },

            // Rogue
            backstab: { cost: 15, cooldown: 3000, damage: 50, bonus: 2 },
            dash: { cost: 10, cooldown: 4000, distance: 150 },
            poison: { cost: 20, cooldown: 6000, damage: 10, duration: 5000 },
            shadowstrike: { cost: 30, cooldown: 8000, damage: 80, invisible: true },

            // Mage
            fireball: { cost: 20, cooldown: 2500, damage: 45, range: 300, aoe: 60 },
            iceblast: { cost: 25, cooldown: 4000, damage: 35, slow: 0.5, duration: 3000 },
            lightning: { cost: 30, cooldown: 5000, damage: 60, chain: 3 },
            meteor: { cost: 50, cooldown: 12000, damage: 120, aoe: 150 },

            // Paladin
            smite: { cost: 15, cooldown: 3000, damage: 40, holy: true },
            heal: { cost: 25, cooldown: 8000, heal: 50 },
            shield: { cost: 20, cooldown: 10000, absorb: 100, duration: 5000 },
            judgment: { cost: 35, cooldown: 15000, damage: 80, stun: 2000 }
        };

        return abilities[name] || { cost: 10, cooldown: 2000, damage: 20 };
    }

    executeAbility(ability) {
        // Find nearest enemy
        let nearestEnemy = null;
        let nearestDist = Infinity;

        for (const entity of this.entities) {
            if (entity.type === 'enemy') {
                const dx = entity.x - this.player.x;
                const dy = entity.y - this.player.y;
                const dist = Math.sqrt(dx * dx + dy * dy);

                if (dist < nearestDist) {
                    nearestDist = dist;
                    nearestEnemy = entity;
                }
            }
        }

        if (nearestEnemy && nearestDist < (ability.range || 100)) {
            let damage = ability.damage || 0;

            // Special ability effects
            if (ability.executeThreshold && nearestEnemy.hp / nearestEnemy.maxHp < ability.executeThreshold) {
                damage *= 2;
            }

            if (ability.holy) {
                damage *= 1.3; // Holy damage bonus vs undead
            }

            this.damageEnemy(nearestEnemy, damage);

            // AOE damage
            if (ability.aoe) {
                for (const entity of this.entities) {
                    if (entity.type === 'enemy' && entity !== nearestEnemy) {
                        const dx = entity.x - nearestEnemy.x;
                        const dy = entity.y - nearestEnemy.y;
                        const dist = Math.sqrt(dx * dx + dy * dy);

                        if (dist < ability.aoe) {
                            this.damageEnemy(entity, damage * 0.5);
                        }
                    }
                }
            }

            // Create visual effect
            this.createProjectile(this.player.x, this.player.y, nearestEnemy.x, nearestEnemy.y);
        }

        // Self-targeting abilities
        if (ability.heal) {
            this.player.hp = Math.min(this.player.maxHp, this.player.hp + ability.heal);
            this.createDamageNumber(this.player.x, this.player.y, `+${ability.heal}`, '#00ff00');
        }
    }

    createProjectile(x1, y1, x2, y2) {
        const angle = Math.atan2(y2 - y1, x2 - x1);
        this.projectiles.push({
            x: x1, y: y1,
            vx: Math.cos(angle) * 10,
            vy: Math.sin(angle) * 10,
            life: 1000
        });
    }

    updateProjectiles(deltaTime) {
        for (let i = this.projectiles.length - 1; i >= 0; i--) {
            const proj = this.projectiles[i];

            proj.x += proj.vx;
            proj.y += proj.vy;
            proj.life -= deltaTime;

            if (proj.life <= 0) {
                this.projectiles.splice(i, 1);
            }
        }
    }

    damagePlayer(damage) {
        if (this.player.invulnerable > 0) return;

        const actualDamage = Math.max(1, damage - this.player.defense);
        this.player.hp -= actualDamage;
        this.player.invulnerable = 500; // 0.5 second invulnerability

        this.createDamageNumber(this.player.x, this.player.y, actualDamage, '#ff0000');
        this.playSound('playerhit');

        if (this.player.hp <= 0) {
            this.gameOver(false);
        }

        this.updatePlayerStats();
    }

    // ========================================================================
    // LOOT SYSTEM
    // ========================================================================

    spawnLoot() {
        for (const room of this.dungeon.rooms) {
            if (Math.random() < 0.5) {
                const x = (room.x + Math.random() * room.width) * this.tileSize;
                const y = (room.y + Math.random() * room.height) * this.tileSize;
                this.dropLoot(x, y);
            }
        }
    }

    dropLoot(x, y) {
        const lootTables = {
            common: [
                { type: 'potion', name: 'Health Potion', icon: '🧪', effect: 'heal', value: 50 },
                { type: 'potion', name: 'Mana Potion', icon: '💙', effect: 'mana', value: 30 },
                { type: 'gold', name: 'Gold Coins', icon: '🪙', value: 25 }
            ],
            rare: [
                { type: 'weapon', name: 'Iron Sword', icon: '⚔️', damage: 15 },
                { type: 'armor', name: 'Leather Armor', icon: '🛡️', defense: 10 },
                { type: 'accessory', name: 'Speed Ring', icon: '💍', speed: 1.2 }
            ],
            epic: [
                { type: 'weapon', name: 'Flame Blade', icon: '🔥', damage: 30 },
                { type: 'armor', name: 'Steel Plate', icon: '🛡️', defense: 25 },
                { type: 'accessory', name: 'Power Amulet', icon: '📿', damage: 1.3 }
            ],
            legendary: [
                { type: 'weapon', name: 'Dragon Slayer', icon: '⚔️', damage: 50 },
                { type: 'armor', name: 'Titan Armor', icon: '🛡️', defense: 50 },
                { type: 'accessory', name: 'Crown of Kings', icon: '👑', allStats: 1.5 }
            ]
        };

        let rarity = 'common';
        const roll = Math.random();

        if (roll < 0.01) rarity = 'legendary';
        else if (roll < 0.05) rarity = 'epic';
        else if (roll < 0.2) rarity = 'rare';

        const loot = { ...lootTables[rarity][Math.floor(Math.random() * lootTables[rarity].length)] };
        loot.rarity = rarity;

        this.entities.push({
            type: 'loot',
            ...loot,
            x, y,
            width: 24, height: 24
        });
    }

    collectLoot(loot) {
        if (loot.type === 'gold') {
            this.player.stats.gold += loot.value;
        } else {
            this.player.inventory.push(loot);
        }

        const index = this.entities.indexOf(loot);
        if (index > -1) {
            this.entities.splice(index, 1);
        }

        this.playSound('pickup');
        this.updatePlayerStats();
    }

    // ========================================================================
    // UI SCREENS
    // ========================================================================

    showInventory() {
        const grid = document.getElementById('inventory-grid');
        grid.innerHTML = '';

        for (let i = 0; i < 24; i++) {
            const slot = document.createElement('div');
            slot.className = 'inventory-slot';

            if (this.player.inventory[i]) {
                const item = this.player.inventory[i];
                slot.innerHTML = `${item.icon}`;
                slot.classList.add(item.rarity);
                slot.onclick = () => this.useItem(i);
                slot.title = `${item.name} (${item.rarity})`;
            }

            grid.appendChild(slot);
        }

        // Update equipment slots
        ['weapon', 'armor', 'accessory'].forEach(slot => {
            const slotEl = document.getElementById(`slot-${slot}`);
            if (this.player.equipment[slot]) {
                slotEl.innerHTML = this.player.equipment[slot].icon;
            } else {
                slotEl.innerHTML = '';
            }
        });

        this.showScreen('inventory-screen');
    }

    closeInventory() {
        this.showScreen('game-screen');
    }

    useItem(index) {
        const item = this.player.inventory[index];
        if (!item) return;

        if (item.type === 'potion') {
            if (item.effect === 'heal') {
                this.player.hp = Math.min(this.player.maxHp, this.player.hp + item.value);
            } else if (item.effect === 'mana') {
                this.player.mp = Math.min(this.player.maxMp, this.player.mp + item.value);
            }

            this.player.inventory.splice(index, 1);
            this.updatePlayerStats();
            this.showInventory();
            this.playSound('potion');
        } else {
            // Equip item
            const slot = item.type;
            const oldItem = this.player.equipment[slot];

            this.player.equipment[slot] = item;
            this.player.inventory.splice(index, 1);

            if (oldItem) {
                this.player.inventory.push(oldItem);
            }

            this.updatePlayerStats();
            this.showInventory();
        }
    }

    showCharacterSheet() {
        // Could expand this with detailed stats
        alert(`Character Stats:\nLevel: ${this.player.level}\nHP: ${this.player.hp}/${this.player.maxHp}\nDamage: ${this.player.damage}\nDefense: ${this.player.defense}`);
    }

    showShop() {
        this.showShopTab('gems');
        this.showScreen('shop-screen');
    }

    showShopTab(tab) {
        const content = document.getElementById('shop-content');
        content.innerHTML = '';

        if (tab === 'gems') {
            const gemPackages = [
                { amount: 100, price: '$0.99', icon: '💎' },
                { amount: 500, price: '$4.99', icon: '💎', bonus: '+50' },
                { amount: 1200, price: '$9.99', icon: '💎', bonus: '+200' },
                { amount: 3000, price: '$19.99', icon: '💎', bonus: '+700' }
            ];

            gemPackages.forEach(pack => {
                const item = document.createElement('div');
                item.className = 'shop-item';
                item.innerHTML = `
                    <div class="shop-item-icon">${pack.icon}</div>
                    <div class="shop-item-name">${pack.amount} Gems${pack.bonus ? ` ${pack.bonus}` : ''}</div>
                    <div class="shop-item-price">${pack.price}</div>
                `;
                item.onclick = () => this.purchaseGems(pack);
                content.appendChild(item);
            });
        }

        // Update tab buttons
        document.querySelectorAll('.shop-tabs .tab-btn').forEach(btn => {
            btn.classList.remove('active');
        });
        event.target.classList.add('active');
    }

    purchaseGems(pack) {
        // In production, integrate with payment processor
        alert(`This would open payment gateway for ${pack.price}\n\nFor demo purposes, giving you the gems for free!`);
        this.gems += pack.amount;
        if (pack.bonus) {
            this.gems += parseInt(pack.bonus.replace('+', ''));
        }
        this.saveToLocalStorage();
        this.updateCurrencyDisplay();
    }

    closeShop() {
        this.showMainMenu();
    }

    showLeaderboard() {
        this.showLeaderboardTab('global');
        this.showScreen('leaderboard-screen');
    }

    showLeaderboardTab(tab) {
        const list = document.getElementById('leaderboard-list');

        // Load leaderboard from localStorage
        const leaderboard = this.getLeaderboard(tab);

        list.innerHTML = '';
        leaderboard.forEach((entry, index) => {
            const entryEl = document.createElement('div');
            entryEl.className = 'leaderboard-entry';

            const rank = document.createElement('div');
            rank.className = 'leaderboard-rank' + (index < 3 ? ' top3' : '');
            rank.textContent = index + 1;

            const name = document.createElement('div');
            name.className = 'leaderboard-name';
            name.textContent = entry.name;

            const score = document.createElement('div');
            score.className = 'leaderboard-score';
            score.textContent = `Floor ${entry.floor}`;

            entryEl.appendChild(rank);
            entryEl.appendChild(name);
            entryEl.appendChild(score);
            list.appendChild(entryEl);
        });
    }

    showSettings() {
        alert('Settings:\n\nMusic: ' + (this.musicEnabled ? 'ON' : 'OFF') + '\nSFX: ' + (this.sfxEnabled ? 'ON' : 'OFF'));
    }

    updateCurrencyDisplay() {
        document.getElementById('gold-amount').textContent = this.gold;
        document.getElementById('gem-amount').textContent = this.gems;
    }

    // ========================================================================
    // VISUAL EFFECTS
    // ========================================================================

    createParticles(x, y, color, count) {
        for (let i = 0; i < count; i++) {
            this.particles.push({
                x, y,
                vx: (Math.random() - 0.5) * 4,
                vy: (Math.random() - 0.5) * 4,
                life: 500,
                maxLife: 500,
                color
            });
        }
    }

    createDamageNumber(x, y, value, color = '#ffffff') {
        this.particles.push({
            type: 'text',
            x, y: y - 20,
            text: typeof value === 'number' ? Math.floor(value) : value,
            vy: -2,
            life: 1000,
            maxLife: 1000,
            color
        });
    }

    updateParticles(deltaTime) {
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];

            if (p.type === 'text') {
                p.y += p.vy;
            } else {
                p.x += p.vx;
                p.y += p.vy;
                p.vy += 0.1; // Gravity
            }

            p.life -= deltaTime;

            if (p.life <= 0) {
                this.particles.splice(i, 1);
            }
        }
    }

    // ========================================================================
    // GAME LOOP & RENDERING
    // ========================================================================

    gameLoop(currentTime = 0) {
        requestAnimationFrame((time) => this.gameLoop(time));

        const deltaTime = currentTime - this.lastTime;
        this.lastTime = currentTime;

        if (this.gameState === 'playing') {
            this.update(deltaTime);
        }

        this.render();

        // FPS counter
        this.frameCount++;
        if (currentTime % 1000 < 16) {
            this.fps = this.frameCount;
            this.frameCount = 0;
        }
    }

    update(deltaTime) {
        if (!this.player) return;

        // Update player movement
        let moving = false;
        let moveX = 0;
        let moveY = 0;

        if (this.keys['w'] || this.keys['arrowup']) moveY -= 1;
        if (this.keys['s'] || this.keys['arrowdown']) moveY += 1;
        if (this.keys['a'] || this.keys['arrowleft']) moveX -= 1;
        if (this.keys['d'] || this.keys['arrowright']) moveX += 1;

        if (moveX !== 0 || moveY !== 0) {
            const length = Math.sqrt(moveX * moveX + moveY * moveY);
            moveX = (moveX / length) * this.player.speed;
            moveY = (moveY / length) * this.player.speed;

            const newX = this.player.x + moveX;
            const newY = this.player.y + moveY;

            if (this.isWalkable(newX, this.player.y)) {
                this.player.x = newX;
                moving = true;
            }
            if (this.isWalkable(this.player.x, newY)) {
                this.player.y = newY;
                moving = true;
            }
        }

        this.player.moving = moving;

        // Update camera
        this.camera.x = this.player.x - this.canvas.width / 2;
        this.camera.y = this.player.y - this.canvas.height / 2;

        // Check for stairs
        const tile = this.getTile(this.player.x, this.player.y);
        if (tile === 3) {
            this.nextFloor();
        }

        // Check for loot pickup
        for (const entity of this.entities) {
            if (entity.type === 'loot') {
                const dx = entity.x - this.player.x;
                const dy = entity.y - this.player.y;
                const dist = Math.sqrt(dx * dx + dy * dy);

                if (dist < 30) {
                    this.collectLoot(entity);
                    break;
                }
            }
        }

        // Update enemies
        this.updateEnemies(deltaTime);

        // Update cooldowns
        for (let i = 0; i < this.player.abilityCooldowns.length; i++) {
            if (this.player.abilityCooldowns[i] > 0) {
                this.player.abilityCooldowns[i] -= deltaTime;

                const cdEl = document.getElementById(`cd-${i + 1}`);
                if (cdEl) {
                    const seconds = Math.ceil(this.player.abilityCooldowns[i] / 1000);
                    cdEl.textContent = seconds > 0 ? seconds : '';

                    const abilityEl = document.getElementById(`ability-${i + 1}`);
                    if (abilityEl) {
                        if (seconds > 0) {
                            abilityEl.classList.add('on-cooldown');
                        } else {
                            abilityEl.classList.remove('on-cooldown');
                        }
                    }
                }
            }
        }

        if (this.player.attackCooldown > 0) {
            this.player.attackCooldown -= deltaTime;
        }

        if (this.player.invulnerable > 0) {
            this.player.invulnerable -= deltaTime;
        }

        // Update particles
        this.updateParticles(deltaTime);
        this.updateProjectiles(deltaTime);

        // Auto-save every 10 seconds
        if (Math.floor(currentTime / 10000) > Math.floor((currentTime - deltaTime) / 10000)) {
            this.saveGame();
        }
    }

    render() {
        if (!this.ctx || this.gameState !== 'playing') return;

        // Clear
        this.ctx.fillStyle = '#000000';
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

        // Render dungeon
        this.renderDungeon();

        // Render entities
        this.renderEntities();

        // Render player
        this.renderPlayer();

        // Render projectiles
        this.renderProjectiles();

        // Render particles
        this.renderParticles();

        // Render minimap
        this.renderMinimap();
    }

    renderDungeon() {
        const startX = Math.floor(this.camera.x / this.tileSize);
        const startY = Math.floor(this.camera.y / this.tileSize);
        const endX = startX + this.viewWidth + 2;
        const endY = startY + this.viewHeight + 2;

        for (let y = Math.max(0, startY); y < Math.min(this.dungeon.height, endY); y++) {
            for (let x = Math.max(0, startX); x < Math.min(this.dungeon.width, endX); x++) {
                const tile = this.dungeon.tiles[y][x];
                const screenX = x * this.tileSize - this.camera.x;
                const screenY = y * this.tileSize - this.camera.y;

                if (tile === 0) {
                    // Floor
                    this.ctx.fillStyle = '#2a2a2a';
                    this.ctx.fillRect(screenX, screenY, this.tileSize, this.tileSize);
                    this.ctx.strokeStyle = '#1a1a1a';
                    this.ctx.strokeRect(screenX, screenY, this.tileSize, this.tileSize);
                } else if (tile === 1) {
                    // Wall
                    this.ctx.fillStyle = '#4a4a4a';
                    this.ctx.fillRect(screenX, screenY, this.tileSize, this.tileSize);
                    this.ctx.strokeStyle = '#3a3a3a';
                    this.ctx.strokeRect(screenX, screenY, this.tileSize, this.tileSize);
                } else if (tile === 3) {
                    // Stairs
                    this.ctx.fillStyle = '#2a2a2a';
                    this.ctx.fillRect(screenX, screenY, this.tileSize, this.tileSize);
                    this.ctx.fillStyle = '#ffd700';
                    this.ctx.font = '24px Arial';
                    this.ctx.textAlign = 'center';
                    this.ctx.textBaseline = 'middle';
                    this.ctx.fillText('🚪', screenX + this.tileSize / 2, screenY + this.tileSize / 2);
                }
            }
        }
    }

    renderEntities() {
        for (const entity of this.entities) {
            const screenX = entity.x - this.camera.x;
            const screenY = entity.y - this.camera.y;

            if (entity.type === 'enemy') {
                // Enemy
                this.ctx.font = '28px Arial';
                this.ctx.textAlign = 'center';
                this.ctx.textBaseline = 'middle';
                this.ctx.fillText(entity.icon, screenX, screenY);

                // HP bar
                const hpPercent = entity.hp / entity.maxHp;
                this.ctx.fillStyle = '#ff0000';
                this.ctx.fillRect(screenX - 14, screenY - 20, 28 * hpPercent, 4);
                this.ctx.strokeStyle = '#000000';
                this.ctx.strokeRect(screenX - 14, screenY - 20, 28, 4);
            } else if (entity.type === 'loot') {
                // Loot
                this.ctx.font = '24px Arial';
                this.ctx.textAlign = 'center';
                this.ctx.textBaseline = 'middle';

                // Glow effect based on rarity
                const glowColors = {
                    common: 'rgba(255, 255, 255, 0.3)',
                    rare: 'rgba(59, 130, 246, 0.5)',
                    epic: 'rgba(168, 85, 247, 0.5)',
                    legendary: 'rgba(255, 107, 0, 0.7)'
                };

                this.ctx.shadowBlur = 10;
                this.ctx.shadowColor = glowColors[entity.rarity] || glowColors.common;
                this.ctx.fillText(entity.icon, screenX, screenY);
                this.ctx.shadowBlur = 0;
            }
        }
    }

    renderPlayer() {
        const screenX = this.player.x - this.camera.x;
        const screenY = this.player.y - this.camera.y;

        // Player glow
        this.ctx.shadowBlur = 15;
        this.ctx.shadowColor = this.player.invulnerable > 0 ? 'rgba(255, 255, 0, 0.8)' : 'rgba(0, 200, 255, 0.5)';

        // Player icon based on class
        const classIcons = {
            warrior: '⚔️',
            rogue: '🗡️',
            mage: '🔮',
            paladin: '🛡️'
        };

        this.ctx.font = '28px Arial';
        this.ctx.textAlign = 'center';
        this.ctx.textBaseline = 'middle';
        this.ctx.fillText(classIcons[this.player.type] || '🧙', screenX, screenY);

        this.ctx.shadowBlur = 0;
    }

    renderProjectiles() {
        for (const proj of this.projectiles) {
            const screenX = proj.x - this.camera.x;
            const screenY = proj.y - this.camera.y;

            this.ctx.fillStyle = '#ff6b35';
            this.ctx.shadowBlur = 10;
            this.ctx.shadowColor = '#ff6b35';
            this.ctx.beginPath();
            this.ctx.arc(screenX, screenY, 4, 0, Math.PI * 2);
            this.ctx.fill();
            this.ctx.shadowBlur = 0;
        }
    }

    renderParticles() {
        for (const p of this.particles) {
            const screenX = p.x - this.camera.x;
            const screenY = p.y - this.camera.y;
            const alpha = p.life / p.maxLife;

            if (p.type === 'text') {
                this.ctx.font = 'bold 16px Arial';
                this.ctx.textAlign = 'center';
                this.ctx.fillStyle = p.color;
                this.ctx.globalAlpha = alpha;
                this.ctx.fillText(p.text, screenX, screenY);
                this.ctx.globalAlpha = 1;
            } else {
                this.ctx.fillStyle = p.color;
                this.ctx.globalAlpha = alpha;
                this.ctx.fillRect(screenX, screenY, 3, 3);
                this.ctx.globalAlpha = 1;
            }
        }
    }

    renderMinimap() {
        if (!this.minimapCtx) return;

        const scale = 3;
        this.minimapCtx.fillStyle = '#000000';
        this.minimapCtx.fillRect(0, 0, 150, 150);

        const startX = Math.floor(this.player.x / this.tileSize) - 25;
        const startY = Math.floor(this.player.y / this.tileSize) - 25;

        for (let y = 0; y < 50; y++) {
            for (let x = 0; x < 50; x++) {
                const worldX = startX + x;
                const worldY = startY + y;

                if (worldX >= 0 && worldX < this.dungeon.width &&
                    worldY >= 0 && worldY < this.dungeon.height) {
                    const tile = this.dungeon.tiles[worldY][worldX];

                    if (tile === 0) {
                        this.minimapCtx.fillStyle = '#4a4a4a';
                        this.minimapCtx.fillRect(x * scale, y * scale, scale, scale);
                    } else if (tile === 3) {
                        this.minimapCtx.fillStyle = '#ffd700';
                        this.minimapCtx.fillRect(x * scale, y * scale, scale, scale);
                    }
                }
            }
        }

        // Player
        this.minimapCtx.fillStyle = '#00d4ff';
        this.minimapCtx.fillRect(25 * scale - 1, 25 * scale - 1, scale + 2, scale + 2);

        // Enemies
        for (const entity of this.entities) {
            if (entity.type === 'enemy') {
                const mapX = Math.floor((entity.x / this.tileSize) - startX) * scale;
                const mapY = Math.floor((entity.y / this.tileSize) - startY) * scale;

                if (mapX >= 0 && mapX < 150 && mapY >= 0 && mapY < 150) {
                    this.minimapCtx.fillStyle = '#ff0000';
                    this.minimapCtx.fillRect(mapX, mapY, scale, scale);
                }
            }
        }
    }

    nextFloor() {
        this.floor++;
        this.generateDungeon();
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + 30); // Heal between floors
        this.updatePlayerStats();
        this.playSound('stairs');

        // Bonus every 5 floors
        if (this.floor % 5 === 0) {
            this.gems += 5;
            this.saveToLocalStorage();
            this.updateCurrencyDisplay();
        }
    }

    // ========================================================================
    // AUDIO SYSTEM
    // ========================================================================

    playSound(name) {
        if (!this.sfxEnabled) return;

        // In production, load actual audio files
        // For now, this is a placeholder
        console.log(`Playing sound: ${name}`);
    }

    // ========================================================================
    // SAVE SYSTEM
    // ========================================================================

    saveGame() {
        if (!this.player) return;

        const saveData = {
            version: '1.0',
            timestamp: Date.now(),
            floor: this.floor,
            player: {
                type: this.player.type,
                level: this.player.level,
                xp: this.player.xp,
                xpToLevel: this.player.xpToLevel,
                inventory: this.player.inventory,
                equipment: this.player.equipment
            }
        };

        localStorage.setItem('dungeonEternalSave', JSON.stringify(saveData));
    }

    loadGame() {
        const saveData = localStorage.getItem('dungeonEternalSave');
        if (saveData) {
            try {
                return JSON.parse(saveData);
            } catch (e) {
                console.error('Failed to load save data', e);
                return null;
            }
        }
        return null;
    }

    loadGameData() {
        // Load persistent data
        const gold = localStorage.getItem('gold');
        const gems = localStorage.getItem('gems');

        if (gold) this.gold = parseInt(gold);
        if (gems) this.gems = parseInt(gems);
    }

    saveToLocalStorage() {
        localStorage.setItem('gold', this.gold.toString());
        localStorage.setItem('gems', this.gems.toString());
    }

    // ========================================================================
    // LEADERBOARD SYSTEM
    // ========================================================================

    getLeaderboard(type) {
        const key = `leaderboard_${type}`;
        const data = localStorage.getItem(key);

        if (data) {
            try {
                return JSON.parse(data);
            } catch (e) {
                return this.getDefaultLeaderboard();
            }
        }

        return this.getDefaultLeaderboard();
    }

    getDefaultLeaderboard() {
        return [
            { name: 'DragonSlayer', floor: 50 },
            { name: 'ShadowBlade', floor: 45 },
            { name: 'MysticMage', floor: 42 },
            { name: 'IronKnight', floor: 38 },
            { name: 'StealthMaster', floor: 35 },
            { name: 'FireWizard', floor: 32 },
            { name: 'BattleAxe', floor: 30 },
            { name: 'NightCrawler', floor: 28 },
            { name: 'HolyPaladin', floor: 25 },
            { name: 'DarkRogue', floor: 22 }
        ];
    }

    submitScore() {
        const leaderboard = this.getLeaderboard('global');
        const playerName = localStorage.getItem('playerName') || 'Hero' + Math.floor(Math.random() * 1000);

        leaderboard.push({ name: playerName, floor: this.floor });
        leaderboard.sort((a, b) => b.floor - a.floor);
        leaderboard.splice(100); // Keep top 100

        localStorage.setItem('leaderboard_global', JSON.stringify(leaderboard));
        localStorage.setItem('playerName', playerName);
    }
}

// ============================================================================
// INITIALIZE GAME
// ============================================================================

let game;

window.addEventListener('load', () => {
    game = new Game();
});

// Prevent context menu on canvas
document.addEventListener('contextmenu', (e) => {
    if (e.target.tagName === 'CANVAS') {
        e.preventDefault();
    }
});
