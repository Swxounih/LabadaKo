-- LabadaKo Database Schema v2 (16 Tables — incl. pickup & delivery)
-- MySQL 8.0+ compatible
-- Normalized schema with proper FKs, historical pricing, name decomposition

-- Create database if not exists
CREATE DATABASE IF NOT EXISTS `labadako` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `labadako`;

-- ============================================
-- A. AUTHENTICATION & AUTHORIZATION (4 tables)
-- ============================================

-- 1. roles — extensible role definitions
CREATE TABLE IF NOT EXISTS `roles` (
  `id` TINYINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(30) NOT NULL UNIQUE,          -- 'OWNER', 'EMPLOYEE'
  `description` VARCHAR(255) DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. permissions — individual system permissions
CREATE TABLE IF NOT EXISTS `permissions` (
  `id` SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(60) NOT NULL UNIQUE,          -- 'orders:create', 'reports:view', etc.
  `description` VARCHAR(255) DEFAULT NULL,
  `category` VARCHAR(30) NOT NULL,             -- 'orders', 'reports', 'customers', 'services', 'employees', 'settings', 'payments'
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_category` (`category`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. role_permissions — many-to-many role ↔ permission
CREATE TABLE IF NOT EXISTS `role_permissions` (
  `role_id` TINYINT UNSIGNED NOT NULL,
  `permission_id` SMALLINT UNSIGNED NOT NULL,
  `granted_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`role_id`, `permission_id`),
  CONSTRAINT `fk_rp_role` FOREIGN KEY (`role_id`) REFERENCES `roles` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_rp_permission` FOREIGN KEY (`permission_id`) REFERENCES `permissions` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. users — owner/employee accounts with name decomposition
CREATE TABLE IF NOT EXISTS `users` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `username` VARCHAR(50) NOT NULL UNIQUE,
  `password_hash` VARCHAR(255) NOT NULL,
  `given_name` VARCHAR(50) NOT NULL,
  `middle_name` VARCHAR(50) DEFAULT NULL,
  `surname` VARCHAR(50) NOT NULL,
  `phone` VARCHAR(20) DEFAULT NULL,               -- rider contact shown to customers on delivery
  `role_id` TINYINT UNSIGNED NOT NULL DEFAULT 2,  -- default EMPLOYEE
  `active` TINYINT(1) NOT NULL DEFAULT 1,
  `last_login_at` DATETIME DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_username` (`username`),
  KEY `idx_role_id` (`role_id`),
  KEY `idx_active` (`active`),
  CONSTRAINT `fk_user_role` FOREIGN KEY (`role_id`) REFERENCES `roles` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================
-- B. CUSTOMER MANAGEMENT (1 table)
-- ============================================

-- 5. customers — reusable customer records with name decomposition
CREATE TABLE IF NOT EXISTS `customers` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `given_name` VARCHAR(50) NOT NULL,
  `middle_name` VARCHAR(50) DEFAULT NULL,
  `surname` VARCHAR(50) NOT NULL,
  `phone` VARCHAR(20) DEFAULT NULL,
  `email` VARCHAR(100) DEFAULT NULL,
  `address` TEXT DEFAULT NULL,
  `address_components` TEXT DEFAULT NULL,         -- JSON: PSGC codes + names
  `notes` TEXT DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_phone` (`phone`),
  KEY `idx_surname_given` (`surname`, `given_name`),
  KEY `idx_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================
-- C. LAUNDRY SERVICES (2 tables)
-- ============================================

-- 6. services — service catalog with per-kg pricing
CREATE TABLE IF NOT EXISTS `services` (
  `id` TINYINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `code` VARCHAR(30) NOT NULL UNIQUE,          -- 'wash_only', 'wash_dry', 'wash_dry_fold', 'dry_clean', 'ironing'
  `name` VARCHAR(100) NOT NULL,
  `description` TEXT DEFAULT NULL,
  `price_per_kg` DECIMAL(10,2) NOT NULL DEFAULT 0,
  `min_kg` DECIMAL(4,2) NOT NULL DEFAULT 3.00,
  `active` TINYINT(1) NOT NULL DEFAULT 1,
  `sort_order` TINYINT UNSIGNED NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_code` (`code`),
  KEY `idx_active_sort` (`active`, `sort_order`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. addons — additional services with flat pricing
CREATE TABLE IF NOT EXISTS `addons` (
  `id` SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `code` VARCHAR(30) NOT NULL UNIQUE,          -- 'fabric_conditioner', 'special_detergent', 'rush'
  `name` VARCHAR(100) NOT NULL,
  `description` TEXT DEFAULT NULL,
  `price` DECIMAL(10,2) NOT NULL DEFAULT 0,
  `type` ENUM('flat', 'percent') NOT NULL DEFAULT 'flat',  -- flat fee or percentage of base
  `active` TINYINT(1) NOT NULL DEFAULT 1,
  `sort_order` SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_code` (`code`),
  KEY `idx_active_sort` (`active`, `sort_order`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================
-- D. ORDER MANAGEMENT (3 tables)
-- ============================================

-- 8. orders — main order info with FKs and price snapshots
CREATE TABLE IF NOT EXISTS `orders` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `claim_no` VARCHAR(20) NOT NULL UNIQUE,
  `customer_id` INT UNSIGNED DEFAULT NULL,        -- NULL = walk-in
  `walkin_given_name` VARCHAR(50) DEFAULT NULL,   -- for walk-ins
  `walkin_middle_name` VARCHAR(50) DEFAULT NULL,
  `walkin_surname` VARCHAR(50) DEFAULT NULL,
  `walkin_phone` VARCHAR(20) DEFAULT NULL,
  `service_id` TINYINT UNSIGNED NOT NULL,
  `user_id` INT UNSIGNED NOT NULL,                -- staff who created
  `fulfillment_type` ENUM('dropoff','pickup','delivery','pickup_and_delivery') NOT NULL DEFAULT 'dropoff',
  `weight_kg` DECIMAL(6,2) DEFAULT NULL,          -- NULL while a pickup request awaits doorstep weighing
  `rush` TINYINT(1) NOT NULL DEFAULT 0,
  -- Price snapshots (historical pricing preservation)
  `base_price` DECIMAL(10,2) NOT NULL DEFAULT 0,
  `addon_total` DECIMAL(10,2) NOT NULL DEFAULT 0,
  `rush_fee` DECIMAL(10,2) NOT NULL DEFAULT 0,
  `delivery_fee` DECIMAL(10,2) NOT NULL DEFAULT 0, -- sum of delivery leg fee snapshots
  `total` DECIMAL(10,2) NOT NULL DEFAULT 0,
  `paid` TINYINT(1) NOT NULL DEFAULT 0,
  `status` ENUM('received','washing','ready','claimed') NOT NULL DEFAULT 'received',
  `notes` TEXT DEFAULT NULL,
  `weighed_at` DATETIME DEFAULT NULL,             -- set when a rider records pickup weight
  `weighed_by` INT UNSIGNED DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `ready_at` DATETIME DEFAULT NULL,
  `claimed_at` DATETIME DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_claim_no` (`claim_no`),
  KEY `idx_customer_id` (`customer_id`),
  KEY `idx_service_id` (`service_id`),
  KEY `idx_user_id` (`user_id`),
  KEY `idx_status` (`status`),
  KEY `idx_created_at` (`created_at`),
  KEY `idx_fulfillment_type` (`fulfillment_type`),
  KEY `idx_walkin_name` (`walkin_surname`, `walkin_given_name`),
  KEY `idx_walkin_phone` (`walkin_phone`),
  CONSTRAINT `fk_order_customer` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_order_service` FOREIGN KEY (`service_id`) REFERENCES `services` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_order_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_order_weighed_by` FOREIGN KEY (`weighed_by`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. order_addons — many-to-many order ↔ addon with price snapshot
CREATE TABLE IF NOT EXISTS `order_addons` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `order_id` INT UNSIGNED NOT NULL,
  `addon_id` SMALLINT UNSIGNED NOT NULL,
  `quantity` SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  `price_at_time` DECIMAL(10,2) NOT NULL,      -- snapshot of addon price
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_order_addon` (`order_id`, `addon_id`),
  KEY `idx_order_id` (`order_id`),
  KEY `idx_addon_id` (`addon_id`),
  CONSTRAINT `fk_oa_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_oa_addon` FOREIGN KEY (`addon_id`) REFERENCES `addons` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 10. order_status_history — status transitions (enhanced)
CREATE TABLE IF NOT EXISTS `order_status_history` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `order_id` INT UNSIGNED NOT NULL,
  `status` ENUM('received','washing','ready','claimed') NOT NULL,
  `changed_by` INT UNSIGNED DEFAULT NULL,       -- user who made the change
  `changed_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_order_id` (`order_id`),
  KEY `idx_changed_at` (`changed_at`),
  KEY `idx_changed_by` (`changed_by`),
  CONSTRAINT `fk_osh_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_osh_user` FOREIGN KEY (`changed_by`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================
-- E. PAYMENT MANAGEMENT (2 tables)
-- ============================================

-- 11. payments — payment transactions with method, ref, partial support
CREATE TABLE IF NOT EXISTS `payments` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `order_id` INT UNSIGNED NOT NULL,
  `amount` DECIMAL(10,2) NOT NULL,
  `tendered_amount` DECIMAL(10,2) DEFAULT NULL,    -- cash handed over by the customer
  `change_due` DECIMAL(10,2) DEFAULT NULL,         -- tendered_amount - amount (server-computed)
  `method` ENUM('cash','ewallet','bank_transfer','card','other') NOT NULL,
  `channel` VARCHAR(20) DEFAULT NULL,              -- ewallet brand/provider channel (e.g. GCASH, PAYMAYA, QRPH)
  `reference` VARCHAR(100) DEFAULT NULL,        -- transaction ID, auth code, etc.
  `received_by` INT UNSIGNED NOT NULL,          -- user who received payment
  `notes` TEXT DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_order_id` (`order_id`),
  KEY `idx_created_at` (`created_at`),
  KEY `idx_received_by` (`received_by`),
  KEY `idx_method` (`method`),
  CONSTRAINT `fk_payment_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_payment_user` FOREIGN KEY (`received_by`) REFERENCES `users` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 11b. payment_attempts — Xendit payment requests (staff-shown QR).
-- A pending attempt is NOT a payment: `payments` is written only when the
-- webhook/reconciliation settles the attempt. Existing DBs: run
-- `node backend/scripts/migrate-xendit-payments.js`.
CREATE TABLE IF NOT EXISTS `payment_attempts` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `order_id` INT UNSIGNED NOT NULL,
  `channel_code` VARCHAR(20) NOT NULL,             -- 'GCASH' | 'PAYMAYA' | 'QRPH'
  `reference_id` VARCHAR(255) NOT NULL,            -- our unique idempotency key sent to Xendit
  `provider_payment_request_id` VARCHAR(100) DEFAULT NULL,  -- Xendit pr-... id
  `provider_payment_id` VARCHAR(100) DEFAULT NULL,          -- Xendit py-... id (set on settle)
  `amount` DECIMAL(10,2) NOT NULL,                 -- remaining balance at creation (server-derived)
  `currency` CHAR(3) NOT NULL DEFAULT 'PHP',
  `status` ENUM('pending','succeeded','failed','expired','cancelled') NOT NULL DEFAULT 'pending',
  `qr_payload` TEXT DEFAULT NULL,                  -- redirect URL (GCASH/PAYMAYA) or QRPh string (QRPH)
  `qr_action_type` VARCHAR(40) DEFAULT NULL,       -- REDIRECT_CUSTOMER | PRESENT_TO_CUSTOMER
  `failure_code` VARCHAR(100) DEFAULT NULL,
  `initiated_by` INT UNSIGNED NOT NULL,            -- staff user who showed the QR (becomes payments.received_by)
  `payment_id` INT UNSIGNED DEFAULT NULL,          -- payments.id once settled
  `expires_at` DATETIME DEFAULT NULL,
  `settled_at` DATETIME DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_pa_reference_id` (`reference_id`),
  UNIQUE KEY `uk_pa_provider_request_id` (`provider_payment_request_id`),
  KEY `idx_pa_order_id` (`order_id`),
  KEY `idx_pa_status` (`status`),
  KEY `idx_pa_created_at` (`created_at`),
  CONSTRAINT `fk_pa_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_pa_user` FOREIGN KEY (`initiated_by`) REFERENCES `users` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_pa_payment` FOREIGN KEY (`payment_id`) REFERENCES `payments` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================
-- F. SYSTEM MANAGEMENT (2 tables)
-- ============================================

-- 12. business_settings — shop configuration (single row, key-value or columns)
CREATE TABLE IF NOT EXISTS `business_settings` (
  `id` TINYINT UNSIGNED NOT NULL PRIMARY KEY DEFAULT 1,  -- singleton table
  `shop_name` VARCHAR(100) NOT NULL DEFAULT 'LabadaKo',
  `address` TEXT DEFAULT NULL,
  `address_components` TEXT DEFAULT NULL,         -- JSON: PSGC codes + names
  `phone` VARCHAR(20) DEFAULT NULL,
  `email` VARCHAR(100) DEFAULT NULL,
  `hours_monday` VARCHAR(50) DEFAULT '8:00 AM - 6:00 PM',
  `hours_tuesday` VARCHAR(50) DEFAULT '8:00 AM - 6:00 PM',
  `hours_wednesday` VARCHAR(50) DEFAULT '8:00 AM - 6:00 PM',
  `hours_thursday` VARCHAR(50) DEFAULT '8:00 AM - 6:00 PM',
  `hours_friday` VARCHAR(50) DEFAULT '8:00 AM - 6:00 PM',
  `hours_saturday` VARCHAR(50) DEFAULT '8:00 AM - 5:00 PM',
  `hours_sunday` VARCHAR(50) DEFAULT 'CLOSED',
  `timezone` VARCHAR(50) NOT NULL DEFAULT 'Asia/Manila',
  `currency` VARCHAR(10) NOT NULL DEFAULT 'PHP',
  `receipt_footer` TEXT DEFAULT NULL,
  -- Pickup & delivery configuration
  `delivery_enabled` TINYINT(1) NOT NULL DEFAULT 1,
  `delivery_municipality` VARCHAR(100) DEFAULT 'Your Municipality',
  `delivery_municipality_code` VARCHAR(10) DEFAULT NULL, -- PSGC city/municipality code
  `delivery_slots` TEXT DEFAULT NULL,             -- JSON array of time-slot labels
  `delivery_instructions` TEXT DEFAULT NULL,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT `chk_singleton` CHECK (`id` = 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 14. delivery_zones — covered areas within the delivery municipality (flat fee per leg)
CREATE TABLE IF NOT EXISTS `delivery_zones` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(100) NOT NULL,                   -- barangay / zone / area name
  `barangay_code` VARCHAR(10) DEFAULT NULL,       -- PSGC barangay code (null for legacy zones)
  `fee` DECIMAL(10,2) NOT NULL DEFAULT 0,         -- flat fee per delivery leg
  `eta_text` VARCHAR(100) DEFAULT NULL,           -- e.g. '2-3 days' shown to customers
  `active` TINYINT(1) NOT NULL DEFAULT 1,
  `sort_order` SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_delivery_zones_barangay` (`barangay_code`),
  KEY `idx_active_sort` (`active`, `sort_order`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 15. deliveries — one row per pickup or return leg of an order
CREATE TABLE IF NOT EXISTS `deliveries` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `order_id` INT UNSIGNED NOT NULL,
  `kind` ENUM('pickup','return') NOT NULL,        -- pickup = collect from customer, return = deliver clean laundry
  `status` ENUM('scheduled','assigned','out_for_delivery','delivered','failed','cancelled') NOT NULL DEFAULT 'scheduled',
  `address` TEXT NOT NULL,                        -- address snapshot for this leg
  `zone_id` INT UNSIGNED DEFAULT NULL,
  `zone_name` VARCHAR(100) DEFAULT NULL,          -- zone name snapshot
  `fee` DECIMAL(10,2) NOT NULL DEFAULT 0,         -- zone fee snapshot for this leg
  `scheduled_date` DATE NOT NULL,
  `slot_label` VARCHAR(80) NOT NULL,              -- preset time window chosen at booking
  `assigned_to` INT UNSIGNED DEFAULT NULL,        -- rider (active staff user)
  `assigned_at` DATETIME DEFAULT NULL,
  `dispatched_at` DATETIME DEFAULT NULL,
  `delivered_at` DATETIME DEFAULT NULL,
  `failed_at` DATETIME DEFAULT NULL,
  `failure_reason` VARCHAR(255) DEFAULT NULL,
  `notes` TEXT DEFAULT NULL,
  `created_by` INT UNSIGNED DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_deliveries_order` (`order_id`),
  KEY `idx_deliveries_kind_status` (`kind`, `status`),
  KEY `idx_deliveries_scheduled_date` (`scheduled_date`),
  KEY `idx_deliveries_assigned_to` (`assigned_to`),
  CONSTRAINT `fk_delivery_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_delivery_zone` FOREIGN KEY (`zone_id`) REFERENCES `delivery_zones` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_delivery_rider` FOREIGN KEY (`assigned_to`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_delivery_created_by` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 16. delivery_events — timestamped delivery status history (public-safe: status + time only)
CREATE TABLE IF NOT EXISTS `delivery_events` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `delivery_id` INT UNSIGNED NOT NULL,
  `status` VARCHAR(30) NOT NULL,
  `note` VARCHAR(255) DEFAULT NULL,
  `changed_by` INT UNSIGNED DEFAULT NULL,
  `changed_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_de_delivery` (`delivery_id`),
  CONSTRAINT `fk_de_delivery` FOREIGN KEY (`delivery_id`) REFERENCES `deliveries` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_de_user` FOREIGN KEY (`changed_by`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 13. audit_logs — important user actions for compliance/debugging
CREATE TABLE IF NOT EXISTS `audit_logs` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED DEFAULT NULL,
  `action` VARCHAR(60) NOT NULL,                -- 'order.create', 'payment.record', 'user.login', etc.
  `entity_type` VARCHAR(30) DEFAULT NULL,       -- 'order', 'customer', 'payment', 'user', etc.
  `entity_id` VARCHAR(50) DEFAULT NULL,         -- PK of affected entity (string for flexibility)
  `old_values` JSON DEFAULT NULL,               -- before state
  `new_values` JSON DEFAULT NULL,               -- after state
  `ip_address` VARCHAR(45) DEFAULT NULL,        -- IPv4 or IPv6
  `user_agent` TEXT DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_user_id` (`user_id`),
  KEY `idx_action` (`action`),
  KEY `idx_entity` (`entity_type`, `entity_id`),
  KEY `idx_created_at` (`created_at`),
  CONSTRAINT `fk_audit_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================
-- DEFAULT DATA (inserted by seed script)
-- ============================================

-- Roles
INSERT IGNORE INTO `roles` (`id`, `name`, `description`) VALUES
(1, 'OWNER', 'Shop owner / administrator with full access'),
(2, 'EMPLOYEE', 'Counter staff with operational access');

-- Permissions (category: orders, reports, customers, services, employees, settings, payments)
INSERT IGNORE INTO `permissions` (`id`, `name`, `description`, `category`) VALUES
-- Orders
(1, 'orders:view', 'View orders list and details', 'orders'),
(2, 'orders:create', 'Create new orders', 'orders'),
(3, 'orders:update_status', 'Advance order status (received→washing→ready→claimed)', 'orders'),
(4, 'orders:cancel', 'Cancel/void an order with reason', 'orders'),
(5, 'orders:edit', 'Edit permitted order fields after creation', 'orders'),
-- Reports
(6, 'reports:view_sales', 'View sales/revenue reports', 'reports'),
(7, 'reports:view_unclaimed', 'View unclaimed orders report', 'reports'),
(8, 'reports:export', 'Export reports as CSV', 'reports'),
-- Customers
(9, 'customers:view', 'View and search customers', 'customers'),
(10, 'customers:create', 'Create customer records', 'customers'),
(11, 'customers:edit', 'Edit customer contact details', 'customers'),
-- Services
(12, 'services:view', 'View service catalog and prices', 'services'),
(13, 'services:manage', 'Create/edit/deactivate services and prices', 'services'),
-- Employees
(14, 'employees:view', 'View employee accounts', 'employees'),
(15, 'employees:manage', 'Create/edit/deactivate employees and roles', 'employees'),
-- Settings
(16, 'settings:view', 'View business settings', 'settings'),
(17, 'settings:manage', 'Edit business settings', 'settings'),
-- Payments
(18, 'payments:record', 'Record payments (full/partial)', 'payments'),
(19, 'payments:view_history', 'View payment history', 'payments'),
(20, 'payments:refund', 'Process refunds', 'payments');

-- Role-Permission mapping
-- OWNER gets all permissions
INSERT IGNORE INTO `role_permissions` (`role_id`, `permission_id`)
SELECT 1, `id` FROM `permissions`;

-- EMPLOYEE gets operational permissions only
INSERT IGNORE INTO `role_permissions` (`role_id`, `permission_id`) VALUES
(2, 1), (2, 2), (2, 3), (2, 5),  -- orders: view, create, update_status, edit
(2, 7),                           -- reports: unclaimed only
(2, 9), (2, 10), (2, 11),         -- customers: view, create, edit
(2, 12),                          -- services: view only
(2, 18), (2, 19);                 -- payments: record, view_history

-- Services (matching current hardcoded values)
INSERT IGNORE INTO `services` (`id`, `code`, `name`, `description`, `price_per_kg`, `min_kg`, `active`, `sort_order`) VALUES
(1, 'wash_only', 'Wash Only', 'Washing only, no drying or folding', 50.00, 3.00, 1, 1),
(2, 'wash_dry', 'Wash & Dry', 'Washed and machine dried', 70.00, 3.00, 1, 2),
(3, 'wash_dry_fold', 'Wash, Dry & Fold', 'Complete service: washed, dried, and folded', 90.00, 3.00, 1, 3),
(4, 'dry_clean', 'Dry Cleaning', 'Specialty cleaning for delicate fabrics', 150.00, 1.00, 1, 4),
(5, 'ironing', 'Ironing Only', 'Pressing and ironing service', 40.00, 1.00, 1, 5);

-- Addons (matching current: fabric conditioner, special detergent, rush)
INSERT IGNORE INTO `addons` (`id`, `code`, `name`, `description`, `price`, `type`, `active`, `sort_order`) VALUES
(1, 'fabric_conditioner', 'Fabric Conditioner', 'Adds softness and fresh scent', 20.00, 'flat', 1, 1),
(2, 'special_detergent', 'Special Detergent', 'Hypoallergenic / premium detergent', 30.00, 'flat', 1, 2),
(3, 'rush', 'Rush Processing', '25% surcharge for priority handling', 25.00, 'percent', 1, 3);

-- Business settings (singleton row)
INSERT IGNORE INTO `business_settings`
  (`id`, `shop_name`, `address`, `phone`, `email`,
   `delivery_enabled`, `delivery_municipality`, `delivery_slots`, `delivery_instructions`)
VALUES
  (1, 'LabadaKo', '123 Laundry St., Barangay Clean, Manila', '+63 9XX XXX XXXX', 'hello@labadako.ph',
   1, 'Your Municipality',
   '["8:00 AM - 12:00 PM","1:00 PM - 5:00 PM","6:00 PM - 8:00 PM"]',
   'We deliver within the covered zones only. Please have the laundry ready at the scheduled time.');

-- Placeholder delivery zone (edit in Settings → Delivery)
INSERT IGNORE INTO `delivery_zones` (`id`, `name`, `fee`, `eta_text`, `active`, `sort_order`) VALUES
(1, 'Zone 1', 50.00, '2-3 days', 1, 1);

-- Note: Users, customers, orders, payments, audit_logs seeded by seed script
-- to allow password hashing and claim number generation logic