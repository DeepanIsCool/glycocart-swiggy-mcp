import { notFound } from "next/navigation";
import { AppNav } from "@/components/app-nav";
import { ChatView } from "@/components/chat-view";
import { DineoutView } from "@/components/dineout-view";
import { OnboardingWizard } from "@/components/onboarding-wizard";
import { OrderList } from "@/components/order-list";
import { ProfileView } from "@/components/profile-view";
import { DineoutCard, RestaurantCard, RestaurantHeader } from "@/components/restaurant-card";
import { RestaurantMenu } from "@/components/restaurant-menu";
import { SettingsScreen } from "@/components/settings-screen";
import { rankDishes } from "@/lib/rank-dishes";
import { SAMPLE_DISHES, SAMPLE_KITCHENS } from "@/lib/sample/menu";
import { DEFAULT_DETAILS, sampleProfile } from "@/lib/sample/person";

/**
 * Dev-only screen preview.
 *
 * Every real screen is behind a Swiggy session and a database, so there is no
 * way to look at spacing, phone layout or the dark theme without a full
 * signed-in environment. This renders the same components with the sample's
 * person and menu. It 404s outside development, like /api/debug/swiggy-tools.
 *
 * ?screen= chat (default), menu, lists, dineout, orders, profile, settings, onboarding.
 */
export const dynamic = "force-dynamic";

const PROFILE = sampleProfile({ ...DEFAULT_DETAILS, avoids: ["Deep fried", "Maida"] });

function kitchenMenu() {
  const { id, name } = SAMPLE_KITCHENS.tandoor;
  const { shown } = rankDishes(
    SAMPLE_DISHES.filter((d) => d.kitchen === "tandoor").map((d) => ({
      id: d.id,
      name: d.name,
      price: d.price,
      isVeg: d.veg,
      restaurantId: id,
      restaurantName: name
    })),
    PROFILE
  );
  const items = [...shown].sort((a, b) => a.listed_at - b.listed_at);
  return [
    { title: "Mains", items: items.slice(0, 6) },
    { title: "Sides", items: items.slice(6) }
  ];
}

export default async function PreviewPage({ searchParams }: { searchParams: Promise<{ screen?: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const { screen } = await searchParams;

  if (screen === "onboarding") {
    return (
      <main className="px-4 py-8">
        <div className="mx-auto max-w-2xl">
          <OnboardingWizard />
        </div>
      </main>
    );
  }

  if (!screen || screen === "chat") {
    return (
      <>
        <AppNav />
        <main id="main" className="app-main relative flex flex-col overflow-hidden">
          <ChatView
            profile={{
              displayName: "Sample",
              conditionLabel: PROFILE.conditionLabel,
              dailyCalTarget: PROFILE.dailyCalTarget,
              blocklist: PROFILE.blocklist,
              defaultAddressId: "preview"
            }}
          />
        </main>
      </>
    );
  }

  if (screen === "settings") {
    return (
      <>
        <AppNav />
        <SettingsScreen addressId="preview" addressLabel="Sample address" />
      </>
    );
  }

  const restaurant = {
    id: SAMPLE_KITCHENS.tandoor.id,
    name: SAMPLE_KITCHENS.tandoor.name,
    cuisines: ["North Indian", "Tandoor"],
    cost_for_two: "₹400 for two",
    delivery_time: "35-40 MINS",
    area: "Sample area",
    distance_km: 1.2,
    is_open: true
  };

  return (
    <>
      <AppNav />
      <main id="main" className="app-scroll px-4 pt-8 sm:px-8">
        <div className="mx-auto max-w-2xl space-y-5">
          {screen === "menu" && (
            <>
              <RestaurantHeader r={restaurant} />
              <RestaurantMenu restaurantId={restaurant.id} initial={kitchenMenu()} hasMore={false} />
            </>
          )}
          {screen === "profile" && <ProfileView profile={PROFILE} />}
          {screen === "orders" && (
            <>
              <h1 className="display text-4xl">Orders</h1>
              <OrderList
                orders={[
                  {
                    order_id: "sample-1",
                    restaurant: SAMPLE_KITCHENS.tandoor.name,
                    area: "Sample area",
                    ordered_at: "2026-12-20 13:05:00",
                    total: 448,
                    is_active: true,
                    delivery_status: "On the way",
                    items: ["Paneer Tikka", "Dal Tadka"],
                    glucose: { estimated_carbs_g: 40, items_scored: 2, items_unscored: 0 }
                  },
                  {
                    order_id: "sample-2",
                    restaurant: SAMPLE_KITCHENS.udupi.name,
                    ordered_at: "2026-12-18 20:40:00",
                    total: 318,
                    status: "Delivered",
                    items: ["Masala Dosa", "Undhiyu"],
                    glucose: { estimated_carbs_g: 70, items_scored: 1, items_unscored: 1 }
                  },
                  { order_id: "sample-3", restaurant: SAMPLE_KITCHENS.tandoor.name, status: "Delivered", items: ["Undhiyu"], total: 189, glucose: null }
                ]}
              />
            </>
          )}
          {screen === "dineout" && (
            <>
              <h1 className="display text-4xl">Eating out</h1>
              <DineoutView addressLabel="Sample address" />
            </>
          )}
          {screen === "lists" && (
            <>
              <h1 className="display text-4xl">Restaurants</h1>
              <ul className="plate rows px-3 sm:px-4">
                <li className="py-1">
                  <RestaurantCard r={restaurant} />
                </li>
                <li className="py-1">
                  <RestaurantCard r={{ ...restaurant, id: SAMPLE_KITCHENS.udupi.id, name: SAMPLE_KITCHENS.udupi.name, is_open: false }} />
                </li>
              </ul>
              <DineoutCard
                r={{
                  id: "sample-dineout",
                  name: "Sample Dining Room",
                  cuisines: ["North Indian"],
                  cost_for_two: "₹900 for two",
                  area: "Sample area",
                  highlights: ["Outdoor seating"],
                  brief: {
                    cuisines_used: ["North Indian"],
                    easier: [{ name: "Paneer Tikka", carbs_g: 8 }],
                    harder: [{ name: "Chole Bhature", carbs_g: 98 }],
                    note: "Typical dishes of the cuisine, not this kitchen's recipes."
                  }
                }}
              />
            </>
          )}
        </div>
      </main>
    </>
  );
}
