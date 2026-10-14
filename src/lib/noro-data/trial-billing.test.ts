import assert from "node:assert/strict";
import { test } from "node:test";
import Stripe from "stripe";
import { createLaunchCheckout, reconcileStripeEvent } from "./billing";
import { bindBillingCustomer, bindCheckout, createBillingContract, getBillingContract, resetBillingMemory } from "./billing-repository";
import { getStore, resetStore } from "./store";
import { consumeLaunchQuota, launchQuotaContext, launchUsage } from "./launch-quota";
import { LAUNCH_OFFERS } from "./launch-offers";
import { LIVE_LAUNCH_CATALOG, type LaunchProduct } from "./launch-catalog";
const products = Object.keys(LAUNCH_OFFERS) as LaunchProduct[];

async function fixture(product: LaunchProduct) {
  const store = getStore();
  const account = await store.createAccount(`${product}-trial@example.com`);
  const mapping = LIVE_LAUNCH_CATALOG[product];
  const c = await createBillingContract({ accountId: account.id, mode: "test", product, plan: "launch_trial", amountCents: LAUNCH_OFFERS[product].monthlyUsd * 100, credits: 0, ...mapping });
  const start = Math.floor(Date.now()/1000)-60;
  const metadata = { noro_contract_id: c.id, noro_account_id: account.id, noro_product: product };
  const price = { id: mapping.priceId, product: mapping.productId, unit_amount: c.amountCents, currency: "usd", recurring: { interval: "month", interval_count: 1 } };
  const session = { id: `cs_${product}`, status: "complete", mode: "subscription", payment_method_collection: "always", payment_status: "no_payment_required", amount_total: 0, livemode: false, customer: `cus_${product}`, client_reference_id: account.id, metadata, subscription: `sub_${product}`, line_items: { data: [{ quantity: 1, price }] } };
  const subscription = { id: `sub_${product}`, status: "trialing", livemode: false, customer: session.customer, metadata, default_payment_method: `pm_${product}`, trial_start: start, trial_end: start+172800, cancel_at_period_end: false, latest_invoice: `in_${product}`, items: { data: [{ quantity: 1, price, current_period_start: start, current_period_end: start+172800 }] } };
  const pm = { id: `pm_${product}`, type: "card", livemode: false, customer: session.customer };
  const invoice = { id: `in_${product}`, livemode: false, status: "paid", customer: session.customer, currency: "usd", amount_paid: 0, billing_reason: "subscription_cycle", parent: { subscription_details: { subscription: subscription.id } }, lines: { data: [{ quantity: 1, pricing: { price_details: { price: price.id, product: price.product } }, period: { start, end: start+172800 } }] } };
  await bindBillingCustomer(account.id,"test",session.customer); await bindCheckout(c.id,session.id,price.id,price.product);
  const client = { checkout: { sessions: { retrieve: async () => session } }, subscriptions: { retrieve: async () => subscription }, paymentMethods: { retrieve: async () => pm }, invoices: { retrieve: async () => invoice } } as unknown as Stripe;
  let sequence=0;
  const send = (type="checkout.session.completed") => reconcileStripeEvent({ id:`evt_${product}_${sequence++}`,type,created:Math.floor(Date.now()/1000),livemode:false,data:{object: type.startsWith("invoice.") ? invoice : type.startsWith("customer.subscription.") ? subscription : session} } as unknown as Stripe.Event,client);
  return { store, account, c, session, subscription, invoice, pm, send };
}

test("all four card trials isolate allowances, never create revenue, and convert only on a paid invoice", async () => {
  process.env.STRIPE_SECRET_KEY="sk_test_local_fixture"; resetStore();resetBillingMemory();
  for (const product of products) {
    const f=await fixture(product);
    for(const other of products) assert.equal((await launchUsage(f.store,f.account.id,other)).limit,0);
    f.pm.type="us_bank_account"; assert.equal((await f.send()).ok,false);
    assert.equal((await launchUsage(f.store,f.account.id,product)).limit,0);
    f.pm.type="card"; f.pm.customer="cus_wrong"; assert.equal((await f.send()).ok,false); f.pm.customer=f.session.customer;
    assert.equal((await f.send()).ok,true);
    assert.equal((await f.store.listPayments()).filter(p=>p.accountId===f.account.id).length,0);
    for(const other of products) assert.equal((await launchUsage(f.store,f.account.id,other)).limit,other===product?LAUNCH_OFFERS[product].free:0);
    const attempts=await Promise.all(Array.from({length:LAUNCH_OFFERS[product].free+2},()=>consumeLaunchQuota(f.store,f.account.id,product)));
    assert.equal(attempts.filter(Boolean).length,LAUNCH_OFFERS[product].free);
    await f.send(); await f.send("invoice.paid");
    assert.equal((await launchUsage(f.store,f.account.id,product)).remaining,0);
    f.subscription.status="active";
    await f.send("customer.subscription.updated");
    assert.equal((await launchUsage(f.store,f.account.id,product)).limit,0);
    f.invoice.amount_paid=f.c.amountCents;
    f.subscription.items.data[0].current_period_start=f.subscription.trial_end;
    f.subscription.items.data[0].current_period_end=f.subscription.trial_end+2592000;
    f.invoice.lines.data[0].period={start:f.subscription.trial_end,end:f.subscription.trial_end+2592000};
    await f.send("invoice.paid");
    assert.equal((await launchUsage(f.store,f.account.id,product)).limit,LAUNCH_OFFERS[product].limit);
    await consumeLaunchQuota(f.store,f.account.id,product); await f.send("invoice.paid");
    assert.equal((await launchUsage(f.store,f.account.id,product)).used,1);
    assert.equal((await f.store.listPayments()).filter(p=>p.accountId===f.account.id).length,1);
    assert.ok((await getBillingContract(f.c.id))?.convertedAt);
    f.subscription.status="past_due"; await f.send("invoice.payment_failed");
    assert.equal((await launchUsage(f.store,f.account.id,product)).limit,0);
    f.subscription.status="active"; await f.send("invoice.paid");
    assert.equal((await launchUsage(f.store,f.account.id,product)).used,1);
    f.subscription.status="canceled";await f.send("customer.subscription.deleted");
    for(const other of products) assert.equal((await launchUsage(f.store,f.account.id,other)).limit,0);
  }
});

