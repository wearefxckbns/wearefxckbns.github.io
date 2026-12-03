import { backgroundFragmentShader, backgroundVertexShader, objectFragmentShader, objectVertexShader, tonemapFragmentShader, tonemapVertexShader, } from './shaders.js';
const canvas = document.querySelector('#scene');
const frameModeSelect = document.querySelector('#frameMode');
const hdrSelect = document.querySelector('#hdrMode');
const fpsSelect = document.querySelector('#fpsMode');
const statsElement = document.querySelector('#stats');
const benchmarkButton = document.querySelector('#benchmarkButton');
const benchmarkResult = document.querySelector('#benchmarkResult');
const panelElement = document.querySelector('#panel');
const closePanelButton = document.querySelector('#closePanel');
const openPanelButton = document.querySelector('#openPanel');
if (!canvas || !frameModeSelect || !hdrSelect || !fpsSelect || !statsElement || !benchmarkButton || !benchmarkResult || !panelElement || !closePanelButton || !openPanelButton) {
    throw new Error('Required page elements not found.');
}
const canvasElement = canvas;
const frameModeElement = frameModeSelect;
const hdrElement = hdrSelect;
const fpsElement = fpsSelect;
const statsText = statsElement;
const benchmarkBtn = benchmarkButton;
const benchmarkText = benchmarkResult;
const panel = panelElement;
const closePanel = closePanelButton;
const openPanel = openPanelButton;
const context = canvasElement.getContext('webgl2', {
    alpha: false,
    antialias: false,
    depth: true,
    stencil: false,
    powerPreference: 'high-performance',
});
if (!context) {
    document.body.textContent = 'Trình duyệt này không hỗ trợ WebGL 2.0.';
    throw new Error('WebGL 2.0 is not available.');
}
const gl = context;
const floatColorBuffer = gl.getExtension('EXT_color_buffer_float');
closePanel.addEventListener('click', () => {
    panel.hidden = true;
    openPanel.hidden = false;
});
openPanel.addEventListener('click', () => {
    panel.hidden = false;
    openPanel.hidden = true;
});
function compileShader(type, source) {
    const shader = gl.createShader(type);
    if (!shader) {
        throw new Error('Could not create shader.');
    }
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        const log = gl.getShaderInfoLog(shader) ?? 'Unknown shader compile error.';
        gl.deleteShader(shader);
        throw new Error(log);
    }
    return shader;
}
function createProgram(vertexSource, fragmentSource) {
    const vertex = compileShader(gl.VERTEX_SHADER, vertexSource);
    const fragment = compileShader(gl.FRAGMENT_SHADER, fragmentSource);
    const program = gl.createProgram();
    if (!program) {
        throw new Error('Could not create WebGL program.');
    }
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        const log = gl.getProgramInfoLog(program) ?? 'Unknown program link error.';
        gl.deleteProgram(program);
        throw new Error(log);
    }
    return program;
}
function createBuffer(data) {
    const buffer = gl.createBuffer();
    if (!buffer) {
        throw new Error('Could not create WebGL buffer.');
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    return buffer;
}
function identity() {
    return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
}
function multiply(a, b) {
    const out = new Float32Array(16);
    for (let col = 0; col < 4; col++) {
        for (let row = 0; row < 4; row++) {
            out[col * 4 + row] =
                a[row] * b[col * 4] +
                    a[4 + row] * b[col * 4 + 1] +
                    a[8 + row] * b[col * 4 + 2] +
                    a[12 + row] * b[col * 4 + 3];
        }
    }
    return out;
}
function perspective(fovY, aspect, near, far) {
    const f = 1 / Math.tan(fovY / 2);
    const rangeInv = 1 / (near - far);
    const out = new Float32Array(16);
    out[0] = f / aspect;
    out[5] = f;
    out[10] = (near + far) * rangeInv;
    out[11] = -1;
    out[14] = 2 * near * far * rangeInv;
    return out;
}
function translation(x, y, z) {
    const out = identity();
    out[12] = x;
    out[13] = y;
    out[14] = z;
    return out;
}
function rotationX(angle) {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]);
}
function rotationY(angle) {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]);
}
function scale(value) {
    return new Float32Array([value, 0, 0, 0, 0, value, 0, 0, 0, 0, value, 0, 0, 0, 0, 1]);
}
const backgroundProgram = createProgram(backgroundVertexShader, backgroundFragmentShader);
const objectProgram = createProgram(objectVertexShader, objectFragmentShader);
const tonemapProgram = createProgram(tonemapVertexShader, tonemapFragmentShader);
const backgroundPosition = gl.getAttribLocation(backgroundProgram, 'a_position');
const backgroundTime = gl.getUniformLocation(backgroundProgram, 'u_time');
const backgroundResolution = gl.getUniformLocation(backgroundProgram, 'u_resolution');
const backgroundMouse = gl.getUniformLocation(backgroundProgram, 'u_mouse');
const objectPosition = gl.getAttribLocation(objectProgram, 'a_position');
const objectNormal = gl.getAttribLocation(objectProgram, 'a_normal');
const objectColor = gl.getAttribLocation(objectProgram, 'a_color');
const objectMvp = gl.getUniformLocation(objectProgram, 'u_mvp');
const objectModel = gl.getUniformLocation(objectProgram, 'u_model');
const objectCamera = gl.getUniformLocation(objectProgram, 'u_cameraPosition');
const objectTime = gl.getUniformLocation(objectProgram, 'u_time');
const tonemapPosition = gl.getAttribLocation(tonemapProgram, 'a_position');
const tonemapTexture = gl.getUniformLocation(tonemapProgram, 'u_texture');
const tonemapHdrMode = gl.getUniformLocation(tonemapProgram, 'u_hdrMode');
const tonemapExposure = gl.getUniformLocation(tonemapProgram, 'u_exposure');
const fullscreenBuffer = createBuffer(new Float32Array([-1, -1, 3, -1, -1, 3]));
const cubePositions = new Float32Array([
    -1, -1, 1, 1, -1, 1, 1, 1, 1, -1, -1, 1, 1, 1, 1, -1, 1, 1,
    1, -1, -1, -1, -1, -1, -1, 1, -1, 1, -1, -1, -1, 1, -1, 1, 1, -1,
    -1, -1, -1, -1, -1, 1, -1, 1, 1, -1, -1, -1, -1, 1, 1, -1, 1, -1,
    1, -1, 1, 1, -1, -1, 1, 1, -1, 1, -1, 1, 1, 1, -1, 1, 1, 1,
    -1, 1, 1, 1, 1, 1, 1, 1, -1, -1, 1, 1, 1, 1, -1, -1, 1, -1,
    -1, -1, -1, 1, -1, -1, 1, -1, 1, -1, -1, -1, 1, -1, 1, -1, -1, 1,
]);
const cubeNormals = new Float32Array([
    0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1,
    0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1,
    -1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0,
    1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0,
    0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0,
    0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0,
]);
const cubeFaceTints = [
    [0.35, 0.65, 1.0],
    [0.75, 0.4, 1.0],
    [0.25, 0.9, 0.8],
    [1.0, 0.5, 0.35],
    [1.0, 0.85, 0.3],
    [0.45, 0.55, 1.0],
];
function createCubeColors() {
    const colors = [];
    for (let vertex = 0; vertex < cubePositions.length / 3; vertex++) {
        const x = cubePositions[vertex * 3];
        const y = cubePositions[vertex * 3 + 1];
        const z = cubePositions[vertex * 3 + 2];
        const tint = cubeFaceTints[Math.floor(vertex / 6)];
        colors.push(Math.min(1.25, tint[0] * 0.9 + (x + 1) * 0.08), Math.min(1.25, tint[1] * 0.9 + (y + 1) * 0.08), Math.min(1.25, tint[2] * 0.9 + (z + 1) * 0.08));
    }
    return new Float32Array(colors);
}
const cubeColors = createCubeColors();
const cubePositionBuffer = createBuffer(cubePositions);
const cubeNormalBuffer = createBuffer(cubeNormals);
const cubeColorBuffer = createBuffer(cubeColors);
const cubeEdgePositions = new Float32Array([
    -1, -1, 1, 1, -1, 1, 1, -1, 1, 1, 1, 1, 1, 1, 1, -1, 1, 1, -1, 1, 1, -1, -1, 1,
    -1, -1, -1, 1, -1, -1, 1, -1, -1, 1, 1, -1, 1, 1, -1, -1, 1, -1, -1, 1, -1, -1, -1, -1,
    -1, -1, 1, -1, -1, -1, 1, -1, 1, 1, -1, -1, 1, 1, 1, 1, 1, -1, -1, 1, 1, -1, 1, -1,
]);
const cubeEdgeNormals = new Float32Array(Array.from({ length: 24 }, () => [0, 0, 1]).flat());
const cubeEdgeColors = new Float32Array(Array.from({ length: 24 }, () => [1.15, 1.15, 1.15]).flat());
const cubeEdgePositionBuffer = createBuffer(cubeEdgePositions);
const cubeEdgeNormalBuffer = createBuffer(cubeEdgeNormals);
const cubeEdgeColorBuffer = createBuffer(cubeEdgeColors);
let framebuffer = null;
let colorTexture = null;
let depthBuffer = null;
let framebufferWidth = 0;
let framebufferHeight = 0;
let framebufferReady = false;
function resizeFramebuffer(width, height) {
    if (framebufferReady && width === framebufferWidth && height === framebufferHeight) {
        return;
    }
    if (framebuffer)
        gl.deleteFramebuffer(framebuffer);
    if (colorTexture)
        gl.deleteTexture(colorTexture);
    if (depthBuffer)
        gl.deleteRenderbuffer(depthBuffer);
    framebuffer = gl.createFramebuffer();
    colorTexture = gl.createTexture();
    depthBuffer = gl.createRenderbuffer();
    framebufferReady = false;
    if (!framebuffer || !colorTexture || !depthBuffer) {
        return;
    }
    gl.bindTexture(gl.TEXTURE_2D, colorTexture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (floatColorBuffer) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, width, height, 0, gl.RGBA, gl.HALF_FLOAT, null);
    }
    else {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    }
    gl.bindRenderbuffer(gl.RENDERBUFFER, depthBuffer);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, width, height);
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, colorTexture, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depthBuffer);
    framebufferReady = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    framebufferWidth = width;
    framebufferHeight = height;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
}
const frameLongEdges = {
    hd: 1280,
    fullhd: 1920,
    '2k': 2560,
    '4k': 3840,
    '8k': 7680,
};
const frameLabels = {
    screen: 'Theo màn hình',
    hd: 'HD',
    fullhd: 'Full HD',
    '2k': '2K',
    '4k': '4K',
    '8k': '8K',
};
function resize() {
    const clientWidth = Math.max(1, canvasElement.clientWidth);
    const clientHeight = Math.max(1, canvasElement.clientHeight);
    const aspect = clientWidth / clientHeight;
    const mode = frameModeElement.value;
    let width;
    let height;
    if (mode === 'screen') {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        width = Math.floor(clientWidth * dpr);
        height = Math.floor(clientHeight * dpr);
    }
    else {
        const longEdge = frameLongEdges[mode];
        if (aspect >= 1) {
            width = longEdge;
            height = Math.round(longEdge / aspect);
        }
        else {
            height = longEdge;
            width = Math.round(longEdge * aspect);
        }
    }
    const maxViewport = gl.getParameter(gl.MAX_VIEWPORT_DIMS);
    const viewportScale = Math.min(1, maxViewport[0] / width, maxViewport[1] / height);
    width = Math.max(1, Math.floor(width * viewportScale));
    height = Math.max(1, Math.floor(height * viewportScale));
    for (let attempt = 0; attempt < 3; attempt++) {
        if (canvasElement.width !== width || canvasElement.height !== height) {
            canvasElement.width = width;
            canvasElement.height = height;
        }
        const bufferWidth = gl.drawingBufferWidth;
        const bufferHeight = gl.drawingBufferHeight;
        if (bufferWidth >= width && bufferHeight >= height) {
            break;
        }
        const scaleFactor = Math.min(bufferWidth / width, bufferHeight / height);
        width = Math.max(1, Math.floor(width * scaleFactor));
        height = Math.max(1, Math.floor(height * scaleFactor));
    }
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    resizeFramebuffer(gl.drawingBufferWidth, gl.drawingBufferHeight);
}
const mouse = { x: 0.5, y: 0.5 };
let dragging = false;
let lastPointerX = 0;
let lastPointerY = 0;
let manualX = 0;
let manualY = 0;
let cameraDistance = 5.6;
const activePointers = new Map();
let pinchDistance = 0;
function currentPinchDistance() {
    const points = Array.from(activePointers.values());
    if (points.length < 2)
        return 0;
    return Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
}
canvasElement.addEventListener('pointerdown', (event) => {
    activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    dragging = activePointers.size === 1;
    lastPointerX = event.clientX;
    lastPointerY = event.clientY;
    pinchDistance = currentPinchDistance();
    canvasElement.setPointerCapture(event.pointerId);
});
canvasElement.addEventListener('pointermove', (event) => {
    const rect = canvasElement.getBoundingClientRect();
    mouse.x = (event.clientX - rect.left) / rect.width;
    mouse.y = 1 - (event.clientY - rect.top) / rect.height;
    if (activePointers.has(event.pointerId)) {
        activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    }
    if (activePointers.size === 2) {
        const nextPinchDistance = currentPinchDistance();
        if (pinchDistance > 0 && nextPinchDistance > 0) {
            cameraDistance = Math.max(4, Math.min(11, cameraDistance * (pinchDistance / nextPinchDistance)));
        }
        pinchDistance = nextPinchDistance;
        dragging = false;
        return;
    }
    if (dragging) {
        manualY += (event.clientX - lastPointerX) * 0.01;
        manualX += (event.clientY - lastPointerY) * 0.01;
        manualX = Math.max(-1.2, Math.min(1.2, manualX));
        lastPointerX = event.clientX;
        lastPointerY = event.clientY;
    }
});
function endPointer(event) {
    activePointers.delete(event.pointerId);
    pinchDistance = currentPinchDistance();
    dragging = activePointers.size === 1;
}
canvasElement.addEventListener('pointerup', endPointer);
canvasElement.addEventListener('pointercancel', endPointer);
canvasElement.addEventListener('wheel', (event) => {
    event.preventDefault();
    cameraDistance = Math.max(4, Math.min(11, cameraDistance + event.deltaY * 0.005));
}, { passive: false });
function bindFullscreen(positionLocation) {
    gl.bindBuffer(gl.ARRAY_BUFFER, fullscreenBuffer);
    gl.enableVertexAttribArray(positionLocation);
    gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0);
}
function renderScene(time) {
    const width = gl.drawingBufferWidth;
    const height = gl.drawingBufferHeight;
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebufferReady ? framebuffer : null);
    gl.viewport(0, 0, width, height);
    gl.depthMask(true);
    gl.clearColor(0.02, 0.03, 0.08, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.useProgram(backgroundProgram);
    bindFullscreen(backgroundPosition);
    gl.uniform1f(backgroundTime, time);
    gl.uniform2f(backgroundResolution, width, height);
    gl.uniform2f(backgroundMouse, mouse.x, mouse.y);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.useProgram(objectProgram);
    const aspect = width / Math.max(height, 1);
    const projection = perspective(aspect < 1 ? Math.PI * 0.36 : Math.PI / 4, aspect, 0.1, 100);
    const view = translation(0, 0, -cameraDistance);
    const model = multiply(multiply(rotationY(time * 0.45 + manualY), rotationX(0.45 + manualX)), scale(1.08));
    const mvp = multiply(projection, multiply(view, model));
    gl.uniformMatrix4fv(objectMvp, false, mvp);
    gl.uniformMatrix4fv(objectModel, false, model);
    gl.uniform3f(objectCamera, 0, 0, cameraDistance);
    gl.uniform1f(objectTime, time);
    gl.bindBuffer(gl.ARRAY_BUFFER, cubePositionBuffer);
    gl.enableVertexAttribArray(objectPosition);
    gl.vertexAttribPointer(objectPosition, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, cubeNormalBuffer);
    gl.enableVertexAttribArray(objectNormal);
    gl.vertexAttribPointer(objectNormal, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, cubeColorBuffer);
    gl.enableVertexAttribArray(objectColor);
    gl.vertexAttribPointer(objectColor, 3, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 36);
    gl.bindBuffer(gl.ARRAY_BUFFER, cubeEdgePositionBuffer);
    gl.enableVertexAttribArray(objectPosition);
    gl.vertexAttribPointer(objectPosition, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, cubeEdgeNormalBuffer);
    gl.enableVertexAttribArray(objectNormal);
    gl.vertexAttribPointer(objectNormal, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, cubeEdgeColorBuffer);
    gl.enableVertexAttribArray(objectColor);
    gl.vertexAttribPointer(objectColor, 3, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.LINES, 0, 24);
}
function renderTonemap() {
    if (!framebufferReady || !colorTexture) {
        return;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.useProgram(tonemapProgram);
    bindFullscreen(tonemapPosition);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, colorTexture);
    gl.uniform1i(tonemapTexture, 0);
    const hdrModeValue = hdrElement.value === 'hdr' ? 1 : hdrElement.value === 'hdr10' ? 2 : hdrElement.value === 'hdr10plus' ? 3 : 0;
    gl.uniform1f(tonemapHdrMode, hdrModeValue);
    gl.uniform1f(tonemapExposure, 1.05 + 0.18 * Math.sin(performance.now() * 0.0007));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
}
let frames = 0;
let lastStatsTime = performance.now();
let lastRenderTime = 0;
let benchmarkRunning = false;
let benchmarkStartTime = 0;
let benchmarkLastFrameTime = 0;
let benchmarkFrameTimes = [];
const benchmarkDurationMs = 8000;
function finishBenchmark(now) {
    benchmarkRunning = false;
    benchmarkBtn.disabled = false;
    benchmarkBtn.textContent = 'Đo hiệu năng';
    const duration = Math.max(1, now - benchmarkStartTime);
    const frameCount = benchmarkFrameTimes.length;
    if (frameCount === 0) {
        benchmarkText.textContent = 'Không đo được khung hình nào.';
        return;
    }
    const sorted = [...benchmarkFrameTimes].sort((a, b) => a - b);
    const averageFps = (frameCount * 1000) / duration;
    const averageMs = benchmarkFrameTimes.reduce((sum, value) => sum + value, 0) / frameCount;
    const p99Ms = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.99))];
    const lowFps = 1000 / Math.max(p99Ms, 0.01);
    const megapixels = (gl.drawingBufferWidth * gl.drawingBufferHeight) / 1000000;
    const score = Math.round(megapixels * averageFps);
    benchmarkText.textContent = `Kết quả: TB ${averageFps.toFixed(1)} FPS · 1% low ${lowFps.toFixed(1)} FPS · ${averageMs.toFixed(1)} ms/khung · ${megapixels.toFixed(2)} MP · Điểm ${score}`;
}
benchmarkBtn.addEventListener('click', () => {
    benchmarkRunning = true;
    benchmarkStartTime = performance.now();
    benchmarkLastFrameTime = 0;
    benchmarkFrameTimes = [];
    benchmarkBtn.disabled = true;
    benchmarkBtn.textContent = 'Đang đo…';
    benchmarkText.textContent = 'Đang đo hiệu năng trong 8 giây…';
});
function frame(now) {
    const targetFps = Number(fpsElement.value);
    const minFrameInterval = 1000 / targetFps;
    if (!benchmarkRunning && now - lastRenderTime < minFrameInterval - 0.5) {
        requestAnimationFrame(frame);
        return;
    }
    lastRenderTime = now;
    resize();
    const time = now * 0.001;
    renderScene(time);
    renderTonemap();
    if (benchmarkRunning) {
        if (benchmarkLastFrameTime > 0) {
            benchmarkFrameTimes.push(now - benchmarkLastFrameTime);
        }
        benchmarkLastFrameTime = now;
        if (now - benchmarkStartTime >= benchmarkDurationMs) {
            finishBenchmark(now);
        }
    }
    frames++;
    if (now - lastStatsTime >= 500) {
        const fps = Math.round((frames * 1000) / (now - lastStatsTime));
        statsText.textContent = `Khung hình: ${frameLabels[frameModeElement.value]} · ${gl.drawingBufferWidth}×${gl.drawingBufferHeight} · ${fps} FPS · HDR ${hdrElement.selectedOptions[0]?.textContent ?? hdrElement.value}`;
        frames = 0;
        lastStatsTime = now;
    }
    requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
