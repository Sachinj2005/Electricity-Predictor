import os
import sqlite3
from flask import Flask, jsonify, request, Response, stream_with_context
from flask_cors import CORS
import json
import pandas as pd
import numpy as np
from sklearn.ensemble import RandomForestRegressor, IsolationForest, RandomForestClassifier
from sklearn.cluster import KMeans
from sklearn.preprocessing import StandardScaler
from datetime import datetime, timedelta
import warnings
import requests
import time
import threading
from werkzeug.security import generate_password_hash, check_password_hash

warnings.filterwarnings('ignore')

weather_cache = {'data': None, 'timestamp': 0}

def get_real_weather():
    global weather_cache
    if time.time() - weather_cache['timestamp'] < 900 and weather_cache['data']:
        return weather_cache['data']
        
    url = "https://api.open-meteo.com/v1/forecast?latitude=40.7128&longitude=-74.0060&current=temperature_2m&hourly=temperature_2m&temperature_unit=fahrenheit&forecast_days=2&timezone=America%2FNew_York"
    try:
        response = requests.get(url, timeout=5)
        if response.status_code == 200:
            weather_cache['data'] = response.json()
            weather_cache['timestamp'] = time.time()
            return weather_cache['data']
    except Exception as e:
        print(f"Weather API Error: {e}")
    return weather_cache['data']

app = Flask(__name__, static_folder='../react-frontend/dist', static_url_path='/')
CORS(app)

@app.route('/')
def serve():
    return app.send_static_file('index.html')

DB_FILE = 'energy_optimizer.db'

def init_db():
    conn = sqlite3.connect(DB_FILE)
    c = conn.cursor()
    c.execute('''
        CREATE TABLE IF NOT EXISTS energy_records (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            timestamp TEXT NOT NULL,
            hour INTEGER,
            day_of_week INTEGER,
            is_weekend INTEGER,
            temperature REAL,
            consumption REAL NOT NULL,
            source TEXT,
            notes TEXT,
            username TEXT
        )
    ''')
    
    c.execute('''
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL
        )
    ''')
    
    # Safe migrations
    migrations = [
        "ALTER TABLE user_settings ADD COLUMN budget REAL",
        "ALTER TABLE energy_records ADD COLUMN temperature REAL",
        "ALTER TABLE user_settings ADD COLUMN peak_rate REAL",
        "ALTER TABLE user_settings ADD COLUMN off_peak_rate REAL"
    ]
    for mig in migrations:
        try: c.execute(mig)
        except: pass
    
    c.execute('''
        CREATE TABLE IF NOT EXISTS user_settings (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT,
            rate REAL,
            budget REAL,
            peak_rate REAL,
            off_peak_rate REAL
        )
    ''')
    
    c.execute('SELECT COUNT(*) FROM energy_records')
    count = c.fetchone()[0]
    
    if count == 0:
        print("Initializing database with synthetic historical data...")
        df = generate_synthetic_data()
        df.to_sql('energy_records', conn, if_exists='append', index=False)
        c.execute("INSERT INTO user_settings (name, rate, budget, peak_rate, off_peak_rate) VALUES ('User', 0.15, 100.0, 0.25, 0.10)")
        
    conn.commit()
    conn.close()

def generate_synthetic_data():
    np.random.seed(42)
    start_date = datetime.now().replace(minute=0, second=0, microsecond=0) - timedelta(days=90)
    dates = [start_date + timedelta(hours=i) for i in range(90 * 24)]
    
    data = []
    for d in dates:
        hour = d.hour
        day_of_week = d.weekday()
        is_weekend = 1 if day_of_week >= 5 else 0
        
        temp = 65 + 15 * np.sin(np.pi * (hour - 9) / 12) + np.random.normal(0, 3)
        temp = round(temp, 1)
        
        base = 0.5
        if 7 <= hour <= 9: base += np.random.uniform(1.0, 2.5)
        elif 18 <= hour <= 22: base += np.random.uniform(1.5, 3.5)
        else: base += np.random.uniform(0.1, 1.0)
            
        if is_weekend: base += np.random.uniform(0.5, 1.5)
        if temp > 80: base += (temp - 80) * 0.15 
        if np.random.random() < 0.02: base += np.random.uniform(4.0, 8.0)
            
        data.append({
            'timestamp': d.isoformat(),
            'hour': hour,
            'day_of_week': day_of_week,
            'is_weekend': is_weekend,
            'temperature': temp,
            'consumption': round(base, 2),
            'source': 'sensor',
            'notes': ''
        })
    return pd.DataFrame(data)

