// Global Variables to ensure access everywhere
const dropZone = document.getElementById('drop-zone');
const uploadSection = document.getElementById('upload-section');
const loader = document.getElementById('loader');
const resultsSection = document.getElementById('results-section');
const issuesList = document.getElementById('issues-list');
const scoreValue = document.getElementById('score-value');
const summaryText = document.getElementById('summary-text');
const sourceNameDisplay = document.getElementById('source-name');
const downloadBtn = document.getElementById('download-btn');
const xmlInput = document.getElementById('xml-input');
const analyzeBtn = document.getElementById('analyze-btn');
const analyzeUploadBtn = document.getElementById('analyze-upload-btn');
const userInstructions = document.getElementById('user-instructions');
let selectedFile = null;

// --- 1. Tab Logic (Global) ---
function switchTab(tabId) {
    // Update URL hash without reloading
    window.history.replaceState(null, null, `#${tabId}`);

    // Buttons
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.tab === tabId);
    });

    // Content
    document.getElementById('tab-upload').classList.toggle('hidden-tab', tabId !== 'upload');
    document.getElementById('tab-paste').classList.toggle('hidden-tab', tabId !== 'paste');
    document.getElementById('tab-upload').classList.toggle('active', tabId === 'upload');

    // Layout editor if switching to paste tab
    if (tabId === 'paste' && editor) {
        setTimeout(() => {
            editor.layout();
        }, 10);
    }
}

// --- Route Handler ---
function checkRoute() {
    const hash = window.location.hash.replace('#', '');
    const landing = document.getElementById('landing-page');

    // Check if user has seen landing page or explicit hash
    if (sessionStorage.getItem('seenLanding') === 'true' || hash) {
        if (landing) {
            landing.style.display = 'none'; // Skip animation
        }
        const mainApp = document.getElementById('main-app');
        if (mainApp) {
            mainApp.classList.remove('hidden');
            // Force visibility of children (Header, Main, Sections)
            // They might be hidden by 'waiting-to-pop' or default opacity if enterApp was skipped
            const children = mainApp.querySelectorAll('header, main, section');
            children.forEach(child => {
                child.classList.remove('waiting-to-pop');
                child.style.opacity = '1';
                child.style.transform = 'none';
            });
            // Ensure title is visible
            const title = mainApp.querySelector('header h1');
            if (title) title.style.opacity = '1';
        }
    }

    if (hash === 'paste') {
        switchTab('paste');
    } else {
        switchTab('upload');
    }
}

window.addEventListener('load', checkRoute);


// --- 2. Monaco Editor Initialization ---
let editor; // Global editor instance

require.config({ paths: { 'vs': 'https://cdnjs.cloudflare.com/ajax/libs/monaco-editor/0.45.0/min/vs' } });

require(['vs/editor/editor.main'], function () {
    editor = monaco.editor.create(document.getElementById('editor-container'), {
        value: "<!-- Paste your Blue Prism XML here -->\n<process name='Example'>\n    \n</process>",
        language: 'xml',
        theme: 'vs-dark',
        automaticLayout: true,
        minimap: { enabled: false },
        fontSize: 14,
        fontFamily: "'JetBrains Mono', 'Consolas', monospace",
        scrollBeyondLastLine: false,
        padding: { top: 16, bottom: 16 }
    });

    // Add event listener for content changes
    editor.onDidChangeModelContent(() => {
        toggleAnalyzeButton();
    });

    // Check initial state
    toggleAnalyzeButton();

    // Initialize Mermaid
    if (window.mermaid) {
        mermaid.initialize({
            startOnLoad: false,
            theme: 'dark',
            securityLevel: 'loose',
            flowchart: {
                useMaxWidth: true,
                htmlLabels: true
            }
        });
    }
});

// --- 2b. Button State Logic ---
function toggleAnalyzeButton() {
    if (!editor || !analyzeBtn) return;
    const content = editor.getValue().trim();
    // Enable if content is not empty and not just the default comment
    analyzeBtn.disabled = content.length === 0 || content === "<!-- Paste your Blue Prism XML here -->";
}

// --- 3. Drag & Drop Initialization ---
if (dropZone) {
    ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
        dropZone.addEventListener(eventName, preventDefaults, false);
    });
    ['dragenter', 'dragover'].forEach(eventName => {
        dropZone.addEventListener(eventName, highlight, false);
    });
    ['dragleave', 'drop'].forEach(eventName => {
        dropZone.addEventListener(eventName, unhighlight, false);
    });
    dropZone.addEventListener('drop', handleDrop, false);
}

// --- 3. Drag & Drop Handlers ---
function preventDefaults(e) {
    e.preventDefault(); e.stopPropagation();
}
function highlight(e) { dropZone.classList.add('drag-over'); }
function unhighlight(e) { dropZone.classList.remove('drag-over'); }

function handleDrop(e) {
    const dt = e.dataTransfer;
    const files = dt.files;
    handleFiles(files);
}

// --- 4. Main Process Logic ---
async function handleFiles(files) {
    // Handle both event object or file list
    const fileList = files.target ? files.target.files : files;

    if (fileList.length === 0) return;
    const file = fileList[0];

    if (file.type !== "text/xml" && !file.name.endsWith(".xml")) {
        alert("Please upload a valid .xml file.");
        return;
    }

    // Update UI to show selected file
    selectedFile = file;
    const fileInfo = document.getElementById('file-info');
    const fileNameSpan = document.getElementById('selected-filename');
    const uploadActions = document.getElementById('upload-actions');

    if (fileInfo && fileNameSpan) {
        fileNameSpan.textContent = file.name;
        fileInfo.classList.remove('hidden');
    }

    if (uploadActions) {
        uploadActions.classList.remove('hidden');
    }
}

async function handleFileAnalysis() {
    if (!selectedFile) {
        alert("No file selected!");
        return;
    }

    startLoading();
    const formData = new FormData();
    formData.append('file', selectedFile);

    // Append User Instructions
    const instructions = userInstructions ? userInstructions.value.trim() : "";
    if (instructions) {
        formData.append('user_instructions', instructions);
    }

    await sendAuditRequest(formData);
}

async function handlePasteAnalysis() {
    if (!editor) return;
    const content = editor.getValue().trim();
    if (!content) return;

    startLoading();
    const formData = new FormData();
    formData.append('xml_content', content);

    // Append User Instructions
    const instructions = userInstructions ? userInstructions.value.trim() : "";
    if (instructions) {
        formData.append('user_instructions', instructions);
    }

    await sendAuditRequest(formData);
}

// --- 3D AI GLOBE ANIMATION ---
const globeCanvas = document.getElementById('ai-globe');
let globeAnimationId;

