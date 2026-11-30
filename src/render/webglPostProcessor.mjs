// Hardware-Accelerated WebGL Shader Post-Processing, Dynamic Point Lighting & Shockwave Refraction Engine
import { isGunCritReady } from '../core/entities.mjs';

const VERTEX_SHADER_SRC = 'attribute vec2 a_pos;varying vec2 v_uv;void main(){v_uv=a_pos*0.5+0.5;gl_Position=vec4(a_pos,0.0,1.0);}';

const FRAGMENT_SHADER_SRC =
    'precision mediump float;varying vec2 v_uv;' +
    'uniform vec2 u_res;uniform float u_chroma;uniform float u_bloom;uniform float u_crt;uniform float u_time;uniform float u_cbMode;uniform float u_surge;uniform vec3 u_arenaTint;' +
    'uniform vec4 u_waves[4];uniform vec3 u_waveCols[4];uniform vec4 u_lights[8];uniform vec3 u_lightCols[8];' +
    'void main(){' +
    'vec2 uv=v_uv;vec2 aspect=vec2(u_res.x/max(1.0,u_res.y),1.0);float radial=length(uv-vec2(0.5));' +
    'vec3 lightAccum=vec3(0.0);float alphaAccum=0.0;' +
    'for(int i=0;i<8;i++){vec4 lt=u_lights[i];if(lt.w>0.001){float d=length((uv-lt.xy)*aspect);if(d<lt.z){' +
    'float normD=d/lt.z;float atten=1.0-normD;atten=atten*atten*(1.0-normD*0.35);' +
    'float glowStrength=atten*lt.w*(0.42+u_bloom*0.28);lightAccum+=u_lightCols[i]*glowStrength;alphaAccum+=glowStrength*0.55;}}}' +
    'for(int i=0;i<4;i++){vec4 w=u_waves[i];if(w.w>0.001){float dist=length((uv-w.xy)*aspect);float band=abs(dist-w.z);' +
    'if(band<0.032){float profile=1.0-(band/0.032);profile=profile*profile;float ringGlow=profile*w.w*8.5;' +
    'vec3 wCol=(length(u_waveCols[i])>0.01)?u_waveCols[i]:vec3(0.35,0.78,0.98);' +
    'lightAccum+=wCol*ringGlow;alphaAccum+=ringGlow*0.45;}}}' +
    'if(radial>0.34){float surgePulse=u_surge*(0.045+0.025*sin(u_time*4.5));float amb=smoothstep(0.34,0.86,radial)*(0.075+surgePulse);lightAccum+=u_arenaTint*amb;alphaAccum+=amb*(0.26+u_surge*0.18);}' +
    'if(u_chroma>0.01&&radial>0.36){float edgeMask=smoothstep(0.36,0.78,radial)*u_chroma*0.22;' +
    'vec3 rightTint=u_cbMode>0.5?vec3(0.96,0.62,0.04):vec3(0.96,0.25,0.37);' +
    'vec3 edgeTint=uv.x<0.5?vec3(0.18,0.72,0.98):rightTint;lightAccum+=edgeTint*edgeMask;alphaAccum+=edgeMask*0.65;}' +
    'float darkOverlay=0.0;if(u_crt>0.5){darkOverlay+=(sin(uv.y*u_res.y*1.1)*0.5+0.5)*0.11;}' +
    'if(radial>0.42){darkOverlay+=smoothstep(0.42,0.92,radial)*0.22;}' +
    'float glowAlpha=clamp(alphaAccum,0.0,0.34);float finalAlpha=clamp(glowAlpha+darkOverlay,0.0,0.52);' +
    'vec3 finalRgb=min(clamp(lightAccum,0.0,1.0)*clamp(glowAlpha*1.5,0.0,1.0),vec3(finalAlpha));' +
    'gl_FragColor=vec4(finalRgb,finalAlpha);}';

