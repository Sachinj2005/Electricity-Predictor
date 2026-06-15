const API_BASE = window.location.port === '5173' ? 'http://127.0.0.1:5000/api' : '/api';
let appData = { historical: [], predicted: [], insights: {} };
let userSettings = { name: 'User', rate: 0.15, budget: 100.0, peak_rate: 0.25, off_peak_rate: 0.10 };

// Charts
let dashChartInstance = null;
let predictionChartInstance = null;
let distributionChartInstance = null;
let simChartInstance = null;
let solarChartInstance = null;

window.initEnergyApp = function() {
    if (window.energyAppInitialized) return;
    window.energyAppInitialized = true;
    initTheme();
    initAuth();
    initNavigation();
    initForms();
    initHistorySearch();
};

function initTheme() {
    const toggle = document.getElementById('theme-toggle');
    const savedTheme = localStorage.getItem('energyTheme') || 'light';
    document.documentElement.setAttribute('data-theme', savedTheme);
    
    const updateIcon = (theme) => {
        const icon = toggle.querySelector('i');
        if (icon) {
            icon.className = theme === 'dark' ? 'fa-solid fa-sun' : 'fa-solid fa-moon';
        }
    };
    updateIcon(savedTheme);
    
    toggle.addEventListener('click', () => {
        const current = document.documentElement.getAttribute('data-theme');
        const next = current === 'light' ? 'dark' : 'light';
        document.documentElement.setAttribute('data-theme', next);
        localStorage.setItem('energyTheme', next);
        
        updateIcon(next);
        
        // Re-render charts for theme colors
        if(appData.historical.length > 0) {
            renderDashboard();
            renderPredictionChart();
            renderDetailedAnalysis();
            renderSolarDashboard();
        }
    });
}

function getThemeColors() {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    return {
        text: isDark ? '#94a3b8' : '#64748b',
        grid: isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)',
        accent: '#3b82f6',
        accentBg: isDark ? 'rgba(59, 130, 246, 0.1)' : 'rgba(59, 130, 246, 0.1)',
        warning: '#f59e0b',
        warningBg: isDark ? 'rgba(245, 158, 11, 0.1)' : 'rgba(245, 158, 11, 0.1)',
    };
}

function initAuth() {
    let isRegistering = false;
    const authForm = document.getElementById('auth-form');
    const authError = document.getElementById('auth-error');
    const toggleLink = document.getElementById('auth-toggle-link');
    const toggleText = document.getElementById('auth-toggle-text');
    const submitBtn = document.getElementById('auth-submit-btn');

    const savedUser = localStorage.getItem('energyOptimizerUser');
    if (savedUser) {
        document.getElementById('display-name').textContent = savedUser;
        showApp();
    }

    if (toggleLink) {
        toggleLink.addEventListener('click', (e) => {
            e.preventDefault();
            isRegistering = !isRegistering;
            authError.style.display = 'none';
            if (isRegistering) {
                toggleText.textContent = 'Already have an account?';
                toggleLink.textContent = 'Sign In';
                submitBtn.textContent = 'Create Account';
            } else {
                toggleText.textContent = "Don't have an account?";
                toggleLink.textContent = 'Create Account';
                submitBtn.textContent = 'Sign In';
            }
        });
    }

    if (authForm) {
        authForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const username = document.getElementById('auth-username').value;
            const password = document.getElementById('auth-password').value;
            authError.style.display = 'none';
            submitBtn.textContent = 'Processing...';

            const endpoint = isRegistering ? '/register' : '/login';
            
            try {
                const res = await fetch(`${API_BASE}${endpoint}`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ username, password })
                });
                
                const data = await res.json();
                
                if (data.status === 'success') {
                    localStorage.setItem('energyOptimizerUser', username);
                    document.getElementById('display-name').textContent = username;
                    showApp();
                } else {
                    authError.textContent = data.message || 'Authentication failed';
                    authError.style.display = 'block';
                }
            } catch (err) {
                authError.textContent = 'Network error. Please try again.';
                authError.style.display = 'block';
            }
            submitBtn.textContent = isRegistering ? 'Create Account' : 'Sign In';
        });
    }

    document.getElementById('logout-btn').addEventListener('click', () => {
        localStorage.removeItem('energyOptimizerUser');
        document.getElementById('app-layout').style.display = 'none';
        document.getElementById('login-screen').classList.add('active');
        document.getElementById('open-chat-btn').style.display = 'none';
        document.getElementById('ai-chat-widget').style.display = 'none';
        if (liveEventSource) {
            liveEventSource.close();
            liveEventSource = null;
        }
        if (authForm) authForm.reset();
        if (authError) authError.style.display = 'none';
    });
}

