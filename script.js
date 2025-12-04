// ============================================
// CONFIGURACIÓN INICIAL
// ============================================
let params = {
    A: 5.0,
    x0: 0.0,
    y0: 0.0,
    z0: 0.0,
    sigmaX: 1.5,
    sigmaY: 1.5
};

let animationId = null;
let rotationActive = false;
let cameraState3D = null;
const Z_FIXED = 0.0;
let currentViewMode = 'arrows';

// ============================================
// 1. FUNCIONES MATEMÁTICAS - CORREGIDAS
// ============================================
function influence(x, y, z, p = params) {
    const gaussian = p.A * Math.exp(
        -((x - p.x0) ** 2) / (p.sigmaX ** 2) - 
        ((y - p.y0) ** 2) / (p.sigmaY ** 2)
    );
    const logistic = 1 / (1 + Math.exp(-(z - p.z0)));
    return gaussian * logistic;
}

function gradient(x, y, z, p = params) {
    // CORRECCIÓN: El problema estaba en la derivada de la sigmoide
    const common = p.A * Math.exp(
        -((x - p.x0) ** 2) / (p.sigmaX ** 2) - 
        ((y - p.y0) ** 2) / (p.sigmaY ** 2)
    );
    
    // Derivadas CORREGIDAS
    const dIdx = common * (-2 * (x - p.x0) / (p.sigmaX ** 2)) / (1 + Math.exp(-(z - p.z0)));
    const dIdy = common * (-2 * (y - p.y0) / (p.sigmaY ** 2)) / (1 + Math.exp(-(z - p.z0)));
    
    // Derivada respecto a z CORREGIDA
    const logistic = 1 / (1 + Math.exp(-(z - p.z0)));
    const logistic_derivative = Math.exp(-(z - p.z0)) / ((1 + Math.exp(-(z - p.z0))) ** 2);
    const dIdz = p.A * Math.exp(
        -((x - p.x0) ** 2) / (p.sigmaX ** 2) - 
        ((y - p.y0) ** 2) / (p.sigmaY ** 2)
    ) * logistic_derivative;
    
    const magnitude = Math.sqrt(dIdx ** 2 + dIdy ** 2 + dIdz ** 2);
    return { dIdx, dIdy, dIdz, magnitude };
}

// ============================================
// 2. ANÁLISIS DE PUNTOS CRÍTICOS - CORREGIDO
// ============================================
function findCriticalPoints() {
    const points = [];
    const step = 0.5;
    
    // Buscar alrededor del centro y otros puntos
    for(let x = -4; x <= 4; x += step) {
        for(let y = -4; y <= 4; y += step) {
            const grad = gradient(x, y, Z_FIXED);
            // Si el gradiente es cercano a cero, es punto crítico
            if(Math.abs(grad.dIdx) < 0.1 && Math.abs(grad.dIdy) < 0.1) {
                const value = influence(x, y, Z_FIXED);
                points.push({x, y, value, grad});
            }
        }
    }
    
    // Ordenar por valor descendente (máximos primero)
    points.sort((a, b) => b.value - a.value);
    return points.slice(0, 3); // Top 3 puntos
}

function updateAnalysisPanel() {
    const points = findCriticalPoints();
    
    // CORRECCIÓN: Calcular gradiente en punto diferente al centro para ver cambios
    // Usar punto (1,1) para ver gradiente no cero
    const testX = params.x0 + 1.0;
    const testY = params.y0 + 1.0;
    const mainGrad = gradient(testX, testY, Z_FIXED);
    
    // Puntos críticos
    if(points.length > 0) {
        const pt = points[0];
        document.getElementById('critical-points').innerHTML = 
            `Máximo: (${pt.x.toFixed(2)}, ${pt.y.toFixed(2)})<br>Valor: ${pt.value.toFixed(4)}`;
    }
    
    // Velocidad de propagación
    document.getElementById('propagation-speed').innerHTML = 
        `Velocidad: ${mainGrad.magnitude.toFixed(4)}<br>Unidades/influencia`;
    
    // Dirección máxima - CORREGIDA para mostrar valores no cero
    const norm = Math.sqrt(mainGrad.dIdx ** 2 + mainGrad.dIdy ** 2);
    const normalizedX = norm > 0 ? mainGrad.dIdx / norm : 0;
    const normalizedY = norm > 0 ? mainGrad.dIdy / norm : 0;
    
    document.getElementById('max-direction').innerHTML = 
        `∇I = (${mainGrad.dIdx.toFixed(3)}, ${mainGrad.dIdy.toFixed(3)})<br>` +
        `Normalizado: (${normalizedX.toFixed(3)}, ${normalizedY.toFixed(3)})<br>` +
        `Ángulo: ${Math.atan2(mainGrad.dIdy, mainGrad.dIdx).toFixed(2)} rad`;
    
    // Actualizar display de parámetros
    document.getElementById('current-values').textContent = 
        `A=${params.A.toFixed(1)} | x₀=${params.x0.toFixed(1)} | y₀=${params.y0.toFixed(1)} | σₓ=${params.sigmaX.toFixed(1)} | σᵧ=${params.sigmaY.toFixed(1)} | z₀=${params.z0.toFixed(1)}`;
}

