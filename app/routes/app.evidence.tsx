import { useState } from "react";
import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Link, useLoaderData } from "react-router";
import { useAppBridge } from "@shopify/app-bridge-react";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import {
  findOrderForDispute,
  generateEvidenceDraft,
  type DisputeOrder,
} from "../models/order.server";

type LoaderData = {
  order: DisputeOrder | null;
  draft: string;
  error?: string;
};

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin } = await authenticate.admin(request);
  const url = new URL(request.url);
  const orderId = url.searchParams.get("orderId");
  const orderNumber = url.searchParams.get("orderNumber") ?? undefined;

  if (!orderId) {
    return {
      order: null,
      draft: "",
      error: "Look up an order before building evidence.",
    };
  }

  const order = await findOrderForDispute(admin, orderId, orderNumber).catch(
    (error) => {
      if (isOrdersAccessDenied(error)) {
        return "orders-access-denied" as const;
      }

      throw error;
    },
  );

  if (order === "orders-access-denied") {
    return {
      order: null,
      draft: "",
      error:
        "DisputeKit could not access this order yet. Check app permissions, reopen the app, then try again.",
    };
  }

  if (!order) {
    return {
      order: null,
      draft: "",
      error: "That order could not be loaded. Try searching again.",
    };
  }

  return {
    order,
    draft: generateEvidenceDraft(order),
  };
};

export default function EvidenceBuilderPage() {
  const { order, draft, error } = useLoaderData<LoaderData>();
  const [draftOrderId, setDraftOrderId] = useState<string | null>(null);
  const shopify = useAppBridge();

  const copyDraft = async () => {
    await navigator.clipboard.writeText(draft);
    shopify.toast.show("Evidence draft copied");
  };

  if (!order) {
    return (
      <s-page heading="Evidence builder">
        <s-section heading="Order required">
          <s-stack direction="block" gap="base">
            {error ? (
              <s-banner tone="critical">
                <s-paragraph>{error}</s-paragraph>
              </s-banner>
            ) : null}

            <Link to="/app/lookup">
              <s-button variant="primary">Go to Order Lookup</s-button>
            </Link>
          </s-stack>
        </s-section>
      </s-page>
    );
  }

  const showDraft = draftOrderId === order.id;

  return (
    <s-page heading="Evidence builder">
      <s-section heading="Order details">
        <s-stack direction="block" gap="base">
          <s-box
            padding="base"
            borderWidth="base"
            borderRadius="base"
            background="subdued"
          >
            <s-stack direction="block" gap="small">
              <OrderDetail label="Order number" value={order.orderNumber} />
              <OrderDetail label="Order date" value={order.orderDate} />
              <OrderDetail label="Customer name" value={order.customerName} />
              <OrderDetail label="Customer email" value={order.customerEmail} />
              <OrderDetail label="Payment status" value={order.paymentStatus} />
              <OrderDetail
                label="Fulfillment status"
                value={order.fulfillmentStatus}
              />
              <OrderDetail label="Total amount" value={order.totalAmount} />
              <OrderDetail
                label="Shipping address"
                value={order.shippingAddress}
              />
              <OrderDetail
                label="Fulfillment date"
                value={order.fulfillmentDate}
              />
              <OrderDetail
                label="Tracking number"
                value={order.trackingNumber}
              />
              <OrderDetail
                label="Tracking company"
                value={order.trackingCompany}
              />
            </s-stack>
          </s-box>

          <s-stack direction="inline" gap="base">
            <s-button
              variant="primary"
              onClick={() => setDraftOrderId(order.id)}
            >
              Generate Evidence Draft
            </s-button>
            <Link to="/app/lookup">
              <s-button variant="tertiary">Search another order</s-button>
            </Link>
          </s-stack>
        </s-stack>
      </s-section>

      {showDraft ? (
        <s-section heading="Generated evidence draft">
          <s-stack direction="block" gap="base">
            <s-box
              padding="base"
              borderWidth="base"
              borderRadius="base"
              background="subdued"
            >
              <textarea
                readOnly
                value={draft}
                aria-label="Generated evidence draft"
                style={{
                  width: "100%",
                  minHeight: "320px",
                  border: 0,
                  background: "transparent",
                  font: "inherit",
                  resize: "vertical",
                  whiteSpace: "pre-wrap",
                }}
              />
            </s-box>

            <s-button variant="primary" onClick={copyDraft}>
              Copy to clipboard
            </s-button>
          </s-stack>
        </s-section>
      ) : null}
    </s-page>
  );
}

function OrderDetail({ label, value }: { label: string; value: string }) {
  return (
    <s-box>
      <s-text>
        <strong>{label}:</strong> {value}
      </s-text>
    </s-box>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};

function isOrdersAccessDenied(error: unknown) {
  const message = error instanceof Error ? error.message.toLowerCase() : "";

  return (
    message.includes("access denied") && message.includes("order")
  );
}
