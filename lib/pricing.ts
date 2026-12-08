export const PLANS = {
  month: {
    interval: "month" as const,
    amount: "$4.99",
    cadence: "per month",
    detail: "Billed monthly in USD. Cancel anytime. Access stays on until the paid month ends.",
  },
  year: {
    interval: "year" as const,
    amount: "$39.99",
    cadence: "per year",
    detail: "Billed once a year in USD. That is about 33% less than twelve monthly payments. Cancel anytime.",
  },
};

export const COMPARISON = [
  ["Three study rooms", "Ten study rooms, including favourites"],
  ["25 / 5 / 15 minute timer", "Custom durations, presets, and routines"],
  ["One sound at a time", "A mixer with its own slider for each sound"],
  ["Today and this week", "Heatmap, monthly hours, streaks, and goals"],
  ["A simple task list", "Lists, priorities, and due dates"],
  ["Guest or saved account", "The same account, without future ads"],
];

export const FAQS = [
  {
    q: "Can I study without an account?",
    a: "Yes. Rainy Bedroom, Midnight Library, and Night Café, the classic timer, three sounds, and a task list all work for a guest. Those settings stay in this browser until you create an account.",
  },
  {
    q: "When does Premium actually turn on?",
    a: "After Stripe confirms the subscription. The success page can show a pending state, but it does not unlock the rooms by itself. A verified webhook, or a signed-in refresh against Stripe, writes the subscription.",
  },
  {
    q: "What happens if I cancel?",
    a: "Cancellation is handled in Stripe’s billing portal. If you cancel and keep the period you already paid for, Premium stays on until that date and then turns off.",
  },
  {
    q: "What if a payment fails?",
    a: "Stripe retries the invoice. Hearth keeps Premium through the end of the current period while the status is past due, and removes it when that access date has passed or the subscription is no longer valid.",
  },
  {
    q: "Do you store card numbers?",
    a: "No. Checkout and the billing portal are hosted by Stripe. Hearth stores the customer id, subscription status, and renewal date.",
  },
  {
    q: "Are the legal pages final?",
    a: "The privacy policy and terms of service describe how Hearth works today. The subscription policy still needs a lawyer review for refunds and consumer rules before you treat it as final.",
  },
];
