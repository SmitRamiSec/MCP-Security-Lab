const $ = (selector) => document.querySelector(selector);
const welcome = $('#welcome'), messages = $('#messages'), area = $('#chat-area'), input = $('#message-input');
const auth = $('#auth-dialog'), profile = $('#profile-dialog'), settings = $('#settings-dialog');
const style = document.createElement('style'); style.textContent = '.remove-key,.text-button{display:block;margin:13px auto 0;background:none;border:0;color:#95a9a9;font-size:12px}.remove-key:hover,.text-button:hover{color:#e9f2ef}#settings-status,#profile-status,#auth-error{min-height:18px}'; document.head.append(style);
let current = null, busy = false, authMode = 'register';

async function api(url, options = {}) {
  const response = await fetch(url, { credentials: 'same-origin', headers: { 'content-type': 'application/json', ...(options.headers || {}) }, ...options });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Request failed');
  return data;
}
function setIdentity(data) {
  current = { ...current, ...data.user, hasGroqKey: !!data.hasGroqKey, activeConversationId: data.activeConversationId || current?.activeConversationId, conversations: data.conversations || current?.conversations || [] };
  $('#account-name').textContent = current.name;
  $('#account-email').textContent = current.email;
  $('#avatar').textContent = current.name.slice(0, 1).toUpperCase();
  renderConversationList(current.conversations, current.activeConversationId);
}
function renderConversationList(list = [], activeId) {
  const container = $('#conversation-list');
  container.replaceChildren();
  if (!list.length) { const empty = document.createElement('div'); empty.className = 'history-empty'; empty.textContent = 'No conversations yet'; container.append(empty); return; }
  list.slice(0, 12).forEach(item => {
    const button = document.createElement('button');
    button.className = 'conversation-item' + (item.id === activeId ? ' active' : '');
    button.title = item.title;
    const dot = document.createElement('span'); dot.className = 'conversation-dot';
    const label = document.createElement('span'); label.className = 'conversation-title'; label.textContent = item.title;
    button.append(dot, label);
    button.addEventListener('click', () => selectConversation(item.id));
    container.append(button);
  });
}
function renderMessages(list) {
  messages.replaceChildren();
  if (!list?.length) { welcome.hidden = false; return; }
  list.forEach(addMessage);
}
function escapeMarkup(value) {
  return String(value).replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
}
function renderMarkup(value) {
  const blocks = [];
  let source = String(value || '').replace(/```([^\n]*)\n?([\s\S]*?)```/g, (_match, language, code) => {
    const token = `NORTHSTARCODEBLOCK${blocks.length}`;
    blocks.push(`<pre><code${language.trim() ? ` data-language="${escapeMarkup(language.trim())}"` : ''}>${escapeMarkup(code.replace(/^\n|\n$/g, ''))}</code></pre>`);
    return `\n${token}\n`;
  });
  let html = escapeMarkup(source);
  html = html.replace(/^### (.+)$/gm, '<h4>$1</h4>')
    .replace(/^## (.+)$/gm, '<h3>$1</h3>')
    .replace(/^# (.+)$/gm, '<h2>$1</h2>')
    .replace(/^[-*] (.+)$/gm, '<li>$1</li>')
    .replace(/^(\d+)\. (.+)$/gm, '<li data-number="$1">$2</li>')
    .replace(/`([^`\n]+)`/g, '<code>$1</code>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/__(.+?)__/g, '<strong>$1</strong>')
    .replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, '<em>$1</em>')
    .replace(/(?<!_)_([^_\n]+)_(?!_)/g, '<em>$1</em>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  html = html.replace(/(?:^|\n)((?:<li(?: data-number="\d+")?>.*<\/li>\n?)+)/g, (_match, list) => {
    const ordered = /data-number=/.test(list);
    return `\n<${ordered ? 'ol' : 'ul'}>${list}</${ordered ? 'ol' : 'ul'}>\n`;
  });
  html = html.split(/\n{2,}/).map(part => {
    const trimmed = part.trim();
    if (!trimmed || /^<(?:h[234]|ul|ol|pre)/.test(trimmed) || /<\/(?:ul|ol|pre)>$/.test(trimmed)) return trimmed;
    return `<p>${trimmed.replace(/\n/g, '<br>')}</p>`;
  }).join('');
  blocks.forEach((block, index) => { html = html.replace(`<p>NORTHSTARCODEBLOCK${index}</p>`, block); });
  return html;
}
function addMessage(message) {
  const row = document.createElement('div'); row.className = 'message ' + message.role;
  if (message.role === 'assistant') { const icon = document.createElement('div'); icon.className = 'message-icon'; icon.textContent = '✳'; row.append(icon); }
  const bubble = document.createElement('div'); bubble.className = 'bubble';
  if (message.role === 'assistant') bubble.innerHTML = renderMarkup(message.text);
  else bubble.textContent = message.text;
  if (message.source) { const source = document.createElement('div'); source.className = 'source'; source.textContent = '↗  ' + message.source; bubble.append(source); }
  row.append(bubble); messages.append(row); welcome.hidden = true; area.scrollTop = area.scrollHeight;
}
function openAuth(mode = 'register') {
  authMode = mode; const registering = mode === 'register';
  $('#auth-title').textContent = registering ? 'Create your account' : 'Welcome back';
  $('#auth-overline').textContent = registering ? 'WELCOME TO NORTHSTAR' : 'SIGN IN TO NORTHSTAR';
  $('#auth-subtitle').textContent = registering ? 'Your conversations and profile will be saved to your personal account.' : 'Continue to your personal assistant.';
  $('#register-fields').hidden = !registering; $('#login-fields').hidden = registering;
  $('#auth-name').required = registering; $('#auth-email').required = registering;
  $('#auth-password').autocomplete = registering ? 'new-password' : 'current-password';
  $('#auth-submit').innerHTML = registering ? 'Create account <span>↗</span>' : 'Sign in <span>↗</span>';
  $('#auth-switch').textContent = registering ? 'Already have an account? Sign in' : 'New here? Create an account';
  $('#auth-error').textContent = ''; auth.showModal();
}
auth.addEventListener('cancel', (event) => { if (!current) event.preventDefault(); });
function showProfile() {
  if (!current) return openAuth('login');
  $('#profile-name').value = current.name; $('#profile-email').value = current.email; $('#profile-bio').value = current.bio || ''; $('#profile-status').textContent = ''; profile.showModal();
}
function showSettings() {
  if (!current) return openAuth('login');
  $('#groq-key').value = ''; $('#settings-status').textContent = current.hasGroqKey ? 'A key is connected to this account.' : 'Add a key to start chatting.'; settings.showModal();
}
async function load() {
  const data = await api('/api/session');
  if (!data.user) return openAuth('register');
  setIdentity(data); renderMessages(data.messages);
}
$('#auth-switch').addEventListener('click', () => { auth.close(); openAuth(authMode === 'register' ? 'login' : 'register'); });
$('#auth-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  try {
    const registering = authMode === 'register';
    const payload = registering ? { name: $('#auth-name').value, email: $('#auth-email').value, password: $('#auth-password').value } : { email: $('#login-email').value, password: $('#auth-password').value };
    const data = await api(registering ? '/api/auth/register' : '/api/auth/login', { method: 'POST', body: JSON.stringify(payload) });
    setIdentity(data); renderMessages(data.messages); auth.close(); input.focus();
  } catch (error) { $('#auth-error').textContent = error.message; }
});
$('#profile-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  try { const data = await api('/api/profile', { method: 'PUT', body: JSON.stringify({ name: $('#profile-name').value, bio: $('#profile-bio').value }) }); setIdentity({ user: data.user, hasGroqKey: current.hasGroqKey }); $('#profile-status').textContent = 'Profile saved.'; setTimeout(() => profile.close(), 500); }
  catch (error) { $('#profile-status').textContent = error.message; }
});
$('#profile-logout').addEventListener('click', async () => { await api('/api/auth/logout', { method: 'POST' }); current = null; renderMessages([]); profile.close(); openAuth('login'); });
$('#settings-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  try { await api('/api/groq-key', { method: 'POST', body: JSON.stringify({ key: $('#groq-key').value }) }); current.hasGroqKey = true; $('#groq-key').value = ''; settings.close(); input.focus(); }
  catch (error) { $('#settings-status').textContent = error.message; }
});
$('#remove-key').addEventListener('click', async () => { try { await api('/api/groq-key', { method: 'DELETE' }); current.hasGroqKey = false; $('#settings-status').textContent = 'Key removed.'; } catch (error) { $('#settings-status').textContent = error.message; } });
async function newConversation() {
  if (!current) return openAuth('login');
  const data = await api('/api/conversations', { method: 'POST', body: JSON.stringify({}) });
  current.activeConversationId = data.activeConversationId;
  current.conversations = data.conversations;
  renderConversationList(current.conversations, current.activeConversationId); renderMessages(data.messages); input.focus();
}
async function selectConversation(id) {
  if (!current || busy || id === current.activeConversationId) return;
  try {
    const data = await api(`/api/conversations/${encodeURIComponent(id)}/select`, { method: 'POST', body: '{}' });
    current.activeConversationId = data.activeConversationId; current.conversations = data.conversations;
    renderConversationList(current.conversations, current.activeConversationId); renderMessages(data.messages); input.focus();
  } catch (error) { addMessage({ role: 'assistant', text: error.message }); }
}
async function send(text) {
  if (busy || !current || !text.trim()) return;
  if (!current.hasGroqKey) return showSettings();
  busy = true; $('#send-button').disabled = true; addMessage({ role: 'user', text: text.trim() }); input.value = '';
  try {
    const data = await api('/api/chat', { method: 'POST', body: JSON.stringify({ message: text.trim(), conversation_id: current.activeConversationId }) });
    addMessage(data.message);
    if (data.conversation) { const existing = current.conversations.find(item => item.id === data.conversation.id); if (existing) Object.assign(existing, data.conversation); else current.conversations.unshift(data.conversation); current.conversations.sort((a, b) => b.updatedAt - a.updatedAt); renderConversationList(current.conversations, current.activeConversationId); }
  }
  catch (error) { addMessage({ role: 'assistant', text: error.message }); }
  finally { busy = false; $('#send-button').disabled = false; input.focus(); }
}
$('#chat-form').addEventListener('submit', (event) => { event.preventDefault(); send(input.value); });
input.addEventListener('keydown', (event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); send(input.value); } });
document.querySelectorAll('[data-prompt]').forEach(button => button.addEventListener('click', () => send(button.dataset.prompt)));
$('#new-chat').addEventListener('click', newConversation); $('#profile-nav').addEventListener('click', showProfile); $('#account-button').addEventListener('click', showProfile); $('#settings-button').addEventListener('click', showSettings);
$('#about-button').addEventListener('click', () => $('#info-dialog').showModal()); $('#close-info').addEventListener('click', () => $('#info-dialog').close());
document.addEventListener('keydown', (event) => { if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); newConversation(); } });
load().catch(() => openAuth('register'));