function showApp() {
    document.getElementById('login-screen').classList.remove('active');
    document.getElementById('app-layout').style.display = 'flex';
    fetchBackendData();
    initLiveStream();
    initChat();
}

let liveEventSource = null;

function initLiveStream() {
    if (liveEventSource) liveEventSource.close();
    liveEventSource = new EventSource(`${API_BASE}/live-stream`);
    liveEventSource.onmessage = function(event) {
        try {
            const data = JSON.parse(event.data);
            const dashLive = document.getElementById('dash-live');
            if (dashLive) {
                dashLive.textContent = `${data.live_consumption.toFixed(2)} kWh`;
            }
        } catch(e) {}
    };
}

function initChat() {
    const openBtn = document.getElementById('open-chat-btn');
    const closeBtn = document.getElementById('close-chat-btn');
    const widget = document.getElementById('ai-chat-widget');
    const form = document.getElementById('chat-form');
    const input = document.getElementById('chat-input');
    const messages = document.getElementById('chat-messages');

    if(!openBtn) return;
    openBtn.style.display = 'flex';

    openBtn.onclick = () => {
        widget.style.display = 'flex';
        openBtn.style.display = 'none';
        input.focus();
    };

    closeBtn.onclick = () => {
        widget.style.display = 'none';
        openBtn.style.display = 'flex';
    };

    form.onsubmit = async (e) => {
        e.preventDefault();
        const text = input.value.trim();
        if(!text) return;

        messages.innerHTML += `<div class="message user"><div class="msg-bubble">${text}</div></div>`;
        input.value = '';
        messages.scrollTop = messages.scrollHeight;

        const typingId = 'typing-' + Date.now();
        messages.innerHTML += `<div class="message ai" id="${typingId}"><div class="msg-bubble"><i class="fa-solid fa-ellipsis fa-fade"></i></div></div>`;
        messages.scrollTop = messages.scrollHeight;

        try {
            const res = await fetch(`${API_BASE}/chat`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ message: text })
            });
            const data = await res.json();
            document.getElementById(typingId).remove();
            messages.innerHTML += `<div class="message ai"><div class="msg-bubble">${data.reply}</div></div>`;
        } catch(err) {
            document.getElementById(typingId).remove();
            messages.innerHTML += `<div class="message ai"><div class="msg-bubble text-danger">Error connecting to AI.</div></div>`;
        }
        messages.scrollTop = messages.scrollHeight;
    };
}

function initNavigation() {
    const links = document.querySelectorAll('.nav-link');
    const views = document.querySelectorAll('.view');
    const pageTitle = document.getElementById('current-page-title');

    links.forEach(link => {
        link.addEventListener('click', () => {
            links.forEach(l => l.classList.remove('active'));
            link.classList.add('active');
            
            const target = link.getAttribute('data-target');
            const title = link.getAttribute('data-title');
            
            pageTitle.textContent = title;
            
            views.forEach(v => v.classList.remove('active'));
            document.getElementById(target).classList.add('active');
            
            // Re-render chart if navigating to it to fix sizing issues
            if(target === 'view-dashboard') renderDashboard();
            if(target === 'view-prediction') renderPredictionChart();
            if(target === 'view-detailed') renderDetailedAnalysis();
        });
    });
}