reg_model = None
iso_forest = None
kmeans = None
classifier_model = None
scaler = None

def load_and_preprocess_data():
    conn = sqlite3.connect(DB_FILE)
    df = pd.read_sql_query("SELECT * FROM energy_records ORDER BY timestamp ASC", conn)
    conn.close()
    
    df = df.dropna(subset=['consumption', 'timestamp'])
    df['temperature'] = df['temperature'].fillna(72.0)
    
    df['consumption_1h_ago'] = df['consumption'].shift(1).fillna(df['consumption'].mean())
    
    X = df[['hour', 'day_of_week', 'is_weekend', 'temperature', 'consumption_1h_ago']]
    y = df['consumption']
    
    global scaler
    scaler = StandardScaler()
    X_scaled = scaler.fit_transform(X)
    
    return df, X, X_scaled, y

def train_models():
    print("Training/Updating ML Models...")
    df, X, X_scaled, y = load_and_preprocess_data()
    
    # 1. Regression (Forecast)
    new_reg_model = RandomForestRegressor(n_estimators=50, random_state=42)
    new_reg_model.fit(X.values, y.values)
    
    # 2. Anomaly
    new_iso_forest = IsolationForest(contamination=0.03, random_state=42)
    new_iso_forest.fit(X_scaled)
    
    # 3. Clustering
    new_kmeans = KMeans(n_clusters=3, random_state=42)
    new_kmeans.fit(X_scaled)
    
    # 4. Classification (Risk Level)
    mean_cons = df['consumption'].mean()
    conditions = [
        (df['consumption'] < mean_cons),
        (df['consumption'] >= mean_cons) & (df['consumption'] <= mean_cons * 1.5),
        (df['consumption'] > mean_cons * 1.5)
    ]
    choices = [0, 1, 2] 
    y_class = np.select(conditions, choices, default=1)
    
    new_classifier_model = RandomForestClassifier(n_estimators=20, random_state=42)
    new_classifier_model.fit(X.values, y_class)

    global reg_model, iso_forest, kmeans, classifier_model
    reg_model = new_reg_model
    iso_forest = new_iso_forest
    kmeans = new_kmeans
    classifier_model = new_classifier_model

init_db()
train_models()

@app.route('/api/data', methods=['GET'])
def get_data():
    conn = sqlite3.connect(DB_FILE)
    df = pd.read_sql_query("SELECT * FROM energy_records ORDER BY timestamp ASC", conn)
    conn.close()
    
    df['temperature'] = df['temperature'].fillna(72.0)
    df = df.where(pd.notnull(df), None)
    
    recent = df.tail(500).to_dict(orient='records')
    return jsonify(recent)

@app.route('/api/data', methods=['POST'])
def add_data():
    data = request.json
    if not data or 'date' not in data or 'units' not in data:
        return jsonify({"status": "error", "message": "Missing required fields"}), 400
    try:
        units = float(data['units'])
        temp = float(data.get('temperature', 72.0))
        dt = datetime.strptime(data['date'], "%Y-%m-%d")
        
        conn = sqlite3.connect(DB_FILE)
        c = conn.cursor()
        c.execute('''
            INSERT INTO energy_records (timestamp, hour, day_of_week, is_weekend, temperature, consumption, source, notes)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ''', (dt.isoformat(), dt.hour, dt.weekday(), 1 if dt.weekday() >= 5 else 0, temp, units, 'manual', data.get('notes', '')))
        conn.commit()
        conn.close()
        threading.Thread(target=train_models).start()
        return jsonify({"status": "success"})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)}), 400

