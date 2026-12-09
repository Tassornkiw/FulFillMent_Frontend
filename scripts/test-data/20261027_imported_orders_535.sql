-- MySQL 8.0.16+; synthetic NORMALIZED data after Amaze / Mirakl intake.
-- 35 Unconfirmed (= Awaiting Confirmation), 500 Pending; 14 calendar days from the database's CURRENT_DATE().
-- Amaze/AXTRA_MALL: 18 Unconfirmed + 250 Pending; Mirakl/MAKRO: 17 + 250.
-- Mirakl QA_* source keys are placeholders for QA only, not verified provider states.
-- Adds data without clearing existing orders, reports, logs or operation ledgers.
-- Run the WHOLE file on a dedicated connection and stop on the first error.
USE `fulfillment`;
SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

DROP PROCEDURE IF EXISTS `qa_seed_imported_orders_20261027`;
DELIMITER $$
CREATE PROCEDURE `qa_seed_imported_orders_20261027`()
SQL SECURITY INVOKER
BEGIN
  DECLARE v_i INT DEFAULT 1;
  DECLARE v_line INT;
  DECLARE v_line_count INT;
  DECLARE v_product_index INT;
  DECLARE v_warehouse_id INT;
  DECLARE v_amaze_id INT UNSIGNED;
  DECLARE v_mirakl_id INT UNSIGNED;
  DECLARE v_axtra_id INT UNSIGNED;
  DECLARE v_makro_id INT UNSIGNED;
  DECLARE v_integration_id INT UNSIGNED;
  DECLARE v_channel_id INT UNSIGNED;
  DECLARE v_order_id BIGINT UNSIGNED;
  DECLARE v_product_id BIGINT UNSIGNED;
  DECLARE v_count INT;
  DECLARE v_status VARCHAR(45);
  DECLARE v_source_status VARCHAR(100);
  DECLARE v_order_no VARCHAR(50);
  DECLARE v_external_no VARCHAR(100);
  DECLARE v_order_date DATETIME;
  DECLARE v_import_date DATETIME;
  DECLARE v_quantity DECIMAL(12,3);
  DECLARE v_price DECIMAL(12,2);
  DECLARE v_discount DECIMAL(12,2);
  DECLARE v_total DECIMAL(12,2);
  DECLARE v_weight DECIMAL(10,3);
  DECLARE v_cod DECIMAL(12,2);

  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  START TRANSACTION;
  SELECT COUNT(*) INTO v_count FROM information_schema.TABLES
  WHERE TABLE_SCHEMA = DATABASE() AND ENGINE = 'InnoDB' AND TABLE_NAME IN
    ('m_products', 't_orders', 't_order_items', 't_order_sources', 't_order_status_history', 't_shipments');
  IF v_count <> 6 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Fixture requires six InnoDB destination tables';
  END IF;
  SELECT MIN(warehouse_id) INTO v_warehouse_id FROM m_warehouses WHERE active_flag = 1;
  IF v_warehouse_id IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Fixture needs an existing active warehouse';
  END IF;
  SELECT MIN(i.integration_id), MIN(c.source_channel_id) INTO v_amaze_id, v_axtra_id
  FROM m_integration_channels ic JOIN m_integrations i ON i.integration_id = ic.integration_id AND i.active_flag = 1
  JOIN m_source_channels c ON c.source_channel_id = ic.source_channel_id AND c.active_flag = 1
  WHERE ic.active_flag = 1 AND i.integration_code = 'AMAZE' AND c.source_channel_code = 'AXTRA_MALL';
  SELECT MIN(i.integration_id), MIN(c.source_channel_id) INTO v_mirakl_id, v_makro_id
  FROM m_integration_channels ic JOIN m_integrations i ON i.integration_id = ic.integration_id AND i.active_flag = 1
  JOIN m_source_channels c ON c.source_channel_id = ic.source_channel_id AND c.active_flag = 1
  WHERE ic.active_flag = 1 AND i.integration_code = 'MIRAKL' AND c.source_channel_code = 'MAKRO';
  IF v_amaze_id IS NULL OR v_mirakl_id IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Fixture needs active AMAZE/AXTRA_MALL and MIRAKL/MAKRO pairs';
  END IF;
  SELECT COUNT(*) INTO v_count FROM m_order_statuses WHERE active_flag = 1 AND
    ((status_code = 'AWAITING_CONFIRMATION' AND status_name = 'Awaiting Confirmation')
      OR (status_code = 'PENDING' AND status_name = 'Pending'));
  IF v_count <> 2 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Install the current Awaiting Confirmation status schema first';
  END IF;
  SELECT COUNT(*) INTO v_count FROM m_source_statuses WHERE integration_id = v_amaze_id
    AND source_channel_id = v_axtra_id AND active_flag = 1 AND source_status_key IN ('waiting_confirmed', 'confirmed');
  IF v_count <> 2 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Fixture needs Amaze waiting_confirmed and confirmed masters';
  END IF;
  IF EXISTS (SELECT 1 FROM t_orders WHERE LEFT(order_no, 9) = 'QA261027-')
    OR EXISTS (SELECT 1 FROM m_products WHERE LEFT(sku, 9) = 'QA261027-')
    OR EXISTS (SELECT 1 FROM t_order_sources WHERE LEFT(external_order_id, 14) IN ('QA-AMZ-261027-', 'QA-MRK-261027-')) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'QA261027 fixture already exists; no rows reset or overwritten';
  END IF;

  INSERT INTO m_products (sku, product_name, unit, location_code, weight_kg, active_flag) VALUES
    ('QA261027-RICE', 'ข้าวหอมมะลิ QA 5 กก.', 'ถุง', 'QA-A01', 5.000, 1),
    ('QA261027-OIL', 'น้ำมันพืช QA 1 ลิตร', 'ขวด', 'QA-A02', 1.000, 1),
    ('QA261027-SAUCE', 'ซอสปรุงรส QA', 'ขวด', 'QA-B01', 0.700, 1),
    ('QA261027-NOODLE', 'บะหมี่กึ่งสำเร็จรูป QA', 'แพ็ค', 'QA-B02', 0.080, 1),
    ('QA261027-TEA', 'ชาเขียว QA', 'กล่อง', 'QA-C01', 0.250, 1);

  WHILE v_i <= 535 DO
    SET v_status = IF(v_i <= 35, 'Awaiting Confirmation', 'Pending');
    SET v_integration_id = IF(MOD(v_i, 2) = 1, v_amaze_id, v_mirakl_id);
    SET v_channel_id = IF(MOD(v_i, 2) = 1, v_axtra_id, v_makro_id);
    SET v_source_status = IF(MOD(v_i, 2) = 1, IF(v_i <= 35, 'waiting_confirmed', 'confirmed'),
      IF(v_i <= 35, 'QA_UNCONFIRMED', 'QA_CONFIRMED'));
    SET v_order_no = CONCAT('QA261027-', LPAD(v_i, 4, '0'));
    SET v_external_no = CONCAT(IF(MOD(v_i, 2) = 1, 'QA-AMZ-261027-', 'QA-MRK-261027-'), LPAD(v_i, 4, '0'));
    -- Both statuses cycle independently over today and the next 13 calendar days.
    SET v_order_date = TIMESTAMPADD(SECOND, 28800 + MOD(v_i * 613, 43200),
      TIMESTAMPADD(DAY, MOD(IF(v_i <= 35, v_i - 1, v_i - 36), 14), CAST(CURRENT_DATE() AS DATETIME)));
    SET v_import_date = TIMESTAMPADD(MINUTE, 10, v_order_date);
    SET v_line_count = 1 + MOD(v_i - 1, 5);
    INSERT INTO t_orders (order_no, order_status, customer_name, customer_phone, shipping_address,
      total_amount, cod_amount, currency_code, item_count, order_date, warehouse_id, created_date, updated_date)
    VALUES (v_order_no, v_status, CONCAT('ลูกค้าทดสอบ ', LPAD(v_i, 4, '0')), CONCAT('000000', LPAD(v_i, 4, '0')),
      CONCAT(v_i, ' ถนนทดสอบ แขวงทดสอบ เขตทดสอบ กรุงเทพมหานคร 10110 (ข้อมูลจำลอง)'),
      0, 0, 'THB', v_line_count, v_order_date, v_warehouse_id, v_import_date, v_import_date);
    SET v_order_id = LAST_INSERT_ID();
    SET v_line = 1;
    WHILE v_line <= v_line_count DO
      SET v_product_index = MOD(v_i + v_line - 2, 5);
      SELECT product_id INTO v_product_id FROM m_products
      WHERE sku = CONCAT('QA261027-', ELT(v_product_index + 1, 'RICE', 'OIL', 'SAUCE', 'NOODLE', 'TEA'));
      SET v_quantity = IF(MOD(v_i + v_line, 17) = 0, 1.125, 1 + MOD(v_i + v_line, 3));
      SET v_price = ELT(v_product_index + 1, 185.00, 49.50, 32.75, 60.00, 95.25);
      SET v_discount = IF(MOD(v_i + v_line, 7) = 0, 5.00, 0.00);
      INSERT INTO t_order_items (order_id, product_id, external_product_id, sku, product_name, quantity, unit,
        unit_price, discount_amount, line_total, created_date, updated_date)
      SELECT v_order_id, product_id, CONCAT(v_external_no, '-L', v_line), sku, product_name, v_quantity, unit,
        v_price, v_discount, ROUND(v_quantity * v_price - v_discount, 2), v_import_date, v_import_date
      FROM m_products WHERE product_id = v_product_id;
      SET v_line = v_line + 1;
    END WHILE;
    SELECT SUM(oi.line_total), ROUND(SUM(oi.quantity * p.weight_kg), 3) INTO v_total, v_weight
    FROM t_order_items oi JOIN m_products p ON p.product_id = oi.product_id WHERE oi.order_id = v_order_id;
    SET v_cod = IF(v_i > 35 AND MOD(v_i, 4) IN (0, 1), v_total, 0);
    UPDATE t_orders SET total_amount = v_total, cod_amount = v_cod, updated_date = v_import_date WHERE order_id = v_order_id;
    INSERT INTO t_order_sources (order_id, integration_id, source_channel_id, external_order_id, external_order_no,
      external_order_date, source_status_key, source_status_date, source_total_amount, source_currency_code,
      last_api_log_id, last_sync_date, created_date, updated_date)
    VALUES (v_order_id, v_integration_id, v_channel_id, v_external_no, v_external_no, v_order_date,
      v_source_status, v_order_date, v_total, 'THB', NULL, v_import_date, v_import_date, v_import_date);
    INSERT INTO t_order_status_history (order_id, from_status, to_status, remark, changed_date, changed_by)
    VALUES (v_order_id, NULL, v_status,
      'Synthetic provider import QA261027; Mirakl QA_* statuses are unverified test placeholders', v_import_date, NULL);
    IF v_i > 35 THEN
      INSERT INTO t_shipments (order_id, shipment_no, carrier_name, shipping_service, tracking_no, weight_kg,
        cod_amount, shipment_status, created_date, updated_date)
      VALUES (v_order_id, CONCAT('QA-SHP-261027-', LPAD(v_i, 4, '0')), 'QA Mock Carrier', 'Standard',
        CONCAT(IF(MOD(v_i, 2) = 1, 'QA-AMZ-TRACK-', 'QA-MRK-TRACK-'), '261027-', LPAD(v_i, 4, '0')),
        v_weight, v_cod, 'Pending', v_import_date, v_import_date);
    END IF;
    SET v_i = v_i + 1;
  END WHILE;
  SELECT COUNT(*) INTO v_count FROM t_orders WHERE LEFT(order_no, 9) = 'QA261027-';
  IF v_count <> 535 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Unexpected fixture order count; rolling back'; END IF;
  SELECT COUNT(*) INTO v_count FROM t_orders WHERE LEFT(order_no, 9) = 'QA261027-' AND order_status = 'Awaiting Confirmation';
  IF v_count <> 35 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Unexpected fixture Unconfirmed count; rolling back'; END IF;
  SELECT COUNT(*) INTO v_count FROM t_orders WHERE LEFT(order_no, 9) = 'QA261027-' AND order_status = 'Pending';
  IF v_count <> 500 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Unexpected fixture Pending count; rolling back'; END IF;
  COMMIT;
END$$
DELIMITER ;

CALL `qa_seed_imported_orders_20261027`();
DROP PROCEDURE `qa_seed_imported_orders_20261027`;

-- Scoped result summaries; pre-existing application data is additive.
SELECT DATE(order_date) AS order_day, order_status, COUNT(*) AS order_count
FROM t_orders WHERE LEFT(order_no, 9) = 'QA261027-'
GROUP BY DATE(order_date), order_status ORDER BY order_day, order_status;
SELECT i.integration_code, c.source_channel_code, o.order_status, COUNT(*) AS order_count
FROM t_orders o JOIN t_order_sources s ON s.order_id = o.order_id
JOIN m_integrations i ON i.integration_id = s.integration_id JOIN m_source_channels c ON c.source_channel_id = s.source_channel_id
WHERE LEFT(o.order_no, 9) = 'QA261027-'
GROUP BY i.integration_code, c.source_channel_code, o.order_status ORDER BY i.integration_code, o.order_status;
