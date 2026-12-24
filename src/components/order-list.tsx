import { parseOrderedAt } from "@/lib/order-time";
import { formatINR } from "@/lib/utils";

/** One past order as `get_food_orders` shapes it. */
export interface PastOrder {
  order_id?: string | number;
  restaurant?: string;
  area?: string;
  ordered_at?: unknown;
  total?: number | string | null;
  status?: string | null;
  is_active?: boolean;
  delivery_status?: string | null;
  items?: string[];
  glucose?: { estimated_carbs_g: number; items_scored: number; items_unscored: number } | null;
}

/**
 * Swiggy's `orderedTime` may be an epoch value or a date string. Show it only
 * when it parses, rather than a garbled date. Formatted in IST because every
 * Swiggy order is in India and this renders on a server whose clock is UTC.
 */
function formatOrderedAt(raw: unknown): string | null {
  const d = parseOrderedAt(raw);
  if (!d) return typeof raw === "string" && raw.trim() ? raw : null;
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata"
  }).format(d);
}

/** Past orders on one plate, each with the carbs estimated from its item names. */
export function OrderList({ orders }: { orders: PastOrder[] }) {
  return (
    <>
      <ul className="plate rows px-4 sm:px-5">
        {orders.map((o, i) => {
          const items = Array.isArray(o.items) ? o.items : [];
          const status = o.is_active ? (o.delivery_status ?? "In progress") : o.status;
          const g = o.glucose;
          return (
            <li key={o.order_id ?? i} className="py-4">
              <div className="flex items-start justify-between gap-4">
                <h2 className="min-w-0 break-words text-base font-semibold leading-6">{o.restaurant ?? "Swiggy order"}</h2>
                {o.total != null && (
                  <span className="shrink-0 text-base font-semibold tabular-nums leading-6">
                    {typeof o.total === "number" ? formatINR(o.total) : o.total}
                  </span>
                )}
              </div>
              <p className="text-xs text-ink-muted">
                {status && (
                  <span className={o.is_active ? "font-semibold text-leaf" : undefined}>{status}. </span>
                )}
                {[formatOrderedAt(o.ordered_at), o.area].filter(Boolean).join(", ")}
              </p>
              {items.length > 0 && <p className="mt-1.5 text-sm text-ink-soft">{items.join(", ")}</p>}
              <p className="mt-1.5 text-sm">
                {g ? (
                  <>
                    <span className="font-semibold tabular-nums">About {g.estimated_carbs_g} g carbs</span>
                    {g.items_unscored > 0 && (
                      <span className="text-ink-muted">
                        , from {g.items_scored} of {items.length} items. The rest are not in the food tables.
                      </span>
                    )}
                  </>
                ) : (
                  <span className="text-ink-muted">Not estimated: none of these items are in the food tables.</span>
                )}
              </p>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 max-w-prose text-sm text-ink-muted">
        Carbs are estimated from item names. Swiggy keeps no nutrition data, so read them for a pattern, not as exact
        numbers.
      </p>
    </>
  );
}