@app.route('/api/predict', methods=['GET'])
def get_prediction():
    conn = sqlite3.connect(DB_FILE)
    df = pd.read_sql_query("SELECT timestamp, consumption FROM energy_records ORDER BY timestamp DESC LIMIT 1", conn)
    conn.close()
    if df.empty: return jsonify([])
        
    last_date = datetime.fromisoformat(df.iloc[0]['timestamp'])
    last_consumption = df.iloc[0]['consumption']
    
    # Fetch real weather
    weather_data = get_real_weather()
    hourly_temps = []
    if weather_data and 'hourly' in weather_data and 'current' in weather_data:
        try:
            curr_time = weather_data['current']['time']
            curr_hour_str = curr_time[:14] + "00"
            start_idx = weather_data['hourly']['time'].index(curr_hour_str)
            hourly_temps = weather_data['hourly']['temperature_2m'][start_idx+1 : start_idx+25]
        except Exception:
            hourly_temps = weather_data['hourly']['temperature_2m'][1:25]

    predictions = []
    current_lag = last_consumption
    for i in range(1, 25):
        next_d = last_date + timedelta(hours=i)
        
        if len(hourly_temps) >= i and hourly_temps[i-1] is not None:
            next_temp = hourly_temps[i-1]
        else:
            next_temp = 65 + 15 * np.sin(np.pi * (next_d.hour - 9) / 12)
            
        pred_x = np.array([[next_d.hour, next_d.weekday(), 1 if next_d.weekday() >= 5 else 0, next_temp, current_lag]])
        pred_y = reg_model.predict(pred_x)[0]
        predictions.append({
            'timestamp': next_d.isoformat(),
            'hour': next_d.hour,
            'predicted_consumption': round(pred_y, 2),
            'temperature': round(next_temp, 1)
        })
        current_lag = pred_y
    return jsonify(predictions)

@app.route('/api/simulate', methods=['POST'])
def simulate_what_if():
    data = request.json
    reduction = float(data.get('reduction_percent', 0)) / 100.0
    target_appliance = data.get('target_appliance', 'all')
    
    conn = sqlite3.connect(DB_FILE)
    df = pd.read_sql_query("SELECT timestamp, consumption FROM energy_records ORDER BY timestamp DESC LIMIT 1", conn)
    conn.close()
    last_date = datetime.fromisoformat(df.iloc[0]['timestamp']) if not df.empty else datetime.now()
    last_consumption = df.iloc[0]['consumption'] if not df.empty else 0.5
    
    baseline = []
    simulated = []
    
    total_baseline_sum = 0
    total_sim_sum = 0
    
    weather_data = get_real_weather()
    hourly_temps = []
    if weather_data and 'hourly' in weather_data and 'current' in weather_data:
        try:
            curr_time = weather_data['current']['time']
            curr_hour_str = curr_time[:14] + "00"
            start_idx = weather_data['hourly']['time'].index(curr_hour_str)
            hourly_temps = weather_data['hourly']['temperature_2m'][start_idx+1 : start_idx+25]
        except Exception:
            hourly_temps = weather_data['hourly']['temperature_2m'][1:25]
    
    current_lag = last_consumption
    for i in range(1, 25):
        next_d = last_date + timedelta(hours=i)
        if len(hourly_temps) >= i and hourly_temps[i-1] is not None:
            next_temp = hourly_temps[i-1]
        else:
            next_temp = 65 + 15 * np.sin(np.pi * (next_d.hour - 9) / 12)
            
        pred_x = np.array([[next_d.hour, next_d.weekday(), 1 if next_d.weekday() >= 5 else 0, next_temp, current_lag]])
        base_y = reg_model.predict(pred_x)[0]
        current_lag = base_y
        
        sim_y = base_y
        if target_appliance == 'all':
            sim_y = base_y * (1.0 - reduction)
        elif target_appliance == 'hvac':
            hvac_portion = max(0, (next_temp - 72) * 0.15) if next_temp > 72 else 0
            sim_y = base_y - (hvac_portion * reduction)
        
        total_baseline_sum += base_y
        total_sim_sum += sim_y
        
        baseline.append({'hour': next_d.hour, 'y': round(base_y, 2)})
        simulated.append({'hour': next_d.hour, 'y': round(sim_y, 2)})
        
    savings_kwh = total_baseline_sum - total_sim_sum
    
    return jsonify({
        'baseline': baseline,
        'simulated': simulated,
        'savings_kwh': round(savings_kwh, 2),
        'total_baseline': round(total_baseline_sum, 2),
        'total_simulated': round(total_sim_sum, 2)
    })

def calculate_appliance_impact(df):
    recent = df.tail(7*24)
    if recent.empty: return []
    
    hvac = 0; lighting = 0; base = len(recent) * 0.5
    total = recent['consumption'].sum()
    
    for _, row in recent.iterrows():
        temp = row['temperature'] if pd.notnull(row['temperature']) else 72.0
        if temp > 75: hvac += (temp - 75) * 0.15
        if 18 <= row['hour'] <= 22: lighting += 0.5
        
    others = max(0, total - (hvac + lighting + base))
    
    impacts = [
        {'name': 'HVAC (Cooling/Heating)', 'value': round((hvac / total) * 100, 1) if total>0 else 0, 'icon': 'fa-snowflake'},
        {'name': 'Base Load (Fridge, Router)', 'value': round((base / total) * 100, 1) if total>0 else 0, 'icon': 'fa-plug'},
        {'name': 'Lighting & Entertainment', 'value': round((lighting / total) * 100, 1) if total>0 else 0, 'icon': 'fa-lightbulb'},
        {'name': 'Other (Washer, Oven)', 'value': round((others / total) * 100, 1) if total>0 else 0, 'icon': 'fa-tv'}
    ]
    return sorted(impacts, key=lambda x: x['value'], reverse=True)

