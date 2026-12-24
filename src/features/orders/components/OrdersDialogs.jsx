import PickListReprintConfirmModal from './PickListReprintConfirmModal';
import ShippingLabelReprintConfirmModal from './ShippingLabelReprintConfirmModal';
import ShippingLabelConfirmModal from './ShippingLabelConfirmModal';
import CompleteOrdersConfirmModal from './CompleteOrdersConfirmModal';
import OrderStatusActionModal from './OrderStatusActionModal';
import PickListModal from './PickListModal';
import OrderDetailModal from './OrderDetailModal';

export default function OrdersDialogs({ selection, reports, actions, details, mutationBlocked, pickingActionError, onPrintRevised }) {
  const { orders: selectedOrders, pickLists: selectedPickingGroups, shippingSelectionTooLarge } = selection;
  const {
    isPickListOpen, setIsPickListOpen, setDocumentError, isReprinting, isReprintingShippingLabel, isPrintingLabels, shippingLabelProgress,
    isPickListReprintConfirmOpen, setIsPickListReprintConfirmOpen,
    isShippingLabelReprintConfirmOpen, setIsShippingLabelReprintConfirmOpen,
    isShippingPrintConfirmOpen, setIsShippingPrintConfirmOpen,
    reprintSelectedPickList, printSelectedShippingLabels, reprintSelectedShippingLabel,
    handlePickListRecoveryClose, handlePickListGenerated,
  } = reports;
  const {
    isCompleteConfirmOpen, setIsCompleteConfirmOpen, isCompletingOrders,
    cancellingOrder, orderActionMode, cancellationRemark, setCancellationRemark,
    cancellationError, setCancellationError, isCancellingOrder, cancellationResult,
    confirmCompleteOrders, closeCancelOrder, confirmCancelOrder,
  } = actions;
  const viewingOrder = details.order;
  const printRevisedPickList = onPrintRevised;
  return <>
      {isPickListOpen && selectedOrders.length > 0 && (
        <PickListModal
          orders={selectedOrders}
          onClose={() => setIsPickListOpen(false)}
          onPrintError={setDocumentError}
          onRecoveryClose={handlePickListRecoveryClose}
          onGenerated={handlePickListGenerated}
          mutationBlocked={mutationBlocked}
        />
      )}

      {viewingOrder && (
        <OrderDetailModal order={viewingOrder} onClose={() => details.close()} />
      )}

      {isPickListReprintConfirmOpen && selectedPickingGroups.length > 0 && <PickListReprintConfirmModal {...{ selectedPickingGroups, isReprinting }} onClose={() => setIsPickListReprintConfirmOpen(false)} onConfirm={reprintSelectedPickList} />}

      {isShippingLabelReprintConfirmOpen && selectedOrders.length > 0 && <ShippingLabelReprintConfirmModal {...{ selectedOrders, isReprintingShippingLabel }} onClose={() => setIsShippingLabelReprintConfirmOpen(false)} onConfirm={reprintSelectedShippingLabel} />}

      {isShippingPrintConfirmOpen && selectedOrders.length > 0 && <ShippingLabelConfirmModal {...{ selectedOrders, pickingActionError, shippingLabelProgress }} isPrintingLabels={isPrintingLabels || mutationBlocked || shippingSelectionTooLarge} onClose={() => setIsShippingPrintConfirmOpen(false)} onConfirm={printSelectedShippingLabels} />}

      {isCompleteConfirmOpen && selectedOrders.length > 0 && <CompleteOrdersConfirmModal {...{ selectedOrders }} isCompletingOrders={isCompletingOrders || mutationBlocked} onClose={() => setIsCompleteConfirmOpen(false)} onConfirm={confirmCompleteOrders} />}

      {cancellingOrder && <OrderStatusActionModal {...{ cancellingOrder, orderActionMode, cancellationResult, cancellationRemark, cancellationError, isCancellingOrder, isReprinting, closeCancelOrder, setCancellationRemark, setCancellationError, printRevisedPickList, confirmCancelOrder, mutationBlocked }} />}


  </>;
}
