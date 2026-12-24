import { useEffect, useState } from 'react';
import { ensureAmazeWaybills, getPickListPdf, getShippingLabelPdfs, printShippingLabels } from '../api/reports';
import { openPdfPrintDialog } from '../../../utils/printPdf';
import { logger } from '../../../utils/logger';

const WAYBILL_CHUNK_SIZE = 5;

export function needsAmazeWaybill(order) {
  const channel = String(order?.channel || '');
  if (!/amaze|axtra/i.test(channel)) return false;
  const trackingList = Array.isArray(order?.trackingNumbers)
    ? order.trackingNumbers.filter(value => String(value || '').trim().length > 0)
    : [];
  return trackingList.length === 0;
}

function formatWaybillFailureMessage(failedItems, createdCount) {
  const preview = failedItems
    .slice(0, 3)
    .map(item => `${item.sourceOrderNo || item.orderId}${item.error ? ` (${item.error})` : ''}`)
    .join(', ');
  const more = failedItems.length > 3 ? ` และอีก ${failedItems.length - 3} รายการ` : '';
  const prefix = createdCount > 0 ? `สร้าง Waybill สำเร็จ ${createdCount} รายการ แต่ไม่สำเร็จ ${failedItems.length} รายการ` : `สร้าง Waybill ไม่สำเร็จ ${failedItems.length} รายการ`;
  return `${prefix}: ${preview}${more} กรุณาติ๊กรายการที่มีปัญหาออกแล้วกดซ้ำ`;
}