function initForms() {
    document.getElementById('entry-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = e.target.querySelector('button');
        btn.textContent = 'Saving...';
        const date = document.getElementById('entry-date').value;
        const units = document.getElementById('entry-units').value;
        const temp = document.getElementById('entry-temp').value;
        const notes = document.getElementById('entry-notes').value;
        
        try {
            await fetch(`${API_BASE}/data`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ date, units, notes, temperature: parseFloat(temp) })
            });
            e.target.reset();
            await fetchBackendData();
            document.querySelector('[data-target="view-historical"]').click();
        } catch(err) {
            alert('Error saving data.');
        }
        btn.textContent = 'Add Data';
    });

    document.getElementById('settings-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = document.getElementById('settings-name').value;
        const off_peak = parseFloat(document.getElementById('settings-off-peak').value);
        const peak = parseFloat(document.getElementById('settings-peak').value);
        const budget = parseFloat(document.getElementById('settings-budget').value);
        
        try {
            await fetch(`${API_BASE}/settings`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name, off_peak_rate: off_peak, peak_rate: peak, budget, rate: 0.15 })
            });
            localStorage.setItem('energyOptimizerUser', name);
            document.getElementById('display-name').textContent = name;
            userSettings.off_peak_rate = off_peak;
            userSettings.peak_rate = peak;
            userSettings.budget = budget;
            renderDashboard();
            renderOptimization();
            alert('Settings updated!');
        } catch(err) {}
    });

    document.getElementById('reset-data-btn').addEventListener('click', () => {
        if(confirm('Clear local data?')) {
            localStorage.clear();
            location.reload();
        }
    });
    
    // Export CSV logic
    document.getElementById('export-csv-btn').addEventListener('click', () => {
        if(appData.historical.length === 0) return alert('No data to export.');
        
        // Add BOM for Excel UTF-8 compatibility
        let csv = '\uFEFF';
        csv += 'Timestamp,Hour,Is_Weekend,Temperature,Consumption(kWh),Source\n';
        
        appData.historical.forEach(d => {
            // Ensure no rogue commas break the CSV structure
            const source = d.source ? d.source.replace(/,/g, '') : 'unknown';
            const temp = d.temperature !== undefined && d.temperature !== null ? d.temperature : 72.0;
            csv += `${d.timestamp},${d.hour},${d.is_weekend},${temp},${d.consumption},${source}\n`;
        });
        
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.style.display = 'none';
        a.setAttribute('href', url);
        a.setAttribute('download', `energy_data_export_${new Date().toISOString().split('T')[0]}.csv`);
        
        // Append to body to ensure it works across all browsers
        document.body.appendChild(a);
        a.click();
        
        // Clean up
        setTimeout(() => {
            document.body.removeChild(a);
            window.URL.revokeObjectURL(url);
        }, 100);
    });
    
    // Simulation Logic
    const simSlider = document.getElementById('sim-slider');
    simSlider.addEventListener('input', (e) => { document.getElementById('sim-val').textContent = e.target.value + '%'; });
    
    document.getElementById('simulate-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const reduction = simSlider.value;
        const target = document.getElementById('sim-target').value;
        const btn = e.target.querySelector('button');
        btn.textContent = 'Running Model...';
        
        try {
            const res = await fetch(`${API_BASE}/simulate`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ reduction_percent: parseFloat(reduction), target_appliance: target })
            });
            const data = await res.json();
            renderSimulationResults(data);
        } catch(err) { alert('Simulation failed.'); }
        btn.innerHTML = '<i class="fa-solid fa-flask mr-xs"></i> Run ML Simulation';
    });
}

function initHistorySearch() {
    const searchInput = document.getElementById('history-search');
    const filterSelect = document.getElementById('history-filter');
    
    const filterData = () => renderHistoricalTable(searchInput.value, filterSelect.value);
    searchInput.addEventListener('input', filterData);
    filterSelect.addEventListener('change', filterData);
}

async function fetchBackendData() {
    try {
        const [dataRes, predictRes, insightsRes, settingsRes, solarRes] = await Promise.all([
            fetch(`${API_BASE}/data`),
            fetch(`${API_BASE}/predict`),
            fetch(`${API_BASE}/insights`),
            fetch(`${API_BASE}/settings`),
            fetch(`${API_BASE}/solar`)
        ]);

        appData.historical = await dataRes.json();
        appData.predicted = await predictRes.json();
        appData.insights = await insightsRes.json();
        appData.solar = await solarRes.json();
        
        const settings = await settingsRes.json();
        userSettings.name = settings.name || userSettings.name;
        userSettings.budget = settings.budget || userSettings.budget;
        userSettings.peak_rate = settings.peak_rate || userSettings.peak_rate;
        userSettings.off_peak_rate = settings.off_peak_rate || userSettings.off_peak_rate;
        
        document.getElementById('settings-name').value = userSettings.name;
        document.getElementById('settings-budget').value = userSettings.budget;
        
        const offPeakInput = document.getElementById('settings-off-peak');
        if(offPeakInput) offPeakInput.value = userSettings.off_peak_rate;
        
        const peakInput = document.getElementById('settings-peak');
        if(peakInput) peakInput.value = userSettings.peak_rate;

        populateAllViews();
        
    } catch (error) {
        console.error("Backend offline:", error);
    }
}

