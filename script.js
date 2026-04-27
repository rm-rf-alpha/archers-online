/**
 * ARCHERS ONLINE P2P - PeerJS Integration
 */

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// UI Elements
const uiP1Health = document.getElementById('p1-health');
const uiP2Health = document.getElementById('p2-health');
const uiMessages = document.getElementById('game-messages');
const lobby = document.getElementById('lobby-overlay');

// Game Constants
const GRAVITY = 0.25;
const GROUND_HEIGHT = 80;
const MAX_POWER = 22;
const POWER_FACTOR = 0.15;
const DAMAGE = 25;

// Network State
let peer = new Peer();
let conn = null;
let myRole = null; // 'P1' ou 'P2'
let isMyTurn = false;

// Game Entities
let arrows = [];
let particles = [];
let gameOver = false;

// Classes (Archer, Arrow, Particle) permanecem com lógica similar
class Particle {
    constructor(x, y, color) {
        this.x = x; this.y = y;
        this.vx = (Math.random() - 0.5) * 4;
        this.vy = (Math.random() - 0.5) * 6 - 2;
        this.life = 50;
        this.color = color;
    }
    update() { this.vy += 0.1; this.x += this.vx; this.y += this.vy; this.life--; }
    draw() { ctx.fillStyle = this.color; ctx.globalAlpha = this.life/50; ctx.fillRect(this.x, this.y, 2, 2); ctx.globalAlpha = 1; }
}

class Arrow {
    constructor(x, y, v0, angle, color, ownerRole) {
        this.x = x; this.y = y;
        const rad = angle * Math.PI / 180;
        this.vx = v0 * Math.cos(rad);
        this.vy = -v0 * Math.sin(rad);
        this.color = color;
        this.ownerRole = ownerRole;
        this.isAlive = true;
    }
    update() {
        this.vy += GRAVITY; this.x += this.vx; this.y += this.vy;
        if (this.y > canvas.height - GROUND_HEIGHT) this.isAlive = false;
    }
    draw() {
        ctx.fillStyle = this.color;
        ctx.beginPath(); ctx.arc(this.x, this.y, 3, 0, Math.PI*2); ctx.fill();
    }
}

class Archer {
    constructor(x, y, color, name, role) {
        this.x = x; this.y = y;
        this.width = 40; this.height = 60;
        this.color = color; this.name = name;
        this.hp = 100; this.angle = (role === 'P1') ? 45 : 135;
        this.role = role;
    }
    draw() {
        ctx.fillStyle = this.color;
        ctx.fillRect(this.x, this.y - this.height, this.width, this.height);
        // Desenha o arco
        ctx.strokeStyle = "white"; ctx.lineWidth = 3; ctx.beginPath();
        ctx.moveTo(this.x + 20, this.y - 30);
        const tx = (this.x + 20) + Math.cos(this.angle * Math.PI / 180) * 40;
        const ty = (this.y - 30) - Math.sin(this.angle * Math.PI / 180) * 40;
        ctx.lineTo(tx, ty); ctx.stroke();
    }
    getHitbox() { return { x: this.x, y: this.y - 80, w: 40, h: 80 }; }
}

let p1 = new Archer(100, 0, "#00d4ff", "Spark", "P1");
let p2 = new Archer(0, 0, "#ffcc00", "Volt", "P2");

function resize() {
    canvas.width = canvas.offsetWidth;
    canvas.height = canvas.offsetHeight;
    p1.y = canvas.height - GROUND_HEIGHT;
    p2.y = canvas.height - GROUND_HEIGHT;
    p2.x = canvas.width - 140;
}
window.addEventListener('resize', resize);
resize();

// --- Lógica Multiplayer ---

peer.on('open', (id) => { document.getElementById('my-id').innerText = id; });

// HOST (P1) recebe conexão
peer.on('connection', (c) => {
    conn = c;
    myRole = 'P1';
    isMyTurn = true;
    setupChat();
    lobby.style.display = 'none';
});

