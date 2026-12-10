-- LabadaKo Database Schema
-- MySQL 8.0+ compatible

-- Create database if not exists
CREATE DATABASE IF NOT EXISTS `labadako` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `labadako`;

-- ============================================
-- ORDERS TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS `orders` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `claim_no` VARCHAR(20) NOT NULL UNIQUE,
  `customer_name` VARCHAR(100) NOT NULL,
  `phone` VARCHAR(20) DEFAULT NULL,
  `service_type` VARCHAR(30) NOT NULL,
  `weight_kg` DECIMAL(6,2) NOT NULL,
  `rush` TINYINT(1) NOT NULL DEFAULT 0,
  `addons` JSON NOT NULL DEFAULT (JSON_ARRAY()),
  `base_price` DECIMAL(10,2) NOT NULL,
  `addon_total` DECIMAL(10,2) NOT NULL DEFAULT 0,
  `rush_fee` DECIMAL(10,2) NOT NULL DEFAULT 0,
  `total` DECIMAL(10,2) NOT NULL,
  `paid` TINYINT(1) NOT NULL DEFAULT 0,
  `status` ENUM('received','washing','ready','claimed') NOT NULL DEFAULT 'received',
  `notes` TEXT DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `ready_at` DATETIME DEFAULT NULL,
  `claimed_at` DATETIME DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_claim_no` (`claim_no`),
  KEY `idx_status` (`status`),
  KEY `idx_created_at` (`created_at`),
  KEY `idx_customer_name` (`customer_name`),
  KEY `idx_phone` (`phone`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================
-- STATUS HISTORY TABLE (append-only audit trail)
-- ============================================
CREATE TABLE IF NOT EXISTS `status_history` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `order_id` INT UNSIGNED NOT NULL,
  `status` ENUM('received','washing','ready','claimed') NOT NULL,
  `changed_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_order_id` (`order_id`),
  KEY `idx_changed_at` (`changed_at`),
  CONSTRAINT `fk_status_history_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Note: Timestamps (ready_at, claimed_at) and status_history entries
-- are managed by the application layer in src/models/Order.js
-- This avoids MySQL trigger/DELIMITER compatibility issues.