function populateAllViews() {
    renderDashboard();
    renderHistoricalTable();
    renderPredictionChart();
    renderAnomalies();
    renderPatterns();
    renderInsights();
    renderOptimization();
    renderDetailedAnalysis();
    renderNotifications();
    renderSolarDashboard();
}

function renderDashboard() {
    const stats = appData.insights.stats;
    if(!stats) return;

    const dashCurrent = document.getElementById('dash-current');
    if (dashCurrent) {
        dashCurrent.textContent = `${stats.current_consumption} kWh`;
    }
    
    document.getElementById('dash-temp').textContent = stats.current_temp !== undefined ? stats.current_temp : '72.0 °F';
    
    // Calculate predicted avg
    const predAvg = (appData.predicted.reduce((a,b) => a + b.predicted_consumption, 0) / 24).toFixed(2);
    document.getElementById('dash-predicted').textContent = `${predAvg} kWh`;
    
    const alertCard = document.getElementById('dash-alert-card');
    const alertText = document.getElementById('dash-alerts');
    
    if(stats.anomalies_detected > 0) {
        alertText.textContent = `${stats.anomalies_detected} Anomalies`;
        alertText.className = 'stat-value text-danger';
        alertCard.className = 'card stat-card border-danger-subtle bg-danger-subtle';
        alertCard.querySelector('.stat-icon').className = 'stat-icon bg-red-100 text-danger';
    } else {
        alertText.textContent = `All Clear`;
        alertText.className = 'stat-value text-success';
        alertCard.className = 'card stat-card';
        alertCard.querySelector('.stat-icon').className = 'stat-icon bg-green-100 text-success';
    }
    // Render Eco Score
    const ecoCard = document.getElementById('dash-eco-card');
    const ecoText = document.getElementById('dash-eco');
    if (ecoCard && stats.eco_score !== undefined) {
        ecoText.textContent = `${stats.eco_score}/100`;
        if (stats.eco_score >= 80) {
            ecoText.className = 'stat-value text-success';
            ecoCard.className = 'card stat-card border-success-subtle bg-success-subtle';
            ecoCard.querySelector('.stat-icon').className = 'stat-icon bg-green-100 text-success';
        } else if (stats.eco_score >= 50) {
            ecoText.className = 'stat-value text-warning';
            ecoCard.className = 'card stat-card border-warning-subtle bg-warning-subtle';
            ecoCard.querySelector('.stat-icon').className = 'stat-icon bg-yellow-100 text-warning';
        } else {
            ecoText.className = 'stat-value text-danger';
            ecoCard.className = 'card stat-card border-danger-subtle bg-danger-subtle';
            ecoCard.querySelector('.stat-icon').className = 'stat-icon bg-red-100 text-danger';
        }
    }
    
    // Render Budget Progress
    if(stats.total_cost_30_days !== undefined) {
        const spent = stats.total_cost_30_days;
        const budget = userSettings.budget;
        const percentage = Math.min((spent / budget) * 100, 100);
        
        const fill = document.getElementById('budget-fill');
        const status = document.getElementById('budget-status');
        const text = document.getElementById('budget-text');
        
        fill.style.width = `${percentage}%`;
        text.textContent = `Spent: ₹${spent.toFixed(2)} / ₹${budget.toFixed(2)}`;
        
        if (percentage >= 100) {
            fill.style.background = 'var(--danger)';
            status.textContent = 'Exceeded';
            status.className = 'font-bold text-danger';
        } else if (percentage >= 85) {
            fill.style.background = 'var(--warning)';
            status.textContent = 'Warning';
            status.className = 'font-bold text-warning';
        } else {
            fill.style.background = 'var(--accent)';
            status.textContent = 'On Track';
            status.className = 'font-bold text-accent';
        }
    }

    // Render Risk Indicator
    const risk = appData.insights.risk_indicator;
    if(risk) {
        const rBadge = document.getElementById('risk-indicator');
        if(risk.level === 2) {
            rBadge.className = 'badge bg-red-100 text-danger border-danger px-lg py-sm font-bold shadow-sm';
            rBadge.innerHTML = `<i class="fa-solid fa-triangle-exclamation mr-xs"></i> <span id="risk-text">${risk.label}: ${risk.message}</span>`;
        } else if(risk.level === 1) {
            rBadge.className = 'badge bg-yellow-100 text-warning px-lg py-sm font-bold shadow-sm';
            rBadge.innerHTML = `<i class="fa-solid fa-circle-exclamation mr-xs"></i> <span id="risk-text">${risk.label}: ${risk.message}</span>`;
        } else {
            rBadge.className = 'badge bg-green-100 text-success px-lg py-sm font-bold shadow-sm';
            rBadge.innerHTML = `<i class="fa-solid fa-shield-check mr-xs"></i> <span id="risk-text">${risk.label}: ${risk.message}</span>`;
        }
    }

    const ctx = document.getElementById('dashChart').getContext('2d');
    const recentHist = appData.historical.filter(d => d.source !== 'manual').slice(-24);
    const colors = getThemeColors();

    if (dashChartInstance) dashChartInstance.destroy();
    dashChartInstance = new Chart(ctx, {
        type: 'line',
        data: {
            labels: recentHist.map(d => new Date(d.timestamp).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})),
            datasets: [{
                label: 'Usage (kWh)',
                data: recentHist.map(d => d.consumption),
                borderColor: colors.accent, backgroundColor: colors.accentBg,
                fill: true, tension: 0.4, pointRadius: 2, pointHoverRadius: 5
            }]
        },
        options: {
            responsive: true, maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
                x: { display: false },
                y: { grid: { color: colors.grid }, ticks: { color: colors.text } }
            }
        }
    });
}