// ============================================
// 3. FUNCIONES AUXILIARES PARA VISUALIZACIÓN
// ============================================
function getColorForMagnitude(magnitude) {
    const maxMagnitude = 5;
    const normalized = Math.min(magnitude / maxMagnitude, 1);
    
    // Escala de color: azul (bajo) → rojo (alto)
    const r = Math.floor(normalized * 255);
    const g = 0;
    const b = Math.floor((1 - normalized) * 255);
    
    return `rgb(${r}, ${g}, ${b})`;
}

// ============================================
// 4. VISUALIZACIÓN 3D - OPTIMIZADA
// ============================================
function update3DPlot() {
    if (!document.getElementById('plot-3d')) return;
    
    const gridSize = 25;
    const x = Array.from({length: gridSize}, (_, i) => -5 + (10 * i)/(gridSize-1));
    const y = Array.from({length: gridSize}, (_, i) => -5 + (10 * i)/(gridSize-1));
    
    const Z = [];
    for(let i = 0; i < gridSize; i++) {
        Z[i] = [];
        for(let j = 0; j < gridSize; j++) {
            Z[i][j] = influence(x[i], y[j], Z_FIXED);
        }
    }
    
    const trace = {
        x: x, y: y, z: Z,
        type: 'surface',
        colorscale: 'Viridis',
        contours: {z: {show: true, width: 2, color: 'white'}},
        opacity: 0.9,
        lighting: {roughness: 0.8, fresnel: 0.5},
        colorbar: {title: 'Influencia I(x,y)', x: 1.02}
    };
    
    const container = document.getElementById('plot-3d');
    const width = Math.max(container.offsetWidth, 500);
    const height = 350;
    
    const layout = {
        title: 'Superficie 3D - Influencia Social',
        scene: {
            xaxis: {title: 'X (Tema 1)', gridcolor: 'lightgray', backgroundcolor: '#f0f8ff'},
            yaxis: {title: 'Y (Tema 2)', gridcolor: 'lightgray', backgroundcolor: '#f0f8ff'},
            zaxis: {title: 'Influencia I', gridcolor: 'lightgray', backgroundcolor: '#f0f8ff'},
            camera: cameraState3D || {eye: {x: 1.5, y: 1.5, z: 1}},
            aspectratio: {x: 1, y: 1, z: 0.7}
        },
        width: width,
        height: height,
        margin: {t: 40, b: 20, l: 20, r: 60},
        paper_bgcolor: 'white'
    };
    
    Plotly.react('plot-3d', [trace], layout).then(gd => {
        gd.on('plotly_relayout', data => {
            if(data['scene.camera']) {
                cameraState3D = {eye: data['scene.camera'].eye};
            }
        });
    });
}

