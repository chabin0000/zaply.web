const SIGNAL_URL = "wss://zaply-access.suhang-moa-2026.workers.dev/v1/gun-mayhem/multiplayer";
import { assetUrl } from "../services/assets.js";
const ACTIONS = Object.freeze(["UP", "LEFT", "DOWN", "RIGHT", "SHOOT", "SPECIAL"]);
const KEY_BINDINGS = Object.freeze({
  UP: { key: "w", code: "KeyW", keyCode: 87 },
  LEFT: { key: "a", code: "KeyA", keyCode: 65 },
  DOWN: { key: "s", code: "KeyS", keyCode: 83 },
  RIGHT: { key: "d", code: "KeyD", keyCode: 68 },
  SHOOT: { key: "t", code: "KeyT", keyCode: 84 },
  SPECIAL: { key: "y", code: "KeyY", keyCode: 89 },
});

export function isValidRoomCode(value) {
  return /^\d{6}$/.test(String(value || ""));
}

export function parseInputMessage(value) {
  let message;
  try { message = JSON.parse(value); } catch { return null; }
  if (!message || !["INPUT", "INPUT_STATE"].includes(message.type) || !Number.isSafeInteger(message.seq) || message.seq < 0) return null;
  if (message.type === "INPUT") {
    if (!ACTIONS.includes(message.action) || typeof message.pressed !== "boolean") return null;
    return message;
  }
  if (!message.state || ACTIONS.some((action) => typeof message.state[action] !== "boolean")) return null;
  return message;
}

function randomRoomCode() {
  const values = new Uint32Array(1); crypto.getRandomValues(values);
  return String(100000 + (values[0] % 900000));
}

function findCanvas(root) {
  if (!root) return null;
  const direct = root.querySelector?.("canvas");
  if (direct) return direct;
  for (const element of root.querySelectorAll?.("*") || []) {
    const nested = findCanvas(element.shadowRoot);
    if (nested) return nested;
  }
  return null;
}

function keyboardEvent(type, binding) {
  const event = new KeyboardEvent(type, { key: binding.key, code: binding.code, bubbles: true, cancelable: true });
  for (const field of ["keyCode", "which"]) {
    try { Object.defineProperty(event, field, { configurable: true, value: binding.keyCode }); } catch { /* 구형 브라우저용 보조 값 */ }
  }
  return event;
}

