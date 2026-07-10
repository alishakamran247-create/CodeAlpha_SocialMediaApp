const API = 'http://localhost:3002/api';

let currentUser = JSON.parse(localStorage.getItem('socialUser')) || null;
let authMode = 'login';
let activePostId = null;
let viewingProfileId = null;

document.addEventListener('DOMContentLoaded', () => {
  updateAuthUI();
  loadFeed();
});

// ---------- AUTH ----------
function updateAuthUI() {
  const authArea = document.getElementById('authArea');
  const userArea = document.getElementById('userArea');
  const createBox = document.getElementById('createPostBox');
  if (currentUser) {
    authArea.style.display = 'none';
    userArea.style.display = 'inline-flex';
    document.getElementById('userName').textContent = currentUser.name;
    document.getElementById('userAvatar').src = currentUser.avatar;
    createBox.style.display = 'block';
  } else {
    authArea.style.display = 'inline-flex';
    userArea.style.display = 'none';
    createBox.style.display = 'none';
  }
}

document.getElementById('loginBtn').onclick = () => openAuthModal('login');
document.getElementById('registerBtn').onclick = () => openAuthModal('register');

function openAuthModal(mode) {
  authMode = mode;
  document.getElementById('authTitle').textContent = mode === 'login' ? 'Login' : 'Register';
  document.getElementById('authName').style.display = mode === 'register' ? 'block' : 'none';
  document.getElementById('authSubmit').textContent = mode === 'login' ? 'Login' : 'Register';
  document.getElementById('authError').textContent = '';
  document.getElementById('authModal').classList.remove('hidden');
}

document.getElementById('closeAuth').onclick = () => {
  document.getElementById('authModal').classList.add('hidden');
};

document.getElementById('authSubmit').onclick = async () => {
  const name = document.getElementById('authName').value;
  const email = document.getElementById('authEmail').value;
  const password = document.getElementById('authPassword').value;
  const errorEl = document.getElementById('authError');

  const endpoint = authMode === 'login' ? '/login' : '/register';
  const body = authMode === 'login' ? { email, password } : { name, email, password };

  const res = await fetch(`${API}${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const data = await res.json();

  if (!res.ok) {
    errorEl.textContent = data.error || 'Something went wrong';
    return;
  }

  currentUser = data;
  localStorage.setItem('socialUser', JSON.stringify(currentUser));
  updateAuthUI();
  document.getElementById('authModal').classList.add('hidden');
  loadFeed();
};

document.getElementById('logoutBtn').onclick = () => {
  currentUser = null;
  localStorage.removeItem('socialUser');
  updateAuthUI();
  showFeedView();
  loadFeed();
};

// ---------- FEED ----------
async function loadFeed() {
  const viewerId = currentUser ? currentUser.id : 0;
  const res = await fetch(`${API}/posts?viewer_id=${viewerId}`);
  const posts = await res.json();
  renderPosts(posts, document.getElementById('feedList'));
}

function renderPosts(posts, container) {
  container.innerHTML = '';
  if (posts.length === 0) {
    container.innerHTML = '<p style="text-align:center;color:#888;">No posts yet.</p>';
    return;
  }
  posts.forEach(p => {
    const div = document.createElement('div');
    div.className = 'post-card';
    div.innerHTML = `
      <div class="post-header" onclick="viewProfile(${p.user_id})">
        <img class="avatar-sm" src="${p.author_avatar}">
        <b>${p.author_name}</b>
      </div>
      <div class="post-content">${escapeHtml(p.content)}</div>
      ${p.image ? `<img class="post-image" src="${p.image}">` : ''}
      <div class="post-actions">
        <button class="${p.liked_by_viewer ? 'liked' : ''}" onclick="toggleLike(${p.id}, this)">
          ❤ <span>${p.like_count}</span>
        </button>
        <button onclick="openComments(${p.id})">💬 ${p.comment_count} Comments</button>
      </div>
    `;
    container.appendChild(div);
  });
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

// ---------- CREATE POST ----------
document.getElementById('postSubmit').onclick = async () => {
  if (!currentUser) return alert('Please login first');
  const content = document.getElementById('postContent').value.trim();
  const image = document.getElementById('postImage').value.trim();
  if (!content) return alert('Write something first');

  await fetch(`${API}/posts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ user_id: currentUser.id, content, image })
  });

  document.getElementById('postContent').value = '';
  document.getElementById('postImage').value = '';
  loadFeed();
};

