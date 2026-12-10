-- LabadaKo Seed Data
-- Run after schema.sql to populate sample data
USE `labadako`;

-- Clear existing data (optional - comment out if you want to keep data)
-- DELETE FROM `status_history`;
-- DELETE FROM `orders`;

-- Sample orders (matching the prototype's seed.js data)
-- Order 1: Maria Santos - wash_dry_fold, 6.5kg, fabric_conditioner, paid
INSERT INTO `orders` (
  `claim_no`, `customer_name`, `phone`, `service_type`, `weight_kg`,
  `rush`, `addons`, `base_price`, `addon_total`, `rush_fee`, `total`,
  `paid`, `status`, `notes`, `created_at`, `ready_at`, `claimed_at`
) VALUES (
  'LS-20261204-0001', 'Maria Santos', '09171234567', 'wash_dry_fold', 6.50,
  0, JSON_ARRAY('fabric_conditioner'), 390.00, 15.00, 0.00, 405.00,
  1, 'claimed', '', '2026-12-04 10:00:00', '2026-12-04 13:00:00', '2026-12-04 14:00:00'
);

-- Order 2: Juan Dela Cruz - wash_dry, 4kg, rush
INSERT INTO `orders` (
  `claim_no`, `customer_name`, `phone`, `service_type`, `weight_kg`,
  `rush`, `addons`, `base_price`, `addon_total`, `rush_fee`, `total`,
  `paid`, `status`, `notes`, `created_at`, `ready_at`, `claimed_at`
) VALUES (
  'LS-20261205-0001', 'Juan Dela Cruz', '09281234567', 'wash_dry', 4.00,
  1, JSON_ARRAY(), 180.00, 0.00, 45.00, 225.00,
  0, 'ready', '', '2026-12-05 09:00:00', '2026-12-05 12:00:00', NULL
);

-- Order 3: Ana Reyes - dry_clean, 2kg (min 3kg billable)
INSERT INTO `orders` (
  `claim_no`, `customer_name`, `phone`, `service_type`, `weight_kg`,
  `rush`, `addons`, `base_price`, `addon_total`, `rush_fee`, `total`,
  `paid`, `status`, `notes`, `created_at`, `ready_at`, `claimed_at`
) VALUES (
  'LS-20261206-0001', 'Ana Reyes', '09391234567', 'dry_clean', 2.00,
  0, JSON_ARRAY(), 360.00, 0.00, 0.00, 360.00,
  0, 'ready', '', '2026-12-06 11:00:00', '2026-12-06 14:00:00', NULL
);

-- Order 4: Pedro Garcia - wash_only, 8kg, extra_detergent + stain_treatment
INSERT INTO `orders` (
  `claim_no`, `customer_name`, `phone`, `service_type`, `weight_kg`,
  `rush`, `addons`, `base_price`, `addon_total`, `rush_fee`, `total`,
  `paid`, `status`, `notes`, `created_at`, `ready_at`, `claimed_at`
) VALUES (
  'LS-20261207-0001', 'Pedro Garcia', '09451234567', 'wash_only', 8.00,
  0, JSON_ARRAY('extra_detergent', 'stain_treatment'), 240.00, 35.00, 0.00, 275.00,
  0, 'washing', '', '2026-12-07 08:00:00', NULL, NULL
);

-- Order 5: Liza Mendoza - ironing, 3.2kg, paid
INSERT INTO `orders` (
  `claim_no`, `customer_name`, `phone`, `service_type`, `weight_kg`,
  `rush`, `addons`, `base_price`, `addon_total`, `rush_fee`, `total`,
  `paid`, `status`, `notes`, `created_at`, `ready_at`, `claimed_at`
) VALUES (
  'LS-20261208-0001', 'Liza Mendoza', '09561234567', 'ironing', 3.20,
  0, JSON_ARRAY(), 128.00, 0.00, 0.00, 128.00,
  1, 'received', '', '2026-12-08 10:00:00', NULL, NULL
);

-- Status history for the sample orders
-- Order 1 (Maria): received -> washing -> ready -> claimed
INSERT INTO `status_history` (`order_id`, `status`, `changed_at`) VALUES
(1, 'received', '2026-12-04 10:00:00'),
(1, 'washing', '2026-12-04 11:00:00'),
(1, 'ready', '2026-12-04 13:00:00'),
(1, 'claimed', '2026-12-04 14:00:00');

-- Order 2 (Juan): received -> washing -> ready
INSERT INTO `status_history` (`order_id`, `status`, `changed_at`) VALUES
(2, 'received', '2026-12-05 09:00:00'),
(2, 'washing', '2026-12-05 10:00:00'),
(2, 'ready', '2026-12-05 12:00:00');

-- Order 3 (Ana): received -> washing -> ready
INSERT INTO `status_history` (`order_id`, `status`, `changed_at`) VALUES
(3, 'received', '2026-12-06 11:00:00'),
(3, 'washing', '2026-12-06 12:30:00'),
(3, 'ready', '2026-12-06 14:00:00');

-- Order 4 (Pedro): received -> washing
INSERT INTO `status_history` (`order_id`, `status`, `changed_at`) VALUES
(4, 'received', '2026-12-07 08:00:00'),
(4, 'washing', '2026-12-07 09:00:00');

-- Order 5 (Liza): received
INSERT INTO `status_history` (`order_id`, `status`, `changed_at`) VALUES
(5, 'received', '2026-12-08 10:00:00');