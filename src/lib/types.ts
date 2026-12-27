export type Lang = "en" | "sw";
export type Period = "today" | "yesterday" | "week" | "month";

export interface Settings {
  language: Lang;
  /** Speak replies with the device voice. Off for people who use a screen reader. */
  speak: boolean;
  rate: number;
  /** Listen again after each reply, without another press. */
  handsFree: boolean;
  textSize: "normal" | "large" | "largest";
  theme: "light" | "dark" | "contrast";
  /** Read a change back and wait for a yes before saving it. */
  confirm: boolean;
  /** Answer routine price and availability questions without asking. */
  autoReply: boolean;
}

export const defaultSettings: Settings = {
  language: "en",
  speak: true,
  rate: 1,
  handsFree: false,
  textSize: "normal",
  theme: "light",
  confirm: true,
  autoReply: false,
};

export interface Business {
  id: string;
  name: string;
  ownerName: string;
  isDemo: boolean;
  /** Whether the owner has a code for getting back in without the password. */
  hasRecovery: boolean;
  currency: string;
  timezone: string;
  settings: Settings;
}

export interface Product {
  id: string;
  name: string;
  aliases: string[];
  unit: string;
  priceCents: number;
  costCents: number | null;
  stock: number;
  lowStockAt: number;
  /** Goods were sold offline that the records say were not there, so the owner is asked to count. */
  needsCount?: boolean;
}

export interface SpokenItem {
  product: string;
  quantity: number | null;
  /** Amount agreed for the whole line, when the owner said one. */
  totalCents: number | null;
}

/** Everything the assistant can do. Speech is turned into one of these, then code carries it out. */
export type Command =
  /** With a customer, the goods were taken on credit. */
  | { intent: "record_sale"; items: SpokenItem[]; customer?: string }
  | { intent: "record_debt"; customer: string; amountCents: number }
  /** Without an amount, the whole debt was paid. */
  | { intent: "record_payment"; customer: string; amountCents: number | null }
  | { intent: "check_debt"; customer: string }
  | { intent: "list_debts" }
  | { intent: "add_stock"; items: SpokenItem[] }
  | { intent: "set_stock"; product: string; quantity: number }
  | { intent: "record_expense"; amountCents: number; note: string }
  | { intent: "set_price"; product: string; priceCents: number }
  | { intent: "add_product"; name: string; unit: string; priceCents: number; stock: number }
  | { intent: "undo" }
  | { intent: "check_stock"; product: string }
  | { intent: "check_price"; product: string }
  | { intent: "low_stock" }
  | { intent: "sales_summary"; period: Period }
  | { intent: "best_sellers"; period: Period }
  | { intent: "report"; period: Period }
  /** The day at a glance: sales, what is running low and who is waiting. */
  | { intent: "today" }
  | { intent: "read_messages" }
  | { intent: "help" }
  /** A sale or expense for an earlier day, which cannot be recorded by voice. */
  | { intent: "past_date" }
  | { intent: "unknown" };

export type ReplyKind = "answer" | "question" | "saved" | "problem";
export interface AssistantReply {
  text: string;
  /** Fewer words for the voice, when the owner waits for it to finish. The screen always has the whole text. */
  aloud?: string;
  kind: ReplyKind;
  /** Set while the assistant waits for a yes or no. */
  confirmId?: string;
  /** Set while the assistant waits for one of these answers. */
  options?: string[];
  /** True when the assistant expects the owner to speak next. */
  expectsAnswer: boolean;
}
