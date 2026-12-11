const http = require("http");
const { WebSocketServer } = require("ws");

const PORT = process.env.PORT || 8080;
const MAP_SIZE = 4000;
const FOOD_COUNT = 350;

const server = http.createServer((req, res) => {
  res.writeHead(200, { "Content-Type": "text/plain" });
  res.end("Jelly.io WebSocket Server Running");
});

const wss = new WebSocketServer({ server });

const players = new Map();
const foods = [];
const colors = ["#ff4757", "#2ed573", "#1e90ff", "#ffa502", "#eccc68", "#a55eea", "#ff6b81", "#00d2d3"];

function randomColor() {
  return colors[Math.floor(Math.random() * colors.length)];
}

function spawnFood(id) {
  return {
    id,
    x: Math.random() * MAP_SIZE,
    y: Math.random() * MAP_SIZE,
    color: randomColor(),
    r: 8 + Math.random() * 4
  };
}

for (let i = 0; i < FOOD_COUNT; i++) foods.push(spawnFood(i));

wss.on("connection", (ws) => {
  const id = Math.random().toString(36).substring(2, 9);
  players.set(id, {
    id,
    name: "Jelly",
    x: 500 + Math.random() * (MAP_SIZE - 1000),
    y: 500 + Math.random() * (MAP_SIZE - 1000),
    vx: 0,
    vy: 0,
    mass: 400,
    color: randomColor()
  });

  ws.send(JSON.stringify({ type: "init", id, mapSize: MAP_SIZE, foods }));

  ws.on("message", (raw) => {
    try {
      const msg = JSON.parse(raw);
      const p = players.get(id);
      if (!p) return;

      if (msg.type === "join") {
        p.name = (msg.name || "Jelly").slice(0, 14);
      } else if (msg.type === "move") {
        const radius = Math.sqrt(p.mass);
        const maxSpeed = Math.max(2.5, 11 - radius * 0.035);
        const mag = Math.hypot(msg.dx, msg.dy);
        if (mag > 0.01) {
          const clamped = Math.min(1, mag);
          p.vx = (msg.dx / mag) * maxSpeed * clamped;
          p.vy = (msg.dy / mag) * maxSpeed * clamped;
        } else {
          p.vx *= 0.85;
          p.vy *= 0.85;
        }
      }
    } catch (e) {}
  });

  ws.on("close", () => {
    players.delete(id);
  });
});

setInterval(() => {
  const playerList = Array.from(players.values());

  for (const p of playerList) {
    const r = Math.sqrt(p.mass);
    p.x = Math.max(r, Math.min(MAP_SIZE - r, p.x + p.vx));
    p.y = Math.max(r, Math.min(MAP_SIZE - r, p.y + p.vy));

    for (let i = 0; i < foods.length; i++) {
      const f = foods[i];
      if (Math.hypot(p.x - f.x, p.y - f.y) < r + f.r * 0.5) {
        p.mass += 18;
        foods[i] = spawnFood(f.id);
        broadcast({ type: "food", food: foods[i] });
      }
    }
  }

  for (let i = 0; i < playerList.length; i++) {
    for (let j = i + 1; j < playerList.length; j++) {
      const a = playerList[i];
      const b = playerList[j];
      const ra = Math.sqrt(a.mass);
      const rb = Math.sqrt(b.mass);
      const dist = Math.hypot(a.x - b.x, a.y - b.y);

      if (a.mass > b.mass * 1.15 && dist < ra - rb * 0.4) {
        a.mass += b.mass * 0.85;
        respawn(b);
      } else if (b.mass > a.mass * 1.15 && dist < rb - ra * 0.4) {
        b.mass += a.mass * 0.85;
        respawn(a);
      }
    }
  }

  broadcast({ type: "state", players: playerList });
}, 1000 / 30);

function respawn(p) {
  p.mass = 400;
  p.x = 400 + Math.random() * (MAP_SIZE - 800);
  p.y = 400 + Math.random() * (MAP_SIZE - 800);
}

function broadcast(obj) {
  const str = JSON.stringify(obj);
  wss.clients.forEach((client) => {
    if (client.readyState === 1) client.send(str);
  });
}

server.listen(PORT, () => console.log(`Jelly server listening on ${PORT}`));
