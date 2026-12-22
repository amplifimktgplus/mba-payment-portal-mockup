// How a saved record reads on screen: the same rows in Create QR's side card and in Transactions.
import { h, chip, fmtDate, fmtDateTime, formatPHP } from '../../ui/kit.js';
import { STATUS } from './ledger.js';

const num = (v) => h('span', { class: 'num' }, v);
export const statusChip = (status) => chip(status, { label: STATUS[status][0], tone: STATUS[status][1] });

/** Every field of one record that has a value, as dl() rows. */
export function recordRows(r) {
  return [
    ['QR number', num(r.qr)],
    ['CRM reference', num(r.ref)],
    ['Amount', num(formatPHP(r.amount))],
    ['Status', statusChip(r.status)],
    ['Created by', r.agent],
    ['Created', fmtDateTime(r.createdAt)],
    r.openedAt ? ['Link opened', fmtDateTime(r.openedAt)] : null,
    r.method ? ['Paid with', r.method] : null,
    r.receipt ? ['Receipt number', num(r.receipt)] : null,
    r.paymentId ? ['PayMongo number', num(r.paymentId)] : null,
    r.paidAt ? ['Paid', fmtDateTime(r.paidAt)] : null,
    r.crmAt ? ['Recorded in the CRM', fmtDateTime(r.crmAt)] : null,
    ['Works until', fmtDate(r.expiresAt)],
    ['Link code, scrambled', num(`${r.code.slice(0, 8)}…`)],
  ];
}
