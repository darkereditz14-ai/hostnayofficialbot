import { IPaymentProvider } from '../../types';

export class BkashProvider implements IPaymentProvider {
  name = 'bKash';
  method = 'BKASH';

  generateInstructions(amount: number, currency: string, invoiceId: string): string {
    return [
      `**bKash Payment Instructions**`,
      `> Send **${amount} ${currency}** to our bKash number.`,
      `> Reference: \`${invoiceId}\``,
      `> After sending, use \`/proof\` with your Transaction ID and screenshot.`,
    ].join('\n');
  }
}

export class NagadProvider implements IPaymentProvider {
  name = 'Nagad';
  method = 'NAGAD';

  generateInstructions(amount: number, currency: string, invoiceId: string): string {
    return [
      `**Nagad Payment Instructions**`,
      `> Send **${amount} ${currency}** to our Nagad number.`,
      `> Reference: \`${invoiceId}\``,
      `> After sending, use \`/proof\` with your Transaction ID and screenshot.`,
    ].join('\n');
  }
}

export class PayPalProvider implements IPaymentProvider {
  name = 'PayPal';
  method = 'PAYPAL';

  generateInstructions(amount: number, currency: string, invoiceId: string): string {
    return [
      `**PayPal Payment Instructions**`,
      `> Send **${amount} ${currency}** via PayPal (Friends & Family).`,
      `> Reference: \`${invoiceId}\``,
      `> Use \`/proof\` with your PayPal transaction ID after payment.`,
    ].join('\n');
  }
}

export class CryptoProvider implements IPaymentProvider {
  name = 'Crypto';
  method = 'CRYPTO';

  generateInstructions(amount: number, currency: string, invoiceId: string): string {
    return [
      `**Crypto Payment Instructions**`,
      `> Send the equivalent of **${amount} ${currency}** in crypto.`,
      `> Reference: \`${invoiceId}\``,
      `> Use \`/proof\` with your wallet TX hash after payment.`,
    ].join('\n');
  }
}

export class BankTransferProvider implements IPaymentProvider {
  name = 'Bank Transfer';
  method = 'BANK_TRANSFER';

  generateInstructions(amount: number, currency: string, invoiceId: string): string {
    return [
      `**Bank Transfer Payment Instructions**`,
      `> Transfer **${amount} ${currency}** to our bank account.`,
      `> Reference: \`${invoiceId}\``,
      `> Use \`/proof\` with your transaction receipt after payment.`,
    ].join('\n');
  }
}

const paymentProviders = new Map<string, IPaymentProvider>([
  ['BKASH', new BkashProvider()],
  ['NAGAD', new NagadProvider()],
  ['PAYPAL', new PayPalProvider()],
  ['CRYPTO', new CryptoProvider()],
  ['BANK_TRANSFER', new BankTransferProvider()],
]);

export function getPaymentProvider(method: string): IPaymentProvider | null {
  return paymentProviders.get(method.toUpperCase()) ?? null;
}

export function getAllPaymentMethods(): IPaymentProvider[] {
  return [...paymentProviders.values()];
}
