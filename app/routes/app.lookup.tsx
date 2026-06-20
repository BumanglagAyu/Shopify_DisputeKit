import type {
  ActionFunctionArgs,
  HeadersFunction,
  LoaderFunctionArgs,
} from "react-router";
import { Form, redirect, useActionData, useNavigation } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import { findOrderForDispute } from "../models/order.server";

type ActionData = {
  error?: string;
};

export const loader = async ({ request }: LoaderFunctionArgs) => {
  await authenticate.admin(request);

  return null;
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin } = await authenticate.admin(request);
  const formData = await request.formData();
  const lookup = String(formData.get("lookup") ?? "").trim();

  if (!lookup) {
    return { error: "Enter an order name or order ID." };
  }

  const order = await findOrderForDispute(admin, lookup).catch((error) => {
    if (isOrdersAccessDenied(error)) {
      return "orders-access-denied" as const;
    }

    throw error;
  });

  if (order === "orders-access-denied") {
    return {
      error:
        "DisputeKit could not access this order yet. Check app permissions, reopen the app, then try again.",
    };
  }

  if (!order) {
    return { error: "No order was found. Try an order name like #1001." };
  }

  return redirect(
    `/app/evidence?orderId=${encodeURIComponent(order.id)}&orderNumber=${encodeURIComponent(order.orderNumber)}`,
  );
};

export default function OrderLookupPage() {
  const actionData = useActionData<ActionData>();
  const navigation = useNavigation();
  const isLoading = navigation.state === "submitting";

  return (
    <s-page heading="Order lookup">
      <s-section heading="Find a Shopify order">
        <s-stack direction="block" gap="base">
          <s-paragraph>
            Search by the order name shown in Shopify, such as #1001, or paste
            the order ID.
          </s-paragraph>

          {actionData?.error ? (
            <s-banner tone="critical">
              <s-paragraph>{actionData.error}</s-paragraph>
            </s-banner>
          ) : null}

          <Form method="post">
            <s-stack direction="block" gap="base">
              <s-text-field
                label="Order name or order ID"
                name="lookup"
                placeholder="#1001"
              />

              <s-button
                type="submit"
                variant="primary"
                {...(isLoading ? { loading: true } : {})}
              >
                Fetch Order
              </s-button>
            </s-stack>
          </Form>
        </s-stack>
      </s-section>
    </s-page>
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
