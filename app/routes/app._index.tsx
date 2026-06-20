import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Link } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  await authenticate.admin(request);

  return null;
};

export default function HomePage() {
  return (
    <s-page heading="DisputeKit">
      <s-section heading="Generate chargeback evidence from Shopify orders.">
        <s-stack direction="block" gap="base">
          <s-paragraph>
            Enter an order name or order ID, review the Shopify order details,
            and create a dispute evidence draft you can copy into your
            chargeback response.
          </s-paragraph>

          <Link to="/app/lookup">
            <s-button variant="primary">Start Evidence Builder</s-button>
          </Link>
        </s-stack>
      </s-section>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