export function mountGunMayhemMultiplayer({ wrap, player }) {
  if (!document.querySelector('link[data-gun-mayhem-multiplayer-style]')) {
    const style = document.createElement("link");
    style.rel = "stylesheet"; style.href = assetUrl("/gun-mayhem-multiplayer.css"); style.dataset.gunMayhemMultiplayerStyle = "true";
    document.head.append(style);
  }
  const peerId = crypto.randomUUID();
  const inputState = Object.fromEntries(ACTIONS.map((action) => [action, false]));
  let role = null;
  let roomCode = null;
  let remotePeerId = null;
  let peer = null;
  let dataChannel = null;
  let signalSocket = null;
  let overlay = null;
  let remoteVideo = null;
  let captureStream = null;
  let captureFrame = null;
  let heartbeat = null;
  let disconnectTimer = null;
  let inputSeq = 0;
  let lastRemoteSeq = -1;
  let disposed = false;
  let closingPeer = false;

  const sendSignal = (type, payload = {}, target = null) => {
    if (signalSocket?.readyState === WebSocket.OPEN) signalSocket.send(JSON.stringify({ type, target, ...payload }));
  };
  const setStatus = (text, tone = "") => {
    const status = overlay?.querySelector("[data-gm-status]");
    if (status) { status.textContent = text; status.dataset.tone = tone; }
  };

  function injectRemoteInput(action, pressed) {
    if (!ACTIONS.includes(action)) return;
    inputState[action] = pressed;
    const binding = KEY_BINDINGS[action];
    player.focus();
    player.dispatchEvent(keyboardEvent(pressed ? "keydown" : "keyup", binding));
  }

  function releaseAllRemoteInputs() {
    for (const action of ACTIONS) injectRemoteInput(action, false);
  }

  function handleInput(raw) {
    const message = parseInputMessage(raw);
    if (!message || message.seq <= lastRemoteSeq) return;
    lastRemoteSeq = message.seq;
    if (message.type === "INPUT") injectRemoteInput(message.action, message.pressed);
    else for (const action of ACTIONS) injectRemoteInput(action, message.state[action]);
  }

  function closePeer(reason = "연결이 종료되었습니다.") {
    if (closingPeer) return;
    closingPeer = true;
    releaseAllRemoteInputs();
    clearInterval(heartbeat); heartbeat = null;
    clearTimeout(disconnectTimer); disconnectTimer = null;
    const closingChannel = dataChannel; const closingConnection = peer;
    dataChannel = null; peer = null; remotePeerId = null;
    if (closingChannel) { closingChannel.onclose = null; closingChannel.onerror = null; }
    try { closingChannel?.close(); } catch { /* 이미 닫힘 */ }
    try { closingConnection?.close(); } catch { /* 이미 닫힘 */ }
    for (const track of captureStream?.getTracks?.() || []) track.stop();
    if (captureFrame) cancelAnimationFrame(captureFrame);
    captureFrame = null;
    captureStream = null;
    if (remoteVideo) remoteVideo.srcObject = null;
    if (!disposed && overlay) setStatus(reason, "error");
    closingPeer = false;
  }

  function closeSignal() {
    const socket = signalSocket; signalSocket = null;
    if (socket) { socket.onclose = null; socket.onerror = null; try { socket.close(); } catch { /* 이미 닫힘 */ } }
  }

  function openSignal(nextRole, nextRoomCode) {
    closeSignal(); role = nextRole; roomCode = nextRoomCode;
    const url = new URL(SIGNAL_URL);
    url.searchParams.set("roomCode", roomCode); url.searchParams.set("peerId", peerId);
    signalSocket = new WebSocket(url);
    signalSocket.addEventListener("open", () => {
      if (signalSocket?.readyState !== WebSocket.OPEN) return;
      sendSignal(role === "host" ? "HOST" : "JOIN");
      if (role === "host") setStatus("ROOM CREATED · WAITING FOR PLAYER…", "success");
    });
    signalSocket.addEventListener("message", (event) => onSignal(event));
    signalSocket.addEventListener("close", () => { if (!disposed && role) closePeer("신호 서버 연결이 종료되었습니다."); });
    signalSocket.addEventListener("error", () => { if (!disposed) setStatus("신호 서버에 연결할 수 없습니다.", "error"); });
  }

  function configureDataChannel(nextChannel) {
    dataChannel = nextChannel;
    dataChannel.onopen = () => {
      setStatus(role === "host" ? "CONNECTED · CUSTOM GAME에서 HUMAN P2를 선택하세요." : "CONNECTED · HOST STARTING…", "success");
      if (role === "host") overlay?.querySelector("[data-resume]")?.removeAttribute("hidden");
      if (role === "remote") {
        heartbeat = setInterval(() => {
          if (dataChannel?.readyState === "open") dataChannel.send(JSON.stringify({ type: "INPUT_STATE", seq: ++inputSeq, state: inputState }));
        }, 750);
      }
    };
    dataChannel.onmessage = (event) => { if (role === "host") handleInput(event.data); };
    dataChannel.onclose = () => closePeer("상대 연결이 종료되었습니다.");
    dataChannel.onerror = () => closePeer("입력 채널 오류가 발생했습니다.");
  }

  async function createPeerConnection(targetPeer) {
    remotePeerId = targetPeer;
    peer = new RTCPeerConnection({ iceServers: [{ urls: "stun:stun.l.google.com:19302" }] });
    peer.onicecandidate = (event) => { if (event.candidate) sendSignal("ICE", { candidate: event.candidate.toJSON() }, remotePeerId); };
    peer.onconnectionstatechange = () => {
      const state = peer?.connectionState;
      clearTimeout(disconnectTimer); disconnectTimer = null;
      if (["failed", "closed"].includes(state)) closePeer("WebRTC 연결이 끊겼습니다.");
      else if (state === "disconnected") disconnectTimer = setTimeout(() => { if (peer?.connectionState === "disconnected") closePeer("WebRTC 연결이 끊겼습니다."); }, 5000);
    };
    if (role === "remote") {
      peer.ondatachannel = (event) => configureDataChannel(event.channel);
      peer.ontrack = (event) => {
        if (!remoteVideo) return;
        remoteVideo.srcObject = event.streams[0];
        remoteVideo.play().catch(() => setStatus("화면을 재생하려면 영상 영역을 눌러주세요.", "error"));
      };
    }
    return peer;
  }

  async function acceptJoin(joinerId) {
    if (role !== "host" || remotePeerId) { sendSignal("ROOM_FULL", {}, joinerId); return; }
    await createPeerConnection(joinerId);
    const canvas = findCanvas(player.shadowRoot) || findCanvas(player);
    if (canvas?.captureStream) captureStream = canvas.captureStream(30);
    else if (canvas) {
      // 일부 Ruffle 렌더러는 내부 canvas에서 captureStream을 숨긴다. 일반 canvas로 복사해 캡처한다.
      const proxy = document.createElement("canvas");
      proxy.width = canvas.width || 900; proxy.height = canvas.height || 600;
      const context = proxy.getContext("2d", { alpha: false });
      if (context && proxy.captureStream) {
        const draw = () => { try { context.drawImage(canvas, 0, 0, proxy.width, proxy.height); } catch { /* 다음 프레임 재시도 */ } captureFrame = requestAnimationFrame(draw); };
        draw(); captureStream = proxy.captureStream(30);
      }
    }
    if (!captureStream) { sendSignal("ERROR", { message: "이 브라우저는 Ruffle 화면 캡처를 지원하지 않습니다." }, joinerId); closePeer("화면 캡처를 시작할 수 없습니다."); return; }
    for (const track of captureStream.getTracks()) peer.addTrack(track, captureStream);
    configureDataChannel(peer.createDataChannel("gun-mayhem-input", { ordered: false, maxRetransmits: 0 }));
    const offer = await peer.createOffer();
    await peer.setLocalDescription(offer);
    sendSignal("OFFER", { description: peer.localDescription.toJSON() }, joinerId);
    setStatus("PLAYER FOUND · CONNECTING…");
  }

  async function onSignal(event) {
    let message;
    try { message = typeof event.data === "string" ? JSON.parse(event.data) : event.data; } catch { return; }
    if (disposed || message?.source !== "zaply-gun-mayhem-online-v1" || message.sender === peerId || (message.target && message.target !== peerId)) return;
    try {
      if (message.type === "JOIN" && role === "host") await acceptJoin(message.sender);
      else if (message.type === "OFFER" && role === "remote") {
        setStatus("OFFER RECEIVED · CONNECTING…");
        await createPeerConnection(message.sender);
        await peer.setRemoteDescription(message.description);
        const answer = await peer.createAnswer();
        await peer.setLocalDescription(answer);
        sendSignal("ANSWER", { description: peer.localDescription.toJSON() }, message.sender);
      } else if (message.type === "ANSWER" && role === "host" && message.sender === remotePeerId) await peer.setRemoteDescription(message.description);
      else if (message.type === "ICE" && peer && message.sender === remotePeerId) await peer.addIceCandidate(message.candidate);
      else if (message.type === "ROOM_FULL") setStatus("이미 두 명이 참가한 방입니다.", "error");
      else if (message.type === "NO_HOST") setStatus("방을 찾을 수 없습니다. 코드를 확인하세요.", "error");
      else if (message.type === "ERROR") setStatus(message.message || "연결 오류가 발생했습니다.", "error");
      else if (message.type === "HOST_LEFT") closePeer("호스트가 방을 나갔습니다.");
    } catch (error) { closePeer(`연결 실패: ${error.message}`); }
  }

  function renderLobby() {
    if (overlay) { overlay.hidden = false; return; }
    overlay?.remove();
    overlay = document.createElement("section");
    overlay.className = "gm-online-overlay";
    overlay.innerHTML = `<div class="gm-online-card"><p class="gm-kicker">GUN MAYHEM 2</p><h2>ONLINE MULTIPLAYER</h2><p data-gm-status>온라인 1대1 WebRTC</p><div class="gm-online-actions"><button type="button" data-create>CREATE ROOM</button><button type="button" data-join-view>JOIN ROOM</button></div><form class="gm-join-form" data-join-form hidden><label>ROOM CODE<input name="roomCode" inputmode="numeric" maxlength="6" autocomplete="off" placeholder="000000"></label><button type="submit">JOIN</button></form><div class="gm-room" data-room hidden><span>ROOM CODE</span><strong data-room-code></strong><small>WAITING FOR PLAYER…</small></div><video class="gm-remote-video" data-remote-video playsinline autoplay muted hidden></video><div class="gm-controls" data-controls hidden><b>REMOTE CONTROLS</b><span>W/A/S/D · T SHOOT · Y SPECIAL</span></div><button type="button" data-resume hidden>RETURN TO GAME</button><button type="button" class="gm-back" data-back>BACK</button></div>`;
    wrap.append(overlay);
    remoteVideo = overlay.querySelector("[data-remote-video]");

    overlay.querySelector("[data-create]").addEventListener("click", () => {
      closePeer(""); const nextRoomCode = randomRoomCode();
      overlay.querySelector("[data-room]").hidden = false;
      overlay.querySelector("[data-room-code]").textContent = nextRoomCode;
      overlay.querySelector("[data-join-form]").hidden = true;
      setStatus("신호 서버에 연결 중…"); openSignal("host", nextRoomCode);
    });
    overlay.querySelector("[data-join-view]").addEventListener("click", () => { overlay.querySelector("[data-join-form]").hidden = false; });
    overlay.querySelector("[data-join-form]").addEventListener("submit", (event) => {
      event.preventDefault();
      const code = new FormData(event.currentTarget).get("roomCode");
      if (!isValidRoomCode(code)) { setStatus("6자리 방 코드를 입력하세요.", "error"); return; }
      closePeer(""); remoteVideo.hidden = false;
      overlay.querySelector("[data-controls]").hidden = false;
      setStatus("신호 서버에 연결 중…"); openSignal("remote", String(code));
    });
    overlay.querySelector("[data-back]").addEventListener("click", closeLobby);
    overlay.querySelector("[data-resume]").addEventListener("click", () => { overlay.hidden = true; player.focus(); });
  }

  function closeLobby() {
    if (role === "host" && roomCode) sendSignal("HOST_LEFT", {}, remotePeerId);
    closePeer(""); closeSignal(); role = null; roomCode = null; overlay?.remove(); overlay = null; remoteVideo = null;
    player.focus();
  }

  function sendRemoteInput(action, pressed) {
    if (role !== "remote" || dataChannel?.readyState !== "open" || !ACTIONS.includes(action) || inputState[action] === pressed) return;
    inputState[action] = pressed;
    dataChannel.send(JSON.stringify({ type: "INPUT", seq: ++inputSeq, action, pressed }));
  }

  const browserKeyToAction = (event) => Object.entries(KEY_BINDINGS).find(([, binding]) => binding.code === event.code)?.[0] || null;
  const onKeyDown = (event) => { const action = browserKeyToAction(event); if (action && role === "remote" && overlay) { event.preventDefault(); sendRemoteInput(action, true); } };
  const onKeyUp = (event) => { const action = browserKeyToAction(event); if (action && role === "remote" && overlay) { event.preventDefault(); sendRemoteInput(action, false); } };
  const onBlur = () => { for (const action of ACTIONS) sendRemoteInput(action, false); };
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", onBlur);

  const previousBridge = window.zaplyGunMayhemMultiplayer;
  window.zaplyGunMayhemMultiplayer = renderLobby;

  return () => {
    disposed = true;
    if (role === "host" && roomCode) sendSignal("HOST_LEFT", {}, remotePeerId);
    closePeer(""); closeSignal();
    window.removeEventListener("keydown", onKeyDown); window.removeEventListener("keyup", onKeyUp); window.removeEventListener("blur", onBlur);
    if (window.zaplyGunMayhemMultiplayer === renderLobby) window.zaplyGunMayhemMultiplayer = previousBridge;
    overlay?.remove();
  };
}
