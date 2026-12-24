"use client";

import type { Message } from "ai";
import { resultsOf } from "./conversation";
import { DineoutCard, RestaurantCard, type DineoutRestaurantView, type ScoredRestaurant } from "./restaurant-card";

/** Restaurants from search_restaurants, open ones first. */
function restaurantsIn(msg: Message): ScoredRestaurant[] {
  const out: ScoredRestaurant[] = resultsOf(msg)
    .filter((t) => t.toolName === "search_restaurants" && Array.isArray(t.result?.restaurants))
    .flatMap((t) => t.result.restaurants);
  return [...out.filter((r) => r.is_open !== false), ...out.filter((r) => r.is_open === false)].slice(0, 6);
}

/** Places to eat out carry their own ordering notes, so they get their own card. */
function dineoutIn(msg: Message): DineoutRestaurantView[] {
  return resultsOf(msg)
    .filter((t) => t.toolName === "search_dineout" && Array.isArray(t.result?.restaurants))
    .flatMap((t) => t.result.restaurants)
    .slice(0, 6);
}

/** The restaurants one message found, to order from or to eat at. */
export function Places({ message }: { message: Message }) {
  const restaurants = restaurantsIn(message);
  const dineout = dineoutIn(message);
  return (
    <>
      {restaurants.length > 0 && (
        <ul className="plate rows px-3 sm:px-4">
          {restaurants.map((r, i) => (
            <li key={`${r.id ?? r.name}-${i}`} className="py-1">
              <RestaurantCard r={r} />
            </li>
          ))}
        </ul>
      )}
      {dineout.map((r, i) => (
        <DineoutCard key={`dineout-${r.id ?? r.name}-${i}`} r={r} />
      ))}
    </>
  );
}