function initAIGlobe() {
    if (!globeCanvas) return;
    const ctx = globeCanvas.getContext('2d');
    let width, height;
    let particles = [];
    let coreParticles = [];

    // Config
    // Config
    // Config
    const particleCount = 850; // Slight increase
    const globeRadius = 900; // Massive scale (2x)
    const cubeSize = 180; // 2x to match proportion

    // Rotation State
    let rotationSpeed = { x: 0.002, y: 0.003 }; // Current speed
    let targetSpeed = { x: 0.002, y: 0.003 };   // Target based on mouse
    const baseSpeed = { x: 0.002, y: 0.003 };   // Idle speed

    // Resize
    function resize() {
        width = window.innerWidth;
        height = window.innerHeight;
        globeCanvas.width = width;
        globeCanvas.height = height;
    }
    resize();

    // Interaction
    let lastMoveTime = 0;
    let isInteracting = false;
    let friction = 0.98; // Smoother drift

    window.addEventListener('mousemove', (e) => {
        isInteracting = true;
        lastMoveTime = Date.now();
        // Sensitivity
        const SENSITIVITY = 0.005;

        // X-axis (Pitch): User said "opposite" again, so we flip back to positive.
        // Mouse Down (Positive Y) -> Rotate Positive X
        rotationSpeed.x = e.movementY * SENSITIVITY;

        // Y-axis (Yaw)
        rotationSpeed.y = e.movementX * SENSITIVITY;
    });



    // Particle Class
    class Particle {
        constructor(type, x, y, z) {
            this.type = type; // 'globe', 'cube_edge', 'text'

            if (type === 'globe') {
                const theta = Math.random() * 2 * Math.PI;
                const phi = Math.acos((Math.random() * 2) - 1);
                this.pos3D = {
                    x: globeRadius * Math.sin(phi) * Math.cos(theta),
                    y: globeRadius * Math.sin(phi) * Math.sin(theta),
                    z: globeRadius * Math.cos(phi)
                };
                this.velocity = {
                    x: (Math.random() - 0.5) * 0.5,
                    y: (Math.random() - 0.5) * 0.5,
                    z: (Math.random() - 0.5) * 0.5
                };
            } else {
                // Fixed position for Cube/Text (will just rotate)
                this.pos3D = { x: x, y: y, z: z };
                this.velocity = { x: 0, y: 0, z: 0 };
            }

            this.x = 0; this.y = 0; this.z = 0; this.scale = 1;
        }

        rotate(angleX, angleY) {
            let x = this.pos3D.x * Math.cos(angleY) - this.pos3D.z * Math.sin(angleY);
            let z = this.pos3D.x * Math.sin(angleY) + this.pos3D.z * Math.cos(angleY);
            this.pos3D.x = x;
            this.pos3D.z = z;

            let y = this.pos3D.y * Math.cos(angleX) - this.pos3D.z * Math.sin(angleX);
            z = this.pos3D.y * Math.sin(angleX) + this.pos3D.z * Math.cos(angleX);
            this.pos3D.y = y;
            this.pos3D.z = z;
        }

        project() {
            const fov = 350;
            const scale = fov / (fov + this.pos3D.z + globeRadius + 200);

            this.x = width / 2 + this.pos3D.x * scale;
            this.y = height / 2 + this.pos3D.y * scale;
            this.scale = scale;
        }

        draw() {
            const alpha = Math.max(0.1, (this.scale - 0.2) * 1.5);

            if (this.type === 'text') {
                ctx.fillStyle = `rgba(255, 255, 255, ${alpha + 0.8})`; // Max visibility
                ctx.beginPath();
                ctx.arc(this.x, this.y, 2.0 * this.scale, 0, Math.PI * 2); // Larger dots
                ctx.fill();
            } else if (this.type === 'cube_edge') {
                ctx.fillStyle = `rgba(99, 102, 241, 0.1)`; // Almost transparent corners
                ctx.beginPath();
                ctx.arc(this.x, this.y, 2 * this.scale, 0, Math.PI * 2);
                ctx.fill();
            } else {
                // Globe
                ctx.fillStyle = `rgba(168, 85, 247, ${alpha + 0.4})`; // Very visible dots
                ctx.beginPath();
                ctx.arc(this.x, this.y, 4 * this.scale, 0, Math.PI * 2); // Larger dots (4x)
                ctx.fill();
            }
        }
    }

    // --- BUILD CUBE & TEXT ---
    function createCore() {
        // 1. Cube Corners
        const s = cubeSize;
        const corners = [
            [-s, -s, -s], [s, -s, -s], [s, s, -s], [-s, s, -s], // Back face
            [-s, -s, s], [s, -s, s], [s, s, s], [-s, s, s]      // Front face
        ];
        corners.forEach(c => coreParticles.push(new Particle('cube_edge', c[0], c[1], c[2])));

        // 2. AI Text Particles (Mapped to Front Face Z=s and Back Face Z=-s)
        const offCanvas = document.createElement('canvas');
        const offCtx = offCanvas.getContext('2d', { willReadFrequently: true });
        // Make canvas roughly size of cube face
        const res = Math.floor(cubeSize * 2.5);
        offCanvas.width = res;
        offCanvas.height = res;

        offCtx.fillStyle = 'white';
        offCtx.font = `bold ${Math.floor(res / 2)}px 'Outfit', sans-serif`;
        offCtx.textAlign = 'center';
        offCtx.textBaseline = 'middle';
        offCtx.fillText('AI', res / 2, res / 2);

        const imgData = offCtx.getImageData(0, 0, res, res).data;
        const step = 6; // Denser particles for better readability

        for (let y = 0; y < res; y += step) {
            for (let x = 0; x < res; x += step) {
                const index = (y * res + x) * 4;
                if (imgData[index + 3] > 128) {
                    // Map 2D -> 3D centered on Face
                    const posX = (x - res / 2); // Center x
                    const posY = (y - res / 2); // Center y

                    // Front Face
                    coreParticles.push(new Particle('text', posX, posY, s));
                    // Back Face (Inverse)
                    coreParticles.push(new Particle('text', posX, posY, -s));
                }
            }
        }
    }

    // Init Parts
    for (let i = 0; i < particleCount; i++) {
        particles.push(new Particle('globe'));
    }
    createCore();

    // Animation Loop
    function animate() {
        ctx.clearRect(0, 0, width, height);

        const allParticles = [...coreParticles, ...particles];

        // Update Rotation
        // Check if mouse has stopped moving for > 150ms
        if (isInteracting && (Date.now() - lastMoveTime > 150)) {
            isInteracting = false;
        }

        if (!isInteracting) {
            // Smoothly return to Base Speed (Idle)
            rotationSpeed.x += (baseSpeed.x - rotationSpeed.x) * 0.05;
            rotationSpeed.y += (baseSpeed.y - rotationSpeed.y) * 0.05;
        } else {
            // While interacting, drift slows down slightly
            rotationSpeed.x *= friction;
            rotationSpeed.y *= friction;
        }

        // Update Position
        allParticles.forEach(p => {
            p.rotate(rotationSpeed.x, rotationSpeed.y);
            p.project();
        });

        allParticles.sort((a, b) => a.scale - b.scale);

        // Draw Cube Edges (Connect the 8 corners)
        // We know indices 0-7 are corners
        // 0-3: Back, 4-7: Front
        ctx.lineWidth = 1;
        ctx.strokeStyle = `rgba(255, 255, 255, 0.05)`; // Very subtle/transparent frame

        const c = coreParticles.slice(0, 8); // Corners
        if (c.length === 8) {
            ctx.beginPath();
            // Back Face
            ctx.moveTo(c[0].x, c[0].y); ctx.lineTo(c[1].x, c[1].y);
            ctx.lineTo(c[2].x, c[2].y); ctx.lineTo(c[3].x, c[3].y); ctx.closePath();
            // Front Face
            ctx.moveTo(c[4].x, c[4].y); ctx.lineTo(c[5].x, c[5].y);
            ctx.lineTo(c[6].x, c[6].y); ctx.lineTo(c[7].x, c[7].y); ctx.closePath();
            // Connecting Edges
            ctx.moveTo(c[0].x, c[0].y); ctx.lineTo(c[4].x, c[4].y);
            ctx.moveTo(c[1].x, c[1].y); ctx.lineTo(c[5].x, c[5].y);
            ctx.moveTo(c[2].x, c[2].y); ctx.lineTo(c[6].x, c[6].y);
            ctx.moveTo(c[3].x, c[3].y); ctx.lineTo(c[7].x, c[7].y);
            ctx.stroke();
        }

        // Draw Globe Connections
        ctx.strokeStyle = `rgba(99, 102, 241, 0.75)`; // Very strong lines
        ctx.lineWidth = 1.8;

        // Filter just globe particles for lines
        const globeParts = allParticles.filter(p => p.type === 'globe');
        for (let i = 0; i < globeParts.length; i++) {
            const p1 = globeParts[i];
            for (let j = i + 1; j < globeParts.length; j++) {
                const p2 = globeParts[j];
                const dx = p1.pos3D.x - p2.pos3D.x;
                const dy = p1.pos3D.y - p2.pos3D.y;
                const dz = p1.pos3D.z - p2.pos3D.z;
                const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
                if (dist < 110) {
                    const avgScale = (p1.scale + p2.scale) / 2;
                    if (avgScale > 0.6) {
                        ctx.beginPath();
                        ctx.moveTo(p1.x, p1.y);
                        ctx.lineTo(p2.x, p2.y);
                        ctx.stroke();
                    }
                }
            }
        }

        // Draw All Dots
        allParticles.forEach(p => p.draw());

        globeAnimationId = requestAnimationFrame(animate);
    }
    animate();
}

