import type { Money, Partner, PartnerShare } from '../models';
import { BASIS_POINTS, assertMoney, shareOf, sumMoney } from './money';

export const DEFAULT_REINVESTMENT_BPS = 2_500;

export function netSalary(base: Money, bonuses: Money, deductions: Money): Money {
  return sumMoney([base, bonuses, -deductions]);
}

export interface DistributionPreview {
  readonly reinvestmentAmount: Money;
  readonly distributionAmount: Money;
  readonly shares: readonly PartnerShare[];
}

/**
 * Splits a profit between reinvestment and partners. Ariary lost to rounding go to the first
 * partners one by one, so the parts always add up to the net profit.
 */
export function previewDistribution(
  netProfit: Money,
  reinvestmentBps: number,
  partners: readonly Partner[],
): DistributionPreview {
  const ownership = partners.reduce((total, partner) => total + partner.ownershipBps, 0);
  if (ownership !== BASIS_POINTS) {
    throw new RangeError('Partner ownership must add up to 100%');
  }
  if (reinvestmentBps < 0 || reinvestmentBps > BASIS_POINTS) {
    throw new RangeError('Reinvestment must be between 0% and 100%');
  }
  const distributable = Math.max(assertMoney(netProfit), 0);
  const reinvestmentAmount = shareOf(distributable, reinvestmentBps);
  const distributionAmount = distributable - reinvestmentAmount;
  const floors = partners.map((partner) => shareOf(distributionAmount, partner.ownershipBps));
  const remainder = distributionAmount - sumMoney(floors);
  return {
    reinvestmentAmount,
    distributionAmount,
    shares: partners.map((partner, index) => ({
      partnerId: partner.id,
      partnerName: partner.name,
      amount: floors[index] + (index < remainder ? 1 : 0),
    })),
  };
}
