type ShopifyAdminClient = {
  graphql: (
    query: string,
    options?: { variables?: Record<string, unknown> },
  ) => Promise<Response>;
};

type Money = {
  amount: string;
  currencyCode: string;
};

type ShopifyOrder = {
  id: string;
  name?: string | null;
  createdAt: string;
  email?: string | null;
  displayFinancialStatus: string | null;
  displayFulfillmentStatus: string | null;
  totalPriceSet: {
    shopMoney: Money;
  };
  customer?: {
    displayName: string;
    email: string | null;
  } | null;
  shippingAddress?: {
    name: string | null;
    address1: string | null;
    address2: string | null;
    city: string | null;
    province: string | null;
    zip: string | null;
    country: string | null;
  } | null;
  fulfillments: Array<{
    createdAt: string;
    trackingInfo: Array<{
      number: string | null;
      company: string | null;
    }>;
  }>;
};

export type DisputeOrder = {
  id: string;
  orderNumber: string;
  orderDate: string;
  customerName: string;
  customerEmail: string;
  paymentStatus: string;
  fulfillmentStatus: string;
  totalAmount: string;
  shippingAddress: string;
  fulfillmentDate: string;
  trackingNumber: string;
  trackingCompany: string;
};

const ORDER_FIELDS = `#graphql
  fragment DisputeKitOrderFields on Order {
    id
    name
    createdAt
    email
    displayFinancialStatus
    displayFulfillmentStatus
    totalPriceSet {
      shopMoney {
        amount
        currencyCode
      }
    }
    customer {
      displayName
      email
    }
    shippingAddress {
      name
      address1
      address2
      city
      province
      zip
      country
    }
    fulfillments(first: 5) {
      createdAt
      trackingInfo {
        number
        company
      }
    }
  }
`;

const SEARCH_ORDER_QUERY = `#graphql
  ${ORDER_FIELDS}

  query findDisputeKitOrder($query: String!) {
    orders(first: 1, query: $query, sortKey: CREATED_AT, reverse: true) {
      edges {
        node {
          ...DisputeKitOrderFields
        }
      }
    }
  }
`;

const ORDER_BY_ID_QUERY = `#graphql
  ${ORDER_FIELDS}

  query findDisputeKitOrderById($id: ID!) {
    node(id: $id) {
      ... on Order {
        ...DisputeKitOrderFields
      }
    }
  }
`;

const SAFE_ORDER_FIELDS = `#graphql
  fragment DisputeKitSafeOrderFields on Order {
    id
    createdAt
    displayFinancialStatus
    displayFulfillmentStatus
    totalPriceSet {
      shopMoney {
        amount
        currencyCode
      }
    }
    fulfillments(first: 5) {
      createdAt
      trackingInfo {
        number
        company
      }
    }
  }
`;

const SAFE_SEARCH_ORDER_QUERY = `#graphql
  ${SAFE_ORDER_FIELDS}

  query findDisputeKitSafeOrder($query: String!) {
    orders(first: 1, query: $query, sortKey: CREATED_AT, reverse: true) {
      edges {
        node {
          ...DisputeKitSafeOrderFields
        }
      }
    }
  }
`;

const SAFE_ORDER_BY_ID_QUERY = `#graphql
  ${SAFE_ORDER_FIELDS}

  query findDisputeKitSafeOrderById($id: ID!) {
    node(id: $id) {
      ... on Order {
        ...DisputeKitSafeOrderFields
      }
    }
  }
`;

export function generateEvidenceDraft(order: DisputeOrder) {
  const evidence = [
    optionalEvidence("Customer name", order.customerName),
    optionalEvidence("Customer email", order.customerEmail),
    `Order total: ${order.totalAmount}`,
    `Payment status: ${order.paymentStatus}`,
    `Fulfillment status: ${order.fulfillmentStatus}`,
    optionalEvidence("Shipping address", order.shippingAddress),
    optionalEvidence("Fulfillment date", order.fulfillmentDate),
    optionalEvidence("Tracking number", order.trackingNumber),
    optionalEvidence("Tracking company", order.trackingCompany),
  ].filter(Boolean);

  const fulfillmentSummary =
    order.fulfillmentStatus === "fulfilled"
      ? "The Shopify order record currently shows this order as fulfilled. The evidence above reflects the fulfillment and tracking information available in Shopify."
      : `The Shopify order record currently shows this order as ${order.fulfillmentStatus}. This draft does not claim shipment or delivery where Shopify does not provide supporting fulfillment evidence.`;

  return `The customer placed order ${order.orderNumber} on ${order.orderDate}. The details below are taken from the current Shopify order record.

${evidence.join("\n")}

${fulfillmentSummary}`;
}

