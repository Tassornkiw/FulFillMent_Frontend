-- Clear only the QA261027 fixture. This script creates no Stored Procedure.
-- First run with FALSE. Change @qa_apply to TRUE and rerun in a separate connection to delete.
USE `fulfillment`;
SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;
SET @qa_apply := FALSE;

DROP TEMPORARY TABLE IF EXISTS tmp_qa_clear_261027_guard;
DROP TEMPORARY TABLE IF EXISTS tmp_qa_clear_261027_lists;
DROP TEMPORARY TABLE IF EXISTS tmp_qa_clear_261027_orders;
DROP TEMPORARY TABLE IF EXISTS tmp_qa_clear_261027_products;
CREATE TEMPORARY TABLE tmp_qa_clear_261027_guard (guard_id TINYINT UNSIGNED PRIMARY KEY) ENGINE=InnoDB;
CREATE TEMPORARY TABLE tmp_qa_clear_261027_orders (order_id BIGINT UNSIGNED PRIMARY KEY) ENGINE=InnoDB;
CREATE TEMPORARY TABLE tmp_qa_clear_261027_lists (pick_list_id BIGINT UNSIGNED PRIMARY KEY) ENGINE=InnoDB;
CREATE TEMPORARY TABLE tmp_qa_clear_261027_products (product_id BIGINT UNSIGNED PRIMARY KEY) ENGINE=InnoDB;

START TRANSACTION;
-- A failed guard deliberately attempts a duplicate key. Configure the SQL client to stop on error.
INSERT INTO tmp_qa_clear_261027_guard VALUES (1);
INSERT INTO tmp_qa_clear_261027_guard
SELECT 1 FROM information_schema.TABLES
WHERE TABLE_SCHEMA = DATABASE() AND ENGINE = 'InnoDB' AND TABLE_NAME IN
  ('t_orders', 't_order_sources', 't_order_items', 't_order_status_history', 't_shipments',
    't_pick_lists', 't_pick_list_orders', 't_pick_list_items', 't_pick_list_revisions',
    't_pick_list_report_state', 'm_products')
HAVING COUNT(*) <> 11;

INSERT INTO tmp_qa_clear_261027_orders
SELECT o.order_id FROM t_orders o WHERE LEFT(o.order_no, 9) = 'QA261027-' FOR UPDATE;
INSERT INTO tmp_qa_clear_261027_guard
SELECT 1 FROM t_orders o JOIN tmp_qa_clear_261027_orders q ON q.order_id = o.order_id
WHERE o.order_no NOT REGEXP '^QA261027-[0-9]{4}$'
  OR CAST(RIGHT(o.order_no, 4) AS UNSIGNED) NOT BETWEEN 1 AND 535
  OR NOT EXISTS (SELECT 1 FROM t_order_status_history h WHERE h.order_id = o.order_id
    AND h.from_status IS NULL
    AND h.remark = 'Synthetic provider import QA261027; Mirakl QA_* statuses are unverified test placeholders')
LIMIT 1;
INSERT INTO tmp_qa_clear_261027_products
SELECT product_id FROM m_products
WHERE sku IN ('QA261027-RICE', 'QA261027-OIL', 'QA261027-SAUCE', 'QA261027-NOODLE', 'QA261027-TEA')
FOR UPDATE;
INSERT INTO tmp_qa_clear_261027_guard
SELECT 1 FROM m_products p WHERE LEFT(p.sku, 9) = 'QA261027-'
  AND p.sku NOT IN ('QA261027-RICE', 'QA261027-OIL', 'QA261027-SAUCE', 'QA261027-NOODLE', 'QA261027-TEA') LIMIT 1;

INSERT INTO tmp_qa_clear_261027_lists
SELECT pl.pick_list_id FROM t_pick_lists pl WHERE EXISTS
  (SELECT 1 FROM t_pick_list_orders plo JOIN tmp_qa_clear_261027_orders q ON q.order_id = plo.order_id
   WHERE plo.pick_list_id = pl.pick_list_id) FOR UPDATE;
INSERT IGNORE INTO tmp_qa_clear_261027_lists
SELECT pl.pick_list_id FROM t_pick_lists pl WHERE EXISTS
  (SELECT 1 FROM t_order_status_history h JOIN tmp_qa_clear_261027_orders q ON q.order_id = h.order_id
   WHERE h.remark = CONCAT('Pick List ', pl.pick_list_no, ' created')) FOR UPDATE;

INSERT INTO tmp_qa_clear_261027_guard
SELECT 1 FROM t_pick_list_orders plo JOIN tmp_qa_clear_261027_lists ql ON ql.pick_list_id = plo.pick_list_id
LEFT JOIN tmp_qa_clear_261027_orders qo ON qo.order_id = plo.order_id WHERE qo.order_id IS NULL LIMIT 1;
INSERT INTO tmp_qa_clear_261027_guard
SELECT 1 FROM t_order_status_history h JOIN t_pick_lists pl ON h.remark = CONCAT('Pick List ', pl.pick_list_no, ' created')
JOIN tmp_qa_clear_261027_lists ql ON ql.pick_list_id = pl.pick_list_id
LEFT JOIN tmp_qa_clear_261027_orders qo ON qo.order_id = h.order_id WHERE qo.order_id IS NULL LIMIT 1;
INSERT INTO tmp_qa_clear_261027_guard
SELECT 1 FROM t_order_items oi JOIN tmp_qa_clear_261027_products qp ON qp.product_id = oi.product_id
LEFT JOIN tmp_qa_clear_261027_orders qo ON qo.order_id = oi.order_id WHERE qo.order_id IS NULL LIMIT 1;
INSERT INTO tmp_qa_clear_261027_guard
SELECT 1 FROM t_pick_list_items pli JOIN tmp_qa_clear_261027_products qp ON qp.product_id = pli.product_id
LEFT JOIN tmp_qa_clear_261027_lists ql ON ql.pick_list_id = pli.pick_list_id WHERE ql.pick_list_id IS NULL LIMIT 1;
INSERT INTO tmp_qa_clear_261027_guard
SELECT 1 FROM t_mutation_operations WHERE state IN ('Running', 'Unknown')
  AND EXISTS (SELECT 1 FROM tmp_qa_clear_261027_orders) LIMIT 1;