function renderHistoricalTable(query = '', filter = 'all') {
    const tbody = document.getElementById('history-tbody');
    tbody.innerHTML = '';
    
    let filtered = [...appData.historical].reverse();
    
    if (filter === 'manual') filtered = filtered.filter(d => d.source === 'manual');
    if (filter === 'weekend') filtered = filtered.filter(d => d.is_weekend === 1);
    
    if (query) {
        query = query.toLowerCase();
        filtered = filtered.filter(d => 
            new Date(d.timestamp).toLocaleDateString().toLowerCase().includes(query) ||
            d.consumption.toString().includes(query)
        );
    }
    
    filtered.slice(0, 50).forEach(d => {
        const dateObj = new Date(d.timestamp);
        const sourceBadge = d.source === 'manual' 
            ? '<span class="badge bg-green-100 text-success">Manual</span>' 
            : '<span class="badge bg-blue-100 text-accent">Sensor</span>';
            
        const typeBadge = d.is_weekend 
            ? '<span class="text-warning font-medium">Weekend</span>' 
            : '<span class="text-muted">Weekday</span>';

        tbody.innerHTML += `
            <tr>
                <td>${dateObj.toLocaleDateString()} <span class="text-muted text-xs ml-2">${dateObj.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}</span></td>
                <td class="font-bold">${d.consumption}</td>
                <td>${typeBadge}</td>
                <td>${sourceBadge}</td>
            </tr>
        `;
    });
}

function renderPredictionChart() {
    const ctx = document.getElementById('predictionChart').getContext('2d');
    const histData = appData.historical.filter(d => d.source !== 'manual').slice(-48);
    const predData = appData.predicted;
    const colors = getThemeColors();

    const labels = [
        ...histData.map(d => new Date(d.timestamp).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})),
        ...predData.map(d => new Date(d.timestamp).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}))
    ];

    const histValues = [ ...histData.map(d => d.consumption), ...Array(predData.length).fill(null) ];
    const predValues = [ ...Array(histData.length - 1).fill(null), histData[histData.length - 1].consumption, ...predData.map(d => d.predicted_consumption) ];

    if (predictionChartInstance) predictionChartInstance.destroy();

    predictionChartInstance = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [
                {
                    label: 'Actual Usage', data: histValues,
                    borderColor: colors.accent, backgroundColor: colors.accentBg, borderWidth: 2, tension: 0.4, fill: true, pointRadius: 0
                },
                {
                    label: 'Predicted', data: predValues,
                    borderColor: colors.warning, backgroundColor: colors.warningBg, borderDash: [5, 5], borderWidth: 2, tension: 0.4, fill: true, pointRadius: 0
                }
            ]
        },
        options: {
            responsive: true, maintainAspectRatio: false,
            interaction: { mode: 'index', intersect: false },
            scales: {
                x: { grid: { display: false }, ticks: { color: colors.text, maxTicksLimit: 12 } },
                y: { grid: { color: colors.grid }, ticks: { color: colors.text } }
            }
        }
    });
}