export function useOrderReports({
  selectedOrders, selectedPickingGroups, clearSelection, refresh, setPickingActionError,
  mutationBlocked = false, shippingLabelLimit = 50,
}) {
  const [isPickListOpen, setIsPickListOpen] = useState(false);
  const [lastPickListNo, setLastPickListNo] = useState('');
  const [isReprinting, setIsReprinting] = useState(false);
  const [isReprintingShippingLabel, setIsReprintingShippingLabel] = useState(false);
  const [isPickListReprintConfirmOpen, setIsPickListReprintConfirmOpen] = useState(false);
  const [isShippingLabelReprintConfirmOpen, setIsShippingLabelReprintConfirmOpen] = useState(false);
  const [isPrintingLabels, setIsPrintingLabels] = useState(false);
  const [shippingLabelProgress, setShippingLabelProgress] = useState('');
  const [isShippingPrintConfirmOpen, setIsShippingPrintConfirmOpen] = useState(false);
  const [documentMessage, setDocumentMessage] = useState('');
  const [documentError, setDocumentError] = useState('');

  useEffect(() => {
    if (!lastPickListNo) return undefined;

    const dismissTimer = window.setTimeout(() => {
      setLastPickListNo('');
    }, 5_000);

    return () => window.clearTimeout(dismissTimer);
  }, [lastPickListNo]);

  useEffect(() => {
    if (!documentMessage) return undefined;
    const dismissTimer = window.setTimeout(() => setDocumentMessage(''), 5_000);
    return () => window.clearTimeout(dismissTimer);
  }, [documentMessage]);

  const reprintSelectedPickList = async () => {
    if (isReprinting || selectedPickingGroups.length !== 1) return;

    const pickListNo = selectedPickingGroups[0].pickListNo;
    const orderIds = selectedPickingGroups[0].orders.map(order => order.orderId);
    if (!pickListNo || pickListNo === 'ไม่พบเลข Pick List') {
      logger.warn('pick_list.reprint_unavailable', { reason: 'missing_pick_list_number', orderIds });
      setPickingActionError('ไม่พบเลข Pick List สำหรับเอกสารที่เลือก');
      return;
    }

    setIsReprinting(true);
    setPickingActionError('');

    let documentLoaded = false;
    try {
      const pdf = await getPickListPdf(pickListNo);
      documentLoaded = true;
      openPdfPrintDialog(pdf, {
        title: 'Reprint Pick List ' + pickListNo,
        onError: printError => {
          logger.error('pick_list.print_failed', printError, { orderIds, pickListNo });
          setPickingActionError('ไม่สามารถเปิดหน้าต่างพิมพ์ Pick List ได้');
        }
      });
      logger.info('pick_list.reprint_ready', { selectedGroupCount: selectedPickingGroups.length, orderIds, pickListNo });
    } catch (requestError) {
      logger.error(documentLoaded ? 'pick_list.print_setup_failed' : 'pick_list.reprint_failed', requestError, { orderIds, pickListNo });
      setPickingActionError(requestError.message || 'ไม่สามารถพิมพ์ Pick List ซ้ำได้');
    } finally {
      setIsReprinting(false);
    }
  };

  const printSelectedShippingLabels = async () => {
    if (isPrintingLabels || mutationBlocked || selectedOrders.length === 0) return;
    if (selectedOrders.length > shippingLabelLimit) {
      setPickingActionError(`กรุณาเลือกไม่เกิน ${shippingLabelLimit} Orders`);
      return;
    }
    const orderIds = selectedOrders.map(order => order.orderId);

    setIsPrintingLabels(true);
    setShippingLabelProgress('');
    setPickingActionError('');
    setDocumentError('');
    let generated = false;
    try {
      const missingAmazeOrderIds = selectedOrders.filter(needsAmazeWaybill).map(order => order.orderId);
      if (missingAmazeOrderIds.length > 0) {
        let processed = 0;
        let createdTotal = 0;
        const failedItems = [];
        for (let offset = 0; offset < missingAmazeOrderIds.length; offset += WAYBILL_CHUNK_SIZE) {
          const chunk = missingAmazeOrderIds.slice(offset, offset + WAYBILL_CHUNK_SIZE);
          setShippingLabelProgress(`กำลังสร้าง Waybill จาก Amaze (${Math.min(processed + chunk.length, missingAmazeOrderIds.length)}/${missingAmazeOrderIds.length})...`);
          const waybillResult = await ensureAmazeWaybills(chunk);
          processed += chunk.length;
          createdTotal += waybillResult.createdCount;
          for (const item of waybillResult.results) {
            if (item.status === 'Failed') failedItems.push(item);
          }
        }
        if (failedItems.length > 0) {
          logger.warn('shipping_label.waybill_partial_failure', { createdTotal, failedCount: failedItems.length, failedOrderIds: failedItems.map(item => item.orderId) });
          if (createdTotal > 0) refresh();
          setPickingActionError(formatWaybillFailureMessage(failedItems, createdTotal));
          return;
        }
        setShippingLabelProgress('สร้าง Waybill สำเร็จ กำลังสร้างใบปะหน้า PDF...');
      }

      const { pdf } = await printShippingLabels(orderIds);
      generated = true;
      logger.info('shipping_label.generation_succeeded', { orderCount: selectedOrders.length, orderIds });
      setIsShippingPrintConfirmOpen(false);
      clearSelection();
      setDocumentMessage(`สร้าง Shipping Label สำหรับ ${orderIds.length} รายการสำเร็จ กำลังเปิดหน้าต่างพิมพ์`);
      refresh();
      openPdfPrintDialog(pdf, {
        title: 'Print Shipping Labels',
        onError: printError => {
          logger.error('shipping_label.print_failed', printError, { orderIds });
          setDocumentError('สร้าง Shipping Label สำเร็จแล้ว แต่เปิดหน้าต่างพิมพ์ไม่ได้ กรุณาไปที่ Shipping แล้วเลือก Reprint Shipping Label');
        }
      });
    } catch (requestError) {
      logger.error(generated ? 'shipping_label.print_setup_failed' : 'shipping_label.generation_failed', requestError, { orderCount: selectedOrders.length, orderIds });
      if (generated) setDocumentError('สร้าง Shipping Label สำเร็จแล้ว แต่เปิดหน้าต่างพิมพ์ไม่ได้ กรุณาไปที่ Shipping แล้วเลือก Reprint Shipping Label');
      else {
        setPickingActionError(requestError.outcomeUnknown ? 'กำลังตรวจสอบผลการสร้าง Shipping Label กรุณาปิดหน้าต่างนี้เพื่อตรวจผลเดิม' : requestError.message || 'ไม่สามารถพิมพ์ Shipping Label ได้');
        if (requestError.outcomeUnknown) setIsShippingPrintConfirmOpen(false);
      }
    } finally {
      setShippingLabelProgress('');
      setIsPrintingLabels(false);
    }
  };

  const reprintSelectedShippingLabel = async () => {
    if (isReprintingShippingLabel || selectedOrders.length === 0) return;
    if (selectedOrders.length > shippingLabelLimit) {
      setPickingActionError(`กรุณาเลือกไม่เกิน ${shippingLabelLimit} Orders สำหรับ Reprint Shipping Label`);
      return;
    }

    setIsReprintingShippingLabel(true);
    setPickingActionError('');
    let documentLoaded = false;
    try {
      const orderIds = selectedOrders.map(order => order.orderId);
      const pdf = await getShippingLabelPdfs(orderIds);
      documentLoaded = true;
      openPdfPrintDialog(pdf, {
        title: orderIds.length === 1 ? `Reprint Shipping Label ${selectedOrders[0].sourceOrderNo || '—'}` : `Reprint ${orderIds.length} Shipping Labels`,
        onError: printError => {
          logger.error('shipping_label.print_failed', printError, { orderIds });
          setPickingActionError('ไม่สามารถเปิดหน้าต่างพิมพ์ Shipping Label ได้');
        }
      });
      logger.info('shipping_label.reprint_ready', { orderIds });
    } catch (requestError) {
      logger.error(documentLoaded ? 'shipping_label.print_setup_failed' : 'shipping_label.reprint_failed', requestError, { orderIds: selectedOrders.map(order => order.orderId) });
      setPickingActionError(requestError.message || 'ไม่สามารถพิมพ์ Shipping Label ซ้ำได้');
    } finally {
      setIsReprintingShippingLabel(false);
    }
  };

  const printRevisedPickList = async (cancellationResult, { onError, onOpened }) => {
    if (!cancellationResult?.pickListNo || isReprinting) return;
    setIsReprinting(true);
    onError('');
    let documentLoaded = false;
    try {
      const pdf = await getPickListPdf(cancellationResult.pickListNo);
      documentLoaded = true;
      openPdfPrintDialog(pdf, {
        title: `Revised Pick List ${cancellationResult.pickListNo}`,
        onError: printError => {
          logger.error('pick_list.print_failed', printError, {
            orderIds: cancellationResult.orderId ? [cancellationResult.orderId] : [],
            pickListNo: cancellationResult.pickListNo,
          });
          onError('ไม่สามารถเปิดหน้าต่างพิมพ์ Pick List ได้');
        },
        onOpened,
      });
      logger.info('pick_list.revised_reprint_ready', { orderIds: cancellationResult.orderId ? [cancellationResult.orderId] : [], pickListNo: cancellationResult.pickListNo });
    } catch (requestError) {
      logger.error(documentLoaded ? 'pick_list.print_setup_failed' : 'pick_list.revised_reprint_failed', requestError, { orderIds: cancellationResult.orderId ? [cancellationResult.orderId] : [], pickListNo: cancellationResult.pickListNo });
      onError(requestError.message || 'ไม่สามารถพิมพ์ Pick List ฉบับแก้ไขได้');
    } finally {
      setIsReprinting(false);
    }
  };

  const handlePickListRecoveryClose = pickListNo => {
    setDocumentError(`สร้าง ${pickListNo} แล้ว แต่ PDF ยังไม่พร้อม กรุณาไปที่ Picking แล้วเลือก Reprint Pick List`);
    clearSelection();
    refresh();
  };

  const handlePickListGenerated = pickListNo => {
    setDocumentError('');
    setLastPickListNo(pickListNo || '');
    setIsPickListOpen(false);
    clearSelection();
    refresh();
  };

  return {
    isPickListOpen, setIsPickListOpen, lastPickListNo, documentMessage, documentError, setDocumentError,
    isReprinting, isReprintingShippingLabel, isPrintingLabels, shippingLabelProgress,
    isPickListReprintConfirmOpen, setIsPickListReprintConfirmOpen,
    isShippingLabelReprintConfirmOpen, setIsShippingLabelReprintConfirmOpen,
    isShippingPrintConfirmOpen, setIsShippingPrintConfirmOpen,
    reprintSelectedPickList, printSelectedShippingLabels, reprintSelectedShippingLabel,
    printRevisedPickList, handlePickListRecoveryClose, handlePickListGenerated,
  };
}