INSERT INTO tmp_qa_clear_261027_guard
SELECT 1 FROM t_pick_list_report_state st JOIN tmp_qa_clear_261027_lists ql ON ql.pick_list_id = st.pick_list_id
WHERE st.report_state = 'Generating' LIMIT 1;

SELECT @qa_apply AS apply_changes,
  (SELECT COUNT(*) FROM tmp_qa_clear_261027_orders) AS fixture_orders,
  (SELECT COUNT(*) FROM tmp_qa_clear_261027_lists) AS fixture_pick_lists,
  (SELECT COUNT(*) FROM tmp_qa_clear_261027_products) AS fixture_products;
SELECT 'Pick List' AS document_type, pl.pick_list_no AS document_no, pl.report_storage_path AS file_path
FROM t_pick_lists pl JOIN tmp_qa_clear_261027_lists ql ON ql.pick_list_id = pl.pick_list_id
WHERE NULLIF(pl.report_storage_path, '') IS NOT NULL;
SELECT 'Pick List revision' AS document_type, pl.pick_list_no AS document_no, r.report_storage_path AS file_path
FROM t_pick_list_revisions r JOIN tmp_qa_clear_261027_lists ql ON ql.pick_list_id = r.pick_list_id
JOIN t_pick_lists pl ON pl.pick_list_id = r.pick_list_id WHERE NULLIF(r.report_storage_path, '') IS NOT NULL;
SELECT 'Shipping Label' AS document_type, sh.shipment_no AS document_no, sh.label_url AS file_path
FROM t_shipments sh JOIN tmp_qa_clear_261027_orders qo ON qo.order_id = sh.order_id WHERE NULLIF(sh.label_url, '') IS NOT NULL;

-- Workbench does not recognize key predicates in multi-table DELETE statements under Safe Updates.
-- Keep the setting scoped to this connection and restore it after the delete transaction.
SET @qa_previous_sql_safe_updates := @@SQL_SAFE_UPDATES;
SET SQL_SAFE_UPDATES = 0;
-- Explicit key predicates keep MySQL Workbench Safe Updates enabled.
DELETE st FROM t_pick_list_report_state st JOIN tmp_qa_clear_261027_lists q ON q.pick_list_id = st.pick_list_id
WHERE @qa_apply AND st.pick_list_id > 0;
DELETE r FROM t_pick_list_revisions r JOIN tmp_qa_clear_261027_lists q ON q.pick_list_id = r.pick_list_id
WHERE @qa_apply AND r.pick_list_id > 0;
DELETE pli FROM t_pick_list_items pli JOIN tmp_qa_clear_261027_lists q ON q.pick_list_id = pli.pick_list_id
WHERE @qa_apply AND pli.pick_list_id > 0;
DELETE plo FROM t_pick_list_orders plo JOIN tmp_qa_clear_261027_lists q ON q.pick_list_id = plo.pick_list_id
WHERE @qa_apply AND plo.pick_list_id > 0;
DELETE pl FROM t_pick_lists pl JOIN tmp_qa_clear_261027_lists q ON q.pick_list_id = pl.pick_list_id
WHERE @qa_apply AND pl.pick_list_id > 0;
DELETE h FROM t_order_status_history h JOIN tmp_qa_clear_261027_orders q ON q.order_id = h.order_id
WHERE @qa_apply AND h.order_id > 0;
DELETE sh FROM t_shipments sh JOIN tmp_qa_clear_261027_orders q ON q.order_id = sh.order_id
WHERE @qa_apply AND sh.order_id > 0;
DELETE oi FROM t_order_items oi JOIN tmp_qa_clear_261027_orders q ON q.order_id = oi.order_id
WHERE @qa_apply AND oi.order_id > 0;
DELETE s FROM t_order_sources s JOIN tmp_qa_clear_261027_orders q ON q.order_id = s.order_id
WHERE @qa_apply AND s.order_id > 0;
DELETE o FROM t_orders o JOIN tmp_qa_clear_261027_orders q ON q.order_id = o.order_id
WHERE @qa_apply AND o.order_id > 0;
DELETE p FROM m_products p JOIN tmp_qa_clear_261027_products q ON q.product_id = p.product_id
WHERE @qa_apply AND p.product_id > 0;
COMMIT;
SET SQL_SAFE_UPDATES = @qa_previous_sql_safe_updates;

SELECT IF(@qa_apply, 'CLEARED', 'PREVIEW ONLY') AS result,
  (SELECT COUNT(*) FROM t_orders WHERE LEFT(order_no, 9) = 'QA261027-') AS fixture_orders_remaining,
  (SELECT COUNT(*) FROM m_products WHERE LEFT(sku, 9) = 'QA261027-') AS fixture_products_remaining,
  (SELECT COUNT(*) FROM t_order_sources
    WHERE LEFT(external_order_id, 14) IN ('QA-AMZ-261027-', 'QA-MRK-261027-')) AS fixture_sources_remaining;
DROP TEMPORARY TABLE tmp_qa_clear_261027_guard;
DROP TEMPORARY TABLE tmp_qa_clear_261027_lists;
DROP TEMPORARY TABLE tmp_qa_clear_261027_orders;
DROP TEMPORARY TABLE tmp_qa_clear_261027_products;