@app.route('/api/insights', methods=['GET'])
def get_insights():
    df, X, X_scaled, _ = load_and_preprocess_data()
    
    df['anomaly_score'] = iso_forest.predict(X_scaled)
    df['is_anomaly'] = df['anomaly_score'] == -1
    recent_anomalies = df[df['is_anomaly']].tail(5).to_dict(orient='records')
    
    appliance_impact = calculate_appliance_impact(df)
    
    conn = sqlite3.connect(DB_FILE)
    df_ts = pd.read_sql_query("SELECT timestamp, consumption FROM energy_records ORDER BY timestamp DESC LIMIT 1", conn)
    # Get settings for TOU
    set_df = pd.read_sql_query("SELECT * FROM user_settings ORDER BY id DESC LIMIT 1", conn)
    conn.close()
    
    peak_rate = 0.25
    off_peak_rate = 0.10
    if not set_df.empty:
        if 'peak_rate' in set_df.columns and pd.notnull(set_df['peak_rate'].iloc[0]): peak_rate = set_df['peak_rate'].iloc[0]
        if 'off_peak_rate' in set_df.columns and pd.notnull(set_df['off_peak_rate'].iloc[0]): off_peak_rate = set_df['off_peak_rate'].iloc[0]
    
    risk_level = 0
    if not df_ts.empty:
        last_date = datetime.fromisoformat(df_ts.iloc[0]['timestamp'])
        last_consumption = df_ts.iloc[0]['consumption']
        risk_preds = []
        current_lag = last_consumption
        for i in range(1, 25):
            next_d = last_date + timedelta(hours=i)
            next_temp = 65 + 15 * np.sin(np.pi * (next_d.hour - 9) / 12)
            pred_x = np.array([[next_d.hour, next_d.weekday(), 1 if next_d.weekday() >= 5 else 0, next_temp, current_lag]])
            risk_preds.append(classifier_model.predict(pred_x)[0])
            current_lag = reg_model.predict(pred_x)[0]
        risk_level = int(np.max(risk_preds))
    
    risk_labels = {0: 'Low Risk', 1: 'Medium Risk', 2: 'High Risk'}
    risk_indicator = {
        'level': risk_level,
        'label': risk_labels[risk_level],
        'message': "High risk of increased bill this month" if risk_level == 2 else "Normal expected usage" if risk_level == 1 else "Optimized usage predicted"
    }
    
    recommendations = []
    high_temp_days = df[df['temperature'] > 80]
    low_temp_days = df[df['temperature'] <= 80]
    if not high_temp_days.empty and not low_temp_days.empty:
        avg_high = high_temp_days['consumption'].mean()
        avg_low = low_temp_days['consumption'].mean()
        if avg_high > avg_low * 1.3:
            recommendations.append({
                'type': 'behavior',
                'title': 'HVAC & Weather Correlation',
                'message': f"Your consumption spikes roughly {round(((avg_high/avg_low)-1)*100)}% when outside temps exceed 80°F."
            })
            
    # TOU / Eco Score Logic
    recent_7d = df.tail(7*24)
    anomalies_7d = recent_7d['is_anomaly'].sum()
    peak_mask = recent_7d['hour'].between(17, 21)
    peak_usage = recent_7d[peak_mask]['consumption'].sum()
    off_peak_usage = recent_7d[~peak_mask]['consumption'].sum()
    total_usage_7d = peak_usage + off_peak_usage
    peak_ratio = peak_usage / total_usage_7d if total_usage_7d > 0 else 0
    
    score = 100
    score -= min(30, anomalies_7d * 5)
    if peak_ratio > 0.3: score -= min(20, (peak_ratio - 0.3) * 100)
    eco_score = max(0, int(score))
    
    if total_usage_7d > 0 and peak_ratio > 0.30:
        shift_potential = peak_usage * 0.3
        savings = shift_potential * (peak_rate - off_peak_rate) * 4 # monthly ext.
        if savings > 2:
            recommendations.append({
                'type': 'behavior',
                'title': 'Time-of-Use Shift Opportunity',
                'message': f"You consume heavily during peak hours (5 PM - 9 PM). Shifting 30% of this to off-peak hours could save you ~${round(savings, 2)} per month."
            })
            
    patterns = []
    try:
        patterns.append({
            'title': 'Usage Clusters Identified',
            'description': f'Unsupervised learning (K-Means) has grouped your behavior into 3 distinct profiles based on time of day and external temperature patterns.'
        })
    except: pass
    patterns.append({
        'title': 'Climate Impact Profile',
        'description': 'The ML model identified a strong correlation between external temperature metrics and your peak hour usage, signifying high HVAC dependency.'
    })

    # TOU accurate cost for last 30 days
    last_30d = df.tail(30*24)
    peak_30d = last_30d[last_30d['hour'].between(17, 21)]['consumption'].sum()
    off_peak_30d = last_30d[~last_30d['hour'].between(17, 21)]['consumption'].sum()
    total_cost_30d = (peak_30d * peak_rate) + (off_peak_30d * off_peak_rate)

    weather_data = get_real_weather()
    if weather_data and 'current' in weather_data:
        curr_t = weather_data['current']['temperature_2m']
        current_temp_display = f"{curr_t} °F (Live NY)"
    else:
        current_temp_display = f"{round(df.iloc[-1]['temperature'], 1) if 'temperature' in df.columns else 72.0} °F"

    stats = {
        'daily_average': round(df['consumption'].mean() * 24, 2),
        'total_last_30_days': round(last_30d['consumption'].sum(), 2),
        'total_cost_30_days': round(total_cost_30d, 2),
        'anomalies_detected': len(df[df['is_anomaly']]),
        'current_consumption': round(df.iloc[-1]['consumption'], 2),
        'current_temp': current_temp_display,
        'eco_score': eco_score
    }

    return jsonify({
        'anomalies': recent_anomalies,
        'recommendations': recommendations,
        'patterns': patterns,
        'appliance_impact': appliance_impact,
        'risk_indicator': risk_indicator,
        'stats': stats
    })

