const express = require('express');
const cors = require('cors');
const crypto = require('crypto');
const db = require('./db');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

function hashPassword(pw) {
  return crypto.createHash('sha256').update(pw).digest('hex');
}

// ---------- AUTH ----------
app.post('/api/register', (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password) return res.status(400).json({ error: 'All fields required' });
  try {
    const stmt = db.prepare('INSERT INTO users (name, email, password, avatar) VALUES (?, ?, ?, ?)');
    const avatar = `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(email)}`;
    const info = stmt.run(name, email, hashPassword(password), avatar);
    res.json({ id: info.lastInsertRowid, name, email, avatar, bio: '' });
  } catch (e) {
    if (e.message.includes('UNIQUE')) return res.status(409).json({ error: 'Email already registered' });
    res.status(500).json({ error: 'Server error' });
  }
});

app.post('/api/login', (req, res) => {
  const { email, password } = req.body;
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user || user.password !== hashPassword(password)) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }
  res.json({ id: user.id, name: user.name, email: user.email, avatar: user.avatar, bio: user.bio });
});

// ---------- POSTS / FEED ----------
app.post('/api/posts', (req, res) => {
  const { user_id, content, image } = req.body;
  if (!user_id || !content) return res.status(400).json({ error: 'user_id and content required' });
  const info = db.prepare('INSERT INTO posts (user_id, content, image) VALUES (?, ?, ?)').run(user_id, content, image || null);
  res.json({ id: info.lastInsertRowid });
});

app.get('/api/posts', (req, res) => {
  const viewerId = req.query.viewer_id || 0;
  const posts = db.prepare(`
    SELECT p.*, u.name AS author_name, u.avatar AS author_avatar,
      (SELECT COUNT(*) FROM likes WHERE post_id = p.id) AS like_count,
      (SELECT COUNT(*) FROM comments WHERE post_id = p.id) AS comment_count,
      EXISTS(SELECT 1 FROM likes WHERE post_id = p.id AND user_id = ?) AS liked_by_viewer
    FROM posts p JOIN users u ON p.user_id = u.id
    ORDER BY p.created_at DESC
  `).all(viewerId);
  res.json(posts);
});

app.get('/api/users/:id/posts', (req, res) => {
  const posts = db.prepare(`
    SELECT p.*, u.name AS author_name, u.avatar AS author_avatar,
      (SELECT COUNT(*) FROM likes WHERE post_id = p.id) AS like_count,
      (SELECT COUNT(*) FROM comments WHERE post_id = p.id) AS comment_count
    FROM posts p JOIN users u ON p.user_id = u.id
    WHERE p.user_id = ?
    ORDER BY p.created_at DESC
  `).all(req.params.id);
  res.json(posts);
});

// ---------- LIKES ----------
app.post('/api/posts/:id/like', (req, res) => {
  const { user_id } = req.body;
  const postId = req.params.id;
  const existing = db.prepare('SELECT * FROM likes WHERE user_id = ? AND post_id = ?').get(user_id, postId);
  if (existing) {
    db.prepare('DELETE FROM likes WHERE user_id = ? AND post_id = ?').run(user_id, postId);
    res.json({ liked: false });
  } else {
    db.prepare('INSERT INTO likes (user_id, post_id) VALUES (?, ?)').run(user_id, postId);
    res.json({ liked: true });
  }
});

// ---------- COMMENTS ----------
app.post('/api/posts/:id/comments', (req, res) => {
  const { user_id, content } = req.body;
  if (!content) return res.status(400).json({ error: 'Content required' });
  const info = db.prepare('INSERT INTO comments (post_id, user_id, content) VALUES (?, ?, ?)').run(req.params.id, user_id, content);
  res.json({ id: info.lastInsertRowid });
});

app.get('/api/posts/:id/comments', (req, res) => {
  const comments = db.prepare(`
    SELECT c.*, u.name AS author_name, u.avatar AS author_avatar
    FROM comments c JOIN users u ON c.user_id = u.id
    WHERE c.post_id = ?
    ORDER BY c.created_at ASC
  `).all(req.params.id);
  res.json(comments);
});

// ---------- FOLLOW SYSTEM ----------
app.post('/api/users/:id/follow', (req, res) => {
  const { follower_id } = req.body;
  const followingId = req.params.id;
  if (String(follower_id) === String(followingId)) return res.status(400).json({ error: "Can't follow yourself" });

  const existing = db.prepare('SELECT * FROM follows WHERE follower_id = ? AND following_id = ?').get(follower_id, followingId);
  if (existing) {
    db.prepare('DELETE FROM follows WHERE follower_id = ? AND following_id = ?').run(follower_id, followingId);
    res.json({ following: false });
  } else {
    db.prepare('INSERT INTO follows (follower_id, following_id) VALUES (?, ?)').run(follower_id, followingId);
    res.json({ following: true });
  }
});

app.get('/api/users/:id', (req, res) => {
  const user = db.prepare('SELECT id, name, email, avatar, bio FROM users WHERE id = ?').get(req.params.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  const followers = db.prepare('SELECT COUNT(*) AS c FROM follows WHERE following_id = ?').get(req.params.id).c;
  const following = db.prepare('SELECT COUNT(*) AS c FROM follows WHERE follower_id = ?').get(req.params.id).c;
  res.json({ ...user, followers, following });
});

app.get('/api/users/:id/is-following/:viewerId', (req, res) => {
  const row = db.prepare('SELECT * FROM follows WHERE follower_id = ? AND following_id = ?').get(req.params.viewerId, req.params.id);
  res.json({ following: !!row });
});

app.get('/api/users', (req, res) => {
  const search = req.query.search || '';
  const users = db.prepare('SELECT id, name, avatar FROM users WHERE name LIKE ?').all(`%${search}%`);
  res.json(users);
});

const PORT = process.env.PORT || 3002;
app.listen(PORT, () => console.log(`Social app server running on http://localhost:${PORT}`));