export function parseHexRgbNormalized(hex) {
    if (typeof hex !== 'string') return [0.22, 0.74, 0.97];
    const clean = hex.replace('#', '').trim();
    if (clean.length === 6) {
        const num = parseInt(clean, 16);
        if (!Number.isNaN(num)) {
            return [
                ((num >> 16) & 255) / 255,
                ((num >> 8) & 255) / 255,
                (num & 255) / 255
            ];
        }
    }
    return [0.22, 0.74, 0.97];
}

export class WebGLPostProcessor {
    constructor(overlayCanvas, options = {}) {
        this.canvas = overlayCanvas || null;
        this.gl = null;
        this.program = null;
        this.texture = null;
        this.vbo = null;
        this.uniforms = {};
        const initMode = options?.mode;
        this.mode = (initMode === 'CRT' || initMode === 'CLEAN') ? initMode : 'ULTRA'; // 'ULTRA' | 'CRT' | 'CLEAN'
        this.reduceMotion = Boolean(options?.reduceMotion);
        this.supported = false;
        this.softwareRenderer = false;
        this.userExplicitMode = false;

        this.waveBuf = new Float32Array(16);
        this.waveColBuf = new Float32Array(12);
        this.lightBuf = new Float32Array(32);
        this.lightColBuf = new Float32Array(24);
        this.arenaTintRgb = [0.22, 0.74, 0.97];

        if (this.mode !== 'CLEAN' && !this.reduceMotion) {
            this.ensureContext();
        }
    }

    ensureContext() {
        if (this.gl || this.softwareRenderer) return this.supported;
        if (!this.canvas || typeof this.canvas.getContext !== 'function') return false;
        return this.initContext();
    }