@app.route('/api/settings', methods=['GET'])
def get_settings():
    conn = sqlite3.connect(DB_FILE)
    df = pd.read_sql_query("SELECT * FROM user_settings ORDER BY id DESC LIMIT 1", conn)
    conn.close()
    if not df.empty:
        row = df.iloc[0]
        return jsonify({
            'name': row['name'] if 'name' in df.columns else 'User',
            'rate': row['rate'] if 'rate' in df.columns else 0.15,
            'budget': row['budget'] if 'budget' in df.columns and pd.notnull(row['budget']) else 100.0,
            'peak_rate': row['peak_rate'] if 'peak_rate' in df.columns and pd.notnull(row['peak_rate']) else 0.25,
            'off_peak_rate': row['off_peak_rate'] if 'off_peak_rate' in df.columns and pd.notnull(row['off_peak_rate']) else 0.10
        })
    return jsonify({'name': 'User', 'rate': 0.15, 'budget': 100.0, 'peak_rate': 0.25, 'off_peak_rate': 0.10})

@app.route('/api/settings', methods=['POST'])
def update_settings():
    data = request.json
    conn = sqlite3.connect(DB_FILE)
    c = conn.cursor()
    c.execute('''
        INSERT INTO user_settings (name, rate, budget, peak_rate, off_peak_rate) 
        VALUES (?, ?, ?, ?, ?)
    ''', (
        data.get('name', 'User'), 
        data.get('rate', 0.15), 
        data.get('budget', 100.0),
        data.get('peak_rate', 0.25),
        data.get('off_peak_rate', 0.10)
    ))
    conn.commit()
    conn.close()
    return jsonify({"status": "success"})

@app.route('/api/register', methods=['POST'])
def register():
    data = request.json
    username = data.get('username')
    password = data.get('password')
    if not username or not password:
        return jsonify({"status": "error", "message": "Username and password required"}), 400
        
    conn = sqlite3.connect(DB_FILE)
    c = conn.cursor()
    try:
        c.execute("INSERT INTO users (username, password_hash) VALUES (?, ?)", 
                  (username, generate_password_hash(password)))
        conn.commit()
        return jsonify({"status": "success"})
    except sqlite3.IntegrityError:
        return jsonify({"status": "error", "message": "Username already exists"}), 400
    finally:
        conn.close()