// ============================================
// 5. VISUALIZACIÓN 2D - OPTIMIZADA Y ESTABLE
// ============================================
function update2DVectorField() {
    if (!document.getElementById('plot-2d')) return;
    
    const gridSize = 15;
    const x = Array.from({length: gridSize}, (_, i) => -5 + (10 * i)/(gridSize-1));
    const y = Array.from({length: gridSize}, (_, i) => -5 + (10 * i)/(gridSize-1));
    
    const X = [], Y = [], U = [], V = [], M = [];
    
    for(let i = 0; i < gridSize; i++) {
        for(let j = 0; j < gridSize; j++) {
            const grad = gradient(x[i], y[j], Z_FIXED);
            X.push(x[i]);
            Y.push(y[j]);
            U.push(grad.dIdx);
            V.push(grad.dIdy);
            M.push(grad.magnitude);
        }
    }
    
    // Actualizar nota del gráfico
    document.getElementById('graph-note-2d').textContent = 
        currentViewMode === 'arrows' 
        ? 'Flechas muestran dirección y magnitud del gradiente' 
        : 'Streamlines muestran trayectorias de propagación';
    
    const container = document.getElementById('plot-2d');
    const width = Math.max(container.offsetWidth, 500);
    const height = 350;
    
    if(currentViewMode === 'arrows') {
        // MODO FLECHAS
        const scatterTrace = {
            x: X,
            y: Y,
            mode: 'markers',
            marker: {
                size: 6,
                color: M,
                colorscale: 'Viridis',
                showscale: true,
                colorbar: {
                    title: 'Magnitud',
                    x: 1.02
                },
                opacity: 0.7
            },
            name: 'Puntos de malla',
            hoverinfo: 'x+y+z',
            hovertext: M.map((m, idx) => 
                `Gradiente: (${U[idx].toFixed(3)}, ${V[idx].toFixed(3)})<br>Magnitud: ${m.toFixed(4)}`
            )
        };
        
        // Flechas usando cone plot (más estable que annotations)
        const coneTrace = {
            x: X,
            y: Y,
            u: U,
            v: V,
            type: 'cone',
            colorscale: 'Viridis',
            sizemode: 'scaled',
            sizeref: 0.3,
            anchor: 'tail',
            showscale: false,
            hoverinfo: 'none'
        };
        
        // Punto central
        const centerTrace = {
            x: [params.x0],
            y: [params.y0],
            mode: 'markers',
            marker: {
                size: 15,
                color: 'red',
                symbol: 'circle',
                line: {color: 'white', width: 2}
            },
            name: 'Centro de influencia',
            hoverinfo: 'x+y+name'
        };
        
        const layout = {
            title: 'Campo Vectorial 2D - Flechas del Gradiente',
            xaxis: {
                title: 'Coordenada X',
                range: [-5.5, 5.5],
                gridcolor: 'lightgray',
                zeroline: true,
                zerolinecolor: '#999',
                zerolinewidth: 1
            },
            yaxis: {
                title: 'Coordenada Y',
                range: [-5.5, 5.5],
                scaleanchor: 'x',
                scaleratio: 1,
                gridcolor: 'lightgray',
                zeroline: true,
                zerolinecolor: '#999',
                zerolinewidth: 1
            },
            width: width,
            height: height,
            margin: {t: 40, b: 40, l: 50, r: 80},
            plot_bgcolor: '#f8f9fa',
            paper_bgcolor: 'white',
            showlegend: true,
            legend: {x: 1.02, y: 0.5},
            hovermode: 'closest'
        };
        
        Plotly.react('plot-2d', [scatterTrace, coneTrace, centerTrace], layout);
        
    } else {
        // MODO STREAMLINES
        const streamlines = [];
        const steps = 40;
        const density = 8;
        
        // Crear streamlines
        for(let i = 0; i < density; i++) {
            for(let j = 0; j < density; j++) {
                let xStart = -4 + (8 * i) / (density - 1);
                let yStart = -4 + (8 * j) / (density - 1);
                
                // Streamline hacia adelante
                let xp = xStart, yp = yStart;
                const forwardX = [xp], forwardY = [yp];
                
                for(let k = 0; k < steps; k++) {
                    const grad = gradient(xp, yp, Z_FIXED);
                    if(Math.abs(grad.dIdx) < 0.001 && Math.abs(grad.dIdy) < 0.001) break;
                    
                    const stepSize = 0.15;
                    xp += grad.dIdx * stepSize;
                    yp += grad.dIdy * stepSize;
                    
                    if(Math.abs(xp) > 5.5 || Math.abs(yp) > 5.5) break;
                    
                    forwardX.push(xp);
                    forwardY.push(yp);
                }
                
                // Streamline hacia atrás
                xp = xStart, yp = yStart;
                const backwardX = [xp], backwardY = [yp];
                
                for(let k = 0; k < steps; k++) {
                    const grad = gradient(xp, yp, Z_FIXED);
                    if(Math.abs(grad.dIdx) < 0.001 && Math.abs(grad.dIdy) < 0.001) break;
                    
                    const stepSize = -0.15;
                    xp += grad.dIdx * stepSize;
                    yp += grad.dIdy * stepSize;
                    
                    if(Math.abs(xp) > 5.5 || Math.abs(yp) > 5.5) break;
                    
                    backwardX.push(xp);
                    backwardY.push(yp);
                }
                
                // Combinar
                const fullX = [...backwardX.reverse(), ...forwardX];
                const fullY = [...backwardY.reverse(), ...forwardY];
                
                if(fullX.length > 3) {
                    streamlines.push({
                        x: fullX,
                        y: fullY,
                        mode: 'lines',
                        line: {
                            width: 2,
                            color: '#3498db',
                            shape: 'spline'
                        },
                        showlegend: false,
                        hoverinfo: 'none'
                    });
                }
            }
        }
        
        // Puntos críticos
        const criticalPoints = findCriticalPoints();
        if(criticalPoints.length > 0) {
            streamlines.push({
                x: criticalPoints.map(p => p.x),
                y: criticalPoints.map(p => p.y),
                mode: 'markers',
                marker: {
                    size: 12,
                    color: 'red',
                    symbol: 'circle',
                    line: {color: 'white', width: 2}
                },
                name: 'Puntos críticos',
                hoverinfo: 'x+y+text',
                text: criticalPoints.map(p => `Valor: ${p.value.toFixed(4)}`)
            });
        }
        
        // Centro actual
        streamlines.push({
            x: [params.x0],
            y: [params.y0],
            mode: 'markers',
            marker: {
                size: 15,
                color: 'green',
                symbol: 'star',
                line: {color: 'white', width: 2}
            },
            name: 'Centro actual',
            hoverinfo: 'x+y+name'
        });
        
        const layout = {
            title: 'Campo Vectorial 2D - Streamlines',
            xaxis: {
                title: 'Coordenada X',
                range: [-5.5, 5.5],
                gridcolor: 'lightgray',
                zeroline: true,
                zerolinecolor: '#999'
            },
            yaxis: {
                title: 'Coordenada Y',
                range: [-5.5, 5.5],
                scaleanchor: 'x',
                scaleratio: 1,
                gridcolor: 'lightgray',
                zeroline: true,
                zerolinecolor: '#999'
            },
            width: width,
            height: height,
            margin: {t: 40, b: 40, l: 50, r: 50},
            plot_bgcolor: '#f8f9fa',
            paper_bgcolor: 'white',
            showlegend: true,
            legend: {x: 1.02, y: 0.5},
            hovermode: 'closest'
        };
        
        Plotly.react('plot-2d', streamlines, layout);
    }
}

