import { NextResponse } from 'next/server';

export async function GET() {
  // Runs in the business website's origin. A shadow root isolates presentation,
  // and a signed guest token handles anonymous continuity without third-party cookies.
  const script = `(function () {
  if (document.getElementById('starx-chat-widget-root')) return;
  var source = document.currentScript;
  var config = window.STARX_CONFIG || {};
  var workspace = source && source.getAttribute('data-org-id') || config.organizationId;
  var host = source && source.src ? new URL(source.src).origin : '';
  if (!host || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(workspace || '')) {
    console.warn('[StarX Flow] Set data-org-id to a valid workspace ID on the widget script.');
    return;
  }
  var root = document.createElement('div');
  root.id = 'starx-chat-widget-root';
  document.body.appendChild(root);
  var shadow = root.attachShadow({ mode: 'open' });
  var style = document.createElement('style');
  style.textContent = ':host{all:initial}*{box-sizing:border-box}.wrap{position:fixed;right:20px;bottom:20px;z-index:2147483647;font:14px/1.4 system-ui,sans-serif;color:#edf0ee}.toggle,.send{border:0;background:#1fc78a;color:#06130d;font-weight:700;cursor:pointer}.toggle{border-radius:999px;padding:13px 18px;box-shadow:0 8px 30px #0008}.panel{width:min(380px,calc(100vw - 24px));height:min(540px,calc(100dvh - 90px));margin-bottom:12px;display:flex;flex-direction:column;border:1px solid #315143;border-radius:16px;background:#0d1712;box-shadow:0 14px 50px #0009;overflow:hidden}.panel[hidden]{display:none}.header{padding:14px 16px;background:#15281e;display:flex;justify-content:space-between;align-items:center;font-weight:700}.close{border:0;background:transparent;color:inherit;font-size:20px;cursor:pointer}.messages{flex:1;overflow:auto;padding:16px;display:flex;flex-direction:column;gap:10px}.bubble{max-width:86%;padding:9px 12px;border-radius:12px;background:#24372c;white-space:pre-wrap;overflow-wrap:anywhere}.mine{align-self:flex-end;background:#1fc78a;color:#06130d}.status{min-height:22px;padding:0 14px;color:#fbbf8b;font-size:12px}.form{display:flex;gap:8px;padding:12px;border-top:1px solid #315143}.input{flex:1;min-width:0;padding:10px;border:1px solid #466455;border-radius:8px;background:#08110c;color:#fff;font:inherit}.send{border-radius:8px;padding:0 13px}.send:disabled{opacity:.55;cursor:wait}@media(max-width:480px){.wrap{right:12px;bottom:12px}.panel{height:min(72dvh,540px)}}';
  shadow.appendChild(style);
  var wrap = document.createElement('div'); wrap.className = 'wrap'; shadow.appendChild(wrap);
  var panel = document.createElement('section'); panel.className = 'panel'; panel.hidden = true; panel.setAttribute('aria-label','Business chat'); wrap.appendChild(panel);
  var header = document.createElement('div'); header.className = 'header'; panel.appendChild(header);
  var title = document.createElement('span'); title.textContent = 'Business chat'; header.appendChild(title);
  var close = document.createElement('button'); close.className = 'close'; close.type = 'button'; close.textContent = '×'; close.setAttribute('aria-label','Close chat'); header.appendChild(close);
  var messages = document.createElement('div'); messages.className = 'messages'; messages.setAttribute('aria-live','polite'); panel.appendChild(messages);
  var status = document.createElement('div'); status.className = 'status'; status.setAttribute('role','status'); panel.appendChild(status);
  var form = document.createElement('form'); form.className = 'form'; panel.appendChild(form);
  var input = document.createElement('input'); input.className = 'input'; input.type = 'text'; input.maxLength = 4000; input.placeholder = 'Ask a question'; input.setAttribute('aria-label','Your message'); form.appendChild(input);
  var send = document.createElement('button'); send.className = 'send'; send.type = 'submit'; send.textContent = 'Send'; form.appendChild(send);
  var toggle = document.createElement('button'); toggle.className = 'toggle'; toggle.type = 'button'; toggle.textContent = 'Chat with us'; toggle.setAttribute('aria-expanded','false'); wrap.appendChild(toggle);
  function showMessage(text, mine) {
    var node = document.createElement('div'); node.className = mine ? 'bubble mine' : 'bubble'; node.textContent = text; messages.appendChild(node); messages.scrollTop = messages.scrollHeight; return node;
  }
  toggle.addEventListener('click', function () { panel.hidden = !panel.hidden; toggle.setAttribute('aria-expanded', String(!panel.hidden)); if (!panel.hidden) { input.focus(); idlePolls = 0; refreshReplies(); } });
  close.addEventListener('click', function () { panel.hidden = true; toggle.setAttribute('aria-expanded','false'); toggle.focus(); });
  var storageKey = 'starx-chat-guest:' + workspace;
  var guestToken = null;
  var receivedReplies = new Set();
  var checkingReplies = false;
  var recoveredGuest = null;
  var idlePolls = 0;
  var pollTimer = null;
  try { guestToken = window.localStorage.getItem(storageKey); } catch (_) {}
  function schedulePoll() {
    if (pollTimer) window.clearTimeout(pollTimer);
    var delay = idlePolls >= 6 ? 60000 : idlePolls >= 2 ? 30000 : 15000;
    pollTimer = window.setTimeout(refreshReplies, delay);
  }
  function refreshReplies() {
    if (!guestToken || panel.hidden || document.hidden || checkingReplies || send.disabled) {
      schedulePoll();
      return;
    }
    checkingReplies = true;
    var receivedNew = false;
    var needsHistory = recoveredGuest !== guestToken;
    var requestedToken = guestToken;
    fetch(host + '/api/chat?organizationId=' + encodeURIComponent(workspace) + (needsHistory ? '&history=true' : ''), {
      credentials:'omit', cache:'no-store', headers:{ 'x-chat-guest-token':guestToken }
    }).then(function (res) { return res.ok ? res.json() : null; }).then(function (data) {
      if (guestToken !== requestedToken || send.disabled || !data) return;
      var replies = needsHistory ? data.messages : data.replies;
      if (!Array.isArray(replies)) return;
      if (needsHistory) {
        recoveredGuest = requestedToken;
        if (replies.length) {
          receivedReplies.clear();
          Array.from(messages.children).forEach(function (node) { if (!node.dataset.greeting) node.remove(); });
        }
      }
      replies.forEach(function (reply) {
        if (receivedReplies.has(reply.id)) return;
        receivedReplies.add(reply.id);
        receivedNew = true;
        showMessage(reply.role === 'human' ? 'Team: ' + reply.content : reply.content, reply.role === 'user');
      });
    }).catch(function () {}).finally(function () {
      checkingReplies = false;
      idlePolls = receivedNew ? 0 : idlePolls + 1;
      schedulePoll();
    });
  }
  schedulePoll();
  fetch(host + '/api/chat/config?organizationId=' + encodeURIComponent(workspace), { credentials: 'omit' })
    .then(function (res) { return res.ok ? res.json() : null; })
    .then(function (data) { if (data && data.businessName) title.textContent = data.businessName;
      showGreeting(data && data.greetingMessage || 'Hello. How can we help you?'); })
    .catch(function () { showGreeting('Hello. How can we help you?'); });
  function showGreeting(text) {
    var node = showMessage(text, false);
    node.dataset.greeting = 'true';
    messages.prepend(node);
  }
  form.addEventListener('submit', function (event) {
    event.preventDefault();
    var message = input.value.trim();
    if (!message || send.disabled) return;
    status.textContent = '';
    var pending = showMessage(message, true);
    send.disabled = true;
    fetch(host + '/api/chat', { method:'POST', credentials:'omit',
      headers:{ 'Content-Type':'application/json' },
      body:JSON.stringify({ organizationId:workspace, message:message, guestToken:guestToken, visitorName:'Website Visitor' })
    }).then(function (res) { return res.json().catch(function () { return null; }).then(function (data) {
      if (!res.ok || !data || !data.success) throw new Error(data && data.error || 'Message delivery could not be confirmed');
      return data;
    }); }).then(function (data) {
      input.value = '';
      if (typeof data.guestToken === 'string') {
        if (!guestToken) recoveredGuest = data.guestToken;
        guestToken = data.guestToken;
        try { window.localStorage.setItem(storageKey, guestToken); } catch (_) {}
      }
      if (data.reply) showMessage(data.reply, false);
      else if (data.requiresHandoff) showMessage('Your message is available to the team for follow-up.', false);
      else status.textContent = 'Message received.';
    }).catch(function (error) {
      pending.remove();
      status.textContent = error && error.message || 'Message delivery could not be confirmed. Please retry.';
    }).finally(function () { send.disabled = false; input.focus(); refreshReplies(); });
  });
})();`;
  return new NextResponse(script, {
    headers: {
      'Content-Type': 'application/javascript; charset=utf-8',
      'Cache-Control': 'public, max-age=300',
      'Access-Control-Allow-Origin': '*',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
