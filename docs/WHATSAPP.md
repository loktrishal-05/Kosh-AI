# WhatsApp bill-photo demo

The Cloud API path and Postgres staging are covered by fake Graph API tests, and the bill-photo flow has run live on a phone (below). The default webhook mode counts signed deliveries without sending a message.

## Live phone run (10 Dec 2026)

Meta app "Kosh AI" (WhatsApp use case) on an unverified, free test portfolio, with Meta's test sender number and one verified teammate phone as owner. The gateway ran from a local checkout against Postgres with all migrations applied (row-level security on, `taxsetu_app` role), behind a temporary public tunnel, with the bill reader on the Lyzr Studio invoice agent.

- Meta's webhook handshake and every signed delivery returned 200; an unsigned request returned 401.
- The teammate sent the generated bill `S002.png` (handwritten, Mysore Provisions, Kerala GSTIN) as a WhatsApp photo and received the checked card.
- Tapping **Approve** staged exactly one voucher batch, `PENDING_APPROVAL`, for the demo tenant: invoice MP-2408, taxable 4,316.25, **IGST** 517.95 at 12% (the supplier is in another state), total 4,834.20, all matching the printed bill. Nothing was posted or filed.
- No messages were billed: replies were inside the 24-hour customer window on a test number, and no payment method is on the account.
- Business profile on the test number: picture (`docs/assets/whatsapp-profile.png`), about, description, category and website. Meta keeps the display name "Test Number" until a real number passes display-name review.

Migrations `0010`–`0012` were applied to Neon on 9 Dec; the hosted site needs only the variables in step 3 and the webhook pointed at `https://taxsetu-ai.vercel.app/api/v1/webhooks/whatsapp`.

