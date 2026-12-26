# Agent partners and payments recorded by staff

## Agent partners

Agent partners rent ANLIMA cars at a private rate and may let other people drive them. They stay responsible for the car whoever is driving. Nothing about agents is shown on the public site.

- **Making someone an agent:** the person first creates a normal customer account. In **Admin › Customers**, open them, enter the discount on daily rates (1–90%) and click **Make agent partner**. Only administrators and managers can do this. Use **Type: Agent partners** to list them.
- **Agent terms:** the agent sees the agent terms on their dashboard (My bookings) and must accept them before they can get a price or book. The terms in `src/lib/agents.ts` are a draft for ANLIMA to review. Changing them means raising `AGENT_TERMS_VERSION`, and every agent then accepts again.
- **Price:** the agent rate applies to every car and replaces offers, coupons and long-rental discounts. The security deposit is the usual percentage of the rental (Fees & settings), worked out at the agent rate. The agent's own licence and Ghana Card are enough for self-drive.
- Bookings show **Agent partner · N% off** in Admin › Bookings. Removing agent status leaves bookings already made at their price.

## Recording a booking for a customer

For a customer or agent who paid ANLIMA directly (cash, mobile money sent directly, bank transfer, card at the office): **Admin › Bookings › Record a booking**.

- Enter the customer's email, name and mobile number, the car, the pickup point and the dates, then the amount received and how it was paid. A receipt number or reference is optional.
- The price shows before you confirm, including an agent rate if the customer has one. Offers and coupons do not apply. Staff need no 2-hour notice, but the 24-hour minimum still applies.
- The booking is confirmed straight away. The customer gets the usual confirmation (showing any balance still to pay) and the pickup and return reminders.
- If the email has no account yet, one is created and the customer is emailed a link to choose a password (valid 7 days). They can then sign in and see the booking and what they have paid.
- Only administrators and managers can record bookings and payments. Each one is in the activity history.

## Recording a payment on an existing booking

On any unpaid, confirmed or active booking with money still owed, **Record payment** adds a direct payment. An unpaid booking is confirmed, as long as the car is still free for its dates.

## Refunds of directly paid money

In **Admin › Payments**, refunding a payment recorded by staff does not go through Paystack or Flutterwave. It records that ANLIMA paid the money back, and the customer is told. Only use it once the money has been handed over or sent.

## Uploading a customer's documents

Staff can save a customer's driving licence and Ghana Card (front and back) to their account, for example when a walk-in customer will never sign in. Photograph or scan the originals, then use **Upload documents for the customer**:

- right after **Record a booking**, on the confirmation screen, or
- at any time in **Admin › Customers**, inside the customer's card.

Staff uploads are approved at once (staff have seen the originals) and replace anything uploaded before. They are encrypted like customer uploads, and each upload is in the activity history. Administrators, managers and rental agents can do this. If the customer later uploads a new copy themselves, it goes back to "to review".