function stopAIGlobe() {
    if (globeAnimationId) cancelAnimationFrame(globeAnimationId);
}

// --- LANDING PAGE LOGIC ---
initAIGlobe();

window.enterApp = function () {
    stopAIGlobe(); // Pause animation for performance

    // Elements
    const landingPage = document.getElementById('landing-page');
    const landingContent = document.querySelector('.landing-content');
    const landingTitle = document.querySelector('.landing-content h1');
    const landingOther = document.querySelectorAll('.landing-content p, #start-btn');
    const globe = document.getElementById('ai-globe'); // Target new globe

    const mainApp = document.getElementById('main-app');
    const mainHeader = document.querySelector('header');
    const mainTitle = document.querySelector('header h1');
    const elementsToPop = document.querySelectorAll('header .subtitle, main > section');

    // 1. Prepare Main App for Measurement
    // We need it visible to measure, but we don't want the user to see it yet.

    // Hide the actual target title so we don't see double during animation
    mainTitle.style.opacity = '0';

    // Prepare other elements for "Pop In" effect
    // ACTION: Add class BEFORE removing hidden to ensure default animations don't run
    elementsToPop.forEach(el => {
        el.classList.add('waiting-to-pop');
    });

    // NOW show container (it will be invisible/frozen by helper classes)
    mainApp.classList.remove('hidden');
    mainApp.style.opacity = '1'; // Ensure it's visible (resetting potential exitApp fade-out)

    // 2. FLIP Calculation
    window.scrollTo(0, 0); // Ensure scroll is at top
    landingTitle.style.transition = 'none';
    landingTitle.style.transform = 'none'; // Force reset to natural position
    landingTitle.offsetHeight; // Force reflow

    const startRect = landingTitle.getBoundingClientRect();
    const endRect = mainTitle.getBoundingClientRect();

    // 3. Fade out Landing Page non-moving elements and background
    landingPage.style.transition = 'background-color 0.8s ease-out';
    landingPage.style.backgroundColor = 'transparent';

    landingOther.forEach(el => {
        el.style.opacity = '0';
        el.style.transition = 'opacity 0.4s ease-out';
    });

    // Fade out Globe
    if (globe) {
        globe.style.opacity = '0';
        globe.style.transition = 'opacity 0.6s ease-out';
    }

    // 4. Execute FLIP on Landing Title
    // Calculate translation
    const startX = startRect.left + startRect.width / 2;
    const startY = startRect.top + startRect.height / 2;
    const endX = endRect.left + endRect.width / 2;
    const endY = endRect.top + endRect.height / 2;

    const moveX = endX - startX;
    const moveY = endY - startY;

    // Calculate scale
    // We want the final visual size to match. 
    // landingTitle font-size is 4rem. mainTitle is 3rem. 
    // Scale factor = 3 / 4 = 0.75.
    const scale = 3 / 4;

    // Apply Transition
    landingTitle.style.position = 'relative';
    landingTitle.style.zIndex = '10000'; // Ensure on top
    landingTitle.style.transformOrigin = 'center center'; // Match our center-based calc
    landingTitle.style.transition = 'transform 0.8s cubic-bezier(0.34, 1.56, 0.64, 1)';
    landingTitle.style.transform = `translate(${moveX}px, ${moveY}px) scale(${scale})`;

    // 5. Cleanup & Reveal Main App
    setTimeout(() => {
        // Hide Landing Page completely
        landingPage.style.display = 'none';

        // Show real Main Title
        mainTitle.style.opacity = '1';

        // Trigger Pop In animations staggered
        elementsToPop.forEach((el, index) => {
            setTimeout(() => {
                el.classList.remove('waiting-to-pop');
                el.classList.add('pop-in');
            }, index * 100); // 100ms delay between items
        });

    }, 800); // Match transition duration
}