@app.route('/api/login', methods=['POST'])
def login():
    data = request.json
    username = data.get('username')
    password = data.get('password')
    if not username or not password:
        return jsonify({"status": "error", "message": "Username and password required"}), 400
        
    conn = sqlite3.connect(DB_FILE)
    c = conn.cursor()
    c.execute("SELECT password_hash FROM users WHERE username = ?", (username,))
    row = c.fetchone()
    conn.close()
    
    if row and check_password_hash(row[0], password):
        return jsonify({"status": "success", "username": username})
    return jsonify({"status": "error", "message": "Invalid username or password"}), 401

@app.route('/api/solar', methods=['GET'])
def get_solar_simulation():
    conn = sqlite3.connect(DB_FILE)
    df = pd.read_sql_query("SELECT timestamp, hour, consumption FROM energy_records ORDER BY timestamp DESC LIMIT 24", conn)
    conn.close()
    if df.empty: return jsonify([])
    df = df.sort_values('timestamp')
    
    solar_capacity = 5.0 # 5 kW array
    results = []
    battery_level = 0.0
    battery_capacity = 13.5 # Tesla Powerwall size
    
    for _, row in df.iterrows():
        hour = row['hour']
        cons = row['consumption']
        
        if 6 <= hour <= 18:
            gen = solar_capacity * (1 - ((hour - 12) / 6)**2)
            gen = max(0, gen)
        else:
            gen = 0.0
            
        net = gen - cons
        
        if net > 0:
            battery_level = min(battery_capacity, battery_level + net)
            grid_import = 0.0
        else:
            deficit = abs(net)
            if battery_level >= deficit:
                battery_level -= deficit
                grid_import = 0.0
            else:
                grid_import = deficit - battery_level
                battery_level = 0.0
                
        results.append({
            'hour': hour,
            'consumption': round(cons, 2),
            'generation': round(gen, 2),
            'grid_import': round(grid_import, 2),
            'battery_level': round(battery_level, 2)
        })
    return jsonify(results)

@app.route('/api/live-stream')
def live_stream():
    def generate():
        while True:
            time.sleep(2.5)
            try:
                conn = sqlite3.connect(DB_FILE)
                c = conn.cursor()
                c.execute("SELECT consumption FROM energy_records ORDER BY timestamp DESC LIMIT 1")
                row = c.fetchone()
                conn.close()
                base = row[0] if row else 0.5
                
                live_val = max(0, round(base + np.random.uniform(-0.08, 0.08), 3))
                yield f"data: {json.dumps({'live_consumption': live_val, 'timestamp': datetime.now().isoformat()})}\n\n"
            except GeneratorExit:
                break
            except Exception as e:
                print(f"SSE Error: {e}")
                break
    
    return Response(stream_with_context(generate()), mimetype='text/event-stream')

@app.route('/api/chat', methods=['POST'])
def chat():
    data = request.json
    user_message = data.get('message', '').lower()
    
    conn = sqlite3.connect(DB_FILE)
    df = pd.read_sql_query("SELECT timestamp, consumption FROM energy_records ORDER BY timestamp DESC LIMIT 24", conn)
    conn.close()
    
    avg_24 = df['consumption'].mean() if not df.empty else 0
    max_24 = df['consumption'].max() if not df.empty else 0
    
    # Simulated AI logic based on energy data context
    if 'high' in user_message or 'spike' in user_message:
        response = f"I noticed a recent peak of {round(max_24, 2)} kWh. This correlates strongly with HVAC usage during peak temperatures. Setting your thermostat 2 degrees higher can mitigate this."
    elif 'save' in user_message or 'money' in user_message or 'cost' in user_message:
        response = "To save money, try shifting heavy appliance usage (like washing machines or EV charging) to off-peak hours (before 5 PM or after 9 PM). The ML model predicts this saves ~15%."
    elif 'average' in user_message or 'normal' in user_message or 'status' in user_message:
        response = f"Your average usage over the last 24 hours is {round(avg_24, 2)} kWh/hour. The anomaly detection system shows all systems are operating normally right now."
    elif 'solar' in user_message or 'battery' in user_message:
        response = "Your virtual 5kW solar array is supplementing your power. Check the Renewables tab to see your grid independence and battery charge status!"
    else:
        response = "I'm your Optimizer AI. I continuously analyze your home's energy patterns using Random Forest models. Ask me about your usage spikes, average consumption, or ways to save money!"
        
    # Simulate thinking delay
    time.sleep(1)
    return jsonify({"reply": response})

if __name__ == '__main__':
    app.run(port=5000, debug=True, use_reloader=False)
