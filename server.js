
const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const bcrypt = require("bcryptjs");
const session = require("express-session");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.json());
app.use(express.static("public"));

app.use(session({
  secret: process.env.SESSION_SECRET || "pulse-secret-change-this",
  resave: false,
  saveUninitialized: false,
  cookie: { secure: false, httpOnly: true }
}));

const users = new Map();
const messages = [];

app.post("/api/register", async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password || password.length < 6)
    return res.status(400).json({ error: "Проверьте данные" });

  if (users.has(username))
    return res.status(409).json({ error: "Имя уже занято" });

  const hash = await bcrypt.hash(password, 10);
  users.set(username, { username, password: hash });
  req.session.username = username;
  res.json({ username });
});

app.post("/api/login", async (req, res) => {
  const { username, password } = req.body;
  const user = users.get(username);

  if (!user || !(await bcrypt.compare(password, user.password)))
    return res.status(401).json({ error: "Неверные данные" });

  req.session.username = username;
  res.json({ username });
});

app.get("/api/me", (req, res) => {
  res.json({ username: req.session.username || null });
});

io.on("connection", socket => {
  socket.on("join", username => {
    if (!users.has(username)) return;
    socket.username = username;
    socket.join(username);
  });

  socket.on("message", data => {
    if (!socket.username || !data.to || !data.text) return;

    const message = {
      from: socket.username,
      to: data.to,
      text: String(data.text).slice(0, 3000),
      time: Date.now()
    };

    messages.push(message);
    io.to(data.to).emit("message", message);
    socket.emit("message", message);
  });
});

app.get("/api/users", (req, res) => {
  res.json([...users.keys()]);
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, "0.0.0.0", () => {
  console.log("PULSE запущен на порту " + PORT);
});

