// Apply the exact multiplier at each level, then round only the final amount.
export function scaleCoins (amount, multiplier, steps, roundUp = false)
{
    const power = BigInt(steps);
    const numerator = BigInt(amount) * (BigInt(multiplier) ** power);
    const denominator = 100n ** power;
    const remainderAdjustment = roundUp ? denominator - 1n : 0n;
    return (numerator + remainderAdjustment) / denominator;
}

export function purchasePrice (curve, priorPurchases)
{
    return scaleCoins(curve.basePrice, curve.multiplier, priorPurchases, true);
}

// Plot numbers include the free first plot. The second plot is the first purchase.
export function plotPrice (curve, plotNumber)
{
    return purchasePrice(curve, Math.max(0, plotNumber - 2));
}

export function formatCoins (coins)
{
    const digits = coins.toString();
    const groups = Math.floor((digits.length - 1) / 3);
    if (groups === 0) return digits;

    const suffix = [ '', 'K', 'M', 'B', 'T', 'Qa', 'Qi' ][groups];
    if (suffix === undefined)
    {
        const mantissa = digits[1] === '0' ? digits[0] : `${digits[0]}.${digits[1]}`;
        return `${mantissa}e${digits.length - 1}`;
    }

    const wholeLength = digits.length - groups * 3;
    const whole = digits.slice(0, wholeLength);
    const tenth = digits[wholeLength];
    return `${whole}${tenth === '0' ? '' : `.${tenth}`}${suffix}`;
}