// ---------- LIKES ----------
async function toggleLike(postId, btn) {
  if (!currentUser) return alert('Please login first');
  const res = await fetch(`${API}/posts/${postId}/like`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ user_id: currentUser.id })
  });
  const data = await res.json();
  const countSpan = btn.querySelector('span');
  let count = parseInt(countSpan.textContent);
  if (data.liked) {
    btn.classList.add('liked');
    countSpan.textContent = count + 1;
  } else {
    btn.classList.remove('liked');
    countSpan.textContent = count - 1;
  }
}

// ---------- COMMENTS ----------
async function openComments(postId) {
  activePostId = postId;
  document.getElementById('commentsModal').classList.remove('hidden');
  await loadComments(postId);
}

async function loadComments(postId) {
  const res = await fetch(`${API}/posts/${postId}/comments`);
  const comments = await res.json();
  const list = document.getElementById('commentsList');
  list.innerHTML = '';
  if (comments.length === 0) {
    list.innerHTML = '<p style="color:#888;">No comments yet.</p>';
  }
  comments.forEach(c => {
    const div = document.createElement('div');
    div.className = 'comment-item';
    div.innerHTML = `
      <img class="avatar-sm" src="${c.author_avatar}">
      <div><b>${c.author_name}</b><br>${escapeHtml(c.content)}</div>
    `;
    list.appendChild(div);
  });
}

document.getElementById('closeComments').onclick = () => {
  document.getElementById('commentsModal').classList.add('hidden');
  loadFeed(); // refresh comment counts
};

document.getElementById('commentSubmit').onclick = async () => {
  if (!currentUser) return alert('Please login first');
  const text = document.getElementById('commentText').value.trim();
  if (!text) return;

  await fetch(`${API}/posts/${activePostId}/comments`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ user_id: currentUser.id, content: text })
  });

  document.getElementById('commentText').value = '';
  loadComments(activePostId);
};

// ---------- PROFILE ----------
document.getElementById('profileBtn').onclick = () => {
  if (!currentUser) return alert('Please login first');
  viewProfile(currentUser.id);
};

document.getElementById('backToFeed').onclick = showFeedView;

function showFeedView() {
  document.getElementById('feedView').style.display = 'block';
  document.getElementById('profileView').style.display = 'none';
}

async function viewProfile(userId) {
  viewingProfileId = userId;
  document.getElementById('feedView').style.display = 'none';
  document.getElementById('profileView').style.display = 'block';

  const res = await fetch(`${API}/users/${userId}`);
  const user = await res.json();

  document.getElementById('profileAvatar').src = user.avatar;
  document.getElementById('profileName').textContent = user.name;
  document.getElementById('profileBio').textContent = user.bio || '';
  document.getElementById('followerCount').textContent = user.followers;
  document.getElementById('followingCount').textContent = user.following;

  const followBtn = document.getElementById('followBtn');
  if (currentUser && currentUser.id !== userId) {
    followBtn.style.display = 'inline-block';
    const statusRes = await fetch(`${API}/users/${userId}/is-following/${currentUser.id}`);
    const status = await statusRes.json();
    followBtn.textContent = status.following ? 'Unfollow' : 'Follow';
    followBtn.onclick = async () => {
      const r = await fetch(`${API}/users/${userId}/follow`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ follower_id: currentUser.id })
      });
      const d = await r.json();
      followBtn.textContent = d.following ? 'Unfollow' : 'Follow';
      viewProfile(userId); // refresh counts
    };
  } else {
    followBtn.style.display = 'none';
  }

  const postsRes = await fetch(`${API}/users/${userId}/posts`);
  const posts = await postsRes.json();
  renderPosts(posts, document.getElementById('profilePosts'));
}