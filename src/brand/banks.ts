export type BankId = 'lumen' | 'saffron' | 'empty'
export type Bank = { id: BankId; name: string; brand: 'blue' | 'purple' | 'cyan'; helpdesk: string }

/** Everything a bank swaps: name, brand mode, helpdesk number, and its logo below. */
export const BANKS: Record<BankId, Bank> = {
  lumen: { id: 'lumen', name: 'Lumen Bank', brand: 'blue', helpdesk: '1800-XXX-XXXX' },
  saffron: { id: 'saffron', name: 'Saffron Trust Bank', brand: 'purple', helpdesk: '1800-XXX-XXXX' },
  empty: { id: 'empty', name: '[Bank name]', brand: 'cyan', helpdesk: '1800-XXX-XXXX' },
}
