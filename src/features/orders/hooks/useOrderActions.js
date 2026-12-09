import { useEffect, useState } from 'react';
import { cancelOrder, completeOrders, moveOrderBackToPending } from '../api/orders';
import { logger } from '../../../utils/logger';

export function useOrderActions({
  selectedOrders, setSelectedOrderIds, refresh, setActionMenu, setPickingActionError, isReprinting, mutationBlocked = false,
}) {
  const [isCompleteConfirmOpen, setIsCompleteConfirmOpen] = useState(false);
  const [isCompletingOrders, setIsCompletingOrders] = useState(false);
  const [completionMessage, setCompletionMessage] = useState('');
  const [cancellingOrder, setCancellingOrder] = useState(null);
  const [orderActionMode, setOrderActionMode] = useState('cancel');
  const [cancellationRemark, setCancellationRemark] = useState('');
  const [cancellationError, setCancellationError] = useState('');
  const [isCancellingOrder, setIsCancellingOrder] = useState(false);
  const [cancellationResult, setCancellationResult] = useState(null);

  useEffect(() => {
    if (!completionMessage) return undefined;
    const dismissTimer = window.setTimeout(() => setCompletionMessage(''), 5_000);
    return () => window.clearTimeout(dismissTimer);
  }, [completionMessage]);

  const confirmCompleteOrders = async () => {
    if (isCompletingOrders || mutationBlocked || selectedOrders.length === 0) return;
    const orderIds = selectedOrders.map(order => order.orderId);

    setIsCompletingOrders(true);
    setPickingActionError('');
    try {
      const result = await completeOrders(orderIds);
      const completedCount = result.completedCount;
      logger.info('orders.completion_succeeded', { completedCount, orderIds });
      setCompletionMessage(`${completedCount} ${completedCount === 1 ? 'order' : 'orders'} marked as completed`);
      setIsCompleteConfirmOpen(false);
      setSelectedOrderIds(new Set());
      refresh();
    } catch (requestError) {
      logger.error('orders.completion_failed', requestError, { orderCount: selectedOrders.length, orderIds });
      setPickingActionError(requestError.message || 'ไม่สามารถเปลี่ยนสถานะ Order เป็น Completed ได้');
      if (requestError.code !== 'session_absolute_expired') setIsCompleteConfirmOpen(false);
    } finally {
      setIsCompletingOrders(false);
    }
  };

  const openOrderAction = (order, mode) => {
    setOrderActionMode(mode);
    setCancellingOrder(order);
    setCancellationRemark('');
    setCancellationError('');
    setCancellationResult(null);
    setActionMenu(null);
  };

  const openCancelOrder = order => openOrderAction(order, 'cancel');
  const openMoveBackToPending = order => openOrderAction(order, 'move-back');

  const resetCancellation = () => {
    setCancellingOrder(null);
    setCancellationRemark('');
    setCancellationError('');
    setCancellationResult(null);
  };

  const closeCancelOrder = () => {
    // The result dialog also owns the revised report action; keep it open while that PDF loads.
    if (isCancellingOrder || isReprinting) return;
    resetCancellation();
  };

  const confirmCancelOrder = async () => {
    if (!cancellingOrder || isCancellingOrder || mutationBlocked) return;
    const remark = cancellationRemark.trim();
    if (remark.length < 3 || cancellationRemark.length > 100) {
      setCancellationError('กรุณาระบุเหตุผล 3–100 ตัวอักษร');
      return;
    }
    setIsCancellingOrder(true);
    setCancellationError('');
    try {
      const result = orderActionMode === 'move-back'
        ? await moveOrderBackToPending(cancellingOrder.orderId, remark)
        : await cancelOrder(cancellingOrder.orderId, remark);
      logger.info(orderActionMode === 'move-back' ? 'orders.move_back_succeeded' : 'orders.cancellation_succeeded', { orderIds: [cancellingOrder.orderId], revisedPickListAvailable: Boolean(result?.pickListNo) });
      setCancellationResult(result);
      setSelectedOrderIds(previous => {
        const next = new Set(previous);
        next.delete(cancellingOrder.orderId);
        return next;
      });
      refresh();
    } catch (requestError) {
      logger.error(orderActionMode === 'move-back' ? 'orders.move_back_failed' : 'orders.cancellation_failed', requestError, { orderIds: [cancellingOrder.orderId] });
      setCancellationError(requestError.message || (orderActionMode === 'move-back' ? 'ไม่สามารถย้าย Order กลับ Pending ได้' : 'ไม่สามารถยกเลิก Order ได้'));
      if (requestError.outcomeUnknown) resetCancellation();
    } finally {
      setIsCancellingOrder(false);
    }
  };

  return {
    isCompleteConfirmOpen, setIsCompleteConfirmOpen, isCompletingOrders, completionMessage,
    cancellingOrder, orderActionMode, cancellationRemark, setCancellationRemark,
    cancellationError, setCancellationError, isCancellingOrder, cancellationResult,
    confirmCompleteOrders, openCancelOrder, openMoveBackToPending, closeCancelOrder,
    confirmCancelOrder, resetCancellation,
  };
}