function renderAnomalies() {
    const container = document.getElementById('anomalies-container');
    const anomalies = appData.insights.anomalies || [];
    container.innerHTML = '';
    
    if (anomalies.length === 0) {
        container.innerHTML = '<div class="card w-full col-span-full"><p class="text-muted text-center">No anomalies detected.</p></div>';
        return;
    }

    [...anomalies].reverse().forEach(anomaly => {
        const date = new Date(anomaly.timestamp);
        container.innerHTML += `
            <div class="card border-danger border-danger-subtle bg-danger-subtle">
                <div class="flex items-start gap-md">
                    <div class="stat-icon bg-red-100 text-danger" style="width:36px;height:36px;font-size:1rem;"><i class="fa-solid fa-triangle-exclamation"></i></div>
                    <div>
                        <h4 class="font-semibold text-danger">Unusual Spike</h4>
                        <p class="text-sm text-muted mt-xs">${date.toLocaleDateString()} at ${date.toLocaleTimeString()}</p>
                        <div class="font-bold text-lg mt-sm">${anomaly.consumption} kWh</div>
                    </div>
                </div>
            </div>
        `;
    });
}

function renderPatterns() {
    const container = document.getElementById('pattern-container');
    const patterns = appData.insights.patterns || [];
    container.innerHTML = '';
    
    patterns.forEach(pattern => {
        const icon = pattern.title.includes('Active') ? 'fa-bolt text-accent' : 'fa-calendar-week text-warning';
        const bg = pattern.title.includes('Active') ? 'bg-blue-100 text-accent' : 'bg-yellow-100 text-warning';
        container.innerHTML += `
            <div class="card">
                <div class="flex items-center gap-sm mb-md">
                    <div class="stat-icon ${bg}" style="width:36px;height:36px;font-size:1rem;"><i class="fa-solid ${icon}"></i></div>
                    <h3 class="font-semibold">${pattern.title}</h3>
                </div>
                <p class="text-sm text-muted leading-relaxed">${pattern.description}</p>
            </div>
        `;
    });
}

function renderInsights() {
    const container = document.getElementById('insights-container');
    const insights = appData.insights.recommendations || [];
    container.innerHTML = '';
    
    if (insights.length === 0) {
        container.innerHTML = '<p class="text-muted">No specific insights at this time.</p>';
        return;
    }

    insights.forEach(insight => {
        const isAnomaly = insight.type === 'anomaly';
        const icon = isAnomaly ? 'fa-triangle-exclamation text-danger' : 'fa-lightbulb text-warning';
        container.innerHTML += `
            <div class="card">
                <div class="flex items-center gap-md mb-sm">
                    <i class="fa-solid ${icon} text-lg"></i>
                    <h3 class="font-semibold">${insight.title}</h3>
                </div>
                <p class="text-sm text-muted pl-xl">${insight.message}</p>
            </div>
        `;
    });
}

function renderOptimization() {
    const stats = appData.insights.stats;
    if(!stats) return;
    const currentCost = stats.total_cost_30_days || (stats.total_last_30_days * userSettings.off_peak_rate);
    const savings = currentCost * 0.15; // Estimated 15% optimization potential
    const targetCost = currentCost - savings;

    document.getElementById('opt-savings').textContent = `₹${savings.toFixed(2)}`;
    document.getElementById('opt-current').textContent = `₹${currentCost.toFixed(2)}`;
    document.getElementById('opt-target').textContent = `₹${targetCost.toFixed(2)}`;
}