    initContext() {
        try {
            const opts = { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false };
            const gl = this.canvas.getContext('webgl2', opts) ||
                this.canvas.getContext('webgl', opts) ||
                this.canvas.getContext('experimental-webgl', opts);
            if (!gl) return false;

            const dbgExt = gl.getExtension('WEBGL_debug_renderer_info');
            const rendererStr = String(
                (dbgExt && gl.getParameter(dbgExt.UNMASKED_RENDERER_WEBGL)) ||
                gl.getParameter(gl.RENDERER) ||
                ''
            );
            if (/SwiftShader|Software|llvmpipe|Basic Render/i.test(rendererStr) || (typeof navigator !== 'undefined' && navigator.webdriver)) {
                this.softwareRenderer = true;
            }

            const vs = this.compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
            const fs = this.compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
            if (!vs || !fs) return false;

            const prog = gl.createProgram();
            gl.attachShader(prog, vs);
            gl.attachShader(prog, fs);
            gl.linkProgram(prog);
            if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
                return false;
            }

            this.gl = gl;
            this.program = prog;
            gl.useProgram(prog);

            const quadVerts = new Float32Array([
                -1, -1,
                 1, -1,
                -1,  1,
                -1,  1,
                 1, -1,
                 1,  1
            ]);
            this.vbo = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
            gl.bufferData(gl.ARRAY_BUFFER, quadVerts, gl.STATIC_DRAW);

            const posLoc = gl.getAttribLocation(prog, 'a_pos');
            gl.enableVertexAttribArray(posLoc);
            gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

            this.uniforms = {
                u_res: gl.getUniformLocation(prog, 'u_res'),
                u_chroma: gl.getUniformLocation(prog, 'u_chroma'),
                u_bloom: gl.getUniformLocation(prog, 'u_bloom'),
                u_crt: gl.getUniformLocation(prog, 'u_crt'),
                u_time: gl.getUniformLocation(prog, 'u_time'),
                u_cbMode: gl.getUniformLocation(prog, 'u_cbMode'),
                u_surge: gl.getUniformLocation(prog, 'u_surge'),
                u_arenaTint: gl.getUniformLocation(prog, 'u_arenaTint'),
                u_waves: gl.getUniformLocation(prog, 'u_waves[0]'),
                u_waveCols: gl.getUniformLocation(prog, 'u_waveCols[0]'),
                u_lights: gl.getUniformLocation(prog, 'u_lights[0]'),
                u_lightCols: gl.getUniformLocation(prog, 'u_lightCols[0]')
            };

            this.supported = true;
            if (!this._contextListenersAttached && typeof this.canvas.addEventListener === 'function') {
                this._contextListenersAttached = true;
                this.canvas.addEventListener('webglcontextlost', (e) => {
                    if (e && typeof e.preventDefault === 'function') e.preventDefault();
                    this.supported = false;
                    this.syncVisibility();
                });
                this.canvas.addEventListener('webglcontextrestored', () => {
                    this.gl = null;
                    this.program = null;
                    this.supported = false;
                    this.ensureContext();
                });
            }
            this.syncVisibility();
            return true;
        } catch {
            this.supported = false;
            this.syncVisibility();
            return false;
        }
    }

    compileShader(gl, type, source) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
            gl.deleteShader(shader);
            return null;
        }
        return shader;
    }

    setMode(mode, userInitiated = false) {
        this.mode = (mode === 'CRT' || mode === 'CLEAN') ? mode : 'ULTRA';
        if (userInitiated) this.userExplicitMode = true;
        if (this.mode !== 'CLEAN' && !this.reduceMotion) {
            this.ensureContext();
        }
        this.syncVisibility();
    }

    setReduceMotion(reduceMotion) {
        this.reduceMotion = Boolean(reduceMotion);
        if (this.mode !== 'CLEAN' && !this.reduceMotion) {
            this.ensureContext();
        }
        this.syncVisibility();
    }

    isActive() {
        if (this.softwareRenderer) return false;
        return Boolean(this.supported && this.gl && this.canvas && this.mode !== 'CLEAN' && !this.reduceMotion);
    }

    syncVisibility() {
        if (!this.canvas || !this.canvas.style) return;
        this.canvas.style.display = this.isActive() ? 'block' : 'none';
    }

    resize(width, height) {
        if (!this.canvas) return;
        this.canvas.width = width;
        this.canvas.height = height;
        if (this.gl) {
            this.gl.viewport(0, 0, width, height);
        }
    }

    worldToUv(wx, wy, renderer) {
        let px = wx;
        let py = wy;
        const cam = renderer.camState;
        if (cam) {
            if (cam.zoom && cam.zoom !== 1) {
                px = (px - cam.fx) * cam.zoom + cam.fx;
                py = (py - cam.fy) * cam.zoom + cam.fy;
            }
            px += cam.shakeX || 0;
            py += cam.shakeY || 0;
        }
        const sx = renderer.worldOffsetX + px * renderer.worldScale;
        const sy = renderer.worldOffsetY + py * renderer.worldScale;
        const u = sx / Math.max(1, renderer.viewW);
        const v = 1.0 - (sy / Math.max(1, renderer.viewH));
        return [u, v];
    }

    packSceneUniforms(renderer, sim) {
        this.waveBuf.fill(0);
        this.waveColBuf.fill(0);
        this.lightBuf.fill(0);
        this.lightColBuf.fill(0);

        const arenaId = (typeof sim?.getEffectiveArena === 'function' ? sim.getEffectiveArena() : null) || renderer.lastArenaId || 'CYBER';
        const isSurge = Boolean(sim?.arenaSurgeTriggered);
        const arenaTintHex = arenaId === 'FOUNDRY' ? '#f97316'
            : (arenaId === 'ORBITAL' ? '#a855f7'
                : (arenaId === 'PORTAL_LAB' ? '#c084fc'
                    : (arenaId === 'PRISM' ? '#10b981'
                        : (arenaId === 'CHRONO' ? (isSurge ? '#fbbf24' : '#818cf8')
                            : (arenaId === 'MIRROR_VAULT' ? (isSurge ? '#fde047' : '#38bdf8')
                                : (arenaId === 'REACTOR' || arenaId === 'SLIPSTREAM' ? '#22d3ee'
                                    : (arenaId === 'CANYON' ? '#f59e0b' : '#38bdf8')))))));
        this.arenaTintRgb = parseHexRgbNormalized(arenaTintHex);

        const viewH = Math.max(1, renderer.viewH);

        // Pack up to 4 active shockwaves for real-time UV refraction
        const waves = renderer.shockwaves || [];
        const waveCount = Math.min(4, waves.length);
        for (let i = 0; i < waveCount; i++) {
            const sw = waves[waves.length - 1 - i];
            const [u, v] = this.worldToUv(sw.x, sw.y, renderer);
            const radUv = (sw.radius * renderer.worldScale) / viewH;
            const lifeRatio = Math.max(0, sw.life / Math.max(1, sw.maxLife));
            const baseIdx = i * 4;
            this.waveBuf[baseIdx] = u;
            this.waveBuf[baseIdx + 1] = v;
            this.waveBuf[baseIdx + 2] = radUv;
            this.waveBuf[baseIdx + 3] = lifeRatio * 0.022;
            const cIdx = i * 3;
            const wRgb = parseHexRgbNormalized(sw.color || '#38bdf8');
            this.waveColBuf[cIdx] = wRgb[0];
            this.waveColBuf[cIdx + 1] = wRgb[1];
            this.waveColBuf[cIdx + 2] = wRgb[2];
        }

        // Pack up to 8 dynamic point lights (blasts, muzzles, beams/arcs, guns, arena fixtures, bullets, zones)
        let lIdx = 0;
        const pushLight = (wx, wy, radiusWorld, hexColor, intensity) => {
            if (lIdx >= 8) return;
            const [u, v] = this.worldToUv(wx, wy, renderer);
            const radUv = (radiusWorld * renderer.worldScale) / viewH;
            const rgb = parseHexRgbNormalized(hexColor);
            const b4 = lIdx * 4;
            this.lightBuf[b4] = u;
            this.lightBuf[b4 + 1] = v;
            this.lightBuf[b4 + 2] = Math.max(0.04, radUv);
            this.lightBuf[b4 + 3] = intensity;
            const b3 = lIdx * 3;
            this.lightColBuf[b3] = rgb[0];
            this.lightColBuf[b3 + 1] = rgb[1];
            this.lightColBuf[b3 + 2] = rgb[2];
            lIdx++;
        };

        const blasts = renderer.blastFlashes || [];
        let blastSlots = 0;
        for (let i = 0; i < blasts.length && lIdx < 8 && blastSlots < 2; i++) {
            const bf = blasts[i];
            if (bf.life > 0) {
                pushLight(bf.x, bf.y, (bf.radius || 90) * 1.9, '#f97316', (bf.life / bf.maxLife) * 1.35);
                blastSlots++;
            }
        }

        const muzzles = renderer.muzzleFlashes || [];
        let muzzleSlots = 0;
        for (let i = 0; i < muzzles.length && lIdx < 8 && muzzleSlots < 2; i++) {
            const mf = muzzles[i];
            if (mf.life > 0) {
                pushLight(mf.x, mf.y, 155, mf.color || '#fde047', (mf.life / mf.maxLife) * 1.15);
                muzzleSlots++;
            }
        }

        const railBeams = renderer.railBeams || [];
        let railSlots = 0;
        for (let i = 0; i < railBeams.length && lIdx < 8 && railSlots < 2; i++) {
            const rb = railBeams[i];
            if (rb.life > 0) {
                pushLight((rb.x1 + rb.x2) * 0.5, (rb.y1 + rb.y2) * 0.5, 130, rb.color || '#38bdf8', (rb.life / Math.max(1, rb.maxLife)) * 0.75);
                railSlots++;
            }
        }

        const arcs = renderer.lightningArcs || [];
        let arcSlots = 0;
        for (let i = 0; i < arcs.length && lIdx < 8 && arcSlots < 2; i++) {
            const arc = arcs[i];
            if (arc.life > 0 && Array.isArray(arc.pts) && arc.pts.length > 0) {
                const midPt = arc.pts[Math.floor(arc.pts.length * 0.5)];
                pushLight(midPt.x, midPt.y, 105, arc.color || '#22d3ee', (arc.life / Math.max(1, arc.maxLife)) * 0.72);
                arcSlots++;
            }
        }

        const theme = typeof renderer.getThemeColors === 'function'
            ? renderer.getThemeColors()
            : { p1Body: '#38bdf8', p2Body: '#f43f5e' };
        const activeMut = typeof sim?.getEffectiveMutator === 'function' ? sim.getEffectiveMutator() : (sim?.config?.mutator || 'NONE');

        if (sim && sim.blueGun && sim.blueGun.alive && lIdx < 8) {
            const g = sim.blueGun;
            const critReady = isGunCritReady(g, activeMut);
            if (g.hasShield || g.spawnProtectTimer > 0 || g.isFocusBraking?.() || g.barrelHeat > 0.35 || critReady) {
                pushLight(g.x + g.w * 0.5, g.y + g.h * 0.5, 110, critReady ? '#f59e0b' : ((g.hasShield || g.spawnProtectTimer > 0) ? theme.p1Body : '#fde047'), critReady ? 0.72 : 0.58);
            }
        }
        if (sim && sim.redGun && sim.redGun.alive && lIdx < 8) {
            const g = sim.redGun;
            const critReady = isGunCritReady(g, activeMut);
            if (g.hasShield || g.spawnProtectTimer > 0 || g.isFocusBraking?.() || g.isBoss || g.barrelHeat > 0.35 || critReady) {
                pushLight(g.x + g.w * 0.5, g.y + g.h * 0.5, 118, critReady ? '#f59e0b' : (g.isFocusBraking?.() ? '#fde047' : theme.p2Body), critReady ? 0.72 : 0.62);
            }
        }

        const obstacles = (sim && sim.arenaObstacles) || [];
        for (let i = 0; i < obstacles.length && lIdx < 8; i++) {
            const obs = obstacles[i];
            if (obs.type === 'CAPACITOR' && (obs.hp ?? 1) > 0) {
                const isPrimed = obs.hp === 1;
                pushLight(obs.x + obs.w * 0.5, obs.y + obs.h * 0.5, isPrimed ? 124 : 112, isPrimed ? '#fde047' : '#22d3ee', isPrimed ? 0.68 : 0.56);
            } else if (obs.type === 'PORTAL') {
                pushLight(obs.x + obs.w * 0.5, obs.y + obs.h * 0.5, 122, obs.color || '#c084fc', 0.54);
            } else if (obs.type === 'PRISM') {
                pushLight(obs.x + obs.w * 0.5, obs.y + obs.h * 0.5, 136, '#10b981', 0.62);
            } else if (obs.type === 'MIRROR') {
                pushLight(obs.x + obs.w * 0.5, obs.y + obs.h * 0.5, 98, obs.overcharged ? '#fde047' : '#38bdf8', obs.overcharged ? 0.56 : 0.42);
            } else if (obs.type === 'BARREL') {
                pushLight(obs.x + obs.w * 0.5, obs.y + obs.h * 0.5, 86, '#ef4444', 0.36);
            }
        }

        const zones = (sim && sim.arenaZones) || [];
        for (let i = 0; i < zones.length && lIdx < 8; i++) {
            const z = zones[i];
            if (z.kind === 'GRAV_WELL') {
                pushLight(z.cx, z.cy, (z.radius || 108) * 1.35, '#a855f7', 0.48);
            } else if (z.kind === 'CHRONO_FIELD') {
                pushLight(z.cx, z.cy, (z.radius || 118) * 1.4, z.overclocked ? '#fbbf24' : '#818cf8', z.overclocked ? 0.66 : 0.50);
            } else if (z.kind === 'SPEED_GATE') {
                pushLight(z.x + z.w * 0.5, z.y + z.h * 0.5, 112, '#10b981', 0.42);
            } else if (z.kind === 'HEAT_VENT' || z.kind === 'UPDRAFT') {
                pushLight(z.x + z.w * 0.5, z.y + z.h * 0.65, 118, z.kind === 'HEAT_VENT' ? '#f97316' : '#22d3ee', 0.40);
            }
        }
        if (isSurge && lIdx < 8) {
            pushLight(640, 396, 220, sim?.arenaSurgeColor || arenaTintHex, 0.34);
        }

        if (sim && Array.isArray(sim.bullets)) {
            for (let i = 0; i < sim.bullets.length && lIdx < 8; i++) {
                const b = sim.bullets[i];
                if (!b.active) continue;
                const col = b.heatedByVent ? '#f97316'
                    : (b.prismBoosted || b.gateBoosted || b.isFlakShard ? '#10b981'
                        : (b.portalBoosted ? '#c084fc'
                            : (b.orbitalBoosted ? '#a855f7'
                                : (b.liftedByUpdraft ? '#22d3ee'
                                    : ((b.isCrit || b.isFocusShot) ? '#f59e0b' : (b.isBlue ? theme.p1Body : theme.p2Body))))));
                const rad = (b.blastRadius > 0 || b.weapon?.id === 'SHOCK') ? 72 : 52;
                pushLight(b.x + b.w * 0.5, b.y + b.h * 0.5, rad, col, b.isCrit ? 0.52 : 0.38);
            }
        }
    }

    renderFrame(sourceCanvas, renderer, sim) {
        if (this.mode !== 'CLEAN' && !this.reduceMotion) {
            this.ensureContext();
        }
        if (!this.isActive() || !sourceCanvas) return false;
        const gl = this.gl;
        if (this.canvas.width !== sourceCanvas.width || this.canvas.height !== sourceCanvas.height) {
            this.resize(sourceCanvas.width, sourceCanvas.height);
        }

        this.packSceneUniforms(renderer, sim);

        gl.useProgram(this.program);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.uniform2f(this.uniforms.u_res, this.canvas.width, this.canvas.height);

        const slowChroma = sim && sim.timeScale < 0.85 ? (0.85 - sim.timeScale) * 0.45 : 0;
        const totalChroma = Math.min(1.0, (renderer.chromaticFlash || 0) + slowChroma);
        gl.uniform1f(this.uniforms.u_chroma, totalChroma);
        gl.uniform1f(this.uniforms.u_bloom, this.mode === 'CRT' ? 0.92 : 0.78);
        gl.uniform1f(this.uniforms.u_crt, this.mode === 'CRT' ? 1.0 : 0.0);
        gl.uniform1f(this.uniforms.u_time, ((sim && sim.simTimeMs) || 0) * 0.001);
        if (this.uniforms.u_cbMode) gl.uniform1f(this.uniforms.u_cbMode, renderer.colorblindMode ? 1.0 : 0.0);
        if (this.uniforms.u_surge) gl.uniform1f(this.uniforms.u_surge, (!this.reduceMotion && sim?.arenaSurgeTriggered) ? 1.0 : 0.0);
        if (this.uniforms.u_arenaTint) gl.uniform3fv(this.uniforms.u_arenaTint, this.arenaTintRgb);

        if (this.uniforms.u_waves) gl.uniform4fv(this.uniforms.u_waves, this.waveBuf);
        if (this.uniforms.u_waveCols) gl.uniform3fv(this.uniforms.u_waveCols, this.waveColBuf);
        if (this.uniforms.u_lights) gl.uniform4fv(this.uniforms.u_lights, this.lightBuf);
        if (this.uniforms.u_lightCols) gl.uniform3fv(this.uniforms.u_lightCols, this.lightColBuf);

        gl.drawArrays(gl.TRIANGLES, 0, 6);
        return true;
    }
}