// --- 6. Reverse / Exit App Logic ---
window.exitApp = function () {
    // Elements (Same as enterApp)
    const landingPage = document.getElementById('landing-page');
    const landingContent = document.querySelector('.landing-content');
    const landingTitle = document.querySelector('.landing-content h1');
    const landingOther = document.querySelectorAll('.landing-content p, #start-btn');
    const globe = document.getElementById('ai-globe');

    const mainApp = document.getElementById('main-app');
    const mainTitle = document.querySelector('header h1');
    const elementsToPop = document.querySelectorAll('header .subtitle, main > section');

    // 0. RESET FOUC Prevention Class
    document.documentElement.classList.remove('skip-landing');

    // 1. Prepare Transitions
    // Fade out main content (reverse pop)
    elementsToPop.forEach(el => {
        el.classList.remove('pop-in');
        el.classList.add('waiting-to-pop'); // Makes them opacity 0 again
    });

    // 2. FLIP Setup: Main Title -> Landing Title
    // Get current position of Main Title (Start)
    const startRect = mainTitle.getBoundingClientRect();

    // Show Landing Page (but hidden content) to measure Landing Title
    landingPage.style.display = 'flex'; // Restore display
    landingPage.style.backgroundColor = 'transparent'; // Still transparent initially
    landingTitle.style.transform = 'none'; // Reset transform to measure natural position
    landingTitle.style.opacity = '0'; // Hide until ready

    // Get target position of Landing Title (End)
    const endRect = landingTitle.getBoundingClientRect();

    // 3. Position Landing Title at Start Position (Main Title)
    const startX = startRect.left + startRect.width / 2;
    const startY = startRect.top + startRect.height / 2;
    const endX = endRect.left + endRect.width / 2;
    const endY = endRect.top + endRect.height / 2;

    const moveX = startX - endX;
    const moveY = startY - endY;

    // Scale: Main (3rem) -> Landing (4rem)
    // We are putting Landing Title at Main Position.
    // So we need to scale Landing Title DOWN to 0.75 to match Main Title size initially.
    const initialScale = 3 / 4;

    // Apply Initial State to Landing Title
    landingTitle.style.transition = 'none';
    landingTitle.style.transform = `translate(${moveX}px, ${moveY}px) scale(${initialScale})`;
    landingTitle.style.opacity = '1'; // Show it now
    mainTitle.style.opacity = '0'; // Hide Main Title

    // 4. Force Reflow
    landingTitle.offsetHeight;

    // 5. Execute Animation (Go to Natural State)
    landingTitle.style.transition = 'transform 0.8s cubic-bezier(0.34, 1.56, 0.64, 1)';
    landingTitle.style.transform = 'translate(0, 0) scale(1)';

    // 6. Fade In Landing Page Background & Contents
    landingPage.style.backgroundColor = '#000'; // Or whatever default was (check CSS) - actually CSS sets #landing-page bg to #000

    // We need to wait a tiny bit for bg transition to look good?
    // The previous enterApp used 'background-color 0.8s'
    landingPage.style.transition = 'background-color 0.8s ease-in';

    // Fade in other landing elements
    setTimeout(() => {
        landingOther.forEach(el => {
            el.style.opacity = '1';
            el.style.transition = 'opacity 0.6s ease-in';
        });
        if (globe) {
            globe.style.opacity = '0.8'; // Restore globe opacity
            globe.style.transition = 'opacity 0.8s ease-in';
        }
    }, 200);

    // 7. Cleanup & Hiding Main App
    setTimeout(() => {
        mainApp.classList.add('hidden');
        mainApp.style.opacity = '0'; // Reset for next enter

        // Reset the UI to initial state (Upload tab) so next entry is fresh
        resetUI();

        // Restart Loader Animation?
        initAIGlobe(); // Restart loop

        // RESET SESSION & URL
        sessionStorage.removeItem('seenLanding');
        window.history.replaceState(null, '', '/');
    }, 800);
}

function startLoading() {
    uploadSection.classList.add('hidden');
    loader.classList.remove('hidden');
}

async function sendAuditRequest(formData) {
    try {
        const response = await fetch('/audit-process', {
            method: 'POST',
            body: formData
        });
        const data = await response.json();

        // Delay for UI smoothness
        setTimeout(() => {
            renderResults(data);
        }, 1200);
    } catch (error) {
        console.error("Error:", error);
        alert("An error occurred during analysis.");
        resetUI();
    }
}

