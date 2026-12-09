-- Read-only checks for 20261027_imported_orders_535.sql. Run before UI mutations.
USE `fulfillment`;
SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Read the actual fixture range so verification remains valid after midnight.
SET @qa_fixture_start_date := (
  SELECT MIN(DATE(order_date)) FROM t_orders WHERE LEFT(order_no, 9) = 'QA261027-'
);
SET @qa_fixture_end_date := DATE_ADD(@qa_fixture_start_date, INTERVAL 13 DAY);

SELECT COUNT(*) AS total_expected_535,
  SUM(order_status = 'Awaiting Confirmation') AS unconfirmed_expected_35,
  SUM(order_status = 'Pending') AS pending_expected_500,
  @qa_fixture_start_date AS fixture_start_date, @qa_fixture_end_date AS fixture_end_date,
  MIN(order_date) AS first_order_date, MAX(order_date) AS last_order_date,
  SUM(DATE(order_date) < @qa_fixture_start_date OR DATE(order_date) > @qa_fixture_end_date) AS outside_date_range_expected_0
FROM t_orders WHERE LEFT(order_no, 9) = 'QA261027-';

-- Distribution: Unconfirmed is 3 on seven days and 2 on seven days; Pending is 35/36 daily.
SELECT DATE(order_date) AS order_day, SUM(order_status = 'Awaiting Confirmation') AS unconfirmed,
  SUM(order_status = 'Pending') AS pending, COUNT(*) AS total
FROM t_orders WHERE LEFT(order_no, 9) = 'QA261027-'
GROUP BY DATE(order_date) ORDER BY order_day;

-- Amaze: 18 Unconfirmed / 250 Pending; Mirakl: 17 Unconfirmed / 250 Pending.
SELECT i.integration_code, c.source_channel_code, s.source_status_key, o.order_status, COUNT(*) AS orders
FROM t_orders o JOIN t_order_sources s ON s.order_id = o.order_id
JOIN m_integrations i ON i.integration_id = s.integration_id JOIN m_source_channels c ON c.source_channel_id = s.source_channel_id
WHERE LEFT(o.order_no, 9) = 'QA261027-'
GROUP BY i.integration_code, c.source_channel_code, s.source_status_key, o.order_status
ORDER BY i.integration_code, o.order_status;

-- Every bad_* result must be zero.
SELECT
  SUM(o.item_count <> (SELECT COUNT(*) FROM t_order_items oi WHERE oi.order_id = o.order_id)) AS bad_item_counts,
  SUM(o.total_amount <> COALESCE((SELECT SUM(oi.line_total) FROM t_order_items oi WHERE oi.order_id = o.order_id), -1)) AS bad_totals,
  SUM((SELECT COUNT(*) FROM t_order_sources s WHERE s.order_id = o.order_id) <> 1) AS bad_source_counts,
  SUM((SELECT COUNT(*) FROM t_order_status_history h WHERE h.order_id = o.order_id
    AND h.from_status IS NULL AND h.to_status = o.order_status) <> 1) AS bad_initial_history,
  SUM((SELECT COUNT(*) FROM t_shipments sh WHERE sh.order_id = o.order_id) <> IF(o.order_status = 'Pending', 1, 0)) AS bad_shipment_counts
FROM t_orders o WHERE LEFT(o.order_no, 9) = 'QA261027-';

SELECT COUNT(*) AS item_lines_expected_1605, SUM(oi.quantity <> FLOOR(oi.quantity)) AS fractional_quantity_lines,
  SUM(oi.discount_amount > 0) AS discounted_lines,
  SUM(oi.line_total <> ROUND(oi.quantity * oi.unit_price - oi.discount_amount, 2)) AS bad_line_totals_expected_0
FROM t_order_items oi JOIN t_orders o ON o.order_id = oi.order_id WHERE LEFT(o.order_no, 9) = 'QA261027-';

SELECT COUNT(*) AS shipment_count_expected_500, SUM(NULLIF(TRIM(sh.tracking_no), '') IS NOT NULL) AS tracking_count_expected_500,
  SUM(sh.label_pdf IS NOT NULL OR sh.label_generated_date IS NOT NULL) AS labels_expected_0,
  SUM(sh.cod_amount <> o.cod_amount) AS bad_cod_expected_0
FROM t_shipments sh JOIN t_orders o ON o.order_id = sh.order_id WHERE LEFT(o.order_no, 9) = 'QA261027-';

-- Expected tab counts: All=535, Unconfirmed=35, Pending=500; first Pending page returns 50 rows.
CALL sp_get_orders_paged('QA261027-', @qa_fixture_start_date, @qa_fixture_end_date, NULL, FALSE, 'Pending', 'date', 'asc', 1, 50);