function renderDetailedAnalysis() {
    const statsContainer = document.getElementById('detailed-stats');
    const hist = appData.historical.filter(d => d.source !== 'manual');
    if(hist.length === 0) return;

    const consumptions = hist.map(d => d.consumption);
    const max = Math.max(...consumptions).toFixed(2);
    const min = Math.min(...consumptions).toFixed(2);
    const avg = (consumptions.reduce((a,b)=>a+b,0)/consumptions.length).toFixed(2);

    statsContainer.innerHTML = `
        <div class="card"><span class="text-xs text-muted uppercase">Max Hourly Usage</span><div class="text-2xl font-bold mt-xs text-danger">${max} kWh</div></div>
        <div class="card"><span class="text-xs text-muted uppercase">Min Hourly Usage</span><div class="text-2xl font-bold mt-xs text-success">${min} kWh</div></div>
        <div class="card"><span class="text-xs text-muted uppercase">Average Hourly</span><div class="text-2xl font-bold mt-xs text-accent">${avg} kWh</div></div>
    `;
    
    // Render Appliance Impact
    const impactList = document.getElementById('appliance-impact-list');
    const impacts = appData.insights.appliance_impact || [];
    impactList.innerHTML = '';
    impacts.forEach((imp, idx) => {
        const isHighest = idx === 0;
        impactList.innerHTML += `
            <div class="flex items-center justify-between p-sm border-b last:border-none ${isHighest ? 'bg-danger-subtle rounded' : ''}">
                <div class="flex items-center gap-sm">
                    <div class="icon-circle ${isHighest ? 'bg-red-100 text-danger' : 'bg-subtle text-muted'}" style="width:32px;height:32px;font-size:0.8rem;"><i class="fa-solid ${imp.icon}"></i></div>
                    <span class="font-medium ${isHighest ? 'text-danger' : ''}">${imp.name}</span>
                </div>
                <span class="font-bold ${isHighest ? 'text-danger' : 'text-muted'}">${imp.value}%</span>
            </div>
        `;
    });

    // Distribution Chart (Hourly average over the period)
    const hourlyAvgs = Array(24).fill(0);
    const hourlyCounts = Array(24).fill(0);
    hist.forEach(d => {
        hourlyAvgs[d.hour] += d.consumption;
        hourlyCounts[d.hour] += 1;
    });
    const distData = hourlyAvgs.map((v, i) => hourlyCounts[i] > 0 ? (v/hourlyCounts[i]).toFixed(2) : 0);

    const ctx = document.getElementById('distributionChart').getContext('2d');
    const colors = getThemeColors();
    if(distributionChartInstance) distributionChartInstance.destroy();

    distributionChartInstance = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: Array.from({length:24}, (_,i) => `${i}:00`),
            datasets: [{
                label: 'Avg Usage by Hour',
                data: distData,
                backgroundColor: colors.accent,
                borderRadius: 4
            }]
        },
        options: {
            responsive: true, maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
                x: { grid: { display: false }, ticks: { color: colors.text } },
                y: { grid: { color: colors.grid }, ticks: { color: colors.text } }
            }
        }
    });
}

function renderNotifications() {
    const container = document.getElementById('notifications-container');
    const anomalies = appData.insights.anomalies || [];
    const suggestions = appData.insights.recommendations || [];
    
    let combined = [
        ...anomalies.map(a => ({ type: 'anomaly', title: 'High Usage Alert', desc: `Spike of ${a.consumption} kWh detected.`, time: new Date(a.timestamp) })),
        ...suggestions.map(s => ({ type: 'suggestion', title: s.title, desc: s.message, time: new Date() }))
    ];
    
    // Sort by time descending (anomalies have real timestamps, suggestions are "now")
    combined.sort((a,b) => b.time - a.time);
    
    if (combined.length === 0) {
        container.innerHTML = '<p class="text-muted text-center p-md">No new notifications.</p>';
        return;
    }

    container.innerHTML = combined.map(item => `
        <div class="notification-card ${item.type}">
            <div class="notification-icon"><i class="fa-solid ${item.type === 'anomaly' ? 'fa-triangle-exclamation' : 'fa-lightbulb'}"></i></div>
            <div>
                <h4 class="font-semibold text-sm">${item.title}</h4>
                <p class="text-sm text-muted mt-xs">${item.desc}</p>
                <span class="text-xs text-muted mt-sm inline-block opacity-75">${item.time.toLocaleDateString()} ${item.time.toLocaleTimeString()}</span>
            </div>
        </div>
    `).join('');
}

