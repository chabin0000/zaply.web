export const CHROMEBOOK_RUNTIME = 'classes-chromebook-v2.js';

// Patch the vendored u3 build reproducibly; never edit the original engine or worlds.
export function patchMinecraftRuntime(source) {
  let result = source;
  const replace = (before, after) => {
    if (result.split(before).length !== 2) throw Error('Minecraft u3 patch anchor changed: '+before.slice(0,90));
    result = result.replace(before, () => after);
  };
  replace('return typeof var$1.devicePixelRatio === "number" ? var$1.devicePixelRatio : 1.0;',
    'return Math.min(1, 1152 / Math.max(1, var$1.innerWidth), 720 / Math.max(1, var$1.innerHeight));');
  // Apply after saved options load, before the renderer allocates its chunks/textures.
  replace('no_Config_initGameSettings($this);', `
            $this.$renderDistanceChunks = 2;
            $this.$limitFramerate = 30;
            $this.$enableVsync = 1;
            $this.$fancyGraphics = 0;
            $this.$ambientOcclusion = 0;
            $this.$clouds = 0;
            $this.$particleSetting = 2;
            $this.$entityShadows = 0;
            $this.$mipmapLevels = 0;
            $this.$viewBobbing = 0;
            $this.$enableDynamicLights = 0;
            $this.$sodiumBiomeBlendRadius = 0;
            $this.$useParticleCulling = 1;
            no_Config_initGameSettings($this);`);
  replace('function nlei_PlatformInput_update0($fpsLimit) {', `
    $rt_globals.ZAPLY_MINECRAFT_ENGINE = {
        version: 'chromebook-v2', virtualGrab: false, lastFrame: 0, lookSamples: 0,
        scheduleFrame: function(callback) { var api=this;
            $rt_globals.requestAnimationFrame(function next(time) {
                if(time-api.lastFrame < 32) { $rt_globals.requestAnimationFrame(next); return; }
                api.lastFrame=time; callback(time);
            }); },
        get canvas() { return nlei_PlatformInput_canvas; },
        get playing() { var mc=nmc_Minecraft_theMinecraft; return !!(mc && mc.$world && mc.$inGameHasFocus && !mc.$currentScreen); },
        get stats() { var mc=nmc_Minecraft_theMinecraft, gs=mc && mc.$gameSettings;
            return {fps:nmc_Minecraft_debugFPS, width:nlei_PlatformInput_windowWidth, height:nlei_PlatformInput_windowHeight,
                chunks:gs && gs.$renderDistanceChunks, frameLimit:gs && gs.$limitFramerate,
                inputReady:!!nlei_PlatformInput_canvas, lookSamples:this.lookSamples,
                yaw:mc && mc.$player && mc.$player.$rotationYaw, pitch:mc && mc.$player && mc.$player.$rotationPitch}; },
        look: function(dx,dy) { if(this.playing && Number.isFinite(dx) && Number.isFinite(dy)) {
            nlei_PlatformInput_mouseDX += dx; nlei_PlatformInput_mouseDY -= dy; this.lookSamples++; return true; } return false; },
        saveAndQuit: function() {
            var state = nles_SingleplayerServerController_statusState;
            if (![2, 3, 4, 9, 11].includes(state)) return Promise.resolve();
            var api = this;
            if (api.pendingWorldSave) return api.pendingWorldSave;
            api.pendingWorldSave = new Promise(function(resolve, reject) {
                var finish = function(error) {
                    $rt_globals.clearTimeout(timer);
                    api.finishWorldSave = null;
                    if (error) reject(error); else resolve();
                };
                var timer = $rt_globals.setTimeout(function() {
                    finish(new Error("Minecraft 월드 저장 응답을 받지 못했어요."));
                }, 24000);
                api.finishWorldSave = finish;
                if (state !== 4) {
                    $rt_startThread(nles_SingleplayerServerController_shutdownEaglercraftServer, function(result) {
                        if (result instanceof Error) finish(result);
                        else if (!result) finish();
                    });
                }
            }).finally(function() { api.pendingWorldSave = null; });
            return api.pendingWorldSave;
        },
        release: function() { this.virtualGrab=false; nlei_PlatformInput_pointerLockFlag=0;
            if(nlei_PlatformInput_keyStates) nlei_PlatformInput_keyStates.data.fill(0);
            if(nlei_PlatformInput_buttonStates) nlei_PlatformInput_buttonStates.data.fill(0); }
    };
    function nlei_PlatformInput_update0($fpsLimit) {`);
  const worldStopped = 'nles_SingleplayerServerController_localPlayerNetworkManager.$isPlayerChannelOpen = 0;\n            nles_SingleplayerServerController_statusState = 0;\n            return;\n        case 29:';
  replace(worldStopped, worldStopped.replace('return;', '$rt_globals.ZAPLY_MINECRAFT_ENGINE?.finishWorldSave?.();\n            return;'));
  const worldFailed = 'nles_SingleplayerServerController_callFailed = 1;\n            return;\n        case 32:';
  replace(worldFailed, worldFailed.replace('return;', '$rt_globals.ZAPLY_MINECRAFT_ENGINE?.finishWorldSave?.(new Error("Minecraft 월드 저장에 실패했어요."));\n            return;'));
  replace('nlei_PlatformInput_canvas = $canvaz;', `nlei_PlatformInput_canvas = $canvaz;
            $rt_globals.dispatchEvent(new $rt_globals.Event('zaply-minecraft-input-ready'));`);
  replace('"pan-x pan-y"', '"none"');
  // Active-world camera motion is consumed by MouseHelper, not the GUI mouse event queue.
  const moveStart = result.indexOf('function nlei_PlatformInput$4_handleEvent$exported$0(');
  const moveEnd = result.indexOf('\n    function ',moveStart+20);
  if(moveStart<0 || moveEnd<0) throw Error('Minecraft move handler is missing.');
  const move=result.slice(moveStart,moveEnd);
  const queueGate='if (!nlei_PlatformInput_hasShownPressAnyKey)';
  if(move.split(queueGate).length!==2) throw Error('Minecraft move queue gate changed.');
  result=result.slice(0,moveStart)+move.replace(queueGate,
    'if ($rt_globals.ZAPLY_MINECRAFT_ENGINE && $rt_globals.ZAPLY_MINECRAFT_ENGINE.playing) return;\n            '+queueGate)+result.slice(moveEnd);
  replace('if (!nlei_PlatformInput_pointerLockSupported)\n                return;\n            $ptr = 1;',
    `if ($rt_globals.ZAPLY_MINECRAFT_ENGINE) $rt_globals.ZAPLY_MINECRAFT_ENGINE.virtualGrab = !!$grab;
            if (!nlei_PlatformInput_pointerLockSupported) { nlei_PlatformInput_pointerLockFlag=$grab; return; }
            $ptr = 1;`);
  // Virtual grabbing is engine state only. Browser pointerLockElement is never spoofed.
  // Keeps the original click handler from dropping every press when GAS denies native lock.
  replace('function nlei_PlatformInput_isPointerLockedImpl() {',
    `function nlei_PlatformInput_isPointerLockedImpl() {
        if ($rt_globals.ZAPLY_MINECRAFT_ENGINE && $rt_globals.ZAPLY_MINECRAFT_ENGINE.virtualGrab && $rt_globals.ZAPLY_MINECRAFT_ENGINE.playing) return 1;`);
  replace('$el.requestPointerLock();',
    'var zaplyLock = $el.requestPointerLock(); if(zaplyLock && zaplyLock.catch) zaplyLock.catch(function(){});');
  replace('$rt_globals.requestAnimationFrame(otji_JS_function(var$7, "onAnimationFrame"));',
    '$rt_globals.ZAPLY_MINECRAFT_ENGINE.scheduleFrame(otji_JS_function(var$7, "onAnimationFrame"));');
  return result;
}
