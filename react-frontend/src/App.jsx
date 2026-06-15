import { useEffect } from 'react';

function App() {
  useEffect(() => {
    // Once React mounts the shell, initialize the vanilla JS app logic
    if (window.initEnergyApp) {
      window.initEnergyApp();
    }
  }, []);

  return (
    <>
      <div id="login-screen" className="auth-container active">
        <div className="card login-card text-center">
          <div className="logo-icon mx-auto mb-sm"><i className="fa-solid fa-bolt"></i></div>
          <h2 className="font-semibold text-xl mb-xs">Energy Optimizer</h2>
          <p className="text-muted text-sm mb-lg">Sign in to your premium dashboard</p>
          <div id="auth-error" className="text-danger text-sm mb-md hidden" style={{ display: 'none', background: 'rgba(239, 68, 68, 0.1)', padding: '0.5rem', borderRadius: '8px' }}></div>
          <form id="auth-form">
            <div className="form-group text-left">
              <label>Username</label>
              <input type="text" id="auth-username" required placeholder="Choose a username" className="input-control" />
            </div>
            <div className="form-group text-left">
              <label>Password</label>
              <input type="password" id="auth-password" required placeholder="Enter password" className="input-control" />
            </div>
            <button type="submit" id="auth-submit-btn" className="btn btn-primary w-full mt-sm">Sign In</button>
          </form>
          <p className="text-sm text-muted mt-md">
            <span id="auth-toggle-text">Don't have an account?</span> 
            <a href="#" id="auth-toggle-link" className="text-accent font-medium" style={{textDecoration: 'none', marginLeft: '5px'}}>Create Account</a>
          </p>
        </div>
      </div>

      <div id="app-layout" className="app-layout" style={{ display: 'none' }}>
        <aside className="sidebar">
          <div className="sidebar-header">
            <i className="fa-solid fa-bolt text-accent text-xl"></i>
            <span className="font-bold text-lg tracking-wider">OPTIMIZER</span>
          </div>
          <div className="sidebar-menu">
            <div className="menu-group">
              <span className="menu-label">Overview</span>
              <button className="nav-link active" data-target="view-dashboard" data-title="Dashboard Overview"><i className="fa-solid fa-chart-pie"></i> Dashboard</button>
              <button className="nav-link" data-target="view-data-entry" data-title="Data Entry"><i className="fa-solid fa-pen-to-square"></i> Data Entry</button>
              <button className="nav-link" data-target="view-historical" data-title="Historical Data"><i className="fa-solid fa-table-list"></i> History</button>
            </div>
            <div className="menu-group">
              <span className="menu-label">Analytics</span>
              <button className="nav-link" data-target="view-prediction" data-title="Consumption Prediction"><i className="fa-solid fa-arrow-trend-up"></i> Prediction</button>
              <button className="nav-link" data-target="view-anomaly" data-title="Anomaly Detection"><i className="fa-solid fa-triangle-exclamation"></i> Anomalies</button>
              <button className="nav-link" data-target="view-pattern" data-title="Pattern Analysis"><i className="fa-solid fa-shapes"></i> Patterns</button>
              <button className="nav-link" data-target="view-detailed" data-title="Detailed Analysis"><i className="fa-solid fa-chart-simple"></i> Detailed Analysis</button>
              <button className="nav-link" data-target="view-simulate" data-title="What-If Simulation"><i className="fa-solid fa-flask"></i> Simulator</button>
            </div>
            <div className="menu-group">
              <span className="menu-label">Insights</span>
              <button className="nav-link" data-target="view-insights" data-title="Insights & Suggestions"><i className="fa-regular fa-lightbulb"></i> Suggestions</button>
              <button className="nav-link" data-target="view-optimization" data-title="Optimization Summary"><i className="fa-solid fa-leaf"></i> Optimization</button>
            </div>
            <div className="menu-group">
              <span className="menu-label">Renewables</span>
              <button className="nav-link" data-target="view-solar"><i className="fa-solid fa-solar-panel"></i> Virtual Solar & Battery</button>
            </div>
            <div className="menu-group">
              <span className="menu-label">System</span>
              <button className="nav-link" data-target="view-notifications" data-title="Notifications & Alerts"><i className="fa-regular fa-bell"></i> Notifications</button>
              <button className="nav-link" data-target="view-settings" data-title="Settings & Data"><i className="fa-solid fa-gear"></i> Settings</button>
            </div>
          </div>
        </aside>

        <div className="main-content-wrapper">
          <header className="top-header">
            <div className="header-left">
              <h2 id="current-page-title" className="text-lg font-semibold">Dashboard Overview</h2>
            </div>
            <div className="header-right">
              <button id="theme-toggle" className="btn-icon" title="Toggle Theme"><i className="fa-solid fa-moon"></i></button>
              <div className="user-profile">
                <div className="avatar"><i className="fa-solid fa-user text-xs"></i></div>
                <span id="display-name" className="text-sm font-medium">User</span>
              </div>
            </div>
          </header>

          <main className="main-container">
            <section id="view-dashboard" className="view active">
              <div className="flex justify-between items-center mb-lg flex-wrap gap-md">
                <p className="text-muted">Welcome back. Here's what's happening with your energy today.</p>
                <div id="risk-indicator" className="badge px-lg py-sm font-bold shadow-sm" style={{fontSize: '0.85rem'}}>
                  <i className="fa-solid fa-shield-halved mr-xs"></i> <span id="risk-text">Loading Risk...</span>
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }} className="mb-lg">
                <div className="card stat-card" style={{ position: 'relative', overflow: 'hidden' }}>
                  <div className="live-pulse" style={{ position: 'absolute', top: '10px', right: '10px', width: '8px', height: '8px', background: 'var(--success)', borderRadius: '50%', boxShadow: '0 0 8px var(--success)', animation: 'pulse 2s infinite' }}></div>
                  <div className="stat-icon bg-blue-100 text-accent"><i className="fa-solid fa-bolt"></i></div>
                  <div className="stat-info"><span className="stat-label">Live Usage (Now)</span><span className="stat-value text-accent font-bold" id="dash-live">-- kWh</span></div>
                </div>
                <div className="card stat-card"><div className="stat-icon bg-yellow-100 text-warning"><i className="fa-solid fa-temperature-half"></i></div><div className="stat-info"><span className="stat-label">Local Temp</span><span className="stat-value" id="dash-temp">-- °F</span></div></div>
                <div className="card stat-card"><div className="stat-icon bg-purple-100 text-purple-600"><i className="fa-solid fa-chart-line"></i></div><div className="stat-info"><span className="stat-label">Predicted (24h)</span><span className="stat-value" id="dash-predicted">-- kWh</span></div></div>
                <div className="card stat-card border-danger-subtle bg-danger-subtle" id="dash-alert-card"><div className="stat-icon bg-red-100 text-danger"><i className="fa-solid fa-bell"></i></div><div className="stat-info"><span className="stat-label">Alert Status</span><span className="stat-value text-danger" id="dash-alerts">-- Anomalies</span></div></div>
                <div className="card stat-card border-success-subtle" id="dash-eco-card"><div className="stat-icon bg-green-100 text-success"><i className="fa-solid fa-leaf"></i></div><div className="stat-info"><span className="stat-label">Eco Score</span><span className="stat-value text-success" id="dash-eco">--/100</span></div></div>
              </div>
              <div className="card mb-lg">
                <div className="flex justify-between items-center mb-sm">
                  <h3 className="font-medium"><i className="fa-solid fa-bullseye text-accent mr-xs"></i> Monthly Budget Tracker</h3>
                  <span id="budget-status" className="font-bold text-accent">--</span>
                </div>
                <div className="progress-bar-bg" style={{ width: '100%', height: '8px', background: 'var(--panel-subtle)', borderRadius: '4px', overflow: 'hidden' }}>
                  <div id="budget-fill" style={{ width: '0%', height: '100%', background: 'var(--accent)', transition: 'width 0.5s ease' }}></div>
                </div>
                <p className="text-xs text-muted mt-xs text-right" id="budget-text">Spent: ₹0.00 / ₹0.00</p>
              </div>
              <div className="card">
                <h3 className="mb-md font-medium">Recent Activity</h3>
                <div className="chart-wrapper"><canvas id="dashChart"></canvas></div>
              </div>
            </section>

            <section id="view-data-entry" className="view">
              <div className="card max-w-md mx-auto mt-lg">
                <p className="text-muted text-sm mb-lg text-center">Record your daily energy consumption manually.</p>
                <form id="entry-form">
                  <div className="form-group"><label>Date</label><input type="date" id="entry-date" required className="input-control" /></div>
                  <div className="form-group"><label>Units Consumed (kWh)</label><input type="number" id="entry-units" step="0.1" required className="input-control" placeholder="0.0" /></div>
                  <div className="form-group"><label>Average Daily Temp (°F)</label><input type="number" id="entry-temp" step="0.1" required className="input-control" defaultValue="72.0" /></div>
                  <div className="form-group"><label>Appliance Notes</label><input type="text" id="entry-notes" className="input-control" placeholder="e.g. AC running" /></div>
                  <button type="submit" className="btn btn-primary w-full mt-sm">Add Data</button>
                </form>
              </div>
            </section>

            <section id="view-historical" className="view">
              <div className="card">
                <div className="flex justify-between items-center mb-md flex-wrap gap-sm">
                  <div className="flex gap-sm">
                    <div className="search-box w-full max-w-sm"><i className="fa-solid fa-search"></i><input type="text" id="history-search" className="input-control" placeholder="Search records..." /></div>
                    <select id="history-filter" className="input-control w-auto"><option value="all">All Data</option><option value="manual">Manual Entries</option><option value="weekend">Weekends</option></select>
                  </div>
                  <button id="export-csv-btn" className="btn btn-outline"><i className="fa-solid fa-download mr-xs"></i> Export CSV</button>
                </div>
                <div className="table-container">
                  <table className="data-table">
                    <thead><tr><th>Date & Time</th><th>Units (kWh)</th><th>Type</th><th>Source</th></tr></thead>
                    <tbody id="history-tbody"></tbody>
                  </table>
                </div>
              </div>
            </section>

            <section id="view-prediction" className="view">
              <div className="card">
                <div className="flex justify-between items-start mb-md flex-wrap gap-sm">
                  <div>
                    <h3 className="font-medium text-lg">AI Forecast vs Reality</h3>
                    <p className="text-sm text-muted mt-xs">Next 24 hours predicted using Random Forest regression.</p>
                  </div>
                  <div className="flex gap-sm">
                    <div className="badge bg-blue-100 text-accent"><i className="fa-solid fa-square mr-xs"></i> Actual</div>
                    <div className="badge bg-yellow-100 text-warning"><i className="fa-solid fa-square mr-xs"></i> Predicted</div>
                  </div>
                </div>
                <div className="chart-wrapper h-lg"><canvas id="predictionChart"></canvas></div>
              </div>
            </section>

            <section id="view-anomaly" className="view">
              <p className="text-sm text-muted mb-md">Highlighting unexpected usage spikes detected by AI models.</p>
              <div id="anomalies-container" className="grid-2"></div>
            </section>

            <section id="view-pattern" className="view">
              <p className="text-sm text-muted mb-md">Clustering insights distinguishing behaviors (Peak vs Off-peak, Weekday vs Weekend).</p>
              <div id="pattern-container" className="grid-2"></div>
            </section>

            <section id="view-insights" className="view">
              <div id="insights-container" className="grid-1 max-w-lg mx-auto"></div>
            </section>

            <section id="view-optimization" className="view">
              <div className="card text-center py-xl max-w-lg mx-auto mt-md">
                <div className="icon-circle bg-green-100 text-success mx-auto mb-md"><i className="fa-solid fa-leaf text-2xl"></i></div>
                <h3 className="text-xl font-medium mb-sm">Estimated Monthly Savings</h3>
                <p className="text-4xl font-bold text-success mb-md" id="opt-savings">--</p>
                <p className="text-sm text-muted mb-lg px-lg">Based on implementing all AI-recommended optimizations and shifting high-usage tasks off-peak.</p>
                <div className="grid-2 gap-md text-left mt-lg">
                  <div className="card bg-subtle border-none"><span className="text-xs text-muted font-medium uppercase tracking-wider">Current Cost</span><div className="text-xl font-bold mt-xs" id="opt-current">--</div></div>
                  <div className="card bg-subtle border-none"><span className="text-xs text-muted font-medium uppercase tracking-wider">Target Cost</span><div className="text-xl font-bold mt-xs text-success" id="opt-target">--</div></div>
                </div>
              </div>
            </section>

            <section id="view-detailed" className="view">
              <div id="detailed-stats" className="grid-3 mb-lg"></div>
              <div className="grid-2 mb-lg">
                <div className="card">
                  <h3 className="font-medium mb-md"><i className="fa-solid fa-bolt text-accent mr-xs"></i> Appliance Impact Analyzer</h3>
                  <div id="appliance-impact-list" className="flex flex-col gap-sm"></div>
                </div>
                <div className="card">
                  <h3 className="font-medium mb-md">Hourly Distribution</h3>
                  <div className="chart-wrapper"><canvas id="distributionChart"></canvas></div>
                </div>
              </div>
            </section>

            <section id="view-simulate" className="view">
              <div className="grid-2 gap-lg">
                <div className="card">
                  <h3 className="font-medium text-lg mb-xs">What-If Simulator</h3>
                  <p className="text-sm text-muted mb-md">Simulate the financial and energy impact of changing your behavior over the next 24 hours.</p>
                  <form id="simulate-form">
                    <div className="form-group">
                      <label>Target Appliance / Area</label>
                      <select id="sim-target" className="input-control"><option value="all">Overall Usage (Everything)</option><option value="hvac">HVAC (Cooling/Heating)</option></select>
                    </div>
                    <div className="form-group mb-lg">
                      <label>Usage Reduction: <span id="sim-val" className="font-bold text-accent">20%</span></label>
                      <input type="range" id="sim-slider" min="0" max="100" defaultValue="20" className="w-full mt-xs" style={{accentColor: 'var(--accent)'}} />
                    </div>
                    <button type="submit" className="btn btn-primary w-full"><i className="fa-solid fa-flask mr-xs"></i> Run ML Simulation</button>
                  </form>
                </div>
                <div className="card bg-subtle">
                  <h3 className="font-medium mb-md">Simulation Results</h3>
                  <div className="grid-2 gap-sm mb-lg">
                    <div className="card bg-subtle p-md text-center"><p className="text-xs text-muted uppercase tracking-wider">Estimated Savings</p><p className="text-3xl font-bold text-success mt-xs" id="sim-savings">--</p></div>
                    <div className="card bg-subtle p-md text-center"><p className="text-xs text-muted uppercase tracking-wider">New 24h Total</p><p className="text-2xl font-bold mt-xs" id="sim-new-total">--</p></div>
                  </div>
                  <div className="chart-wrapper h-lg"><canvas id="simChart"></canvas></div>
                </div>
              </div>
            </section>

            <section id="view-notifications" className="view">
              <div className="card max-w-lg mx-auto bg-transparent border-none shadow-none p-none">
                <div id="notifications-container" className="flex flex-col gap-sm"></div>
              </div>
            </section>

            <section id="view-solar" className="view">
              <div className="grid-2 mb-lg">
                <div className="card bg-subtle">
                  <h3 className="font-medium mb-sm text-lg"><i className="fa-solid fa-solar-panel text-accent mr-xs"></i> 5kW Solar Array</h3>
                  <p className="text-sm text-muted mb-md">Simulated generation based on real-world daylight curves and historical consumption.</p>
                  <div className="grid-2 gap-sm">
                    <div className="card p-md text-center bg-panel"><p className="text-xs text-muted uppercase">Daily Generation</p><p className="text-2xl font-bold text-success mt-xs" id="solar-gen">-- kWh</p></div>
                    <div className="card p-md text-center bg-panel"><p className="text-xs text-muted uppercase">Grid Independence</p><p className="text-2xl font-bold text-accent mt-xs" id="solar-indep">--%</p></div>
                  </div>
                </div>
                <div className="card border-success-subtle">
                  <div className="flex justify-between items-center mb-md">
                    <h3 className="font-medium text-lg"><i className="fa-solid fa-car-battery text-success mr-xs"></i> 13.5kWh Home Battery</h3>
                    <span id="battery-status" className="badge bg-green-100 text-success">Charging</span>
                  </div>
                  <div className="progress-bar-bg mb-xs" style={{ width: '100%', height: '24px', background: 'var(--panel-subtle)', borderRadius: '12px', overflow: 'hidden', position: 'relative' }}>
                    <div id="battery-fill" style={{ width: '0%', height: '100%', background: 'linear-gradient(90deg, #10b981, #34d399)', transition: 'width 1s ease' }}></div>
                    <span id="battery-percent" className="text-xs font-bold" style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', color: 'var(--text-main)' }}>0%</span>
                  </div>
                  <p className="text-xs text-muted text-right">Capacity: <span id="battery-kwh">0</span> / 13.5 kWh</p>
                </div>
              </div>
              <div className="card">
                <h3 className="font-medium mb-md">Energy Flow: Solar vs Grid</h3>
                <div className="chart-wrapper h-lg"><canvas id="solarChart"></canvas></div>
              </div>
            </section>

            <section id="view-settings" className="view">
              <div className="grid-2 items-start">
                <div className="card">
                  <h3 className="font-medium mb-md border-b pb-sm">User Preferences</h3>
                  <form id="settings-form">
                    <div className="form-group"><label>Profile Name</label><input type="text" id="settings-name" className="input-control" /></div>
                    <div className="form-group"><label>Off-Peak Rate (₹/kWh)</label><input type="number" id="settings-off-peak" step="0.01" defaultValue="0.10" className="input-control" /></div>
                    <div className="form-group"><label>Peak Rate (₹/kWh) <span className="text-xs text-muted">(5 PM - 9 PM)</span></label><input type="number" id="settings-peak" step="0.01" defaultValue="0.25" className="input-control" /></div>
                    <div className="form-group"><label>Monthly Budget Limit (₹)</label><input type="number" id="settings-budget" step="1" defaultValue="100" className="input-control" /></div>
                    <button type="submit" className="btn btn-primary mt-sm">Save Changes</button>
                  </form>
                </div>
                <div className="card border-danger bg-danger-subtle">
                  <h3 className="font-medium text-danger mb-md border-b pb-sm border-danger-subtle">Danger Zone</h3>
                  <p className="text-sm mb-md text-danger">Resetting your local memory will sign you out and clear manual configurations. Backend data remains intact.</p>
                  <button id="reset-data-btn" className="btn btn-danger">Reset Local Data</button>
                  <div className="mt-lg pt-md border-t border-danger-subtle">
                    <button id="logout-btn" className="btn btn-outline border-danger text-danger w-full hover-danger"><i className="fa-solid fa-arrow-right-from-bracket mr-xs"></i> Sign Out</button>
                  </div>
                </div>
              </div>
            </section>
          </main>
        </div>
      </div>

      {/* Floating AI Chat Assistant */}
      <div id="ai-chat-widget" className="chat-widget" style={{ display: 'none' }}>
        <div className="chat-header">
          <div className="flex items-center gap-sm">
            <div className="icon-circle bg-blue-100 text-accent" style={{width: '32px', height: '32px', fontSize: '1rem'}}><i className="fa-solid fa-robot"></i></div>
            <span className="font-semibold text-sm">Optimizer AI</span>
          </div>
          <button id="close-chat-btn" className="btn-icon" style={{width: '28px', height: '28px', border: 'none', background: 'transparent'}}><i className="fa-solid fa-times"></i></button>
        </div>
        <div id="chat-messages" className="chat-messages">
          <div className="message ai">
            <div className="msg-bubble">Hello! I'm your Smart Energy AI. Ask me about your usage spikes or how to save money!</div>
          </div>
        </div>
        <form id="chat-form" className="chat-input-area">
          <input type="text" id="chat-input" placeholder="Ask about your energy..." className="input-control" required autoComplete="off" />
          <button type="submit" className="btn btn-primary" style={{padding: '0.6rem 0.8rem'}}><i className="fa-solid fa-paper-plane"></i></button>
        </form>
      </div>
      
      <button id="open-chat-btn" className="btn btn-primary floating-chat-btn" style={{ display: 'none' }}>
        <i className="fa-solid fa-sparkles text-lg"></i>
      </button>
    </>
  );
}

export default App;
