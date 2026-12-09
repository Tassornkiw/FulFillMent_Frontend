-- Clear ONLY the QA261010 fixture and its exclusively owned Pick Lists.
-- Preserves other orders, masters, API logs, mutation ledgers and number sequences.
-- Physical PDF files remain on disk; SQL cannot remove them.
-- Use a dedicated connection with no open transaction, after stopping test activity.
-- Stop on the first error. Change USE explicitly for a separate test schema.
USE `fulfillment`;
SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

DROP PROCEDURE IF EXISTS `qa_clear_imported_orders_20261010`;
DELIMITER $$
CREATE PROCEDURE `qa_clear_imported_orders_20261010`(IN p_apply BOOLEAN)
SQL SECURITY INVOKER
clear_fixture: BEGIN
  DECLARE v_count INT DEFAULT 0;
  DECLARE v_orders INT DEFAULT 0;
  DECLARE v_products INT DEFAULT 0;
  DECLARE v_lists INT DEFAULT 0;
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    DROP TEMPORARY TABLE IF EXISTS tmp_qa_clear_lists;
    DROP TEMPORARY TABLE IF EXISTS tmp_qa_clear_orders;
    DROP TEMPORARY TABLE IF EXISTS tmp_qa_clear_products;
    RESIGNAL;
  END;

  DROP TEMPORARY TABLE IF EXISTS tmp_qa_clear_lists;
  DROP TEMPORARY TABLE IF EXISTS tmp_qa_clear_orders;
  DROP TEMPORARY TABLE IF EXISTS tmp_qa_clear_products;
  CREATE TEMPORARY TABLE tmp_qa_clear_orders (order_id BIGINT UNSIGNED PRIMARY KEY) ENGINE=InnoDB;
  CREATE TEMPORARY TABLE tmp_qa_clear_lists (pick_list_id BIGINT UNSIGNED PRIMARY KEY) ENGINE=InnoDB;
  CREATE TEMPORARY TABLE tmp_qa_clear_products (product_id BIGINT UNSIGNED PRIMARY KEY) ENGINE=InnoDB;

  START TRANSACTION;
  SELECT COUNT(*) INTO v_count FROM information_schema.TABLES
  WHERE TABLE_SCHEMA = DATABASE() AND ENGINE = 'InnoDB' AND TABLE_NAME IN
    ('t_orders', 't_order_sources', 't_order_items', 't_order_status_history', 't_shipments',
      't_pick_lists', 't_pick_list_orders', 't_pick_list_items', 't_pick_list_revisions',
      't_pick_list_report_state', 'm_products');
  IF v_count <> 11 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Clear requires the current schema and 11 InnoDB destination tables';
  END IF;

  -- Lock and identify the exact orders created by the companion seed.
  INSERT INTO tmp_qa_clear_orders
  SELECT o.order_id FROM t_orders o
  WHERE LEFT(o.order_no, 9) = 'QA261010-'
  FOR UPDATE;
  IF EXISTS (SELECT 1 FROM t_orders o JOIN tmp_qa_clear_orders q ON q.order_id = o.order_id
    WHERE o.order_no NOT REGEXP '^QA261010-[0-9]{4}$'
      OR CAST(RIGHT(o.order_no, 4) AS UNSIGNED) NOT BETWEEN 1 AND 385
      OR NOT EXISTS (SELECT 1 FROM t_order_status_history h
        WHERE h.order_id = o.order_id AND h.from_status IS NULL
          AND h.remark = 'Synthetic provider import QA261010; Mirakl QA_* statuses are unverified test placeholders')) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Unrecognized order uses the fixture prefix; nothing deleted';
  END IF;

  INSERT INTO tmp_qa_clear_products
  SELECT product_id FROM m_products
  WHERE sku IN ('QA261010-RICE', 'QA261010-OIL', 'QA261010-SAUCE', 'QA261010-NOODLE', 'QA261010-TEA')
  FOR UPDATE;
  IF EXISTS (SELECT 1 FROM m_products p WHERE LEFT(p.sku, 9) = 'QA261010-'
    AND p.sku NOT IN ('QA261010-RICE', 'QA261010-OIL', 'QA261010-SAUCE', 'QA261010-NOODLE', 'QA261010-TEA')) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Unrecognized product uses the fixture prefix; nothing deleted';
  END IF;

  -- History also identifies lists whose last member was moved back or cancelled.
  INSERT INTO tmp_qa_clear_lists
  SELECT pl.pick_list_id FROM t_pick_lists pl
  WHERE EXISTS (SELECT 1 FROM t_pick_list_orders plo JOIN tmp_qa_clear_orders q ON q.order_id = plo.order_id
      WHERE plo.pick_list_id = pl.pick_list_id)
  FOR UPDATE;
  INSERT IGNORE INTO tmp_qa_clear_lists
  SELECT pl.pick_list_id FROM t_pick_lists pl
  WHERE EXISTS (SELECT 1 FROM t_order_status_history h JOIN tmp_qa_clear_orders q ON q.order_id = h.order_id
      WHERE h.remark = CONCAT('Pick List ', pl.pick_list_no, ' created'))
  FOR UPDATE;

  -- Refuse both currently mixed lists and lists with historical nonfixture members.
  IF EXISTS (SELECT 1 FROM t_pick_list_orders plo JOIN tmp_qa_clear_lists ql ON ql.pick_list_id = plo.pick_list_id
    LEFT JOIN tmp_qa_clear_orders qo ON qo.order_id = plo.order_id WHERE qo.order_id IS NULL) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Fixture shares a Pick List with other orders; nothing deleted';
  END IF;
  IF EXISTS (SELECT 1 FROM t_order_status_history h
      JOIN t_pick_lists pl ON h.remark = CONCAT('Pick List ', pl.pick_list_no, ' created')
      JOIN tmp_qa_clear_lists ql ON ql.pick_list_id = pl.pick_list_id
      LEFT JOIN tmp_qa_clear_orders qo ON qo.order_id = h.order_id WHERE qo.order_id IS NULL) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Fixture shares a Pick List with other orders; nothing deleted';
  END IF;
  IF EXISTS (SELECT 1 FROM t_order_items oi JOIN tmp_qa_clear_products qp ON qp.product_id = oi.product_id
      LEFT JOIN tmp_qa_clear_orders qo ON qo.order_id = oi.order_id WHERE qo.order_id IS NULL) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Fixture products are used by other orders or lists; nothing deleted';
  END IF;
  IF EXISTS (SELECT 1 FROM t_pick_list_items pli JOIN tmp_qa_clear_products qp ON qp.product_id = pli.product_id
      LEFT JOIN tmp_qa_clear_lists ql ON ql.pick_list_id = pli.pick_list_id WHERE ql.pick_list_id IS NULL) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Fixture products are used by other orders or lists; nothing deleted';
  END IF;

  SELECT COUNT(*) INTO v_orders FROM tmp_qa_clear_orders;
  SELECT COUNT(*) INTO v_lists FROM tmp_qa_clear_lists;
  SELECT COUNT(*) INTO v_products FROM tmp_qa_clear_products;
  IF v_orders + v_lists + v_products > 0 THEN
    -- The ledger stores a request hash rather than searchable order arguments.
    -- It cannot safely distinguish unrelated uncertain commands; preserve every row.
    IF EXISTS (SELECT 1 FROM t_mutation_operations WHERE state IN ('Running', 'Unknown')) THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Resolve Running/Unknown operations before clearing; ledger preserved';
    END IF;
    IF EXISTS (SELECT 1 FROM t_pick_list_report_state st JOIN tmp_qa_clear_lists ql ON ql.pick_list_id = st.pick_list_id
      WHERE st.report_state = 'Generating') THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Fixture report generation is active; nothing deleted';
    END IF;
  END IF;

  -- Output file references for review; no disk files are removed by this SQL.
  SELECT 'Pick List' AS document_type, pl.pick_list_no AS document_no, pl.report_storage_path AS file_path
  FROM t_pick_lists pl JOIN tmp_qa_clear_lists ql ON ql.pick_list_id = pl.pick_list_id
  WHERE NULLIF(pl.report_storage_path, '') IS NOT NULL;
  SELECT 'Pick List revision', pl.pick_list_no, r.report_storage_path
  FROM t_pick_list_revisions r JOIN tmp_qa_clear_lists ql ON ql.pick_list_id = r.pick_list_id
  JOIN t_pick_lists pl ON pl.pick_list_id = r.pick_list_id
  WHERE NULLIF(r.report_storage_path, '') IS NOT NULL;
  SELECT 'Shipping Label', sh.shipment_no, sh.label_url
  FROM t_shipments sh JOIN tmp_qa_clear_orders qo ON qo.order_id = sh.order_id
  WHERE NULLIF(sh.label_url, '') IS NOT NULL;

  IF COALESCE(p_apply, FALSE) THEN
    DELETE st FROM t_pick_list_report_state st JOIN tmp_qa_clear_lists q ON q.pick_list_id = st.pick_list_id;
    DELETE r FROM t_pick_list_revisions r JOIN tmp_qa_clear_lists q ON q.pick_list_id = r.pick_list_id;
    DELETE pli FROM t_pick_list_items pli JOIN tmp_qa_clear_lists q ON q.pick_list_id = pli.pick_list_id;
    DELETE plo FROM t_pick_list_orders plo JOIN tmp_qa_clear_lists q ON q.pick_list_id = plo.pick_list_id;
    DELETE pl FROM t_pick_lists pl JOIN tmp_qa_clear_lists q ON q.pick_list_id = pl.pick_list_id;
    DELETE h FROM t_order_status_history h JOIN tmp_qa_clear_orders q ON q.order_id = h.order_id;
    DELETE sh FROM t_shipments sh JOIN tmp_qa_clear_orders q ON q.order_id = sh.order_id;
    DELETE oi FROM t_order_items oi JOIN tmp_qa_clear_orders q ON q.order_id = oi.order_id;
    DELETE s FROM t_order_sources s JOIN tmp_qa_clear_orders q ON q.order_id = s.order_id;
    DELETE o FROM t_orders o JOIN tmp_qa_clear_orders q ON q.order_id = o.order_id;
    DELETE p FROM m_products p JOIN tmp_qa_clear_products q ON q.product_id = p.product_id;
    COMMIT;
  ELSE
    ROLLBACK;
  END IF;
  DROP TEMPORARY TABLE tmp_qa_clear_lists;
  DROP TEMPORARY TABLE tmp_qa_clear_orders;
  DROP TEMPORARY TABLE tmp_qa_clear_products;
  SELECT IF(COALESCE(p_apply, FALSE), 'CLEARED', 'PREVIEW ONLY') AS result,
    v_orders AS fixture_orders, v_lists AS fixture_pick_lists, v_products AS fixture_products;
END$$
DELIMITER ;

-- TRUE clears data; replace with FALSE to preview the same checks/counts.
CALL `qa_clear_imported_orders_20261010`(TRUE);
DROP PROCEDURE `qa_clear_imported_orders_20261010`;

-- After successful clearing all three counts should be 0; reseeding is possible.
SELECT (SELECT COUNT(*) FROM t_orders WHERE LEFT(order_no, 9) = 'QA261010-') AS fixture_orders_remaining,
  (SELECT COUNT(*) FROM m_products WHERE LEFT(sku, 9) = 'QA261010-') AS fixture_products_remaining,
  (SELECT COUNT(*) FROM t_order_sources WHERE LEFT(external_order_id, 14) IN ('QA-AMZ-261010-', 'QA-MRK-261010-')) AS fixture_sources_remaining;
