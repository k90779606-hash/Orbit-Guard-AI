# 🛰️ OrbitGuard AI
### AI-Based Space Debris Detection and Tracking System

<p align="center">
  <b>Making Space Safer Through Intelligent Orbital Monitoring</b>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Project-OrbitGuard%20AI-blue?style=for-the-badge" />
  <img src="https://img.shields.io/badge/Python-Backend-yellow?style=for-the-badge&logo=python" />
  <img src="https://img.shields.io/badge/JavaScript-Frontend-black?style=for-the-badge&logo=javascript" />
  <img src="https://img.shields.io/badge/Database-MySQL-blue?style=for-the-badge&logo=mysql" />
</p>

---

## 🌍 About the Project

**OrbitGuard AI** is a technology-driven space debris detection and tracking platform designed to monitor artificial objects orbiting Earth and help identify potential collision risks.

As the number of satellites and other human-made objects in Earth's orbit increases, space debris has become a serious challenge for satellite operations and future space missions.

OrbitGuard AI aims to address this problem by collecting orbital data, processing satellite information, calculating orbital positions, and visualizing objects in an interactive 3D environment.

The platform provides distance-based risk assessment to help users understand potential collision threats and support safer space operations.

## 🎯 Problem Statement

The increasing amount of space debris in Earth's orbit creates potential collision threats to operational satellites, spacecraft, and future space missions.

Traditional monitoring approaches can make orbital information difficult to understand and interpret.

OrbitGuard AI aims to provide an integrated platform for orbital data processing, debris tracking, distance analysis, and collision-risk visualization.

## ✨ Key Features

- 🛰️ **Space Object Tracking:** Retrieve and process satellite orbital information.
- 📡 **Real-Time Data Integration:** Connect with CelesTrak to obtain available orbital data.
- 🌎 **3D Orbital Visualization:** Display Earth and tracked objects using Three.js.
- 📊 **Distance Calculation:** Calculate distances between selected orbital objects.
- 🚨 **Risk Assessment:** Categorize potential collision risks using distance-based thresholds.
- 📈 **Interactive Dashboard:** Present orbital information through a user-friendly interface.
- 🗄️ **Database Management:** Store and manage satellite and orbital information using MySQL.
- 🔍 **Data Processing:** Process and organize orbital datasets using Python.

## 🚨 Risk Assessment System

OrbitGuard AI uses distance-based thresholds to classify potential collision risks.

| Distance | Risk Level | Indicator |
|---|---|---|
| Less than 500 km | HIGH RISK | 🔴 Red |
| 500 km – 2,000 km | MEDIUM RISK | 🟡 Yellow |
| Greater than 2,000 km | LOW RISK | 🟢 Green |

**Note:** These are prototype classification thresholds, not validated collision-probability calculations. Actual collision risk depends on relative velocity, orbital uncertainty, object size, and miss distance.

## 🛠️ Technology Stack

| Component | Technology |
|---|---|
| Frontend | HTML, CSS, JavaScript |
| Backend | Python |
| Backend Framework | Flask / FastAPI |
| Database | MySQL |
| Orbital Calculations | Python SGP4 |
| 3D Visualization | Three.js |
| Data Source | CelesTrak |
| Data Processing | Pandas |

## 🏗️ System Architecture

The OrbitGuard AI application follows a frontend-backend architecture.

```text
             CELESTRAK DATA
                    |
                    v
             PYTHON BACKEND
                    |
                    v
           DATA COLLECTION
                    |
                    v
            DATA PROCESSING
                    |
                    v
             SGP4 ORBITAL
               CALCULATIONS
                    |
                    v
             DISTANCE AND
             RISK ANALYSIS
                    |
             +------+------+
             |             |
             v             v
          MySQL       FRONTEND API
             |             |
             +------+------+
                    |
                    v
             HTML / CSS / JS
                    |
                    v
              THREE.JS
                    |
                    v
             INTERACTIVE
             3D DASHBOARD
```

