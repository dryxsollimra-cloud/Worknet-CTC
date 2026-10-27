-- Run once as a MariaDB admin:   mariadb -u root -p < db/setup.sql
-- Change the password below, and put the same one in .env (DB_PASSWORD).
-- Tables are created automatically by the app on first start.

CREATE DATABASE IF NOT EXISTS worknet CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS 'worknet'@'localhost' IDENTIFIED BY 'change_me';
GRANT ALL PRIVILEGES ON worknet.* TO 'worknet'@'localhost';
FLUSH PRIVILEGES;
