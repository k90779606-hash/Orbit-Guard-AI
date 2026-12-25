
CREATE DATABASE IF NOT EXISTS orbitguard_db;
USE orbitguard_db;

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255),
  created_at DATETIME NOT NULL
);

CREATE TABLE IF NOT EXISTS space_objects (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  norad_id VARCHAR(20) NOT NULL UNIQUE,
  object_type VARCHAR(40) NOT NULL,
  inclination DOUBLE,
  orbital_period DOUBLE,
  tle_line1 TEXT,
  tle_line2 TEXT,
  updated_at DATETIME
);

CREATE TABLE IF NOT EXISTS orbital_data (
  id INT AUTO_INCREMENT PRIMARY KEY,
  norad_id VARCHAR(20) NOT NULL,
  altitude_km DOUBLE,
  velocity_km_s DOUBLE,
  inclination DOUBLE,
  epoch DATETIME,
  FOREIGN KEY (norad_id) REFERENCES space_objects(norad_id)
);

CREATE TABLE IF NOT EXISTS tracking_history (
  id INT AUTO_INCREMENT PRIMARY KEY,
  norad_id VARCHAR(20) NOT NULL,
  active BOOLEAN DEFAULT TRUE,
  tracked_at DATETIME NOT NULL,
  FOREIGN KEY (norad_id) REFERENCES space_objects(norad_id)
);

CREATE TABLE IF NOT EXISTS collision_alerts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  object_a VARCHAR(20),
  object_b VARCHAR(20),
  risk_class VARCHAR(20),
  separation_km DOUBLE,
  created_at DATETIME,
  acknowledged BOOLEAN DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS collision_analyses (
  id INT AUTO_INCREMENT PRIMARY KEY,
  object_a VARCHAR(20),
  object_b VARCHAR(20),
  closest_approach_km DOUBLE,
  closest_approach_time VARCHAR(40),
  relative_velocity_km_s DOUBLE,
  risk_class VARCHAR(20),
  status VARCHAR(20),
  created_at VARCHAR(40)
);

CREATE TABLE IF NOT EXISTS contact_messages (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120),
  email VARCHAR(255),
  message TEXT,
  created_at DATETIME
);