## 📂 Project Structure

```text
OrbitGuard-AI/
│
├── FrontEnd/
│   ├── index.html
│   ├── style.css
│   ├── script.js
│   └── assets/
│
├── BackEnd/
│   ├── app.py
│   ├── database.py
│   ├── data_collection.py
│   ├── preprocessing.py
│   ├── orbital_calculation.py
│   ├── risk_assessment.py
│   ├── requirements.txt
│   └── .env
│
├── database/
│   └── schema.sql
│
├── README.md
└── .gitignore
```

*The directory structure above is a suggested organization. Adjust it to match your actual repository.*

## ⚙️ Installation and Setup

Follow these steps to run OrbitGuard AI locally.

### 1. Clone the Repository

```bash
git clone https://github.com/YOUR-USERNAME/OrbitGuard-AI.git
```

### 2. Navigate to the Project

```bash
cd OrbitGuard-AI
```

### 3. Create a Python Virtual Environment

```bash
python -m venv venv
```

Activate the environment on Windows:

```bash
venv\Scripts\activate
```

### 4. Install Dependencies

```bash
pip install flask pandas sgp4 mysql-connector-python python-dotenv requests
```

If your project uses FastAPI instead of Flask, install its dependencies:

```bash
pip install fastapi uvicorn
```

### 5. Configure MySQL Database

Create a database in MySQL:

```sql
CREATE DATABASE orbitguard_db;
```

Configure your backend `.env` file:

```env
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_password
DB_NAME=orbitguard_db
```

Replace `your_password` with your actual MySQL password.

Do not upload your `.env` file or database credentials to GitHub.

### 6. Run the Backend

For Flask:

```bash
python app.py
```

For FastAPI:

```bash
uvicorn app:app --reload
```

### 7. Open the Frontend

Open `FrontEnd/index.html` using your browser or a local development server.

Ensure that the frontend API configuration points to your running backend.

## 📡 Data Source

OrbitGuard AI uses **CelesTrak** as its orbital data source.

CelesTrak provides publicly accessible satellite tracking information, including Two-Line Element (TLE) datasets.

The Python SGP4 library can use TLE data to propagate satellite positions.

Data source:

https://celestrak.org/

## 🔮 Future Scope

- Implement advanced AI/ML-based collision-risk prediction.
- Integrate additional orbital datasets.
- Improve orbital uncertainty analysis.
- Develop more accurate collision probability estimation.
- Introduce satellite conjunction alerts.
- Build historical space debris tracking capabilities.
- Improve 3D orbital visualization.
- Develop cloud-based deployment for global accessibility.

## 🌟 Innovation

OrbitGuard AI brings orbital data collection, satellite tracking, distance analysis, risk classification, and interactive 3D visualization together in a single platform.

Its goal is to make complex orbital information easier to understand and support better awareness of potential space collision threats.

## 💡 Applications

- Satellite operators
- Space research organizations
- Aerospace engineering
- Educational institutions
- Space situational awareness research
- Satellite mission planning

## ⚠️ Project Limitations

OrbitGuard AI is a developing prototype intended for educational and research purposes.

Its distance-based risk classification should not be treated as an operational collision-warning system. Accurate collision assessment requires more detailed orbital and uncertainty analysis.

## 🤝 Contributing

Contributions are welcome!

If you would like to improve OrbitGuard AI:

1. Fork this repository.
2. Create a new branch.
3. Make your changes.
4. Commit your changes.
5. Submit a Pull Request.

## 📜 License

This project is currently developed for educational and research purposes.

A formal open-source license can be added by including a `LICENSE` file in the repository.

## 👨‍💻 Project Status

**Status:** Development / Prototype

OrbitGuard AI is continuously being improved with new features, better orbital calculations, and enhanced visualization.

---

<p align="center">
  <b>🛰️ OrbitGuard AI – Protecting the Future of Space Exploration.</b>
</p>

<p align="center">
  Made with ❤️ using Python, JavaScript and Space Technology.
</p>