1. Apply `infra/migrations/0010_whatsapp_events.sql` and `infra/migrations/0011_request_budgets.sql` to the database used by the gateway. Use a demo tenant and a Tally company intended for the rehearsal.
2. Create or select the WhatsApp test phone number in the Meta app. Add a teammate's number to the test recipients and complete Meta's verification on that phone. Use a generated invoice photo for the rehearsal. [Meta Cloud API setup](https://developers.facebook.com/documentation/business-messaging/whatsapp/get-started)
3. Set `WHATSAPP_APP_SECRET`, `WHATSAPP_TOKEN`, `TAXSETU_WA_VERIFY_TOKEN`, `TAXSETU_WA_PHONE_NUMBER_ID`, `TAXSETU_WA_OWNER_PHONE` (country code and digits, without `+`), `TAXSETU_WA_TENANT_ID`, `TAXSETU_WA_COMPANY`, and `TAXSETU_WA_STATE_CODE` in the gateway environment. Configure a vision-capable bill reader. `TAXSETU_WA_GRAPH_VERSION` overrides the default `v23.0`.
4. Set the callback to the deployed `/api/v1/webhooks/whatsapp` route. Enter the same verify token and subscribe to `messages`. Enable `TAXSETU_WA_LIVE=1` after verification. Keep the app secret, access token and verify token out of git.
5. Send a generated JPG or PNG supplier bill photo from the verified owner phone. Confirm the returned card shows the extracted invoice and the checked figures. Tap **Approve**, then sign in to the same tenant and confirm one batch appears under **Tally → Approvals**, in **Previously staged batches**. Compare the displayed hash with the reply. Repeat with a bill that has a wrong printed total and confirm only **Ask my CA** is offered. Record the phone walkthrough after these checks. [Meta reply-button API](https://www.postman.com/meta/whatsapp-business-platform/request/ne00kt6/send-reply-button)

The gateway verifies the webhook signature, checks the configured receiving phone ID and owner number, and fetches the image only from Meta. It accepts photos up to 5 MB and uses the same bill reader as the workbench. The button stages a batch for separate workbench approval. No posting or filing is triggered. **Ask my CA** asks the owner to take the bill to their CA and clears the card without staging or forwarding the bill.

Each incoming message ID is recorded in Postgres. A card can be acted on once and expires after 24 hours. The gateway clears expired draft and reply contents on the next eligible delivery and removes event IDs after eight days. A retry after an uncertain Meta response can re-deliver the same card, but its button still stages at most one batch.

## Twilio sandbox (no Meta business account)

Meta refuses business setup for recently created Facebook accounts. The Twilio WhatsApp sandbox carries the same photo flow without one. The sandbox has no reply buttons, so the card ends with **Reply 1 to Approve or 2 to ask your CA**, and the number answers the newest open card. Staging, expiry, replay protection and the photo budget are the same as for the Cloud API path.

1. Create a free Twilio trial account. Under **Messaging → Try it out → Send a WhatsApp message**, send the shown `join <code>` text to the sandbox number from the owner's phone. The sandbox session lasts three days; send the join text again to renew it.
2. In the sandbox settings, set **When a message comes in** to `https://taxsetu-ai.vercel.app/api/v1/webhooks/twilio-whatsapp`, method `POST`.
3. In the gateway environment set `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` (sensitive), `TAXSETU_TWILIO_NUMBER` (the sandbox number), `TAXSETU_WA_OWNER_PHONE`, `TAXSETU_WA_TENANT_ID`, `TAXSETU_WA_COMPANY`, `TAXSETU_WA_STATE_CODE` and `TAXSETU_WA_LIVE=1`. If the webhook URL differs from the one above, set `TAXSETU_TWILIO_WEBHOOK_URL` to it, because the signature covers the exact URL.
4. Send a generated bill photo, reply `1`, and confirm one batch under **Tally → Approvals**.

The gateway checks the `X-Twilio-Signature`, the account SID and the owner number, and fetches media only from the configured Twilio account. Trial accounts have a daily message cap.

## Supplier reminder rehearsal

Reconciliation drafts reminders in the mock outbox for review. To send a reviewed reminder through the Cloud API, an owner or CA can call the rehearsal endpoint from their private tenant. The shared one-click demo account cannot send. The endpoint is off by default. It does not accept arbitrary recipients or message text, and the reconciliation agent has no access to it.

1. Apply `infra/migrations/0012_whatsapp_supplier_reminders.sql` and follow the Cloud API setup above using a private rehearsal tenant. Use a generated invoice and a test recipient who has opted in to receive these messages. Add that phone to the Meta test recipients.
2. In WhatsApp Manager, submit an English (US) utility template with positional body parameters, for example: `Hello, invoice {{1}} for GST period {{2}} {{3}}. Could you check your filing and let us know the correction or filing date? Thank you.` Enable sending only after Meta approves the template. [Template documentation](https://developers.facebook.com/docs/whatsapp/business-management-api/message-templates/)
3. Set `TAXSETU_WA_SUPPLIER_PHONE` to the one verified supplier phone (country code and digits), `TAXSETU_WA_SUPPLIER_GSTIN` to the rehearsal supplier GSTIN, and `TAXSETU_WA_SUPPLIER_TEMPLATE` to the approved template name. Set `TAXSETU_WA_SUPPLIER_LIVE=1` only in the rehearsal gateway.
4. Sign in on the workbench with the private tenant's CA or owner account. Run a reconciliation containing an unmatched or mismatched invoice for the configured supplier. In **GSTR-2B match → Chase list → WhatsApp test reminder**, check the masked recipient, choose the invoice, and click **Send test reminder**. Sending stays hidden in the shared demo and when the supplier is not in the chase list.

For an API rehearsal, post to `/api/v1/whatsapp/supplier-reminders` with the private tenant's CA or owner bearer token. Use a new UUIDv4 `request_id` for each deliberate attempt and reuse that ID on any retry of the same attempt. For example:

   ```json
   {
     "request_id": "d5117e88-70f8-4cc1-90f8-d6918f9aa7ba",
     "supplier_gstin": "29AAAAA1111A1ZS",
     "invoice_no": "EX-15",
     "period": "102026",
     "status": "MISSING_2B"
   }
   ```

Postgres enforces three attempts per tenant, supplier, normalized invoice and period, with at least 48 hours between attempts. HTTP 429 includes `Retry-After`; HTTP 409 means the three attempts are exhausted. A reservation is recorded before calling Meta. `ACCEPTED` means Meta accepted the request, not that the phone received it. `REJECTED`, `UNKNOWN` and interrupted `PENDING` attempts also count, so retries cannot cause duplicate delivery. A repeated request ID never sends again for that invoice and period. The template contains only the invoice number, period and reconciliation status wording; it has no bill attachment.

The template payload and limits are verified against a fake Graph API with Postgres in tests. A live template approval and delivery to the configured test phone are still pending.
