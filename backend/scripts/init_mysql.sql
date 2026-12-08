-- Maa Singha Bahini Committee - MySQL bootstrap
-- Run this once as a MySQL user that can create databases and users
-- (for example, root) from MySQL Workbench or the mysql CLI.

CREATE DATABASE IF NOT EXISTS maa_singha_bahini
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

-- Local MySQL Workbench / FastAPI application user.
-- IMPORTANT: change this password before deploying, and update backend/.env.
CREATE USER IF NOT EXISTS 'msb_user'@'localhost' IDENTIFIED BY 'msb_password';
CREATE USER IF NOT EXISTS 'msb_user'@'127.0.0.1' IDENTIFIED BY 'msb_password';

GRANT ALL PRIVILEGES ON maa_singha_bahini.* TO 'msb_user'@'localhost';
GRANT ALL PRIVILEGES ON maa_singha_bahini.* TO 'msb_user'@'127.0.0.1';
FLUSH PRIVILEGES;

-- SQLAlchemy creates the tables, indexes, foreign keys, and constraints
-- automatically when the FastAPI app or seed command starts.
-- For a guided demo, run from backend/:
--   python -m app.seed --demo
