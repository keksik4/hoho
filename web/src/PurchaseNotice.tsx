import { ChevronRight, CircleCheck, X } from 'lucide-react'
import type { Receipt } from '../../shared/shop.ts'
import { t } from './i18n.ts'
import { pln } from './logic.ts'
import './purchase-notice.css'

type Props = {
  receipt: Receipt
  open: () => void
  dismiss: () => void
}

export function PurchaseNotice({ receipt, open, dismiss }: Props) {
  return (
    <div className="purchase-note" role="status" aria-atomic="true">
      <button type="button" className="purchase-receipt" aria-haspopup="dialog" onClick={open}>
        <CircleCheck size={24} aria-hidden />
        <span>
          <strong>{t('Zakup zapisany', 'Purchase saved')} · {pln(receipt.totalGrosz)}</strong>
          <small>{receipt.merchant} · {receipt.orderId} · {t('Paragon testowy', 'Test receipt')}</small>
        </span>
        <ChevronRight size={17} aria-hidden />
      </button>
      <button type="button" className="purchase-dismiss" onClick={dismiss}
        aria-label={t('Zamknij potwierdzenie zakupu', 'Dismiss purchase confirmation')}>
        <X size={18} aria-hidden />
      </button>
    </div>
  )
}