function optionalEvidence(label: string, value: string) {
  return value === "Not available" ? null : `${label}: ${value}`;
}

export async function findOrderForDispute(
  admin: ShopifyAdminClient,
  lookupValue: string,
  fallbackOrderNumber?: string,
) {
  const lookup = lookupValue.trim();

  if (!lookup) {
    return null;
  }

  if (lookup.startsWith("gid://shopify/Order/")) {
    return findOrderByGid(admin, lookup, fallbackOrderNumber);
  }

  for (const query of buildOrderSearchQueries(lookup)) {
    const order = await searchOrder(admin, query, lookup);

    if (order) {
      return order;
    }
  }

  return null;
}

async function findOrderByGid(
  admin: ShopifyAdminClient,
  id: string,
  fallbackOrderNumber = "Not available",
) {
  const response = await graphqlWithProtectedDataFallback(
    admin,
    ORDER_BY_ID_QUERY,
    SAFE_ORDER_BY_ID_QUERY,
    { id },
  );
  const responseJson = await response.json();
  const order = responseJson.data?.node;

  return order ? formatOrder(order, fallbackOrderNumber) : null;
}

async function searchOrder(
  admin: ShopifyAdminClient,
  query: string,
  fallbackOrderNumber: string,
) {
  const response = await graphqlWithProtectedDataFallback(
    admin,
    SEARCH_ORDER_QUERY,
    SAFE_SEARCH_ORDER_QUERY,
    { query },
  );
  const responseJson = await response.json();
  const order = responseJson.data?.orders?.edges?.[0]?.node;

  return order ? formatOrder(order, fallbackOrderNumber) : null;
}

async function graphqlWithProtectedDataFallback(
  admin: ShopifyAdminClient,
  fullQuery: string,
  safeQuery: string,
  variables: Record<string, unknown>,
) {
  try {
    return await admin.graphql(fullQuery, { variables });
  } catch (error) {
    if (!isProtectedDataError(error)) {
      throw error;
    }

    return admin.graphql(safeQuery, { variables });
  }
}

function isProtectedDataError(error: unknown) {
  if (!(error instanceof Error)) {
    return false;
  }

  const message = error.message.toLowerCase();

  return (
    message.includes("not approved") ||
    message.includes("protected-customer-data") ||
    message.includes("required access")
  );
}

function buildOrderSearchQueries(lookup: string) {
  const withoutHash = lookup.replace(/^#/, "");
  const queries = [`name:${lookup.startsWith("#") ? lookup : `#${lookup}`}`];

  if (!lookup.startsWith("#")) {
    queries.push(`name:${lookup}`);
  }

  if (/^\d+$/.test(withoutHash)) {
    queries.push(`id:${withoutHash}`);
  }

  return queries;
}

function formatOrder(
  order: ShopifyOrder,
  fallbackOrderNumber: string,
): DisputeOrder {
  const fulfillment = order.fulfillments?.[0];
  const tracking = fulfillment?.trackingInfo?.[0];
  const money = order.totalPriceSet.shopMoney;

  return {
    id: order.id,
    orderNumber: order.name ?? fallbackOrderNumber,
    orderDate: formatDate(order.createdAt),
    customerName:
      order.customer?.displayName ?? order.shippingAddress?.name ?? "Not available",
    customerEmail: order.customer?.email ?? order.email ?? "Not available",
    paymentStatus: formatStatus(order.displayFinancialStatus),
    fulfillmentStatus: formatStatus(order.displayFulfillmentStatus),
    totalAmount: formatMoney(money),
    shippingAddress: formatAddress(order.shippingAddress),
    fulfillmentDate: fulfillment?.createdAt
      ? formatDate(fulfillment.createdAt)
      : "Not available",
    trackingNumber: tracking?.number ?? "Not available",
    trackingCompany: tracking?.company ?? "Not available",
  };
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(new Date(value));
}

function formatMoney(money: Money) {
  return new Intl.NumberFormat("en", {
    style: "currency",
    currency: money.currencyCode,
  }).format(Number(money.amount));
}

function formatStatus(status: string | null) {
  return status ? status.replaceAll("_", " ").toLowerCase() : "Not available";
}

function formatAddress(address: ShopifyOrder["shippingAddress"]) {
  if (!address) {
    return "Not available";
  }

  return [
    address.name,
    address.address1,
    address.address2,
    address.city,
    address.province,
    address.zip,
    address.country,
  ]
    .filter(Boolean)
    .join(", ");
}