// JOIN (P2) inicia conexão
document.getElementById('btn-join').onclick = () => {
    const peerId = document.getElementById('peer-id-input').value;
    conn = peer.connect(peerId);
    myRole = 'P2';
    isMyTurn = false;
    setupChat();
    lobby.style.display = 'none';
};

function setupChat() {
    conn.on('data', (data) => {
        if (data.type === 'SHOT') {
            const shooter = (myRole === 'P1') ? p2 : p1;
            shooter.angle = data.angle;
            arrows.push(new Arrow(data.x, data.y, data.pwr, data.angle, shooter.color, data.role));
            uiMessages.innerText = "Sua vez!";
            isMyTurn = true;
        }
    });
}

// --- Input e Gameplay ---
let isDragging = false, dragStartX, dragStartY, curPwr, curAng;

function getMousePos(e) {
    const rect = canvas.getBoundingClientRect();
    return { x: (e.clientX || (e.touches && e.touches[0].clientX)) - rect.left, 
             y: (e.clientY || (e.touches && e.touches[0].clientY)) - rect.top };
}

canvas.onmousedown = canvas.ontouchstart = (e) => {
    if (!isMyTurn || gameOver || !conn) return;
    const pos = getMousePos(e);
    const me = (myRole === 'P1') ? p1 : p2;
    const dx = pos.x - (me.x + 20);
    const dy = pos.y - (me.y - 30);
    if (Math.sqrt(dx*dx + dy*dy) < 60) {
        isDragging = true;
        dragStartX = me.x + 20; dragStartY = me.y - 30;
    }
};

window.onmousemove = window.ontouchmove = (e) => {
    if (!isDragging) return;
    const pos = getMousePos(e);
    const dx = dragStartX - pos.x;
    const dy = dragStartY - pos.y;
    curPwr = Math.min(Math.sqrt(dx*dx + dy*dy) * POWER_FACTOR, MAX_POWER);
    curAng = Math.atan2(dy, dx) * 180 / Math.PI;
    if (myRole === 'P1') p1.angle = curAng; else p2.angle = curAng;
};

window.onmouseup = window.ontouchend = () => {
    if (!isDragging) return;
    isDragging = false;
    if (curPwr > 3) {
        arrows.push(new Arrow(dragStartX, dragStartY, curPwr, curAng, (myRole === 'P1' ? p1.color : p2.color), myRole));
        conn.send({ type: 'SHOT', x: dragStartX, y: dragStartY, pwr: curPwr, angle: curAng, role: myRole });
        isMyTurn = false;
        uiMessages.innerText = "Aguardando oponente...";
    }
};

function update() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#333"; ctx.fillRect(0, canvas.height - GROUND_HEIGHT, canvas.width, GROUND_HEIGHT);
    
    p1.draw(); p2.draw();

    arrows.forEach((a, i) => {
        a.update(); a.draw();
        const target = (a.ownerRole === 'P1') ? p2 : p1;
        const hb = target.getHitbox();
        
        if (a.x > hb.x && a.x < hb.x + hb.w && a.y > hb.y && a.y < hb.y + hb.h) {
            target.hp -= DAMAGE;
            for(let j=0; j<10; j++) particles.push(new Particle(a.x, a.y, "#ff1111"));
            arrows.splice(i, 1);
            uiP1Health.style.width = p1.hp + '%';
            uiP2Health.style.width = p2.hp + '%';
            if (target.hp <= 0) { gameOver = true; uiMessages.innerText = "FIM DE JOGO!"; }
        }
        if (a.y > canvas.height - GROUND_HEIGHT) arrows.splice(i, 1);
    });

    particles.forEach((p, i) => { p.update(); p.draw(); if(p.life <= 0) particles.splice(i, 1); });
    requestAnimationFrame(update);
}
update();