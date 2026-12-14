// The spend meter along the bottom of the Studio, beside the painting strip: today's spending against the
// daily cap and this month's against the budget (server budget.ts), always in
// view while painting. It turns amber past 80 % of either, and red when
// painting is paused because one is spent.

import { usd, type Budget } from '../art-ui/state.ts';
import { escapeHtml } from '../ui.ts';

const money = (n: number) => `$${n.toFixed(2)}`;
const cap = (n: number) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`;

/** How near the meter is to a limit: calm, near (past 80 %), or spent. */
export function spendLevel(b: Budget): 'calm' | 'near' | 'spent' {
  if (b.paused) return 'spent';
  const today = b.dailyUsd ? (b.todayUsd ?? 0) / b.dailyUsd : 0;
  return b.warn || today >= 0.8 || b.spentUsd / b.monthlyUsd >= 0.8 ? 'near' : 'calm';
}

/** The meter's HTML, or nothing before the budget is known. */
export function spendMeterHtml(b: Budget | undefined): string {
  if (!b) return '';
  const today = b.dailyUsd !== undefined ? `Today ${money(b.todayUsd ?? 0)}/${cap(b.dailyUsd)} · ` : '';
  const title = b.why ?? `Spent today ${usd(b.todayUsd ?? 0)} of the ${usd(b.dailyUsd ?? 0)} daily cap; this month ${usd(b.spentUsd)} of ${usd(b.monthlyUsd)} (God's View, Budget).`;
  return `<span class="spend-meter ${spendLevel(b)}" title="${escapeHtml(title)}">${today}Month ${money(b.spentUsd)}/${cap(b.monthlyUsd)}</span>`;
}