test("canceling a trial records cancellation and never grants a second trial or paid access", async () => {
  process.env.STRIPE_SECRET_KEY="sk_test_local_fixture";resetStore();resetBillingMemory();
  const f=await fixture("leads");await f.send();await consumeLaunchQuota(f.store,f.account.id,"leads",3);
  f.subscription.cancel_at_period_end=true;await f.send("customer.subscription.updated");
  assert.ok((await getBillingContract(f.c.id))?.trialCanceledAt);
  assert.equal((await launchUsage(f.store,f.account.id,"leads")).remaining,7);
  f.subscription.status="canceled";await f.send("customer.subscription.deleted");
  assert.equal((await launchUsage(f.store,f.account.id,"leads")).limit,0);
  await assert.rejects(createBillingContract({accountId:f.account.id,mode:"test",product:"leads",plan:"launch_trial",amountCents:3900,credits:0}),/trial_already_used/);
  assert.equal((await f.store.listPayments()).length,0);
});

test("live checkout requires a card, two-day Stripe trial, exact product price and no immediate invoice workaround", async () => {
  resetStore();resetBillingMemory();process.env.STRIPE_SECRET_KEY="sk_live_local_mock";process.env.NORO_STRIPE_LIVE_CHECKOUT_ENABLED="true";process.env.STRIPE_LIVE_WEBHOOK_SECRET="whsec_live_mock";
  for(const product of products){
    const account=await getStore().createAccount(`${product}-checkout@example.com`);
    let captured: Stripe.Checkout.SessionCreateParams | undefined;
    const client={prices:{retrieve:async (id:string)=>{const entry=products.find(p=>LIVE_LAUNCH_CATALOG[p].priceId===id)!;return {id,product:LIVE_LAUNCH_CATALOG[entry].productId,active:true,livemode:true,currency:"usd",unit_amount:LAUNCH_OFFERS[entry].monthlyUsd*100,type:"recurring",recurring:{interval:"month",interval_count:1,usage_type:"licensed"}};}},customers:{create:async()=>({id:`cus_${product}`}),retrieve:async()=>({id:`cus_${product}`,livemode:true,metadata:{noro_account_id:account.id}})},checkout:{sessions:{create:async (params:Stripe.Checkout.SessionCreateParams)=>{captured=params;return {id:`cs_${product}`,url:"https://checkout.stripe.com/test-fixture",livemode:true,line_items:{data:[{price:{id:LIVE_LAUNCH_CATALOG[product].priceId,product:LIVE_LAUNCH_CATALOG[product].productId}}]}};}}}} as unknown as Stripe;
    assert.equal((await createLaunchCheckout({accountId:account.id,origin:"https://n0ro.com",product},client)).ok,true);
    assert.equal(captured?.mode,"subscription");assert.equal(captured?.payment_method_collection,"always");assert.deepEqual(captured?.payment_method_types,["card"]);
    assert.equal(captured?.subscription_data?.trial_period_days,2);assert.equal(captured?.subscription_data?.trial_settings?.end_behavior.missing_payment_method,"cancel");
    assert.equal(captured?.line_items?.[0].price,LIVE_LAUNCH_CATALOG[product].priceId);assert.equal(captured?.invoice_creation,undefined);
    assert.match(captured?.custom_text?.submit?.message||"",/\$0 today/);
  }
});

test("expired trials lock access even before webhook delivery", async (t) => {
  resetStore();resetBillingMemory();process.env.STRIPE_SECRET_KEY="sk_test_local_fixture";
  const f=await fixture("verify");await f.send();
  t.mock.method(Date,"now",()=> (f.subscription.trial_end+1)*1000);
  assert.equal((await launchUsage(f.store,f.account.id,"verify")).limit,0);
  assert.equal(await consumeLaunchQuota(f.store,f.account.id,"verify"),false);
});

test("trial lifecycle cannot revive a converted or canceled product", async () => {
  const { reduceBilling, type: ignored } = { ...(await import("./billing-state")), type: undefined };
  void ignored;
  const now=Math.floor(Date.now()/1000);
  const base = { id:"contract", accountId:"a",mode:"test" as const,product:"api" as const,plan:"launch_trial",amountCents:5900,credits:0,sessionId:"cs",createdAt:Date.now(),lastEventCreated:0,periodStart:now,periodEnd:now+2592000,terminal:false,suspended:false,status:"active",settled:["paid"],trialStartedAt:now-10,trialEnd:now+172790,convertedAt:now };
  const result=reduceBilling(base,{eventId:"evt",eventType:"customer.subscription.updated",created:now,mode:"test",accountId:"a",contractId:"contract",sessionId:"cs",customerId:"cus",status:"trialing",trialVerified:true,trialStart:now-10,trialEnd:now+172790});
  assert.equal(result.granted,false);assert.equal(base.status,"active");
});