// ============================================
// 6. CONTROLES Y EVENTOS - OPTIMIZADOS
// ============================================
function initializeControls() {
    const controls = [
        { slider: 'slider-A', input: 'input-A', param: 'A' },
        { slider: 'slider-x0', input: 'input-x0', param: 'x0' },
        { slider: 'slider-y0', input: 'input-y0', param: 'y0' },
        { slider: 'slider-sigmaX', input: 'input-sigmaX', param: 'sigmaX' },
        { slider: 'slider-sigmaY', input: 'input-sigmaY', param: 'sigmaY' },
        { slider: 'slider-z0', input: 'input-z0', param: 'z0' }
    ];

    controls.forEach(ctrl => {
        const slider = document.getElementById(ctrl.slider);
        const input = document.getElementById(ctrl.input);

        const updateParam = (value) => {
            const numValue = parseFloat(value);
            if(!isNaN(numValue)) {
                params[ctrl.param] = numValue;
                input.value = value;
                slider.value = value;
                updateAllVisualizations();
            }
        };

        slider.addEventListener('input', (e) => updateParam(e.target.value));
        input.addEventListener('change', (e) => updateParam(e.target.value));
        input.addEventListener('input', (e) => updateParam(e.target.value));
    });

    // Botón de reinicio
    document.getElementById('btn-reset').addEventListener('click', () => {
        params = { A: 5.0, x0: 0.0, y0: 0.0, z0: 0.0, sigmaX: 1.5, sigmaY: 1.5 };
        cameraState3D = null;
        controls.forEach(ctrl => {
            document.getElementById(ctrl.slider).value = params[ctrl.param];
            document.getElementById(ctrl.input).value = params[ctrl.param];
        });
        updateAllVisualizations();
    });

    // Animación - OPTIMIZADA
    document.getElementById('btn-animate').addEventListener('click', toggleAnimation);

    // Encontrar máximos
    document.getElementById('btn-find-max').addEventListener('click', () => {
        const points = findCriticalPoints();
        if(points.length > 0) {
            const pt = points[0];
            params.x0 = pt.x;
            params.y0 = pt.y;
            document.getElementById('slider-x0').value = pt.x;
            document.getElementById('input-x0').value = pt.x;
            document.getElementById('slider-y0').value = pt.y;
            document.getElementById('input-y0').value = pt.y;
            updateAllVisualizations();
        }
    });

    // Control de vista 3D
    document.getElementById('btn-rotate').addEventListener('click', () => {
        rotationActive = !rotationActive;
        if(rotationActive) {
            startAutoRotation();
            document.getElementById('btn-rotate').innerHTML = '⏸️ Pausar Rotación';
            document.getElementById('btn-rotate').style.background = '#e74c3c';
        } else {
            document.getElementById('btn-rotate').innerHTML = '🔄 Rotar';
            document.getElementById('btn-rotate').style.background = '';
        }
    });

    document.getElementById('btn-reset-3d').addEventListener('click', () => {
        cameraState3D = null;
        update3DPlot();
    });

    // Modos de vista 2D
    document.querySelectorAll('input[name="view-mode"]').forEach(radio => {
        radio.addEventListener('change', (e) => {
            currentViewMode = e.target.value;
            update2DVectorField();
        });
    });
}

