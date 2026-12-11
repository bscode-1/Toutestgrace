export const COMPANY_NAME = "TIMS B";

type Labels = {
  receipt: string;
  tagline: string;
  sender: string;
  receiver: string;
  amountSent: string;
  receiverGets: string;
  totalCharged: string;
  pickupCode: string;
  thanks: string;
};

const usd = (n: number) =>
  `$${Number(n).toLocaleString("en-US", { minimumFractionDigits: 2 })}`;

export function buildTransferMessage(m: {
  senderName: string;
  receiverName: string;
  amountSent: number;
  amountPayable: number;
  totalCharged?: number; // pass only when you want the "charged to sender" line
  pickupCode: string;
  labels: Labels;
}) {
  const l = m.labels;
  return [
    `*${COMPANY_NAME}*`,
    `_${l.tagline}_`,
    "",
    `*${l.receipt}*`,
    "",
    `${l.sender}: ${m.senderName}`,
    `${l.receiver}: ${m.receiverName}`,
    `${l.amountSent}: ${usd(m.amountSent)}`,
    `${l.receiverGets}: ${usd(m.amountPayable)}`,
    ...(m.totalCharged !== undefined ? [`${l.totalCharged}: ${usd(m.totalCharged)}`] : []),
    "",
    `${l.pickupCode}: *${m.pickupCode}*`,
    "",
    l.thanks,
  ].join("\n");
}