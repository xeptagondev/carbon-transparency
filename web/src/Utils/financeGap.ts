import { percentOfTotal } from './financeFormat';

interface GapInput {
  supportNeeded: number;
  /** Funding of each action counted only up to its own need, added up. */
  withinNeed: { received: number; committed: number; needed: number };
  /** The gap of each action (never below 0), added up. */
  gap: number;
  /** What is above the need of some actions (not in withinNeed). */
  overfunded: number;
}

export interface BulletFigures {
  received: number;
  committed: number;
  pipeline: number;
  /** The target line: the total support needed. */
  target: number;
  /** The gap of the server: the sum of each action's own gap. */
  gap: number;
  /** The gap as a % of the support needed; null when no support is needed. */
  gapPercent: number | null;
  /** Funding above the need of some actions, which the bar does not show. */
  aboveNeed: number;
}

/**
 * The figures of the gap bullet chart: a bar of received, committed and pipeline against a target
 * line at the support needed. The bar counts the funding of each action only up to its own need, so
 * bar + gap ends exactly at the line; one action's extra funding does not cover another's shortfall.
 * The funding above the need is not in the bar (`aboveNeed`).
 */
export const bulletChartFigures = (total: GapInput): BulletFigures => ({
  received: total.withinNeed.received,
  committed: total.withinNeed.committed,
  pipeline: total.withinNeed.needed,
  target: total.supportNeeded,
  gap: total.gap,
  gapPercent: percentOfTotal(total.gap, total.supportNeeded),
  aboveNeed: total.overfunded,
});