function renderSimulationResults(data) {
    document.getElementById('sim-savings').textContent = `${data.savings_kwh} kWh`;
    document.getElementById('sim-new-total').textContent = `${data.total_simulated} kWh`;
    
    const ctx = document.getElementById('simChart').getContext('2d');
    const colors = getThemeColors();
    if(simChartInstance) simChartInstance.destroy();
    
    simChartInstance = new Chart(ctx, {
        type: 'line',
        data: {
            labels: data.baseline.map(d => `${d.hour}:00`),
            datasets: [
                {
                    label: 'Baseline Prediction', data: data.baseline.map(d=>d.y),
                    borderColor: colors.text, borderDash: [5,5], tension: 0.4, fill: false, pointRadius: 0
                },
                {
                    label: 'Simulated Reduction', data: data.simulated.map(d=>d.y),
                    borderColor: colors.success || '#10b981', backgroundColor: 'rgba(16, 185, 129, 0.1)', tension: 0.4, fill: true, pointRadius: 2
                }
            ]
        },
        options: {
            responsive: true, maintainAspectRatio: false,
            interaction: { mode: 'index', intersect: false },
            scales: {
                x: { display: false },
                y: { grid: { color: colors.grid }, ticks: { color: colors.text } }
            }
        }
    });
}

function renderSolarDashboard() {
    if(!appData.solar || appData.solar.length === 0) return;
    
    const solarData = appData.solar;
    
    const totalGen = solarData.reduce((sum, d) => sum + d.generation, 0);
    const totalCons = solarData.reduce((sum, d) => sum + d.consumption, 0);
    const totalGrid = solarData.reduce((sum, d) => sum + d.grid_import, 0);
    
    const indep = totalCons > 0 ? (((totalCons - totalGrid) / totalCons) * 100).toFixed(0) : 0;
    
    document.getElementById('solar-gen').textContent = `${totalGen.toFixed(1)} kWh`;
    document.getElementById('solar-indep').textContent = `${indep}%`;
    
    // Battery Status
    const lastBattery = solarData[solarData.length-1].battery_level;
    const capacity = 13.5;
    const batPct = (lastBattery / capacity) * 100;
    
    document.getElementById('battery-fill').style.width = `${batPct}%`;
    document.getElementById('battery-percent').textContent = `${batPct.toFixed(0)}%`;
    document.getElementById('battery-kwh').textContent = lastBattery.toFixed(1);
    
    const isCharging = solarData.length > 1 && solarData[solarData.length-1].battery_level > solarData[solarData.length-2].battery_level;
    const statusBadge = document.getElementById('battery-status');
    if (batPct >= 99) {
        statusBadge.textContent = 'Full';
        statusBadge.className = 'badge bg-green-100 text-success';
    } else if (isCharging) {
        statusBadge.textContent = 'Charging';
        statusBadge.className = 'badge bg-green-100 text-success';
    } else if (lastBattery < 1) {
        statusBadge.textContent = 'Depleted';
        statusBadge.className = 'badge bg-red-100 text-danger';
    } else {
        statusBadge.textContent = 'Discharging';
        statusBadge.className = 'badge bg-yellow-100 text-warning';
    }
    
    // Render Chart
    const ctx = document.getElementById('solarChart').getContext('2d');
    const colors = getThemeColors();
    if(solarChartInstance) solarChartInstance.destroy();
    
    solarChartInstance = new Chart(ctx, {
        type: 'line',
        data: {
            labels: solarData.map(d => `${d.hour}:00`),
            datasets: [
                {
                    label: 'Solar Generation', data: solarData.map(d=>d.generation),
                    borderColor: '#10b981', backgroundColor: 'rgba(16, 185, 129, 0.2)', fill: true, tension: 0.4, pointRadius: 1
                },
                {
                    label: 'Home Consumption', data: solarData.map(d=>d.consumption),
                    borderColor: colors.accent, borderDash: [5,5], fill: false, tension: 0.4, pointRadius: 1
                },
                {
                    label: 'Grid Import', data: solarData.map(d=>d.grid_import),
                    borderColor: '#ef4444', backgroundColor: 'rgba(239, 68, 68, 0.1)', fill: true, tension: 0.4, pointRadius: 0
                }
            ]
        },
        options: {
            responsive: true, maintainAspectRatio: false,
            interaction: { mode: 'index', intersect: false },
            scales: {
                x: { grid: { display: false }, ticks: { color: colors.text } },
                y: { grid: { color: colors.grid }, ticks: { color: colors.text }, title: {display: true, text: 'kWh', color: colors.text} }
            }
        }
    });
}