// --- 5. Render Results ---
function renderResults(data) {
    // stopLoaderAnimation(); // No longer needed for loader
    loader.classList.add('hidden');
    resultsSection.classList.remove('hidden');

    const report = data.analysis_report;

    // --- Render Graph ---
    if (data.graph_data) {
        renderGraph(data.graph_data, report.issues || []);
    }
    const score = report.score || 0;

    // --- NEW DASHBOARD RENDERING ---
    const summaryCard = resultsSection.querySelector('.summary-card');
    const stats = report.stats || { critical_fixes: 0, formatting_issues: 0, connected_issues: 0, broken_links: 0 };
    const insights = report.actionable_insights || ["Analysis complete. No specific insights returned."];
    const flow = report.execution_path || [];

    // Inject New HTML Structure
    summaryCard.innerHTML = `
        <div class="summary-top-row">
            <!-- Score (Left) -->
            <div class="score-container">
                <svg class="progress-ring" width="120" height="120">
                    <circle class="progress-ring__circle" stroke="white" stroke-width="8" fill="transparent"
                        r="52" cx="60" cy="60" />
                </svg>
                <div class="score-text">
                    <span id="score-value">0</span>
                    <span class="score-label">Score</span>
                </div>
            </div>

            <!-- Details (Right Side) -->
            <div class="summary-details">
                <!-- Stats Grid -->
                <div class="stats-grid">
                    <div class="stat-pill" data-category="Critical" onclick="filterStats('Critical')" style="cursor: pointer;">
                        <div class="stat-icon red"><i class="fa-solid fa-shield-virus"></i></div>
                        <div class="stat-text">
                            <h4>${stats.critical_fixes || 0}</h4>
                            <p>Critical Fixes</p>
                        </div>
                    </div>
                    <div class="stat-pill" data-category="Formatting" onclick="filterStats('Formatting')" style="cursor: pointer;">
                        <div class="stat-icon yellow"><i class="fa-solid fa-triangle-exclamation"></i></div>
                        <div class="stat-text">
                            <h4>${stats.formatting_issues || 0}</h4>
                            <p>Formatting</p>
                        </div>
                    </div>
                    <div class="stat-pill" data-category="Connected" onclick="filterStats('Connected')" style="cursor: pointer;">
                        <div class="stat-icon green"><i class="fa-solid fa-link"></i></div>
                        <div class="stat-text">
                            <h4>${stats.connected_issues || 0}</h4>
                            <p>Connected</p>
                        </div>
                    </div>
                    <div class="stat-pill" data-category="Fixed Links" onclick="filterStats('Fixed Links')" style="cursor: pointer;">
                        <div class="stat-icon blue"><i class="fa-solid fa-link-slash"></i></div>
                        <div class="stat-text">
                            <h4>${stats.broken_links || 0}</h4>
                            <p>Fixed Links</p>
                        </div>
                    </div>
                </div>

                <!-- Insights List -->
                <div class="insights-container">
                    <h4>Actionable Insights</h4>
                    <div class="insight-list">
                        ${insights.map(item => {
        // Handle both old string format and new object format for backward compatibility
        const isObj = typeof item === 'object' && item !== null;
        const msg = isObj ? item.message : item;
        const type = (isObj ? item.type : 'Info').toLowerCase();

        let iconClass = "fa-check";
        let colorClass = "";

        if (type.includes('critical') || type.includes('error')) {
            iconClass = "fa-shield-virus";
            colorClass = "critical"; // We will add CSS for this
        } else if (type.includes('warning')) {
            iconClass = "fa-triangle-exclamation";
            colorClass = "warning";
        }

        return `
                            <div class="insight-item ${colorClass}">
                                <div class="insight-icon ${colorClass}"><i class="fa-solid ${iconClass}"></i></div>
                                <span>${msg}</span>
                            </div>
                            `;
    }).join('')}
                    </div>
                </div>
            </div>
        </div>

        <!-- Flow Visual (Bottom) -->
        ${flow.length > 0 ? `
        <div class="flow-visual-container">
            <div class="flow-visual-inner">
                ${flow.map((step, idx) => `
                    <div class="flow-node ${step === 'Start' ? 'start' : step === 'End' ? 'end' : ''}">${step}</div>
                    ${idx < flow.length - 1 ? '<div class="flow-arrow"><i class="fa-solid fa-arrow-right"></i></div>' : ''}
                `).join('')}
            </div>
        </div>` : ''}
    `;

    // Re-run Animation Logic (Inline)
    setTimeout(() => {
        const circle = summaryCard.querySelector('.progress-ring__circle');
        const scoreValEl = summaryCard.querySelector('#score-value');

        if (circle && scoreValEl) {
            const radius = 52;
            const circumference = radius * 2 * Math.PI;
            circle.style.strokeDasharray = `${circumference} ${circumference}`;
            const offset = circumference - (score / 100) * circumference;
            circle.style.strokeDashoffset = offset;

            // Color
            if (score >= 80) circle.style.stroke = '#22c55e';
            else if (score >= 50) circle.style.stroke = '#eab308';
            else circle.style.stroke = '#ef4444';

            // Counter
            let start = 0;
            const duration = 1500;
            const stepTime = Math.max(10, Math.floor(duration / (score || 1)));
            const timer = setInterval(() => {
                if (start < score) {
                    start++;
                    scoreValEl.textContent = start;
                } else {
                    clearInterval(timer);
                }
            }, stepTime);
        }
    }, 100);

    // --- Interactive Stats Filters ---
    setupStatsFilters(report.issues || []);

    issuesList.innerHTML = '';
    const issues = report.issues || [];

    if (issues.length === 0) {
        issuesList.innerHTML = `<div class="issue-card severity-Low"><h4>Great Job!</h4><p>No issues found.</p></div>`;
    } else {
        issues.forEach((issue, index) => {
            const card = document.createElement('div');
            card.className = `issue-card severity-${issue.severity || 'Medium'}`;
            // Add click interaction if line number exists
            if (issue.lineNumber) {
                card.style.cursor = 'pointer';
                card.title = `Click to view at line ${issue.lineNumber}`;
                card.onclick = () => {
                    showDiffView(() => {
                        highlightIssueLine(issue);
                    });
                };
            }

            card.style.animationDelay = `${(index * 0.1) + 0.3}s`;
            card.innerHTML = `<h4>${issue.title}</h4><p>${issue.description}</p>`;
            issuesList.appendChild(card);
        });
    }

    if (data.corrected_xml) {
        // Store for Diff View
        window.tempCorrectedXML = data.corrected_xml;
        window.tempOriginalXML = data.original_xml || "<!-- No Original Source Found -->"; // Ensure backend sends this or we infer it

        // Actions
        const actionsDiv = document.createElement('div');
        actionsDiv.className = 'actions-bar fade-in stagger-1';
        actionsDiv.style.marginTop = '1.5rem';

        // Review Button
        const reviewBtn = document.createElement('button');
        reviewBtn.className = 'btn primary';
        reviewBtn.innerHTML = '<i class="fa-solid fa-code-compare"></i> Review Changes';
        reviewBtn.onclick = () => showDiffView();

        // Direct Download (Secondary)
        const dlBtn = document.createElement('button');
        dlBtn.className = 'btn secondary';
        dlBtn.innerHTML = '<i class="fa-solid fa-download"></i> Download Directly';
        dlBtn.onclick = () => triggerDownload(data.source, data.corrected_xml);

        // Reset
        const resetBtn = document.createElement('button');
        resetBtn.className = 'btn ghost';
        resetBtn.innerHTML = '<i class="fa-solid fa-arrow-rotate-right"></i> Audit Another';
        resetBtn.onclick = () => resetUI();

        actionsDiv.appendChild(reviewBtn);
        actionsDiv.appendChild(dlBtn);
        actionsDiv.appendChild(resetBtn);

        // Replace logic: We don't have a static actions bar anymore in HTML for this?
        // Actually, existing code uses static IDs for download/reset.
        // Let's hide the static bar and append our dynamic one, OR update the static one.
        // The static bar is `.actions-bar` inside `#results-section`.

        // Let's use the static one for simplicity but modify it.
        const staticBar = resultsSection.querySelector('.actions-bar');
        staticBar.innerHTML = ''; // Clear existing
        staticBar.appendChild(reviewBtn);
        staticBar.appendChild(dlBtn);
        staticBar.appendChild(resetBtn);

    } else {
        // No fix? Hide download
        const staticBar = resultsSection.querySelector('.actions-bar');
        if (staticBar) staticBar.innerHTML = '';
        downloadBtn.style.display = 'none';
    }
}

