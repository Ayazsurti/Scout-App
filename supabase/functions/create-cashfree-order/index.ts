// @ts-nocheck
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const CASHFREE_APP_ID = Deno.env.get("CASHFREE_APP_ID") ?? "";
const CASHFREE_SECRET_KEY = Deno.env.get("CASHFREE_SECRET_KEY") ?? "";

function isSandboxAppId(appId: string): boolean {
  return appId.trim().toUpperCase().startsWith("TEST");
}

function getCashfreeBaseUrl(appId: string): string {
  return isSandboxAppId(appId)
    ? "https://sandbox.cashfree.com/pg"
    : "https://api.cashfree.com/pg";
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    if (!CASHFREE_APP_ID || !CASHFREE_SECRET_KEY) {
      return new Response(
        JSON.stringify({
          error: "CASHFREE_APP_ID or CASHFREE_SECRET_KEY secret missing",
        }),
        {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    const body = await req.json();
    const orderId = String(body.order_id || `SCOUT_SUB_${Date.now()}`)
      .replace(/[^a-zA-Z0-9_-]/g, "_")
      .slice(0, 45);
    const orderAmount = Math.max(1, Number(body.order_amount || 99));
    const rawPhone = String(body.customer_phone || "9876543210").replace(
      /\D/g,
      ""
    );
    const cleanPhone =
      rawPhone.length >= 10 ? rawPhone.slice(-10) : "9876543210";

    const sandboxMode = isSandboxAppId(CASHFREE_APP_ID);
    const baseUrl = getCashfreeBaseUrl(CASHFREE_APP_ID);

    const cfRes = await fetch(`${baseUrl}/orders`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-version": "2023-08-01",
        "x-client-id": CASHFREE_APP_ID,
        "x-client-secret": CASHFREE_SECRET_KEY,
      },
      body: JSON.stringify({
        order_id: orderId,
        order_amount: orderAmount,
        order_currency: "INR",
        customer_details: {
          customer_id: String(body.customer_id || `user_${cleanPhone}`)
            .replace(/[^a-zA-Z0-9_-]/g, "_")
            .slice(0, 40),
          customer_name: String(body.customer_name || "Scout Customer").slice(
            0,
            60
          ),
          customer_phone: cleanPhone,
          customer_email: String(body.customer_email || "customer@scoutapp.in"),
        },
        order_meta: {
          return_url: `https://scoutapp.in/payment-return?order_id={order_id}`,
        },
      }),
    });

    const cfData = await cfRes.json();

    if (!cfRes.ok) {
      return new Response(
        JSON.stringify({
          error: cfData?.message || "Cashfree order creation failed",
          code: cfData?.code || null,
          details: cfData,
        }),
        {
          status: cfRes.status,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    const realPaymentLink =
      typeof cfData?.payment_link === "string" &&
      cfData.payment_link.startsWith("https://")
        ? cfData.payment_link
        : null;

    return new Response(
      JSON.stringify({
        ...cfData,
        order_id: cfData?.order_id || orderId,
        payment_session_id: cfData?.payment_session_id || null,
        payment_link: realPaymentLink,
        is_sandbox: sandboxMode,
      }),
      {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({
        error: err instanceof Error ? err.message : String(err),
      }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});