// ============================================
// 7. ANIMACIÓN Y ROTACIÓN - OPTIMIZADAS
// ============================================
let lastFrameTime = 0;
const FPS_LIMIT = 30;
const frameInterval = 1000 / FPS_LIMIT;

function toggleAnimation() {
    const btn = document.getElementById('btn-animate');
    
    if(animationId) {
        cancelAnimationFrame(animationId);
        animationId = null;
        btn.innerHTML = '▶️ Animación';
        btn.style.background = '#2ecc71';
        return;
    }
    
    btn.innerHTML = '⏸️ Detener Animación';
    btn.style.background = '#e74c3c';
    
    // Variables de control de tiempo
    let time = 0;
    let lastUpdateTime = 0;
    const UPDATE_INTERVAL = 50; // ms entre actualizaciones
    
    function animate(currentTime) {
        if(!animationId) return;
        
        // Control de FPS
        const deltaTime = currentTime - lastFrameTime;
        if (deltaTime < frameInterval) {
            animationId = requestAnimationFrame(animate);
            return;
        }
        lastFrameTime = currentTime;
        
        // Actualizar parámetros
        if (currentTime - lastUpdateTime > UPDATE_INTERVAL) {
            lastUpdateTime = currentTime;
            
            time += 0.03;
            params.x0 = 2 * Math.sin(time);
            params.y0 = 1.5 * Math.cos(time * 0.7);
            
            // Actualizar controles
            document.getElementById('input-x0').value = params.x0.toFixed(2);
            document.getElementById('input-y0').value = params.y0.toFixed(2);
            document.getElementById('slider-x0').value = params.x0;
            document.getElementById('slider-y0').value = params.y0;
            
            // Actualizar visualizaciones de forma optimizada
            updateVisualizationsOptimized();
        }
        
        animationId = requestAnimationFrame(animate);
    }
    
    animationId = requestAnimationFrame(animate);
}

function startAutoRotation() {
    let angle = 0;
    let lastRotationTime = 0;
    
    function rotate(currentTime) {
        if(!rotationActive) return;
        
        // Limitar FPS
        if (currentTime - lastRotationTime < frameInterval) {
            requestAnimationFrame(rotate);
            return;
        }
        lastRotationTime = currentTime;
        
        angle += 0.01;
        cameraState3D = {
            eye: {
                x: 2 * Math.cos(angle),
                y: 2 * Math.sin(angle),
                z: 1
            }
        };
        
        // Solo actualizar el gráfico 3D
        update3DPlot();
        requestAnimationFrame(rotate);
    }
    
    rotate();
}

// ============================================
// 8. FUNCIONES PRINCIPALES OPTIMIZADAS
// ============================================
let lastAnalysisTime = 0;

function updateVisualizationsOptimized() {
    // Actualizar gráficas principales
    update3DPlot();
    update2DVectorField();
    
    // Actualizar análisis solo periódicamente
    const now = performance.now();
    if (!lastAnalysisTime || now - lastAnalysisTime > 500) {
        updateAnalysisPanel();
        lastAnalysisTime = now;
    }
}

function updateAllVisualizations() {
    updateVisualizationsOptimized();
    
    // Actualizar MathJax solo si no está en animación
    if(window.MathJax && !animationId) {
        MathJax.typesetPromise();
    }
}

// ============================================
// 9. INICIALIZACIÓN
// ============================================
document.addEventListener('DOMContentLoaded', () => {
    // Fecha y hora
    const now = new Date();
    document.getElementById('timestamp').textContent = 
        `Última actualización: ${now.toLocaleDateString()} ${now.toLocaleTimeString()}`;
    
    // Inicializar controles
    initializeControls();
    
    // Inicializar visualizaciones después de un breve delay
    setTimeout(() => {
        updateAllVisualizations();
    }, 100);
    
    // Redimensionar optimizado
    let resizeTimeout;
    window.addEventListener('resize', () => {
        clearTimeout(resizeTimeout);
        resizeTimeout = setTimeout(() => {
            if (!animationId) {
                updateAllVisualizations();
            }
        }, 250);
    });
    
    console.log('✅ Simulador cargado correctamente');
});