// --- 8. Helper: Date/Time & XML Formatting ---
function formatXML(xml) {
    if (!xml) return '';

    // 1. Remove XML declaration (<?xml ... ?>) to prevent line offsets
    xml = xml.replace(/<\?xml.*?\?>/g, '');

    // 2. Collapse whitespace within tags (attributes) to single spaces
    // This normalizes <tag \n attr="val"> to <tag attr="val">
    xml = xml.replace(/<[^>]+>/g, (match) => match.replace(/[\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' '));

    // 3. Strip whitespace between tags to reset formatting
    // BE CAREFUL: This assumes text nodes don't rely on leading/trailing whitespace for logic
    // But for typical Blue Prism XML, whitespace between tags is creating the diff noise.
    xml = xml.replace(/>\s+</g, '><');

    let formatted = '';
    // 4. Insert newlines between adjacent tags
    const reg = /(>)(<)(\/*)/g;
    xml = xml.replace(reg, '$1\r\n$2$3');

    let pad = 0;
    const lines = xml.split('\r\n');

    lines.forEach(node => {
        let indent = 0;
        node = node.trim();
        if (!node) return;

        if (node.match(/.+<\/\w[^>]*>$/)) {
            indent = 0; // <tag>...</tag> on one line
        } else if (node.match(/^<\/\w/)) {
            if (pad !== 0) pad -= 1; // </tag>
        } else if (node.match(/^<\w[^>]*[^\/]>.*$/)) {
            indent = 1; // <tag> (opening)
        } else {
            indent = 0; // Self-closing or text
        }

        let padding = '';
        for (let i = 0; i < pad; i++) padding += '    '; // 4 spaces indent

        formatted += padding + node + '\r\n';
        pad += indent;
    });
    return formatted.trim();
}

// Global Diff Editor Instance
let diffEditor;

function showDiffView(onReady) {
    const modal = document.getElementById('diff-modal');
    modal.classList.remove('hidden');

    if (!diffEditor) {
        require(['vs/editor/editor.main'], function () {
            diffEditor = monaco.editor.createDiffEditor(document.getElementById('diff-editor-container'), {
                automaticLayout: true,
                theme: 'vs-dark',
                originalEditable: false,
                readOnly: true,
                renderSideBySide: true,
                ignoreTrimWhitespace: false,
                renderIndicators: false
            });
            setModel();
            if (onReady) onReady();
        });
    } else {
        setModel();
        setTimeout(() => diffEditor.layout(), 50); // Resize fix
        if (onReady) onReady();
    }

    function setModel() {
        // Format both XMLs to ensure fair comparison
        const formattedOriginal = formatXML(window.tempOriginalXML);
        const formattedModified = formatXML(window.tempCorrectedXML);

        const originalModel = monaco.editor.createModel(formattedOriginal, 'xml');
        const modifiedModel = monaco.editor.createModel(formattedModified, 'xml');
        diffEditor.setModel({
            original: originalModel,
            modified: modifiedModel
        });
    }
}

// Bind Download Button in Modal
const modalDlBtn = document.getElementById('modal-download-btn');
const sourceName = sourceNameDisplay.innerText.replace(" file.xml", "").trim() || "process.xml";
// sourceName selector gets inner text which includes icon? 
// "file.xml" is hardcoded in initial HTML but updated in renderResults via innerHTML

// Get clean filename
const cleanName = sourceNameDisplay.innerText.trim();

modalDlBtn.onclick = () => {
    triggerDownload(cleanName, window.tempCorrectedXML);
    closeDiffView();
};


window.closeDiffView = function () {
    document.getElementById('diff-modal').classList.add('hidden');
}

function triggerDownload(filename, content) {
    const blob = new Blob([content], { type: 'text/xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `optimized_${filename.replace(/.*[\/\\]/, '')}`; // Simple basename
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
}

function animateScore(targetScore) {
    const circle = document.querySelector('.progress-ring__circle');
    const radius = circle.r.baseVal.value;
    const circumference = radius * 2 * Math.PI;

    circle.style.strokeDasharray = `${circumference} ${circumference}`;
    const offset = circumference - (targetScore / 100) * circumference;
    circle.style.strokeDashoffset = offset;

    if (targetScore >= 80) circle.style.stroke = '#22c55e';
    else if (targetScore >= 50) circle.style.stroke = '#eab308';
    else circle.style.stroke = '#ef4444';

    if (targetScore <= 0) {
        scoreValue.textContent = "0";
        return;
    }

    let start = 0;
    const duration = 1500;
    const stepTime = Math.max(10, Math.abs(Math.floor(duration / targetScore)));

    const timer = setInterval(() => {
        start++;
        scoreValue.textContent = start;
        if (start >= targetScore) clearInterval(timer);
    }, stepTime);
}

// --- 6. Reset UI ---
function resetUI() {
    // stopLoaderAnimation();
    loader.classList.add('hidden');
    resultsSection.classList.add('hidden');
    uploadSection.classList.remove('hidden');

    const fileInput = document.getElementById('file-input');
    if (fileInput) fileInput.value = '';

    if (editor) {
        editor.setValue("<!-- Paste your Blue Prism XML here -->\n<process name='Example'>\n    \n</process>");
        toggleAnalyzeButton();
    }

    // Hide visualization
    const vizContainer = document.getElementById('viz-container');
    if (vizContainer) vizContainer.classList.add('hidden');
}


// --- 7. Mermaid Graph Logic ---
let globalGraphData = null; // Store for lookup

async function renderGraph(graphData, issues) {
    globalGraphData = graphData;
    const vizContainer = document.getElementById('viz-container');
    const graphDiv = document.getElementById('mermaid-graph');
    const nodeDetails = document.getElementById('node-details-panel');
    const nodeProps = document.getElementById('node-props');

    if (!vizContainer || !graphDiv) return;

    vizContainer.classList.remove('hidden');
    nodeDetails.classList.add('hidden'); // Hide details initially
    graphDiv.innerHTML = '<div class="scanner" style="width:30px;height:30px;"></div>'; // Loading

    if (typeof mermaid === 'undefined') {
        graphDiv.innerHTML = `<div style="color:#eab308; padding:1rem; border:1px solid #eab308; border-radius:4px; background:rgba(234,179,8,0.1);">
            <p><strong>Visualization Unavailable</strong></p>
            <p style="font-size:0.9em; margin-top:0.5rem;">Mermaid.js library could not be loaded. Please check your internet connection and reload.</p>
        </div>`;
        return;
    }

    // 1. Build Mermaid Definition
    // graph TD; 
    // A[Name] --> B[Name];

    let chartDef = "graph TD\n";

    // Map existing issues to stage IDs if possible
    // Issues might be "Stage 'Calculate' has error" -> We need to match names or IDs.
    // The current Agent output provides "Stage '{name}' uses default name."
    // We will try to match by Name since Agent output might not have ID.
    const issueMap = new Set();
    issues.forEach(issue => {
        // Simple heuristic: extract quoted name
        const match = issue.title && issue.title.match(/'([^']+)'/);
        if (match) {
            issueMap.add(match[1]);
        }
        // Also check description
        const match2 = issue.description && issue.description.match(/'([^']+)'/);
        if (match2) {
            issueMap.add(match2[1]);
        }
    });

    // Add Nodes
    graphData.nodes.forEach(node => {
        // Sanitize name for ID (mermaid IDs must be alphanumeric)
        // We use the actual ID from XML as Mermaid ID if it's safe, else we hash it?
        // Let's use node.id but Replace non-alphanumeric chars with _
        const safeId = "node_" + node.id.replace(/[^a-zA-Z0-9]/g, '_');

        // Label
        let label = node.name || "Unnamed";

        // Sanitize Label: 
        // 1. Escape backslashes first (so we don't double escape later)
        label = label.replace(/\\/g, "\\\\");
        // 2. Wrap quotes to single quotes to avoid breaking container ""
        label = label.replace(/"/g, "'");
        // 3. Remove newlines
        label = label.replace(/[\n\r]+/g, " ");
        // 4. Escape special mermaid chars if needed (e.g. [], (), {}) inside the label?
        // Mermaid strings "label" usually handle these fine, provided broken quotes don't happen.
        // But let's be safe against some chars.

        // Shape based on type? 
        // Start/End -> (())
        // Decision -> {}
        // Calculation -> []
        let shapeStart = "[";
        let shapeEnd = "]";

        const typeLower = (node.type || "").toLowerCase();
        if (typeLower.includes('start') || typeLower.includes('end')) {
            shapeStart = "(["; shapeEnd = "])";
        } else if (typeLower.includes('decision') || typeLower.includes('choice')) {
            shapeStart = "{"; shapeEnd = "}";
        } else if (typeLower.includes('calculation') || typeLower.includes('multi')) {
            shapeStart = "["; shapeEnd = "]"; // Rect
        } else {
            shapeStart = "["; shapeEnd = "]"; // Default
        }

        chartDef += `    ${safeId}${shapeStart}"${label}"${shapeEnd}\n`;

        // Check for issues (Name match)
        if (issueMap.has(node.name)) {
            chartDef += `    class ${safeId} issue-node\n`;
        }

        // Click Event (Callback)
        // We use a global callback function name
        chartDef += `    click ${safeId} onNodeClick\n`;
    });

    // Add Edges
    graphData.edges.forEach(edge => {
        const fromId = "node_" + edge.from.replace(/[^a-zA-Z0-9]/g, '_');
        const toId = "node_" + edge.to.replace(/[^a-zA-Z0-9]/g, '_');

        let linkStyle = "-->";
        let label = "";

        if (edge.label) {
            // Sanitize edge label too
            let safeLabel = edge.label.replace(/"/g, "'").replace(/[\n\r]+/g, " ");
            label = `|${safeLabel}|`;
        }

        chartDef += `    ${fromId} ${linkStyle}${label} ${toId}\n`;
    });

    // 2. Render
    try {
        const { svg } = await mermaid.render('mermaid-svg-' + Date.now(), chartDef);
        graphDiv.innerHTML = svg;
    } catch (e) {
        console.error("Mermaid Render Error", e);
        // Show the actual error to user/dev
        graphDiv.innerHTML = `<div style="color:#ef4444; padding:1rem; border:1px solid #ef4444; border-radius:4px; background:rgba(239,68,68,0.1);">
            <p><strong>Failed to visualize graph.</strong></p>
            <p style="font-size:0.8em; font-family:monospace; margin-top:0.5rem;">${e.message}</p>
        </div>`;
    }
}

// Global Callback for Mermaid Click
window.onNodeClick = function (nodeId) {
    // nodeId will be "node_XXXXXXXX"
    // We need to find the original node data.
    if (!globalGraphData) return;

    // Reverse the safeId logic is hard, so let's linear search
    // We know safeId = "node_" + realId.replace(...)
    // Let's just store a mapping or search.

    // Since we only have one click handler, we pass the safe ID.
    // Let's look for the node where "node_" + safe(...) === clickedId

    const node = globalGraphData.nodes.find(n => {
        const safe = "node_" + n.id.replace(/[^a-zA-Z0-9]/g, '_');
        return safe === nodeId;
    });

    if (node) {
        showNodeDetails(node);
    }
}

// --- 7. Stats Filtering System ---
// --- 7. Stats Filtering System ---
// Make generic to access all issues globally or pass them in
let currentIssues = [];

window.setupStatsFilters = function (issues) {
    currentIssues = issues || [];
};

window.filterStats = function (category) {
    console.log("Filtering stats for:", category);
    console.log("Current Issues Count:", currentIssues.length);

    let filtered = currentIssues;

    // Toggle Active Class using data-category
    const pills = document.querySelectorAll('.stat-pill');
    pills.forEach(p => {
        if (p.dataset.category === category) {
            p.classList.add('active-filter');
        } else {
            p.classList.remove('active-filter');
        }
    });

    if (category !== 'All') {
        if (category === 'Critical') {
            filtered = currentIssues.filter(i => (i.severity && i.severity === 'High') || (i.category && i.category === 'Critical'));
        } else if (category === 'Formatting') {
            filtered = currentIssues.filter(i => (i.category && i.category === 'Formatting') || (i.title && i.title.includes('Format')));
        } else if (category === 'Connected') {
            filtered = currentIssues.filter(i => (i.category && (i.category === 'Connected' || i.category === 'Logic')));
        } else if (category === 'Fixed Links') {
            filtered = currentIssues.filter(i => (i.category && i.category === 'Link'));
        }
    }

    // Render Filtered List
    const listContainer = document.getElementById('issues-list');
    listContainer.innerHTML = '';

    console.log("Filtered Count:", filtered.length);

    if (filtered.length === 0) {
        listContainer.innerHTML = `<div class="issue-card"><h4>No ${category} Issues Displayed</h4><p>Select another category or view All.</p></div>`;
    } else {
        // Add Header to make it obvious
        const header = document.createElement('h3');
        header.innerText = `${category === 'All' ? 'All' : category} Issues (${filtered.length})`;
        header.style.marginBottom = '1rem';
        listContainer.appendChild(header);

        filtered.forEach((issue, index) => {
            const card = document.createElement('div');
            card.className = `issue-card severity-${issue.severity || 'Medium'}`;

            if (issue.lineNumber) {
                card.style.cursor = 'pointer';
                card.title = `Click to view at line ${issue.lineNumber}`;
                card.onclick = () => {
                    showDiffView(() => {
                        if (window.highlightIssueLine) {
                            highlightIssueLine(issue);
                        }
                    });
                };
            }

            card.style.animationDelay = `${(index * 0.1)}s`;
            const lineHtml = issue.lineNumber ? `<span class="line-tag" style="float: right; font-size: 0.8em; opacity: 0.7;">Line ${issue.lineNumber}</span>` : '';
            card.innerHTML = `<div class="card-header"><h4>${issue.title}</h4>${lineHtml}</div><p>${issue.description}</p>`;
            listContainer.appendChild(card);
        });
    }

    // Scroll to results so user sees the change
    setTimeout(() => {
        listContainer.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 100);
};

function showNodeDetails(node) {
    const nodeDetails = document.getElementById('node-details-panel');
    const nodeProps = document.getElementById('node-props');

    nodeDetails.classList.remove('hidden');

    let html = `
        <div class="prop-row">
            <span class="prop-key">Name</span>
            <span class="prop-value" style="font-weight:600; color:var(--primary)">${node.name}</span>
        </div>
        <div class="prop-row">
            <span class="prop-key">Type</span>
            <span class="prop-value">${node.type}</span>
        </div>
     `;

    // Specific interesting props
    const interesting = ['expression', 'narrative', 'stageid'];

    // Add all props from attributes
    for (const [key, val] of Object.entries(node.properties)) {
        if (key === 'name' || key === 'type') continue; // Already shown

        // If value is long, truncate?
        // HTML escape?

        html += `
            <div class="prop-row">
                <span class="prop-key">${key}</span>
                <span class="prop-value">${val || '<em>(empty)</em>'}</span>
            </div>
         `;
    }

    nodeProps.innerHTML = html;
}

// --- 9. UI Helpers ---
window.toggleInstructions = function () {
    const container = document.getElementById('instructions-container');
    const btn = document.getElementById('toggle-instructions-btn');

    if (container.classList.contains('hidden')) {
        container.classList.remove('hidden');
        btn.innerHTML = '<i class="fa-solid fa-chevron-up"></i> Hide Instructions';
        btn.classList.add('active');
    } else {
        container.classList.add('hidden');
        const userText = document.getElementById('user-instructions').value.trim();
        if (userText) {
            btn.innerHTML = '<i class="fa-solid fa-check"></i> Instructions Added';
            btn.style.borderColor = 'var(--success)';
            btn.style.color = 'var(--success)';
        } else {
            btn.innerHTML = '<i class="fa-solid fa-pen-to-square"></i> Add Custom Instructions';
            btn.style.borderColor = '';
            btn.style.color = '';
        }
    }
}

window.addInstruction = function (text) {
    const textarea = document.getElementById('user-instructions');
    const existing = textarea.value.trim();

    if (existing && !existing.includes(text)) {
        textarea.value = existing + "\n\n" + text;
    } else if (!existing) {
        textarea.value = text;
    }

    const container = document.getElementById('instructions-container');
    const btn = document.getElementById('toggle-instructions-btn');

    if (container.classList.contains('hidden')) {
        toggleInstructions();
    }

    // Highlight
    textarea.style.borderColor = 'var(--primary)';
    setTimeout(() => {
        textarea.style.borderColor = '';
    }, 500);
}

// --- 10. Session Persistence ---
const startBtn = document.getElementById('start-btn');
if (startBtn) {
    startBtn.addEventListener('click', window.enterApp);
}


// --- Helper: Highlight Line (Global) ---
// --- Helper: Highlight Line (Global) ---
window.highlightIssueLine = function (issueOrLine) {
    if (!diffEditor) {
        console.warn("Diff Editor not ready for highlight");
        return;
    }
    const originalEditor = diffEditor.getOriginalEditor();
    const model = originalEditor.getModel();

    let line = -1;

    // Handle both old (line number only) and new (issue object) input
    if (typeof issueOrLine === 'object' && issueOrLine !== null) {
        const issue = issueOrLine;
        const text = model.getValue();

        // 1. Try Smart Highlight by Stage ID (metadata)
        if (issue.metadata && issue.metadata.stage_id) {
            const stageId = issue.metadata.stage_id;
            // Search for stageid="THE_ID" in the FULL text (which is formatted)
            // We use simple string matching or regex.
            // Since the XML is formatted, we look for 'stageid="123"'

            const regex = new RegExp(`stageid=["']${stageId}["']`);
            const match = text.match(regex);

            if (match) {
                // Find line number of the match
                // We can't use match.index directly to get line number easily without iterating
                // Monaco model has helper?
                const pos = model.getPositionAt(match.index);
                line = pos.lineNumber;
                console.log(`Found Stage ID ${stageId} at line ${line}`);
            }
        }

        // 2. Fallback: Search by Stage Name extracted from Description/Title
        if (line === -1) {
            // Heuristic: Extract text inside single quotes
            const extractName = (str) => {
                if (!str) return null;
                const match = str.match(/'([^']+)'/);
                return match ? match[1] : null;
            };

            const extractedName = extractName(issue.description) || extractName(issue.title);

            if (extractedName) {
                console.log(`Searching for Stage Name: ${extractedName}`);
                const regex = new RegExp(`name=["']${extractedName}["']`);
                const match = text.match(regex);

                if (match) {
                    const pos = model.getPositionAt(match.index);
                    line = pos.lineNumber;
                    console.log(`Found Stage Name '${extractedName}' at line ${line}`);
                }
            }
        }

        // 3. Fallback: Snippet Matching (Raw Content)
        if (line === -1 && issue.metadata && issue.metadata.snippet) {
            const snippet = issue.metadata.snippet.replace(/\s+/g, '');
            if (snippet.length > 5) { // Avoid matching very short snippets
                const lineCount = model.getLineCount();
                for (let i = 1; i <= lineCount; i++) {
                    const lineContent = model.getLineContent(i).replace(/\s+/g, '');
                    if (lineContent.includes(snippet)) {
                        line = i;
                        console.log(`Found Snippet match at line ${line}`);
                        break;
                    }
                }
            }
        }

        // 4. Last Result: Use provided line number (Likely inaccurate if formatted)
        if (line === -1 && issue.lineNumber) {
            console.warn("All search methods failed, using fallback line number.");
            line = issue.lineNumber;
        }

    } else {
        // Legacy: Just a number
        line = issueOrLine;
    }

    if (line < 1) return;

    // Reveal line
    originalEditor.revealLineInCenter(line);

    // Decorate line
    const decorations = [{
        range: new monaco.Range(line, 1, line, 1),
        options: {
            isWholeLine: true,
            className: 'issue-highlight-line',
            glyphMarginClassName: 'issue-highlight-glyph'
        }
    }];

    // Save decorations to clear later if needed (optional)
    window.issueDecorations = originalEditor.deltaDecorations(window.issueDecorations || [], decorations);
};